'use strict';
/* Line Lab: chess opening trainer. Board: chessground (GPL-3.0). Rules: chess.js (BSD-2). Engine: Stockfish (GPL-3.0). */
const { Chess } = window.ChessLib;
const Chessground = window.Chessground;
const DATA = window.DATA;
const EVALS = DATA.evals || {};

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
const h = (tag, attrs, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
};
const svg = (paths, vb = '0 0 24 24') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.innerHTML = paths; return s; };
const ICON = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  practice: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  drill: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  time: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  puzzle: '<path d="M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3h7z"/>',
  arena: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M9.5 6.5L13 3h3v3l-3.5 3.5"/>',
  learn: '<path d="M2 6l10-4 10 4-10 4z"/><path d="M6 8v6c0 1.7 2.7 3 6 3s6-1.3 6-3V8"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  sound: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
};
const icon = k => svg(ICON[k]);
const coachFace = () => svg('<path d="M8 20h9l-1-3c2-1.2 3-3.4 3-6 0-4-3-7-7-7l-1 2-3 1-3 4 1 2 3-1 1 1c-1.5 2-2 4-2 7z" fill="#1a1206" stroke="none"/><circle cx="12.5" cy="8.5" r="1" fill="#ffc46b" stroke="none"/>');
const fkey = fen => fen.split(' ').slice(0, 4).join(' ');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const DAY = 864e5, MIN = 6e4;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');
const moveNum = (ply) => Math.floor(ply / 2) + 1 + (ply % 2 ? '...' : '.');

/* ---------- settings ---------- */
const SK = 'linelab-settings';
const SET_DEFAULT = { notes: 'auto', arrows: 'notes', evalBar: true, board: 'default', pieces: 'lichess', size: 'm', text: 'd', skipShared: true, confetti: true, sound: true, arenaLevel: 6, retention: 0.9, newPerDay: 15 };
const SET = Object.assign({}, SET_DEFAULT, (() => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } })());
const saveSet = () => { try { localStorage.setItem(SK, JSON.stringify(SET)); } catch {} applyLooks(); };
function applyLooks() {
  const r = document.documentElement.style;
  r.setProperty('--bs', { s: '420px', m: '540px', l: '660px', full: '2000px' }[SET.size] || '540px');
  r.setProperty('--coach', { d: '1rem', l: '1.15rem', xl: '1.32rem' }[SET.text] || '1rem');
  if (window.SF_CDN) SET.pieces = 'lichess';
  document.body.className = `bt-${SET.board} ps-${SET.pieces}`;
}

/* ---------- sound (synthesised, so nothing extra to download) ---------- */
let AC = null;
function sound(kind) {
  if (!SET.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime;
    const tone = (f, d, type = 'sine', v = 0.18, at = 0) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + at + d); o.connect(g).connect(AC.destination); o.start(t + at); o.stop(t + at + d + 0.02); };
    const knock = (v = 0.5, f = 1800) => { const len = 0.06, b = AC.createBuffer(1, AC.sampleRate * len, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6); const s = AC.createBufferSource(); s.buffer = b; const fl = AC.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 1.2; const g = AC.createGain(); g.gain.value = v; s.connect(fl).connect(g).connect(AC.destination); s.start(t); };
    if (kind === 'move') knock(0.9, 1500);
    else if (kind === 'capture') { knock(1, 1100); knock(0.6, 2400); }
    else if (kind === 'good') { tone(660, 0.12, 'sine', 0.12); tone(990, 0.18, 'sine', 0.1, 0.07); }
    else if (kind === 'bad') { tone(220, 0.22, 'triangle', 0.16); tone(180, 0.25, 'triangle', 0.12, 0.08); }
    else if (kind === 'done') { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'sine', 0.1, i * 0.08)); }
  } catch {}
}

/* ---------- confetti ---------- */
function confetti() {
  if (!SET.confetti) return;
  const c = $('#confetti'); const x = c.getContext('2d'); const W = c.width = innerWidth, H = c.height = innerHeight;
  const cols = ['#f0a640', '#ffc46b', '#47c98b', '#5aa9f0', '#ef5d5d', '#ffffff'];
  const ps = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - .5) * 200, y: H * 0.35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4, r: Math.random() * 6 + 4, c: cols[Math.random() * cols.length | 0], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  let f = 0; cancelAnimationFrame(confetti.raf);
  const step = () => { x.clearRect(0, 0, W, H); for (const p of ps) { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); } if (++f < 150) confetti.raf = requestAnimationFrame(step); else x.clearRect(0, 0, W, H); };
  step();
}

/* ---------- clipboard and downloads that also work inside the Claude viewer ---------- */
async function copyText(text, what) {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied`); return; } catch {}
  try { const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) { toast(`${what} copied`); return; } } catch {}
  openModal(what, h('p', { class: 'desc' }, 'Copying is blocked here. Select the text below and copy it.'), (() => { const t = h('textarea', { class: 'code', readonly: true }); t.value = text; setTimeout(() => t.select(), 50); return t; })());
}
async function downloadText(name, text) {
  if (inClaude()) {
    try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: name, data: text }); toast('Backup saved'); return; } } catch (e) { console.warn(e); }
    return copyText(text, 'Backup');
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove();
}
/* ---------- courses, lines and the repertoire tree ---------- */
const TIERS = { E: { name: 'Essentials', rank: 1, sub: 'Most players start here' }, A: { name: 'Advanced', rank: 2, sub: 'For players rated 1400+' }, F: { name: 'Full Mastery', rank: 3, sub: 'For players rated 1800+' } };
const COURSES = DATA.courses.map(c => {
  const C = { ...c, nodes: new Map(), cards: new Map(), lineById: new Map() };
  C.lines = c.lines.map((L, idx) => {
    const g = new Chess(); const plies = [];
    L.moves.forEach(([san, note], i) => {
      const fenBefore = g.fen(); const mv = g.move(san); const ours = (i % 2 === 0) === (c.color === 'w');
      plies.push({ i, san: mv.san, from: mv.from, to: mv.to, fenBefore, fenAfter: g.fen(), note: note || '', ours, captured: !!mv.captured });
    });
    const line = { ...L, idx, course: C, plies, cardIds: [], rank: TIERS[L.tier].rank };
    for (const p of plies) {
      const k = fkey(p.fenBefore);
      let n = C.nodes.get(k); if (!n) C.nodes.set(k, n = { fen: p.fenBefore, moves: new Map(), notes: new Map() });
      if (!n.moves.has(p.san)) n.moves.set(p.san, { san: p.san, from: p.from, to: p.to, lines: new Set(), ours: p.ours, minRank: 9 });
      const m = n.moves.get(p.san); m.lines.add(line.id); m.minRank = Math.min(m.minRank, line.rank);
      if (p.note && !n.notes.has(p.san)) n.notes.set(p.san, p.note);
      if (p.ours) {
        p.card = `${C.id}|${k}|${p.san}`;
        if (!C.cards.has(p.card)) C.cards.set(p.card, { id: p.card, fen: p.fenBefore, san: p.san, from: p.from, to: p.to, lines: new Set(), minRank: 9 });
        const cd = C.cards.get(p.card); cd.lines.add(line.id); cd.minRank = Math.min(cd.minRank, line.rank);
        if (!line.cardIds.includes(p.card)) line.cardIds.push(p.card);
      }
    }
    C.lineById.set(line.id, line);
    return line;
  });
  return C;
});
const courseById = Object.fromEntries(COURSES.map(c => [c.id, c]));
const noteAt = (C, fen, san) => { const n = C.nodes.get(fkey(fen)); return n ? n.notes.get(san) || '' : ''; };
const depthOf = C => (P.depth && P.depth[C.id]) || 'E';
const depthRank = C => TIERS[depthOf(C)].rank;
const linesIn = (C, tier) => C.lines.filter(l => l.rank <= TIERS[tier || depthOf(C)].rank);
const cardsIn = C => [...C.cards.values()].filter(c => c.minRank <= depthRank(C));
// the expected answer(s) for our side at a position, within the current depth
function bookMoves(C, fen) { const n = C.nodes.get(fkey(fen)); if (!n) return []; return [...n.moves.values()].filter(m => m.minRank <= depthRank(C)); }
function bookEval(fen) { const v = EVALS[fkey(fen)]; return v == null ? null : v; }
function thumbFen(C) { const L = C.lines[0]; const g = new Chess(); L.plies.slice(0, C.color === 'w' ? 5 : 4).forEach(p => g.move(p.san)); return g.fen(); }

/* ---------- spaced repetition (FSRS-5) ---------- */
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5, FACTOR = 19 / 81;
const clampD = d => Math.min(10, Math.max(1, d));
const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
const retr = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY);
const ivlDays = s => Math.max(1, Math.round(s / FACTOR * (Math.pow(SET.retention, 1 / DECAY) - 1)));
function fsrs(card, g, now) {
  const c = { ...card };
  if (!c.s) { c.s = W[g - 1]; c.d = initD(g); }
  else {
    const t = Math.max(0, (now - c.last) / DAY); const r = retr(t, c.s);
    const dNew = c.d - W[6] * (g - 3) * (10 - c.d) / 9;
    c.d = clampD(W[7] * initD(4) + (1 - W[7]) * dNew);
    if (t < 1) c.s = c.s * Math.exp(W[17] * (g - 3 + W[18]));
    else if (g === 1) c.s = Math.min(c.s, W[11] * Math.pow(c.d, -W[12]) * (Math.pow(c.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
    else c.s = c.s * (Math.exp(W[8]) * (11 - c.d) * Math.pow(c.s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1) + 1);
  }
  c.s = Math.max(0.1, c.s);
  if (g === 1) { c.lapses = (c.lapses || 0) + 1; c.due = now + 10 * MIN; }
  else if (g === 2 && c.s < 1) c.due = now + 60 * MIN;
  else c.due = now + ivlDays(c.s) * DAY;
  c.last = now; c.reps = (c.reps || 0) + 1;
  return c;
}

/* ---------- progress store ---------- */
const PK = 'linelab-progress';
let P = (() => { try { return JSON.parse(localStorage.getItem(PK) || 'null'); } catch { return null; } })() || {};
function normP() { for (const [k, v] of Object.entries({ cards: {}, disc: {}, log: {}, days: [], best: {}, puz: {}, mcards: {}, depth: {}, modes: {}, reset: {}, upd: 0 })) if (P[k] == null) P[k] = v; }
normP();
const saveP = () => { P.upd = Date.now(); try { localStorage.setItem(PK, JSON.stringify(P)); } catch { toast('Could not save progress in this browser.'); } Sync.metaSoon(); if (typeof Gist !== 'undefined') Gist.push(); };
const cs = id => P.cards[id] || null;
const isLearned = id => !!cs(id);
const isDue = id => { const c = cs(id); return !!c && c.due <= Date.now(); };
const isMastered = id => { const c = cs(id); return !!c && c.s >= 21; };
const isDisc = L => !!P.disc[L.id];
function logDay(ok) { const d = today(); const L = P.log[d] || (P.log[d] = { n: 0, ok: 0 }); L.n++; if (ok) L.ok++; if (!P.days.includes(d)) P.days.push(d); }
function grade(id, g) { P.cards[id] = fsrs(cs(id) || {}, g, Date.now()); logDay(g >= 3); saveP(); Sync.putCard(id); }
function bumpMode(C, mode) { const k = C.id + ':' + mode; P.modes[k] = (P.modes[k] || 0) + 1; saveP(); }
function streak() { const set = new Set(P.days); let n = 0; const d = new Date(); const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); if (!set.has(iso(d))) d.setDate(d.getDate() - 1); while (set.has(iso(d))) { n++; d.setDate(d.getDate() - 1); } return n; }
const dueCards = C => cardsIn(C).filter(c => isDue(c.id) && C.lines.some(l => c.lines.has(l.id) && isDisc(l)));
const dueMistakes = C => Object.values(P.mcards).filter(m => m.course === C.id && !m.retired && m.due <= Date.now());
function courseStats(C) {
  const ls = linesIn(C); const disc = ls.filter(isDisc).length;
  const cards = cardsIn(C); const mastered = cards.filter(c => isMastered(c.id)).length;
  return { lines: ls.length, disc, cards: cards.length, mastered, due: dueCards(C).length + dueMistakes(C).length };
}
function lineMastery(L) { if (!isDisc(L)) return 0; const ids = L.cardIds; let s = 0; for (const id of ids) { const c = cs(id); s += c ? Math.min(1, c.s / 21) : 0; } return ids.length ? s / ids.length : 0; }

/* ---------- sync to the viewer's Claude account (only when opened inside Claude) ---------- */
const Sync = {
  state: 'local', db: null, uid: null, metaT: null, queue: [], busy: false,
  b64: str => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  async init() {
    try {
      if (!inClaude()) return this.set('local');
      this.set('connecting');
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return this.set('local');
      const uid = await user.id(); if (!uid) return this.set('local');
      this.db = db; this.uid = uid; const base = `data/users/${uid}/linelab`;
      let metaSnap, cardSnap, mSnap, tries = 0;
      for (;;) {
        [metaSnap, cardSnap, mSnap] = await Promise.all([db.doc(base + '/meta').get(), db.collection(base + '/cards').get(), db.collection(base + '/mcards').get()]);
        if (![metaSnap, cardSnap, mSnap].some(x => x && x.metadata && x.metadata.fromCache)) break;
        if (++tries >= 4) { this.readOnlyPull = true; break; }
        await new Promise(r => setTimeout(r, 2500));
      }
      let changed = false; const pushC = new Set(Object.keys(P.cards)); const pushM = new Set(Object.keys(P.mcards));
      const wiped = (k, t) => (P.reset[k.split('|')[0]] || 0) > (t || 0);
      for (const d of cardSnap.docs) { const v = d.data(); if (!v || !v.k || wiped(v.k, v.last)) continue; const l = P.cards[v.k];
        if (!l || (v.last || 0) > (l.last || 0)) { const { k, ...rest } = v; P.cards[k] = rest; changed = true; pushC.delete(v.k); } else if ((v.last || 0) === (l.last || 0)) pushC.delete(v.k); }
      for (const d of mSnap.docs) { const v = d.data(); if (!v || !v.id) continue; const l = P.mcards[v.id];
        if (!l || (v.upd || 0) > (l.upd || 0)) { P.mcards[v.id] = { ...v }; changed = true; pushM.delete(v.id); } else if ((v.upd || 0) === (l.upd || 0)) pushM.delete(v.id); }
      if (metaSnap.exists) changed = this.mergeMeta(metaSnap.data()) || changed;
      try { localStorage.setItem(PK, JSON.stringify(P)); } catch {}
      if (!this.readOnlyPull) { for (const id of pushC) this.putCard(id); for (const id of pushM) this.putM(P.mcards[id]); this.metaSoon(0); }
      this.set('synced');
      if (changed) rerender();
    } catch (e) { console.warn('sync', e); this.set('local'); }
  },
  mergeMeta(m) {
    if (!m) return false; let ch = false;
    for (const [d, v] of Object.entries(m.log || {})) { const l = P.log[d]; if (!l || v.n > l.n) { P.log[d] = { ...v }; ch = true; } }
    const days = new Set([...P.days, ...(m.days || [])]); if (days.size !== P.days.length) { P.days = [...days].sort(); ch = true; }
    for (const [k, v] of Object.entries(m.best || {})) if (!(P.best[k] >= v)) { P.best[k] = v; ch = true; }
    for (const [k, v] of Object.entries(m.reset || {})) if (!(P.reset[k] >= v)) { P.reset[k] = v; ch = true; for (const id of Object.keys(P.cards)) if (id.startsWith(k + '|') && (P.cards[id].last || 0) < v) delete P.cards[id]; for (const id of Object.keys(P.disc)) if (id.startsWith(k + '-') && P.disc[id] < v) delete P.disc[id]; }
    for (const [k, v] of Object.entries(m.disc || {})) if (!P.disc[k] && !((P.reset[k.split('-')[0]] || 0) > v)) { P.disc[k] = v; ch = true; }
    for (const [k, v] of Object.entries(m.modes || {})) if (!(P.modes[k] >= v)) { P.modes[k] = v; ch = true; }
    for (const [k, v] of Object.entries(m.puz || {})) { const l = P.puz[k]; if (!l || (v.ok + v.fail) > (l.ok + l.fail)) { P.puz[k] = { ...v }; ch = true; } }
    if ((m.upd || 0) > (P.upd || 0)) for (const [k, v] of Object.entries(m.depth || {})) { if (P.depth[k] !== v) { P.depth[k] = v; ch = true; } }
    else for (const [k, v] of Object.entries(m.depth || {})) if (!P.depth[k]) { P.depth[k] = v; ch = true; }
    return ch;
  },
  set(st) { this.state = st; const vis = st === 'local' && typeof Gist !== 'undefined' && Gist.on ? (Gist.state === 'synced' ? 'synced' : Gist.state === 'syncing' ? 'connecting' : 'error') : st; document.querySelectorAll('[data-sync]').forEach(el => { el.dataset.s = vis; }); document.querySelectorAll('[data-synctext]').forEach(el => { el.textContent = this.label(); }); },
  label() { if (this.state === 'local' && typeof Gist !== 'undefined' && Gist.on) return Gist.state === 'synced' ? 'Synced with your GitHub' : Gist.label(); return { synced: 'Synced to your Claude account', connecting: 'Connecting…', error: 'Sync paused, retrying', local: 'Saved in this browser only' }[this.state] || ''; },
  enqueue(fn) { if (!this.db) return; this.queue.push(fn); this.pump(); },
  async pump() { if (this.busy) return; this.busy = true; while (this.queue.length) { const fn = this.queue.shift(); try { await fn(); if (this.state === 'error') this.set('synced'); } catch (e) { console.warn('sync write', e); this.set('error'); } } this.busy = false; },
  putCard(id) { if (!this.db || !P.cards[id]) return; const v = { k: id, ...P.cards[id] }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/linelab/cards/${this.b64(id)}`).set(v)); },
  putM(c) { if (!this.db || !c) return; const v = { ...c }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/linelab/mcards/${this.b64(c.id)}`).set(v)); },
  metaSoon(ms = 1500) { if (!this.db) return; clearTimeout(this.metaT); this.metaT = setTimeout(() => { const v = { log: P.log, days: P.days, best: P.best, puz: P.puz, disc: P.disc, depth: P.depth, modes: P.modes, reset: P.reset, upd: P.upd || Date.now() }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/linelab/meta`).set(v)); }, ms); },
};

/* ---------- transfer code / backup ---------- */
function exportCode() { return 'LL1.' + btoa(unescape(encodeURIComponent(JSON.stringify(P)))); }
function importData(text) {
  text = String(text || '').trim(); let obj;
  try { obj = text.startsWith('LL1.') ? JSON.parse(decodeURIComponent(escape(atob(text.slice(4))))) : JSON.parse(text); } catch { return false; }
  if (!mergeInto(obj)) return false;
  saveP(); return true;
}

/* ---------- sync across browsers on the website: a private GitHub Gist holds the progress ---------- */
const GK = 'linelab-gist';
const Gist = {
  cfg: (() => { try { return JSON.parse(localStorage.getItem(GK) || 'null'); } catch { return null; } })(),
  state: 'off', t: null, busy: false, again: false, lastPull: 0, FILE: 'line-lab-progress.json',
  get on() { return !!(this.cfg && this.cfg.token); },
  save() { try { localStorage.setItem(GK, JSON.stringify(this.cfg)); } catch {} },
  label() { return { off: 'Not connected', syncing: 'Syncing…', synced: 'Synced with your GitHub', error: 'Sync failed, will retry', bad: 'GitHub token not accepted' }[this.state]; },
  set(s) { this.state = s; document.querySelectorAll('[data-gist]').forEach(el => { el.textContent = this.label(); }); if (s === 'synced' || s === 'error') Sync.set(Sync.state); },
  async api(path, opts = {}) {
    const r = await fetch('https://api.github.com' + path, { ...opts, headers: { Authorization: 'Bearer ' + this.cfg.token, Accept: 'application/vnd.github+json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (r.status === 401 || r.status === 403) { this.set('bad'); throw new Error('auth'); }
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  },
  async findOrCreate() {
    if (this.cfg.id) return this.cfg.id;
    for (let page = 1; page <= 5; page++) {
      const list = await this.api(`/gists?per_page=100&page=${page}`);
      const g = list.find(x => x.files && x.files[this.FILE]); if (g) { this.cfg.id = g.id; this.save(); return g.id; }
      if (list.length < 100) break;
    }
    const g = await this.api('/gists', { method: 'POST', body: JSON.stringify({ description: 'Line Lab chess trainer progress (synced between your browsers)', public: false, files: { [this.FILE]: { content: JSON.stringify(P) } } }) });
    this.cfg.id = g.id; this.save(); return g.id;
  },
  async pull() {
    if (!this.on) return; this.set('syncing');
    try {
      const id = await this.findOrCreate(); const g = await this.api('/gists/' + id);
      const f = g.files[this.FILE]; let text = f && f.content;
      if (f && f.truncated && f.raw_url) text = await (await fetch(f.raw_url)).text();
      if (text) { const before = JSON.stringify(P); mergeInto(JSON.parse(text)); if (JSON.stringify(P) !== before) { try { localStorage.setItem(PK, JSON.stringify(P)); } catch {} rerender(); } }
      this.lastPull = Date.now(); this.set('synced'); this.push(0);
    } catch (e) { console.warn('gist pull', e); if (this.state !== 'bad') this.set('error'); }
  },
  push(ms = 4000) { if (!this.on) return; clearTimeout(this.t); this.t = setTimeout(() => this.doPush(), ms); },
  async doPush() {
    if (this.busy) { this.again = true; return; } this.busy = true;
    try { const id = await this.findOrCreate(); await this.api('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { [this.FILE]: { content: JSON.stringify(P) } } }) }); this.set('synced'); }
    catch (e) { console.warn('gist push', e); if (this.state !== 'bad') { this.set('error'); this.push(30000); } }
    this.busy = false; if (this.again) { this.again = false; this.push(500); }
  },
  async connect(token) { this.cfg = { token: token.trim() }; this.save(); await this.pull(); return this.state === 'synced'; },
  disconnect() { this.cfg = null; try { localStorage.removeItem(GK); } catch {} this.set('off'); },
};
// merge another copy of the progress into this one: for each move the most recent review wins
function mergeInto(obj) {
  if (!obj || typeof obj !== 'object' || !obj.cards) return false;
  for (const [k, v] of Object.entries(obj.reset || {})) if (!(P.reset[k] >= v)) P.reset[k] = v;
  const wiped = (k, t) => (P.reset[k.split('|')[0]] || 0) > (t || 0);
  for (const [k, v] of Object.entries(obj.cards)) { if (wiped(k, v.last)) continue; const l = P.cards[k]; if (!l || (v.last || 0) > (l.last || 0)) { P.cards[k] = v; Sync.putCard(k); } }
  for (const [k, v] of Object.entries(obj.mcards || {})) { const l = P.mcards[k]; if (!l || (v.upd || 0) > (l.upd || 0)) { P.mcards[k] = v; Sync.putM(v); } }
  Sync.mergeMeta({ ...obj, upd: obj.upd || 0 });
  return true;
}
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
/* ---------- settings ---------- */
function seg(opts, cur, onPick) {
  const el = h('div', { class: 'seg' });
  const draw = v => { el.innerHTML = ''; for (const [k, label] of opts) el.append(h('button', { class: k === v ? 'on' : '', onclick: () => { onPick(k); draw(k); } }, label)); };
  draw(cur); return el;
}
function toggleRow(title, sub, key, after) {
  const t = h('button', { class: 'toggle' + (SET[key] ? ' on' : ''), role: 'switch', 'aria-checked': SET[key] ? 'true' : 'false', 'aria-label': title });
  t.onclick = () => { SET[key] = !SET[key]; t.classList.toggle('on', SET[key]); t.setAttribute('aria-checked', SET[key]); saveSet(); after && after(); };
  return h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', {}, title), sub ? h('small', {}, sub) : null), t);
}
const BOARDS = [['default', 'Default', '#ecd8bd', '#a7795a'], ['lichess', 'Lichess', '#f0d9b5', '#b58863'], ['green', 'Green', '#eeeed2', '#769656'], ['blue', 'Blue', '#dee3e6', '#8ca2ad'], ['darkblue', 'Dark Blue', '#c4d1dc', '#4b6d8e']];
const PIECES = window.SF_CDN ? [['lichess', 'Lichess']] : [['lichess', 'Lichess'], ['staunty', 'Staunty'], ['ivory', 'Ivory']];
function currentPgn() {
  const startFen = G.fens[0]; const g = new Chess(startFen); for (const s of G.sans.slice(0, G.view)) g.move(s);
  const hdr = startFen === START ? '' : `[SetUp "1"]\n[FEN "${startFen}"]\n\n`;
  return hdr + g.pgn().replace(/^\[.*\]\n/gm, '').trim();
}
function lichessUrl() { const fen = G.fens[G.view]; return 'https://lichess.org/analysis/standard/' + fen.replace(/ /g, '_') + '?color=' + (S.C ? cname(S.C.color) : 'white'); }
function openSettings() {
  const C = S.C;
  const soundBtn = h('button', { class: 'btn sm', onclick: () => { SET.sound = !SET.sound; saveSet(); drawSound(); if (SET.sound) sound('good'); } });
  const drawSound = () => { soundBtn.innerHTML = ''; soundBtn.append(icon(SET.sound ? 'sound' : 'mute'), SET.sound ? 'Sound on' : 'Sound off'); };
  drawSound();
  const boardSw = h('div', { class: 'swatches' }); const drawBoards = () => { boardSw.innerHTML = ''; for (const [k, n, l, d] of BOARDS) boardSw.append(h('button', { class: 'swatch' + (SET.board === k ? ' on' : ''), onclick: () => { SET.board = k; saveSet(); drawBoards(); } }, h('div', { class: 'sq' }, h('i', { style: `background:${l}` }), h('i', { style: `background:${d}` }), h('i', { style: `background:${d}` }), h('i', { style: `background:${l}` })), n)); };
  drawBoards();
  const pieceSw = h('div', { class: 'swatches' }); const drawPieces = () => { pieceSw.innerHTML = ''; for (const [k, n] of PIECES) pieceSw.append(h('button', { class: 'swatch' + (SET.pieces === k ? ' on' : ''), onclick: () => { SET.pieces = k; saveSet(); drawPieces(); } }, h('div', { class: 'pc', style: `background-image:url('${pieceUrl(k)}')` }), n)); };
  drawPieces();
  const notesDesc = h('p', { class: 'desc' }, NOTES_DESC[SET.notes]);
  const body = [
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, soundBtn, C ? h('button', { class: 'btn sm', onclick: () => { m.close(); openLinePicker(); } }, icon('grid'), 'Select line') : null),
    h('h4', {}, 'Help'),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Coach notes')), h('div', { style: 'margin-top:8px' }, seg([['auto', 'Auto'], ['every', 'Every move'], ['tap', 'On tap']], SET.notes, v => { SET.notes = v; saveSet(); notesDesc.textContent = NOTES_DESC[v]; })), (() => { return notesDesc; })()),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Arrows')), h('div', { style: 'margin-top:8px' }, seg([['off', 'Off'], ['notes', 'With notes'], ['always', 'Always']], SET.arrows, v => { SET.arrows = v; saveSet(); }))),
    toggleRow('Evaluation bar', 'Deep Stockfish 17.1 evaluations for every book position', 'evalBar', () => updateEval()),
    h('h4', {}, 'Looks'),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Board')), h('div', { style: 'margin-top:8px' }, boardSw)),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Pieces'), window.SF_CDN ? h('small', {}, 'Staunty and Ivory are on the website version.') : null), h('div', { style: 'margin-top:8px' }, pieceSw)),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Board size'), h('small', {}, 'On phones the board always fills the width.')), h('div', { style: 'margin-top:8px' }, seg([['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full']], SET.size, v => { SET.size = v; saveSet(); setTimeout(() => cg && cg.redrawAll(), 50); }))),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Coach text size')), h('div', { style: 'margin-top:8px' }, seg([['d', 'Default'], ['l', 'Large'], ['xl', 'Extra large']], SET.text, v => { SET.text = v; saveSet(); }))),
    C ? [h('h4', {}, 'This course'),
      h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', {}, 'Training depth'), h('small', {}, 'Progress on all lines is kept when switching')), h('button', { class: 'btn sm', onclick: () => { m.close(); openDepth(C); } }, TIERS[depthOf(C)].name + ' ›')),
      toggleRow('Skip the shared start', 'Start each line where it branches off. Kicks in after your first finished line.', 'skipShared')] : null,
    h('h4', {}, 'Arena'),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Opponent strength'), h('small', {}, 'Once the game leaves your repertoire, Stockfish plays at this level.')), h('div', { style: 'margin-top:8px' }, seg([[2, 'Easy'], [6, 'Club'], [12, 'Strong'], [20, 'Max']], SET.arenaLevel, v => { SET.arenaLevel = +v; saveSet(); }))),
    h('h4', {}, 'Sound and feel'),
    toggleRow('Confetti', 'Celebrate finished lines and records', 'confetti'),
    C ? [h('h4', {}, 'Share this position'),
      h('div', { class: 'sharebtns' },
        h('a', { class: 'btn sm', href: lichessUrl(), target: '_blank', rel: 'noopener' }, 'Open in Lichess ↗'),
        h('button', { class: 'btn sm', onclick: () => copyText(currentPgn() || '*', 'PGN') }, 'Copy PGN'),
        h('button', { class: 'btn sm', onclick: () => copyText(G.fens[G.view], 'FEN') }, 'Copy FEN'))] : null,
    h('h4', {}, 'Your progress'),
    h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', { 'data-synctext': '' }, Sync.label()), h('small', {}, inClaude() ? 'Inside Claude your progress follows your Claude account to any device.' : Gist.on ? 'Every change is saved here and to a private Gist on your GitHub, so any browser you connect stays in step.' : 'Right now progress is saved in this browser only. Set up sync below to use it in every browser.'))),
    inClaude() ? null : h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', {}, 'Sync across browsers and devices'), h('small', { 'data-gist': '' }, Gist.label())),
      Gist.on ? h('div', { style: 'display:flex;gap:6px' }, h('button', { class: 'btn sm', onclick: () => Gist.pull() }, 'Sync now'), h('button', { class: 'btn sm ghost', onclick: () => confirmBox('Stop syncing this browser?', 'Disconnect', () => { Gist.disconnect(); m.close(); openSettings(); }) }, 'Disconnect'))
        : h('button', { class: 'btn sm pri', onclick: () => { m.close(); openGistSetup(); } }, 'Set up sync')),
    h('div', { class: 'sharebtns' },
      h('button', { class: 'btn sm', onclick: () => copyText(exportCode(), 'Transfer code') }, 'Copy transfer code'),
      h('button', { class: 'btn sm', onclick: () => openImport() }, 'Paste a code'),
      h('button', { class: 'btn sm', onclick: () => downloadText(`line-lab-backup-${today()}.json`, JSON.stringify(P)) }, 'Download backup'),
      C ? h('button', { class: 'btn sm ghost', onclick: () => confirmBox(`Reset ${C.short}?`, 'Reset', () => resetCourse(C)) }, 'Reset this course') : null),
  ];
  const m = openModal('Settings', body);
}
const NOTES_DESC = { auto: "Explains a move the first time and after a mistake. Moves you know, it just asks.", every: 'Explains every move, even the ones you know.', tap: 'Stays quiet. Tap Hint when you want an explanation.' };
function pieceUrl(set) { const rules = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } }); const rule = rules.find(x => x.selectorText && x.selectorText.includes(`.ps-${set} .cg-wrap piece.knight.white`)) || rules.find(x => x.selectorText && /piece\.knight\.white/.test(x.selectorText) && !x.selectorText.includes('.ps-')); return rule ? rule.style.backgroundImage.replace(/^url\(["']?|["']?\)$/g, '') : ''; }
function openImport() {
  const ta = h('textarea', { class: 'code', placeholder: 'Paste a transfer code (starts with LL1.) or the contents of a backup file' });
  const m = openModal('Load progress', h('p', { class: 'desc' }, 'Your current progress is merged with it. For each move the most recent review wins.'), ta,
    h('div', { style: 'display:flex;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn pri', onclick: () => { if (importData(ta.value)) { m.close(); toast('Progress loaded'); rerender(); } else toast("That code didn't work. Check it was copied in full."); } }, 'Load')));
}
function resetCourse(C) {
  P.reset[C.id] = Date.now();
  for (const k of Object.keys(P.cards)) if (k.startsWith(C.id + '|')) delete P.cards[k];
  for (const L of C.lines) delete P.disc[L.id];
  for (const k of Object.keys(P.mcards)) if (P.mcards[k].course === C.id) P.mcards[k].retired = true;
  for (const k of Object.keys(P.modes)) if (k.startsWith(C.id + ':')) P.modes[k] = 0;
  for (const k of Object.keys(P.mcards)) if (P.mcards[k].course === C.id) { P.mcards[k].upd = Date.now(); Sync.putM(P.mcards[k]); }
  saveP(); Sync.metaSoon(0); toast(`${C.short} reset`); openCourse(C);
}

function openGistSetup() {
  const inp = h('input', { type: 'password', placeholder: 'Paste the token (starts with ghp_)', autocomplete: 'off', style: 'width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--text);font:inherit' });
  const msg = h('p', { class: 'desc' });
  const go = h('button', { class: 'btn pri block', onclick: async () => {
    if (!inp.value.trim()) return; go.disabled = true; msg.textContent = 'Connecting…';
    const ok = await Gist.connect(inp.value);
    if (ok) { m.close(); toast('Sync is on. Your progress is merged and saved to GitHub.'); rerender(); }
    else { go.disabled = false; msg.textContent = Gist.state === 'bad' ? "GitHub didn't accept that token. Make sure the gist box was ticked." : "Couldn't reach GitHub. Check your connection and try again."; Gist.disconnect(); }
  } }, 'Connect');
  const m = openModal('Sync across browsers',
    h('p', { class: 'desc' }, 'Your progress is kept in a private Gist on your own GitHub account. There is nothing else to sign up for. Do this once in each browser or device.'),
    h('ol', { style: 'padding-left:20px;line-height:1.7;margin:14px 0' },
      h('li', {}, h('a', { href: 'https://github.com/settings/tokens/new?scopes=gist&description=Line%20Lab%20sync', target: '_blank', rel: 'noopener' }, 'Open this GitHub page ↗'), ' (sign in if asked). The "gist" box is already ticked.'),
      h('li', {}, 'Set Expiration to "No expiration", then press ', h('b', {}, 'Generate token'), ' at the bottom.'),
      h('li', {}, 'Copy the token and paste it here. Keep it somewhere safe, like a note, to use in your other browsers.')),
    inp, msg, h('div', { style: 'margin-top:12px' }, go),
    h('p', { class: 'desc' }, 'The token only lets Line Lab read and write your gists. It stays in this browser and is sent only to GitHub.'));
  setTimeout(() => inp.focus(), 50);
}
/* ---------- modes ---------- */
function startMode(k, arg = {}) {
  S.token = Symbol(); clearTimers(); S.shapes = []; S.modeKey = k; S.mode = null; S.hintUsed = false;
  closeModal(); renderPanel(); session();
  ({ learn: learnStart, practice: practiceStart, drill: drillStart, time: timeStart, puzzles: puzzleStart, arena: arenaStart })[k](arg);
}
const animDelay = () => 420;
// how far into a line we can jump because the user already knows the shared start
function sharedPrefix(C, L, mustBeDisc = true) {
  if (!SET.skipShared) return 0; if (!C.lines.some(x => x !== L && isDisc(x))) return 0;
  let best = 0;
  for (const o of C.lines) { if (o === L || (mustBeDisc && !isDisc(o))) continue; let i = 0; while (i < L.plies.length && i < o.plies.length && o.plies[i].san === L.plies[i].san) i++; best = Math.max(best, i); }
  // start just before the first new move, but always leave the opponent's last move to animate
  return Math.max(0, Math.min(best, L.plies.length - 1) - 1);
}
function jumpTo(L, n) { G.reset(); for (let i = 0; i < n; i++) { const g = G.game(); const mv = g.move(L.plies[i].san); G.push(mv, g.fen()); } drawBoard(); }
// The line runner shared by Learn, Practice, Drill and Time.
// opts: from (ply), teach(p) -> bool, onRight(p, info), onWrong(p, mv), onDone(stats), quick (shorter delays)
function runLine(L, opts) {
  const C = S.C; const R = { L, ply: opts.from || 0, wrong: {}, hinted: {}, opts };
  S.run = R; G.movable = null; jumpTo(L, R.ply);
  const step = () => {
    if (R.ply >= L.plies.length) { G.movable = null; S.shapes = []; drawBoard(); return opts.onDone(R); }
    const p = L.plies[R.ply];
    if (!p.ours) { G.movable = null; drawBoard(); later(() => { playMove(p.san); R.ply++; opts.onOpp && opts.onOpp(p); step(); }, R.ply === (opts.from || 0) ? 350 : (opts.quick ? 220 : animDelay())); return; }
    G.movable = C.color; R.waiting = p;
    const teach = opts.teach ? opts.teach(p) : false; const showArrow = SET.arrows === 'always' ? !!opts.arrowsOk : SET.arrows === 'notes' && teach;
    S.shapes = showArrow ? [arrow(p.from, p.to)] : []; drawBoard();
    opts.onAsk && opts.onAsk(p, teach);
  };
  R.step = step;
  S.mode = {
    onMove(mv, fenAfter) {
      const p = R.waiting; if (!p) return drawBoard();
      if (mv.san === p.san) {
        R.waiting = null; G.push(mv, fenAfter); sound(mv.captured ? 'capture' : 'move'); S.shapes = []; drawBoard(); flash('good');
        R.ply++; opts.onRight && opts.onRight(p, R); later(step, opts.quick ? 120 : 260);
      } else {
        drawBoard(); flash('bad'); sound('bad'); R.wrong[R.ply] = (R.wrong[R.ply] || 0) + 1;
        if (SET.arrows !== 'off' || opts.alwaysArrowOnWrong) { S.shapes = [arrow(p.from, p.to, 'green'), arrow(mv.from, mv.to, 'red')]; drawBoard(); }
        opts.onWrong && opts.onWrong(p, mv, R);
      }
    },
    hint() { const p = R.waiting; if (!p) return; R.hinted[R.ply] = true; S.shapes = [arrow(p.from, p.to, 'blue')]; drawBoard(); const n = noteAt(C, p.fenBefore, p.san); say(['blue', 'Hint'], P_(mvTag(R.ply, p.san), n || 'This is the repertoire move here.')); opts.onHint && opts.onHint(p, R); },
  };
  step(); return R;
}
function doHint() { if (!G.atEnd) navTo(G.fens.length - 1); if (S.mode && S.mode.hint) S.mode.hint(); else toast('No hint here. Pick a mode to train.'); }
function oppNote(C) { const i = G.sans.length; if (!i || SET.notes === 'tap') return null; const n = noteAt(C, G.fens[i - 1], G.sans[i - 1]); return n ? P_(mvTag(startPlyOf() + i - 1, G.sans[i - 1]), n) : null; }
function coachForMove(C, p, ply, teach) {
  const n = noteAt(C, p.fenBefore, p.san);
  if (teach) say(['info', isLearned(p.card) ? 'Reminder' : 'New move'], oppNote(C), P_(mvTag(ply, p.san), n || 'Play this move. It is the main move of the repertoire here.'));
  else say(null, oppNote(C), P_(`Your move. What do you play after ${lastMoveText()}?`));
}
function lastMoveText() { const i = G.sans.length; if (!i) return 'the start'; const ply = startPlyOf() + i - 1; return moveNum(ply) + ' ' + G.sans[i - 1]; }
function startPlyOf() { const f = G.fens[0].split(' '); return (parseInt(f[5]) - 1) * 2 + (f[1] === 'b' ? 1 : 0); }
function wrongText(C, p, mv, R) {
  const n = noteAt(C, p.fenBefore, p.san);
  const inBook = bookMoves(C, p.fenBefore).some(b => b.san === mv.san);
  say(['bad', 'Not this one'], P_(`${mv.san} isn't the move here. Play `, h('b', {}, p.san), '.'), n ? P_(n) : null);
}

/* ----- Learn ----- */
function nextLearnLine(C) { return linesIn(C).slice().sort((a, b) => a.rank - b.rank || a.idx - b.idx).find(l => !isDisc(l)); }
function learnStart(arg) {
  const C = S.C; const L = arg.line || nextLearnLine(C);
  if (!L) {
    G.reset(); G.movable = null; drawBoard();
    const nextTier = Object.keys(TIERS).find(k => TIERS[k].rank === depthRank(C) + 1);
    say(['good', 'All discovered'], P_(`You've discovered every line in ${TIERS[depthOf(C)].name}.`), P_(nextTier ? `Keep them fresh with Practice, or go deeper with ${TIERS[nextTier].name}.` : 'Keep them fresh with Practice, Drill and Arena.'));
    session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('practice') }, 'Practice'), nextTier ? h('button', { class: 'btn sm', onclick: () => { P.depth[C.id] = nextTier; saveP(); renderTop(); startMode('learn'); } }, `Go to ${TIERS[nextTier].name}`) : null));
    return;
  }
  const from = sharedPrefix(C, L);
  learnPhase(L, from, 1);
}
function learnPhase(L, from, phase) {
  const C = S.C;
  const newCards = L.cardIds.filter(id => !isLearned(id));
  session(h('div', { class: 'row' }, h('span', {}, phase === 1 ? 'Learning' : 'From memory'), h('span', {}, TIERS[L.tier].name)), h('div', { style: 'font-weight:700' }, L.name),
    h('div', { class: 'row' }, h('span', {}, phase === 1 ? `${plural(newCards.length, 'new move')} in this line` : 'No hints this time. Play the whole line.'), h('button', { class: 'btn sm ghost', onclick: () => startMode('learn', { line: L }) }, 'Restart')));
  if (phase === 1) say(['info', 'New line'], P_(h('b', {}, L.name)), P_(from ? 'We skip the moves you already know and start where this line branches off.' : 'Watch the moves and play yours on the board. I explain each new move.'));
  else say(['blue', 'Now from memory'], P_('Play the same line again, without help. Your moves get saved for review.'));
  runLine(L, {
    from, arrowsOk: phase === 1,
    teach: p => phase === 1 && (SET.notes === 'every' || (SET.notes === 'auto' && !isLearned(p.card))),
    onAsk: (p, teach) => { if (phase === 1) coachForMove(C, p, S.run.ply, teach); else say(null, P_(`Your move after ${lastMoveText()}.`)); },
    onWrong: (p, mv, R) => wrongText(C, p, mv, R),
    onDone: R => {
      if (phase === 1) { say(['good', 'Line complete'], P_('Nice. Now play it once more from memory to lock it in.')); later(() => learnPhase(L, from, 2), 1300); return; }
      // grade: moves you got right first time are Good, mistakes come back soon
      L.plies.forEach((p, i) => { if (!p.ours || i < from) return; const known = isLearned(p.card); if (R.wrong[i]) grade(p.card, 1); else if (!known) grade(p.card, 3); });
      for (const id of L.cardIds) if (!isLearned(id)) grade(id, 3); // moves before the branch point that were somehow never graded
      P.disc[L.id] = Date.now(); bumpMode(C, 'learn'); saveP(); sound('done'); confetti();
      const s = courseStats(C); const nl = nextLearnLine(C);
      const unlocked = MODES.filter(m => linesIn(C).filter(isDisc).length === m.need);
      say(['good', 'Line discovered'], P_(h('b', {}, L.name), ` is saved. ${s.disc}/${s.lines} discovered.`), Object.keys(R.wrong).length ? P_('The moves you missed will come back in Practice soon.') : P_('Perfect recall.'), unlocked.length ? P_(`Unlocked: ${unlocked.map(m => m.name).join(', ')}.`) : null);
      session(h('div', { class: 'acts' }, nl ? h('button', { class: 'btn pri sm', onclick: () => startMode('learn') }, 'Next line ›') : null, h('button', { class: 'btn sm', onclick: () => startMode('drill', { line: L }) }, 'Drill this line'), s.due ? h('button', { class: 'btn sm', onclick: () => startMode('practice') }, `Practice (${s.due})`) : null));
      renderTop(); renderPanel();
    },
  });
}

/* ----- Practice (spaced repetition) ----- */
function practiceStart(arg) {
  const C = S.C; S.prac = { done: 0, right: 0, extra: !!arg.extra };
  practiceNext();
}
function practiceNext() {
  const C = S.C; const pr = S.prac;
  const due = dueCards(C); const mist = dueMistakes(C);
  if (!due.length && mist.length && !pr.extra) return mistakeCard(mist[0]);
  let L, from = 0;
  if (due.length && !pr.extra) {
    const first = due.sort((a, b) => P.cards[a.id].due - P.cards[b.id].due)[0];
    const cands = C.lines.filter(l => isDisc(l) && first.lines.has(l.id) && l.rank <= depthRank(C));
    const dueSet = new Set(due.map(d => d.id));
    L = cands.sort((a, b) => b.cardIds.filter(id => dueSet.has(id)).length - a.cardIds.filter(id => dueSet.has(id)).length)[0];
    const firstDuePly = L.plies.findIndex(p => p.ours && dueSet.has(p.card));
    from = SET.skipShared ? Math.max(0, firstDuePly - 1) : 0;
  } else {
    const disc = linesIn(C).filter(isDisc);
    if (!disc.length) { say(null, P_('Discover a line first. Press Learn.')); return; }
    if (!pr.extra) {
      G.reset(); G.movable = null; drawBoard();
      say(['good', 'All caught up'], P_(pr.done ? `Done: ${pr.right}/${pr.done} moves right first time.` : 'Nothing is due right now.'), P_('Come back later, or keep going with extra practice.'));
      session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => { pr.extra = true; practiceNext(); } }, 'Extra practice'), nextLearnLine(C) ? h('button', { class: 'btn sm', onclick: () => startMode('learn') }, 'Learn a new line') : null));
      if (pr.done) { bumpMode(C, 'practice'); renderPanel(); }
      return;
    }
    L = disc.sort((a, b) => lineMastery(a) - lineMastery(b) + (Math.random() - .5) * .3)[0];
    from = sharedPrefix(C, L) ? Math.max(0, Math.floor(Math.random() * Math.min(6, L.plies.length - 2))) : 0;
  }
  const dueNow = new Set(dueCards(C).map(c => c.id));
  const left = () => dueCards(C).length + dueMistakes(C).length;
  const box = () => session(h('div', { class: 'row' }, h('span', {}, pr.extra ? 'Extra practice' : 'Due moves left'), h('span', { class: 'big' }, pr.extra ? pr.done : left())), h('div', { class: 'row' }, h('span', {}, L.name), h('span', {}, pr.done ? `${Math.round(100 * pr.right / pr.done)}% first try` : '')));
  box();
  say(null, P_('Play your moves.'), P_(h('small', { style: 'color:var(--muted)' }, L.name)));
  runLine(L, {
    from, arrowsOk: false,
    teach: () => SET.notes === 'every',
    onAsk: (p, teach) => teach ? coachForMove(C, p, S.run.ply, true) : say(null, P_(`Your move after ${lastMoveText()}.`)),
    onRight: (p, R) => { const i = R.ply - 1; pr.done++; const clean = !R.wrong[i] && !R.hinted[i]; if (clean) pr.right++; if (dueNow.has(p.card) || R.wrong[i] || R.hinted[i]) grade(p.card, R.wrong[i] ? 1 : R.hinted[i] ? 2 : 3); dueNow.delete(p.card); box(); if (clean) say(['good', 'Correct'], P_(mvTag(i, p.san))); },
    onWrong: (p, mv, R) => wrongText(C, p, mv, R),
    onHint: () => {},
    onDone: () => { renderPanel(); renderTop(); later(practiceNext, 700); },
  });
}
function mistakeCard(mc) {
  const C = S.C; const pr = S.prac;
  G.reset(mc.fen); G.movable = C.color; S.shapes = []; drawBoard();
  session(h('div', { class: 'row' }, h('span', {}, 'From your Arena games'), h('span', { class: 'big' }, dueCards(C).length + dueMistakes(C).length)));
  say(['info', 'Arena mistake'], P_('You went wrong here in a game. Find the better move.'));
  let tries = 0;
  S.mode = {
    onMove(mv) {
      if (mv.san === mc.san) { sound('good'); flash('good'); const g = G.game(); g.move(mv.san); G.push(mv, g.fen()); G.movable = null; drawBoard(); const now = Date.now(); Object.assign(mc, fsrs(mc, tries ? 1 : 3, now), { upd: now }); if (mc.s >= 21) mc.retired = true; P.mcards[mc.id] = mc; saveP(); Sync.putM(mc); pr.done++; if (!tries) pr.right++; say(['good', 'Correct'], P_(h('b', {}, mc.san), mc.why ? ' ' + mc.why : '')); later(practiceNext, 1100); }
      else { tries++; drawBoard(); flash('bad'); sound('bad'); S.shapes = tries >= 2 ? [arrow(mc.from, mc.to)] : []; drawBoard(); say(['bad', 'Try again'], P_(tries >= 2 ? `The move is ${mc.san}.` : `${mv.san} isn't it. Look again.`)); }
    },
    hint() { tries = Math.max(tries, 1); S.shapes = [arrow(mc.from, mc.to, 'blue')]; drawBoard(); },
  };
}

/* ----- Drill ----- */
function drillStart(arg) {
  const C = S.C; const disc = linesIn(C).filter(isDisc);
  if (!disc.length && !arg.line) return say(null, P_('Discover a line first.'));
  S.drill = S.drill && S.drill.C === C ? S.drill : { C, perfect: 0, runs: 0 };
  const L = arg.line || disc.sort((a, b) => lineMastery(a) - lineMastery(b) + (Math.random() - .5) * .4)[0];
  S.drill.fixed = !!arg.line;
  drillRun(L, 0);
}
function drillRun(L, streakN) {
  const C = S.C; const D = S.drill;
  const box = () => session(h('div', { class: 'row' }, h('span', {}, 'Drill'), h('span', {}, `${D.perfect} perfect runs`)), h('div', { style: 'font-weight:700' }, L.name), h('div', { class: 'row' }, h('span', {}, streakN ? `Clean in a row: ${streakN}/2` : 'Play the whole line from memory.'), h('button', { class: 'btn sm ghost', onclick: () => openLinePicker() }, 'Change line')));
  box(); say(null, P_('From the start, no hints. Two clean runs in a row and the line is drilled.'));
  runLine(L, {
    from: 0, arrowsOk: false, teach: () => false,
    onAsk: () => say(null, P_(`Your move after ${lastMoveText()}.`)),
    onWrong: (p, mv, R) => wrongText(C, p, mv, R),
    onRight: (p, R) => { const i = R.ply - 1; if (R.wrong[i]) grade(p.card, 1); else if (isDue(p.card)) grade(p.card, R.hinted[i] ? 2 : 3); },
    onDone: R => {
      D.runs++; const clean = !Object.keys(R.wrong).length && !Object.keys(R.hinted).length;
      if (clean) { D.perfect++; sound('done'); }
      if (clean && streakN + 1 >= 2) {
        bumpMode(C, 'drill'); confetti();
        say(['good', 'Drilled'], P_(h('b', {}, L.name), ' is solid. Two clean runs in a row.'));
        const disc = linesIn(C).filter(isDisc).filter(l => l !== L);
        session(h('div', { class: 'acts' }, disc.length ? h('button', { class: 'btn pri sm', onclick: () => startMode('drill') }, 'Next line ›') : null, h('button', { class: 'btn sm', onclick: () => drillRun(L, 0) }, 'Again')));
        renderPanel(); return;
      }
      say(clean ? ['good', 'Clean run'] : ['bad', 'Again'], P_(clean ? 'One more clean run.' : `${plural(Object.keys(R.wrong).length, 'mistake')}. Let's go again from the top.`));
      later(() => drillRun(L, clean ? streakN + 1 : 0), 1200);
    },
  });
}

/* ----- Time trial ----- */
const TT = 90;
function timeStart() {
  const C = S.C; const key = C.id + ':time';
  G.reset(); G.movable = null; drawBoard();
  say(['info', 'Time'], P_(`${TT} seconds. Play as many correct moves as you can. A wrong move costs 5 seconds.`), P_(`Your best: ${P.best[key] || 0}`));
  session(h('div', { class: 'acts' }, h('button', { class: 'btn pri', onclick: () => timeGo() }, 'Start')));
}
function timeGo() {
  const C = S.C; const T = S.tt = { left: TT * 1000, score: 0, miss: 0, end: Date.now() + TT * 1000 };
  const clock = h('span', { class: 'clock' }); const sc = h('span', { class: 'big' }, '0');
  session(h('div', { class: 'row' }, clock, h('span', {}, 'Score ', sc)));
  const tick = () => { T.left = T.end - Date.now(); if (T.left <= 0) return timeOver(); clock.textContent = (T.left / 1000).toFixed(1); clock.classList.toggle('low', T.left < 10000); };
  S.timers.push(setInterval(tick, 100)); tick();
  const next = () => {
    const disc = linesIn(C).filter(isDisc); const L = disc[Math.floor(Math.random() * disc.length)];
    const from = Math.max(0, Math.floor(Math.random() * Math.max(1, L.plies.length - 6)));
    runLine(L, { from, quick: true, arrowsOk: false, teach: () => false,
      onAsk: () => say(null, P_('Go!')),
      onRight: () => { T.score++; sc.textContent = T.score; },
      onWrong: (p, mv) => { T.end -= 5000; T.miss++; sound('bad'); say(['bad', '−5 s'], P_(`It was ${p.san}.`)); const R = S.run; R.waiting = null; later(() => { playMove(p.san); R.ply++; S.shapes = []; R.step(); }, 500); },
      onDone: () => later(next, 150) });
  };
  next();
}
function timeOver() {
  const C = S.C; const T = S.tt; clearTimers(); S.token = Symbol(); G.movable = null; drawBoard(); S.mode = null;
  const key = C.id + ':time'; const rec = T.score > (P.best[key] || 0); if (rec) { P.best[key] = T.score; confetti(); }
  bumpMode(C, 'time'); sound('done');
  say([rec ? 'good' : 'info', rec ? 'New record' : 'Time'], P_(`You scored ${T.score} with ${plural(T.miss, 'mistake')}.`), P_(`Best: ${P.best[key]}`));
  session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('time') }, 'Play again')));
  renderPanel();
}

/* ----- Puzzles ----- */
// a puzzle is open once you know a line that reaches the position just before the opponent's mistake
function puzzleList(C) {
  return DATA.puzzles.filter(p => {
    if (p.course !== C.id) return false;
    if (!p.pk) { const g = new Chess(); p.moves.slice(0, -1).forEach(m => g.move(m)); p.pk = fkey(g.fen()); }
    const n = C.nodes.get(p.pk); if (!n) return false;
    for (const m of n.moves.values()) for (const id of m.lines) { const L = C.lineById.get(id); if (L.rank <= depthRank(C) && isDisc(L)) return true; }
    return false;
  });
}
function puzzleStart() {
  const C = S.C; const list = puzzleList(C);
  if (!list.length) { G.reset(); drawBoard(); say(null, P_('No puzzles yet for the lines you have discovered. Learn a few more lines.')); return; }
  const unsolved = list.filter(p => !(P.puz[p.id] && P.puz[p.id].ok));
  const pool = unsolved.length ? unsolved : list.slice().sort((a, b) => ((P.puz[a.id] || {}).last || 0) - ((P.puz[b.id] || {}).last || 0)).slice(0, 8);
  const pz = pool[Math.floor(Math.random() * Math.min(pool.length, unsolved.length ? 3 : pool.length))];
  const solved = list.filter(p => P.puz[p.id] && P.puz[p.id].ok).length;
  session(h('div', { class: 'row' }, h('span', {}, 'Puzzles solved'), h('span', { class: 'big' }, `${solved}/${list.length}`)));
  G.reset(); G.movable = null; const pre = pz.moves.length - 1;
  for (let i = 0; i < pre; i++) { const g = G.game(); const mv = g.move(pz.moves[i]); G.push(mv, g.fen()); }
  drawBoard();
  say(['info', 'Puzzle'], P_('Your opponent is about to leave the book…'));
  let tries = 0;
  later(() => {
    playMove(pz.moves[pre]); G.movable = C.color; drawBoard();
    say(['info', 'Punish it'], P_(`${moveNum(pre)} ${pz.moves[pre]} is a mistake. Find the best reply.`));
    const g0 = G.game(); const sol = g0.move(pz.sol);
    const finish = ok => { const r = P.puz[pz.id] || { ok: 0, fail: 0 }; ok ? r.ok++ : r.fail++; r.last = Date.now(); P.puz[pz.id] = r; bumpMode(C, 'puzzles'); saveP(); };
    S.mode = {
      onMove(mv) {
        if (mv.san === pz.sol) { const g = G.game(); g.move(mv.san); G.push(mv, g.fen()); G.movable = null; sound('good'); flash('good'); drawBoard(); finish(tries === 0); if (!tries) confetti();
          say(['good', tries ? 'Solved' : 'Solved first try'], P_(h('b', {}, pz.sol), '. ', pz.eval === 'mate' ? 'It leads to a forced mate.' : `Stockfish rates the position ${fmtCp(pz.eval)} for you after it.`));
          session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('puzzles') }, 'Next puzzle ›'))); }
        else { tries++; drawBoard(); flash('bad'); sound('bad'); if (tries >= 2) { S.shapes = [arrow(sol.from, sol.to)]; drawBoard(); say(['bad', 'Not quite'], P_(`The answer is ${pz.sol}. Play it to continue.`)); } else say(['bad', 'Try again'], P_(`${mv.san} doesn't punish it. Look for something forcing.`)); }
      },
      hint() { tries = Math.max(tries, 1); const g = G.game(); const sq = sol.from; S.shapes = [{ orig: sq, brush: 'blue' }]; drawBoard(); say(['blue', 'Hint'], P_('Use the highlighted piece.')); },
    };
  }, 700);
}

/* ----- Arena ----- */
function arenaStart() {
  const C = S.C; const A = S.arena = { log: [], inBook: true, over: false, moments: [] };
  G.reset(); G.movable = null; drawBoard();
  say(['info', 'Arena'], P_(`You play ${C.color === 'w' ? 'White' : 'Black'}. The opponent plays your repertoire lines first, then Stockfish takes over.`), P_('Every move gets graded. Mistakes become practice cards.'));
  arenaBox();
  Engine.whenReady(); S.mode = arenaMode;
  later(arenaTurn, 500);
}
function arenaBox() {
  const A = S.arena;
  session(h('div', { class: 'row' }, h('span', {}, A.inBook ? 'In your repertoire' : 'Out of book'), h('span', {}, `${A.moments.filter(m => m.bad).length} mistakes`)),
    h('div', { class: 'acts' }, h('button', { class: 'btn sm', onclick: () => arenaTakeback() }, icon('undo'), 'Take back'), h('button', { class: 'btn sm', onclick: () => arenaEnd('resign') }, icon('flag'), 'Resign'), h('button', { class: 'btn sm ghost', onclick: () => startMode('arena') }, 'New game')));
}
function arenaTurn() {
  const C = S.C; const A = S.arena; if (A.over) return;
  const g = G.game();
  if (g.isGameOver()) return arenaEnd();
  if (g.turn() === C.color) { G.movable = C.color; drawBoard(); A.evalBefore = null; arenaPreEval(); return; }
  G.movable = null; drawBoard();
  const book = bookMoves(C, g.fen());
  if (A.inBook && book.length) {
    const tot = book.reduce((s, m) => s + m.lines.size, 0); let r = Math.random() * tot; let pick = book[0];
    for (const m of book) { if ((r -= m.lines.size) <= 0) { pick = m; break; } }
    later(() => { playMove(pick.san); later(arenaTurn, 150); }, 500);
  } else {
    if (A.inBook) { A.inBook = false; arenaBox(); say(['info', 'Out of book'], P_('Your repertoire ends here. Now it is you against Stockfish. Find good moves.')); }
    const tok = S.token;
    Engine.run(g.fen(), { skill: SET.arenaLevel, movetime: 300 + SET.arenaLevel * 40, tag: 'arena' }).then(r => {
      if (S.token !== tok || A.over) return;
      if (!r || !r.best) { const ms = g.moves(); if (!ms.length) return arenaEnd(); return later(() => { playMove(ms[Math.floor(Math.random() * ms.length)]); arenaTurn(); }, 300); }
      const gg = G.game(); const mv = gg.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); playMove(mv.san); later(arenaTurn, 100);
    });
  }
}
function arenaPreEval() { const fen = G.fen; const A = S.arena; if (bookMoves(S.C, fen).length && A.inBook) return; A.pre = Engine.run(fen, { depth: 13, multipv: 1, tag: 'grade' }); }
S.mode = null;
const arenaMode = {
  onMove(mv, fenAfter) {
    const C = S.C; const A = S.arena; if (A.over) return;
    const fenBefore = G.fen; const book = bookMoves(C, fenBefore).filter(b => b.ours);
    G.push(mv, fenAfter); G.movable = null; sound(mv.captured ? 'capture' : 'move'); drawBoard();
    const ply = startPlyOf() + G.sans.length - 1;
    if (A.inBook && book.length) {
      if (book.some(b => b.san === mv.san)) { say(['good', 'Book move'], P_(mvTag(ply, mv.san), noteAt(C, fenBefore, mv.san) || 'That is your repertoire move.')); A.moments.push({ ply, san: mv.san, good: true }); later(arenaTurn, 250); }
      else {
        const want = book[0]; A.inBook = false;
        addMistake(C, fenBefore, want.san, want.from, want.to, `Your repertoire plays ${want.san} here.`);
        A.moments.push({ ply, san: mv.san, bad: true, best: want.san, why: 'left the repertoire' });
        say(['bad', 'Left your repertoire'], P_(`${mv.san} isn't in your repertoire. The move is `, h('b', {}, want.san), '.'), P_('Take it back to play the book move, or play on.'));
        arenaBox(); later(arenaTurn, 900);
      }
      return;
    }
    const pre = A.pre || Engine.run(fenBefore, { depth: 13, tag: 'grade' });
    const tok = S.token;
    say(null, P_('Checking your move…'));
    Promise.all([pre, Engine.run(fenAfter, { depth: 13, tag: 'grade2' })]).then(([a, b]) => {
      if (S.token !== tok) return;
      if (!a || !b || !a.info || !b.info) { later(arenaTurn, 200); return; }
      const me = C.color; const sgn = me === 'w' ? 1 : -1;
      const before = sgn * whiteCp(a.info, fenBefore), after = sgn * whiteCp(b.info, fenAfter);
      const wp = cp => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
      const drop = (wp(before) - wp(after)) * 100;
      const best = a.best; const gb = new Chess(fenBefore); let bestMv = null; try { bestMv = best ? gb.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }) : null; } catch {}
      const isBest = bestMv && bestMv.san === mv.san;
      let tag, kind;
      if (isBest || drop < 2) { tag = isBest ? 'Best move' : 'Excellent'; kind = 'good'; }
      else if (drop < 6) { tag = 'Good'; kind = 'good'; }
      else if (drop < 12) { tag = 'Inaccuracy'; kind = 'info'; }
      else if (drop < 22) { tag = 'Mistake'; kind = 'bad'; }
      else { tag = 'Blunder'; kind = 'bad'; }
      const bad = kind === 'bad';
      A.moments.push({ ply, san: mv.san, bad, tag, best: bestMv && bestMv.san, ev: after });
      if (bad && bestMv) addMistake(C, fenBefore, bestMv.san, bestMv.from, bestMv.to, `Stockfish prefers ${bestMv.san}.`);
      say([kind, tag], P_(mvTag(ply, mv.san), bad && bestMv ? `Better was ${bestMv.san}. ` : '', `Eval: ${fmtCp(after * sgn)}`), bad ? P_('Take it back and try again, or play on. This position is saved for Practice.') : null);
      arenaBox(); later(arenaTurn, bad ? 700 : 250);
    });
  },
  hint() {
    const C = S.C; const fen = G.fen; const book = bookMoves(C, fen).filter(b => b.ours);
    if (S.arena.inBook && book.length) { S.shapes = [arrow(book[0].from, book[0].to, 'blue')]; drawBoard(); say(['blue', 'Hint'], P_(`Your repertoire plays ${book[0].san}.`)); return; }
    say(['blue', 'Hint'], P_('Thinking…'));
    Engine.run(fen, { depth: 14, tag: 'hint' }).then(r => { if (!r || !r.best || G.fen !== fen) return; S.shapes = [arrow(r.best.slice(0, 2), r.best.slice(2, 4), 'blue')]; drawBoard(); say(['blue', 'Hint'], P_('Stockfish suggests the blue arrow.')); });
  },
};
function arenaTakeback() {
  const C = S.C; const A = S.arena; if (!A) return;
  Engine.stopTag('arena'); Engine.stopTag('grade'); Engine.stopTag('grade2'); S.token = Symbol();
  if (A.over) A.over = false;
  // undo back to the last position where it is our move
  let n = 0; do { G.pop(); n++; } while (G.sans.length && G.game().turn() !== C.color);
  if (!G.sans.length && G.game().turn() !== C.color) { return startMode('arena'); }
  const ply = startPlyOf() + G.sans.length;
  A.moments = A.moments.filter(m => m.ply < ply);
  // are we back inside the book?
  A.inBook = isInBook(C, G.fens);
  G.movable = C.color; S.shapes = []; drawBoard(); arenaBox(); say(null, P_('Taken back. Your move.')); A.pre = null; arenaPreEval();
}
function isInBook(C, fens) { for (let i = 0; i < fens.length - 1; i++) { const n = C.nodes.get(fkey(fens[i])); if (!n) return false; const g = new Chess(fens[i]); const san = G.sans[i]; if (!n.moves.has(san) || n.moves.get(san).minRank > depthRank(C)) return false; } return true; }
function arenaEnd(why) {
  const C = S.C; const A = S.arena; if (A.over) return; A.over = true; G.movable = null; drawBoard(); Engine.stopTag('arena');
  const g = G.game(); let res;
  if (why === 'resign') res = 'You resigned.';
  else if (g.isCheckmate()) res = g.turn() === C.color ? 'Checkmate. You lost this one.' : 'Checkmate! You won.';
  else if (g.isDraw()) res = 'Draw.'; else res = 'Game over.';
  if (g.isCheckmate() && g.turn() !== C.color) confetti();
  bumpMode(C, 'arena');
  const bad = A.moments.filter(m => m.bad);
  say(['info', 'Game over'], P_(res), P_(bad.length ? `Key moments: ${bad.map(m => `${moveNum(m.ply)} ${m.san} (better ${m.best})`).join(', ')}. They are saved for Practice.` : 'No mistakes. Excellent game.'));
  session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('arena') }, 'New game'), why === 'resign' ? null : h('button', { class: 'btn sm', onclick: () => arenaTakeback() }, icon('undo'), 'Take back'), bad.length ? h('button', { class: 'btn sm', onclick: () => startMode('practice') }, 'Practice mistakes') : null));
  renderPanel();
}
function addMistake(C, fen, san, from, to, why) {
  const id = `${C.id}|${fkey(fen)}|${san}`;
  const now = Date.now(); const old = P.mcards[id];
  P.mcards[id] = { ...(old || {}), id, course: C.id, fen, san, from, to, why, due: now, upd: now, retired: false };
  saveP(); Sync.putM(P.mcards[id]);
}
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
