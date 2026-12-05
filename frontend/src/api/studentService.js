import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

const TOKEN_KEY = 'sms_access_token';
const REFRESH_TOKEN_KEY = 'sms_refresh_token';
const USER_KEY = 'sms_user';

export const tokenStorage = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  getUser: () => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setSession: ({ token, refreshToken, user }) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clearSession: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use(
  (config) => {
    const token = tokenStorage.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let refreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !originalRequest?.url?.includes('/api/auth/login') &&
      !originalRequest?.url?.includes('/api/auth/register') &&
      !originalRequest?.url?.includes('/api/auth/refresh')
    ) {
      const storedRefreshToken = tokenStorage.getRefreshToken();
      if (storedRefreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${API_BASE_URL}/api/auth/refresh`, {
                refreshToken: storedRefreshToken,
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const refreshRes = await refreshPromise;
          if (refreshRes.data?.token) {
            tokenStorage.setSession({
              token: refreshRes.data.token,
              refreshToken: refreshRes.data.refreshToken,
              user: refreshRes.data.user,
            });
            originalRequest.headers.Authorization = `Bearer ${refreshRes.data.token}`;
            return apiClient(originalRequest);
          }
        } catch {
          tokenStorage.clearSession();
          window.dispatchEvent(new Event('auth:expired'));
        }
      } else {
        tokenStorage.clearSession();
        window.dispatchEvent(new Event('auth:expired'));
      }
    }

    return Promise.reject(error);
  }
);

export const extractErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message === 'Network Error') {
    return 'Cannot reach the API server. Please ensure the backend is running.';
  }
  return error?.message || fallback;
};

export const authService = {
  register: async (payload) => {
    const { data } = await apiClient.post('/api/auth/register', payload);
    return data;
  },
  login: async (payload) => {
    const { data } = await apiClient.post('/api/auth/login', payload);
    return data;
  },
  refresh: async (refreshToken) => {
    const { data } = await apiClient.post('/api/auth/refresh', { refreshToken });
    return data;
  },
  getMe: async () => {
    const { data } = await apiClient.get('/api/auth/me');
    return data;
  },
};

export const studentService = {
  getStudents: async ({ page = 1, limit = 10, search = '', sort = '-enrolledAt', isActive } = {}) => {
    const params = { page, limit, sort };
    if (search && search.trim()) {
      params.search = search.trim();
    }
    if (isActive === 'true' || isActive === 'false') {
      params.isActive = isActive;
    }
    const { data } = await apiClient.get('/api/students', { params });
    return data;
  },

  getStudentById: async (id) => {
    const { data } = await apiClient.get(`/api/students/${id}`);
    return data;
  },

  createStudent: async (studentData) => {
    const { data } = await apiClient.post('/api/students', studentData);
    return data;
  },

  replaceStudent: async (id, studentData) => {
    const { data } = await apiClient.put(`/api/students/${id}`, studentData);
    return data;
  },

  updateStudent: async (id, partialData) => {
    const { data } = await apiClient.patch(`/api/students/${id}`, partialData);
    return data;
  },

  deleteStudent: async (id) => {
    await apiClient.delete(`/api/students/${id}`);
    return { success: true };
  },
};

export default studentService;
