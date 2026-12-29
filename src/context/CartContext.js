import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, post, put } from '../lib/api';
import { track } from '../lib/analytics';
import { useAuth } from './AuthContext';
import { useConfig } from './ConfigContext';

const KEY = 'apse_basket';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.filter(i => i && typeof i.variant_id === 'string' && Number.isInteger(i.qty) && i.qty > 0) : []; } catch { return []; } };
const write = items => { try { if (items.length) localStorage.setItem(KEY, JSON.stringify(items)); else localStorage.removeItem(KEY); } catch { /* storage blocked: basket lasts for this visit */ } };
/** Baskets saved by the old site named products by their old id. Look each up once and keep what still exists. */
async function upgradeLegacyBasket() {
  let old; try { old = JSON.parse(localStorage.getItem('apse_cart')); } catch { old = null; }
  if (!Array.isArray(old) || !old.length) return [];
  const found = await Promise.all(old.slice(0, 50).map(i => api(`/products/${encodeURIComponent(i.id)}`).then(p => p.default_variant && { variant_id: p.default_variant.id, qty: Math.max(1, Math.floor(Number(i.qty)) || 1) }, () => null)));
  try { localStorage.removeItem('apse_cart'); } catch { /* ignore */ }
  return found.filter(Boolean);
}

const CartContext = createContext();
/** A basket holds only which variants and how many. Prices, stock, tax and shipping always come from the server's quote. */
export function CartProvider({ children }) {
  const { user, ready } = useAuth(), { status } = useConfig();
  const [items, setItems] = useState(read), [quote, setQuote] = useState(null), [error, setError] = useState(null), [loading, setLoading] = useState(true);
  const [channel, setChannel] = useState('retail'), [promo, setPromo] = useState('');
  const seq = useRef(0), latest = useRef(items), queue = useRef(Promise.resolve()), userId = user?.id, prevUser = useRef(null);
  latest.current = items;

  const price = useCallback(async list => {
    const n = ++seq.current; setLoading(true);
    try {
      const q = userId ? await api(`/cart?channel=${channel}${promo ? `&promo=${encodeURIComponent(promo)}` : ''}`) : await post('/cart/quote', { items: list, channel, ...(promo && { promo }) });
      if (n !== seq.current) return;
      setQuote(q); setError(null);
      if (userId) setItems(q.groups.flatMap(g => g.lines.map(l => ({ variant_id: l.variant_id, qty: l.qty }))));
    } catch (e) { if (n === seq.current) setError(e); } finally { if (n === seq.current) setLoading(false); }
  }, [userId, channel, promo]);

  useEffect(() => {
    if (!ready || status === 'loading') return;
    if (status !== 'ready') { setLoading(false); return; }
    (async () => {
      const old = await upgradeLegacyBasket(), guest = read();
      old.forEach(o => { if (!guest.some(g => g.variant_id === o.variant_id)) guest.push(o); });
      if (userId) {
        prevUser.current = userId;
        if (guest.length) try { await post('/cart/merge', { items: guest }); write([]); } catch { write(guest); }
        await price();
      } else {
        const list = prevUser.current ? [] : guest; // signing out must not leave the account's basket behind
        prevUser.current = null; write(list); setItems(list); await price(list);
      }
    })();
  }, [ready, status, userId, price]);

  const setQty = useCallback((variantId, qty) => {
    const next = qty > 0 ? (latest.current.some(i => i.variant_id === variantId) ? latest.current.map(i => (i.variant_id === variantId ? { ...i, qty } : i)) : [...latest.current, { variant_id: variantId, qty }]) : latest.current.filter(i => i.variant_id !== variantId);
    latest.current = next; setItems(next); if (!userId) write(next);
    // One write at a time, in order, so quick taps cannot finish out of sequence.
    const job = queue.current.then(async () => { try { if (userId) await put(`/cart/items/${variantId}`, { qty }); } finally { await price(latest.current); } });
    queue.current = job.catch(() => {}); return job;
  }, [userId, price]);
  const add = useCallback((variantId, qty = 1, product) => { track('add_to_cart', { product: product?.slug || '', qty }); return setQty(variantId, (latest.current.find(i => i.variant_id === variantId)?.qty || 0) + qty); }, [setQty]);
  const clear = useCallback(() => Promise.all(latest.current.map(i => setQty(i.variant_id, 0))), [setQty]);
  const refresh = useCallback(() => price(latest.current), [price]);

  const value = useMemo(() => ({ items, quote, loading, error, count: items.reduce((s, i) => s + i.qty, 0), add, setQty, remove: id => setQty(id, 0), clear, refresh, channel, setChannel, promo, setPromo }), [items, quote, loading, error, add, setQty, clear, refresh, channel, promo]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export const useCart = () => useContext(CartContext);
