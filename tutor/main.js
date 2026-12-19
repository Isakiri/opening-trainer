/* Chess Tutor — boot. */
'use strict';
window.onSynced = () => { if (VIEW && VIEW !== 'review') go(VIEW); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const b = document.querySelector('.pbar:not([hidden]) .btn'); if (b) b.click(); } });
(function boot() {
  const [v, id] = (location.hash || '#home').slice(1).split('/');
  go(VIEWS[v] ? v : 'home', id ? { id: decodeURIComponent(id) } : {});
  Sync.init();
  const pill = $('#sfPill'); if (pill) Engine.whenReady().then(ok => { pill.className = 'spill ' + (ok ? 'ok' : 'bad'); pill.textContent = ok ? 'Stockfish 19 · ready' : 'Stockfish unavailable'; });
  // keep analysing any games that were waiting when the page closed
  const pending = Object.values(S.games).filter(g => !(g.an && g.an.done)).sort((a, b) => b.ts - a.ts).map(g => g.id);
  if (pending.length) setTimeout(() => queueAnalysis(pending), 1500);
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.SF_EMBED && !inClaude() && window.top === window && !/claude|anthropic/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
