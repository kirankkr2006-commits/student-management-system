import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService, tokenStorage } from '../api/studentService';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => tokenStorage.getUser());
  const [loading, setLoading] = useState(() => Boolean(tokenStorage.getToken()));

  const logout = useCallback(() => {
    tokenStorage.clearSession();
    setUser(null);
  }, []);

  useEffect(() => {
    const verifySession = async () => {
      const token = tokenStorage.getToken();
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await authService.getMe();
        if (res?.user) {
          setUser(res.user);
          tokenStorage.setSession({ user: res.user });
        } else {
          logout();
        }
      } catch {
        logout();
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, [logout]);

  useEffect(() => {
    const handleExpired = () => {
      logout();
    };
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [logout]);

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    tokenStorage.setSession({
      token: res.token,
      refreshToken: res.refreshToken,
      user: res.user,
    });
    setUser(res.user);
    return res;
  };

  const register = async (details) => {
    const res = await authService.register(details);
    tokenStorage.setSession({
      token: res.token,
      refreshToken: res.refreshToken,
      user: res.user,
    });
    setUser(res.user);
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && tokenStorage.getToken()),
        loading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
