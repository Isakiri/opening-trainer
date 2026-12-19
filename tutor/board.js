/* Chess Tutor — board widget (chessground) with previews, drawings, eval bar and eval graph. */
'use strict';
function dests(g) { const d = new Map(); for (const m of g.moves({ verbose: true })) { if (!d.has(m.from)) d.set(m.from, []); d.get(m.from).push(m.to); } return d; }
const BRUSH = { green: 'green', red: 'red', blue: 'blue', yellow: 'yellow' };
const GLYPH = { best: '★', brilliant: '!!', good: '!', inaccuracy: '?!', mistake: '?', blunder: '??' };
// Lichess analysis link. With the game's moves (line = { start, sans }) it opens the whole game on Lichess at the shown move,
// so the earlier moves are there too; otherwise just the position.
function lichessUrl(fen, orient, line) {
  const color = 'color=' + (orient === 'b' ? 'black' : 'white');
  const key = f => f.split(' ').slice(0, 4).join(' ');
  if (line && line.sans && line.sans.length && key(line.start || START) === key(START)) {
    const g = new Chess(); let at = key(fen) === key(START) ? 0 : -1;
    for (let i = 0; i < line.sans.length; i++) { if (!safeMove(g, line.sans[i])) break; if (at < 0 && key(g.fen()) === key(fen)) at = i + 1; }
    if (at >= 0) {
      const moves = g.history().map((s, i) => (i % 2 ? '' : (i / 2 + 1) + '. ') + s).join(' ');
      return 'https://lichess.org/analysis/pgn/' + encodeURIComponent(moves) + '?' + color + '#' + at;
    }
  }
  return 'https://lichess.org/analysis/standard/' + encodeURI(fen.replace(/ /g, '_')) + '?' + color;
}
function Board(el, { orientation = 'w', onMove, coords = SET.coords } = {}) {
  const wrap = h('div', { class: 'bwrap' });
  const evalbar = h('div', { class: 'evalbar', hidden: !SET.showEval }, h('i'), h('span'));
  const boardEl = h('div', { class: 'board' });
  const pbar = h('div', { class: 'pbar', hidden: true });
  const badgeEl = h('div', { class: 'badge', hidden: true });
  wrap.append(evalbar, h('div', { class: 'bsq' }, boardEl, badgeEl));
  const lichess = h('a', { class: 'lichess', target: '_blank', rel: 'noopener', title: 'Open this position on Lichess\'s analysis board', onclick: () => { lichess.href = lichessUrl(B.shownFen || B.state.fen, B.orientation(), B.line && B.line()); } }, 'Analyse on Lichess ↗');
  lichess.href = 'https://lichess.org/analysis';
  el.append(wrap, h('div', { class: 'btools' }, lichess), pbar);
  const cg = Chessground(boardEl, {
    orientation: colorName(orientation), coordinates: coords, animation: { duration: 200 },
    highlight: { lastMove: true, check: true }, premovable: { enabled: false },
    movable: { free: false, color: undefined, showDests: true, events: { after: (o, d) => B.onMove && B.onMove(o, d) } },
    draggable: { showGhost: true }, drawable: { enabled: true, visible: true },
  });
  const B = {
    cg, el: boardEl, onMove, state: { fen: START, last: null, movable: null }, previewing: false, pinned: false,
    set(fen, last, movable) {
      this.state = { fen, last, movable }; if (this.previewing) return; this.shownFen = fen;
      const g = new Chess(fen);
      cg.set({ fen, lastMove: last || undefined, turnColor: colorName(g.turn()), check: g.inCheck() ? colorName(g.turn()) : false,
        movable: { color: movable ? colorName(movable) : undefined, dests: movable ? dests(g) : new Map() } });
    },
    orient(c) { cg.set({ orientation: colorName(c) }); },
    flip() { cg.toggleOrientation(); },
    orientation() { return cg.state.orientation === 'white' ? 'w' : 'b'; },
    draw(arrows = [], squares = []) {
      const shapes = arrows.filter(a => /^[a-h][1-8]$/.test(a.from) && /^[a-h][1-8]$/.test(a.to) && a.from !== a.to).map(a => ({ orig: a.from, dest: a.to, brush: BRUSH[a.color] || 'green' }))
        .concat(squares.filter(s => /^[a-h][1-8]$/.test(s.square)).map(s => ({ orig: s.square, brush: BRUSH[s.color] || 'yellow' })));
      this.shapes = shapes; this.paint();
    },
    paint() { if (this.previewing) return; if (!boardEl.offsetWidth) { if (!this.pp) { this.pp = 1; requestAnimationFrame(() => { this.pp = 0; if (boardEl.offsetWidth) this.paint(); }); } return; } cg.setAutoShapes((this.shapes || []).concat(this.engShapes || [])); },
    engineArrow(uci) { this.engShapes = uci ? [{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush: 'paleBlue' }] : []; this.paint(); },
    clearDraw() { this.shapes = []; this.paint(); },
    badge(square, grade) {
      badgeEl.hidden = true; if (!square || !GLYPH[grade]) return;
      const white = this.orientation() === 'w'; const f = FILES.indexOf(square[0]), r = +square[1] - 1;
      const col = white ? f : 7 - f, row = white ? 7 - r : r;
      badgeEl.style.left = `calc(${(col + 1) * 12.5}% - 15px)`; badgeEl.style.top = `calc(${row * 12.5}% - 9px)`;
      badgeEl.textContent = GLYPH[grade]; badgeEl.className = 'badge g-' + grade; badgeEl.hidden = false;
    },
    hoverSquare(sqr, on) { const m = new Map(); if (on) m.set(sqr, 'hover-sq'); cg.set({ highlight: { custom: m } }); },
    preview(fen, last, label, pin) {
      if (!fen) { if (!this.pinned) this.restore(); return; }
      this.previewing = true; this.pinned = !!pin || this.pinned && false; badgeEl.hidden = true;
      if (pin) this.pinned = true; this.shownFen = fen;
      const g = new Chess(fen);
      cg.set({ fen, lastMove: last || undefined, check: g.inCheck() ? colorName(g.turn()) : false, movable: { color: undefined, dests: new Map() } });
      pbar.hidden = false; pbar.innerHTML = '';
      pbar.append(h('span', {}, '👁 Showing the position after ', h('b', {}, label || 'that line'))); if (pin) pbar.append(h('button', { class: 'btn sm', onclick: () => this.restore(true) }, '↩ Back to the game'));
    },
    restore(force) {
      if (!this.previewing) return; if (this.pinned && !force) return;
      this.previewing = false; this.pinned = false; pbar.hidden = true; this.shownFen = this.state.fen;
      this.set(this.state.fen, this.state.last, this.state.movable); this.paint();
    },
    setEval(cp) {
      if (!SET.showEval) { evalbar.hidden = true; return; } evalbar.hidden = false;
      const flip = this.orientation() === 'b'; evalbar.classList.toggle('flip', flip);
      const i = evalbar.querySelector('i'), sp = evalbar.querySelector('span');
      if (cp == null) { i.style.height = '50%'; sp.textContent = ''; return; }
      i.style.height = winPct(cp) + '%';
      sp.textContent = isMateCp(cp) ? fmtCp(cp).replace('+', '') : (Math.abs(cp) / 100).toFixed(1);
      sp.className = (cp >= 0) !== flip ? 'lo' : 'hi';
    },
    destroy() { this.shapes = []; this.engShapes = []; try { cg.setAutoShapes([]); cg.destroy(); } catch {} },
  };
  B.onMove = onMove;
  return B;
}
// click-click square picker over a board (used by ghost puzzles, where pieces aren't where they look)
function SquarePicker(board, onPick) {
  const layer = h('div', { class: 'picker' }); let from = null;
  for (let i = 0; i < 64; i++) layer.append(h('div', { class: 'pk' }));
  const host = board.el.parentElement; host.style.position = 'relative'; host.append(layer);
  const keyAt = idx => { const r = Math.floor(idx / 8), c = idx % 8; const white = board.orientation() === 'w'; return FILES[white ? c : 7 - c] + (white ? 8 - r : r + 1); };
  [...layer.children].forEach((d, i) => d.addEventListener('click', () => {
    const k = keyAt(i);
    if (!from) { from = k; layer.querySelectorAll('.pk').forEach(x => x.classList.remove('sel')); d.classList.add('sel'); return; }
    if (from === k) { from = null; d.classList.remove('sel'); return; }
    const f = from; from = null; layer.querySelectorAll('.pk').forEach(x => x.classList.remove('sel')); onPick(f, k);
  }));
  return { remove: () => layer.remove(), reset: () => { from = null; layer.querySelectorAll('.pk').forEach(x => x.classList.remove('sel')); } };
}
// eval graph for a reviewed game; markers on the student's mistakes
function EvalGraph(gm, onPick) {
  const W = 600, H = 90; const ev = gm.an.ev; const n = ev.length - 1;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'egraph', role: 'img', 'aria-label': 'Evaluation graph' });
  const x = i => n ? (i / n) * W : 0, y = cp => H - (winPct(cp) / 100) * H;
  let d = `M0 ${H} `; ev.forEach((cp, i) => { d += `L${x(i).toFixed(1)} ${y(cp).toFixed(1)} `; }); d += `L${W} ${H} Z`;
  svg.append(svgEl('rect', { x: 0, y: 0, width: W, height: H, class: 'eg-bg' }), svgEl('path', { d, class: 'eg-white' }), svgEl('line', { x1: 0, x2: W, y1: H / 2, y2: H / 2, class: 'eg-mid' }));
  const cursor = svgEl('line', { x1: 0, x2: 0, y1: 0, y2: H, class: 'eg-cur' }); svg.append(cursor);
  const mi = moveInfo(gm) || [];
  for (const m of mi) if (m.grade === 'blunder' || m.grade === 'mistake') {
    svg.append(svgEl('circle', { cx: x(m.ply + 1), cy: y(ev[m.ply + 1]), r: m.mine ? 4.5 : 3, class: 'eg-dot ' + m.grade + (m.mine ? ' mine' : '') }));
  }
  const wrap = h('div', { class: 'egwrap', title: 'Click to jump to a move' }); wrap.append(svg);
  wrap.addEventListener('click', e => { const r = wrap.getBoundingClientRect(); const i = Math.round(((e.clientX - r.left) / r.width) * n); onPick(clamp(i, 0, n)); });
  return { el: wrap, set(ply) { const xx = x(ply); cursor.setAttribute('x1', xx); cursor.setAttribute('x2', xx); } };
}

/* ================= live engine panel (Stockfish lines next to the board) ================= */
function EnginePanel(board, { onLine } = {}) {
  let fen = null, lines = [], linesFen = null, depth = 0, paused = false, hidden = false, timer = null;
  const tog = h('button', { class: 'switch' + (SET.live ? ' on' : ''), role: 'switch', 'aria-checked': String(SET.live), 'aria-label': 'Stockfish on or off', onclick: () => { SET.live = !SET.live; saveSet(); tog.classList.toggle('on', SET.live); tog.setAttribute('aria-checked', String(SET.live)); SET.live ? start() : stopAll(); } });
  const evalEl = h('b', { class: 'ev' }, '–');
  const meta = h('small', { class: 'muted' }, 'Stockfish 19');
  const mpv = h('div', { class: 'seg', role: 'group', 'aria-label': 'Number of lines' }, [1, 2, 3, 5].map(n => h('button', { class: SET.multipv === n ? 'on' : '', onclick: e => { SET.multipv = n; saveSet(); mpv.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget)); start(); } }, String(n))));
  const arrowBtn = h('button', { class: 'icon' + (SET.arrow ? ' on' : ''), title: 'Best-move arrow', 'aria-label': 'Best-move arrow', 'aria-pressed': String(SET.arrow), onclick: () => { SET.arrow = !SET.arrow; saveSet(); arrowBtn.classList.toggle('on', SET.arrow); arrowBtn.setAttribute('aria-pressed', String(SET.arrow)); paintArrow(); } }, '↗');
  const body = h('div', { class: 'elines' });
  const el = h('div', { class: 'engp' }, h('div', { class: 'engh' }, tog, evalEl, meta, h('span', { class: 'sp' }), mpv, arrowBtn), body);
  function paintArrow() { board.engineArrow(SET.live && SET.arrow && lines[0] && lines[0].pv[0] ? lines[0].pv[0] : null); }
  function render() {
    timer = null; body.innerHTML = '';
    if (hidden) { body.append(h('div', { class: 'muted small pad' }, 'Stockfish is hidden while you work it out.')); evalEl.textContent = '?'; board.setEval(null); return; }
    if (!SET.live) { body.append(h('div', { class: 'muted small pad' }, 'Stockfish is off.')); evalEl.textContent = '–'; meta.textContent = 'Stockfish 19'; return; }
    if (Engine.failed) { body.append(h('div', { class: 'muted small pad' }, 'Stockfish isn\'t available in this browser.')); return; }
    const g = new Chess(fen); if (g.isGameOver()) { evalEl.textContent = g.isCheckmate() ? '#' : '½'; body.append(h('div', { class: 'muted small pad' }, g.isCheckmate() ? 'Checkmate.' : 'Draw.')); board.setEval(g.isCheckmate() ? (g.turn() === 'w' ? -3000 : 3000) : 0); return; }
    if (!lines.length) { body.append(h('div', { class: 'muted small pad' }, Engine.ready ? 'Thinking…' : 'Starting Stockfish…')); return; }
    const cp0 = toCp(lines[0], fen); evalEl.textContent = fmtCp(cp0); board.setEval(cp0); meta.textContent = `Stockfish 19 · depth ${depth}`;
    for (const l of lines) {
      if (!l) continue; const cp = toCp(l, fen); const sans = uciLineToSan(fen, l.pv, 12);
      const row = h('div', { class: 'eline' }, h('span', { class: 'sc ' + (cp >= 0 ? 'w' : 'b') }, fmtCp(cp)));
      const g2 = new Chess(fen); let ply = plyOf(fen);
      sans.forEach((s, i) => { const m = safeMove(g2, s); if (!m) return; const f = g2.fen(), lm = [m.from, m.to]; const lab = (ply % 2 === 0 || i === 0 ? moveLabel(ply, s) : s); ply++;
        row.append(h('span', { class: 'lm', onmouseenter: () => board.preview(f, lm, lab, false), onmouseleave: () => board.preview(null), onclick: () => onLine ? onLine(sans.slice(0, i + 1)) : board.preview(f, lm, lab, true) }, lab), ' '); });
      body.append(row);
    }
    paintArrow();
  }
  function schedule() { if (!timer) timer = setTimeout(render, 120); }
  function start() {
    Engine.stopTag('live'); if (linesFen !== fen) { lines = []; depth = 0; board.engineArrow(null); }
    if (!fen || !SET.live || paused) { render(); return; }
    const g = new Chess(fen); if (g.isGameOver()) { render(); return; }
    const f0 = fen; render();
    Engine.run(fen, { depth: SET.liveDepth, multipv: SET.multipv, tag: 'live', onLines: (ls, d) => { if (fen !== f0) return; const full = ls.filter(Boolean); if ((d >= depth || linesFen !== f0) && full.length >= Math.min(SET.multipv, new Chess(f0).moves().length)) { lines = full.slice(); linesFen = f0; depth = d; schedule(); } } })
      .then(r => { if (r && fen === f0 && r.lines.length) { lines = r.lines; linesFen = f0; depth = r.info ? r.info.depth : depth; schedule(); } });
  }
  function stopAll() { Engine.stopTag('live'); lines = []; linesFen = null; board.engineArrow(null); render(); }
  return { el, set(f) { if (f === fen) return; fen = f; start(); }, pause(hide) { paused = true; Engine.stopTag('live'); if (hide) { hidden = true; board.engineArrow(null); render(); } }, resume() { if (!paused) return; paused = false; const wasHidden = hidden; hidden = false; if (wasHidden) render(); start(); }, refresh: start, best: () => lines[0] };
}
/* ================= move table with grades and evaluations ================= */
function MoveTable({ onPick }) {
  const el = h('div', { class: 'mtable' });
  return { el, render({ sans, startPly = 0, cur, grades = [], evs = [], children }) {
    el.innerHTML = '';
    let row = null;
    sans.forEach((s, i) => {
      const ply = startPly + i;
      if (!row || ply % 2 === 0) { row = h('div', { class: 'mrow' }, h('span', { class: 'mn' }, Math.floor(ply / 2) + 1)); el.append(row); if (ply % 2 === 1) row.append(h('span', { class: 'mc empty' }, '…')); }
      const gr = grades[i] || ''; const ev = evs[i];
      row.append(h('button', { class: 'mc ' + gr + (i + 1 === cur ? ' on' : ''), onclick: () => onPick(i + 1) }, h('span', { class: 'san' }, s), GLYPH[gr] && gr !== 'best' ? h('i', { class: 'gl g-' + gr }, GLYPH[gr]) : null, ev != null ? h('small', {}, fmtCp(ev)) : null));
      if (children && children[i]) el.append(children[i]);
    });
    if (!sans.length) el.append(h('div', { class: 'muted small pad' }, 'No moves yet. Make a move on the board.'));
    const on = el.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  } };
}
