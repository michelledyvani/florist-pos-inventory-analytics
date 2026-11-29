import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = memuat, null = belum login
  useEffect(() => { api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => setUser(null)); }, []);
  const login = useCallback(async (email, password) => { const r = await api.post('/auth/login', { email, password }); setUser(r.data.user); }, []);
  const logout = useCallback(async () => { await api.post('/auth/logout').catch(() => {}); setUser(null); }, []);
  return <Ctx.Provider value={{ user, login, logout, isOwner: user?.role === 'owner' }}>{children}</Ctx.Provider>;
}
