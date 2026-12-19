/* Chess Tutor — the engine coach's eyes: positional features, and plain-language explanations built from Stockfish.
   No AI: every sentence comes from the engine's lines plus board facts we can check. */
'use strict';

/* ================= board features ================= */
const fileOf = s => FILES.indexOf(s[0]), rankOf = s => +s[1] - 1;
const CENTRE = ['d4', 'e4', 'd5', 'e5'];
function pieceList(g) { const out = []; for (const row of g.board()) for (const p of row) if (p) out.push(p); return out; }
function legalCount(g, color) {
  if (g.turn() === color) return g.moves().length;
  try { const t = new Chess(g.fen()); t.setTurn(color); return t.moves().length; } catch { return 0; }
}
function movesOfPiece(g, square) {
  const p = g.get(square); if (!p) return 0;
  try { const t = new Chess(g.fen()); if (t.turn() !== p.color) t.setTurn(p.color); return t.moves({ square }).length; } catch { return 0; }
}
function pawnInfo(g, color) {
  const mine = [], theirs = [];
  for (const p of pieceList(g)) if (p.type === 'p') (p.color === color ? mine : theirs).push(p.square);
  const files = new Map(); for (const s of mine) files.set(fileOf(s), (files.get(fileOf(s)) || 0) + 1);
  const dir = color === 'w' ? 1 : -1;
  const passed = [], isolated = [], doubled = [];
  for (const s of mine) {
    const f = fileOf(s), r = rankOf(s);
    const blockers = theirs.filter(t => Math.abs(fileOf(t) - f) <= 1 && (rankOf(t) - r) * dir > 0);
    if (!blockers.length) passed.push(s);
    if (!files.has(f - 1) && !files.has(f + 1)) isolated.push(s);
  }
  for (const [f, n] of files) if (n > 1) doubled.push(FILES[f]);
  let islands = 0, prev = false; for (let f = 0; f < 8; f++) { const has = files.has(f); if (has && !prev) islands++; prev = has; }
  return { squares: mine, passed, isolated, doubled, islands, files };
}
function kingSafety(g, color) {
  const k = pieceList(g).find(p => p.type === 'k' && p.color === color); if (!k) return { score: 0 };
  const f = fileOf(k.square), r = rankOf(k.square), dir = color === 'w' ? 1 : -1;
  const pawns = pieceList(g).filter(p => p.type === 'p' && p.color === color).map(p => p.square);
  let shield = 0, openNear = [];
  for (let df = -1; df <= 1; df++) {
    const ff = f + df; if (ff < 0 || ff > 7) continue;
    if (pawns.some(s => fileOf(s) === ff && (rankOf(s) - r) * dir > 0 && (rankOf(s) - r) * dir <= 2)) shield++;
    if (!pawns.some(s => fileOf(s) === ff)) openNear.push(FILES[ff]);
  }
  const zone = []; for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) { const ff = f + df, rr = r + dr; if (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) zone.push(sq(ff, rr)); }
  const attackers = new Set(); for (const z of zone) for (const a of attackersOf(g, z, opp(color))) { const p = g.get(a); if (p && p.type !== 'p' && p.type !== 'k') attackers.add(a); }
  const queensOn = pieceList(g).some(p => p.type === 'q' && p.color === opp(color));
  const homeRank = color === 'w' ? 0 : 7;
  const castled = r === homeRank && (f >= 6 || f <= 2);
  const inCentre = (f === 3 || f === 4) && Math.abs(r - homeRank) <= 1;
  const rights = g.fen().split(' ')[2]; const canCastle = color === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  const score = (castled ? 0 : inCentre && queensOn ? 2.5 : 1) + (3 - shield) * 0.8 + openNear.length * 0.9 + attackers.size * 0.9 * (queensOn ? 1 : 0.4);
  return { square: k.square, shield, openNear, attackers: [...attackers], castled, inCentre, canCastle, queensOn, score };
}
function development(g, color) {
  const home = color === 'w' ? { n: ['b1', 'g1'], b: ['c1', 'f1'] } : { n: ['b8', 'g8'], b: ['c8', 'f8'] };
  const out = [];
  for (const t of ['n', 'b']) for (const s of home[t]) { const p = g.get(s); if (p && p.type === t && p.color === color) out.push(s); }
  return out;
}
function rooksOnFiles(g, color) {
  const pawnsW = new Set(), pawnsB = new Set();
  for (const p of pieceList(g)) if (p.type === 'p') (p.color === 'w' ? pawnsW : pawnsB).add(fileOf(p.square));
  const mine = color === 'w' ? pawnsW : pawnsB, theirs = color === 'w' ? pawnsB : pawnsW;
  const open = [], half = [];
  for (const p of pieceList(g)) if (p.color === color && (p.type === 'r' || p.type === 'q')) { const f = fileOf(p.square); if (!mine.has(f)) (theirs.has(f) ? half : open).push(p); }
  const openFiles = []; for (let f = 0; f < 8; f++) if (!pawnsW.has(f) && !pawnsB.has(f)) openFiles.push(FILES[f]);
  return { open: open.filter(p => p.type === 'r'), half: half.filter(p => p.type === 'r'), openFiles };
}
function outposts(g, color) {
  const dir = color === 'w' ? 1 : -1; const out = [];
  const enemyPawns = pieceList(g).filter(p => p.type === 'p' && p.color === opp(color)).map(p => p.square);
  for (const p of pieceList(g)) {
    if (p.color !== color || (p.type !== 'n' && p.type !== 'b')) continue;
    const f = fileOf(p.square), r = rankOf(p.square);
    if ((color === 'w' && r < 3) || (color === 'b' && r > 4)) continue;
    const guarded = attackersOf(g, p.square, color).some(a => g.get(a).type === 'p');
    const chased = enemyPawns.some(t => Math.abs(fileOf(t) - f) === 1 && (rankOf(t) - r) * dir > 0);
    if (guarded && !chased) out.push(p);
  }
  return out;
}
function centreControl(g, color) { let n = 0; for (const s of CENTRE) { n += attackersOf(g, s, color).length; const p = g.get(s); if (p && p.color === color && p.type === 'p') n += 1.5; } return n; }
function badBishops(g, color) {
  const out = []; const pawns = pieceList(g).filter(p => p.type === 'p' && p.color === color).map(p => p.square);
  const shade = s => (fileOf(s) + rankOf(s)) % 2;
  for (const p of pieceList(g)) if (p.color === color && p.type === 'b') { const same = pawns.filter(s => shade(s) === shade(p.square)).length; if (same >= 4 && movesOfPiece(g, p.square) <= 3) out.push(p.square); }
  return out;
}
function features(fen) {
  const g = new Chess(fen); const F = { phase: phaseOf(fen), stm: g.turn() };
  for (const c of ['w', 'b']) {
    const counts = { p: 0, n: 0, b: 0, r: 0, q: 0 }; for (const p of pieceList(g)) if (p.color === c && p.type !== 'k') counts[p.type]++;
    const pieces = pieceList(g).filter(p => p.color === c && 'nbrq'.includes(p.type)).map(p => ({ ...p, mob: movesOfPiece(g, p.square) }));
    F[c] = { counts, points: counts.p + 3 * counts.n + 3 * counts.b + 5 * counts.r + 9 * counts.q, bishopPair: counts.b >= 2,
      pawns: pawnInfo(g, c), king: kingSafety(g, c), undeveloped: development(g, c), files: rooksOnFiles(g, c), outposts: outposts(g, c),
      centre: centreControl(g, c), mobility: legalCount(g, c), loose: hangingPieces(g, c), badBishops: badBishops(g, c), pieces };
  }
  return F;
}

/* ================= words ================= */
const PN = PNAME;
function motifPhrase(motifs) { const k = mainTheme(motifs || []); return k === 'positional' ? '' : ` (${HINT_PHRASE[k] || k})`; }
const PLURAL = { p: 'pawns', n: 'knights', b: 'bishops', r: 'rooks', q: 'queens' };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const list = a => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function pieceOn(g, s) { const p = g.get(s); return p ? `${PN[p.type]} on ${s}` : s; }
function materialText(F) {
  const d = {}; let any = false; for (const t of ['q', 'r', 'b', 'n', 'p']) { d[t] = F.w.counts[t] - F.b.counts[t]; if (d[t]) any = true; }
  if (!any) return null;
  const diff = F.w.points - F.b.points;
  const up = [], down = [];
  for (const t of ['q', 'r', 'b', 'n', 'p']) { const n = d[t]; if (n > 0) up.push(n === 1 ? `a ${PN[t]}` : `${n} ${PLURAL[t]}`); if (n < 0) down.push(-n === 1 ? `a ${PN[t]}` : `${-n} ${PLURAL[t]}`); }
  if (d.b + d.n === 0 && d.b && !d.q && !d.r && !d.p) return null;
  const side = up.length && !down.length ? 'White' : down.length && !up.length ? 'Black' : diff > 0 ? 'White' : diff < 0 ? 'Black' : null;
  if (!down.length) return { side: 'White', text: `White is ${up.join(' and ')} up`, diff };
  if (!up.length) return { side: 'Black', text: `Black is ${down.join(' and ')} up`, diff };
  if (diff < 0) return { side, text: `Black has ${list(down)} for ${list(up)} (${-diff} point${diff === -1 ? '' : 's'} more on paper)`, diff };
  return { side, text: `White has ${list(up)} for ${list(down)}${diff ? ` (${diff} point${diff === 1 ? '' : 's'} more on paper)` : ''}`, diff };
}
// reasons a side is better, strongest first: [{side, w, text}]
function positionalFactors(F) {
  const R = [];
  const add = (side, w, text) => R.push({ side, w, text });
  const mt = materialText(F); if (mt && mt.side) add(mt.side, 3 + Math.abs(mt.diff), mt.text);
  for (const c of ['w', 'b']) {
    const me = F[c], th = F[opp(c)], S_ = sideName(c), T_ = sideName(opp(c));
    // king safety
    const ks = th.king.score - me.king.score;
    if (ks >= 1.8 && F.phase !== 'endgame' && th.king.queensOn) {
      const k = th.king; const why = [];
      if (k.inCentre && !k.castled && k.queensOn) why.push(`${T_}'s king is still in the centre`);
      if (k.openNear.length) why.push(`the ${list(k.openNear.map(f => f + '-file'))} next to ${T_}'s king ${k.openNear.length > 1 ? 'are' : 'is'} open`);
      if (k.shield <= 1 && k.castled) why.push(`${T_}'s king has few pawns in front of it`);
      if (k.attackers.length >= 2) why.push(`${k.attackers.length} of ${S_}'s pieces already aim at the squares around it`);
      add(c, 2 + ks * 0.6, why.length ? `${cap(list(why))}, so ${S_} has the safer king` : `${S_}'s king is much safer`);
    }
    // development in the opening
    if (F.phase === 'opening') { const dd = th.undeveloped.length - me.undeveloped.length; if (dd >= 2) add(c, 1.5 + dd * 0.5, `${S_} is ahead in development: ${T_} still has ${list(th.undeveloped.map(s => pieceOn(new Chess(START), s).replace(/ on .*/, '') + ' on ' + s))} at home`); }
    // passed pawns
    const pp = me.pawns.passed.filter(s => !th.pawns.passed.length || true);
    if (pp.length > th.pawns.passed.length) {
      const adv = pp.map(s => ({ s, r: c === 'w' ? rankOf(s) + 1 : 8 - rankOf(s) })).sort((a, b) => b.r - a.r)[0];
      add(c, 1 + adv.r * 0.35 + (F.phase === 'endgame' ? 1.5 : 0), `${S_} has a passed pawn on ${adv.s}${adv.r >= 6 ? ', and it is close to queening' : ''}`);
    }
    // structure
    const weakT = th.pawns.isolated.length + th.pawns.doubled.length, weakM = me.pawns.isolated.length + me.pawns.doubled.length;
    if (weakT - weakM >= 2) { const bits = []; if (th.pawns.isolated.length) bits.push(`isolated pawn${th.pawns.isolated.length > 1 ? 's' : ''} on ${list(th.pawns.isolated)}`); if (th.pawns.doubled.length) bits.push(`doubled pawns on the ${list(th.pawns.doubled.map(f => f + '-file'))}`); add(c, 1.2 + (weakT - weakM) * 0.3, `${T_} has weak pawns (${list(bits)}) that ${S_} can attack`); }
    // activity
    const md = me.mobility - th.mobility;
    if (md >= 10 && me.mobility > th.mobility * 1.3) add(c, 1 + md / 12, `${S_}'s pieces are more active (${me.mobility} moves available against ${th.mobility})`);
    if (me.bishopPair && !th.bishopPair && F.phase !== 'opening') add(c, 0.9, `${S_} has the two bishops, which get stronger as the position opens`);
    if (me.files.open.length && !th.files.open.length) add(c, 0.9, `${S_}'s rook controls the open ${me.files.open[0].square[0]}-file`);
    if (me.outposts.length && !th.outposts.length) { const o = me.outposts[0]; add(c, 1, `${S_}'s ${PN[o.type]} on ${o.square} sits on an outpost: a pawn guards it and no enemy pawn can chase it away`); }
    if (th.badBishops.length && !me.badBishops.length) add(c, 0.8, `${T_}'s bishop on ${th.badBishops[0]} is hemmed in by its own pawns`);
    const cd = me.centre - th.centre; if (cd >= 4 && F.phase !== 'endgame') add(c, 0.7 + cd / 10, `${S_} controls more of the centre`);
    if (F.phase === 'endgame') {
      const kd = sq => Math.max(Math.abs(fileOf(sq) - 3.5), Math.abs(rankOf(sq) - 3.5));
      if (me.king.square && th.king.square && kd(th.king.square) - kd(me.king.square) >= 1.5) add(c, 1, `${S_}'s king is more active (in an endgame the king is a fighting piece)`);
    }
  }
  return R.sort((a, b) => b.w - a.w);
}

/* ================= what a move does ================= */
// Plain-language ideas behind one move (uci) from fen. pvRest: the engine line after it (uci), if known.
function moveIdeas(fen, uci, opts = {}) {
  const g0 = new Chess(fen); const me = g0.turn();
  const g = new Chess(fen); const m = safeMove(g, uciToObj(uci)); if (!m) return [];
  const I = [];
  const F0 = opts.F0 || features(fen), F1 = features(g.fen());
  if (m.san.includes('#')) return ['delivers checkmate'];
  if (m.flags.includes('k') || m.flags.includes('q')) I.push('castles: the king gets safe and the rooks are connected');
  if (m.captured) {
    const recapt = attackersOf(g, m.to, opp(me)).length;
    if (!recapt) I.push(`takes the ${PN[m.captured]} on ${m.to} for free`);
    else if (VAL[m.captured] > VAL[m.piece]) I.push(`takes the ${PN[m.captured]} with a cheaper piece, so it wins material even after the recapture`);
    else if (VAL[m.captured] === VAL[m.piece]) I.push(`trades ${m.piece === 'p' ? 'pawns' : PLURAL[m.piece]}`);
    else I.push(`captures on ${m.to}`);
  }
  if (m.promotion) I.push(`promotes to a ${PN[m.promotion]}`);
  if (m.san.includes('+')) I.push('gives check, so the reply is forced');
  // development
  if (F0.phase !== 'endgame' && (m.piece === 'n' || m.piece === 'b') && F0[me].undeveloped.includes(m.from)) I.push(`develops the ${PN[m.piece]}`);
  if (m.piece === 'p' && ['d', 'e'].includes(m.from[0]) && F0.phase === 'opening' && !m.captured) I.push('takes space in the centre');
  // pawn break: the pawn now attacks an enemy pawn
  if (m.piece === 'p' && !m.captured) { const tg = attackedBy(g, m.to).filter(t => t.type === 'p'); if (tg.length && F0.phase !== 'opening') I.push(`is a pawn break: it challenges the pawn on ${tg[0].square} to open the position`); }
  // passed pawns
  const pass0 = F0[me].pawns.passed, pass1 = F1[me].pawns.passed;
  if (pass1.length > pass0.length) I.push(`creates a passed pawn on ${pass1.find(s => !pass0.includes(s))}`);
  else if (m.piece === 'p' && pass0.includes(m.from)) I.push('pushes the passed pawn closer to queening');
  // rook files, outposts
  if (m.piece === 'r') { const f1 = F1[me].files; if (f1.open.some(p => p.square === m.to)) I.push(`puts the rook on the open ${m.to[0]}-file`); else if (f1.half.some(p => p.square === m.to)) I.push(`puts the rook on the half-open ${m.to[0]}-file`); }
  if ((m.piece === 'n' || m.piece === 'b') && F1[me].outposts.some(p => p.square === m.to)) I.push(`plants the ${PN[m.piece]} on an outpost on ${m.to}`);
  // activity
  if ('nbrq'.includes(m.piece)) { const before = movesOfPiece(g0, m.from), after = movesOfPiece(g, m.to); if (after - before >= 4 && !I.length) I.push(`activates the ${PN[m.piece]} (from ${before} to ${after} squares)`); }
  // king safety
  if (m.piece === 'p' && F0[me].king.castled && Math.abs(fileOf(m.from) - fileOf(F0[me].king.square)) <= 1 && !m.captured) {
    const homeRank = me === 'w' ? 1 : 6; if (rankOf(m.from) === homeRank && F0.phase !== 'opening') I.push('makes an escape square (luft) for the king, so there is no back-rank mate');
  }
  // new attacks on valuable or loose pieces
  const hit = attackedBy(g, m.to).filter(t => t.type !== 'p' && (t.type === 'k' ? false : (VAL[t.type] > VAL[m.piece] || !attackersOf(g, t.square, opp(me)).length)));
  if (hit.length && !m.san.includes('+')) I.push(`attacks the ${list(hit.slice(0, 2).map(t => `${PN[t.type]} on ${t.square}`))}`);
  // defends something that was loose
  const loose0 = F0[me].loose.map(x => x.square).filter(s => s !== m.from), loose1 = new Set(F1[me].loose.map(x => x.square));
  const saved = loose0.filter(s => !loose1.has(s) && g.get(s)); if (saved.length) I.push(`protects the ${pieceOn(g, saved[0])}`);
  if (F0[me].loose.some(x => x.square === m.from) && !loose1.has(m.to)) I.push(`moves the ${PN[m.piece]} out of danger`);
  // pins / forks in the line
  if (opts.line && opts.line.length) {
    const mt = detectMotifs(fen, opts.line, opts.finalCp);
    const k = mainTheme(mt.motifs.filter(x => x !== 'hanging piece' && x !== 'sacrifice' || x === 'sacrifice' && !m.captured));
    if (k !== 'positional' && k !== 'wins material' && !(k === 'mate' && m.san.includes('#'))) I.push(k === 'sacrifice' ? 'is a sacrifice that pays off later in the line' : `sets up ${HINT_PHRASE[k] || k}${mt.notes.length ? ' (' + mt.notes[0] + ')' : ''}`);
    if (mt.motifs.includes('wins material') && mt.materialGain >= 2 && opts.finalCp != null && (me === 'w' ? opts.finalCp : -opts.finalCp) >= 150 && !I.some(x => x.startsWith('takes'))) I.push(`wins material by force (about ${mt.materialGain} point${mt.materialGain === 1 ? '' : 's'})`);
  }
  return [...new Set(I)];
}
// the threat a move makes: what it would play next if the opponent did nothing
async function threatAfter(fenAfter, depth) {
  const g = new Chess(fenAfter); if (g.inCheck() || g.isGameOver()) return null;
  const t = new Chess(fenAfter); try { t.setTurn(opp(g.turn())); } catch { return null; } if (t.inCheck()) return null;
  const [base, ta] = [await analyse(fenAfter, { depth, multipv: 1 }), await analyse(t.fen(), { depth: Math.max(8, depth - 2), multipv: 1 })];
  if (!base || !ta || !base.lines[0] || !ta.lines[0]) return null;
  const mover = t.turn(); const swing = povWin(ta.lines[0].cp, mover) - povWin(base.lines[0].cp, mover);
  if (swing < 12 && !(isMateCp(ta.lines[0].cp) && (ta.lines[0].cp > 0) === (mover === 'w'))) return null;
  const mt = detectMotifs(t.fen(), ta.lines[0].pv, ta.lines[0].cp);
  return { san: ta.lines[0].san[0], line: sanLineText(t.fen(), ta.lines[0].san.slice(0, 3)), motifs: mt.motifs, notes: mt.notes, uci: ta.lines[0].pv[0], mate: isMateCp(ta.lines[0].cp) };
}

/* ================= lessons: the rule to remember ================= */
const LESSON = {
  'fork': 'Before every move, look for squares where one of your pieces would attack two things at once. Knights fork best; check the squares a knight jump away from the enemy king and queen.',
  'pin': 'A pinned piece can\'t move without exposing something bigger behind it. Line up your bishops and rooks with the enemy king or queen, and then attack the pinned piece again.',
  'skewer': 'A skewer is a pin in reverse: attack the big piece and win the one behind it when it moves.',
  'discovered attack': 'When one of your pieces stands between your rook, bishop or queen and a target, moving it can create two attacks at once.',
  'discovered check': 'A discovered check lets the moving piece go anywhere, even to a square where it can be taken, because the check must be answered first.',
  'hanging piece': 'Every move, ask: is anything undefended? Check your own pieces after the opponent moves, and theirs before you move.',
  'mate': 'Checks first: look at every check, even ones that give up material. A forced mate beats any amount of material.',
  'back-rank mate': 'A king behind its own unmoved pawns can be mated on the back rank. Give it an escape square (h3 or g3) before it becomes a problem.',
  'sacrifice': 'Material is a tool. If giving it up opens the king or wins it back with interest, calculate the line all the way through.',
  'promotion': 'Passed pawns must be pushed. Count the moves to queen for both sides before going for it.',
  'wins material': 'Count attackers and defenders on every piece that is attacked. If you have more attackers, you can usually win it.',
  'series of checks': 'Checks limit the opponent\'s choices. A line of checks is easy to calculate, so always look at it first.',
  'missed threat': 'Blunder check: after your opponent moves, ask "what does that move want to do?" before you think about your own plan.',
  'king': 'Keep your king safe before you attack: castle early, and don\'t push the pawns in front of it without a reason.',
  'development': 'In the opening, bring out a new piece with nearly every move, castle, and connect your rooks before you go hunting.',
  'passed pawn': 'Passed pawns must be pushed, and a rook belongs behind a passed pawn, yours or theirs.',
  'activity': 'Improve your worst piece. A piece with few squares is a piece that isn\'t playing.',
  'structure': 'Pawns can\'t move backwards. Each pawn move leaves squares behind it that you can never guard with pawns again.',
  'endgame king': 'In the endgame the king is a strong piece. Bring it to the centre early.',
};

/* ================= the coach's answers ================= */
// All answers return Markdown and may draw on the board through ctx.draw.
const lvl = () => SET.level || 'club'; // simple | club | detailed
function evalWords(cp, stm) {
  if (isMateCp(cp)) { const n = Math.ceil((3000 - Math.abs(cp)) / 2); return `${cp > 0 ? 'White' : 'Black'} has a forced mate in ${Math.max(1, n)}`; }
  const v = verdict(cp); const a = Math.abs(cp) / 100;
  const feel = a < 0.35 ? '' : a < 0.9 ? ', worth a little under a pawn' : a < 2 ? `, worth about ${a < 1.4 ? 'a pawn' : 'one and a half pawns'}` : a < 4.5 ? `, worth about ${a < 3.5 ? 'a piece' : 'a piece and a pawn'}` : ', enough to win with normal play';
  return lvl() === 'simple' ? v : `${v} (${fmtCp(cp)}${feel})`;
}
async function coachExplainPosition(ctx) {
  const fen = ctx.fen(); const g = new Chess(fen); const stm = g.turn();
  if (g.isCheckmate()) return `Checkmate. ${sideName(opp(stm))} has won.`;
  if (g.isStalemate()) return 'Stalemate: the side to move has no legal move and isn\'t in check, so it\'s a draw.';
  if (g.isDraw()) return 'The game is a draw.';
  const d = SET.depth + 4;
  const an = await analyse(fen, { depth: d, multipv: 3 }); if (!an || !an.lines.length) return engineDown();
  const best = an.lines[0]; const F = features(fen);
  const L = [`**${evalWords(best.cp, stm)}.** ${sideName(stm)} to move.`];
  const facs = positionalFactors(F);
  const better = Math.abs(best.cp) < 35 ? null : best.cp > 0 ? 'White' : 'Black';
  const forBetter = better ? facs.filter(f => f.side === better) : facs;
  const forOther = better ? facs.filter(f => f.side !== better) : [];
  const n = lvl() === 'simple' ? 1 : lvl() === 'detailed' ? 4 : 3;
  if (forBetter.length) {
    L.push(better ? `**Why ${better} is better:**` : '**The balance:**');
    for (const f of forBetter.slice(0, n)) L.push(`- ${cap(f.text)}.`);
  } else if (better) {
    const mt = detectMotifs(fen, best.pv, best.cp);
    L.push(`**Why:** it isn't about the structure; it's tactical. ${mt.motifs.length ? `The best line contains ${list(mt.motifs.map(k => HINT_PHRASE[k] || k))}.` : 'Look at the best line below.'}`);
  }
  const mateNow = isMateCp(best.cp) && (best.cp > 0) === (stm === 'w');
  if (forOther.length && lvl() !== 'simple' && !mateNow) L.push(`- On the other hand: ${forOther[0].text}.`);
  // what to do now
  const bestSan = best.san[0];
  const ideas = moveIdeas(fen, best.pv[0], { F0: F, line: best.pv, finalCp: best.cp });
  L.push(`**What ${sideName(stm)} should do:** ${moveLabel(plyOf(fen), bestSan)}${ideas.length ? ' — it ' + list(ideas.slice(0, 2)) : ''}.`);
  if (lvl() !== 'simple') L.push(`- Main line: ${sanLineText(fen, best.san.slice(0, 6))}.`);
  if (an.lines[1] && !mateNow && povWin(best.cp, stm) - povWin(an.lines[1].cp, stm) >= 15) L.push(`- It's the only good move: the next best, ${an.lines[1].san[0]}, is much worse (${fmtCp(an.lines[1].cp)}).`);
  const th = mateNow ? null : await opponentThreat(fen, d - 3);
  if (th) L.push(`**Watch out:** if ${sideName(stm)} does nothing, ${sideName(opp(stm))} plays ${th.san}${motifPhrase(th.motifs)}${th.notes[0] ? ': ' + th.notes[0] : ''}.`);
  ctx.draw([{ from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4), color: 'green' }].concat(th ? [{ from: th.uci.slice(0, 2), to: th.uci.slice(2, 4), color: 'red' }] : []), []);
  const topic = forBetter[0] ? topicOf(forBetter[0].text) : null;
  if (topic && lvl() !== 'detailed') L.push(`\n**Rule to remember:** ${LESSON[topic]}`);
  return L.join('\n');
}
function topicOf(text) {
  if (/king is still in the centre|safer king|king has few|open next to|aim at the squares/.test(text)) return 'king';
  if (/development/.test(text)) return 'development';
  if (/passed pawn/.test(text)) return 'passed pawn';
  if (/weak pawns|hemmed/.test(text)) return 'structure';
  if (/active|outpost|open .-file|two bishops/.test(text)) return 'activity';
  if (/king is more active/.test(text)) return 'endgame king';
  if (/up|for /.test(text)) return 'wins material';
  return null;
}
async function opponentThreat(fen, depth) {
  const g = new Chess(fen); if (g.inCheck()) return null;
  const t = new Chess(fen); try { t.setTurn(opp(g.turn())); } catch { return null; } if (t.inCheck()) return null;
  const base = await analyse(fen, { depth, multipv: 1 }), ta = await analyse(t.fen(), { depth: Math.max(8, depth - 1), multipv: 1 });
  if (!base || !ta || !base.lines[0] || !ta.lines[0]) return null;
  const them = t.turn(); const swing = povWin(ta.lines[0].cp, them) - povWin(base.lines[0].cp, them);
  const mates = isMateCp(ta.lines[0].cp) && (ta.lines[0].cp > 0) === (them === 'w');
  if (swing < 12 && !mates) return null;
  const mt = detectMotifs(t.fen(), ta.lines[0].pv, ta.lines[0].cp);
  return { san: ta.lines[0].san[0], uci: ta.lines[0].pv[0], line: sanLineText(t.fen(), ta.lines[0].san.slice(0, 3)), motifs: mt.motifs, notes: mt.notes, swing, mates };
}
async function coachThreats(ctx) {
  const fen = ctx.fen(); const g = new Chess(fen); const stm = g.turn(); const F = features(fen);
  if (g.isGameOver()) return coachExplainPosition(ctx);
  const L = []; const arrows = [], squares = [];
  if (g.inCheck()) L.push(`**${sideName(stm)} is in check** and must deal with that first.`);
  const th = await opponentThreat(fen, SET.depth + 1);
  if (th) { L.push(`**${sideName(opp(stm))} threatens ${th.san}${motifPhrase(th.motifs)}.** ${th.mates ? 'It leads to mate.' : ''}${th.notes[0] ? cap(th.notes[0]) + '.' : ''} The idea: ${th.line}.`); arrows.push({ from: th.uci.slice(0, 2), to: th.uci.slice(2, 4), color: 'red' }); }
  else if (!g.inCheck()) L.push(`**No serious threat from ${sideName(opp(stm))} right now.** You have time for your own plan.`);
  const mine = F[stm].loose, theirs = F[opp(stm)].loose;
  if (mine.length) { L.push(`- Your loose pieces: ${list(mine.map(x => `${PN[x.piece]} on ${x.square}${x.defended ? ' (attacked by something cheaper)' : ' (undefended)'}`))}.`); mine.forEach(x => squares.push({ square: x.square, color: 'red' })); }
  if (theirs.length) { L.push(`- Targets for you: ${list(theirs.map(x => `${PN[x.piece]} on ${x.square}`))} ${theirs.length > 1 ? 'are' : 'is'} loose.`); theirs.forEach(x => squares.push({ square: x.square, color: 'green' })); }
  const t = new Chess(fen); let oppChecks = []; try { if (!g.inCheck()) { t.setTurn(opp(stm)); oppChecks = t.moves().filter(s => s.includes('+') || s.includes('#')); } } catch {}
  if (oppChecks.length && lvl() !== 'simple') L.push(`- Checks ${sideName(opp(stm))} has: ${oppChecks.slice(0, 5).join(', ')}.`);
  const myChecks = g.moves().filter(s => s.includes('+') || s.includes('#')); const myCaps = g.moves({ verbose: true }).filter(m => m.captured).map(m => m.san);
  if (lvl() !== 'simple') L.push(`- Your forcing moves: ${myChecks.length ? 'checks ' + myChecks.slice(0, 5).join(', ') : 'no checks'}; ${myCaps.length ? 'captures ' + myCaps.slice(0, 6).join(', ') : 'no captures'}.`);
  ctx.draw(arrows, squares);
  L.push(`\n**Rule to remember:** ${LESSON['missed threat']}`);
  return L.join('\n');
}
async function coachPlan(ctx) {
  const fen = ctx.fen(); const g = new Chess(fen); const stm = g.turn(); const F = features(fen); const me = F[stm], th = F[opp(stm)];
  if (g.isGameOver()) return coachExplainPosition(ctx);
  const an = await analyse(fen, { depth: SET.depth + 4, multipv: 3 }); if (!an || !an.lines.length) return engineDown();
  const L = [`**A plan for ${sideName(stm)}** (${F.phase}, ${evalWords(an.lines[0].cp, stm).replace(/\s*\(.*\)/, '').toLowerCase()}):`];
  const steps = [];
  if (F.phase === 'opening') {
    if (me.undeveloped.length) steps.push(`Finish development: the ${list(me.undeveloped.map(s => pieceOn(g, s)))} ${me.undeveloped.length > 1 ? 'are' : 'is'} still at home.`);
    if (!me.king.castled && me.king.canCastle) steps.push('Castle soon, so your king is safe and your rooks connect.');
    if (me.centre < th.centre) steps.push('Fight for the centre: put a pawn or piece on d4, e4, d5 or e5, or attack those squares.');
  }
  if (F.phase !== 'opening') {
    if (th.king.score - me.king.score >= 1.8 && th.king.queensOn && F.phase === 'middlegame') steps.push(`Attack the king: ${sideName(opp(stm))}'s king is the weaker one${th.king.openNear.length ? `, with the ${list(th.king.openNear.map(f => f + '-file'))} open` : ''}. Bring more pieces towards it before you strike.`);
    if (me.king.score - th.king.score >= 1.8 && me.king.queensOn && F.phase !== 'endgame') steps.push('Safety first: your king is the weaker one. Trade attacking pieces (especially queens) and cover the open lines near it.');
    const weak = th.pawns.isolated.concat(th.pawns.passed.length ? [] : []).slice(0, 2);
    if (weak.length) steps.push(`Target the weak pawn${weak.length > 1 ? 's' : ''} on ${list(weak)}: pawns that no other pawn can defend. Attack ${weak.length > 1 ? 'them' : 'it'} with more pieces than can defend.`);
    if (me.pawns.passed.length) steps.push(`Use your passed pawn on ${me.pawns.passed[0]}: support it with pieces and push it when it's safe.`);
    if (th.pawns.passed.length) steps.push(`Blockade ${sideName(opp(stm))}'s passed pawn on ${th.pawns.passed[0]}: put a piece (ideally a knight) right in front of it.`);
    const freeFile = me.files.openFiles.find(f => !me.files.open.some(p => p.square[0] === f));
    if (freeFile && F.phase !== 'endgame' && me.counts.r) steps.push(`Take the open ${freeFile}-file with a rook.`);
    const worst = me.pieces.filter(p => p.type !== 'q').sort((a, b) => a.mob - b.mob)[0];
    if (worst && worst.mob <= 2) steps.push(`Improve your worst piece: the ${PN[worst.type]} on ${worst.square} has only ${worst.mob} move${worst.mob === 1 ? '' : 's'}. Find it a better square.`);
    if (F.phase === 'endgame') steps.push('Activate your king: walk it towards the centre or the pawns.');
    const matTxt = materialText(F); if (matTxt && matTxt.side === sideName(stm) && Math.abs(matTxt.diff) >= 2) steps.push('You are ahead in material: trade pieces (not pawns) to make the win simpler.');
    else if (matTxt && matTxt.side === sideName(opp(stm)) && Math.abs(matTxt.diff) >= 2) steps.push('You are behind in material: avoid trades and look for activity and counterplay.');
  }
  if (!steps.length) steps.push('Improve your pieces one at a time and wait for a target. There is no single plan the engine prefers.');
  const n = lvl() === 'simple' ? 1 : lvl() === 'detailed' ? 5 : 3;
  steps.slice(0, n).forEach((s, i) => L.push(`${i + 1}. ${s}`));
  // moves that carry the plan out, checked by the engine
  const cands = an.lines.slice(0, lvl() === 'simple' ? 1 : 3).map(l => { const ideas = moveIdeas(fen, l.pv[0], { F0: F, line: l.pv, finalCp: l.cp }); return `- **${l.san[0]}** (${fmtCp(l.cp)})${ideas.length ? ': ' + ideas.slice(0, 2).join('; ') : ''}`; });
  L.push(`\n**Moves that do it, checked by Stockfish:**`, ...cands);
  ctx.draw(an.lines.slice(0, 2).map((l, i) => ({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), color: i ? 'blue' : 'green' })), []);
  return L.join('\n');
}
async function coachBestMove(ctx) {
  const fen = ctx.fen(); const g = new Chess(fen); const stm = g.turn(); if (g.isGameOver()) return coachExplainPosition(ctx);
  const an = await analyse(fen, { depth: SET.depth + 5, multipv: 3 }); if (!an || !an.lines.length) return engineDown();
  const best = an.lines[0]; const F = features(fen);
  const ideas = moveIdeas(fen, best.pv[0], { F0: F, line: best.pv, finalCp: best.cp });
  const g2 = new Chess(fen); safeMove(g2, uciToObj(best.pv[0]));
  const th = await threatAfter(g2.fen(), SET.depth + 1);
  const L = [`**Best: ${moveLabel(plyOf(fen), best.san[0])}** (${fmtCp(best.cp)}).`];
  if (ideas.length) L.push(`**Why it works:**`, ...ideas.slice(0, lvl() === 'simple' ? 1 : 4).map(x => `- It ${x}.`));
  if (th && !best.san[0].includes('#')) L.push(`- It threatens ${th.san}${motifPhrase(th.motifs)}.`);
  if (best.san[1]) L.push(`**The likely reply** is ${sanLineText(new Chess(g2.fen()).fen(), [best.san[1]])}, and the line goes ${sanLineText(fen, best.san.slice(0, 6))}.`);
  if (lvl() !== 'simple') for (const l of an.lines.slice(1)) { const loss = Math.round(povWin(best.cp, stm) - povWin(l.cp, stm)); L.push(`- ${l.san[0]} ${loss < 4 ? 'is about as good' : `is weaker (${fmtCp(l.cp)})`}${loss >= 4 ? `: after ${sanLineText(fen, l.san.slice(0, 3))} ${sideName(opp(stm))} is better off` : ''}.`); }
  ctx.draw([{ from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4), color: 'green' }].concat(th ? [{ from: th.uci.slice(0, 2), to: th.uci.slice(2, 4), color: 'yellow' }] : []), []);
  const mt = detectMotifs(fen, best.pv, best.cp); const th_ = mainTheme(mt.motifs);
  if (th_ !== 'positional' && LESSON[th_]) L.push(`\n**Rule to remember:** ${LESSON[th_]}`);
  return L.join('\n');
}
// judge a move that was played: { fenBefore, san or uci, ply }
async function coachJudge(ctx, mv) {
  if (!mv) return 'Make a move on the board first, then ask me to judge it.';
  const fenB = mv.fenBefore; const stm = new Chess(fenB).turn();
  const g = new Chess(fenB); const m = safeMove(g, mv.san); if (!m) return 'I couldn\'t replay that move.';
  const uci = m.from + m.to + (m.promotion || '');
  const d = SET.depth + 4;
  const before = await analyse(fenB, { depth: d, multipv: 2 }); if (!before || !before.lines.length) return engineDown();
  const best = before.lines[0];
  let afterCp, reply = null;
  if (g.isCheckmate()) afterCp = stm === 'w' ? 2999 : -2999; else if (g.isDraw()) afterCp = 0;
  else { const a = await analyse(g.fen(), { depth: d - 1, multipv: 1 }); if (!a || !a.lines[0]) return engineDown(); afterCp = a.lines[0].cp; reply = a.lines[0]; }
  const drop = Math.max(0, povWin(best.cp, stm) - povWin(afterCp, stm));
  const isBest = best.pv[0] === uci || drop < 2; const grade = isBest ? 'best' : gradeLoss(drop);
  const label = moveLabel(mv.ply != null ? mv.ply : plyOf(fenB), m.san);
  const F0 = features(fenB);
  const L = [];
  const gw = { best: 'the best move', ok: 'a good move', inaccuracy: 'an inaccuracy', mistake: 'a mistake', blunder: 'a blunder' }[grade];
  L.push(`**${label} is ${gw}**${lvl() === 'simple' ? '.' : ` (${fmtCp(afterCp)}${grade !== 'best' && grade !== 'ok' ? `, it lost ${Math.round(drop)}% of the winning chances` : ''}).`}`);
  const myIdeas = moveIdeas(fenB, uci, { F0, line: [uci].concat(reply ? reply.pv : []), finalCp: afterCp });
  if (grade === 'best' || grade === 'ok') {
    if (myIdeas.length) L.push(`It ${list(myIdeas.slice(0, 3))}.`);
    if (grade === 'ok' && best.pv[0] !== uci) L.push(`- The engine slightly prefers ${best.san[0]}${(() => { const bi = moveIdeas(fenB, best.pv[0], { F0, line: best.pv, finalCp: best.cp }); return bi.length ? ', which ' + bi[0] : ''; })()}.`);
    ctx.draw([{ from: m.from, to: m.to, color: 'green' }], []);
    return L.join('\n');
  }
  // what went wrong
  const why = [];
  if (reply && reply.pv.length) {
    const rmt = detectMotifs(g.fen(), reply.pv, reply.cp);
    const loose1 = hangingPieces(g, stm).filter(x => !F0[stm].loose.some(y => y.square === x.square) || x.square === m.to);
    if (isMateCp(reply.cp) && (reply.cp > 0) !== (stm === 'w')) why.push(`it allows mate: ${sanLineText(g.fen(), reply.san.slice(0, 5))}`);
    else if (loose1.length) why.push(`it leaves the ${list(loose1.slice(0, 2).map(x => `${PN[x.piece]} on ${x.square}`))} ${loose1.length > 1 ? 'loose' : 'hanging'}, and ${sideName(opp(stm))} answers ${reply.san[0]}`);
    else if (rmt.motifs.length) why.push(`it walks into ${list(rmt.motifs.filter(k => k !== 'series of checks').map(k => HINT_PHRASE[k] || k))}: ${sanLineText(g.fen(), reply.san.slice(0, 4))}${rmt.notes[0] ? ` (${rmt.notes[0]})` : ''}`);
    else why.push(`${sideName(opp(stm))} answers ${sanLineText(g.fen(), reply.san.slice(0, 4))}, and is better off`);
  }
  const thB = await opponentThreat(fenB, d - 3);
  if (thB) { const tg = new Chess(g.fen()); const still = safeMove(tg, thB.san); if (still && reply && reply.san[0] === thB.san) why.push(`it ignores the threat ${thB.san} that was already on the board`); }
  const bestIdeas = moveIdeas(fenB, best.pv[0], { F0, line: best.pv, finalCp: best.cp });
  L.push(`**The problem:** ${why.length ? why.join('; ') : 'it lets the advantage slip'}.`);
  L.push(`**Better was ${moveLabel(plyOf(fenB), best.san[0])}**${bestIdeas.length ? ': it ' + list(bestIdeas.slice(0, 2)) : ''}. Line: ${sanLineText(fenB, best.san.slice(0, 5))}.`);
  ctx.draw([{ from: m.from, to: m.to, color: 'red' }, { from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4), color: 'green' }].concat(reply && reply.pv[0] ? [] : []), []);
  const bm = detectMotifs(fenB, best.pv, best.cp); const topic = thB && why.some(w => w.includes('ignores')) ? 'missed threat' : mainTheme(bm.motifs) !== 'positional' ? mainTheme(bm.motifs) : (reply ? mainTheme(detectMotifs(g.fen(), reply.pv, reply.cp).motifs) : null);
  if (mv.causes && mv.causes.length) L.push(`**Why it happened:** ${mv.causes.map(c => CAUSE_NICE[c]).join(', ').toLowerCase()}. ${CAUSE_TIP[mv.causes[0]]}`);
  else if (topic && LESSON[topic]) L.push(`\n**Rule to remember:** ${LESSON[topic]}`);
  return L.join('\n');
}
// a candidate the student asks about ("what about Nf3?")
async function coachCandidate(ctx, san) {
  const fen = ctx.fen(); const g = new Chess(fen); const m = safeMove(g, san); if (!m) return `${san} isn't a legal move here.`;
  const r = await coachJudge(ctx, { fenBefore: fen, san: m.san, ply: plyOf(fen) });
  return r.replace(/^\*\*(\d+\.+\S+) is /, '**$1 would be ');
}
// hint ladder: level 1 theme, 2 piece, 3 target square, 4 the move
async function coachHint(ctx, level) {
  const fen = ctx.fen(); const g = new Chess(fen); if (g.isGameOver()) return 'The game is over.';
  const an = await analyse(fen, { depth: SET.depth + 4, multipv: 2 }); if (!an || !an.lines.length) return engineDown();
  const best = an.lines[0]; const u = best.pv[0]; const mt = detectMotifs(fen, best.pv, best.cp); const th = mainTheme(mt.motifs);
  const ideas = moveIdeas(fen, u, { line: best.pv, finalCp: best.cp });
  if (level <= 1) { ctx.draw([], []); return th !== 'positional' ? `**Hint 1:** there is ${HINT_PHRASE[th] || th} here. Look at checks, captures and threats first.` : `**Hint 1:** no tactic this time. Think about ${ideaTopic(ideas[0])}.`; }
  if (level === 2) { ctx.draw([], [{ square: u.slice(0, 2), color: 'yellow' }]); return `**Hint 2:** move the ${pieceOn(g, u.slice(0, 2))}.`; }
  if (level === 3) { ctx.draw([], [{ square: u.slice(0, 2), color: 'yellow' }, { square: u.slice(2, 4), color: 'green' }]); return `**Hint 3:** it goes to ${u.slice(2, 4)}.`; }
  ctx.draw([{ from: u.slice(0, 2), to: u.slice(2, 4), color: 'green' }], []);
  return `**The move:** ${moveLabel(plyOf(fen), best.san[0])}${ideas.length ? ' — it ' + list(ideas.slice(0, 2)) : ''}. Line: ${sanLineText(fen, best.san.slice(0, 5))}.`;
}
function ideaTopic(idea) {
  if (!idea) return 'which of your pieces is doing the least, and where it would do more';
  const map = [[/^castles/, 'your king\'s safety'], [/^develops/, 'development: which piece isn\'t playing yet?'], [/^takes|^captures|^trades/, 'what you can capture'], [/passed pawn/, 'your passed pawn'], [/open|half-open/, 'the open files'], [/pawn break/, 'a pawn break to open lines'], [/^attacks/, 'which enemy piece you can attack'], [/protects|out of danger/, 'which of your pieces is in danger'], [/outpost/, 'a strong square for a piece'], [/centre/, 'the centre'], [/luft/, 'your back rank'], [/activates/, 'your least active piece']];
  for (const [re, t] of map) if (re.test(idea)) return t;
  return 'your least active piece';
}
function engineDown() { return Engine.failed ? 'Stockfish isn\'t available in this browser, so I can\'t check the position.' : 'Stockfish is still starting. Try again in a moment.'; }
// takeaways for a reviewed game
function gameTakeaways(gm) {
  const mi = moveInfo(gm) || []; const causes = {}, motifs = {};
  for (const x of mi) if (x.mine && x.causes) { for (const c of x.causes) causes[c] = (causes[c] || 0) + 1; for (const k of x.bestMotifs || []) motifs[k] = (motifs[k] || 0) + 1; }
  const top = Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const tm = Object.entries(motifs).sort((a, b) => b[1] - a[1])[0];
  const s = gm.sum && gm.sum[gm.me];
  const good = mi.filter(x => x.mine && x.grade === 'best').length, all = mi.filter(x => x.mine).length;
  return `**Your takeaways from this game**${s ? ` (accuracy ${s.acc}%)` : ''}:\n` +
    (top.length ? top.map(([c, n]) => `- **${CAUSE_NICE[c]}** (${n}×): ${CAUSE_TIP[c]}`).join('\n') : '- No serious mistakes. Keep doing what you did: safe moves and no loose pieces.') +
    (tm ? `\n- **Pattern to drill:** you missed ${HINT_PHRASE[tm[0]] || tm[0]} ${tm[1] > 1 ? tm[1] + ' times' : 'once'}. ${LESSON[tm[0]] || ''}` : '') +
    `\n\n**What went well:** ${good} of your ${all} moves matched Stockfish's first choice. Reviewing your own games is the habit that improves players fastest.`;
}
