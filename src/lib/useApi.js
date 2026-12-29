import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/** Loads `path` and reloads when it changes. A null path loads nothing. Late answers to an old path are dropped. */
export function useApi(path, { keep = false } = {}) {
  const [state, set] = useState({ data: null, error: null, loading: !!path });
  const [tick, setTick] = useState(0);
  const keepRef = useRef(keep); keepRef.current = keep;
  useEffect(() => {
    if (!path) { set({ data: null, error: null, loading: false }); return undefined; }
    const c = new AbortController();
    set(s => ({ data: keepRef.current ? s.data : null, error: null, loading: true }));
    api(path, { signal: c.signal }).then(data => set({ data, error: null, loading: false }), error => { if (error.name !== 'AbortError') set({ data: null, error, loading: false }); });
    return () => c.abort();
  }, [path, tick]);
  const reload = useCallback(() => { keepRef.current = true; setTick(t => t + 1); }, []);
  return { ...state, reload, setData: useCallback(data => set({ data, error: null, loading: false }), []) };
}

/** Runs a write once at a time and holds its error and field errors for the form. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState(null), running = useRef(false);
  const run = useCallback(async fn => {
    if (running.current) return undefined;
    running.current = true; setBusy(true); setError(null);
    try { return await fn(); } catch (e) { setError(e); return undefined; } finally { running.current = false; setBusy(false); }
  }, []);
  return { busy, error, run, setError, fields: error?.fields || {} };
}

export function useTitle(title) { useEffect(() => { document.title = title ? `${title} | ApseShopping` : 'ApseShopping'; }, [title]); }
export function useDebounced(value, ms = 300) { const [v, set] = useState(value); useEffect(() => { const t = setTimeout(() => set(value), ms); return () => clearTimeout(t); }, [value, ms]); return v; }
