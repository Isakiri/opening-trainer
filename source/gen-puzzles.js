// Build-time generator: finds opponent deviations from the repertoire that lose material,
// and checks the punishing move is clearly the only good one (multipv 2).
const { spawn } = require('child_process');
global.window = {}; require('/home/user/app/vendor/chess.global.js');
const { Chess } = window.ChessLib;
const fs = require('fs');
const D = JSON.parse(fs.readFileSync('/home/user/app/data.json'));
const EV = JSON.parse(fs.readFileSync('/home/user/app/evals.json'));
const fkey = f => f.split(' ').slice(0, 4).join(' ');
const sf = spawn('node', ['/home/user/vend/stockfish-19.0.1/package/bin/stockfish-19-lite-single.js']);
let buf = '', waiter = null;
sf.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); waiter && waiter(l); } });
const send = s => sf.stdin.write(s + '\n');
function go(fen, depth, multipv) {
  return new Promise(res => {
    const pvs = {};
    waiter = l => {
      if (l.startsWith('info') && l.includes(' pv ')) { const mp = +(l.match(/multipv (\d+)/) || [0, 1])[1]; const sc = l.match(/score (cp|mate) (-?\d+)/); if (!sc || /bound/.test(l)) return; pvs[mp] = { v: sc[1] === 'mate' ? (+sc[2] > 0 ? 10000 - +sc[2] : -10000 - +sc[2]) : +sc[2], pv: l.split(' pv ')[1].split(' ') }; }
      else if (l.startsWith('bestmove')) { waiter = null; res(pvs); }
    };
    send('setoption name MultiPV value ' + multipv); send('position fen ' + fen); send('go depth ' + depth);
  });
}
(async () => {
  send('uci'); send('setoption name Hash value 32'); send('isready');
  await new Promise(r => { waiter = l => { if (l === 'readyok') { waiter = null; r(); } }; });
  // collect opponent-to-move positions per colour
  const nodes = new Map();
  for (const ch of D.chapters) for (const l of ch.lines) {
    const g = new Chess(); const path = [];
    for (const m of l.moves) {
      const fen = g.fen(); const turn = g.turn();
      if (turn !== ch.color) { const k = ch.color + '|' + fkey(fen); let n = nodes.get(k); if (!n) { n = { color: ch.color, fen, path: path.slice(), replies: new Set(), chapters: new Set() }; nodes.set(k, n); } n.replies.add(m.san); n.chapters.add(ch.id); }
      g.move(m.san); path.push(m.san);
    }
  }
  console.error('nodes', nodes.size);
  const out = []; let done = 0;
  for (const n of nodes.values()) {
    done++;
    if (n.path.length < 1 && n.color === 'b') {} // first move for black side is fine
    const g = new Chess(n.fen);
    const base = EV[fkey(n.fen)]; // white POV cp, before the opponent's move
    const myBase = base == null ? 0 : (n.color === 'w' ? base : -base);
    const cands = [];
    for (const mv of g.moves({ verbose: true })) {
      if (n.replies.has(mv.san)) continue;
      const g2 = new Chess(n.fen); g2.move(mv.san);
      if (g2.isGameOver()) continue;
      const r = await go(g2.fen(), 9, 1); const p = r[1]; if (!p) continue;
      const mine = p.v; // side to move is me
      if (mine >= myBase + 250 && mine >= 250) cands.push({ mv, fen2: g2.fen(), quick: mine });
    }
    cands.sort((a, b) => b.quick - a.quick);
    let kept = 0;
    for (const c of cands.slice(0, 5)) {
      if (kept >= 2) break;
      const r = await go(c.fen2, 16, 2); const a = r[1], b = r[2]; if (!a) continue;
      if (a.v < 250 || a.v < myBase + 220) continue;
      const gap = b ? a.v - b.v : 9999;
      if (gap < 150) continue; // must be a unique, clearly best answer
      const g3 = new Chess(c.fen2); const sans = [];
      for (const u of a.pv.slice(0, 5)) { let m; try { m = g3.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { m = null; } if (!m) break; sans.push(m.san); }
      out.push({ color: n.color, path: n.path, dev: c.mv.san, fen: c.fen2, sol: sans[0], uci: a.pv[0], pv: sans, score: a.v, base: myBase, gap: Math.min(gap, 9999), chapters: [...n.chapters] });
      kept++;
    }
    if (done % 20 === 0) console.error(done, '/', nodes.size, 'puzzles', out.length);
  }
  fs.writeFileSync('/home/user/app/puzzles.json', JSON.stringify(out));
  console.error('DONE', out.length);
  send('quit'); process.exit(0);
})();
