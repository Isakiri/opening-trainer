/* ---------- engine (Stockfish in a web worker) ---------- */
const Engine = {
  w: null, ready: false, failed: false, q: [], cur: null, waiters: [],
  start() {
    if (this.w || this.failed) return;
    try {
      let url = 'vendor/stockfish-19-lite-single.js';
      if (window.SF_CDN) url = URL.createObjectURL(new Blob(['importScripts(' + JSON.stringify(window.SF_CDN) + ');'], { type: 'text/javascript' }));
      else if (window.SF_EMBED) {
        const prelude = 'const __b=atob("' + window.SF_EMBED.wasm + '");const __u=new Uint8Array(__b.length);for(let i=0;i<__b.length;i++)__u[i]=__b.charCodeAt(i);' +
          'const __f=self.fetch.bind(self);self.fetch=(u,o)=>String(u).startsWith("embedded:")?Promise.resolve(new Response(__u,{headers:{"Content-Type":"application/wasm"}})):__f(u,o);\n';
        url = URL.createObjectURL(new Blob([prelude, window.SF_EMBED.js], { type: 'text/javascript' })) + '#' + encodeURIComponent('embedded:stockfish.wasm');
      }
      this.w = new Worker(url);
      this.w.onmessage = e => this.onLine(String(e.data));
      this.w.onerror = () => this.fail();
      this.w.postMessage('uci');
      this.timeout = setTimeout(() => { if (!this.ready) this.fail(); }, window.SF_CDN ? 60000 : 25000);
    } catch { this.fail(); }
  },
  fail() { this.failed = true; this.ready = false; try { this.w && this.w.terminate(); } catch {} this.w = null; this.waiters.splice(0).forEach(f => f(false)); if (this.cur) { this.cur.resolve(null); this.cur = null; } this.q.splice(0).forEach(j => j.resolve(null)); },
  onLine(line) {
    if (line === 'uciok') { this.w.postMessage('setoption name Hash value 32'); this.w.postMessage('isready'); return; }
    if (line === 'readyok' && !this.ready) { this.ready = true; clearTimeout(this.timeout); this.waiters.splice(0).forEach(f => f(true)); this.next(); return; }
    const j = this.cur; if (!j) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      const sc = line.match(/score (cp|mate) (-?\d+)/), pv = line.match(/ pv (.+)$/), dp = line.match(/ depth (\d+)/), mp = line.match(/ multipv (\d+)/);
      if (sc && pv && !line.includes('upperbound') && !line.includes('lowerbound')) {
        const info = { type: sc[1], v: +sc[2], pv: pv[1].split(' '), depth: +(dp && dp[1]) };
        const k = mp ? +mp[1] : 1; j.lines = j.lines || []; j.lines[k - 1] = info; if (k === 1) { j.info = info; j.onInfo && j.onInfo(info); }
      }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]; this.cur = null;
      j.resolve(j.cancelled ? null : { best: best && best !== '(none)' ? best : null, info: j.info, lines: j.lines || [], fen: j.fen });
      this.next();
    }
  },
  whenReady() { this.start(); if (this.ready) return Promise.resolve(true); if (this.failed) return Promise.resolve(false); return new Promise(r => this.waiters.push(r)); },
  next() {
    if (!this.ready || this.cur || !this.q.length) return;
    const j = this.cur = this.q.shift();
    this.w.postMessage('setoption name Skill Level value ' + (j.skill ?? 20));
    this.w.postMessage('setoption name MultiPV value ' + (j.multipv || 1));
    this.w.postMessage('position fen ' + j.fen);
    this.w.postMessage('go ' + (j.movetime ? 'movetime ' + j.movetime : 'depth ' + (j.depth || 14)));
  },
  run(fen, opts = {}) {
    return new Promise(resolve => {
      this.start(); if (this.failed) return resolve(null);
      if (opts.tag) this.stopTag(opts.tag);
      this.q.push({ fen, ...opts, resolve }); this.next();
    });
  },
  stopTag(tag) { this.q = this.q.filter(j => { if (j.tag === tag) { j.resolve(null); return false; } return true; }); if (this.cur && this.cur.tag === tag) { this.cur.cancelled = true; this.w && this.w.postMessage('stop'); } },
};
// centipawns from White's point of view (mate = ±100000)
function whiteCp(info, fen) { if (!info) return null; const v = info.type === 'mate' ? (info.v > 0 ? 100000 - info.v : -100000 - info.v) : info.v; return fen.split(' ')[1] === 'w' ? v : -v; }
const fmtCp = cp => { if (cp == null) return ''; if (Math.abs(cp) >= 90000) { const n = 100000 - Math.abs(cp); return n ? (cp > 0 ? '#' : '#-') + n : (cp > 0 ? '1-0' : '0-1'); } const v = cp / 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1); };

/* ---------- board ---------- */
let cg = null;
function dests(g) { const d = new Map(); for (const m of g.moves({ verbose: true })) { if (!d.has(m.from)) d.set(m.from, []); d.get(m.from).push(m.to); } return d; }
const cname = c => c === 'w' ? 'white' : 'black';
// G = the game shown on the board: a list of positions plus which one is being viewed (for the < > arrows)
const G = {
  fens: [START], sans: [], moves: [], view: 0, movable: null,
  reset(fen = START) { this.fens = [fen]; this.sans = []; this.moves = []; this.view = 0; },
  get fen() { return this.fens[this.fens.length - 1]; },
  get atEnd() { return this.view === this.fens.length - 1; },
  game() { return new Chess(this.fen); },
  push(mv, fenAfter) { this.fens.push(fenAfter); this.sans.push(mv.san); this.moves.push(mv); this.view = this.fens.length - 1; },
  pop() { if (!this.sans.length) return; this.fens.pop(); this.sans.pop(); this.moves.pop(); this.view = this.fens.length - 1; },
};
function mountBoard(el, orientation) {
  cg = Chessground(el, {
    orientation: cname(orientation), coordinates: true, animation: { enabled: true, duration: 220 },
    highlight: { lastMove: true, check: true }, premovable: { enabled: false }, draggable: { showGhost: true },
    movable: { free: false, color: undefined, showDests: true, events: { after: (o, d) => onBoardMove(o, d) } },
    drawable: { enabled: true, visible: true, defaultSnapToValidMove: true },
  });
}
function drawBoard(shapes) {
  if (!cg) return;
  const i = G.view, fen = G.fens[i]; const g = new Chess(fen);
  const last = i > 0 ? G.moves[i - 1] : null;
  const live = G.atEnd && G.movable;
  cg.set({
    fen, turnColor: cname(g.turn()), lastMove: last ? [last.from, last.to] : undefined, check: g.inCheck() ? cname(g.turn()) : false,
    movable: { color: live && g.turn() === G.movable ? cname(G.movable) : undefined, dests: live ? dests(g) : new Map() },
  });
  cg.setAutoShapes(shapes || (G.atEnd ? S.shapes || [] : []));
  const vb = $('#viewing'); if (vb) vb.classList.toggle('hide', G.atEnd);
  updateNav(); updateEval(); renderMoveList();
}
function onBoardMove(orig, dest) {
  const g = G.game(); const piece = g.get(orig);
  const promo = piece && piece.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : undefined;
  let mv; try { mv = g.move({ from: orig, to: dest, promotion: promo }); } catch { mv = null; }
  if (!mv) { drawBoard(); return; }
  S.shapes = []; cg.setAutoShapes([]);
  if (S.mode && S.mode.onMove) S.mode.onMove(mv, g.fen()); else drawBoard();
}
function playMove(san, fenOverride) {
  const g = G.game(); const mv = g.move(san); G.push(mv, g.fen()); sound(mv.captured ? 'capture' : 'move'); drawBoard(); return mv;
}
function flash(kind) { const b = $('#board'); if (!b) return; b.classList.remove('flash-good', 'flash-bad'); void b.offsetWidth; b.classList.add('flash-' + kind); }
const arrow = (from, to, brush = 'green') => ({ orig: from, dest: to, brush });
function navTo(i) { G.view = Math.max(0, Math.min(G.fens.length - 1, i)); drawBoard(); }
function updateNav() { const l = $('#navL'), r = $('#navR'); if (l) l.disabled = G.view <= 0; if (r) r.disabled = G.atEnd; }

/* ---------- eval bar ---------- */
let evalT = null;
function updateEval() {
  const bar = $('#evalbar'); if (!bar) return;
  bar.classList.toggle('hide', !SET.evalBar);
  if (!SET.evalBar) return;
  const fen = G.fens[G.view]; const g = new Chess(fen);
  let cp = bookEval(fen);
  if (g.isCheckmate()) cp = g.turn() === 'w' ? -100000 : 100000; else if (g.isDraw() || g.isStalemate()) cp = 0;
  if (cp != null) return setEvalBar(cp, true);
  setEvalBar(null);
  clearTimeout(evalT);
  evalT = setTimeout(() => Engine.run(fen, { depth: 16, tag: 'evalbar' }).then(r => { if (r && r.info && G.fens[G.view] === fen) setEvalBar(whiteCp(r.info, fen), false); }), 250);
}
function setEvalBar(cp, book) {
  const bar = $('#evalbar'); if (!bar) return;
  const w = bar.querySelector('.w'); const lo = bar.querySelector('.lo'), hi = bar.querySelector('.hi');
  bar.classList.toggle('flip', S.C && S.C.color === 'b');
  if (cp == null) { lo.textContent = hi.textContent = ''; bar.title = 'Evaluating…'; return; }
  const pct = Math.abs(cp) >= 90000 ? (cp > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
  w.style.height = pct + '%';
  const txt = fmtCp(cp).replace('+', '').replace('−', '');
  // label sits on the side that is better, at the bottom/top edge of the bar
  const whiteBetter = cp >= 0; const flip = S.C && S.C.color === 'b';
  lo.textContent = ''; hi.textContent = '';
  if ((whiteBetter && !flip) || (!whiteBetter && flip)) lo.textContent = txt; else hi.textContent = txt;
  lo.style.color = whiteBetter ? '#222' : '#ddd'; hi.style.color = whiteBetter ? '#222' : '#ddd';
  bar.title = `${fmtCp(cp)} (${book ? 'Stockfish 17.1, deep analysis' : 'live engine'})`;
}
