// Offline support: network first (so updates show up straight away), cached copy when offline.
const V = 'linelab-b36641e37f';
const FILES = ["./","app.js","data.js","icon-192.png","icon-512.png","icon.svg","index.html","manifest.webmanifest","pieces.css","pieces/ivory/bB.svg","pieces/ivory/bK.svg","pieces/ivory/bN.svg","pieces/ivory/bP.svg","pieces/ivory/bQ.svg","pieces/ivory/bR.svg","pieces/ivory/wB.svg","pieces/ivory/wK.svg","pieces/ivory/wN.svg","pieces/ivory/wP.svg","pieces/ivory/wQ.svg","pieces/ivory/wR.svg","pieces/lichess/bB.svg","pieces/lichess/bK.svg","pieces/lichess/bN.svg","pieces/lichess/bP.svg","pieces/lichess/bQ.svg","pieces/lichess/bR.svg","pieces/lichess/wB.svg","pieces/lichess/wK.svg","pieces/lichess/wN.svg","pieces/lichess/wP.svg","pieces/lichess/wQ.svg","pieces/lichess/wR.svg","pieces/staunty/bB.svg","pieces/staunty/bK.svg","pieces/staunty/bN.svg","pieces/staunty/bP.svg","pieces/staunty/bQ.svg","pieces/staunty/bR.svg","pieces/staunty/wB.svg","pieces/staunty/wK.svg","pieces/staunty/wN.svg","pieces/staunty/wP.svg","pieces/staunty/wQ.svg","pieces/staunty/wR.svg","style.css","vendor/chess.global.js","vendor/chessground.base.css","vendor/chessground.global.js","vendor/stockfish-19-lite-single.js","vendor/stockfish-19-lite-single.wasm"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || Response.error())));
});
