// Repair + extend a repertoire DSL. Our-side moves that lose > TH cp are replaced by SF best; the line is then
// truncated there and extended with SF best moves for both sides until it reaches MINPLY and ends on our move.
// Also reports conflicting answers for the same position across lines.
const fs = require('fs'); const { spawn } = require('child_process');
global.window = {}; require('/home/user/app/vendor/chess.global.js'); const { Chess } = window.ChessLib;
const [file, side, out, minArg] = process.argv.slice(2); const DEPTH = 18, TH = +(process.env.TH || 35), MINPLY = +minArg || 20;
const cacheFile = '/home/user/research/cache.json';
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
      { let t = body.slice(i, j), lock = false; if (t[0] === '=') { lock = true; t = t.slice(1); } moves.push({ san: t, lock }); } i = j;
    }
    lines.push({ tier, name, moves });
  }
  return lines;
}
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile)) : {};
const sf = spawn('/home/user/tools/sf/stockfish'); let buf = '', waiter = null;
sf.stdout.on('data', d => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k).trim(); buf = buf.slice(k + 1); waiter && waiter(l); } });
const send = s => sf.stdin.write(s + '\n');
function analyse(fen, depth, mpv) {
  const key = fen + '|' + depth + '|' + mpv; if (cache[key]) return Promise.resolve(cache[key]);
  return new Promise(res => { const pv = {};
    waiter = l => { if (l.startsWith('info') && / pv /.test(l) && !/bound/.test(l)) { const m = +(l.match(/multipv (\d+)/) || [0, 1])[1]; const sc = l.match(/score (cp|mate) (-?\d+)/); if (!sc) return; pv[m] = { cp: sc[1] === 'mate' ? (+sc[2] > 0 ? 100000 - +sc[2] : -100000 - +sc[2]) : +sc[2], mate: sc[1] === 'mate' ? +sc[2] : null, move: l.split(' pv ')[1].split(' ')[0] }; }
      else if (l.startsWith('bestmove')) { waiter = null; const r = Object.keys(pv).sort((a, b) => a - b).map(k => pv[k]); cache[key] = r; res(r); } };
    send('setoption name MultiPV value ' + mpv); send('position fen ' + fen); send('go depth ' + depth); });
}
const uciMove = (g, u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
(async () => {
  send('uci'); send('setoption name Threads value 4'); send('setoption name Hash value 512'); send('isready');
  await new Promise(r => { waiter = l => { if (l === 'readyok') { waiter = null; r(); } }; });
  const lines = parse(fs.readFileSync(file, 'utf8')); const log = []; const answer = {};
  // first pass: collect our answers from hand-written parts so repairs stay consistent
  for (const L of lines) {
    const g = new Chess(); const res = [];
    let fixed = false;
    for (let i = 0; i < L.moves.length; i++) {
      const m = L.moves[i]; const fen = g.fen(); const turn = g.turn();
      if (turn === side) {
        const k = fkey(fen);
        if (answer[k] === m.san) { const mv0 = g.move(m.san); res.push({ san: mv0.san, note: m.note }); continue; }
        if (answer[k] && answer[k] !== m.san) { log.push(`CONFLICT ${L.name} ${m.san} vs ${answer[k]} -> using ${answer[k]}`); const mv = g.move(answer[k]); res.push({ san: mv.san }); fixed = true; break; }
        const top = await analyse(fen, DEPTH, 3); const best = top[0];
        let mv; try { mv = g.move(m.san); } catch { mv = null; }
        if (!mv) { log.push(`ILLEGAL ${L.name} ${m.san}`); fixed = true; break; }
        const u = mv.from + mv.to + (mv.promotion || '');
        let played = top.find(t => t.move === u); let pcp;
        if (played) pcp = played.cp; else { const r = await analyse(g.fen(), DEPTH, 1); pcp = -r[0].cp; }
        if (!m.lock && best.cp - pcp > TH && !(best.cp > 600 && pcp > 600)) {
          g.undo(); const b = uciMove(g, best.move);
          log.push(`FIX ${L.name} ${Math.floor(i / 2) + 1}${turn === 'w' ? '.' : '...'}${m.san} -> ${b.san} (loss ${best.cp - pcp})`);
          answer[k] = b.san; res.push({ san: b.san }); fixed = true; break;
        }
        answer[k] = mv.san; res.push({ san: mv.san, note: m.note });
      } else {
        let mv; try { mv = g.move(m.san); } catch { mv = null; }
        if (!mv) { log.push(`ILLEGAL ${L.name} ${m.san}`); fixed = true; break; }
        res.push({ san: mv.san, note: m.note });
      }
    }
    // extend
    while ((res.length < MINPLY || g.turn() === side) && !g.isGameOver()) {
      const fen = g.fen(); const k = fkey(fen); let mv;
      if (g.turn() === side && answer[k]) mv = g.move(answer[k]);
      else { const top = await analyse(fen, DEPTH, 3); mv = uciMove(g, top[0].move); }
      if (g.turn() !== side) answer[k] = answer[k] || mv.san; // we just moved
      res.push({ san: mv.san, auto: true });
      if (res.length > 60) break;
    }
    const end = await analyse(g.fen(), DEPTH, 1); const cp = g.turn() === 'w' ? end[0].cp : -end[0].cp;
    L.out = res; L.end = Math.abs(cp) > 50000 ? 'mate' : (cp / 100).toFixed(2);
    log.push(`END ${L.tier} ${L.name} ${res.length} plies ${L.end}${fixed ? ' (fixed)' : ''}`);
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
  }
  const txt = lines.map(L => `${L.tier} | ${L.name} | ` + L.out.map(m => m.san + (m.note ? ` {${m.note}}` : '')).join(' ')).join('\n\n');
  fs.writeFileSync(out, txt + '\n');
  console.log(log.join('\n'));
  send('quit'); process.exit(0);
})();
