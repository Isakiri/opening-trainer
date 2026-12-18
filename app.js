/* Opening Trainer: plain script, no build step, no network needed. */
(function () {
'use strict';
const { Chess } = window.ChessLib;
const Chessground = window.Chessground;
const DATA = window.DATA;
const EVALS = DATA.evals || {};

/* ================= helpers ================= */
const $ = s => document.querySelector(s);
const h = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
};
const fkey = fen => fen.split(' ').slice(0, 4).join(' ');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = weighted => { const t = weighted.reduce((s, [, w]) => s + w, 0); let r = Math.random() * t; for (const [v, w] of weighted) { if ((r -= w) <= 0) return v; } return weighted[weighted.length - 1][0]; };
const DAY = 864e5, MIN = 6e4;
const today = () => new Date().toISOString().slice(0, 10);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
function modal(title, ...body) {
  const wrap = h('div', { class: 'modal', onclick: e => { if (e.target === wrap) close(); } });
  const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  wrap.append(h('div', { class: 'mbox', role: 'dialog', 'aria-label': title }, h('h3', {}, title), ...body, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: close }, 'Close'))));
  document.body.append(wrap); return close;
}
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');
async function download(name, text, type = 'application/json') {
  if (inClaude()) {
    // inside Claude the page can't start downloads itself; use the platform's save dialog, else show the text to copy
    let dl = null; try { dl = await window.claude.use('downloads'); } catch {}
    if (dl) { try { await dl.save({ filename: name, data: text }); toast('Saved ' + name); return; } catch (e) { console.warn('download', e); } }
    if (text.length < 400000) { const ta = h('textarea', { rows: 8, readonly: true }); ta.value = text; modal('Copy ' + name, h('p', {}, 'Downloads are blocked here. Copy this text and save it as ' + name + '.'), ta, h('button', { class: 'btn pri', onclick: () => { ta.select(); navigator.clipboard.writeText(text).then(() => toast('Copied'), () => { document.execCommand('copy'); toast('Copied'); }); } }, 'Copy')); }
    else toast('Downloads are blocked here. Open the app from its website to download.');
    return;
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function ask(question, yesLabel, onYes) {
  const close = modal(question, h('div', { class: 'row' }, h('button', { class: 'btn red', onclick: () => { close(); onYes(); } }, yesLabel)));
}

/* ================= settings ================= */
const SK = 'ot2-settings';
const SET = Object.assign({ arrows: true, coords: true, sound: true, theme: 'brown', speed: 'normal', newPerDay: 20, engineLevel: 5, engineEval: true, retention: 0.9 }, (() => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } })());
const saveSet = () => { try { localStorage.setItem(SK, JSON.stringify(SET)); } catch {} };
const delay = () => ({ fast: 250, normal: 550, slow: 900 }[SET.speed] || 550);
document.body.classList.add('theme-' + SET.theme);

/* ================= sound ================= */
let actx = null;
function beep(kind) {
  if (!SET.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    const f = { move: 520, capture: 380, good: 880, bad: 180, done: 660 }[kind] || 500;
    o.type = kind === 'bad' ? 'sawtooth' : 'triangle'; o.frequency.setValueAtTime(f, t);
    if (kind === 'done') o.frequency.setValueAtTime(990, t + .09);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'bad' ? .05 : .09, t + .01);
    g.gain.exponentialRampToValueAtTime(.0001, t + (kind === 'done' ? .25 : .12));
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .3);
  } catch {}
}

/* ================= repertoire model ================= */
const CHAPTERS = DATA.chapters;
const SETS = DATA.sets;
const LINES = [];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// tree per colour: fen -> { mine:Set<san>, replies: Map<san,{n,from,to}>, path:[san] }
const TREE = { w: new Map(), b: new Map() };
const CARDS = new Map(); // id -> {id,color,fen,sans:Set,from,to,path,chapters:Set,lines:Set}
for (const ch of CHAPTERS) {
  ch.cards = new Set(); ch.tree = new Map();
  ch.lines.forEach((l, i) => {
    l.id = ch.id + '--' + slug(l.name); l.ch = ch; l.num = i + 1; LINES.push(l);
    const g = new Chess(); const path = []; l.cardIds = [];
    for (const m of l.moves) {
      const fen = fkey(g.fen()); const turn = g.turn();
      const mv = g.move(m.san); if (!mv) { console.warn('bad move', l.name, m.san); break; }
      m.fenBefore = fen; m.color = turn;
      for (const tree of [TREE[ch.color], ch.tree]) {
        let node = tree.get(fen); if (!node) { node = { mine: new Set(), replies: new Map(), path: path.slice() }; tree.set(fen, node); }
        if (turn === ch.color) node.mine.add(m.san);
        else { const r = node.replies.get(m.san) || { n: 0, from: mv.from, to: mv.to }; r.n++; node.replies.set(m.san, r); }
      }
      if (turn === ch.color) {
        const id = ch.color + '|' + fen + '|' + m.san;
        let c = CARDS.get(id);
        if (!c) { c = { id, color: ch.color, fen, san: m.san, sans: new Set([m.san]), path: path.slice(), chapters: new Set(), lines: new Set() }; CARDS.set(id, c); } c.chapters.add(ch.id); c.lines.add(l.id); ch.cards.add(id); if (!l.cardIds.includes(id)) l.cardIds.push(id);
        m.cardId = id;
      }
      path.push(m.san);
    }
  });
}
const lineById = Object.fromEntries(LINES.map(l => [l.id, l]));
const chById = Object.fromEntries(CHAPTERS.map(c => [c.id, c]));
const noteOf = m => DATA.notes[m.k] || null;
const noteFor = (color, fen, san) => { for (const l of LINES) { if (l.ch.color !== color) continue; for (const m of l.moves) if (m.fenBefore === fen && m.san === san) { const n = noteOf(m); if (n) return n; } } return null; };

/* ================= spaced repetition (FSRS-5) ================= */
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5, FACTOR = 19 / 81;
const clampD = d => Math.min(10, Math.max(1, d));
const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
const retr = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY);
const ivlDays = s => Math.max(1, Math.round(s / FACTOR * (Math.pow(SET.retention, 1 / DECAY) - 1)));
function fsrs(card, g, now) {
  // g: 1 again, 2 hard, 3 good, 4 easy
  const c = { ...card };
  if (!c.s) { c.s = W[g - 1]; c.d = initD(g); }
  else {
    const t = Math.max(0, (now - c.last) / DAY);
    const r = retr(t, c.s);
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

/* ================= progress store ================= */
const PK = 'ot2-progress';
let P = (() => { try { return JSON.parse(localStorage.getItem(PK) || 'null'); } catch { return null; } })() || {};
P.cards = P.cards || {}; P.log = P.log || {}; P.best = P.best || {}; P.days = P.days || []; P.newToday = P.newToday || { d: '', n: 0 };
const saveP = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch { toast('Could not save progress (storage full or blocked).'); } if (window.Sync) Sync.metaSoon(); };

/* ================= sync to the viewer's Claude account (only when opened inside Claude) ================= */
const Sync = {
  state: 'local', db: null, uid: null, metaT: null, queue: [], busy: false,
  b64: str => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  async init() {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return this.set('local');
      this.set('connecting');
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return this.set('local');
      const uid = await user.id(); if (!uid) return this.set('local');
      this.db = db; this.uid = uid;
      const base = `data/users/${uid}`;
      let metaSnap, cardSnap, mSnap, tries = 0;
      for (;;) {
        [metaSnap, cardSnap, mSnap] = await Promise.all([db.doc(base + '/meta').get(), db.collection(base + '/lists/cards').get(), db.collection(base + '/lists/mcards').get()]);
        const cached = [metaSnap, cardSnap, mSnap].some(x => x && x.metadata && x.metadata.fromCache);
        if (!cached) break;
        if (++tries >= 4) { this.readOnlyPull = true; break; }
        await new Promise(r => setTimeout(r, 2500));
      }
      let changed = false; const pushCards = new Set(Object.keys(P.cards)); const pushM = new Set(Object.keys(P.mcards || {}));
      for (const d of cardSnap.docs) { const v = d.data(); if (!v || !v.k) continue; const l = P.cards[v.k];
        if (!l || (v.last || 0) > (l.last || 0)) { const { k, ...rest } = v; P.cards[k] = rest; changed = true; pushCards.delete(v.k); } else if ((v.last || 0) === (l.last || 0)) pushCards.delete(v.k); }
      P.mcards = P.mcards || {};
      for (const d of mSnap.docs) { const v = d.data(); if (!v || !v.id) continue; const l = P.mcards[v.id];
        if (!l || (v.upd || 0) > (l.upd || 0)) { P.mcards[v.id] = { ...v }; changed = true; pushM.delete(v.id); } else if ((v.upd || 0) === (l.upd || 0)) pushM.delete(v.id); }
      if (metaSnap.exists) { const m = metaSnap.data(); changed = this.mergeMeta(m) || changed; }
      try { localStorage.setItem(PK, JSON.stringify(P)); } catch {}
      if (!this.readOnlyPull) { for (const id of pushCards) this.putCard(id); for (const id of pushM) this.putM(P.mcards[id]); this.metaSoon(0); }
      this.set('synced');
      if (changed) { updateBadge(); if (VIEW === 'home' || VIEW === 'stats') go(VIEW); }
    } catch (e) { console.warn('sync', e); this.set('local'); }
  },
  mergeMeta(m) {
    if (!m) return false; let ch = false;
    for (const [d, v] of Object.entries(m.log || {})) { const l = P.log[d]; if (!l || v.n > l.n) { P.log[d] = { ...v }; ch = true; } }
    const days = new Set([...(P.days || []), ...(m.days || [])]); if (days.size !== P.days.length) { P.days = [...days].sort(); ch = true; }
    for (const [k, v] of Object.entries(m.best || {})) if (!(P.best[k] >= v)) { P.best[k] = v; ch = true; }
    P.puz = P.puz || {}; for (const [k, v] of Object.entries(m.puz || {})) { const l = P.puz[k]; if (!l || (v.ok + v.fail) > (l.ok + l.fail)) { P.puz[k] = { ...v }; ch = true; } }
    if ((m.arenaUpd || 0) > (P.arenaUpd || 0)) { P.arena = { ...(m.arena || {}) }; P.arenaUpd = m.arenaUpd; ch = true; }
    return ch;
  },
  set(st) { this.state = st; const el = document.getElementById('syncState'); if (el) el.textContent = this.label(); const dot = document.getElementById('syncDot'); if (dot) { dot.dataset.s = st; dot.title = this.label(); } },
  label() { return { synced: 'Synced to your Claude account', connecting: 'Connecting to your Claude account…', error: 'Sync paused (will retry)', local: 'Saved in this browser' }[this.state] || ''; },
  enqueue(fn) { if (!this.db) return; this.queue.push(fn); this.pump(); },
  async pump() { if (this.busy) return; this.busy = true; while (this.queue.length) { const fn = this.queue.shift(); try { await fn(); if (this.state === 'error') this.set('synced'); } catch (e) { console.warn('sync write', e); this.set('error'); } } this.busy = false; },
  putCard(id) { if (!this.db || !P.cards[id]) return; const v = { k: id, ...P.cards[id] }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/lists/cards/${this.b64(id)}`).set(v)); },
  putM(c) { if (!this.db || !c) return; const v = { ...c }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/lists/mcards/${this.b64(c.id)}`).set(v)); },
  metaSoon(ms = 1500) { if (!this.db) return; clearTimeout(this.metaT); this.metaT = setTimeout(() => { const v = { log: P.log, days: P.days, best: P.best, puz: P.puz || {}, arena: P.arena || {}, arenaUpd: P.arenaUpd || 0, upd: Date.now() }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/meta`).set(v)); }, ms); },
};
window.Sync = Sync;
const cs = id => P.cards[id] || null;
const isLearned = id => !!cs(id);
const isDue = id => { const c = cs(id); return !!c && c.due <= Date.now(); };
const isMastered = id => { const c = cs(id); return !!c && c.s >= 21; };
function logDay(ok) {
  const d = today(); const L = P.log[d] || (P.log[d] = { n: 0, ok: 0 }); L.n++; if (ok) L.ok++;
  if (!P.days.includes(d)) P.days.push(d);
}
function grade(id, g) {
  const now = Date.now();
  const first = !cs(id);
  P.cards[id] = fsrs(cs(id) || {}, g, now);
  if (first) { const d = today(); if (P.newToday.d !== d) P.newToday = { d, n: 0 }; P.newToday.n++; }
  logDay(g >= 3); saveP(); updateBadge(); Sync.putCard(id);
}
function streak() {
  const set = new Set(P.days); let n = 0; const d = new Date();
  if (!set.has(today())) d.setDate(d.getDate() - 1);
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const dueIds = (filter) => [...CARDS.keys()].filter(id => isDue(id) && (!filter || filter(CARDS.get(id))));
function chStats(ch) {
  let m = 0, l = 0, d = 0; for (const id of ch.cards) { if (isMastered(id)) m++; else if (isLearned(id)) l++; if (isDue(id)) d++; }
  const linesLearned = ch.lines.filter(x => x.cardIds.every(isLearned)).length;
  return { total: ch.cards.size, m, l, n: ch.cards.size - m - l, d, linesLearned };
}
function updateBadge() { const n = dueIds().length + Object.values(P.mcards || {}).filter(c => c.due <= Date.now() && !c.retired).length; const b = $('#dueBadge'); if (b) { b.hidden = !n; b.textContent = n; } }

/* ================= engine (Stockfish 19 lite, in a worker) ================= */
const Engine = {
  w: null, ready: false, failed: false, q: [], cur: null, waiters: [],
  start() {
    if (this.w || this.failed) return;
    try {
      let url = 'vendor/stockfish-19-lite-single.js';
      if (window.SF_CDN) {
        // Claude version: the engine comes from the jsDelivr CDN (pure-JS build, no separate wasm file)
        url = URL.createObjectURL(new Blob(['importScripts(' + JSON.stringify(window.SF_CDN) + ');'], { type: 'text/javascript' }));
      } else if (window.SF_EMBED) {
        // single-file build: the worker serves its own embedded wasm, so it also works from file://
        const prelude = 'const __b=atob("' + window.SF_EMBED.wasm + '");const __u=new Uint8Array(__b.length);for(let i=0;i<__b.length;i++)__u[i]=__b.charCodeAt(i);' +
          'const __f=self.fetch.bind(self);self.fetch=(u,o)=>String(u).startsWith("embedded:")?Promise.resolve(new Response(__u,{headers:{"Content-Type":"application/wasm"}})):__f(u,o);\n';
        const js = URL.createObjectURL(new Blob([prelude, window.SF_EMBED.js], { type: 'text/javascript' }));
        url = js + '#' + encodeURIComponent('embedded:stockfish.wasm');
      }
      this.w = new Worker(url);
      this.w.onmessage = e => this.onLine(String(e.data));
      this.w.onerror = () => this.fail();
      this.w.postMessage('uci');
      this.timeout = setTimeout(() => { if (!this.ready) this.fail(); }, window.SF_CDN ? 60000 : 20000);
    } catch { this.fail(); }
  },
  fail() { this.failed = true; this.ready = false; try { this.w && this.w.terminate(); } catch {} this.w = null; this.waiters.splice(0).forEach(f => f(false)); if (this.cur) { this.cur.resolve(null); this.cur = null; } this.q.splice(0).forEach(j => j.resolve(null)); },
  onLine(line) {
    if (line === 'uciok') { this.w.postMessage('setoption name Hash value 16'); this.w.postMessage('isready'); return; }
    if (line === 'readyok' && !this.ready) { this.ready = true; clearTimeout(this.timeout); this.waiters.splice(0).forEach(f => f(true)); this.next(); return; }
    const j = this.cur; if (!j) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      const sc = line.match(/score (cp|mate) (-?\d+)/), pv = line.match(/ pv (.+)$/), dp = line.match(/ depth (\d+)/);
      if (sc && pv && !line.includes('upperbound') && !line.includes('lowerbound')) {
        j.info = { type: sc[1], v: +sc[2], pv: pv[1].split(' '), depth: +(dp && dp[1]) };
        j.onInfo && j.onInfo(j.info);
      }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]; this.cur = null;
      j.resolve(j.cancelled ? null : { best: best && best !== '(none)' ? best : null, info: j.info, fen: j.fen });
      this.next();
    }
  },
  whenReady() { this.start(); if (this.ready) return Promise.resolve(true); if (this.failed) return Promise.resolve(false); return new Promise(r => this.waiters.push(r)); },
  next() {
    if (!this.ready || this.cur || !this.q.length) return;
    const j = this.cur = this.q.shift();
    this.w.postMessage('setoption name Skill Level value ' + (j.skill ?? 20));
    this.w.postMessage('position fen ' + j.fen);
    this.w.postMessage('go ' + (j.movetime ? 'movetime ' + j.movetime : 'depth ' + (j.depth || 14)));
  },
  run(fen, opts = {}) {
    return new Promise(resolve => {
      this.start(); if (this.failed) return resolve(null);
      // drop stale queued jobs of the same kind
      if (opts.tag) { this.q = this.q.filter(j => { if (j.tag === opts.tag) { j.resolve(null); return false; } return true; }); if (this.cur && this.cur.tag === opts.tag) { this.cur.cancelled = true; this.w.postMessage('stop'); } }
      this.q.push({ fen, ...opts, resolve }); this.next();
    });
  },
  stopTag(tag) { this.q = this.q.filter(j => { if (j.tag === tag) { j.resolve(null); return false; } return true; }); if (this.cur && this.cur.tag === tag) { this.cur.cancelled = true; this.w && this.w.postMessage('stop'); } },
};
// score from White's point of view, in pawns; mate -> ±100
function whiteScore(info, fen) {
  if (!info) return null;
  const stm = fen.split(' ')[1];
  let v = info.type === 'mate' ? (info.v > 0 ? 100 : -100) : info.v / 100;
  return stm === 'w' ? v : -v;
}

/* ================= board ================= */
let cg = null, boardEl = null;
function dests(g) { const d = new Map(); for (const m of g.moves({ verbose: true })) { if (!d.has(m.from)) d.set(m.from, []); d.get(m.from).push(m.to); } return d; }
const colorName = c => c === 'w' ? 'white' : 'black';
function mountBoard(el, orientation, onMove) {
  if (cg) { try { cg.destroy(); } catch {} }
  boardEl = el;
  cg = Chessground(el, {
    orientation: colorName(orientation), coordinates: SET.coords, animation: { duration: 220 },
    highlight: { lastMove: true, check: true }, premovable: { enabled: false },
    movable: { free: false, color: undefined, showDests: true, events: { after: (o, d) => onMove && onMove(o, d) } },
    draggable: { showGhost: true }, drawable: { enabled: true, visible: true },
  });
  return cg;
}
function showGame(g, last, movableColor) {
  const hist = g.history({ verbose: true }); const lm = last || (hist.length ? [hist[hist.length - 1].from, hist[hist.length - 1].to] : undefined);
  cg.set({ fen: g.fen(), turnColor: colorName(g.turn()), lastMove: lm, check: g.inCheck() ? colorName(g.turn()) : false,
    movable: { color: movableColor ? colorName(movableColor) : undefined, dests: movableColor ? dests(g) : new Map() } });
}
function shapesFrom(arr, extra = []) {
  const B = { G: 'green', R: 'red', B: 'blue', Y: 'yellow' };
  const out = [];
  if (SET.arrows) for (const a of arr || []) { const b = B[a[0]] || 'green'; const s = a.slice(1); out.push(s.length >= 4 ? { orig: s.slice(0, 2), dest: s.slice(2, 4), brush: b } : { orig: s.slice(0, 2), brush: b }); }
  return out.concat(extra);
}
function flash(kind) { if (!boardEl) return; boardEl.classList.remove('flash-good', 'flash-bad'); void boardEl.offsetWidth; boardEl.classList.add('flash-' + kind); }
function setEval(cp, orientation) {
  const bar = $('#evalbar'); if (!bar) return;
  bar.classList.toggle('flip', orientation === 'b');
  if (cp == null) { bar.querySelector('i').style.height = '50%'; bar.querySelector('span').textContent = ''; return; }
  const pawns = Math.max(-10, Math.min(10, cp));
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.45 * pawns)) - 1);
  bar.querySelector('i').style.height = pct + '%';
  const sp = bar.querySelector('span');
  sp.textContent = Math.abs(cp) >= 100 ? 'M' : (cp > 0 ? '+' : '') + cp.toFixed(1);
  const whiteSide = cp >= 0; const bottomIsWhite = orientation !== 'b';
  sp.className = whiteSide === bottomIsWhite ? 'lo' : 'hi';
  if (!whiteSide) sp.style.color = bottomIsWhite ? '#eee' : '#eee'; else sp.style.color = '#222';
}
function bookEval(fen) { const v = EVALS[fkey(fen)]; return v == null ? null : v / 100; }

/* ================= routing ================= */
let VIEW = null; let cleanup = null;
function go(view, arg) {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  Engine.stopTag('eval'); Engine.stopTag('play'); Engine.stopTag('judge');
  VIEW = view; updateBadge();
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.go === view || (view === 'trainer' && false)));
  const main = $('#main'); main.innerHTML = '';
  ({ home: renderHome, review: () => startTrainer({ mode: 'review' }), explore: renderExplore, stats: renderStats, settings: renderSettings, trainer: startTrainer }[view] || renderHome)(arg);
  window.scrollTo({ top: 0 });
  if (view !== 'trainer' && view !== 'review' && view !== 'explore') { try { history.replaceState(null, '', '#' + ({ settings: 'prefs', stats: 'progress' }[view] || view)); } catch {} }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

/* ================= home ================= */
function thumb(moves, color) {
  const g = new Chess(); for (const s of moves.split(' ')) g.move(s);
  const el = h('div', { class: 'thumb' });
  requestAnimationFrame(() => Chessground(el, { fen: g.fen(), orientation: colorName(color), viewOnly: true, coordinates: false }));
  return el;
}
const THUMB = { italian: 'e4 e5 Nf3 Nc6 Bc4', e4other: 'e4 c5 c3', london: 'd4 d5 Bf4', caro: 'e4 c6 d4 d5', qgd: 'd4 d5 c4 e6', modern: 'e4 g6 d4 Bg7' };
const hasLine = c => LINES.some(l => l.ch.color === c && l.cardIds.every(isLearned));
function renderHome() {
  const main = $('#main');
  const due = dueIds().length, total = CARDS.size;
  let mastered = 0, learned = 0; for (const id of CARDS.keys()) { if (isMastered(id)) mastered++; if (isLearned(id)) learned++; }
  const st = streak(); const tl = P.log[today()] || { n: 0, ok: 0 };
  main.append(
    h('h1', {}, 'Your repertoire'),
    h('p', { class: 'sub' }, `${CHAPTERS.length} openings · ${LINES.length} lines · ${total} positions where you have to find the move`),
    h('div', { class: 'hero', style: 'margin-top:16px' },
      h('div', { class: 'stat big' },
        h('div', {}, h('b', {}, due ? plural(due, 'move') + ' due' : learned ? 'All caught up' : 'Start learning'),
          h('span', {}, due ? 'Review now so they stick. It takes a minute or two.' : learned ? 'Nothing to review right now. Learn a new line or practice.' : 'Pick an opening below and press Learn.')),
        h('div', { class: 'row' }, due ? h('button', { class: 'btn pri', onclick: () => go('review') }, 'Start review') : learned ? h('button', { class: 'btn pri', disabled: !hasLine('w'), onclick: () => go('trainer', { mode: 'practice', color: 'w' }) }, 'Practice White') : h('button', { class: 'btn pri', onclick: () => go('trainer', { ch: CHAPTERS[0].id, mode: 'learn' }) }, 'Learn ' + CHAPTERS[0].title),
          learned ? h('button', { class: 'btn', disabled: !hasLine('b'), onclick: () => go('trainer', { mode: 'practice', color: 'b' }) }, 'Practice Black') : null)),
      h('div', { class: 'stat' }, h('b', {}, `${learned}/${total}`), h('span', {}, 'moves learned')),
      h('div', { class: 'stat' }, h('b', {}, mastered), h('span', {}, 'mastered (remembered 3+ weeks)')),
      h('div', { class: 'stat' }, h('b', {}, st + (st ? ' 🔥' : '')), h('span', {}, `day streak · ${tl.n} reviews today`)),
    ));
  for (const [color, label] of [['w', 'As White'], ['b', 'As Black']]) {
    main.append(h('h2', {}, h('span', { class: 'pill ' + color }, color === 'w' ? 'White' : 'Black'), label));
    const grid = h('div', { class: 'chgrid' });
    for (const ch of CHAPTERS.filter(c => c.color === color)) {
      const s = chStats(ch);
      grid.append(h('div', { class: 'ch' },
        h('div', { class: 'ch-top', onclick: () => go('trainer', { ch: ch.id, mode: s.linesLearned ? 'lines' : 'learn' }) },
          thumb(THUMB[ch.id] || ch.lines[0].moves.slice(0, 4).map(m => m.san).join(' '), color),
          h('div', {}, h('div', { class: 'ch-title' }, ch.title), h('div', { class: 'ch-sub' }, ch.sub),
            h('div', { class: 'ch-meta' }, h('span', { class: 'pill' }, `${s.linesLearned}/${ch.lines.length} lines`), s.d ? h('span', { class: 'pill due' }, `${s.d} due`) : s.m === s.total ? h('span', { class: 'pill ok' }, 'mastered') : null))),
        h('div', { class: 'bar', title: `${s.m} mastered, ${s.l} learning, ${s.n} new` }, h('i', { class: 'm', style: `width:${100 * s.m / s.total}%` }), h('i', { class: 'l', style: `width:${100 * s.l / s.total}%` })),
        h('div', { class: 'ch-actions' },
          h('button', { class: 'btn sm' + (s.linesLearned < ch.lines.length ? ' pri' : ''), onclick: () => go('trainer', { ch: ch.id, mode: 'learn' }) }, s.linesLearned < ch.lines.length ? (s.linesLearned ? 'Continue' : 'Learn') : 'Relearn'),
          h('button', { class: 'btn sm', disabled: !s.linesLearned, title: s.linesLearned ? '' : 'Learn a line first', onclick: () => go('trainer', { ch: ch.id, mode: 'practice' }) }, 'Practice'),
          h('button', { class: 'btn sm', disabled: !s.d, onclick: () => go('trainer', { ch: ch.id, mode: 'review' }) }, 'Review'))));
    }
    main.append(grid);
  }
  main.append(h('div', { class: 'legend', style: 'margin-top:14px' }, h('span', {}, h('i', { style: 'background:var(--good)' }), 'Mastered'), h('span', {}, h('i', { style: 'background:var(--accent)' }), 'Learning'), h('span', {}, h('i', { style: 'background:var(--card3)' }), 'New')));
}

/* ================= trainer ================= */
// T holds the live session
let T = null;
const MODES = [
  ['learn', 'Learn'], ['review', 'Review'], ['practice', 'Practice'], ['drill', 'Drill'],
  ['speed', 'Time trial'], ['puzzles', 'Puzzles'], ['arena', 'Arena'], ['lines', 'Lines'],
];
function trainerLayout() {
  const main = $('#main');
  main.append(h('div', { class: 'trainer' },
    h('div', { class: 'board-col' },
      h('div', { class: 'evalbar', id: 'evalbar', title: 'Evaluation' }, h('i'), h('span')),
      h('div', { class: 'board-wrap' }, h('div', { class: 'board', id: 'board' }))),
    h('div', { class: 'panel', id: 'panel' },
      h('div', { class: 'p-head' }, h('button', { class: 'back', onclick: () => go('home') }, '← Home'), h('div', { class: 'p-title', id: 'ptitle' }), h('button', { class: 'btn sm ghost', id: 'flipBtn', title: 'Flip board (F)', onclick: () => cg && cg.toggleOrientation() }, '⇅')),
      h('div', { class: 'modes', id: 'modes' }),
      h('div', { class: 'progressline', id: 'prog' }, h('i')),
      h('div', { class: 'coach', id: 'coach', 'aria-live': 'polite' }),
      h('div', { class: 'acts', id: 'acts' }),
      h('div', { class: 'moves', id: 'moves' }),
      h('div', { class: 'ctrl', id: 'ctrl' }),
      h('div', { class: 'scoreline', id: 'scoreline' }))));
}
function setTitle() {
  const t = T.ch ? T.ch.title : T.color ? (T.color === 'w' ? 'All White openings' : 'All Black openings') : 'All openings';
  $('#ptitle').textContent = t;
  const M = $('#modes'); M.innerHTML = '';
  const scope = T.ch ? [...T.ch.cards] : [...CARDS.keys()].filter(id => !T.color || CARDS.get(id).color === T.color);
  const learned = scope.filter(isLearned).length, due = scope.filter(isDue).length;
  const anyLine = LINES.some(l => (T.ch ? l.ch === T.ch : !T.color || l.ch.color === T.color) && l.cardIds.every(isLearned));
  const key = scopeKey();
  const mdue = T.ch ? 0 : dueMistakes().length;
  for (const [k, label] of MODES) {
    if (!T.ch && (k === 'learn' || k === 'lines')) continue;
    const pz = puzzlesFor().length;
    const sub = { review: due + mdue ? `${due + mdue} due` : 'none due', learn: T.ch ? `${T.ch.lines.filter(l => l.cardIds.every(isLearned)).length}/${T.ch.lines.length} lines` : '',
      speed: P.best['t:' + key] ? 'best ' + P.best['t:' + key] : '90 sec', drill: P.best['d:' + key] ? 'best ' + P.best['d:' + key] : 'streak', lines: T.ch ? `${T.ch.lines.length} lines` : '',
      puzzles: `${pz} puzzles`, arena: `rating ${arenaRating()}`, practice: `${learned} moves` }[k];
    const needs = (k === 'practice' || k === 'speed' || k === 'drill') && !anyLine;
    M.append(h('button', { class: T.mode === k ? 'on' : '', disabled: needs || (k === 'puzzles' && !pz), title: needs ? 'Learn a line first' : '', onclick: () => switchMode(k) }, label, h('small', {}, sub)));
  }
  M.style.gridTemplateColumns = `repeat(${Math.min(4, M.children.length)},1fr)`;
}
const scopeKey = () => T.ch ? T.ch.id : T.color || 'all';
function switchMode(k) { const a = { ch: T.ch && T.ch.id, color: T.color, mode: k }; go('trainer', a); }
function coach(...kids) { const c = $('#coach'); c.innerHTML = ''; c.append(...kids.flat().filter(Boolean)); c.scrollTop = 0; }
function coachAdd(...kids) { const c = $('#coach'); c.append(...kids.flat().filter(Boolean)); c.scrollTop = c.scrollHeight; }
function acts(...btns) { const a = $('#acts'); a.innerHTML = ''; a.append(...btns.flat().filter(Boolean)); }
const B = (label, fn, cls = '') => h('button', { class: 'btn sm ' + cls, onclick: fn }, label);
function status(kind, text) { return h('div', { class: 'status ' + kind }, text); }
function moveTag(san, ply, myColor) { const mine = (ply % 2 === 0) === (myColor === 'w'); const n = Math.floor(ply / 2) + 1; return h('span', { class: 'mv' + (mine ? ' me' : '') }, `${n}.${ply % 2 ? '..' : ''} ${san}`); }
function notePara(color, fen, san, ply, myColor) { const n = noteFor(color, fen, san); return h('p', {}, moveTag(san, ply, myColor), n && n.t ? n.t : ''); }
function renderMoves(sans, cur, onClick) {
  const el = $('#moves'); if (!el) return; el.innerHTML = '';
  sans.forEach((s, i) => {
    if (i % 2 === 0) el.append(h('span', { class: 'n' }, `${i / 2 + 1}.`));
    el.append(onClick ? h('button', { class: i === cur ? 'on' : '', onclick: () => onClick(i) }, s) : h('span', { class: 'mv' }, s));
  });
  el.scrollTop = el.scrollHeight;
}
function setProg(frac, time) { const p = $('#prog'); if (!p) return; p.classList.toggle('time', !!time); p.querySelector('i').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; }
function setScore(l, r) { const s = $('#scoreline'); if (s) { s.innerHTML = ''; s.append(h('span', {}, l || ''), h('span', {}, r || '')); } }
function evalHere() {
  if (!T || !T.game) return;
  const fen = T.game.fen(); const be = bookEval(fen);
  if (be != null) { setEval(be, T.orient); return; }
  if (!SET.engineEval) { setEval(null, T.orient); return; }
  Engine.run(fen, { depth: 12, tag: 'eval' }).then(r => { if (r && T && T.game && T.game.fen() === r.fen) setEval(whiteScore(r.info, r.fen), T.orient); });
}

function startTrainer(arg = {}) {
  trainerLayout();
  const ch = arg.ch ? chById[arg.ch] : null;
  T = { ch, color: ch ? ch.color : arg.color || null, mode: arg.mode || 'learn', game: new Chess(), timers: [] };
  T.orient = T.color || 'w';
  mountBoard($('#board'), T.orient, (o, d) => onUserMove(o, d));
  cleanup = () => { T && T.timers.forEach(clearTimeout); T && clearInterval(T.clock); T = null; };
  setTitle();
  ({ learn: learnStart, practice: practiceStart, review: reviewStart, speed: speedStart, drill: drillStart, puzzles: puzzleStart, arena: arenaStart, lines: linesView }[T.mode] || learnStart)(arg);
}
const later = (fn, ms) => { const t = setTimeout(() => { if (T) fn(); }, ms); T.timers.push(t); return t; };

/* ---------- shared "play a line / walk the tree" engine ----------
   A run has: color (side you play), and a policy that gives the opponent's next move.
   For your moves we check against the repertoire (the card's accepted moves). */
function beginRun(run) {
  T.run = Object.assign({ graded: new Set(), mistakes: 0, sans: [], waiting: false }, run);
  T.game = new Chess();
  T.orient = run.color; cg.set({ orientation: colorName(run.color) }); cg.setAutoShapes([]);
  if (run.prefix && run.prefix.length) { for (const s of run.prefix) { T.game.move(s); T.run.sans.push(s); } }
  showGame(T.game); renderMoves(T.run.sans); evalHere();
  later(stepRun, run.prefix && run.prefix.length ? 350 : 200);
}
function stepRun() {
  const R = T.run; if (!R) return;
  const fen = fkey(T.game.fen());
  if (T.game.turn() === R.color) {
    let E = R.expect ? R.expect(fen) : null;
    if (!E) { const node = (T.ch ? T.ch.tree : TREE[R.color]).get(fen); E = new Set(node ? node.mine : []); }
    if (R.learnedOnly) E = new Set([...E].filter(s2 => isLearned(R.color + '|' + fen + '|' + s2)));
    if (!E.size || (R.stop && R.stop())) { if (T.mode !== 'speed' && T.mode !== 'drill') setTitle(); return R.onEnd('end'); }
    const ids = [...E].map(s2 => R.color + '|' + fen + '|' + s2);
    const card = { id: ids[0], ids, sans: E, fen };
    R.card = card; R.tries = 0; R.hinted = false; R.waiting = true;
    showGame(T.game, null, R.color);
    const isNew = !ids.some(isLearned);
    if (R.teach || isNew && R.teachNew) { const em = moveFromSan(fen, [...E][0]); cg.setAutoShapes([{ orig: em.from, dest: em.to, brush: 'green' }]); R.showed = true; }
    else { cg.setAutoShapes([]); R.showed = false; }
    R.onYourTurn && R.onYourTurn(card, isNew);
  } else {
    const san = R.opponent(fen);
    if (!san) { if (T.mode !== 'speed' && T.mode !== 'drill') setTitle(); return R.onEnd('end'); }
    later(() => {
      const before = T.game.fen();
      const mv = T.game.move(san); R.sans.push(san);
      beep(mv.captured ? 'capture' : 'move'); showGame(T.game); renderMoves(R.sans); evalHere();
      const n = noteFor(R.color, fkey(before), san);
      cg.setAutoShapes(R.showNotes ? shapesFrom(n && n.a) : []);
      R.onOpp && R.onOpp(san, fkey(before), R.sans.length - 1);
      later(stepRun, 120);
    }, R.instant ? 60 : delay());
  }
}
function moveFromSan(fen, san) { const g = new Chess(fen.includes(' 0 ') ? fen : fen + ' 0 1'); return g.move(san); }
function onUserMove(orig, dest) {
  if (T && T.explore) return exploreMove(orig, dest);
  if (T && T.playing) return playUserMove(orig, dest);
  if (T && T.arena && !T.arena.over && T.mode === 'arena') return arenaUserMove(orig, dest);
  if (T && T.puz && T.mode === 'puzzles') return puzzleMove(orig, dest);
  if (T && T.mfix) return mistakeMove(orig, dest);
  const R = T && T.run; if (!R || !R.waiting) return;
  const before = T.game.fen(); const fen = fkey(before);
  const piece = T.game.get(orig);
  const promo = piece && piece.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : undefined;
  let mv; try { mv = T.game.move({ from: orig, to: dest, promotion: promo }); } catch { mv = null; }
  if (!mv) { showGame(T.game, null, R.color); return; }
  const card = R.card;
  if (card.sans.has(mv.san)) {
    card.id = R.color + '|' + fen + '|' + mv.san;
    R.waiting = false; R.sans.push(mv.san);
    beep(mv.captured ? 'capture' : 'move'); flash('good');
    showGame(T.game); renderMoves(R.sans); evalHere();
    const n = noteFor(R.color, fen, mv.san);
    cg.setAutoShapes(R.showNotes || R.tries ? shapesFrom(n && n.a) : []);
    if (!R.graded.has(card.id)) {
      R.graded.add(card.id);
      if (R.gradeIt) { const g = R.tries ? 1 : R.hinted || R.showed && isLearned(card.id) ? 2 : 3; if (!(R.showed && !isLearned(card.id) && R.noGradeShown)) grade(card.id, g); R.results.push(g); }
    }
    R.onCorrect && R.onCorrect(mv.san, fen, R.sans.length - 1, R.tries);
    later(stepRun, 150);
  } else {
    // wrong move: undo and explain
    T.game.undo(); R.tries++; R.mistakes++;
    beep('bad'); flash('bad');
    const exp = [...card.sans][0]; const em = moveFromSan(fen, exp);
    showGame(T.game, [orig, dest], R.color);
    cg.setAutoShapes([{ orig: em.from, dest: em.to, brush: 'green' }, { orig, dest, brush: 'red' }]);
    R.onWrong && R.onWrong(mv.san, exp, before);
    if (SET.engineEval) judge(before, mv, exp);
  }
}
// tell the user how good their non-repertoire move was
function judge(beforeFen, mv, exp) {
  const g = new Chess(beforeFen); g.move(mv.san); const after = g.fen();
  const mover = beforeFen.split(' ')[1];
  const ref = bookEval(new Chess(beforeFen).move(exp) ? (() => { const x = new Chess(beforeFen); x.move(exp); return x.fen(); })() : beforeFen);
  const box = h('div', { class: 'engine' }, `Checking ${mv.san} with Stockfish…`); coachAdd(box);
  const sideBook = T.run && T.run.color;
  const other = sideBook ? [...CARDS.values()].find(c => c.color === sideBook && c.fen === fkey(beforeFen)) : null;
  Engine.run(after, { depth: 13, tag: 'judge' }).then(r => {
    if (!r) { box.textContent = 'Engine is not available here, so I can\'t grade that move. (It works when the app is opened from a website.)'; return; }
    const sc = whiteScore(r.info, after); const mine = mover === 'w' ? sc : -sc;
    const refMine = ref == null ? null : (mover === 'w' ? ref : -ref);
    let verdict;
    if (Math.abs(sc) >= 100) verdict = mine > 0 ? 'It even wins by force, but stick to the plan you are learning.' : 'It walks into a forced mate. Avoid it.';
    else if (refMine == null) verdict = `After ${mv.san} the engine says ${(mine >= 0 ? '+' : '') + mine.toFixed(1)} for you.`;
    else { const loss = refMine - mine; verdict = loss < 0.3 ? `${mv.san} is about as good (${fmtE(mine)} vs ${fmtE(refMine)}), but your repertoire plays ${exp}.` : loss < 1 ? `${mv.san} is playable but worse (${fmtE(mine)} vs ${fmtE(refMine)} for ${exp}).` : `${mv.san} is a mistake: it drops about ${loss.toFixed(1)} pawns (${fmtE(mine)} vs ${fmtE(refMine)}).`; }
    box.textContent = verdict;
  });
  void other;
}
const fmtE = v => (v >= 0 ? '+' : '') + v.toFixed(1);
function hint() {
  if (T && T.puz && T.mode === 'puzzles' && T.puz.step === 0) { const m = moveFromSan(T.puz.p.fen, T.puz.p.sol); T.puz.tries = Math.max(1, T.puz.tries); cg.setAutoShapes([{ orig: m.from, brush: 'yellow' }]); toast('Hint: move this piece'); return; }
  if (T && T.mfix) { const m = moveFromSan(T.mfix.c.fen, T.mfix.c.best); T.mfix.tries++; cg.setAutoShapes([{ orig: m.from, brush: 'yellow' }]); toast('Hint: move this piece'); return; }
  if (T && T.arena && !T.arena.over && T.game.turn() === T.arena.color) {
    const A = T.arena; const fen = fkey(T.game.fen()); const node = A.inBook ? arenaTree().get(fen) : null;
    if (node && node.mine.size) { const m = moveFromSan(fen, [...node.mine][0]); cg.setAutoShapes([{ orig: m.from, dest: m.to, brush: 'green' }]); toast('Your prepared move'); return; }
    A.takebacks++; toast('Asking Stockfish…');
    Engine.run(T.game.fen(), { depth: 12, tag: 'hint' }).then(r => { if (r && r.best && T && T.arena === A) cg.setAutoShapes([{ orig: r.best.slice(0, 2), dest: r.best.slice(2, 4), brush: 'paleBlue' }]); });
    return;
  }
  const R = T && T.run; if (!R || !R.waiting) return;
  const fen = fkey(T.game.fen()); const exp = [...R.card.sans][0]; const m = moveFromSan(fen, exp);
  if (!R.hinted) { R.hinted = true; cg.setAutoShapes([{ orig: m.from, brush: 'yellow' }]); toast('Hint: move this piece'); }
  else { R.tries = Math.max(R.tries, 1); cg.setAutoShapes([{ orig: m.from, dest: m.to, brush: 'green' }]); toast('The move is ' + exp); }
}
function ctrlBar(extra = []) {
  const c = $('#ctrl'); c.innerHTML = '';
  c.append(h('button', { class: 'btn sm', onclick: hint, title: 'Hint (H)' }, '💡 Hint'), ...extra, h('span', { class: 'sp' }),
    h('button', { class: 'btn sm', title: 'Analyze this position', onclick: () => openExplore(T.game.fen(), T.orient) }, 'Analyze'));
}

/* ---------- LEARN ---------- */
function learnStart(arg) {
  const ch = T.ch;
  let line = arg.line ? lineById[arg.line] : ch.lines.find(l => !l.cardIds.every(isLearned)) || null;
  if (!line) {
    coach(status('good', 'You have learned every line in this chapter.'), h('p', {}, 'Practice them, review what is due, or pick any line to go through it again.'));
    acts(B('Practice', () => switchMode('practice'), 'pri'), B('Pick a line', () => switchMode('lines')));
    showGame(T.game); setEval(bookEval(START), T.orient); ctrlBar(); return;
  }
  learnLine(line);
}
function learnLine(line) {
  const ch = T.ch; T.line = line;
  $('#ptitle').textContent = `${ch.title} · #${line.num} ${line.name}`;
  coach(h('p', {}, h('b', {}, `Line ${line.num} of ${ch.lines.length}: ${line.name}`)), line.num === 1 || !isLearned(line.cardIds[0]) ? h('p', { class: 'plan' }, h('b', {}, 'Plan: '), ch.plan) : null,
    h('p', {}, 'Play the moves shown by the green arrow. Moves you already know have no arrow, so play them from memory. Read the note after each move.'));
  acts(B('Skip this line', () => learnNextLine(line), 'ghost'));
  ctrlBar(); setProg(0);
  let i = 0;
  const total = line.moves.length;
  beginRun({
    color: ch.color, teach: false, teachNew: true, showNotes: true, gradeIt: false, results: [],
    expect: () => { const m = line.moves[T.run.sans.length]; return new Set(m ? [m.san] : []); },
    opponent: () => { const m = line.moves[T.run.sans.length]; return m ? m.san : null; },
    stop: () => T.run.sans.length >= total,
    onYourTurn: (card, isNew) => { setProg(T.run.sans.length / total); if (!isNew) coachAdd(h('p', { class: 'muted' }, 'You know this one. Play it from memory.')); else coachAdd(h('p', { class: 'muted' }, `Your move: play ${[...card.sans][0]}.`)); },
    onCorrect: (san, fen, ply) => { const id = T.run.card.id; if (!isLearned(id)) { grade(id, 3); } learnNote(fen, san, ply); setProg(T.run.sans.length / total); },
    onOpp: (san, fen, ply) => { learnNote(fen, san, ply); setProg(T.run.sans.length / total); },
    onWrong: (san, exp) => coachAdd(status('bad', `Not ${san}. This line plays ${exp}.`)),
    onEnd: () => learnDone(line),
  });
  void i;
}
function learnNote(fen, san, ply) {
  const c = $('#coach');
  [...c.children].forEach(x => x.classList.add('older'));
  while (c.children.length > 2) c.firstChild.remove();
  coachAdd(notePara(T.ch.color, fen, san, ply, T.ch.color));
}
function learnDone(line) {
  setProg(1); beep('done');
  coach(status('good', `Line learned: ${line.name}`), h('p', {}, 'Now lock it in: play the whole line again from memory, with no arrows. Mistakes here schedule the move for an earlier review.'));
  acts(B('Play it from memory', () => recallLine(line), 'pri'), B('Next line', () => learnNextLine(line)), B('Play on vs engine', () => startPlayOut(T.game.fen(), T.ch.color)));
}
function learnNextLine(line) {
  const ls = T.ch.lines; const idx = ls.indexOf(line);
  const next = ls.slice(idx + 1).find(l => !l.cardIds.every(isLearned)) || ls.find(l => !l.cardIds.every(isLearned)) || ls[idx + 1];
  if (!next) { T.game = new Chess(); return learnStart({}); }
  learnLine(next);
}
function recallLine(line, after) {
  $('#ptitle').textContent = `${T.ch.title} · #${line.num} ${line.name}`;
  coach(h('p', {}, h('b', {}, 'From memory: ' + line.name)), h('p', {}, `Play the ${T.ch.color === 'w' ? 'White' : 'Black'} moves. Press Hint if you get stuck.`));
  acts(); ctrlBar(); setProg(0);
  const total = line.moves.length;
  beginRun({
    color: T.ch.color, gradeIt: true, results: [], showNotes: false,
    expect: () => { const m = line.moves[T.run.sans.length]; return new Set(m ? [m.san] : []); },
    opponent: () => { const m = line.moves[T.run.sans.length]; return m ? m.san : null; },
    stop: () => T.run.sans.length >= total,
    onYourTurn: () => setProg(T.run.sans.length / total),
    onCorrect: (san, fen, ply, tries) => { if (tries) coachAdd(status('warn', 'That\'s it. This move will come back sooner.')); setProg(T.run.sans.length / total); },
    onWrong: (san, exp, before) => { const n = noteFor(T.ch.color, fkey(before), exp); coach(status('bad', `Not ${san}. Play ${exp}.`), n && n.t ? h('p', {}, n.t) : null); },
    onEnd: () => { setProg(1); beep('done'); const R = T.run; const ok = R.results.filter(g => g >= 3).length;
      coach(status(R.mistakes ? 'warn' : 'good', R.mistakes ? `Done, with ${plural(R.mistakes, 'mistake')}.` : 'Perfect! Every move from memory.'), h('p', {}, `${ok}/${R.results.length} moves right first time.`));
      acts(after ? B('Continue', after, 'pri') : B('Next line', () => learnNextLine(line), 'pri'), B('Again', () => recallLine(line, after)), B('Play on vs engine', () => startPlayOut(T.game.fen(), T.ch.color))); },
  });
}

/* ---------- PRACTICE (random walk through your learned tree) ---------- */
function scopeTree() { return T.ch ? T.ch.tree : TREE[T.color || 'w']; }
function subtreeHas(tree, fen, pred, depth = 0, seen = new Set()) {
  if (depth > 40 || seen.has(fen)) return false; seen.add(fen);
  const node = tree.get(fen); if (!node) return false;
  const g0 = new Chess(fen + ' 0 1');
  for (const s of node.mine) { const id = (g0.turn()) + '|' + fen; if (pred(id)) return true; const g = new Chess(fen + ' 0 1'); g.move(s); if (subtreeHas(tree, fkey(g.fen()), pred, depth + 1, seen)) return true; }
  for (const [s] of node.replies) { const g = new Chess(fen + ' 0 1'); g.move(s); if (subtreeHas(tree, fkey(g.fen()), pred, depth + 1, seen)) return true; }
  return false;
}
function practiceStart() {
  const color = T.color;
  if (!T.ch && !T.color) T.color = 'w';
  T.stats = T.stats || { lines: 0, moves: 0, first: 0 };
  ctrlBar(); setProg(0);
  coach(h('p', {}, h('b', {}, 'Practice')), h('p', {}, 'Your opponent picks different replies from your repertoire each time, like a real game. Play your moves from memory. Each line ends where your preparation ends.'));
  acts();
  practiceRun(color || T.color);
}
function practiceRun(color) {
  const tree = scopeTree();
  const memo = new Map();
  const hasLearned = fen => { if (memo.has(fen)) return memo.get(fen); const v = subtreeHas(tree, fen, isLearned); memo.set(fen, v); return v; };
  const hasDue = fen => subtreeHas(tree, fen, isDue);
  beginRun({
    color, gradeIt: true, results: [], showNotes: false,
    learnedOnly: true,
    opponent: fen => {
      const node = tree.get(fen); if (!node || !node.replies.size) return null;
      const opts = [];
      for (const [s, r] of node.replies) { const g = new Chess(fen + ' 0 1'); g.move(s); const f = fkey(g.fen()); if (!hasLearned(f)) continue; opts.push([s, r.n * (hasDue(f) ? 3 : 1)]); }
      return opts.length ? pick(opts) : null;
    },
    onYourTurn: () => {},
    onCorrect: (san, fen, ply, tries) => { T.stats.moves++; if (!tries) T.stats.first++; const n = noteFor(color, fen, san); coach(h('p', {}, moveTag(san, ply, color), status(tries ? 'warn' : 'good', tries ? 'Got it on a retry' : 'Correct')), n && n.t ? h('p', { class: 'muted' }, n.t) : null); scoreUpd(); },
    onWrong: (san, exp, before) => { const n = noteFor(color, fkey(before), exp); coach(status('bad', `${san} is not your move here. Play ${exp}.`), n && n.t ? h('p', {}, n.t) : null); },
    onEnd: () => {
      T.stats.lines++; scoreUpd(); beep('done');
      const R = T.run; const lineNames = LINES.filter(l => l.ch.color === color && l.moves.length >= R.sans.length && R.sans.every((s, i) => l.moves[i].san === s)).map(l => l.name);
      coach(status(R.mistakes ? 'warn' : 'good', R.mistakes ? `End of your prep · ${plural(R.mistakes, 'mistake')}` : 'End of your prep · clean!'), lineNames.length ? h('p', { class: 'muted' }, 'Line: ' + lineNames.slice(0, 2).join(', ')) : null,
        h('p', {}, 'Keep going on your own against Stockfish, or start another line.'));
      acts(B('Next line', () => practiceRun(color), 'pri'), B('Play on vs engine', () => startPlayOut(T.game.fen(), color)));
    },
  });
}
function scoreUpd() { const s = T.stats; setScore(`${plural(s.lines, 'line')} done`, s.moves ? `${Math.round(100 * s.first / s.moves)}% first try` : ''); }

/* ---------- REVIEW (only what is due, in as few lines as possible) ---------- */
function reviewStart() {
  const filter = T.ch ? c => c.chapters.has(T.ch.id) : T.color ? c => c.color === T.color : null;
  const due = new Set(dueIds(filter));
  const md = T.ch ? 0 : dueMistakes().filter(c => !T.color || c.color === T.color).length;
  T.reviewTotal = due.size + md; T.reviewDone = 0; T.stats = { lines: 0, moves: 0, first: 0 };
  ctrlBar(); acts();
  if (!due.size && !md) {
    const all = [...CARDS.values()].filter(c => (!filter || filter(c)) && isLearned(c.id)).sort((a, b) => cs(a.id).due - cs(b.id).due);
    const next = all[0];
    coach(status('good', 'Nothing is due right now.'), next ? h('p', {}, `Your next review is ${fmtWhen(cs(next.id).due)}.`) : h('p', {}, 'Learn some lines first and they\'ll show up here when it\'s time to review them.'));
    acts(next ? B('Practice instead', () => switchMode('practice'), 'pri') : null, T.ch ? B('Learn', () => switchMode('learn')) : B('Home', () => go('home')));
    showGame(T.game); setEval(bookEval(START), T.orient); return;
  }
  T.dueSet = due; T.mDone = 0; reviewNext();
}
function fmtWhen(t) { const ms = t - Date.now(); if (ms <= 0) return 'now'; const hrs = ms / 36e5; if (hrs < 1) return `in ${Math.max(1, Math.round(ms / MIN))} min`; if (hrs < 24) return `in ${Math.round(hrs)} h`; return `in ${Math.round(hrs / 24)} days`; }
function reviewNext() {
  const due = T.dueSet;
  for (const id of [...due]) if (!isDue(id)) due.delete(id);
  const left = due.size + (T.ch ? 0 : dueMistakes().filter(c => !T.color || c.color === T.color).length);
  setProg(T.reviewTotal ? 1 - left / T.reviewTotal : 1);
  setScore(`${T.reviewTotal - left}/${T.reviewTotal} reviewed`, '');
  if (!due.size && !T.ch && dueMistakes().filter(c => !T.color || c.color === T.color).length) return mistakeNext();
  if (!due.size) {
    beep('done'); const s = T.stats;
    coach(status('good', 'Review complete!'), h('p', {}, `${s.moves} moves checked, ${s.first} right first time.`), h('p', { class: 'muted' }, 'Moves you missed come back in about 10 minutes. The rest are scheduled further out the better you know them.'));
    acts(B('Home', () => go('home'), 'pri'), B('Practice', () => switchMode('practice')));
    return;
  }
  // choose the line that covers the most due cards
  let best = null, bestN = -1;
  for (const l of LINES) { if (T.ch && l.ch !== T.ch) continue; if (T.color && l.ch.color !== T.color) continue; const n = l.cardIds.filter(id => due.has(id)).length; if (n > bestN) { best = l; bestN = n; } }
  const line = best; const color = line.ch.color;
  const firstIdx = line.moves.findIndex(m => m.cardId && due.has(m.cardId));
  let lastIdx = -1; line.moves.forEach((m, i) => { if (m.cardId && due.has(m.cardId)) lastIdx = i; });
  const prefix = line.moves.slice(0, firstIdx).map(m => m.san);
  T.orient = color;
  coach(h('p', {}, h('b', {}, `${line.ch.title}: ${line.name}`)), h('p', { class: 'muted' }, `Find your move. ${plural(bestN, 'position')} due in this line.`));
  acts();
  beginRun({
    color, gradeIt: true, results: [], showNotes: false, prefix,
    expect: () => { const m = line.moves[T.run.sans.length]; return new Set(m ? [m.san] : []); },
    stop: () => T.run.sans.length > lastIdx,
    opponent: () => { const m = line.moves[T.run.sans.length]; return m && T.run.sans.length <= lastIdx ? m.san : null; },
    onCorrect: (san, fen, ply, tries) => { T.stats.moves++; if (!tries) T.stats.first++; due.delete(T.run.card.id); setProg(1 - due.size / T.reviewTotal); setScore(`${T.reviewTotal - due.size}/${T.reviewTotal} reviewed`, '');
      const n = noteFor(color, fen, san); coach(h('p', {}, moveTag(san, ply, color), status(tries ? 'warn' : 'good', tries ? 'Missed. It comes back soon.' : 'Correct')), n && n.t ? h('p', { class: 'muted' }, n.t) : null); },
    onWrong: (san, exp, before) => { const n = noteFor(color, fkey(before), exp); coach(status('bad', `Not ${san}. Play ${exp}.`), n && n.t ? h('p', {}, n.t) : null); },
    onEnd: () => later(reviewNext, 700),
  });
}

/* ---------- random line inside what you've learned (used by Drill and Time trial) ---------- */
function randomLearnedRun(opts) {
  const colors = T.ch ? [T.ch.color] : T.color ? [T.color] : ['w', 'b'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const tree = T.ch ? T.ch.tree : TREE[color];
  const memo = new Map(); const hasLearned = fen => { if (!memo.has(fen)) memo.set(fen, subtreeHas(tree, fen, isLearned)); return memo.get(fen); };
  beginRun(Object.assign({
    color, gradeIt: false, results: [], showNotes: false,
    learnedOnly: true,
    opponent: fen => { const node = tree.get(fen); if (!node) return null; const o = []; for (const [s, r] of node.replies) { const g = new Chess(fen + ' 0 1'); g.move(s); if (hasLearned(fkey(g.fen()))) o.push([s, r.n]); } return o.length ? pick(o) : null; },
  }, opts(color)));
}

/* ---------- TIME TRIAL (90 seconds, clean lines add time) ---------- */
const TT = 90e3;
function speedStart() {
  const key = 't:' + scopeKey();
  ctrlBar(); setProg(1, true);
  coach(h('p', {}, h('b', {}, 'Time trial')), h('p', {}, 'You start with 90 seconds. Every clean line scores a point and adds 6 seconds. A mistake ends that line, and the clock keeps running. Time trials don\'t change your review schedule.'), P.best[key] ? h('p', { class: 'muted' }, `Your best: ${P.best[key]}`) : null);
  acts(B('Start', () => speedGo(key), 'pri'));
}
function speedGo(key) {
  T.score = 0; T.end = Date.now() + TT; T.over = false; acts(B('Stop', () => speedOver(key)));
  clearInterval(T.clock);
  T.clock = setInterval(() => { if (!T) return; const left = T.end - Date.now(); setProg(left / TT, true); setScore(`Score ${T.score}`, `${Math.max(0, Math.ceil(left / 1000))}s left`); if (left <= 0) speedOver(key); }, 200);
  speedLine(key);
}
function speedLine(key) {
  if (!T || T.over) return;
  randomLearnedRun(color => ({
    instant: true,
    onYourTurn: () => { if (T.run.sans.length < 2) coach(h('p', {}, h('b', {}, `Score: ${T.score}`)), h('p', { class: 'muted' }, `Play as ${color === 'w' ? 'White' : 'Black'}.`)); },
    onWrong: (san, exp) => { T.run.waiting = false; coach(status('bad', `Not ${san}. It was ${exp}.`)); later(() => speedLine(key), 1100); },
    onEnd: () => { T.score++; T.end += 6000; beep('good'); coach(status('good', `+1 · Score: ${T.score}`)); later(() => speedLine(key), 350); },
  }));
}
function speedOver(key) {
  if (T.over) return; T.over = true;
  clearInterval(T.clock); T.timers.forEach(clearTimeout); if (T.run) T.run.waiting = false; showGame(T.game);
  const best = P.best[key] || 0; const rec = T.score > best; if (rec) { P.best[key] = T.score; saveP(); }
  beep('done'); setProg(0, true);
  coach(status('good', `Time! Score: ${T.score}`), h('p', {}, rec ? 'New personal best!' : `Your best is ${best}.`));
  acts(B('Go again', () => speedGo(key), 'pri'), B('Home', () => go('home')));
}

/* ---------- DRILL (random lines until your first mistake) ---------- */
function drillStart() {
  const key = 'd:' + scopeKey();
  ctrlBar(); setProg(0);
  coach(h('p', {}, h('b', {}, 'Drill')), h('p', {}, 'Learned lines come up in random order. Keep your streak going: the first mistake ends it. No clock, no pressure. Drills don\'t change your review schedule.'), P.best[key] ? h('p', { class: 'muted' }, `Best streak: ${P.best[key]}`) : null);
  acts(B('Start', () => { T.streak = 0; drillLine(key); }, 'pri'));
}
function drillLine(key) {
  acts(); setScore(`Streak ${T.streak}`, P.best[key] ? `best ${P.best[key]}` : '');
  randomLearnedRun(color => ({
    onYourTurn: () => { if (T.run.sans.length < 2) coach(h('p', {}, h('b', {}, `Streak: ${T.streak}`)), h('p', { class: 'muted' }, `Play as ${color === 'w' ? 'White' : 'Black'}.`)); },
    onWrong: (san, exp, before) => {
      T.run.waiting = false; const best = P.best[key] || 0; const rec = T.streak > best; if (rec) { P.best[key] = T.streak; saveP(); }
      const n = noteFor(color, fkey(before), exp);
      coach(status('bad', `Streak over at ${T.streak}. ${san} isn't your move. It's ${exp}.`), n && n.t ? h('p', {}, n.t) : null, rec ? h('p', {}, h('b', {}, 'New best streak!')) : null);
      acts(B('New streak', () => { T.streak = 0; drillLine(key); }, 'pri'), B('Learn this line again', () => { const l = LINES.find(x => x.ch.color === color && T.run.sans.every((s2, i) => x.moves[i] && x.moves[i].san === s2)); if (l) { T.ch = l.ch; T.mode = 'learn'; setTitle(); learnLine(l); } }));
    },
    onEnd: () => { T.streak++; beep('good'); setProg(Math.min(1, T.streak / Math.max(10, (P.best[key] || 0) + 1))); coach(status('good', `Clean! Streak: ${T.streak}`)); later(() => drillLine(key), 700); },
  }));
}

/* ---------- PUZZLES (punish opponents who leave your lines) ---------- */
const PUZ = (DATA.puzzles || []).map((p, i) => Object.assign(p, { id: 'p' + i + ':' + p.fen.split(' ')[0].slice(0, 20) + p.sol }));
function puzzlesFor() { return PUZ.filter(p => T.ch ? p.chapters.includes(T.ch.id) : !T.color || p.color === T.color); }
function puzzleStart() {
  const list = puzzlesFor(); P.puz = P.puz || {};
  ctrlBar();
  if (!list.length) { coach(status('info', 'No puzzles for this opening yet.')); return; }
  coach(h('p', {}, h('b', {}, 'Punish the mistake')), h('p', {}, 'Each puzzle starts inside your repertoire. Your opponent then leaves your lines with a move that loses material. Find the move that punishes it. Each puzzle was checked with Stockfish: there is exactly one move that clearly wins.'));
  acts(B('Start', () => puzzleNext(), 'pri'));
  puzzleScore();
}
function puzzleScore() { const list = puzzlesFor(); const solved = list.filter(p => P.puz[p.id] && P.puz[p.id].ok).length; setScore(`${solved}/${list.length} solved`, ''); setProg(solved / Math.max(1, list.length)); }
function puzzleNext() {
  const list = puzzlesFor();
  const unsolved = list.filter(p => !(P.puz[p.id] && P.puz[p.id].ok));
  const failed = list.filter(p => P.puz[p.id] && P.puz[p.id].lastFail);
  const pool = failed.length && Math.random() < .4 ? failed : unsolved.length ? unsolved : list;
  const pz = pool[Math.floor(Math.random() * pool.length)];
  T.run = null; T.puz = { p: pz, tries: 0, step: 0 };
  T.game = new Chess(); pz.path.forEach(s => T.game.move(s));
  T.orient = pz.color; cg.set({ orientation: colorName(pz.color) }); cg.setAutoShapes([]);
  showGame(T.game); renderMoves(pz.path); evalHere();
  coach(h('p', {}, h('b', {}, 'Your opponent is about to leave your prep…')));
  acts();
  later(() => {
    const m = T.game.move(pz.dev); beep(m.captured ? 'capture' : 'move'); showGame(T.game, null, pz.color); renderMoves(T.game.history()); evalHere();
    coach(status('info', `${pz.dev}?`), h('p', {}, `Find the best move for ${pz.color === 'w' ? 'White' : 'Black'}.`));
    acts(B('Show solution', () => puzzleReveal(), 'ghost'));
  }, 900);
}
function puzzleMove(o, d) {
  const z = T.puz; if (z.step > 0 || T.game.turn() !== z.p.color) return showGame(T.game); const piece = T.game.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
  let m; try { m = T.game.move({ from: o, to: d, promotion: promo }); } catch { m = null; }
  if (!m) return showGame(T.game, null, z.p.color);
  const want = z.p.pv[z.step];
  if (m.san === want || T.game.isCheckmate()) {
    beep(m.captured ? 'capture' : 'good'); flash('good'); renderMoves(T.game.history());
    z.step++;
    if (z.step === 1) { const r = P.puz[z.p.id] = P.puz[z.p.id] || { ok: 0, fail: 0 }; if (!z.tries) { r.ok++; r.lastFail = false; } else { r.lastFail = true; } logDay(!z.tries); saveP(); }
    return puzzleFollow();
  }
  T.game.undo(); z.tries++; beep('bad'); flash('bad'); showGame(T.game, null, z.p.color);
  if (z.step === 0 && z.tries === 1) { const r = P.puz[z.p.id] = P.puz[z.p.id] || { ok: 0, fail: 0 }; r.fail++; r.lastFail = true; saveP(); }
  coach(status('bad', `${m.san} doesn't punish it. Try again.`), h('p', { class: 'muted' }, 'Look for checks, captures and threats first.'));
}
function puzzleFollow() {
  // only the first move is graded (it was checked to be the one clearly winning move); then show how it continues
  const z = T.puz; const pv = z.p.pv; showGame(T.game);
  coach(status('good', z.tries ? 'That\'s it.' : 'Correct!'), h('p', { class: 'muted' }, 'Here\'s how it continues…'));
  const stepOn = () => {
    if (!T || T.puz !== z) return;
    if (z.step >= Math.min(pv.length, 4)) return puzzleSolved();
    const m = T.game.move(pv[z.step]); if (!m) return puzzleSolved();
    beep(m.captured ? 'capture' : 'move'); z.step++; showGame(T.game); renderMoves(T.game.history());
    later(stepOn, delay() + 250);
  };
  later(stepOn, delay() + 200);
}
function puzzleSolved() {
  const z = T.puz; showGame(T.game); evalHere(); beep('done');
  coach(status(z.tries ? 'warn' : 'good', z.tries ? 'Solved, after a miss. It will come back.' : 'Solved!'), h('p', {}, `After ${z.p.dev}?, ${z.p.sol}! ${z.p.kind === 'hanging' ? 'wins the piece that was left hanging.' : 'wins material.'} Engine line: ${z.p.pv.join(' ')}`));
  acts(B('Next puzzle', puzzleNext, 'pri'), B('Analyze', () => openExplore(T.game.fen(), z.p.color)));
  puzzleScore();
}
function puzzleReveal() {
  const z = T.puz; if (!z) return; const m = moveFromSan(z.p.fen, z.p.sol);
  const r = P.puz[z.p.id] = P.puz[z.p.id] || { ok: 0, fail: 0 }; if (!z.tries) r.fail++; r.lastFail = true; z.tries++; saveP();
  cg.setAutoShapes([{ orig: m.from, dest: m.to, brush: 'green' }]);
  coach(status('warn', `The answer is ${z.p.sol}.`), h('p', {}, `Engine line: ${z.p.pv.join(' ')}. Play it on the board to continue.`));
}

/* ---------- ARENA (play a game: your prep, then Stockfish; every move graded live) ---------- */
const arenaRating = () => (P.arena || {})[T ? scopeKey() : 'all'] || 1000;
const ratingToSkill = r => Math.max(0, Math.min(20, Math.round((r - 800) / 70)));
const GRADES = { book: ['Book', 'good'], best: ['Best', 'good'], good: ['Good', 'good'], inacc: ['Inaccuracy', 'warn'], mistake: ['Mistake', 'bad'], blunder: ['Blunder', 'bad'], prep: ['Left your prep', 'warn'] };
function arenaStart() {
  ctrlBar(); setProg(0);
  const color = T.ch ? T.ch.color : T.color || 'w';
  const r = arenaRating();
  coach(h('p', {}, h('b', {}, 'Arena')), h('p', {}, `Play a real game as ${color === 'w' ? 'White' : 'Black'}. While you're in your prep, your opponent picks replies from your repertoire. When the prep runs out, Stockfish takes over at a strength that matches your Arena rating (${r}).`),
    h('p', {}, 'Every move gets a live grade. On a mistake you can take it back and try again. The game is judged by the engine after move 25. Your mistakes become flashcards in Review.'));
  acts(B('Start game', () => arenaGo(color), 'pri'));
  setScore(`Arena rating ${r}`, '');
}
async function arenaGo(color) {
  T.run = null; T.arena = { color, sans: [], grades: [], moments: [], inBook: true, takebacks: 0, over: false };
  T.game = new Chess(); T.orient = color; cg.set({ orientation: colorName(color) }); cg.setAutoShapes([]);
  showGame(T.game); renderMoves([]); evalHere(); acts(B('Resign', () => arenaEnd('resign')));
  coach(status('info', 'Game on. Good luck!'));
  const ok = await Engine.whenReady();
  if (!ok) { coach(status('bad', 'Stockfish could not start here.'), h('p', {}, 'Arena needs the engine. Open the app from its website address or the offline file.')); return; }
  arenaTurn();
}
function arenaTree() { return T.ch ? T.ch.tree : TREE[T.arena.color]; }
function arenaTurn() {
  const A = T && T.arena; if (!A || A.over) return;
  const g = T.game;
  if (g.isGameOver()) return arenaEnd(g.isCheckmate() ? (g.turn() === A.color ? 'mated' : 'mate') : 'draw');
  if (g.history().length >= 50) return arenaEnd('limit');
  if (g.turn() === A.color) { showGame(g, null, A.color); return; }
  const fen = fkey(g.fen()); const node = A.inBook ? arenaTree().get(fen) : null;
  if (node && node.replies.size) {
    const san = pick([...node.replies].map(([s2, r]) => [s2, r.n]));
    return later(() => arenaOppMove(san), delay());
  }
  A.inBook = false;
  const skill = ratingToSkill(arenaRating());
  Engine.run(g.fen(), { skill, movetime: 250 + skill * 15, tag: 'play' }).then(r => {
    if (!T || !T.arena || A.over || !r || !r.best) return;
    const m = new Chess(g.fen()).move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] });
    arenaOppMove(m.san);
  });
}
function arenaOppMove(san) {
  const A = T.arena; const m = T.game.move(san); if (!m) return;
  A.sans.push(san); beep(m.captured ? 'capture' : 'move'); renderArenaMoves(); evalHere(); arenaTurn();
}
function renderArenaMoves() {
  const el = $('#moves'); el.innerHTML = ''; const A = T.arena;
  A.sans.forEach((s2, i) => { if (i % 2 === 0) el.append(h('span', { class: 'n' }, `${i / 2 + 1}.`)); const gr = A.grades[i]; const col = gr ? { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)' }[GRADES[gr][1]] : null; el.append(h('span', { class: 'mv', style: col ? `color:${col}` : '', title: gr ? GRADES[gr][0] : '' }, s2)); });
  el.scrollTop = el.scrollHeight;
}
async function arenaUserMove(o, d) {
  const A = T.arena; if (A.busy || A.over) return;
  const before = T.game.fen(); const fen = fkey(before);
  const piece = T.game.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
  let m; try { m = T.game.move({ from: o, to: d, promotion: promo }); } catch { m = null; }
  if (!m) return showGame(T.game, null, A.color);
  beep(m.captured ? 'capture' : 'move'); showGame(T.game);
  const ply = A.sans.length; A.sans.push(m.san); renderArenaMoves();
  const node = A.inBook ? arenaTree().get(fen) : null;
  const inScope = !!(node && node.mine.size);
  if (inScope && node.mine.has(m.san)) { A.grades[ply] = 'book'; renderArenaMoves(); coach(status('good', `${m.san} · Book move`), (n => n && n.t ? h('p', { class: 'muted' }, n.t) : null)(noteFor(A.color, fen, m.san))); return arenaTurn(); }
  if (inScope) {
    // left the repertoire
    A.inBook = false; A.grades[ply] = 'prep'; renderArenaMoves();
    const exp = [...node.mine][0];
    for (const s2 of node.mine) { const cid = A.color + '|' + fen + '|' + s2; if (isLearned(cid)) grade(cid, 1); }
    coach(status('warn', `${m.san} · Left your prep`), h('p', {}, `Your repertoire plays ${exp} here.`));
    acts(B('Take back and play ' + exp, () => arenaTakeback(true), 'pri'), B('Carry on', () => { acts(B('Resign', () => arenaEnd('resign'))); arenaTurn(); }), B('Resign', () => arenaEnd('resign')));
    return;
  }
  A.inBook = false;
  // grade with the engine: compare best eval before vs eval after your move
  A.busy = true; coach(status('info', `${m.san} · checking…`));
  const [rb, ra] = await Promise.all([Engine.run(before, { depth: 12, tag: 'judgeA' }), Engine.run(T.game.fen(), { depth: 12, tag: 'judgeB' })]);
  if (!T || !T.arena) return; A.busy = false;
  const sb = rb ? whiteScore(rb.info, before) : null, sa = ra ? whiteScore(ra.info, T.game.fen()) : null;
  let gr = 'good', loss = 0, bestSan = null;
  if (sb != null && sa != null) {
    const mineB = A.color === 'w' ? sb : -sb, mineA = A.color === 'w' ? sa : -sa;
    loss = Math.max(0, Math.min(mineB, 15) - Math.min(mineA, 15));
    const bm = rb.best && new Chess(before).move({ from: rb.best.slice(0, 2), to: rb.best.slice(2, 4), promotion: rb.best[4] }); bestSan = bm ? bm.san : null;
    gr = bestSan === m.san || loss < 0.1 ? 'best' : loss < 0.4 ? 'good' : loss < 1 ? 'inacc' : loss < 2.5 ? 'mistake' : 'blunder';
  }
  A.grades[ply] = gr; renderArenaMoves();
  const [label, kind] = GRADES[gr];
  if (gr === 'mistake' || gr === 'blunder' || gr === 'inacc') {
    A.moments.push({ ply, fen: before, played: m.san, best: bestSan, loss, gr });
    if (gr !== 'inacc') addMistakeCard(A.color, before, bestSan, m.san, loss);
    coach(status(kind, `${m.san} · ${label}${loss ? ` (−${loss.toFixed(1)})` : ''}`), bestSan ? h('p', {}, `Better was ${bestSan}.`) : null);
    if (gr !== 'inacc') { acts(B('Take back', () => arenaTakeback(false), 'pri'), B('Carry on', () => { acts(B('Resign', () => arenaEnd('resign'))); arenaTurn(); }), B('Resign', () => arenaEnd('resign'))); return; }
  } else coach(status(kind, `${m.san} · ${label}`));
  arenaTurn();
}
function arenaTakeback(backToBook) {
  const A = T.arena; T.game.undo(); A.sans.pop(); A.grades.length = A.sans.length; A.takebacks++;
  A.moments = A.moments.filter(mo => mo.ply < A.sans.length);
  if (backToBook) A.inBook = true;
  renderArenaMoves(); showGame(T.game, null, A.color); evalHere();
  acts(B('Resign', () => arenaEnd('resign'))); coach(status('info', 'Taken back. Your move.'));
}
async function arenaEnd(reason) {
  const A = T.arena; if (!A || A.over) return; A.over = true; Engine.stopTag('play'); showGame(T.game);
  let score; // 1 win, .5 draw, 0 loss
  if (reason === 'mate') score = 1; else if (reason === 'mated' || reason === 'resign') score = 0; else if (reason === 'draw') score = .5;
  else {
    coach(status('info', 'Move 25 reached. The engine is judging the position…'));
    const r = await Engine.run(T.game.fen(), { depth: 16, tag: 'eval' }); if (!T) return;
    const sc = r ? whiteScore(r.info, T.game.fen()) : 0; const mine = A.color === 'w' ? sc : -sc;
    score = mine >= 1.5 ? 1 : mine <= -1.5 ? 0 : .5; A.final = mine;
  }
  const key = scopeKey(); P.arena = P.arena || {}; const old = P.arena[key] || 1000;
  const opp = old; const exp = 1 / (1 + Math.pow(10, (opp - old) / 400)); const k = A.takebacks ? 16 : 32;
  const nr = Math.max(400, Math.round(old + k * (score - exp) - A.takebacks * 4)); P.arena[key] = nr; P.arenaUpd = Date.now(); saveP();
  const counts = {}; A.grades.forEach(g2 => { if (g2) counts[g2] = (counts[g2] || 0) + 1; });
  beep('done');
  coach(status(score === 1 ? 'good' : score === 0 ? 'bad' : 'info', score === 1 ? 'You won!' : score === 0 ? (reason === 'resign' ? 'You resigned.' : 'You lost.') : 'Draw.'),
    A.final != null ? h('p', {}, `Engine verdict after move 25: ${Math.abs(A.final) >= 100 ? (A.final > 0 ? 'you have a forced mate' : 'you are getting mated') : fmtE(A.final) + ' for you'}.`) : null,
    h('p', {}, `Arena rating: ${old} → ${h('b', {}, String(nr)).outerHTML}`.replace(/<b>|<\/b>/g, '')),
    h('p', {}, Object.entries(counts).map(([g2, n]) => `${GRADES[g2][0]}: ${n}`).join(' · ') || 'No moves graded.'),
    A.moments.length ? h('div', {}, h('p', {}, h('b', {}, 'Key moments')), A.moments.map(mo => h('p', {}, h('span', { class: 'mv me' }, `${Math.floor(mo.ply / 2) + 1}.${mo.ply % 2 ? '..' : ''} ${mo.played}`), ` ${GRADES[mo.gr][0]}${mo.best ? `, better was ${mo.best}` : ''}.`))) : null,
    A.moments.some(mo => mo.gr !== 'inacc') ? h('p', { class: 'muted' }, 'Your mistakes were added to Review as flashcards.') : null);
  acts(B('Play again', () => arenaGo(A.color), 'pri'), B('Analyze', () => openExplore(T.game.fen(), A.color)));
  setScore(`Arena rating ${nr}`, '');
}

function mistakeNext() {
  const list = dueMistakes().filter(c => !T.color || c.color === T.color).sort((a, b) => a.due - b.due);
  if (!list.length) return reviewNext();
  const c = list[0]; T.run = null; T.mfix = { c, tries: 0 };
  T.game = new Chess(c.fen); T.orient = c.color; cg.set({ orientation: colorName(c.color) }); cg.setAutoShapes([]);
  showGame(T.game, null, c.color); renderMoves([]); evalHere();
  coach(h('p', {}, h('b', {}, 'Flashcard from your Arena games')), h('p', {}, `In this position you played ${c.played}, which lost about ${(+c.loss).toFixed(1)} pawns. Find the better move.`));
  acts(B('Show answer', () => { T.mfix.tries++; const m = moveFromSan(c.fen, c.best); cg.setAutoShapes([{ orig: m.from, dest: m.to, brush: 'green' }]); coachAdd(status('warn', `The engine's move is ${c.best}. Play it to continue.`)); }, 'ghost'), B('Remove this card', () => { c.retired = true; c.upd = Date.now(); saveP(); Sync.putM(c); later(reviewNext, 100); }, 'ghost'));
}
async function mistakeMove(o, d) {
  const z = T.mfix; const c = z.c; if (z.busy) return;
  const piece = T.game.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
  let m; try { m = T.game.move({ from: o, to: d, promotion: promo }); } catch { m = null; }
  if (!m) return showGame(T.game, null, c.color);
  let ok = m.san === c.best, note = '';
  if (!ok && m.san !== c.played) {
    // another move may be just as good: ask the engine
    z.busy = true; coach(status('info', `${m.san} · checking…`));
    const [ra, rb] = await Promise.all([Engine.run(T.game.fen(), { depth: 12, tag: 'judgeA' }), Engine.run(c.fen, { depth: 12, tag: 'judgeB' })]);
    if (!T || !T.mfix) return; z.busy = false;
    if (ra && rb) { const a = whiteScore(ra.info, T.game.fen()), b = whiteScore(rb.info, c.fen); const loss = c.color === 'w' ? b - a : a - b; if (loss < 0.3) { ok = true; note = ` ${m.san} is just as good as ${c.best}.`; } }
  }
  if (ok) {
    beep('good'); flash('good'); showGame(T.game);
    const g = z.tries ? 1 : 3; Object.assign(c, fsrs(c, g, Date.now()), { upd: Date.now() }); logDay(!z.tries); saveP(); Sync.putM(c);
    if (T.stats) { T.stats.moves++; if (!z.tries) T.stats.first++; }
    coach(status(z.tries ? 'warn' : 'good', z.tries ? 'Got it. This card comes back soon.' : 'Correct!' + note));
    T.mfix = null; later(reviewNext, 1100);
  } else {
    T.game.undo(); z.tries++; beep('bad'); flash('bad'); showGame(T.game, null, c.color);
    coach(status('bad', m.san === c.played ? `That's the move you played in the game. Find something better.` : `${m.san} isn't it. Try again, or show the answer.`));
  }
}

/* ---------- mistake flashcards (from Arena) ---------- */
function addMistakeCard(color, fen, best, played, loss) {
  if (!best) return; P.mcards = P.mcards || {};
  const id = 'm|' + fkey(fen);
  const old = P.mcards[id];
  P.mcards[id] = Object.assign(old || {}, { id, color, fen, best, played, loss, due: Date.now(), retired: false, upd: Date.now(), added: old ? old.added : Date.now() });
  saveP(); Sync.putM(P.mcards[id]); updateBadge();
}
const dueMistakes = () => Object.values(P.mcards || {}).filter(c => c.due <= Date.now() && !c.retired);
/* ---------- LINES list ---------- */
function linesView() {
  const ch = T.ch;
  showGame(T.game); setEval(bookEval(START), T.orient); ctrlBar(); setProg(chStats(ch).linesLearned / ch.lines.length);
  coach(h('p', { class: 'plan' }, h('b', {}, 'Plan: '), ch.plan), h('p', { class: 'muted', style: 'margin-top:8px' }, 'Pick a line to learn it, or check it from memory.'));
  const list = h('div', { class: 'lines', style: 'width:100%' });
  for (const l of ch.lines) {
    const known = l.cardIds.filter(isLearned).length, d = l.cardIds.filter(isDue).length;
    list.append(h('div', { class: 'lrow' },
      h('span', { class: 'num' }, l.num), h('span', { class: 'nm' }, l.name, h('br'), h('small', { class: 'muted' }, l.moves.slice(0, 8).map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m.san).join(' ') + (l.moves.length > 8 ? ' …' : ''))),
      d ? h('span', { class: 'pill due' }, `${d} due`) : known === l.cardIds.length ? h('span', { class: 'pill ok' }, 'learned') : known ? h('span', { class: 'pill' }, `${known}/${l.cardIds.length}`) : null,
      h('button', { class: 'btn sm', onclick: () => { T.mode = 'learn'; setTitle(); learnLine(l); } }, 'Learn'),
      h('button', { class: 'btn sm', disabled: !known, onclick: () => { T.mode = 'learn'; setTitle(); recallLine(l, () => switchMode('lines')); } }, 'Test')));
  }
  acts(list);
  const c = $('#moves'); c.innerHTML = '';
}

/* ---------- PLAY OUT vs Stockfish ---------- */
const LEVELS = [[0, 'Beginner', 100], [3, 'Casual', 200], [5, 'Club', 300], [10, 'Strong', 500], [20, 'Maximum', 1000]];
async function startPlayOut(fen, color) {
  if (!T) return;
  T.run = null; T.explore = false; T.playing = { color, sans: [] };
  T.game = new Chess(fen); T.orient = color; cg.set({ orientation: colorName(color) }); cg.setAutoShapes([]);
  const lv = LEVELS.find(l => l[0] === +SET.engineLevel) || LEVELS[2];
  $('#ptitle').textContent = `Playing on vs Stockfish (${lv[1]})`;
  coach(status('info', 'Play it out'), h('p', {}, `You're ${color === 'w' ? 'White' : 'Black'}. Use the plans you learned. Change the engine strength in Settings.`));
  acts(B('Resign / stop', () => playOver('You stopped the game.')), B('Analyze', () => openExplore(T.game.fen(), color)));
  $('#ctrl').innerHTML = ''; setProg(0); setScore('', '');
  const ok = await Engine.whenReady();
  if (!ok) { coach(status('bad', 'Stockfish could not start.'), h('p', {}, 'The engine needs the app to be opened from a website (or the offline single-file version). It does not run inside some previews.')); T.playing = null; return; }
  playTurn();
}
function playTurn() {
  const P_ = T && T.playing; if (!P_) return;
  showGame(T.game, null, T.game.turn() === P_.color ? P_.color : null); evalHere();
  if (T.game.isGameOver()) return playOver(T.game.isCheckmate() ? (T.game.turn() === P_.color ? 'Checkmate. Stockfish wins.' : 'Checkmate! You win.') : 'Draw.');
  if (T.game.turn() !== P_.color) {
    const lv = LEVELS.find(l => l[0] === +SET.engineLevel) || LEVELS[2];
    Engine.run(T.game.fen(), { skill: lv[0], movetime: lv[2], tag: 'play' }).then(r => {
      if (!T || !T.playing || !r || !r.best) return;
      const m = T.game.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] });
      if (m) { beep(m.captured ? 'capture' : 'move'); P_.sans.push(m.san); renderMoves(T.game.history()); }
      playTurn();
    });
  }
}
function playUserMove(o, d) {
  const piece = T.game.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
  let m; try { m = T.game.move({ from: o, to: d, promotion: promo }); } catch { m = null; }
  if (!m) return showGame(T.game, null, T.playing.color);
  beep(m.captured ? 'capture' : 'move'); T.playing.sans.push(m.san); renderMoves(T.game.history()); playTurn();
}
function playOver(msg) {
  if (!T || !T.playing) return; const color = T.playing.color; T.playing = null; Engine.stopTag('play'); showGame(T.game);
  coach(status('info', msg), h('p', {}, 'Open the position in Analyze to see where things went right or wrong.'));
  acts(B('Analyze', () => openExplore(T.game.fen(), color), 'pri'), B('Back to training', () => switchMode(T.mode)));
}

/* ================= explore / analysis ================= */
let pendingExplore = null;
function openExplore(fen, orient) { pendingExplore = { fen, orient }; go('explore'); }
function renderExplore() {
  trainerLayout();
  const init = pendingExplore || { fen: START, orient: 'w' }; pendingExplore = null;
  T = { explore: true, game: new Chess(init.fen), orient: init.orient, timers: [], hist: [], idx: -1, startFen: init.fen, engineOn: SET.engineEval };
  cleanup = () => { T = null; };
  mountBoard($('#board'), T.orient, (o, d) => onUserMove(o, d));
  $('#ptitle').textContent = 'Explore & analyze';
  $('#modes').remove(); $('#prog').remove();
  acts(B('Reset', () => { T.game = new Chess(T.startFen); T.hist = []; T.idx = -1; exploreShow(); }), B('Start position', () => { T.startFen = START; T.game = new Chess(); T.hist = []; T.idx = -1; exploreShow(); }),
    B('Play vs engine from here', () => { const c = T.orient; T.explore = false; startPlayOut(T.game.fen(), c); }),
    B('Copy FEN', () => { navigator.clipboard && navigator.clipboard.writeText(T.game.fen()).then(() => toast('FEN copied'), () => toast(T.game.fen())); }),
    h('a', { class: 'btn sm', id: 'lichessLink', target: '_blank', rel: 'noopener' }, 'Open on Lichess ↗'));
  const c = $('#ctrl'); c.innerHTML = '';
  c.append(h('button', { class: 'btn sm', onclick: () => exploreNav(-1), title: 'Back (←)' }, '◀'), h('button', { class: 'btn sm', onclick: () => exploreNav(1), title: 'Forward (→)' }, '▶'), h('span', { class: 'sp' }),
    h('button', { class: 'btn sm', id: 'engTog', onclick: () => { T.engineOn = !T.engineOn; exploreShow(); } }, ''));
  exploreShow();
}
function exploreMove(o, d) {
  const piece = T.game.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
  let m; try { m = T.game.move({ from: o, to: d, promotion: promo }); } catch { m = null; }
  if (!m) return exploreShow();
  beep(m.captured ? 'capture' : 'move');
  T.hist = T.hist.slice(0, T.idx + 1); T.hist.push(m.san); T.idx++; exploreShow();
}
function exploreNav(d) {
  const ni = Math.max(-1, Math.min(T.hist.length - 1, T.idx + d)); if (ni === T.idx) return;
  T.idx = ni; T.game = new Chess(T.startFen); for (let i = 0; i <= ni; i++) T.game.move(T.hist[i]); exploreShow();
}
function exploreShow() {
  showGame(T.game, null, T.game.turn());
  renderMoves(T.hist, T.idx, i => { T.idx = i; T.game = new Chess(T.startFen); for (let k = 0; k <= i; k++) T.game.move(T.hist[k]); exploreShow(); });
  const fen = fkey(T.game.fen());
  const link = $('#lichessLink'); if (link) link.href = 'https://lichess.org/analysis/' + T.game.fen().replace(/ /g, '_');
  $('#engTog').textContent = T.engineOn ? 'Engine: on' : 'Engine: off';
  // repertoire info
  const info = [];
  const shapes = [];
  for (const color of ['w', 'b']) {
    const node = TREE[color].get(fen);
    if (!node) continue;
    if (node.mine.size) { for (const s of node.mine) { const m = moveFromSan(fen, s); shapes.push({ orig: m.from, dest: m.to, brush: 'green' }); } const n = noteFor(color, fen, [...node.mine][0]);
      info.push(h('p', {}, status('good', `In your ${color === 'w' ? 'White' : 'Black'} repertoire`), h('span', {}, 'Your move here: ', h('b', {}, [...node.mine].join(' or '))), n && n.t ? h('span', { class: 'muted' }, ' · ' + n.t) : null)); }
    else if (node.replies.size) { info.push(h('p', {}, status('good', `In your ${color === 'w' ? 'White' : 'Black'} repertoire`), h('span', {}, 'Replies you have prepared for: ', h('b', {}, [...node.replies.keys()].join(', '))))); }
  }
  if (!info.length) info.push(h('p', { class: 'muted' }, T.hist.length ? 'Out of your repertoire. Use the engine to find good moves.' : 'Make moves on the board. Green arrows show your repertoire moves.'));
  const lineHits = LINES.filter(l => l.moves.some(m => m.fenBefore === fen)).slice(0, 4).map(l => `${l.ch.title}: ${l.name}`);
  coach(...info, lineHits.length ? h('p', { class: 'muted' }, 'Appears in: ' + lineHits.join(' · ')) : null, h('div', { class: 'engine', id: 'engBox', hidden: !T.engineOn }, 'Stockfish thinking…'));
  cg.setAutoShapes(SET.arrows ? shapes : []);
  const be = bookEval(T.game.fen()); setEval(be, T.orient);
  if (T.engineOn) {
    const fullFen = T.game.fen();
    if (T.game.isGameOver()) { $('#engBox').textContent = T.game.isCheckmate() ? 'Checkmate.' : 'Draw.'; return; }
    Engine.run(fullFen, { depth: 18, tag: 'eval', onInfo: inf => { if (!T || !T.game || T.game.fen() !== fullFen) return; showEngine(fullFen, inf, shapes); } }).then(r => {
      if (!r) { const b = $('#engBox'); if (b && T && T.game && T.game.fen() === fullFen) b.textContent = Engine.failed ? 'Stockfish isn\'t available here. It runs when the app is opened from a website or the offline file.' : ''; return; }
      if (T && T.game && T.game.fen() === fullFen) showEngine(fullFen, r.info, shapes, true);
    });
  }
}
function showEngine(fen, inf, shapes, done) {
  if (!inf) return; const b = $('#engBox'); if (!b) return;
  const sc = whiteScore(inf, fen); setEval(sc, T.orient);
  const g = new Chess(fen); const sans = [];
  for (const u of inf.pv.slice(0, 8)) { let m; try { m = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { m = null; } if (!m) break; sans.push(m.san); }
  b.textContent = '';
  b.append(h('b', {}, inf.type === 'mate' ? `Mate in ${Math.abs(inf.v)}` : fmtE(sc)), ` · depth ${inf.depth}${done ? '' : '…'} · best: ${sans.join(' ')}`);
  if (inf.pv[0] && SET.arrows) cg.setAutoShapes(shapes.concat([{ orig: inf.pv[0].slice(0, 2), dest: inf.pv[0].slice(2, 4), brush: 'paleBlue' }]));
}

/* ================= stats ================= */
function renderStats() {
  const main = $('#main');
  const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); const k = d.toISOString().slice(0, 10); return [k, P.log[k] || { n: 0, ok: 0 }]; });
  const tot = Object.values(P.log).reduce((a, x) => ({ n: a.n + x.n, ok: a.ok + x.ok }), { n: 0, ok: 0 });
  const fc = [...Array(7)].map((_, i) => { const end = new Date(); end.setHours(23, 59, 59, 999); end.setDate(end.getDate() + i); const start = i ? new Date(end.getTime() - DAY + 1) : new Date(0); return [i === 0 ? 'Today' : end.toLocaleDateString(undefined, { weekday: 'short' }), [...CARDS.keys()].filter(id => { const c = cs(id); return c && c.due >= start.getTime() && c.due <= end.getTime(); }).length]; });
  const maxF = Math.max(1, ...fc.map(x => x[1])), maxD = Math.max(1, ...days.map(x => x[1].n));
  const weak = Object.entries(P.cards).filter(([id]) => CARDS.has(id)).sort((a, b) => (b[1].lapses || 0) - (a[1].lapses || 0) || a[1].s - b[1].s).slice(0, 8).filter(x => x[1].lapses);
  main.append(h('h1', {}, 'Progress'), h('p', { class: 'sub' }, `${tot.n} reviews in total · ${tot.n ? Math.round(100 * tot.ok / tot.n) : 0}% right first time · ${streak()} day streak`),
    h('div', { class: 'sgrid', style: 'margin-top:16px' },
      h('div', { class: 'card' }, h('h3', {}, 'Reviews, last 14 days'), h('div', { class: 'forecast' }, days.map(([k, v]) => h('div', { title: `${k}: ${v.n} reviews` }, h('i', { style: `height:${100 * v.n / maxD}%;${v.n ? '' : 'background:var(--card3)'}` }), k.slice(8))))),
      h('div', { class: 'card' }, h('h3', {}, 'Coming up (next 7 days)'), h('div', { class: 'forecast' }, fc.map(([k, n]) => h('div', { title: `${n} due` }, h('small', {}, n || ''), h('i', { style: `height:${100 * n / maxF}%;background:var(--warn)` }), k))))),
    h('h2', {}, 'By opening'),
    h('div', { class: 'card' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Opening'), h('th', {}, 'Lines learned'), h('th', {}, 'Mastered'), h('th', {}, 'Learning'), h('th', {}, 'New'), h('th', {}, 'Due'))),
      h('tbody', {}, CHAPTERS.map(ch => { const s = chStats(ch); return h('tr', {}, h('td', {}, h('span', { class: 'pill ' + ch.color }, ch.color === 'w' ? 'W' : 'B'), ' ', ch.title), h('td', { class: 'n' }, `${s.linesLearned}/${ch.lines.length}`), h('td', { class: 'n' }, s.m), h('td', { class: 'n' }, s.l), h('td', { class: 'n' }, s.n), h('td', { class: 'n' }, s.d)); })))),
    h('h2', {}, 'Moves you miss most'),
    weak.length ? h('div', { class: 'lines' }, weak.map(([id, c]) => { const card = CARDS.get(id); const path = card.path; const san = card.san;
      const label = path.map((s, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + s).join(' ');
      return h('div', { class: 'lrow' }, h('span', { class: 'nm' }, h('b', {}, `${san}`), h('br'), h('small', { class: 'muted' }, (label || 'Start') + ` · missed ${plural(c.lapses, 'time')}`)),
        h('button', { class: 'btn sm', onclick: () => { const g = new Chess(); path.forEach(s => g.move(s)); openExplore(g.fen(), card.color); } }, 'See position')); }))
      : h('p', { class: 'muted' }, 'No misses yet. Moves you get wrong will show up here.'));
}

/* ================= settings ================= */
function renderSettings() {
  const main = $('#main');
  const tog = (key, label, desc, after) => { const b = h('button', { class: 'tog' + (SET[key] ? ' on' : ''), 'aria-label': label, 'aria-pressed': String(!!SET[key]), onclick: () => { SET[key] = !SET[key]; saveSet(); b.classList.toggle('on', SET[key]); b.setAttribute('aria-pressed', String(SET[key])); after && after(); } }); return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), b); };
  const sel = (key, label, desc, opts, after) => { const s = h('select', { 'aria-label': label, onchange: () => { SET[key] = isNaN(+s.value) ? s.value : +s.value; saveSet(); after && after(); } }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = SET[key]; return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), s); };
  main.append(h('h1', {}, 'Settings'),
    h('div', { class: 'set', style: 'margin-top:14px' },
      sel('theme', 'Board colors', null, [['brown', 'Brown'], ['blue', 'Blue'], ['green', 'Green']], () => { document.body.className = 'theme-' + SET.theme; }),
      tog('arrows', 'Show arrows and circles', 'Teaching arrows from the notes, and engine arrows'),
      tog('coords', 'Board coordinates'),
      tog('sound', 'Sounds'),
      sel('speed', 'Opponent speed', 'How fast the other side replies', [['fast', 'Fast'], ['normal', 'Normal'], ['slow', 'Slow']]),
      tog('engineEval', 'Use Stockfish', 'Live evaluation, and tells you how good a wrong move was'),
      sel('engineLevel', 'Engine strength when playing on', null, LEVELS.map(l => [l[0], l[1]])),
      sel('retention', 'How hard should reviews be?', 'Higher means more frequent reviews', [[0.85, 'Relaxed (85% recall)'], [0.9, 'Normal (90% recall)'], [0.95, 'Intense (95% recall)']])),
    h('h2', {}, 'Your data'),
    h('div', { class: 'set' },
      h('div', { class: 'opt' }, h('label', {}, 'Where your progress is saved', h('small', { id: 'syncState' }, Sync.label()), h('small', {}, Sync.state === 'synced' ? 'Open this same Claude link on any device and your progress follows you.' : 'Progress saves automatically in this browser. To move it to another device, use a transfer code or a backup file below.'))),
      h('div', { class: 'opt' }, h('label', {}, 'Transfer code', h('small', {}, 'Copy a code here, then paste it on your other device. Good for phone ↔ computer.')), h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: copyCode }, 'Copy code'), h('button', { class: 'btn sm', onclick: pasteCode }, 'Paste code'))),
      h('div', { class: 'opt' }, h('label', {}, 'Back up progress', h('small', {}, 'Saves a file you can load on another device or browser')), h('button', { class: 'btn sm', onclick: () => download(`opening-trainer-backup-${today()}.json`, JSON.stringify({ app: 'opening-trainer', v: 2, settings: SET, progress: P }, null, 1)) }, 'Download')),
      h('div', { class: 'opt' }, h('label', {}, 'Restore progress', h('small', {}, 'Load a backup file')), h('button', { class: 'btn sm', onclick: importBackup }, 'Load file')),
      h('div', { class: 'opt' }, h('label', {}, 'Export repertoire as PGN', h('small', {}, 'One game per opening, with every line as a variation and all notes. Import it into a Lichess study or ChessBase.')), h('button', { class: 'btn sm', onclick: () => download('repertoire.pgn', exportPGN(), 'application/x-chess-pgn') }, 'Download PGN')),
      h('div', { class: 'opt' }, h('label', {}, 'Reset all progress', h('small', {}, 'Cannot be undone unless you have a backup')), h('button', { class: 'btn sm red', onclick: () => ask('Reset all progress?', 'Yes, reset everything', resetAll) }, 'Reset'))),
    h('h2', {}, 'Install and share'),
    h('div', { class: 'card' }, h('p', { style: 'margin-top:0' }, 'This app is a plain website: no account, no server, works offline once loaded.'),
      h('ul', {}, h('li', {}, h('b', {}, 'On your phone: '), 'open the site, then "Add to Home Screen" (iPhone: Share → Add to Home Screen; Android: menu → Install app).'),
        h('li', {}, h('b', {}, 'On a computer: '), 'in Chrome or Edge, click the install icon in the address bar.'),
        window.SF_CDN ? h('li', {}, h('b', {}, 'Offline copy and your own website: '), 'the website folder and the single-file version of this app work without Claude and without internet. Your copies are in the Chess project files.') : h('li', {}, h('b', {}, 'Offline copy: '), h('a', { href: 'opening-trainer-offline.html', download: 'opening-trainer.html', onclick: e => { if (inClaude()) { e.preventDefault(); fetch('opening-trainer-offline.html').then(r => r.text()).then(t => download('opening-trainer.html', t, 'text/html')).catch(() => toast('Could not load the offline file here.')); } } }, 'download the single-file version'), ', which opens by double-clicking, even with no internet.'))));
}

async function packCode() {
  const json = JSON.stringify({ app: 'opening-trainer', v: 2, progress: P });
  if (window.CompressionStream) {
    const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    let bin = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return 'OT2Z:' + btoa(bin);
  }
  return 'OT2J:' + btoa(unescape(encodeURIComponent(json)));
}
async function unpackCode(code) {
  code = code.trim().replace(/\s+/g, '');
  if (code.startsWith('OT2Z:')) { const bin = Uint8Array.from(atob(code.slice(5)), c => c.charCodeAt(0)); return JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text()); }
  if (code.startsWith('OT2J:')) return JSON.parse(decodeURIComponent(escape(atob(code.slice(5)))));
  if (code.startsWith('{')) return JSON.parse(code);
  throw new Error('bad code');
}
async function copyCode() {
  const code = await packCode();
  const ta = h('textarea', { rows: 6, readonly: true }); ta.value = code;
  modal('Your transfer code', h('p', {}, `Copy all of this (${Math.round(code.length / 1024)} KB of text). On your other device open Settings → Transfer code → Paste code.`), ta,
    h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => { ta.select(); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Copied'), () => { document.execCommand('copy'); toast('Copied'); }); } }, 'Copy')));
  ta.focus(); ta.select();
}
function pasteCode() {
  const ta = h('textarea', { rows: 6, placeholder: 'Paste the code here' });
  const close = modal('Paste transfer code', h('p', {}, 'This merges the code\'s progress with what is on this device, keeping the most recent result for each move.'), ta,
    h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: async () => { try { const j = await unpackCode(ta.value); mergeProgress(j.progress); close(); toast('Progress loaded'); go('home'); } catch { toast('That code didn\'t work. Copy the whole thing and try again.'); } } }, 'Load')));
}
function mergeProgress(src) {
  if (!src || !src.cards) throw new Error('bad');
  for (const [k, v] of Object.entries(src.cards)) { const l = P.cards[k]; if (!l || (v.last || 0) > (l.last || 0)) { P.cards[k] = v; Sync.putCard(k); } }
  P.mcards = P.mcards || {}; for (const [k, v] of Object.entries(src.mcards || {})) { const l = P.mcards[k]; if (!l || (v.upd || 0) > (l.upd || 0)) { P.mcards[k] = v; Sync.putM(v); } }
  Sync.mergeMeta({ log: src.log, days: src.days, best: src.best, puz: src.puz, arena: src.arena, arenaUpd: src.arenaUpd });
  saveP(); updateBadge();
}
function resetAll() {
  const old = P; P = { cards: {}, log: {}, best: {}, days: [], newToday: { d: '', n: 0 }, mcards: {}, puz: {}, arena: {}, arenaUpd: Date.now() }; saveP(); updateBadge();
  if (Sync.db) { const base = `data/users/${Sync.uid}`; for (const id of Object.keys(old.cards || {})) Sync.enqueue(() => Sync.db.doc(`${base}/lists/cards/${Sync.b64(id)}`).delete()); for (const id of Object.keys(old.mcards || {})) Sync.enqueue(() => Sync.db.doc(`${base}/lists/mcards/${Sync.b64(id)}`).delete()); Sync.metaSoon(0); }
  toast('Progress reset');
}
function importBackup() {
  const inp = h('input', { type: 'file', accept: '.json,application/json' });
  inp.onchange = async () => {
    try { const j = JSON.parse(await inp.files[0].text()); if (!j.progress || !j.progress.cards) throw 0;
      mergeProgress(j.progress); if (j.settings) { Object.assign(SET, j.settings); saveSet(); }
      updateBadge(); toast('Progress restored'); go('home');
    } catch { toast('That file is not a valid backup.'); }
  };
  inp.click();
}
function exportPGN() {
  const esc = t => t.replace(/[{}]/g, '');
  const out = [];
  for (const ch of CHAPTERS) {
    // build move tree from lines
    const root = { kids: [] };
    for (const l of ch.lines) { let n = root; for (const m of l.moves) { let k = n.kids.find(x => x.san === m.san); if (!k) { k = { san: m.san, m, kids: [] }; n.kids.push(k); } n = k; } }
    const write = (nodes, ply, forceNum) => {
      if (!nodes.length) return '';
      const [main, ...alts] = nodes; let s = '';
      const num = (p, force) => p % 2 === 0 ? `${p / 2 + 1}. ` : force ? `${(p - 1) / 2 + 1}... ` : '';
      const note = n => { const x = noteOf(n.m); if (!x) return ''; const arrows = (x.a || []).map(a => a.length > 3 ? `${a[0]}${a.slice(1)}` : '').filter(Boolean); const circles = (x.a || []).filter(a => a.length === 3); let c = x.t ? esc(x.t) : ''; if (arrows.length) c += ` [%cal ${arrows.join(',')}]`; if (circles.length) c += ` [%csl ${circles.join(',')}]`; return c ? ` { ${c.trim()} }` : ''; };
      s += num(ply, forceNum) + main.san + note(main);
      for (const a of alts) s += ` ( ${num(ply, true)}${a.san}${note(a)}${a.kids.length ? ' ' + write(a.kids, ply + 1, true) : ''} )`;
      if (main.kids.length) s += ' ' + write(main.kids, ply + 1, alts.length > 0);
      return s;
    };
    out.push(`[Event "${ch.title}"]\n[Site "Opening Trainer"]\n[White "${ch.color === 'w' ? 'Me' : '?'}"]\n[Black "${ch.color === 'b' ? 'Me' : '?'}"]\n[Result "*"]\n[Annotator "Opening Trainer"]\n\n{ ${esc(ch.plan)} } ${write(root.kids, 0)} *\n`);
  }
  return out.join('\n');
}

/* ================= keyboard ================= */
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) return;
  if (e.key === 'h' && T) hint();
  if (e.key === 'f' && cg) cg.toggleOrientation();
  if (T && T.explore && e.key === 'ArrowLeft') exploreNav(-1);
  if (T && T.explore && e.key === 'ArrowRight') exploreNav(1);
});

/* ================= boot ================= */
updateBadge();
Sync.init();
const start = ({ prefs: 'settings', progress: 'stats' }[(location.hash || '#home').slice(1)]) || (location.hash || '#home').slice(1);
go(['home', 'review', 'explore', 'stats', 'settings'].includes(start) ? start : 'home');
setInterval(updateBadge, 60000);
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.SF_EMBED && !inClaude() && window.top === window && !/claude|anthropic/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__OT = { CARDS, LINES, TREE, P: () => P, grade, exportPGN, Engine, move: (o, d) => onUserMove(o, d), T: () => T, go, PUZ };
})();
