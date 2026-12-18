// Offline support: cache everything on install, serve cache first, refresh in the background.
const V = 'ot2-c7367cb323';
const FILES = ["./","app.js","data.js","icon-192.png","icon-512.png","icon.svg","index.html","manifest.webmanifest","style.css","vendor/chess.global.js","vendor/chessground.base.css","vendor/chessground.brown.css","vendor/chessground.cburnett.css","vendor/chessground.global.js","vendor/stockfish-19-lite-single.js","vendor/stockfish-19-lite-single.wasm"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
