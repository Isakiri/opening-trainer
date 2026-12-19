// Fill in factual coach notes for moves that have no hand-written note (what the move does: develops, castles, captures, attacks, checks).
const fs = require('fs'); global.window = {}; require('/home/user/app/vendor/chess.global.js'); const { Chess } = window.ChessLib;
const file = process.argv[2] || '/home/user/app3/data.js';
const src = fs.readFileSync(file, 'utf8'); const DATA = JSON.parse(src.slice(src.indexOf('=') + 1).replace(/;\s*$/, ''));
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }; const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
function attackedBy(g, sq, color) { return g.attackers ? g.attackers(sq, color) : []; }
function threats(g, mv) {
  // enemy pieces the moved piece now attacks that are worth more or are not defended
  const out = [], press = []; const them = mv.color === 'w' ? 'b' : 'w';
  const board = g.board();
  for (const row of board) for (const s of row) {
    if (!s || s.color !== them || s.type === 'k') continue;
    const atk = attackedBy(g, s.square, mv.color); if (!atk.includes(mv.to)) continue;
    const def = attackedBy(g, s.square, them).length;
    if (VAL[s.type] > VAL[mv.piece] || def === 0) out.push(`${PN[s.type]} on ${s.square}`);
    else if (atk.length > def) press.push(`${s.square}`);
  }
  out.press = press; return out;
}
function battery(g, mv) {
  if (!'bqr'.includes(mv.piece)) return null;
  const dirs = [];
  if (mv.piece !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (mv.piece !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  const f0 = mv.to.charCodeAt(0) - 97, r0 = +mv.to[1] - 1;
  for (const [df, dr] of dirs) {
    let f = f0 + df, r = r0 + dr, front = null;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const sq = String.fromCharCode(97 + f) + (r + 1); const pc = g.get(sq);
      if (pc) {
        if (!front) { const diag = df && dr; if (pc.color === mv.color && (pc.type === 'q' || (diag ? pc.type === 'b' : pc.type === 'r'))) front = pc; else break; }
        else { if (pc.color !== mv.color && pc.type !== 'k') return `lines up behind your ${PN[front.type]}, aiming at ${sq}`; if (pc.color !== mv.color && pc.type === 'k') return `lines up behind your ${PN[front.type]}, aiming at the king`; break; }
      }
      f += df; r += dr;
    }
  }
  return null;
}
const isBack = (mv) => (mv.color === 'w' ? mv.from[1] === '1' : mv.from[1] === '8');
function noteFor(g0, mv, prev, ours, side, first) {
  const g = new Chess(g0.fen()); g.move(mv.san);
  const check = g.inCheck(); const thr = threats(g, mv); const P = PN[mv.piece];
  const opp = side === 'w' ? 'Black' : 'White';
  if (!ours) {
    if (mv.san.includes('#')) return null;
    if (mv.captured) return null;
    if (check) return `${opp} gives check. Deal with it first.`;
    if (thr.length) return `${opp} attacks your ${thr.join(' and ')}.`;
    return null;
  }
  let s;
  if (mv.flags.includes('k') || mv.flags.includes('q')) s = mv.flags.includes('k') ? 'Castle short. Your king is safe and the rook comes toward the center.' : 'Castle long. The king tucks away and the rook lands on the d-file.';
  else if (mv.captured) s = prev && prev.captured && prev.to === mv.to ? `Recapture on ${mv.to}.` : `Take the ${PN[mv.captured]} on ${mv.to}.`;
  else if ((mv.piece === 'n' || mv.piece === 'b') && isBack(mv)) s = `Develop the ${P} to ${mv.to}.`;
  else if (mv.piece === 'p') {
    const f = mv.to[0];
    if ((f === 'g' || f === 'b') && (mv.to[1] === '3' || mv.to[1] === '6')) s = `Make room to fianchetto the bishop on ${f === 'g' ? (side === 'w' ? 'g2' : 'g7') : (side === 'w' ? 'b2' : 'b7')}.`;
    else if ('cde'.includes(f)) s = `Fight for the center with ${mv.san}.`;
    else if ((f === 'h' || f === 'a') && Math.abs(+mv.to[1] - +mv.from[1]) === 1 && (mv.to[1] === '3' || mv.to[1] === '6')) {
      const t = mv.color === 'w' ? String.fromCharCode(f.charCodeAt(0) + (f === 'h' ? -1 : 1)) + '4' : String.fromCharCode(f.charCodeAt(0) + (f === 'h' ? -1 : 1)) + '5';
      s = `A useful little move: it keeps enemy pieces off ${t}${f === 'h' ? ' and gives your king some air' : ''}.`;
    } else s = `Gain space with ${mv.san}.`;
  } else if (mv.piece === 'r') s = `The rook moves to ${mv.to}, where it has more scope.`;
  else if (mv.piece === 'q') s = `The queen comes to ${mv.to}.`;
  else if (mv.piece === 'k') s = `The king steps to ${mv.to}.`;
  else { const back = mv.color === 'w' ? +mv.to[1] < +mv.from[1] : +mv.to[1] > +mv.from[1]; s = back ? `Drop the ${P} back to ${mv.to}.` : `Improve the ${P}: it goes to ${mv.to}.`; }
  if (check) s = 'Check! ' + s;
  if (thr.length && !mv.captured) s += ` It attacks the ${thr.join(' and ')}.`;
  else if (thr.press.length && !mv.captured) s += ` It adds pressure on ${thr.press.join(' and ')}.`;
  else { const bt = battery(g, mv); if (bt) s = s.replace(/\.$/, '') + ` and ${bt}.`; }
  return s;
}
let added = 0; const hand = new Set(); const fk = f => f.split(' ').slice(0, 4).join(' ');
for (const C of DATA.courses) for (const L of C.lines) { const g = new Chess(); for (const m of L.moves) { if (m[1]) hand.add(C.id + fk(g.fen()) + m[0]); g.move(m[0]); } }
for (const C of DATA.courses) for (const L of C.lines) {
  const g = new Chess(); let prev = null;
  L.moves.forEach((m, i) => {
    const ours = (i % 2 === 0) === (C.color === 'w');
    const g0 = new Chess(g.fen()); const mv = g.move(m[0]);
    if (!m[1] && !hand.has(C.id + fk(g0.fen()) + m[0])) { const n = noteFor(g0, mv, prev, ours, C.color); if (n) { m[1] = n; m[2] = 1; added++; } }
    prev = mv;
  });
}
fs.writeFileSync(file, 'window.DATA=' + JSON.stringify(DATA) + ';\n');
console.log('notes added', added);
