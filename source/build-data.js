// Build data.js: courses, lines (with tiers and notes), deep evals for every position, and engine-verified puzzles.
const fs = require('fs'); const { spawn } = require('child_process');
global.window = {}; require('/home/user/app/vendor/chess.global.js'); const { Chess } = window.ChessLib;
const EVAL_DEPTH = +(process.env.ED || 20);
const cacheFile = process.env.CACHE || '/home/user/research/evalcache.json';
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile)) : {};
const fkey = f => f.split(' ').slice(0, 4).join(' ');
function parse(text) {
  const lines = [];
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.startsWith('#')) continue;
    const [tier, name, body] = raw.split(' | ').map(s => s.trim());
    const moves = []; let i = 0;
    while (i < body.length) {
      if (body[i] === ' ') { i++; continue; }
      if (body[i] === '{') { const j = body.indexOf('}', i); moves[moves.length - 1].note = body.slice(i + 1, j).trim(); i = j + 1; continue; }
      let j = i; while (j < body.length && body[j] !== ' ' && body[j] !== '{') j++;
      moves.push({ san: body.slice(i, j).replace(/^=/, '') }); i = j;
    }
    lines.push({ tier, name, moves });
  }
  return lines;
}
const sf = spawn('/home/user/tools/sf/stockfish'); let buf = '', waiter = null;
sf.stdout.on('data', d => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k).trim(); buf = buf.slice(k + 1); waiter && waiter(l); } });
const send = s => sf.stdin.write(s + '\n');
// reuse the depth-18 MultiPV results from the line checks, and any deeper result already computed
try { const old = JSON.parse(fs.readFileSync('/home/user/research/cache.json')); for (const [k, v] of Object.entries(old)) { const [f, d, m] = k.split('|'); const nk = fkey(f) + '|' + d + '|1'; if (!cache[nk] && v && v.length) cache[nk] = [v[0]]; if (m !== '1') { const mk = fkey(f) + '|' + d + '|' + m; if (!cache[mk]) cache[mk] = v; } } } catch (e) { console.error('no line cache', e.message); }
function analyse(fen, depth, mpv = 1) {
  const key = fkey(fen) + '|' + depth + '|' + mpv; if (cache[key]) return Promise.resolve(cache[key]);
  if (mpv === 1) for (const d of [24, 22, 21, 20, 19]) { if (d > depth && cache[fkey(fen) + '|' + d + '|1']) return Promise.resolve(cache[fkey(fen) + '|' + d + '|1']); }
  return new Promise(res => { const pv = {};
    waiter = l => { if (l.startsWith('info') && / pv /.test(l) && !/bound/.test(l)) { const m = +(l.match(/multipv (\d+)/) || [0, 1])[1]; const sc = l.match(/score (cp|mate) (-?\d+)/); if (!sc) return; pv[m] = { cp: sc[1] === 'mate' ? (+sc[2] > 0 ? 100000 - +sc[2] : -100000 - +sc[2]) : +sc[2], mate: sc[1] === 'mate' ? +sc[2] : null, move: l.split(' pv ')[1].split(' ')[0] }; }
      else if (l.startsWith('bestmove')) { waiter = null; const r = Object.keys(pv).sort((a, b) => a - b).map(k => pv[k]); cache[key] = r; res(r); } };
    send('setoption name MultiPV value ' + mpv); send('position fen ' + fen); send('go depth ' + depth); });
}
const COURSES = [
  { id: 'italian', name: 'The Italian Game', short: 'Italian Game', color: 'w', file: '/home/user/research/italian.final.txt', blurb: '1.e4 e5 2.Nf3 Nc6 3.Bc4 with the modern slow plan (c3, d3), plus answers to every Black second move.' },
  { id: 'london', name: 'The London System', short: 'London System', color: 'w', file: '/home/user/research/london.final.txt', blurb: '1.d4 and 2.Bf4 with the solid e3, Nf3, c3, Bd3, Nbd2 setup against every Black defence.' },
  { id: 'jobava', name: 'The Jobava London', short: 'Jobava London', color: 'w', file: '/home/user/research/jobava.final.txt', blurb: '1.d4, 2.Nc3 and 3.Bf4: the aggressive London with Nb5 jumps and f3-g4 attacks, plus answers to every Black reply.' },
  { id: 'modern', name: 'The Modern Defense', short: 'Modern Defense', color: 'b', file: '/home/user/research/modern.final.txt', blurb: '1...g6 and 2...Bg7 against everything, with the flexible Tiger setup (...d6, ...a6, ...b5).' },
  { id: 'caro', name: 'The Caro-Kann Defense', short: 'Caro-Kann', color: 'b', file: '/home/user/research/caro.final.txt', blurb: '1...c6 and 2...d5 with the Classical 4...Bf5, plus answers to the Advance, Exchange, Panov and every sideline.' },
];
(async () => {
  send('uci'); send('setoption name Threads value 4'); send('setoption name Hash value 1024'); send('isready');
  await new Promise(r => { waiter = l => { if (l === 'readyok') { waiter = null; r(); } }; });
  const out = { courses: [], evals: {}, puzzles: [] };
  const positions = new Map(); // fkey -> fen
  for (const C of COURSES) {
    const lines = parse(fs.readFileSync(C.file, 'utf8'));
    const course = { id: C.id, name: C.name, short: C.short, color: C.color, blurb: C.blurb, lines: [] };
    lines.forEach((L, i) => {
      const g = new Chess(); positions.set(fkey(g.fen()), g.fen());
      const mv = [];
      for (const m of L.moves) { const r = g.move(m.san); mv.push(m.note ? [r.san, m.note] : [r.san]); positions.set(fkey(g.fen()), g.fen()); }
      course.lines.push({ id: C.id + '-' + (i + 1), name: L.name, tier: L.tier, moves: mv });
    });
    out.courses.push(course);
  }
  let n = 0; const total = positions.size; console.error('positions', total);
  for (const [k, fen] of positions) {
    const g = new Chess(fen); if (g.isGameOver()) { out.evals[k] = g.isCheckmate() ? (g.turn() === 'w' ? -100000 : 100000) : 0; continue; }
    const r = await analyse(fen, EVAL_DEPTH, 1); const cp = r[0].cp; out.evals[k] = fen.split(' ')[1] === 'w' ? cp : -cp;
    if (++n % 50 === 0) { console.error('eval', n, '/', total); fs.writeFileSync(cacheFile, JSON.stringify(cache)); }
  }
  fs.writeFileSync(cacheFile, JSON.stringify(cache));
  // puzzles: opponent deviations from our tree that blunder, with a unique winning reply for us
  for (const C of (process.env.NOPUZ ? [] : out.courses)) {
    const book = new Map(); // fkey -> set of book sans for the side to move
    for (const L of C.lines) { const g = new Chess(); for (const [san] of L.moves) { const k = fkey(g.fen()); if (!book.has(k)) book.set(k, { fen: g.fen(), sans: new Set(), line: L.id, ply: g.history().length, hist: g.history(), rank: 9 }); book.get(k).sans.add(san); book.get(k).rank = Math.min(book.get(k).rank, { E: 1, A: 2, F: 3 }[L.tier]); g.move(san); } }
    const cand = [];
    for (const [k, b] of book) {
      const g = new Chess(b.fen); if (g.turn() === C.color) continue; // opponent to move
      if (b.ply < 3) continue;
      const opts = b.rank <= 2 ? await analyse(b.fen, 10, 40) : await analyse(b.fen, 12, 12);
      let found = 0;
      for (const o of opts.slice(1)) {
        if (opts[0].cp - o.cp < 200) continue; // only real blunders by the opponent
        const g2 = new Chess(b.fen); const om = g2.move({ from: o.move.slice(0, 2), to: o.move.slice(2, 4), promotion: o.move[4] });
        if (b.sans.has(om.san)) continue;
        const before = -opts[0].cp; // our POV with best defence
        if (found >= 2) break;
        const quick = await analyse(g2.fen(), 13, 2); if (quick.length < 2 || quick[0].cp < 250 || quick[0].cp - quick[1].cp < 150) continue;
        const r = await analyse(g2.fen(), 18, 2); if (r.length < 2) continue;
        const best = r[0], second = r[1];
        const gain = best.cp - before;
        const uniq = best.cp - second.cp;
        if (!(best.cp >= 250 && gain >= 200 && uniq >= 200 && second.cp < 150)) continue;
        {
        const g3 = new Chess(g2.fen()); const bm = g3.move({ from: best.move.slice(0, 2), to: best.move.slice(2, 4), promotion: best.move[4] });
          if (bm.piece === 'k') continue;
          found++; cand.push({ fen: g2.fen(), setup: b.hist.concat(om.san), dev: om.san, sol: bm.san, uci: best.move, eval: best.mate ? 'mate' : best.cp, line: b.line, gain });
        }
      }
    }
    const seen = new Set(), perPos = {}; let keep = cand.sort((a, b) => b.gain - a.gain).filter(p => { const pos = p.setup.slice(0, -1).join(' '); if (seen.has(p.fen) || (perPos[pos] = (perPos[pos] || 0) + 1) > 2) return false; seen.add(p.fen); return true; }).slice(0, 400).sort((a, b) => a.setup.length - b.setup.length);
    keep.forEach((p, i) => out.puzzles.push({ id: C.id + '-p' + (i + 1), course: C.id, moves: p.setup, sol: p.sol, line: p.line, eval: p.eval }));
    console.error(C.id, 'puzzles', keep.length);
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
  }
  fs.writeFileSync('/home/user/app3/data.js', 'window.DATA=' + JSON.stringify(out) + ';\n');
  console.error('done');
  send('quit'); process.exit(0);
})();
