/* Chess Tutor — core: helpers, storage, engine, chess analysis. Plain script, shares globals with the other tutor files. */
'use strict';
const { Chess } = window.ChessLib;
const Chessground = window.Chessground;

/* ================= helpers ================= */
const $ = s => document.querySelector(s);
// append() would print "null"/"false" for skipped optional parts; drop them everywhere
{ const ap = Element.prototype.append; Element.prototype.append = function (...k) { return ap.apply(this, k.filter(x => x != null && x !== false)); };
  const fp = DocumentFragment.prototype.append; DocumentFragment.prototype.append = function (...k) { return fp.apply(this, k.filter(x => x != null && x !== false)); }; }
const h = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
};
const svgEl = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); return e; };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const DAY = 864e5;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dateKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800); }
function modal(title, ...body) {
  const wrap = h('div', { class: 'modal', onclick: e => { if (e.target === wrap) close(); } });
  const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  wrap.append(h('div', { class: 'mbox', role: 'dialog', 'aria-label': title }, h('h3', {}, title), ...body, h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: close }, 'Close'))));
  document.body.append(wrap); return close;
}
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');
async function download(name, text, type = 'application/json') {
  if (inClaude()) {
    let dl = null; try { dl = await window.claude.use('downloads'); } catch {}
    if (dl) { try { await dl.save({ filename: name, data: text }); toast('Saved ' + name); return; } catch (e) { console.warn('download', e); } }
    const ta = h('textarea', { rows: 8, readonly: true }); ta.value = text;
    modal('Copy ' + name, h('p', {}, 'Downloads are blocked here. Copy this text and save it as ' + name + '.'), ta);
    return;
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const colorName = c => c === 'w' ? 'white' : 'black';
const sideName = c => c === 'w' ? 'White' : 'Black';
const plyOf = fen => { const p = fen.split(' '); return (+p[5] - 1) * 2 + (p[1] === 'b' ? 1 : 0); };
const moveLabel = (ply, san) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'}${san}`;
const uciToObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
function safeMove(g, mv) { try { return g.move(mv); } catch { return null; } }
function uciLineToSan(fen, ucis, max = 99) { const g = new Chess(fen); const out = []; for (const u of ucis.slice(0, max)) { const m = safeMove(g, uciToObj(u)); if (!m) break; out.push(m.san); } return out; }
function sanLineText(fen, sans) { let ply = plyOf(fen); return sans.map((s, i) => { const t = (ply % 2 === 0 || i === 0) ? moveLabel(ply, s) : s; ply++; return t; }).join(' '); }

/* ================= settings and state ================= */
const SK = 'ct-settings', STK = 'ct-state';
const SET = Object.assign({ sound: true, coords: true, depth: 11, level: 'club', showEval: true, live: true, arrow: true, multipv: 3, liveDepth: 18 }, (() => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } })());
const saveSet = () => { try { localStorage.setItem(SK, JSON.stringify(SET)); } catch {} };
let S = (() => { try { return JSON.parse(localStorage.getItem(STK) || 'null'); } catch { return null; } })() || {};
function normState() {
  S.profile = Object.assign({ lichess: '', chesscom: '', rating: null, minutes: 15, name: '' }, S.profile || {});
  S.games = S.games || {}; S.puz = S.puz || {}; S.themes = S.themes || {}; S.log = S.log || {}; S.days = S.days || [];
  S.spar = Object.assign({ played: 0, won: 0 }, S.spar || {}); S.ton = Object.assign({ n: 0, ok: 0 }, S.ton || {}); S.ghost = Object.assign({ n: 0, ok: 0 }, S.ghost || {});
  S.upd = S.upd || 0;
}
normState();
let saveT = null;
function saveS(now) {
  S.upd = Date.now();
  const write = () => { try { localStorage.setItem(STK, JSON.stringify(S)); } catch (e) { toast('Could not save (browser storage is full). Remove some games in Games.'); } Sync.metaSoon(); };
  clearTimeout(saveT); if (now) write(); else saveT = setTimeout(write, 300);
}
function logActivity(kind, n = 1) {
  const d = today(); const L = S.log[d] || (S.log[d] = {}); L[kind] = (L[kind] || 0) + n;
  if (!S.days.includes(d)) S.days.push(d);
  saveS();
}
function streak() {
  const set = new Set(S.days); let n = 0; const d = new Date();
  if (!set.has(today())) d.setDate(d.getDate() - 1);
  while (set.has(dateKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ================= sync to the viewer's Claude account (only inside Claude) ================= */
const Sync = {
  state: 'local', db: null, uid: null, t: null, busy: false, queue: [],
  b64: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  async init() {
    try {
      if (!inClaude()) return;
      this.state = 'connecting';
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) { this.state = 'local'; return; }
      const uid = await user.id(); if (!uid) { this.state = 'local'; return; }
      this.db = db; this.uid = uid; const base = `data/users/${uid}/lists`;
      let meta, games, tries = 0;
      for (;;) {
        [meta, games] = await Promise.all([db.doc(base + '/tutor/state').get(), db.collection(base + '/games').get()]);
        if (![meta, games].some(x => x && x.metadata && x.metadata.fromCache)) break;
        if (++tries >= 4) { this.readOnly = true; break; }
        await sleep(2500);
      }
      let changed = false; const push = new Set(Object.keys(S.games));
      for (const d of games.docs) { const v = d.data(); if (!v || !v.id) continue; const l = S.games[v.id];
        if (!l || (v.upd || 0) > (l.upd || 0)) { S.games[v.id] = JSON.parse(JSON.stringify(v)); changed = true; push.delete(v.id); } else if ((v.upd || 0) === (l.upd || 0)) push.delete(v.id); }
      if (meta.exists) { const m = meta.data(); if ((m.upd || 0) > (S.upd || 0) && m.json) { const keepGames = S.games; S = JSON.parse(m.json); S.games = keepGames; normState(); changed = true; } }
      try { localStorage.setItem(STK, JSON.stringify(S)); } catch {}
      if (!this.readOnly) { for (const id of push) this.putGame(S.games[id]); this.metaSoon(0); }
      this.state = 'synced';
      if (changed && window.onSynced) window.onSynced();
    } catch (e) { console.warn('sync', e); this.state = 'local'; }
  },
  enqueue(fn) { if (!this.db || this.readOnly) return; this.queue.push(fn); this.pump(); },
  async pump() { if (this.busy) return; this.busy = true; while (this.queue.length) { const fn = this.queue.shift(); try { await fn(); } catch (e) { console.warn('sync write', e); } } this.busy = false; },
  putGame(g) { if (!this.db || !g) return; const v = JSON.parse(JSON.stringify(g)); this.enqueue(() => this.db.doc(`data/users/${this.uid}/lists/games/${this.b64(g.id)}`).set(v)); },
  delGame(id) { if (!this.db) return; this.enqueue(() => this.db.doc(`data/users/${this.uid}/lists/games/${this.b64(id)}`).delete()); },
  metaSoon(ms = 2000) { if (!this.db) return; clearTimeout(this.t); this.t = setTimeout(() => { const { games, ...rest } = S; const v = { upd: S.upd, json: JSON.stringify(rest) }; this.enqueue(() => this.db.doc(`data/users/${this.uid}/lists/tutor/state`).set(v)); }, ms); },
  label() { return { synced: 'Synced to your Claude account', connecting: 'Connecting to your Claude account…', local: 'Saved in this browser' }[this.state]; },
};
function saveGame(g) { g.upd = Date.now(); S.games[g.id] = g; saveS(); Sync.putGame(g); }

/* ================= sound ================= */
let actx = null;
function beep(kind) {
  if (!SET.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(); o.connect(g); g.connect(actx.destination);
    const f = { move: 520, capture: 330, good: 880, bad: 180, done: 1046 }[kind] || 440;
    o.frequency.value = f; o.type = kind === 'bad' ? 'sawtooth' : 'sine';
    const t = actx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'move' || kind === 'capture' ? 0.08 : 0.22));
    o.start(t); o.stop(t + 0.25);
  } catch {}
}

/* ================= engine (Stockfish 19 lite, in a worker) ================= */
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
      this.timeout = setTimeout(() => { if (!this.ready) this.fail(); }, window.SF_CDN ? 60000 : 20000);
    } catch { this.fail(); }
  },
  fail() { this.failed = true; this.ready = false; try { this.w && this.w.terminate(); } catch {} this.w = null; this.waiters.splice(0).forEach(f => f(false)); if (this.cur) { this.cur.resolve(null); this.cur = null; } this.q.splice(0).forEach(j => j.resolve(null)); },
  onLine(line) {
    if (line === 'uciok') { this.w.postMessage('setoption name Hash value 32'); this.w.postMessage('isready'); return; }
    if (line === 'readyok' && !this.ready) { this.ready = true; clearTimeout(this.timeout); this.waiters.splice(0).forEach(f => f(true)); this.next(); return; }
    const j = this.cur; if (!j) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      const sc = line.match(/score (cp|mate) (-?\d+)/), pv = line.match(/ pv (.+)$/), dp = line.match(/ depth (\d+)/);
      if (sc && pv && !line.includes('upperbound') && !line.includes('lowerbound')) {
        const mp = line.match(/ multipv (\d+)/); const k = mp ? +mp[1] : 1;
        const inf = { type: sc[1], v: +sc[2], pv: pv[1].split(' '), depth: +(dp && dp[1]) };
        (j.lines || (j.lines = []))[k - 1] = inf;
        if (k === 1) { j.info = inf; j.onInfo && j.onInfo(inf); }
        j.onLines && j.onLines(j.lines, inf.depth);
      }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]; this.cur = null;
      const d = (j.info && j.info.depth) || 0;
      j.resolve(j.cancelled ? null : { best: best && best !== '(none)' ? best : null, info: j.info, lines: (j.lines || []).filter(x => x && x.depth >= d - 1), fen: j.fen });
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
    this.w.postMessage('go ' + (j.movetime ? 'movetime ' + j.movetime : 'depth ' + (j.depth || 12)));
  },
  run(fen, opts = {}) {
    return new Promise(resolve => {
      this.start(); if (this.failed) return resolve(null);
      if (opts.tag) this.stopTag(opts.tag);
      const job = { fen, ...opts, resolve };
      if (opts.prio) { const i = this.q.findIndex(x => !x.prio); i < 0 ? this.q.push(job) : this.q.splice(i, 0, job); } else this.q.push(job);
      this.next();
    });
  },
  stopTag(tag) { this.q = this.q.filter(j => { if (j.tag === tag) { j.resolve(null); return false; } return true; }); if (this.cur && this.cur.tag === tag) { this.cur.cancelled = true; this.w && this.w.postMessage('stop'); } },
};
// cache of deeper analyses for the coach
const EvalCache = new Map();
async function analyse(fen, { depth = 14, multipv = 3, tag } = {}) {
  const key = fen.split(' ').slice(0, 4).join(' ') + '|' + multipv;
  const c = EvalCache.get(key); if (c && c.depth >= depth) return c;
  const g = new Chess(fen);
  if (g.isGameOver()) return { fen, depth: 99, over: true, mate: g.isCheckmate(), lines: [] };
  const r = await Engine.run(fen, { depth, multipv, prio: true, tag });
  if (!r) return null;
  const out = { fen, depth, lines: r.lines.map(l => ({ cp: toCp(l, fen), mate: l.type === 'mate' ? l.v : null, pv: l.pv, san: uciLineToSan(fen, l.pv, 10) })) };
  if (!out.lines.length && r.info) out.lines.push({ cp: toCp(r.info, fen), mate: r.info.type === 'mate' ? r.info.v : null, pv: r.info.pv, san: uciLineToSan(fen, r.info.pv, 10) });
  EvalCache.set(key, out); if (EvalCache.size > 400) EvalCache.delete(EvalCache.keys().next().value);
  return out;
}
// white-POV centipawns; mate encoded as ±(3000 - plies)
function toCp(info, fen) {
  if (!info) return 0;
  const stm = fen.split(' ')[1];
  const v = info.type === 'mate' ? (info.v > 0 ? 3000 - info.v : info.v < 0 ? -3000 - info.v : -3000) : info.v;
  return stm === 'w' ? v : -v;
}
const isMateCp = cp => Math.abs(cp) > 2000;
const winPct = cp => isMateCp(cp) ? (cp > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(cp, -1000, 1000))) - 1);
const povWin = (cp, c) => c === 'w' ? winPct(cp) : 100 - winPct(cp);
function fmtCp(cp) { if (isMateCp(cp)) { const n = Math.ceil((3000 - Math.abs(cp)) / 2); return (cp > 0 ? '+' : '-') + 'M' + Math.max(1, n); } const v = cp / 100; return (v >= 0 ? '+' : '') + v.toFixed(1); }
function verdict(cp) {
  if (isMateCp(cp)) return (cp > 0 ? 'White' : 'Black') + ' has a forced mate';
  const a = Math.abs(cp), side = cp > 0 ? 'White' : 'Black';
  if (a < 35) return 'Equal'; if (a < 90) return side + ' is slightly better'; if (a < 200) return side + ' is clearly better'; if (a < 450) return side + ' is winning'; return side + ' is completely winning';
}
// lichess-style move grades by drop in win chance (mover's point of view)
function gradeLoss(drop) { return drop >= 15 ? 'blunder' : drop >= 10 ? 'mistake' : drop >= 5 ? 'inaccuracy' : 'ok'; }
const moveAccuracy = drop => clamp(103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669, 0, 100);

/* ================= board facts and tactic detection ================= */
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const PNAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const FILES = 'abcdefgh';
const sq = (f, r) => FILES[f] + (r + 1);
function boardPieces(g) { const out = []; for (const row of g.board()) for (const p of row) if (p) out.push(p); return out; }
function material(g) { const m = { w: 0, b: 0 }; for (const p of boardPieces(g)) if (p.type !== 'k') m[p.color] += VAL[p.type]; return m; }
function nonPawn(g) { let n = 0; for (const p of boardPieces(g)) if (p.type !== 'k' && p.type !== 'p') n += VAL[p.type]; return n; }
function phaseOf(fen) { const g = new Chess(fen); const np = nonPawn(g); if (np <= 26) return 'endgame'; if (plyOf(fen) < 24 && np >= 50) return 'opening'; return 'middlegame'; }
const opp = c => c === 'w' ? 'b' : 'w';
function attackersOf(g, square, color) { try { return g.attackers(square, color); } catch { return []; } }
// pieces of `color` that are en prise: attacked and undefended, or attacked by something cheaper
function hangingPieces(g, color) {
  const out = [];
  for (const row of g.board()) for (const p of row) {
    if (!p || p.color !== color || p.type === 'k') continue;
    const att = attackersOf(g, p.square, opp(color)); if (!att.length) continue;
    const def = attackersOf(g, p.square, color);
    const cheapest = Math.min(...att.map(s => VAL[g.get(s).type]));
    if (!def.length || cheapest < VAL[p.type]) out.push({ square: p.square, piece: p.type, color, attackers: att, defended: def.length > 0 });
  }
  return out;
}
function attackedBy(g, fromSq) {
  // squares attacked by the piece on fromSq (works for any side to move)
  const p = g.get(fromSq); if (!p) return [];
  const out = [];
  for (const row of g.board()) for (const t of row) {
    if (!t || t.color === p.color) continue;
    if (attackersOf(g, t.square, p.color).includes(fromSq)) out.push(t);
  }
  return out;
}
// slider pins/skewers created by side `color`
function pinsBy(g, color) {
  const res = [];
  const dirs = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
  for (const row of g.board()) for (const p of row) {
    if (!p || p.color !== color || !'brq'.includes(p.type)) continue;
    const ds = p.type === 'q' ? dirs.b.concat(dirs.r) : dirs[p.type];
    const f0 = FILES.indexOf(p.square[0]), r0 = +p.square[1] - 1;
    for (const [df, dr] of ds) {
      let f = f0 + df, r = r0 + dr, first = null;
      while (f >= 0 && f < 8 && r >= 0 && r < 8) {
        const t0 = g.get(sq(f, r)); const t = t0 ? { ...t0, square: sq(f, r) } : null;
        if (t) {
          if (!first) { if (t.color === color) break; first = t; }
          else {
            if (t.color !== color) {
              if ('kqr'.includes(t.type) && first.type !== 'p' && VAL[t.type] > VAL[first.type] && VAL[t.type] > VAL[p.type] - (t.type === 'k' ? 0 : 1)) res.push({ kind: 'pin', by: p, pinned: first, behind: t });
              else if ('kq'.includes(first.type) && t.type !== 'p' && VAL[first.type] > VAL[t.type] && (first.type === 'k' || VAL[p.type] < VAL[first.type])) res.push({ kind: 'skewer', by: p, front: first, behind: t });
            }
            break;
          }
        }
        f += df; r += dr;
      }
    }
  }
  return res;
}
// Name the tactical motifs in a line of moves (uci) starting from fen.
function detectMotifs(fen, ucis, finalCp) {
  const g = new Chess(fen); const side = g.turn(); const motifs = new Set(); const notes = [];
  const m0 = material(g);
  const pinsBefore = new Set(pinsBy(g, side).map(p => p.kind + (p.pinned || p.front).square));
  let checks = 0, myMoves = 0;
  for (let i = 0; i < Math.min(ucis.length, 7); i++) {
    const mover = g.turn();
    const before = new Chess(g.fen());
    const m = safeMove(g, uciToObj(ucis[i])); if (!m) break;
    if (mover !== side) continue;
    myMoves++;
    if (m.san.includes('+')) checks++;
    if (m.promotion) motifs.add('promotion');
    if (m.san.includes('#')) { motifs.add('mate'); const kr = m.to[1]; if (('rq'.includes(m.piece)) && (kr === '8' || kr === '1')) motifs.add('back-rank mate'); }
    if (i === 0 && m.captured) { const defs = attackersOf(before, m.to, opp(side)); if (!defs.length) { motifs.add('hanging piece'); notes.push(`${m.san} takes the undefended ${PNAME[m.captured]}`); } }
    // fork: moved piece attacks two or more valuable targets
    const targets = attackedBy(g, m.to).filter(t => t.type === 'k' || VAL[t.type] > VAL[m.piece] || !attackersOf(g, t.square, opp(side)).length);
    if (targets.length >= 2 && !(i > 0 && myMoves > 2)) { motifs.add('fork'); notes.push(`${m.san} attacks the ${targets.slice(0, 3).map(t => PNAME[t.type] + ' on ' + t.square).join(' and the ')}`); }
    // discovered attack: a different piece of ours now attacks the king or a bigger piece
    for (const row of g.board()) for (const p of row) {
      if (!p || p.color !== side || p.square === m.to || !'brq'.includes(p.type)) continue;
      const nowT = attackedBy(g, p.square).filter(t => t.type === 'k' || VAL[t.type] >= 5);
      const before_ = new Set(attackedBy(before, p.square).map(t => t.square));
      if (nowT.some(t => !before_.has(t.square))) { motifs.add(nowT.some(t => t.type === 'k') ? 'discovered check' : 'discovered attack'); }
    }
    for (const p of pinsBy(g, side)) { const k = p.kind + (p.pinned || p.front).square; if (!pinsBefore.has(k)) { motifs.add(p.kind); pinsBefore.add(k); notes.push(p.kind === 'pin' ? `the ${PNAME[p.pinned.type]} on ${p.pinned.square} is pinned to the ${PNAME[p.behind.type]}` : `the ${PNAME[p.front.type]} on ${p.front.square} is skewered`); } }
    if (i === 0) { const m1 = material(g); const after = m1[side] - m1[opp(side)]; const bef = m0[side] - m0[opp(side)]; if (m.captured == null && attackersOf(g, m.to, opp(side)).length && !attackersOf(g, m.to, side).length && VAL[m.piece] >= 3) { motifs.add('sacrifice'); } else if (m.captured && VAL[m.captured] < VAL[m.piece] && attackersOf(g, m.to, opp(side)).length && after < bef + VAL[m.piece] - 1) motifs.add('sacrifice'); }
  }
  if (myMoves >= 2 && checks === myMoves) motifs.add('series of checks');
  const m1 = material(g); const gain = (m1[side] - m1[opp(side)]) - (m0[side] - m0[opp(side)]);
  if (gain >= 2 && !motifs.has('mate')) motifs.add('wins material');
  if (finalCp != null && isMateCp(finalCp) && !motifs.has('mate')) motifs.add('mate');
  return { motifs: [...motifs], notes, materialGain: gain };
}
const MOTIF_NICE = { 'mate': 'Checkmate', 'back-rank mate': 'Back-rank mate', 'fork': 'Fork', 'pin': 'Pin', 'skewer': 'Skewer', 'discovered attack': 'Discovered attack', 'discovered check': 'Discovered check', 'hanging piece': 'Hanging piece', 'sacrifice': 'Sacrifice', 'promotion': 'Promotion', 'series of checks': 'Checks', 'wins material': 'Winning material' };
const HINT_PHRASE = { 'mate': 'a checkmate', 'back-rank mate': 'a back-rank mate', 'fork': 'a fork', 'pin': 'a pin', 'skewer': 'a skewer', 'discovered attack': 'a discovered attack', 'discovered check': 'a discovered check', 'hanging piece': 'a piece you can take for free', 'sacrifice': 'a sacrifice', 'promotion': 'a promotion', 'wins material': 'a way to win material', 'series of checks': 'a series of checks' };
function mainTheme(motifs) { for (const k of ['back-rank mate', 'mate', 'fork', 'pin', 'skewer', 'discovered check', 'discovered attack', 'sacrifice', 'promotion', 'hanging piece', 'wins material']) if (motifs.includes(k)) return k; return 'positional'; }

/* ================= position briefing (what the coach knows) ================= */
async function briefing(fen, { depth = 14, multipv = 3 } = {}) {
  const g = new Chess(fen); const stm = g.turn();
  const mat = material(g);
  const out = { fen, sideToMove: sideName(stm), moveNumber: +fen.split(' ')[5], phase: phaseOf(fen), material: { white: mat.w, black: mat.b, balance: mat.w - mat.b === 0 ? 'material is level' : `${mat.w > mat.b ? 'White' : 'Black'} is up ${Math.abs(mat.w - mat.b)} point${Math.abs(mat.w - mat.b) === 1 ? '' : 's'} of material` } };
  if (g.isCheckmate()) { out.result = `Checkmate. ${sideName(opp(stm))} has won.`; return out; }
  if (g.isDraw() || g.isStalemate()) { out.result = 'The game is drawn.'; return out; }
  out.inCheck = g.inCheck();
  const moves = g.moves({ verbose: true });
  out.legalMoveCount = moves.length;
  out.checksAvailable = moves.filter(m => m.san.includes('+') || m.san.includes('#')).map(m => m.san).slice(0, 8);
  out.capturesAvailable = moves.filter(m => m.captured).map(m => m.san).slice(0, 10);
  out.hangingPieces = { white: hangingPieces(g, 'w').map(x => `${PNAME[x.piece]} on ${x.square}${x.defended ? ' (attacked by a cheaper piece)' : ' (undefended)'}`), black: hangingPieces(g, 'b').map(x => `${PNAME[x.piece]} on ${x.square}${x.defended ? ' (attacked by a cheaper piece)' : ' (undefended)'}`) };
  const an = await analyse(fen, { depth, multipv });
  if (an && an.lines.length) {
    const best = an.lines[0];
    out.evaluation = { score: fmtCp(best.cp), verdict: verdict(best.cp), note: 'score is from White\'s point of view; + means White is better' };
    out.candidates = an.lines.map((l, i) => ({ rank: i + 1, move: l.san[0], score: fmtCp(l.cp), line: sanLineText(fen, l.san.slice(0, 6)), loss_vs_best: i ? Math.round(povWin(best.cp, stm) - povWin(l.cp, stm)) + '% win chance' : 'engine best' }));
    const mt = detectMotifs(fen, best.pv, best.cp);
    out.tacticsInBestLine = mt.motifs; if (mt.notes.length) out.tacticNotes = mt.notes;
    if (an.lines[1]) { const gap = povWin(best.cp, stm) - povWin(an.lines[1].cp, stm); out.onlyMove = gap >= 15; }
  } else out.evaluation = { note: 'engine unavailable' };
  // what would the opponent do if it were their move? (their threat)
  if (!g.inCheck()) {
    try {
      const t = new Chess(fen); t.setTurn(opp(stm));
      if (!t.inCheck()) {
        const ta = await analyse(t.fen(), { depth: Math.min(depth, 12), multipv: 1 });
        if (ta && ta.lines[0] && an && an.lines[0]) {
          const tl = ta.lines[0]; const swing = povWin(tl.cp, opp(stm)) - povWin(an.lines[0].cp, opp(stm));
          const mt = detectMotifs(t.fen(), tl.pv, tl.cp);
          if (swing >= 12 || isMateCp(tl.cp) && (tl.cp > 0) === (stm === 'b')) out.opponentThreat = { move: tl.san[0], idea: sanLineText(t.fen(), tl.san.slice(0, 3)), motifs: mt.motifs, note: `If ${sideName(stm)} ignores it, ${sideName(opp(stm))} would play ${tl.san[0]}` };
          else out.opponentThreat = 'no serious threat right now';
        }
      }
    } catch {}
  }
  return out;
}
async function evaluateMoves(fen, sans, depth = 13) {
  const g = new Chess(fen); const stm = g.turn();
  const base = await analyse(fen, { depth, multipv: 3 });
  const bestCp = base && base.lines[0] ? base.lines[0].cp : null;
  const res = [];
  for (const san of sans.slice(0, 5)) {
    const t = new Chess(fen); const m = safeMove(t, san);
    if (!m) { res.push({ move: san, error: 'not a legal move here' }); continue; }
    let cp, line = [];
    if (t.isCheckmate()) cp = stm === 'w' ? 2999 : -2999;
    else if (t.isDraw()) cp = 0;
    else { const a = await analyse(t.fen(), { depth: depth - 1, multipv: 1 }); cp = a && a.lines[0] ? a.lines[0].cp : null; line = a && a.lines[0] ? a.lines[0].san.slice(0, 5) : []; }
    const drop = bestCp == null || cp == null ? null : Math.max(0, povWin(bestCp, stm) - povWin(cp, stm));
    const mt = detectMotifs(fen, [m.from + m.to + (m.promotion || '')].concat(a2u(t.fen(), line)), cp);
    res.push({ move: m.san, score: cp == null ? '?' : fmtCp(cp), grade: drop == null ? '?' : drop < 2 ? 'best or equal to best' : gradeLoss(drop) === 'ok' ? 'good' : gradeLoss(drop), win_chance_lost: drop == null ? null : Math.round(drop) + '%', best_reply_line: line.length ? sanLineText(t.fen(), line) : '', motifs: mt.motifs });
  }
  return { position_best: base && base.lines[0] ? { move: base.lines[0].san[0], score: fmtCp(base.lines[0].cp) } : null, moves: res };
}
function a2u(fen, sans) { const g = new Chess(fen); const out = []; for (const s of sans) { const m = safeMove(g, s); if (!m) break; out.push(m.from + m.to + (m.promotion || '')); } return out; }

/* ================= game analysis ================= */
const AN = { running: false, queue: [], onProgress: null, cur: null };
function gameFens(gm) { const g = new Chess(gm.start || START); const f = [g.fen()]; const ucis = []; for (const s of gm.sans) { const m = safeMove(g, s); if (!m) break; f.push(g.fen()); ucis.push(m.from + m.to + (m.promotion || '')); } return { fens: f, ucis }; }
function queueAnalysis(ids) { for (const id of ids) if (!AN.queue.includes(id) && S.games[id] && !(S.games[id].an && S.games[id].an.done)) AN.queue.push(id); runAnalysis(); }
async function runAnalysis() {
  if (AN.running) return; AN.running = true;
  const ok = await Engine.whenReady();
  if (!ok) { AN.running = false; AN.failed = true; AN.onProgress && AN.onProgress(); return; }
  while (AN.queue.length) {
    const id = AN.queue[0]; const gm = S.games[id]; if (!gm) { AN.queue.shift(); continue; }
    AN.cur = id;
    const { fens } = gameFens(gm);
    const an = gm.an && gm.an.ev && gm.an.depth === SET.depth ? gm.an : { depth: SET.depth, ev: [], best: [], pv: [] };
    for (let i = an.ev.length; i < fens.length; i++) {
      if (!S.games[id]) break;
      const g = new Chess(fens[i]);
      if (g.isCheckmate()) { an.ev[i] = g.turn() === 'w' ? -3000 : 3000; an.best[i] = ''; an.pv[i] = ''; }
      else if (g.isDraw()) { an.ev[i] = 0; an.best[i] = ''; an.pv[i] = ''; }
      else {
        const r = await Engine.run(fens[i], { depth: SET.depth, tag: 'bg' });
        if (!r) { if (Engine.failed) break; i--; await sleep(50); continue; }
        an.ev[i] = toCp(r.info, fens[i]); an.best[i] = r.best || ''; an.pv[i] = r.info ? r.info.pv.slice(0, 6).join(' ') : '';
      }
      gm.an = an; gm.an.prog = (i + 1) / fens.length;
      if (i % 4 === 0) AN.onProgress && AN.onProgress(id);
    }
    if (!S.games[id]) { AN.queue.shift(); continue; }
    if (an.ev.length >= fens.length) { an.done = true; delete an.prog; summarizeGame(gm); saveGame(gm); }
    AN.queue.shift(); AN.onProgress && AN.onProgress(id);
    if (window.onGameAnalysed) window.onGameAnalysed(id);
  }
  AN.cur = null; AN.running = false; AN.onProgress && AN.onProgress();
}
// classify every move, find causes of mistakes, summarize
function moveInfo(gm) {
  if (!gm.an || !gm.an.done) return null;
  if (gm._mi) return gm._mi;
  const { fens, ucis } = gameFens(gm); const ev = gm.an.ev; const out = [];
  for (let i = 0; i < ucis.length; i++) {
    const mover = fens[i].split(' ')[1];
    const before = povWin(ev[i], mover), after = povWin(ev[i + 1], mover);
    const drop = Math.max(0, before - after);
    const grade = gm.an.best[i] === ucis[i] ? 'best' : gradeLoss(drop);
    const mi = { ply: i, san: gm.sans[i], uci: ucis[i], mover, mine: mover === gm.me, before, after, drop, grade, acc: moveAccuracy(drop), phase: phaseOf(fens[i]), cpBefore: ev[i], cpAfter: ev[i + 1], best: gm.an.best[i], pv: (gm.an.pv[i] || '').split(' ').filter(Boolean) };
    if (gm.clk && gm.clk[i] != null) mi.clock = gm.clk[i];
    out.push(mi);
  }
  // causes for mistakes
  for (const mi of out) {
    if (mi.grade !== 'mistake' && mi.grade !== 'blunder') continue;
    const prev = out[mi.ply - 1];
    const causes = [];
    const g = new Chess(fens[mi.ply + 1]);
    const nextPv = (gm.an.pv[mi.ply + 1] || '').split(' ').filter(Boolean);
    const repl = nextPv[0] && safeMove(new Chess(fens[mi.ply + 1]), uciToObj(nextPv[0]));
    const bestMt = mi.pv.length ? detectMotifs(fens[mi.ply], mi.pv, mi.cpBefore) : { motifs: [] };
    const thrMt = nextPv.length ? detectMotifs(fens[mi.ply + 1], nextPv, mi.cpAfter) : { motifs: [] };
    if (prev && (prev.grade === 'mistake' || prev.grade === 'blunder') && mi.before >= 60) causes.push('missed punish');
    if (mi.before >= 80 && mi.after < 65) causes.push('let advantage slip');
    if (repl && (repl.captured || repl.san.includes('#') || thrMt.motifs.some(x => x !== 'series of checks'))) causes.push('missed threat');
    else if (bestMt.motifs.some(x => ['fork', 'pin', 'skewer', 'mate', 'back-rank mate', 'discovered attack', 'discovered check', 'hanging piece', 'wins material'].includes(x))) causes.push('missed tactic');
    if (mi.clock != null && gm.tcInit && (mi.clock < 30 || mi.clock < gm.tcInit * 0.1)) causes.push('time trouble');
    if (!causes.length) causes.push('plan');
    mi.causes = causes; mi.bestMotifs = bestMt.motifs; mi.threatMotifs = thrMt.motifs; mi.reply = repl ? repl.san : null;
  }
  Object.defineProperty(gm, '_mi', { value: out, enumerable: false, configurable: true, writable: true });
  return out;
}
function summarizeGame(gm) {
  delete gm._mi;
  const mi = moveInfo(gm); if (!mi) return;
  const side = c => { const m = mi.filter(x => x.mover === c); return { acc: m.length ? Math.round(m.reduce((a, x) => a + x.acc, 0) / m.length) : 0, blunders: m.filter(x => x.grade === 'blunder').length, mistakes: m.filter(x => x.grade === 'mistake').length, inacc: m.filter(x => x.grade === 'inaccuracy').length }; };
  gm.sum = { w: side('w'), b: side('b') };
}
const CAUSE_NICE = { 'missed threat': 'Missed your opponent\'s threat', 'missed tactic': 'Missed a tactic', 'missed punish': 'Didn\'t punish their mistake', 'let advantage slip': 'Let a winning position slip', 'time trouble': 'Time trouble', 'plan': 'Wrong plan or move order' };
const CAUSE_TIP = {
  'missed threat': 'Before every move, ask: what does their last move attack or threaten? Then check that the piece you move doesn\'t leave something loose.',
  'missed tactic': 'Check every check, capture and threat for yourself first: forcing moves are where tactics hide.',
  'missed punish': 'When your opponent\'s move surprises you, stop and look for what it allows. Mistakes come in pairs: theirs, then yours if you don\'t look.',
  'let advantage slip': 'When you\'re winning, slow down. Trade pieces, remove their counterplay, and blunder-check twice.',
  'time trouble': 'Spend time early on the critical moments, not on routine moves, so you have it later.',
  'plan': 'Look at the engine\'s line and ask what the best move was trying to do: improve a piece, stop a plan, or open a line.',
};
