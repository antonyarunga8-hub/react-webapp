/* Keeps the app shell's files for speed and shows an honest offline page.
   API answers are never stored: prices, stock and orders must always be current, and account data must not stay on shared devices. */
const CACHE = 'apse-v1', SHELL = ['/offline.html', '/offline.css', '/icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const { request: r } = e, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).catch(() => caches.match('/offline.html'))); return; }
  // Built files carry a content hash in their name, so a stored copy can never be stale.
  if (u.pathname.startsWith('/static/')) e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })));
  else if (SHELL.includes(u.pathname)) e.respondWith(caches.match(r).then(hit => hit || fetch(r)));
});
