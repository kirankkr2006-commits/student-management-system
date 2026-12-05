const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const connectDB = require('../config/db');
const { createApp } = require('../server');
const User = require('../models/User');

let mongod;
let server;
let baseUrl;

const request = async (path, options = {}) => {
  const { method = 'GET', body, token } = options;
  const headers = { ...(options.headers || {}) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return { status: res.status, headers: res.headers, body: json };
};

test.before(async () => {
  process.env.JWT_SECRET = 'test_jwt_secret_for_integration_suite_12345';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_integration_suite_67890';
  process.env.NODE_ENV = 'test';

  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (mongod) {
    await mongod.stop();
  }
});

test('1. Health endpoint and security headers work', async () => {
  const res = await request('/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: 'ok' });
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('2. MongoDB connection is active', () => {
  assert.equal(mongoose.connection.readyState, 1);
});

let authToken;
let refreshToken;

test('3. Register, bcrypt hashing, 7-day JWT, login, and refresh token', async () => {
  // Register
  const regRes = await request('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Admin User',
      email: 'admin@college.edu',
      password: 'Password123!',
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.success, true);
  assert.ok(regRes.body.token);
  assert.ok(regRes.body.refreshToken);

  // Verify 7-day JWT expiry
  const decoded = jwt.verify(regRes.body.token, process.env.JWT_SECRET);
  assert.equal(decoded.exp - decoded.iat, 7 * 24 * 60 * 60);

  // Verify password is hashed in DB (not plaintext)
  const dbUser = await User.findOne({ email: 'admin@college.edu' }).select('+password');
  assert.ok(dbUser);
  assert.notEqual(dbUser.password, 'Password123!');
  assert.ok(dbUser.password.startsWith('$2'));

  // Duplicate email fails with 400
  const dupRes = await request('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Admin User 2',
      email: 'admin@college.edu',
      password: 'Password123!',
    },
  });
  assert.equal(dupRes.status, 400);
  assert.equal(dupRes.body.success, false);

  // Wrong password fails with 401
  const badLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@college.edu', password: 'WrongPassword' },
  });
  assert.equal(badLogin.status, 401);

  // Valid login succeeds with 200
  const loginRes = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@college.edu', password: 'Password123!' },
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.success, true);
  authToken = loginRes.body.token;
  refreshToken = loginRes.body.refreshToken;

  // Refresh endpoint issues new token
  const refreshRes = await request('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken },
  });
  assert.equal(refreshRes.status, 200);
  assert.equal(refreshRes.body.success, true);
  assert.ok(refreshRes.body.token);
  authToken = refreshRes.body.token;

  // /api/auth/me works with Bearer token
  const meRes = await request('/api/auth/me', { token: authToken });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.email, 'admin@college.edu');
});

test('4. Protected routes reject unauthenticated modification requests', async () => {
  const fakeId = '64b1f1f1f1f1f1f1f1f1f1f1';
  const postRes = await request('/api/students', {
    method: 'POST',
    body: { name: 'Test', rollNumber: 'R1', email: 't@t.com' },
  });
  assert.equal(postRes.status, 401);

  const putRes = await request(`/api/students/${fakeId}`, {
    method: 'PUT',
    body: { name: 'Test', rollNumber: 'R1', email: 't@t.com' },
  });
  assert.equal(putRes.status, 401);

  const patchRes = await request(`/api/students/${fakeId}`, {
    method: 'PATCH',
    body: { isActive: false },
  });
  assert.equal(patchRes.status, 401);

  const delRes = await request(`/api/students/${fakeId}`, { method: 'DELETE' });
  assert.equal(delRes.status, 401);
});

test('5. All six Student CRUD endpoints + XSS/NoSQL sanitization + invalid/missing handling', async () => {
  // CREATE (POST) with XSS payload
  const createRes = await request('/api/students', {
    method: 'POST',
    token: authToken,
    body: {
      name: '<script>alert(1)</script>Rahul Verma',
      rollNumber: 'CS-101',
      email: 'rahul.verma@college.edu',
      marks: [
        { subject: 'Math', score: 88 },
        { subject: 'Physics', score: 92 },
      ],
      isActive: true,
    },
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.success, true);
  assert.equal(createRes.body.data.name, 'Rahul Verma');
  const studentId = createRes.body.data._id;

  // READ ALL (GET) + rate limit header check
  const listRes = await request('/api/students');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.success, true);
  assert.equal(listRes.body.totalCount, 1);
  assert.ok(listRes.headers.get('ratelimit-policy')?.includes('q=100; w=900'));
  assert.ok(listRes.headers.get('ratelimit'));

  // READ ONE (GET /:id)
  const oneRes = await request(`/api/students/${studentId}`);
  assert.equal(oneRes.status, 200);
  assert.equal(oneRes.body.data.rollNumber, 'CS-101');

  // REPLACE (PUT /:id)
  const putRes = await request(`/api/students/${studentId}`, {
    method: 'PUT',
    token: authToken,
    body: {
      name: 'Rahul K Verma',
      rollNumber: 'CS-101',
      email: 'rahul.verma@college.edu',
      marks: [{ subject: 'Math', score: 95 }],
      isActive: true,
    },
  });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.body.data.name, 'Rahul K Verma');
  assert.equal(putRes.body.data.marks.length, 1);

  // PARTIAL UPDATE (PATCH /:id)
  const patchRes = await request(`/api/students/${studentId}`, {
    method: 'PATCH',
    token: authToken,
    body: { isActive: false },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.isActive, false);

  // Invalid inputs -> 400
  const badInputRes = await request('/api/students', {
    method: 'POST',
    token: authToken,
    body: {
      name: 'A',
      rollNumber: '',
      email: 'not-an-email',
      marks: [{ subject: 'Math', score: 150 }],
    },
  });
  assert.equal(badInputRes.status, 400);
  assert.equal(badInputRes.body.success, false);

  // Invalid ObjectId -> 400
  const badIdRes = await request('/api/students/invalid-id');
  assert.equal(badIdRes.status, 400);

  // Non-existent ObjectId -> 404
  const missingRes = await request('/api/students/64b1f1f1f1f1f1f1f1f1f1f1');
  assert.equal(missingRes.status, 404);

  // DELETE (DELETE /:id) -> 204
  const delRes = await request(`/api/students/${studentId}`, {
    method: 'DELETE',
    token: authToken,
  });
  assert.equal(delRes.status, 204);

  // Confirm deleted -> 404
  const afterDelRes = await request(`/api/students/${studentId}`);
  assert.equal(afterDelRes.status, 404);
});

test('6. Pagination, search by name, sorting by marks, and NoSQL query sanitization', async () => {
  const seed = [
    {
      name: 'Ramesh Nair',
      rollNumber: 'CS-201',
      email: 'ramesh@college.edu',
      marks: [{ subject: 'CS', score: 70 }],
      isActive: true,
    },
    {
      name: 'Radhika Menon',
      rollNumber: 'CS-202',
      email: 'radhika@college.edu',
      marks: [{ subject: 'CS', score: 95 }],
      isActive: true,
    },
    {
      name: 'Ananya Rao',
      rollNumber: 'CS-203',
      email: 'ananya@college.edu',
      marks: [{ subject: 'CS', score: 85 }],
      isActive: false,
    },
    {
      name: 'Raghav Joshi',
      rollNumber: 'CS-204',
      email: 'raghav@college.edu',
      marks: [{ subject: 'CS', score: 80 }],
      isActive: true,
    },
  ];

  for (const s of seed) {
    const r = await request('/api/students', { method: 'POST', token: authToken, body: s });
    assert.equal(r.status, 201);
  }

  // Search "ra" + sort=marks (ascending) + page=1&limit=2
  const page1 = await request('/api/students?page=1&limit=2&search=ra&sort=marks');
  assert.equal(page1.status, 200);
  assert.equal(page1.body.totalCount, 4); // Ramesh, Radhika, Ananya Rao, Raghav all contain "ra"
  assert.equal(page1.body.currentPage, 1);
  assert.equal(page1.body.limit, 2);
  assert.equal(page1.body.totalPages, 2);
  assert.equal(page1.body.data.length, 2);
  assert.equal(page1.body.data[0].name, 'Ramesh Nair'); // 70
  assert.equal(page1.body.data[1].name, 'Raghav Joshi'); // 80
  assert.equal(page1.body.stats.totalStudents, 4);
  assert.equal(page1.body.stats.activeStudents, 3);

  // Descending marks
  const descRes = await request('/api/students?page=1&limit=10&sort=-marks');
  assert.equal(descRes.status, 200);
  assert.equal(descRes.body.data[0].name, 'Radhika Menon'); // 95

  // NoSQL injection in query string ($ne) does not crash Express 5 and is safely handled
  const nosqlRes = await request('/api/students?search[$ne]=foo');
  assert.equal(nosqlRes.status, 200);
});
