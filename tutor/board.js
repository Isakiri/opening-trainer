/* Chess Tutor — board widget (chessground) with previews, drawings, eval bar and eval graph. */
'use strict';
function dests(g) { const d = new Map(); for (const m of g.moves({ verbose: true })) { if (!d.has(m.from)) d.set(m.from, []); d.get(m.from).push(m.to); } return d; }
const BRUSH = { green: 'green', red: 'red', blue: 'blue', yellow: 'yellow' };
function Board(el, { orientation = 'w', onMove, coords = SET.coords } = {}) {
  const wrap = h('div', { class: 'bwrap' });
  const evalbar = h('div', { class: 'evalbar', hidden: !SET.showEval }, h('i'), h('span'));
  const boardEl = h('div', { class: 'board' });
  const pbar = h('div', { class: 'pbar', hidden: true });
  wrap.append(evalbar, h('div', { class: 'bsq' }, boardEl));
  el.append(wrap, pbar);
  const cg = Chessground(boardEl, {
    orientation: colorName(orientation), coordinates: coords, animation: { duration: 200 },
    highlight: { lastMove: true, check: true }, premovable: { enabled: false },
    movable: { free: false, color: undefined, showDests: true, events: { after: (o, d) => B.onMove && B.onMove(o, d) } },
    draggable: { showGhost: true }, drawable: { enabled: true, visible: true },
  });
  const B = {
    cg, el: boardEl, onMove, state: { fen: START, last: null, movable: null }, previewing: false, pinned: false,
    set(fen, last, movable) {
      this.state = { fen, last, movable }; if (this.previewing) return;
      const g = new Chess(fen);
      cg.set({ fen, lastMove: last || undefined, turnColor: colorName(g.turn()), check: g.inCheck() ? colorName(g.turn()) : false,
        movable: { color: movable ? colorName(movable) : undefined, dests: movable ? dests(g) : new Map() } });
    },
    orient(c) { cg.set({ orientation: colorName(c) }); },
    flip() { cg.toggleOrientation(); },
    orientation() { return cg.state.orientation === 'white' ? 'w' : 'b'; },
    draw(arrows = [], squares = []) {
      const shapes = arrows.filter(a => /^[a-h][1-8]$/.test(a.from) && /^[a-h][1-8]$/.test(a.to)).map(a => ({ orig: a.from, dest: a.to, brush: BRUSH[a.color] || 'green' }))
        .concat(squares.filter(s => /^[a-h][1-8]$/.test(s.square)).map(s => ({ orig: s.square, brush: BRUSH[s.color] || 'yellow' })));
      this.shapes = shapes; cg.setAutoShapes(shapes);
    },
    clearDraw() { this.shapes = []; cg.setAutoShapes([]); },
    hoverSquare(sqr, on) { const m = new Map(); if (on) m.set(sqr, 'hover-sq'); cg.set({ highlight: { custom: m } }); },
    preview(fen, last, label, pin) {
      if (!fen) { if (!this.pinned) this.restore(); return; }
      this.previewing = true; this.pinned = !!pin || this.pinned && false;
      if (pin) this.pinned = true;
      const g = new Chess(fen);
      cg.set({ fen, lastMove: last || undefined, check: g.inCheck() ? colorName(g.turn()) : false, movable: { color: undefined, dests: new Map() } });
      pbar.hidden = false; pbar.innerHTML = '';
      pbar.append(h('span', {}, '👁 Showing the position after ', h('b', {}, label || 'that line'))); if (pin) pbar.append(h('button', { class: 'btn sm', onclick: () => this.restore(true) }, '↩ Back to the game'));
    },
    restore(force) {
      if (!this.previewing) return; if (this.pinned && !force) return;
      this.previewing = false; this.pinned = false; pbar.hidden = true;
      this.set(this.state.fen, this.state.last, this.state.movable); cg.setAutoShapes(this.shapes || []);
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
    destroy() { try { cg.destroy(); } catch {} },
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
