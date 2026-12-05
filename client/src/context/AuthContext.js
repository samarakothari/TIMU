import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { resetSocket } from '../api/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [counts, setCounts] = useState({ notifications: 0, system: 0, follow_requests: 0 });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      if (data.counts) setCounts(data.counts);
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('timu:unauthorized', onUnauthorized);
    return () => window.removeEventListener('timu:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (identifier, password) => {
    const data = await api.post('/auth/login', { identifier, password });
    resetSocket();
    setUser(data.user);
    refresh();
    return data.user;
  }, [refresh]);

  const signup = useCallback(async (payload) => {
    const data = await api.post('/auth/signup', payload);
    resetSocket();
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    resetSocket();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, setUser, counts, setCounts, loading, refresh, login, signup, logout }), [user, counts, loading, refresh, login, signup, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
