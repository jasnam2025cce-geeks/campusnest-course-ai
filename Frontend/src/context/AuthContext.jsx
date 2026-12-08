import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axiosClient from '../api/axiosClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async (signal) => {
    try {
      const res = await axiosClient.get('auth/me', { signal });
      if (signal?.aborted) return;
      setUser(res.data?.data?.user || null);
      setWorkspace(res.data?.data?.workspace || null);
    } catch {
      if (signal?.aborted) return;
      setUser(null);
      setWorkspace(null);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchMe(controller.signal);
    return () => controller.abort();
  }, [fetchMe]);

  const login = async (credentials) => {
    const res = await axiosClient.post('auth/login', credentials);
    setUser(res.data?.data?.user || null);
    setWorkspace(res.data?.data?.workspace || null);
    return res.data?.data;
  };

  const register = async (payload) => {
    const res = await axiosClient.post('auth/register', payload);
    setUser(res.data?.data?.user || null);
    setWorkspace(res.data?.data?.workspace || null);
    return res.data?.data;
  };

  const logout = async () => {
    try {
      await axiosClient.post('auth/logout');
    } finally {
      setUser(null);
      setWorkspace(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspace,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        refreshSession: fetchMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}