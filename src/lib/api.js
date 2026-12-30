/**
 * The one place the web app talks to the server.
 * The session lives in an httpOnly cookie, so no token is ever visible to JavaScript.
 * Same-origin by default; put /api behind the same host as the site so the cookie is first-party (see docs/DEPLOYMENT.md).
 */
const ROOT = `${(process.env.REACT_APP_API_URL || '').replace(/\/+$/, '')}/api/v1`;

export class ApiError extends Error {
  constructor(status, code, message, fields) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.fields = fields || {}; }
}
/** True when no API answers at this address, as opposed to an API that is having trouble. */
export const isNotConfigured = e => e?.code === 'not_configured';

export const apiUrl = path => ROOT + path;
export const query = params => { const q = new URLSearchParams(); Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.set(k, v); }); const s = q.toString(); return s ? `?${s}` : ''; };

export async function api(path, { method = 'GET', body, headers, signal } = {}) {
  let res;
  const file = typeof Blob !== 'undefined' && body instanceof Blob;
  try {
    res = await fetch(ROOT + path, {
      method, signal, credentials: 'include',
      headers: { 'X-Apse-Client': 'web', ...(body !== undefined && { 'Content-Type': file ? 'application/octet-stream' : 'application/json' }), ...headers },
      body: body === undefined ? undefined : file ? body : JSON.stringify(body),
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'offline', 'We could not reach the shop. Check your connection and try again.');
  }
  if (res.status === 204) return null;
  const json = (res.headers.get('content-type') || '').includes('json');
  if (!json) {
    // A static host answers unknown paths with a page (200) or a 404/405, never with JSON.
    if ((res.ok || res.status === 404) && method === 'GET') { const p = (await import('./preview')).preview(path); if (p) return p; }
    if (res.ok || res.status === 404 || res.status === 405) throw new ApiError(res.status, 'not_configured', 'Online ordering is not switched on yet.');
    throw new ApiError(res.status, 'server_error', 'Something went wrong on our side. Try again in a moment.');
  }
  const data = await res.json();
  if (!res.ok) {
    const e = data?.error || {};
    if (res.status === 401 && e.code !== 'bad_credentials' && e.code !== 'otp_required' && e.code !== 'bad_otp') window.dispatchEvent(new Event('apse:signed-out'));
    throw new ApiError(res.status, e.code || 'error', e.message || 'Something went wrong. Try again.', e.fields);
  }
  return data;
}
export const post = (path, body = {}, headers) => api(path, { method: 'POST', body, headers });
export const put = (path, body = {}) => api(path, { method: 'PUT', body });
export const patch = (path, body = {}) => api(path, { method: 'PATCH', body });
export const del = path => api(path, { method: 'DELETE' });
export const uploadFile = (file, params) => api(`/media${query({ name: file.name, ...params })}`, { method: 'POST', body: file });

export const newKey = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);
