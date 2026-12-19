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
