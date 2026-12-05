# Student Management System – Student API

A full-stack Student Management System built with **React + Vite**, **Node.js + Express.js**, and **MongoDB Atlas (Mongoose)** featuring **JWT + bcrypt authentication**, full **Student CRUD API**, server-side **pagination, search, and sorting by marks**, and production-ready security middleware.

---

## Project Structure

```text
.
├── config/
│   └── db.js                      # Mongoose connection & sanitizeFilter config
├── middleware/
│   ├── authMiddleware.js          # JWT Bearer authentication guard (protect)
│   ├── errorMiddleware.js         # Centralized 404 & error handler
│   └── securityMiddleware.js      # Express 5 compatible NoSQL + XSS sanitizer
├── models/
│   ├── Student.js                 # Student schema (name, rollNumber, email, marks, etc.)
│   └── User.js                    # User schema with bcrypt password hashing
├── routes/
│   ├── authRoutes.js              # /api/auth/register, /login, /refresh, /me
│   └── studentRoutes.js           # 6 Student CRUD endpoints + pagination/search/sort
├── frontend/
│   ├── src/
│   │   ├── api/studentService.js  # Axios API client, JWT interceptors & services
│   │   ├── components/            # ProtectedRoute, StudentFormModal, DeleteConfirmModal
│   │   ├── context/AuthContext.jsx
│   │   ├── pages/                 # LoginPage, RegisterPage, DashboardPage
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── netlify.toml               # Netlify SPA redirect & build config
│   ├── package.json
│   └── vite.config.js
├── tests/
│   └── api.test.js                # End-to-end API integration tests
├── .env.example
├── .gitignore
├── package.json
├── render.yaml                    # Render web service blueprint
└── server.js                      # Express entry point
```

---

## Security Choices (Modern & Express 5 Compatible)

- **Helmet (`helmet`)**: Sets secure HTTP response headers.
- **Rate Limiting (`express-rate-limit`)**: Enforces `100 requests per 15 minutes per IP` (excluding `/health` uptime probes).
- **XSS Protection (`xss` / `js-xss` instead of `xss-clean`)**: `xss-clean` is deprecated and incompatible with Express 5 (`req.query` is a read-only getter in Express 5). Instead, `middleware/securityMiddleware.js` uses the actively maintained `xss` package to strip `<script>`, `<style>`, and unsafe HTML tags from string inputs in `req.body`, `req.params`, and `req.query` (while preserving passwords untouched before `bcrypt` hashing).
- **NoSQL Query Sanitization (custom recursive sanitizer + Mongoose `sanitizeFilter` instead of `express-mongo-sanitize`)**: `express-mongo-sanitize` attempts to reassign `req.query`, which throws in Express 5. Our `sanitizeInputs` middleware recursively strips keys starting with `$`, keys containing `.`, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`), redefining `req.query` safely on the request instance, paired with `mongoose.set('sanitizeFilter', true)`.
- **Password Hashing (`bcrypt`) & JWT (`jsonwebtoken`)**: Passwords are salted (`12` rounds) and hashed via `bcrypt`, never stored in plaintext, and excluded by default (`select: false`). Access tokens expire in `7d`.

---

## API Endpoints

### Health
- `GET /health` → `{ "status": "ok" }` (`200`)

### Authentication
- `POST /api/auth/register` — Register user (`201`)
- `POST /api/auth/login` — Login & receive JWT + refresh token (`200`)
- `POST /api/auth/refresh` — Refresh JWT access token (`200`)
- `GET /api/auth/me` — Get authenticated user profile (`200`, Protected)

### Students
- `GET /api/students?page=1&limit=10&search=ra&sort=marks` — Paginated list with search by `name`, status filter (`isActive`), and sorting (`marks`, `-marks`, `name`, `-name`, `enrolledAt`, `-enrolledAt`) (`200`)
- `GET /api/students/:id` — Fetch single student (`200` / `400` / `404`)
- `POST /api/students` — Create student (`201`, Protected)
- `PUT /api/students/:id` — Replace student (`200`, Protected)
- `PATCH /api/students/:id` — Partially update student (`200`, Protected)
- `DELETE /api/students/:id` — Delete student (`204`, Protected)

---

## Local Setup & Running

### 1. Configure Environment Variables

Create `.env` in the root directory (copy from `.env.example`):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/student_management?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key
JWT_REFRESH_SECRET=your_super_secret_refresh_key
CORS_ORIGIN=http://localhost:5173
```

Create `frontend/.env` (copy from `frontend/.env.example`):

```env
VITE_API_URL=http://localhost:5000
```

### 2. Run Backend

```bash
npm install
npm start
# Or for development auto-reload:
npm run dev
```

### 3. Run Frontend (in a separate terminal)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Deployment Instructions

### Backend on Render
1. Push this repository to GitHub/GitLab.
2. Create a new **Web Service** on [Render](https://render.com) connected to your repo (or use `render.yaml` as a Blueprint).
3. Settings:
   - **Root Directory**: `.` (leave blank)
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
4. Add Environment Variables in Render:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = your MongoDB Atlas connection string
   - `JWT_SECRET` = strong random secret
   - `JWT_REFRESH_SECRET` = strong random secret
   - `CORS_ORIGIN` = your Netlify site URL (e.g. `https://your-app.netlify.app`)

### Frontend on Netlify
1. Create a new site on [Netlify](https://www.netlify.com) from the same Git repository.
2. Settings (also defined in `frontend/netlify.toml`):
   - **Base directory**: `frontend`
   - **Build command**: `npm run build`
   - **Publish directory**: `frontend/dist`
3. Add Environment Variable in Netlify:
   - `VITE_API_URL` = your Render backend URL (e.g. `https://student-management-api.onrender.com`)
4. Redeploy so Vite bakes `VITE_API_URL` into the production bundle. `frontend/netlify.toml` handles client-side SPA routing (`/* -> /index.html`).
