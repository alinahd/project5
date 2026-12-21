/* Keeps the app's own files on this device so it can open with no signal. Network first: when you're online you always get the current files;
   the saved copy is only used when the network fails. Maps tiles and photos from other sites are not saved. Trip data lives in localStorage, not here. */
const CACHE = 'ta-shell-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return;   // never keep account or weather answers
  e.respondWith(fetch(r).then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; }).catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
});
