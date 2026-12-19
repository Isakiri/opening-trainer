/* ---------- session + routing ---------- */
const S = { C: null, mode: null, modeKey: null, shapes: [], timers: [] };
function clearTimers() { S.timers.forEach(t => { clearTimeout(t); clearInterval(t); }); S.timers = []; Engine.stopTag('arena'); Engine.stopTag('grade'); Engine.stopTag('evalbar'); }
const later = (fn, ms) => { const tok = S.token; const t = setTimeout(() => { if (S.token === tok) fn(); }, ms); S.timers.push(t); return t; };
function route() {
  const m = location.hash.match(/^#\/?(\w+)/);
  if (m && courseById[m[1]]) openCourse(courseById[m[1]]); else renderHome();
}
function rerender() { if (S.C) { renderPanel(); renderTop(); } else renderHome(); }
window.addEventListener('hashchange', route);

/* ---------- modal layer ---------- */
function openModal(title, ...body) {
  const close = () => { layer.innerHTML = ''; document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') close(); };
  const layer = $('#layer');
  const m = h('div', { class: 'modal', role: 'dialog', 'aria-label': title }, h('div', { class: 'mh' }, h('h2', {}, title), h('button', { class: 'x', 'aria-label': 'Close', onclick: close }, '×')), h('div', { class: 'mb' }, body));
  const scrim = h('div', { class: 'scrim', onclick: e => { if (e.target === scrim) close(); } }, m);
  layer.innerHTML = ''; layer.append(scrim); document.addEventListener('keydown', esc);
  return { close, el: m };
}
const closeModal = () => { $('#layer').innerHTML = ''; };
function confirmBox(q, yes, fn) { const m = openModal(q, h('div', { style: 'display:flex;gap:10px;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn pri', onclick: () => { m.close(); fn(); } }, yes))); }

/* ---------- home ---------- */
function miniBoard(el, fen, color) { Chessground(el, { fen, orientation: cname(color), viewOnly: true, coordinates: false }); }
function renderHome() {
  S.token = Symbol(); clearTimers(); S.C = null; S.mode = null; cg = null;
  const app = $('#app'); app.innerHTML = '';
  const totalDue = COURSES.reduce((s, C) => s + courseStats(C).due, 0);
  const st = streak();
  app.append(h('div', { class: 'home' },
    h('div', { class: 'brand' }, h('div', { class: 'mark' }, '♞'), h('h1', {}, 'Line Lab'), h('div', { class: 'sp' }),
      h('span', { class: 'syncpill' }, h('i', { 'data-sync': '', 'data-s': Sync.state }), h('span', { 'data-synctext': '' }, Sync.label())),
      h('button', { class: 'ib sq', 'aria-label': 'Settings', title: 'Settings', onclick: () => openSettings() }, icon('gear'))),
    h('p', { class: 'sub' }, 'Pick a course. Learn new lines with the coach, then keep them sharp with Practice, Drill, Time, Puzzles and Arena.'),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', {}, st), h('span', {}, st === 1 ? 'day streak' : 'day streak')),
      h('div', { class: 'stat' }, h('b', {}, totalDue), h('span', {}, 'moves due')),
      h('div', { class: 'stat' }, h('b', {}, Object.keys(P.disc).length), h('span', {}, 'lines discovered'))),
    h('div', { class: 'courses' }, COURSES.map(C => {
      const s = courseStats(C); const th = h('div', { class: 'thumb' });
      const card = h('button', { class: 'course-card', onclick: () => { location.hash = '#' + C.id; } }, th,
        h('div', { class: 'body' },
          h('div', { class: 'side' }, h('i', { style: `background:${C.color === 'w' ? '#eee' : '#222'}` }), `You play ${C.color === 'w' ? 'White' : 'Black'} · ${C.lines.length} lines`),
          h('h3', {}, C.name), h('p', {}, C.blurb),
          h('div', { class: 'bar' }, h('i', { style: `width:${s.lines ? 100 * s.disc / s.lines : 0}%` })),
          h('div', { class: 'meta' }, h('span', {}, `${TIERS[depthOf(C)].name} · ${s.disc}/${s.lines} discovered`), s.due ? h('span', { class: 'due' }, `${s.due} due`) : h('span', {}, s.disc ? 'All caught up' : 'Not started'))));
      requestAnimationFrame(() => miniBoard(th, thumbFen(C), C.color));
      return card;
    })),
    h('div', { class: 'foot' }, 'Lines checked move by move with Stockfish 17.1. Board by chessground (lichess.org, GPL-3.0), rules by chess.js (BSD-2), in-browser engine Stockfish (GPL-3.0). Piece sets from lichess.org: cburnett (GPL-2.0+), Staunty by sadsnake1 (CC BY-NC-SA 4.0), Shahi Ivory by Tamer Karatekin.')));
}

/* ---------- course page ---------- */
const MODES = [
  { k: 'practice', name: 'Practice', icon: 'practice', need: 1, desc: 'Spaced repetition: replay the moves that are due today.' },
  { k: 'drill', name: 'Drill', icon: 'drill', need: 2, desc: 'Play one line from memory until it is perfect.' },
  { k: 'time', name: 'Time', icon: 'time', need: 3, desc: 'Play as many correct moves as you can in 90 seconds.' },
  { k: 'puzzles', name: 'Puzzles', icon: 'puzzle', need: 3, desc: 'Your opponent leaves the book with a mistake. Punish it.' },
  { k: 'arena', name: 'Arena', icon: 'arena', need: 5, desc: 'Play a full game against Stockfish. Every move is graded.' },
];
const modeLocked = (C, m) => linesIn(C).filter(isDisc).length < m.need;
function openCourse(C) {
  S.token = Symbol(); clearTimers(); S.C = C; S.mode = null; S.shapes = [];
  const app = $('#app'); app.innerHTML = '';
  const nav = (id, ic, label, fn, cls = '') => h('button', { class: 'ib ' + cls, id, 'aria-label': label, title: label, onclick: fn }, icon(ic), h('span', { class: 'lbl' }, label));
  app.append(h('div', { class: 'course' },
    h('div', { class: 'ctop' }, h('button', { class: 'back', 'aria-label': 'All courses', title: 'All courses', onclick: () => { location.hash = ''; } }, '‹'),
      h('div', { class: 'ttl' }, h('b', { id: 'ctitle' }, C.name), h('div', { class: 'bar' }, h('i', { id: 'cbar' }))),
      h('button', { class: 'chip', id: 'depthChip', onclick: () => openDepth(C) }, ''),
      h('span', { class: 'syncpill', title: Sync.label() }, h('i', { 'data-sync': '', 'data-s': Sync.state }))),
    h('div', { class: 'stage' },
      h('div', { class: 'boardcol' },
        h('div', { class: 'boardrow' }, h('div', { class: 'evalbar', id: 'evalbar' }, h('div', { class: 'w' }), h('span', { class: 'hi' }), h('span', { class: 'lo' })),
          h('div', { class: 'bsz' }, h('div', { class: 'board', id: 'board' }, h('div', { id: 'cgwrap', style: 'width:100%;height:100%' }), h('div', { class: 'viewing hide', id: 'viewing' }, 'Looking back · press › to return')))),
        h('div', { class: 'bottombar' },
          h('div', { class: 'grp' }, nav('navGear', 'gear', 'Settings', () => openSettings(), 'sq'), nav('navMode', 'grid', 'Mode', () => openModeSheet(), 'mode')),
          h('div', { class: 'grp' }, nav('navHint', 'bulb', 'Hint', () => doHint(), 'hint')),
          h('div', { class: 'grp' }, nav('navL', 'left', 'Back', () => navTo(G.view - 1), 'sq'), nav('navR', 'right', 'Forward', () => navTo(G.view + 1), 'sq')))),
      h('div', { class: 'panel' },
        h('div', { class: 'coach' }, h('div', { class: 'avatar' }, coachFace()), h('div', { class: 'bubble', id: 'bubble', 'aria-live': 'polite' })),
        h('div', { class: 'session hide', id: 'session' }),
        h('button', { class: 'learnbtn', id: 'learnBtn', onclick: () => startMode('learn') }),
        h('div', { class: 'tiles', id: 'tiles' }),
        h('div', { class: 'moves', id: 'moves' })))));
  mountBoard($('#cgwrap'), C.color);
  G.reset(); G.movable = null; drawBoard();
  renderTop(); renderPanel();
  const s = courseStats(C);
  say(null, h('p', {}, s.disc ? `Welcome back. ${s.due ? `You have ${plural(s.due, 'move')} to practice.` : 'Nothing is due right now.'} Pick a mode below, or keep learning new lines.` : `This is ${C.name}. You play ${C.color === 'w' ? 'White' : 'Black'}. Press Learn and I'll walk you through the first line, move by move.`));
  if (!P.depth[C.id] && !S.depthAsked) { S.depthAsked = true; setTimeout(() => openDepth(C, true), 250); }
}
function renderTop() {
  const C = S.C; if (!C) return; const s = courseStats(C);
  const chip = $('#depthChip'); if (chip) chip.textContent = `${TIERS[depthOf(C)].name} · ${s.disc}/${s.lines}`;
  const bar = $('#cbar'); if (bar) bar.style.width = (s.lines ? 100 * s.disc / s.lines : 0) + '%';
}
function renderPanel() {
  const C = S.C; if (!C) return; const s = courseStats(C);
  const nl = nextLearnLine(C); const lb = $('#learnBtn');
  if (lb) { lb.innerHTML = ''; lb.classList.toggle('on', S.modeKey === 'learn'); lb.append(svgWrap(icon('learn')), h('div', {}, h('b', {}, 'Learn'), h('small', {}, `${s.disc}/${s.lines} discovered${nl ? ' · Next: ' + nl.name : ' · All done at this depth'}`)), h('span', { class: 'go' }, '›')); }
  const tiles = $('#tiles'); if (!tiles) return; tiles.innerHTML = '';
  for (const m of MODES) {
    const locked = modeLocked(C, m); const n = P.modes[C.id + ':' + m.k] || 0; const f = n >= 15 ? 3 : n >= 5 ? 2 : n >= 1 ? 1 : 0;
    const due = m.k === 'practice' && !locked ? s.due : 0;
    tiles.append(h('button', { class: 'tile' + (locked ? ' locked' : '') + (S.modeKey === m.k ? ' on' : ''), title: locked ? `Discover ${m.need} lines to unlock` : m.desc, onclick: () => locked ? toast(`Discover ${m.need - s.disc} more line${m.need - s.disc === 1 ? '' : 's'} to unlock ${m.name}`) : startMode(m.k) },
      locked ? (() => { const l = icon('lock'); l.classList.add('lock'); return l; })() : null, due ? h('span', { class: 'cnt' }, due) : null,
      icon(m.icon), h('b', {}, m.name), h('div', { class: 'dots' }, [0, 1, 2].map(i => h('i', { class: i < f ? 'f' : '' })))));
  }
}
const svgWrap = s => { const d = h('span', { style: 'display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#0000001f' }); s.style.width = '24px'; s.style.height = '24px'; d.append(s); return d; };

/* ---------- coach bubble ---------- */
function say(tag, ...paras) { const b = $('#bubble'); if (!b) return; b.innerHTML = ''; if (tag) b.append(h('span', { class: 'tag ' + tag[0] }, tag[1])); b.append(...paras.flat().filter(Boolean)); b.scrollTop = 0; }
const P_ = (...k) => h('p', {}, ...k);
const mvTag = (ply, san) => h('span', { class: 'mv' }, moveNum(ply) + ' ' + san);
function session(...kids) { const s = $('#session'); if (!s) return; s.innerHTML = ''; const k = kids.flat().filter(Boolean); s.classList.toggle('hide', !k.length); s.append(...k); }
function renderMoveList() {
  const el = $('#moves'); if (!el) return; el.innerHTML = '';
  const startPly = (() => { const f = G.fens[0].split(' '); return (parseInt(f[5]) - 1) * 2 + (f[1] === 'b' ? 1 : 0); })();
  G.sans.forEach((san, i) => {
    const ply = startPly + i; if (ply % 2 === 0 || i === 0) el.append(h('span', { class: 'n' }, moveNum(ply)));
    const mine = S.C && ((ply % 2 === 0) === (S.C.color === 'w'));
    el.append(h('button', { class: (mine ? 'me' : '') + (G.view === i + 1 ? ' cur' : ''), onclick: () => navTo(i + 1) }, san));
  });
}

/* ---------- training depth ---------- */
function openDepth(C, first) {
  let pick = depthOf(C);
  const opts = h('div', { class: 'depth-opts' });
  const draw = () => { opts.innerHTML = ''; for (const [k, t] of Object.entries(TIERS)) opts.append(h('button', { class: 'depth-opt' + (pick === k ? ' on' : ''), onclick: () => { pick = k; draw(); btn.textContent = `Continue with ${TIERS[pick].name} ›`; } }, h('div', { class: 'ic' }, k), h('div', {}, h('b', {}, t.name), h('small', {}, t.sub)), h('span', { class: 'n' }, plural(linesIn(C, k).length, 'line')))); };
  const btn = h('button', { class: 'btn pri block', onclick: () => { P.depth[C.id] = pick; saveP(); m.close(); renderTop(); renderPanel(); toast(`${TIERS[pick].name}: ${plural(linesIn(C).length, 'line')}`); } }, `Continue with ${TIERS[pick].name} ›`);
  draw();
  const m = openModal('How deep do you want to go?', h('p', { class: 'desc' }, `${C.name} · ${C.lines.length} lines. You can change this any time. Progress on all lines is kept when you switch.`), opts,
    h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin-top:16px' }, btn, first ? h('button', { class: 'btn ghost block', onclick: () => m.close() }, 'Maybe later') : null));
}

/* ---------- mode sheet ---------- */
function openModeSheet() {
  const C = S.C; const s = courseStats(C);
  const list = h('div', { class: 'modelist' },
    h('button', { onclick: () => { m.close(); startMode('learn'); } }, icon('learn'), h('div', {}, h('b', {}, 'Learn'), h('small', {}, `Discover new lines with the coach (${s.disc}/${s.lines})`))),
    MODES.map(md => { const lk = modeLocked(C, md); return h('button', { class: lk ? 'locked' : '', onclick: () => { if (lk) return toast(`Discover ${md.need} lines to unlock ${md.name}`); m.close(); startMode(md.k); } }, icon(lk ? 'lock' : md.icon), h('div', {}, h('b', {}, md.name), h('small', {}, lk ? `Unlocks after ${plural(md.need, 'discovered line')}` : md.desc))); }),
    h('button', { onclick: () => { m.close(); openLinePicker(); } }, icon('grid'), h('div', {}, h('b', {}, 'Select line'), h('small', {}, 'Browse every line and pick one to learn or drill'))));
  const m = openModal('Choose a mode', list);
}

/* ---------- line picker ---------- */
function openLinePicker() {
  const C = S.C; const box = h('div', { class: 'linelist' });
  for (const L of C.lines) {
    const inDepth = L.rank <= depthRank(C); const d = isDisc(L); const mm = lineMastery(L);
    box.append(h('button', { class: 'lineitem', style: inDepth ? '' : 'opacity:.55', onclick: () => { m.close(); if (!inDepth) { P.depth[C.id] = L.tier; saveP(); renderTop(); toast(`Training depth set to ${TIERS[L.tier].name}`); } if (d) startMode('drill', { line: L }); else startMode('learn', { line: L }); } },
      h('span', { class: 'st' + (mm >= 1 ? ' m' : d ? ' d' : '') }, d ? '✓' : ''),
      h('div', { class: 'nm' }, h('b', {}, L.name), h('small', {}, L.plies.slice(0, 12).map((p, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + p.san).join(' '))),
      h('span', { class: 'tr' }, TIERS[L.tier].name)));
  }
  const m = openModal('Select line', h('p', { class: 'desc' }, 'Discovered lines open in Drill. New lines open in Learn.'), box);
}
