import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, post } from '../lib/api';
import { NICHE_CONFIG } from '../nicheConfig';

/** Which niche storefront a visitor arrived through (?niche=kitchen). Presentation only; it never limits access. */
export function detectNiche() {
  try {
    const n = new URLSearchParams(window.location.search).get('niche');
    if (n && Object.hasOwn(NICHE_CONFIG, n)) sessionStorage.setItem('apse_niche', n);
    return sessionStorage.getItem('apse_niche');
  } catch { return null; }
}
/** Older versions kept accounts and password hashes in this browser. They were never real accounts; remove them. */
export function dropLegacyAccounts() { try { localStorage.removeItem('apse_users'); localStorage.removeItem('apse_user'); } catch { /* storage blocked */ } }

const AuthContext = createContext();
/** Who is signed in, as the server sees it. Roles here only decide what to show; the server decides what is allowed. */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null), [ready, setReady] = useState(false), [niche] = useState(detectNiche);
  const refresh = useCallback(async () => { try { const { user: u } = await api('/me'); dropLegacyAccounts(); setUser(u); return u; } catch { return null; } finally { setReady(true); } }, []);
  useEffect(() => { refresh(); const out = () => setUser(null); window.addEventListener('apse:signed-out', out); return () => window.removeEventListener('apse:signed-out', out); }, [refresh]);
  const login = useCallback(async f => { await post('/auth/login', { ...f, client: 'web' }); return refresh(); }, [refresh]);
  const register = useCallback(async f => { await post('/auth/register', { ...f, client: 'web', ...(niche && { source: `niche:${niche}` }) }); return refresh(); }, [refresh, niche]);
  const logout = useCallback(async () => { try { await post('/auth/logout'); } finally { setUser(null); } }, []);
  const value = useMemo(() => ({ user, ready, login, register, logout, refresh, niche, isStaff: !!user?.is_staff, isVendor: !!user?.vendors?.some(v => v.status !== 'rejected'), can: p => !!user && (user.permissions.includes('*') || user.permissions.includes(p)) }), [user, ready, login, register, logout, refresh, niche]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
/** Fills empty contact fields once we know who is signed in. `keys` maps form fields to account fields. */
export function usePrefill(set, keys) {
  const { user } = useAuth();
  useEffect(() => { if (user) set(f => ({ ...f, ...Object.fromEntries(Object.entries(keys).filter(([k, from]) => !f[k] && user[from]).map(([k, from]) => [k, user[from]])) })); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
}
