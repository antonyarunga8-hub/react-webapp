import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, isNotConfigured } from '../lib/api';
import { setMarket } from '../lib/format';

const ConfigContext = createContext({ status: 'loading' });
/** Market, tax, shipping and payment settings from the server. `status`: loading | ready | not_configured | down */
export function ConfigProvider({ children }) {
  const [state, set] = useState({ status: 'loading' });
  const load = useCallback(() => api('/config').then(c => { setMarket(c.market); set({ status: 'ready', ...c }); }, e => set({ status: isNotConfigured(e) ? 'not_configured' : 'down' })), []);
  useEffect(() => { load(); }, [load]);
  return <ConfigContext.Provider value={useMemo(() => ({ ...state, retry: load }), [state, load])}>{children}</ConfigContext.Provider>;
}
export const useConfig = () => useContext(ConfigContext);
