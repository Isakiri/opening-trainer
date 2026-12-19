/* ---------- start ---------- */
document.addEventListener('keydown', e => {
  if (!S.C || e.target.closest('input,textarea') || $('#layer').children.length) return;
  if (e.key === 'ArrowLeft') { navTo(G.view - 1); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { navTo(G.view + 1); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { navTo(0); e.preventDefault(); }
  else if (e.key === 'ArrowDown') { navTo(G.fens.length - 1); e.preventDefault(); }
  else if (e.key === 'h') doHint();
});
window.addEventListener('resize', () => { if (cg) cg.redrawAll(); });
applyLooks();
route();
Sync.init();
if (!inClaude() && Gist.on) { Gist.pull(); addEventListener('focus', () => { if (Date.now() - Gist.lastPull > 60000) Gist.pull(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(Gist.t); Gist.doPush(); } }); }
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !inClaude() && window.top === window && !window.SF_CDN) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__LL = { Gist, S, G, P, COURSES, startMode, openCourse, move: (san) => { const g = G.game(); const mv = g.move(san); onBoardMove(mv.from, mv.to); }, Engine };
