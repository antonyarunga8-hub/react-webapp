// First-party measurement. Nothing is sent, and no visitor id exists, until the visitor says yes.
import { post } from './api';

const KEY = 'apse_consent', ID = 'apse_visitor', UTM = 'apse_utm';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const consent = () => get(KEY); // 'yes' | 'no' | null
export function setConsent(v) { try { localStorage.setItem(KEY, v); if (v !== 'yes') localStorage.removeItem(ID); } catch { /* storage blocked: treated as no */ } window.dispatchEvent(new Event('apse:consent')); }
function visitor() { let v = get(ID); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); try { localStorage.setItem(ID, v); } catch { /* ignore */ } } return v; }
/** Campaign tags from the landing address, kept for this visit so an order can be credited to its campaign. */
export function utm() {
  try {
    const q = new URLSearchParams(window.location.search), now = {};
    ['source', 'medium', 'campaign'].forEach(k => { const v = q.get(`utm_${k}`); if (v) now[k] = v.slice(0, 100); });
    if (Object.keys(now).length) sessionStorage.setItem(UTM, JSON.stringify(now));
    return JSON.parse(sessionStorage.getItem(UTM)) || {};
  } catch { return {}; }
}
export function track(name, props = {}) {
  if (consent() !== 'yes') return;
  post('/events', { name, visitor: visitor(), path: window.location.pathname.slice(0, 300), props, utm: utm() }).catch(() => {});
}
