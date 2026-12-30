import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, del, put } from '../lib/api';
import { useAuth } from './AuthContext';
import { useConfig } from './ConfigContext';

const KEY = 'apse_saved', UUID = /^[0-9a-f-]{36}$/i;
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } };
const write = v => { try { if (v.length) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } };

const WishlistContext = createContext();
/** Saved product ids: on this device for guests, on the account once signed in. */
export function WishlistProvider({ children }) {
  const { user, ready } = useAuth(), { status } = useConfig(), [ids, setIds] = useState(read), was = useRef(null), userId = user?.id;
  useEffect(() => {
    if (!ready || status !== 'ready') return;
    (async () => {
      let guest = read();
      try { // the old site stored whole products under another key
        const old = JSON.parse(localStorage.getItem('apse_wishlist'));
        if (Array.isArray(old) && old.length) { const f = await Promise.all(old.slice(0, 50).map(p => api(`/products/${encodeURIComponent(p.id)}`).then(x => x.id, () => null))); guest = [...new Set([...guest, ...f.filter(Boolean)])]; }
        localStorage.removeItem('apse_wishlist');
      } catch { /* nothing usable */ }
      if (userId) {
        was.current = userId;
        await Promise.all(guest.filter(x => UUID.test(x)).map(x => put(`/wishlist/${x}`).catch(() => {}))); write([]);
        try { setIds((await api('/wishlist')).product_ids); } catch { /* keep what we have */ }
      } else { const list = was.current ? [] : guest; was.current = null; write(list); setIds(list); }
    })();
  }, [ready, status, userId]);
  const toggle = useCallback(async id => {
    const on = !ids.includes(id), next = on ? [id, ...ids] : ids.filter(x => x !== id);
    setIds(next);
    if (!userId) { write(next); return on; }
    try { await (on ? put(`/wishlist/${id}`) : del(`/wishlist/${id}`)); } catch (e) { setIds(ids); throw e; }
    return on;
  }, [ids, userId]);
  return <WishlistContext.Provider value={useMemo(() => ({ ids, count: ids.length, has: id => ids.includes(id), toggle }), [ids, toggle])}>{children}</WishlistContext.Provider>;
}
export const useWishlist = () => useContext(WishlistContext);
