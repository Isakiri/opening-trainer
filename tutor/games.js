/* Chess Tutor — importing games, the player report, the weekly plan and training material drawn from your games. */
'use strict';

/* ================= importing ================= */
function parseClockTag(s) { const m = s.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/); return m ? +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]) : null; }
function gameFromPgn(pgn, meUser, src = 'pgn') {
  const g = new Chess();
  try { g.loadPgn(pgn); } catch { return null; }
  const hd = g.getHeaders ? g.getHeaders() : g.header();
  if (hd.Variant && !/standard/i.test(hd.Variant)) return null;
  const sans = g.history(); if (sans.length < 6) return null;
  const startFen = hd.SetUp === '1' && hd.FEN ? hd.FEN : null;
  const clk = []; const re = /\[%clk\s+([\d:.]+)\]/g; let m; while ((m = re.exec(pgn))) clk.push(parseClockTag(m[1]));
  const W = hd.White || 'White', Bk = hd.Black || 'Black';
  const lw = (meUser || '').toLowerCase();
  const me = lw && Bk.toLowerCase() === lw ? 'b' : lw && W.toLowerCase() === lw ? 'w' : (S.profile.lichess && Bk.toLowerCase() === S.profile.lichess.toLowerCase()) || (S.profile.chesscom && Bk.toLowerCase() === S.profile.chesscom.toLowerCase()) ? 'b' : 'w';
  let opening = hd.Opening || '';
  if (!opening && hd.ECOUrl) opening = decodeURIComponent(hd.ECOUrl.split('/').pop()).replace(/-/g, ' ').replace(/\s\d.*$/, '').replace(/\.\.\..*/, '');
  const tc = hd.TimeControl || ''; const tcInit = +(tc.split('+')[0]) || null;
  const date = (hd.UTCDate || hd.Date || '').replace(/\./g, '-');
  const id = (src === 'chesscom' && hd.Link ? 'cc:' + hd.Link.split('/').pop() : hd.Site && /lichess\.org\/\w{8}/.test(hd.Site) ? 'li:' + hd.Site.split('/').pop().slice(0, 8) : 'pgn:' + hashStr(sans.join(' ') + W + Bk + date));
  return { id, src, url: hd.Link || (hd.Site && hd.Site.startsWith('http') ? hd.Site : ''), white: W, black: Bk, we: +hd.WhiteElo || null, be: +hd.BlackElo || null, res: hd.Result || '*', me, date, ts: Date.parse(date) || Date.now(), tc, tcInit, opening, eco: hd.ECO || '', sans, clk: clk.length >= sans.length - 1 ? clk.slice(0, sans.length) : null, start: startFen, term: hd.Termination || '' };
}
function hashStr(s) { let h1 = 5381; for (let i = 0; i < s.length; i++) h1 = ((h1 << 5) + h1 + s.charCodeAt(i)) | 0; return (h1 >>> 0).toString(36); }
function splitPgns(text) { return text.replace(/\r/g, '').split(/\n(?=\[Event )/).map(x => x.trim()).filter(x => x.length > 10); }

async function importLichess(user, max, onStatus) {
  onStatus && onStatus('Asking Lichess for your games…');
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&clocks=true&opening=true&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`;
  const res = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (res.status === 404) throw new Error(`Lichess has no player called "${user}".`);
  if (res.status === 429) throw new Error('Lichess says too many requests. Wait a minute and try again.');
  if (!res.ok) throw new Error('Lichess answered ' + res.status);
  const text = await res.text(); const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue; let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.variant !== 'standard' || j.initialFen || !j.moves) continue;
    const sans = j.moves.split(' '); if (sans.length < 6) continue;
    const pw = j.players.white, pb = j.players.black;
    const wn = (pw.user && pw.user.name) || (pw.aiLevel ? 'Stockfish ' + pw.aiLevel : 'Anonymous'), bn = (pb.user && pb.user.name) || (pb.aiLevel ? 'Stockfish ' + pb.aiLevel : 'Anonymous');
    const me = bn.toLowerCase() === user.toLowerCase() ? 'b' : 'w';
    const res_ = j.winner === 'white' ? '1-0' : j.winner === 'black' ? '0-1' : j.status === 'draw' || j.status === 'stalemate' || j.status === 'outoftime' && !j.winner ? '1/2-1/2' : '1/2-1/2';
    out.push({ id: 'li:' + j.id, src: 'lichess', url: 'https://lichess.org/' + j.id + (me === 'b' ? '/black' : ''), white: wn, black: bn, we: pw.rating || null, be: pb.rating || null, res: res_, me, date: new Date(j.createdAt).toISOString().slice(0, 10), ts: j.createdAt, tc: j.clock ? `${j.clock.initial}+${j.clock.increment}` : j.speed, tcInit: j.clock ? j.clock.initial : null, speed: j.speed, opening: j.opening ? j.opening.name : '', eco: j.opening ? j.opening.eco : '', sans, clk: j.clocks ? j.clocks.map(c => c / 100) : null, term: j.status });
  }
  return out;
}
async function importChessCom(user, max, onStatus) {
  onStatus && onStatus('Asking Chess.com for your game archive…');
  const a = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`);
  if (a.status === 404) throw new Error(`Chess.com has no player called "${user}".`);
  if (!a.ok) throw new Error('Chess.com answered ' + a.status);
  const arch = (await a.json()).archives || []; const out = [];
  for (const url of arch.slice().reverse()) {
    if (out.length >= max) break;
    onStatus && onStatus(`Reading ${url.split('/').slice(-2).join('-')} from Chess.com…`);
    const r = await fetch(url); if (!r.ok) continue;
    const games = ((await r.json()).games || []).filter(g => g.rules === 'chess' && g.pgn).reverse();
    for (const cg of games) {
      if (out.length >= max) break;
      const gm = gameFromPgn(cg.pgn, user, 'chesscom'); if (!gm) continue;
      gm.id = 'cc:' + (cg.url || '').split('/').pop(); gm.url = cg.url; gm.speed = cg.time_class; gm.ts = (cg.end_time || 0) * 1000 || gm.ts;
      gm.me = cg.black && cg.black.username.toLowerCase() === user.toLowerCase() ? 'b' : 'w';
      out.push(gm);
    }
  }
  return out;
}
function addGames(list) {
  let added = 0; const ids = [];
  for (const gm of list) { if (S.games[gm.id]) continue; S.games[gm.id] = gm; added++; ids.push(gm.id); Sync.putGame(gm); }
  // remember the player's current rating from their newest game
  const mine = Object.values(S.games).filter(g => g.src !== 'spar').sort((a, b) => b.ts - a.ts)[0];
  if (mine) { const r = mine.me === 'w' ? mine.we : mine.be; if (r) S.profile.rating = r; }
  saveS(true); queueAnalysis(ids.sort((a, b) => S.games[b].ts - S.games[a].ts));
  return added;
}
const myRating = () => S.profile.rating || 1200;
const myName = gm => gm.me === 'w' ? gm.white : gm.black;
const oppName = gm => gm.me === 'w' ? gm.black : gm.white;
const oppRating = gm => gm.me === 'w' ? gm.be : gm.we;
function myScore(gm) { if (gm.res === '1/2-1/2') return 0.5; if (gm.res === '1-0') return gm.me === 'w' ? 1 : 0; if (gm.res === '0-1') return gm.me === 'b' ? 1 : 0; return null; }
const resultWord = gm => { const s = myScore(gm); return s === 1 ? 'Won' : s === 0 ? 'Lost' : s === 0.5 ? 'Draw' : 'Unfinished'; };

/* ================= the player report ================= */
const AREAS = {
  blunders: { title: 'Cutting out blunders', short: 'Blunders', desc: 'How often one move throws away the game. Raising your floor matters more than raising your peak.', unit: 'blunders per game', better: 'lower' },
  threats: { title: 'Seeing your opponent\'s threats', short: 'Threats', desc: 'Mistakes where the reply took material or mated: you moved without checking what their last move threatened.', unit: 'per 10 games', better: 'lower' },
  tactics: { title: 'Finding your own tactics', short: 'Tactics', desc: 'Times a fork, pin, mate or free piece was there for you and you played something else.', unit: 'per 10 games', better: 'lower' },
  conversion: { title: 'Turning winning positions into wins', short: 'Converting', desc: 'Games where you were clearly winning (about +3 or better) and how many of those you actually won.', unit: 'of winning positions won', better: 'higher' },
  punish: { title: 'Punishing your opponent\'s mistakes', short: 'Punishing', desc: 'When your opponent made a mistake, how often your very next move kept the advantage.', unit: 'of their mistakes punished', better: 'higher' },
  defence: { title: 'Defending worse positions', short: 'Defending', desc: 'Games where you were clearly worse and how often you still saved a draw or won.', unit: 'of bad positions saved', better: 'higher' },
  opening: { title: 'Getting a good game from the opening', short: 'Openings', desc: 'Your accuracy in the first dozen moves and the position you reach by move 12.', unit: 'opening accuracy', better: 'higher' },
  middlegame: { title: 'Middlegame accuracy', short: 'Middlegame', desc: 'How accurately you play once the pieces are developed and the fight starts.', unit: 'middlegame accuracy', better: 'higher' },
  endgame: { title: 'Endgame technique', short: 'Endgames', desc: 'Accuracy once most pieces are traded off, where small slips decide results.', unit: 'endgame accuracy', better: 'higher' },
  time: { title: 'Managing the clock', short: 'Clock', desc: 'Share of your serious mistakes made with little time left.', unit: 'of mistakes in time trouble', better: 'lower' },
};
function computeReport() {
  const games = Object.values(S.games).filter(g => g.an && g.an.done && g.src !== 'spar').sort((a, b) => b.ts - a.ts).slice(0, 100);
  if (games.length < 3) return null;
  const acc = () => ({ n: 0, sum: 0 });
  const side = () => ({ moves: 0, blunders: 0, mistakes: 0, causes: {}, phase: { opening: acc(), middlegame: acc(), endgame: acc() }, winPos: 0, winConv: 0, badPos: 0, badSaved: 0, oppErr: 0, punished: 0, serious: 0, timeTr: 0, ev12: acc(), clocked: 0 });
  const me = side(), them = side();
  const byOpening = {}; let wins = 0, draws = 0, losses = 0;
  for (const gm of games) {
    const mi = moveInfo(gm); if (!mi) continue;
    const s = myScore(gm); if (s === 1) wins++; else if (s === 0) losses++; else if (s === 0.5) draws++;
    for (const [who, color, score] of [[me, gm.me, s], [them, opp(gm.me), s == null ? null : 1 - s]]) {
      const ms = mi.filter(x => x.mover === color);
      if (gm.clk) who.clocked++;
      for (const x of ms) {
        who.moves++; who.phase[x.phase].n++; who.phase[x.phase].sum += x.acc;
        if (x.grade === 'blunder') who.blunders++; if (x.grade === 'mistake') who.mistakes++;
        if (x.causes) { who.serious++; for (const c of x.causes) who.causes[c] = (who.causes[c] || 0) + 1; if (x.causes.includes('time trouble')) who.timeTr++; }
        const prev = mi[x.ply - 1];
        if (prev && (prev.grade === 'mistake' || prev.grade === 'blunder') && x.before >= 55) { who.oppErr++; if (x.drop < 5) who.punished++; }
      }
      const pov = mi.map(x => povWin(x.cpBefore, color));
      if (pov.some(w => w >= 85)) { who.winPos++; if (score === 1) who.winConv++; }
      if (pov.some(w => w <= 15)) { who.badPos++; if (score != null && score >= 0.5) who.badSaved++; }
      if (mi[23]) { who.ev12.n++; who.ev12.sum += (color === 'w' ? 1 : -1) * clamp(mi[23].cpBefore, -600, 600); }
    }
    const on = (gm.opening || 'Unknown').split(':')[0].trim() + ' (' + sideName(gm.me) + ')';
    const o = byOpening[on] || (byOpening[on] = { name: on, color: gm.me, n: 0, score: 0, ev: 0, evn: 0, ids: [] });
    o.n++; o.score += s || 0; o.ids.push(gm.id);
    if (mi[23]) { o.ev += (gm.me === 'w' ? 1 : -1) * clamp(mi[23].cpBefore, -600, 600); o.evn++; }
  }
  const N = games.length;
  const val = (who, k) => {
    switch (k) {
      case 'blunders': return who.blunders / N;
      case 'threats': return 10 * (who.causes['missed threat'] || 0) / N;
      case 'tactics': return 10 * (who.causes['missed tactic'] || 0) / N;
      case 'conversion': return who.winPos >= 2 ? 100 * who.winConv / who.winPos : null;
      case 'punish': return who.oppErr >= 3 ? 100 * who.punished / who.oppErr : null;
      case 'defence': return who.badPos >= 2 ? 100 * who.badSaved / who.badPos : null;
      case 'opening': return who.phase.opening.n ? who.phase.opening.sum / who.phase.opening.n : null;
      case 'middlegame': return who.phase.middlegame.n >= 20 ? who.phase.middlegame.sum / who.phase.middlegame.n : null;
      case 'endgame': return who.phase.endgame.n >= 15 ? who.phase.endgame.sum / who.phase.endgame.n : null;
      case 'time': return who.clocked >= 3 && who.serious >= 4 ? 100 * who.timeTr / who.serious : null;
    }
  };
  const areas = [];
  for (const k of Object.keys(AREAS)) {
    const a = AREAS[k], mv = val(me, k), tv = val(them, k); if (mv == null || tv == null) continue;
    // positive "edge" means you're better than your opponents in this area
    let edge;
    if (a.better === 'lower') edge = (tv - mv) / Math.max(0.5, (tv + mv) / 2);
    else edge = (mv - tv) / Math.max(k === 'opening' || k === 'middlegame' || k === 'endgame' ? 8 : 20, 1);
    areas.push({ key: k, ...a, me: mv, them: tv, edge });
  }
  areas.sort((x, y) => x.edge - y.edge);
  const focus = areas.filter(a => a.edge < -0.05).slice(0, 3);
  if (!focus.length && areas.length) focus.push(areas[0]);
  const strengths = areas.slice().reverse().filter(a => a.edge > 0.05 && !focus.includes(a)).slice(0, 3);
  const accOf = who => { let n = 0, s = 0; for (const p of Object.values(who.phase)) { n += p.n; s += p.sum; } return n ? s / n : 0; };
  const openings = Object.values(byOpening).filter(o => o.n >= 2).map(o => ({ ...o, pct: Math.round(100 * o.score / o.n), ev: o.evn ? o.ev / o.evn : null })).sort((a, b) => b.n - a.n).slice(0, 10);
  const causes = Object.entries(me.causes).sort((a, b) => b[1] - a[1]);
  return { at: Date.now(), games: N, wins, draws, losses, rating: myRating(), accMe: accOf(me), accThem: accOf(them), blundersPerGame: me.blunders / N, oppBlundersPerGame: them.blunders / N, areas, focus: focus.map(a => a.key), strengths: strengths.map(a => a.key), openings, causes };
}
function fmtArea(a, v) { if (v == null) return '–'; if (a.key === 'blunders') return v.toFixed(1); if (a.key === 'threats' || a.key === 'tactics') return v.toFixed(1); return Math.round(v) + '%'; }
function getReport() { if (!S.report || !S.reportAt || S.reportN !== analysedCount()) { S.report = computeReport(); S.reportN = analysedCount(); S.reportAt = Date.now(); saveS(); } return S.report; }
const analysedCount = () => Object.values(S.games).filter(g => g.an && g.an.done && g.src !== 'spar').length;

/* ================= weekly plan ================= */
const TASKS = {
  puzzles: { label: 'Puzzles from your games', view: 'puzzles', unit: 'puzzle' },
  punish: { label: 'Punish-the-mistake puzzles', view: 'puzzles', arg: { src: 'punish' }, unit: 'puzzle' },
  ghost: { label: 'Ghost puzzles', view: 'ghost', unit: 'ghost puzzle' },
  ton: { label: 'Tactic or not?', view: 'ton', unit: 'position' },
  spar: { label: 'Game against your sparring partner', view: 'spar', unit: 'game' },
  convert: { label: 'Finish a winning position from your games', view: 'spar', arg: { from: 'win' }, unit: 'position' },
  defend: { label: 'Hold a worse position from your games', view: 'spar', arg: { from: 'bad' }, unit: 'position' },
  endgame: { label: 'Play out an endgame from your games', view: 'spar', arg: { from: 'end' }, unit: 'position' },
  review: { label: 'Review one of your new games with the coach', view: 'games', unit: 'game' },
  retry: { label: 'Retry your mistakes from your last game', view: 'games', unit: 'game' },
};
const FOCUS_TASKS = {
  blunders: ['puzzles', 'ton', 'spar'], threats: ['ton', 'puzzles', 'ghost'], tactics: ['puzzles', 'ghost', 'ton'], conversion: ['convert', 'puzzles', 'ton'],
  punish: ['punish', 'ton', 'ghost'], defence: ['defend', 'puzzles', 'ton'], opening: ['spar', 'review', 'puzzles'], middlegame: ['ghost', 'ton', 'puzzles'],
  endgame: ['endgame', 'puzzles', 'ghost'], time: ['ton', 'spar', 'puzzles'],
};
function weekKey(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return dateKey(x); }
function buildPlan(force) {
  const wk = weekKey(); const rep = getReport();
  if (S.plan && S.plan.week === wk && !force) return S.plan;
  const focus = rep && rep.focus.length ? rep.focus[0] : 'blunders';
  const second = rep && rep.focus[1] ? rep.focus[1] : (rep && rep.areas.find(a => a.key !== focus && !rep.strengths.includes(a.key)) || { key: focus === 'tactics' ? 'threats' : 'tactics' }).key;
  const minutes = S.profile.minutes || 15; const big = minutes >= 25;
  const ft = FOCUS_TASKS[focus], st = FOCUS_TASKS[second] || FOCUS_TASKS.tactics;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(wk + 'T12:00:00'); d.setDate(d.getDate() + i);
    const t = [];
    const pool = [...ft, ...st, 'puzzles', 'ton', 'ghost'];
    const add = (kind, n) => { if (t.some(x => x.kind === kind)) { kind = pool.find(k => !t.some(x => x.kind === k)); if (!kind) return; n = kind1(kind, big); } t.push({ kind, n, done: 0 }); };
    if (i === 6) { add('review', 1); add(ft[1], 5); add('spar', 1); }
    else if (i % 2 === 0) { add(ft[0], kind1(ft[0], big)); add(ft[1], kind1(ft[1], big)); if (big) add(st[0], kind1(st[0], false)); }
    else { add(ft[2], kind1(ft[2], big)); add(st[0], kind1(st[0], big)); if (big || i === 3) add('spar', 1); }
    days.push({ date: dateKey(d), tasks: t });
  }
  S.plan = { week: wk, focus, second, days, made: Date.now() }; saveS(true);
  return S.plan;
}
function kind1(kind, big) { return { puzzles: big ? 8 : 5, punish: big ? 8 : 5, ghost: big ? 5 : 3, ton: big ? 8 : 5, spar: 1, convert: big ? 2 : 1, defend: big ? 2 : 1, endgame: big ? 2 : 1, review: 1, retry: 1 }[kind] || 3; }
function planToday() { const p = buildPlan(); return p.days.find(d => d.date === today()) || null; }
function planTick(kind, n = 1) {
  const p = S.plan; if (!p) return; const d = p.days.find(x => x.date === today()); if (!d) return;
  const map = { puzzles: ['puzzles', 'punish'], punish: ['punish', 'puzzles'], ghost: ['ghost'], ton: ['ton'], spar: ['spar'], convert: ['convert'], defend: ['defend'], endgame: ['endgame'], review: ['review', 'retry'], retry: ['retry', 'review'] }[kind] || [kind];
  for (const k of map) { const t = d.tasks.find(x => x.kind === k && x.done < x.n); if (t) { t.done = Math.min(t.n, t.done + n); saveS(); if (t.done === t.n) { toast(`Done: ${TASKS[t.kind].label} ✓`); beep('done'); } return; } }
}

/* ================= training material from your games ================= */
// Positions where you (or your opponent) went wrong become puzzles with an engine-checked answer.
function gamePuzzles() {
  const out = [];
  for (const gm of Object.values(S.games)) {
    const mi = moveInfo(gm); if (!mi) continue;
    const { fens } = gameFens(gm);
    for (const x of mi) {
      if (!x.best || x.pv.length === 0) continue;
      const bestWin = x.before, playedWin = x.after;
      const prevSans = gm.sans.slice(Math.max(0, x.ply - 2), x.ply);
      if (x.mine && (x.grade === 'mistake' || x.grade === 'blunder') && bestWin - playedWin >= 12 && bestWin >= 45) {
        const mt = detectMotifs(fens[x.ply], x.pv, x.cpBefore);
        out.push({ id: `g:${gm.id}:${x.ply}`, src: 'mine', fen: fens[x.ply], sol: x.best, pv: x.pv, played: x.san, gameId: gm.id, ply: x.ply, prevFen: x.ply >= 2 ? fens[x.ply - 2] : null, prevSans, motifs: mt.motifs, theme: mainTheme(mt.motifs), causes: x.causes || [], opp: oppName(gm), date: gm.date });
      }
      // opponent blunder: the position after it is a "punish" puzzle for you
      if (!x.mine && x.grade === 'blunder' && mi[x.ply + 1] && mi[x.ply + 1].best) {
        const y = mi[x.ply + 1]; if (y.before < 65) continue;
        const mt = detectMotifs(fens[y.ply], y.pv, y.cpBefore);
        out.push({ id: `p:${gm.id}:${y.ply}`, src: 'punish', fen: fens[y.ply], sol: y.best, pv: y.pv, played: y.san, missed: y.drop >= 5, gameId: gm.id, ply: y.ply, prevFen: y.ply >= 2 ? fens[y.ply - 2] : null, prevSans: gm.sans.slice(Math.max(0, y.ply - 2), y.ply), motifs: mt.motifs, theme: mainTheme(mt.motifs), opp: oppName(gm), date: gm.date });
      }
    }
  }
  return out;
}
// starter puzzles (engine-verified) so training works before any games are imported
const STARTER = (window.STARTER_PUZZLES || []).map((p, i) => { const mt = detectMotifs(p.fen, p.pv); return { id: 's:' + i, src: 'starter', ...p, motifs: mt.motifs, theme: mainTheme(mt.motifs) }; });
function allPuzzles() { return gamePuzzles().concat(STARTER); }
function nextPuzzles(src, n = 30) {
  const all = allPuzzles().filter(p => !src || src === 'all' || p.src === src || (src === 'mine' && p.src === 'starter' && !gamePuzzles().some(x => x.src === 'mine')));
  const now = Date.now();
  const score = p => { const r = S.puz[p.id]; if (!r) return 1 + Math.random(); if (r.ok && !r.fail) return now - r.last > 7 * DAY ? 0.6 + Math.random() * 0.3 : -1; return now - r.last > DAY ? 1.5 + Math.random() : 0.2 + Math.random() * 0.3; };
  return all.map(p => [p, score(p)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}
function recordPuzzle(p, ok, kind = 'puz') {
  const r = S.puz[p.id] || (S.puz[p.id] = { ok: 0, fail: 0, last: 0 }); if (ok) r.ok++; else r.fail++; r.last = Date.now();
  const th = p.theme || 'positional'; const t = S.themes[th] || (S.themes[th] = { ok: 0, fail: 0 }); if (ok) t.ok++; else t.fail++;
  logActivity(kind); saveS();
}
// positions for "Tactic or not?" — half have a tactic, half are quiet; verified by the engine at show time
function tonCandidates() {
  const yes = [], no = [];
  for (const gm of Object.values(S.games)) {
    const mi = moveInfo(gm); if (!mi) continue; const { fens } = gameFens(gm);
    for (const x of mi) {
      if (!x.mine || x.ply < 12 || !x.best) continue;
      const prev = mi[x.ply - 1];
      if (prev && prev.grade === 'blunder' && x.before >= 70) yes.push({ fen: fens[x.ply], gameId: gm.id, ply: x.ply });
      else if (x.grade === 'ok' || x.grade === 'best') { if (Math.abs(x.cpBefore) < 150 && Math.random() < 0.25) no.push({ fen: fens[x.ply], gameId: gm.id, ply: x.ply }); }
    }
  }
  for (const p of STARTER) yes.push({ fen: p.fen });
  return { yes: shuffle(yes), no: shuffle(no) };
}
// sparring start positions from your own games
function sparPositions(kind) {
  const out = [];
  for (const gm of Object.values(S.games)) {
    if (gm.src === 'spar') continue;
    const mi = moveInfo(gm); if (!mi) continue; const { fens } = gameFens(gm);
    if (kind === 'win') { const x = mi.find(y => y.mine && y.before >= 85 && y.before < 99 && y.ply >= 14); if (x && myScore(gm) !== 1) out.push({ fen: fens[x.ply], gameId: gm.id, ply: x.ply, note: `You were winning here against ${oppName(gm)} but didn't win. Finish the job.` }); else if (x) out.push({ fen: fens[x.ply], gameId: gm.id, ply: x.ply, note: `A winning position from your game against ${oppName(gm)}. Convert it cleanly.` }); }
    if (kind === 'bad') { const x = mi.find(y => y.mine && y.before <= 25 && y.before >= 8 && y.ply >= 14); if (x) out.push({ fen: fens[x.ply], gameId: gm.id, ply: x.ply, note: `You were worse here against ${oppName(gm)}. Make it hard for them: hold the draw or swindle a win.` }); }
    if (kind === 'end') { const x = mi.find(y => y.mine && y.phase === 'endgame' && y.before > 20 && y.before < 95); if (x) out.push({ fen: fens[x.ply], gameId: gm.id, ply: x.ply, note: `An endgame from your game against ${oppName(gm)}. Play it out against your partner.` }); }
  }
  return shuffle(out);
}
