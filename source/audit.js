const fs = require('fs'); global.window = {}; require('/home/user/app/vendor/chess.global.js'); const { Chess } = window.ChessLib;
const cache = JSON.parse(fs.readFileSync('/home/user/research/evalcache.json')); const fkey = f => f.split(' ').slice(0, 4).join(' ');
const get = fen => { for (const d of [24, 22, 21, 20, 19, 18]) { const v = cache[fkey(fen) + '|' + d + '|1']; if (v) return v[0].cp; } return null; };
let n = 0, bad = 0;
for (const [file, side] of [['italian', 'w'], ['london', 'w'], ['jobava', 'w'], ['modern', 'b'], ['caro', 'b']]) {
  if (!fs.existsSync(`/home/user/research/${file}.final.txt`)) continue;
  for (const raw of fs.readFileSync(`/home/user/research/${file}.final.txt`, 'utf8').split('\n')) {
    if (!raw.includes(' | ')) continue; const [tier, name, body] = raw.split(' | ');
    const moves = body.replace(/\{[^}]*\}/g, '').trim().split(/\s+/); const g = new Chess();
    for (const san of moves) {
      const turn = g.turn(); const before = g.fen(); g.move(san);
      if (turn !== side) continue; n++;
      const a = get(before), b = get(g.fen()); if (a == null || b == null) { console.log('missing', name, san); continue; }
      const loss = a - (-b);
      if (loss > 50 && !(a > 500 && -b > 500)) { bad++; console.log(`${tier} ${name}: ${san} loses ${loss} (before ${a}, after ${-b})`); }
    }
  }
}
console.log('checked', n, 'moves, flagged', bad);
