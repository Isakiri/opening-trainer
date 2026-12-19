/* Chess Tutor — training: hub, puzzles, ghost puzzles, tactic or not, sparring partner. */
'use strict';

VIEWS.train = () => {
  const main = $('#main'); const gp = gamePuzzles();
  const mine = gp.filter(p => p.src === 'mine').length, pun = gp.filter(p => p.src === 'punish').length;
  const card = (icon, title, desc, meta, fn) => h('button', { class: 'card tcard', onclick: fn }, h('div', { class: 'ticon' }, icon), h('h3', {}, title), h('p', {}, desc), h('small', { class: 'muted' }, meta));
  main.append(h('h1', {}, 'Train'), h('p', { class: 'lead' }, 'Everything here is built from your own games where possible. Find the move yourself first: that\'s where the learning happens.'),
    h('div', { class: 'tgrid' },
      card('🧩', 'Puzzles from your games', 'The positions where you went wrong. Find what you missed.', mine ? `${mine} from your mistakes` : `${STARTER.length} starter puzzles until your games are analysed`, () => go('puzzles', { src: 'mine' })),
      card('⚔️', 'Punish the mistake', 'Your opponents\' blunders. Did you take the gift?', pun ? `${pun} positions` : 'Appears once games are analysed', () => go('puzzles', { src: 'punish' })),
      card('👻', 'Ghost puzzles', 'The board stays two moves behind. Picture the position, then find the tactic.', `${S.ghost.ok}/${S.ghost.n} solved`, () => go('ghost')),
      card('❓', 'Tactic or not?', 'In a real game nobody says "puzzle". Decide if there\'s a tactic, then play the move.', `${S.ton.ok}/${S.ton.n} right`, () => go('ton')),
      card('♟', 'Sparring partner', 'Kit plays human-like moves at your level, in the style you pick. Practise an opening or a position from your games.', `${S.spar.played} games played`, () => go('spar')),
      card('💬', 'Ask the coach', 'Any position: live Stockfish lines, and a coach that explains them in words.', 'Analysis board', () => go('coach')),
      h('a', { class: 'card tcard', href: OPENINGS_URL, target: '_blank', rel: 'noopener' }, h('div', { class: 'ticon' }, '📖'), h('h3', {}, 'Openings'), h('p', {}, 'Your repertoire trainer: learn and review your lines with spaced repetition.'), h('small', { class: 'muted' }, 'Opens the Opening Trainer'))),
    themeTable());
};
function themeTable() {
  const rows = Object.entries(S.themes).filter(([, v]) => v.ok + v.fail >= 1).sort((a, b) => (a[1].ok / (a[1].ok + a[1].fail)) - (b[1].ok / (b[1].ok + b[1].fail)));
  if (!rows.length) return null;
  return h('div', {}, h('h2', {}, 'By theme'), h('div', { class: 'card' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Theme'), h('th', {}, 'Solved'), h('th', {}, ''))),
    h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('td', {}, MOTIF_NICE[k] || (k === 'positional' ? 'Quiet / positional' : k)), h('td', { class: 'n' }, `${v.ok}/${v.ok + v.fail}`), h('td', {}, h('div', { class: 'minibar' }, h('i', { style: `width:${pct(v.ok, v.ok + v.fail)}%` })))))))));
}
// shared layout for training screens
function trainLayout(title, sub) {
  const main = $('#main'); const left = h('div', { class: 'lcol' }), right = h('div', { class: 'rcol' });
  main.append(h('div', { class: 'rhead' }, h('button', { class: 'back', onclick: () => go('train') }, '← Train'), h('div', {}, h('h2', {}, title), sub ? h('small', { class: 'muted' }, sub) : null)), h('div', { class: 'split' }, left, right));
  const panel = h('div', { class: 'card tpanel' }); right.append(panel);
  return { left, right, panel };
}
function boardCtx(board, getFen, where) { return { where, fen: getFen, draw: (a, s) => board.draw(a, s), showLine: (f, l, lab) => board.preview(f, l, lab, true), preview: (f, l, lab, pin) => board.preview(f, l, lab, pin), hoverSquare: (s, on) => board.hoverSquare(s, on) }; }

/* ================= Puzzles ================= */
VIEWS.puzzles = ({ src = 'mine' } = {}) => {
  const L = trainLayout(src === 'punish' ? 'Punish the mistake' : 'Puzzles from your games', src === 'punish' ? 'Your opponent just blundered. Find the move that wins.' : 'Positions where you went wrong. Find the better move.');
  let list = nextPuzzles(src), i = 0, p = null, state = null, coach = null;
  if (!list.length && src === 'punish') list = nextPuzzles('mine');
  const board = Board(L.left, { onMove: (o, d) => onMove(o, d) });
  board.line = () => p && S.games[p.gameId] ? { start: S.games[p.gameId].start || START, sans: S.games[p.gameId].sans } : null;
  const ctx = boardCtx(board, () => state ? state.fen : START, 'a puzzle from the student\'s own games');
  const tabs = h('div', { class: 'seg' }, [['mine', 'From my mistakes'], ['punish', 'Punish'], ['starter', 'Starter set']].map(([k, l]) => h('button', { class: k === src ? 'on' : '', onclick: () => go('puzzles', { src: k }) }, l)));
  const msg = h('div', { class: 'pmsg' }); const acts = h('div', { class: 'row' }); const score = h('div', { class: 'muted small' });
  L.panel.append(tabs, msg, acts, score);
  const coachHost = h('div'); L.right.append(coachHost);
  let solvedNow = 0, tried = 0;
  function next() {
    if (i >= list.length) { list = nextPuzzles(src === 'starter' ? 'starter' : src); i = 0; if (!list.length) { msg.innerHTML = ''; msg.append(h('b', {}, 'You\'ve done every puzzle that\'s due. '), 'Import or play more games for new ones, or come back tomorrow for reviews.'); acts.innerHTML = ''; return; } }
    p = list[i++]; const g = new Chess(p.fen); const me = g.turn();
    state = { fen: p.fen, me, step: 0, line: p.pv.slice(), fails: 0, hints: 0, done: false };
    board.orient(me); board.restore(true); board.clearDraw(); board.set(p.fen, null, me); board.setEval(null);
    msg.innerHTML = '';
    msg.append(h('b', {}, `${sideName(me)} to move. `), p.src === 'mine' ? `From your game against ${p.opp} (${p.date}). You played ${p.played}. Find better.` : p.src === 'punish' ? `From your game against ${p.opp}. They just blundered${p.missed ? ', and in the game you missed it' : ''}. Punish it.` : 'Find the best move.');
    acts.innerHTML = ''; acts.append(Btn('Hint', hint, 'sm'), Btn('Show answer', reveal, 'sm'), Btn('Skip', next, 'sm ghost'));
    coachHost.innerHTML = ''; coach = null;
    score.textContent = `This session: ${solvedNow}/${tried} solved first try`;
  }
  async function onMove(o, d) {
    if (!state || state.done) return;
    const g = new Chess(state.fen); const pc = g.get(o); const promo = pc && pc.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
    const m = safeMove(g, { from: o, to: d, promotion: promo }); if (!m) return;
    const uci = m.from + m.to + (m.promotion || '');
    let ok = uci === state.line[0];
    if (!ok) { // accept any move that's just as good
      const r = await evaluateMoves(state.fen, [m.san], SET.depth + 2); const lost = parseFloat(r.moves[0].win_chance_lost); ok = lost < 3 || /mate/i.test(r.moves[0].score) && r.moves[0].score.startsWith(state.me === 'w' ? '+M' : '-M');
      if (!ok) {
        beep('bad'); state.fails++; if (state.fails === 1 && state.step === 0) { tried++; recordPuzzle(p, false); }
        const rep = r.moves[0].best_reply_line; msg.innerHTML = '';
        msg.append(h('b', { class: 'badc' }, `✗ ${m.san} doesn't work. `), rep ? `They answer ${rep}. ` : '', 'Learn from it: what did that reply exploit? Try again.');
        board.set(g.fen(), [m.from, m.to], null);
        const ru = rep && a2u(g.fen(), [rep.replace(/^\d+\.+\s?/, '').split(' ')[0]])[0];
        if (ru) board.draw([{ from: ru.slice(0, 2), to: ru.slice(2, 4), color: 'red' }], []);
        setTimeout(() => { if (state && !state.done) { board.clearDraw(); board.set(state.fen, null, state.me); } }, 1600);
        return;
      }
      state.line = [uci].concat((await analyse(g.fen(), { depth: SET.depth, multipv: 1 }) || { lines: [{ pv: [] }] }).lines[0].pv);
    }
    beep('good'); board.set(g.fen(), [m.from, m.to], null);
    // play the opponent's reply and continue if the line is still forcing
    const reply = state.line[1], nextMine = state.line[2];
    if (reply && nextMine && state.step < 2 && (m.san.includes('+') || m.captured || /x|\+/.test(uciLineToSan(g.fen(), [reply])[0] || ''))) {
      const g2 = new Chess(g.fen()); const r = safeMove(g2, uciToObj(reply));
      if (r) { state.fen = g2.fen(); state.line = state.line.slice(2); state.step++; setTimeout(() => { board.set(g2.fen(), [r.from, r.to], state.me); }, 450); msg.innerHTML = ''; msg.append(h('b', { class: 'okc' }, `✓ ${m.san}! `), `They reply ${r.san}. Keep going.`); return; }
    }
    solved(g.fen(), m.san);
  }
  function solved(fen, san) {
    state.done = true; if (!state.fails && !state.hints) { tried++; solvedNow++; recordPuzzle(p, true); } else if (!state.fails) { tried++; recordPuzzle(p, false); }
    planTick(src === 'punish' ? 'punish' : 'puzzles'); logActivity('puzzles', 0);
    const th = p.motifs && p.motifs.length ? p.motifs.map(x => MOTIF_NICE[x] || x).join(', ') : null;
    msg.innerHTML = ''; msg.append(h('b', { class: 'okc' }, `✓ Solved with ${san}. `), th ? `Theme: ${th}. ` : '', p.src === 'mine' ? 'Next time this pattern comes up in a game, you\'ll know it.' : '');
    acts.innerHTML = ''; acts.append(Btn('Next puzzle', next, 'pri sm'), Btn('Why does it work?', () => openCoach(`Why does ${san} work in this puzzle? What's the pattern I should remember?`), 'sm'), p.gameId && S.games[p.gameId] ? Btn('See the game', () => go('review', { id: p.gameId }), 'sm ghost') : '');
    score.textContent = `This session: ${solvedNow}/${tried} solved first try`;
  }
  function openCoach(q) {
    const fen0 = p.fen; const c2 = { ...ctx, fen: () => fen0, fenAtPly: pl => plyOf(fen0) === pl ? fen0 : null };
    coachHost.innerHTML = ''; coach = CoachPanel(c2); coachHost.append(coach.el); if (q) coach.send(q, 'pos');
  }
  function hint() {
    if (!state || state.done) return; state.hints++;
    const u = state.line[0];
    if (state.hints === 1) { const t = mainTheme(p.motifs || []); msg.lastChild && msg.append(h('div', { class: 'small' }, t !== 'positional' ? `Hint: look for ${HINT_PHRASE[t] || t}.` : 'Hint: start with checks, captures and threats.')); }
    else if (state.hints === 2) { board.draw([], [{ square: u.slice(0, 2), color: 'yellow' }]); msg.append(h('div', { class: 'small' }, `Hint: the piece on ${u.slice(0, 2)}.`)); }
    else reveal();
  }
  function reveal() {
    if (!state || state.done) return; const u = state.line[0];
    if (!state.fails && !state.hints) { tried++; recordPuzzle(p, false); }
    state.done = true; board.draw([{ from: u.slice(0, 2), to: u.slice(2, 4), color: 'green' }], []);
    const line = sanLineText(state.fen, uciLineToSan(state.fen, state.line, 5));
    msg.innerHTML = ''; msg.append(h('b', {}, 'The answer: '), line, '. It\'ll come back for review soon.');
    acts.innerHTML = ''; acts.append(Btn('Next puzzle', next, 'pri sm'), Btn('Explain it to me', () => openCoach('Explain the solution to this puzzle and the pattern behind it.'), 'sm'));
  }
  next();
  return () => { board.destroy(); coach && coach.stop(); };
};

/* ================= Ghost puzzles ================= */
VIEWS.ghost = () => {
  const L = trainLayout('Ghost puzzles', 'The board stays two moves behind. Picture the position after the ghost moves, then find the best move.');
  const pool = shuffle(allPuzzles().filter(p => p.prevFen && p.prevSans && p.prevSans.length === 2));
  let i = 0, p = null, st = null;
  const board = Board(L.left, {});
  const picker = SquarePicker(board, (f, t) => pick(f, t));
  const msg = h('div', { class: 'pmsg' }), ghost = h('div', { class: 'ghostmoves' }), acts = h('div', { class: 'row' });
  const typed = h('input', { placeholder: 'or type the move, e.g. Nxe5', 'aria-label': 'Type your move', onkeydown: e => { if (e.key === 'Enter') { const g = new Chess(p.fen); const m = safeMove(g, typed.value.trim()); if (m) pick(m.from, m.to); else toast('That isn\'t a legal move in the ghost position.'); } } });
  L.panel.append(msg, ghost, h('p', { class: 'muted small' }, 'Tap the square the piece will be on, then the square it goes to.'), typed, acts);
  if (!pool.length) { msg.textContent = 'No ghost puzzles yet. Import and analyse some games first.'; return () => board.destroy(); }
  function next() {
    p = pool[i++ % pool.length]; const g = new Chess(p.fen); st = { me: g.turn(), done: false, tries: 0 };
    board.orient(st.me); board.clearDraw(); board.set(p.prevFen, null, null); board.setEval(null); picker.reset();
    const sans = p.prevSans; const pl = plyOf(p.prevFen);
    msg.innerHTML = ''; msg.append(h('b', {}, `${sideName(st.me)} to move after these two moves:`));
    ghost.innerHTML = ''; ghost.append(h('span', { class: 'gm' }, sanLineText(p.prevFen, sans)));
    void pl; typed.value = '';
    acts.innerHTML = ''; acts.append(Btn('Replay the ghost moves', replay, 'sm'), Btn('Show answer', reveal, 'sm'), Btn('Skip', next, 'sm ghost'));
  }
  function replay() { const g = new Chess(p.prevFen); const m1 = safeMove(g, p.prevSans[0]); const f1 = g.fen(); const m2 = safeMove(g, p.prevSans[1]); board.set(f1, [m1.from, m1.to], null); setTimeout(() => board.set(g.fen(), [m2.from, m2.to], null), 700); setTimeout(() => { if (!st.done) board.set(p.prevFen, null, null); }, 2400); }
  async function pick(f, t) {
    if (!st || st.done) return;
    const g = new Chess(p.fen); const pc = g.get(f); const m = safeMove(g, { from: f, to: t, promotion: pc && pc.type === 'p' && (t[1] === '8' || t[1] === '1') ? 'q' : undefined });
    if (!m) { msg.append(h('div', { class: 'small badc' }, `${f}–${t} isn't a legal move in the ghost position. Picture it again.`)); return; }
    let ok = m.from + m.to === p.sol.slice(0, 4);
    if (!ok) { const r = await evaluateMoves(p.fen, [m.san], SET.depth + 1); ok = parseFloat(r.moves[0].win_chance_lost) < 3; }
    st.tries++;
    if (ok) { st.done = true; beep('good'); S.ghost.n++; if (st.tries === 1) S.ghost.ok++; recordPuzzle(p, st.tries === 1, 'ghost'); planTick('ghost'); board.set(g.fen(), [m.from, m.to], null); msg.innerHTML = ''; msg.append(h('b', { class: 'okc' }, `✓ ${m.san}! `), 'You saw it without seeing it. ', h('span', { class: 'muted' }, sanLineText(p.fen, uciLineToSan(p.fen, p.pv, 5)))); acts.innerHTML = ''; acts.append(Btn('Next', next, 'pri sm')); }
    else { beep('bad'); msg.append(h('div', { class: 'small badc' }, `✗ ${m.san} isn't it. Replay the ghost moves in your head and look again.`)); if (st.tries >= 3) reveal(); }
  }
  function reveal() { if (st.done) return; st.done = true; S.ghost.n++; recordPuzzle(p, false, 'ghost'); const g = new Chess(p.fen); board.set(p.fen, null, null); board.draw([{ from: p.sol.slice(0, 2), to: p.sol.slice(2, 4), color: 'green' }], []); msg.innerHTML = ''; msg.append(h('b', {}, 'Here\'s the real position. '), 'The answer: ', sanLineText(p.fen, uciLineToSan(p.fen, p.pv, 5)), '.'); void g; acts.innerHTML = ''; acts.append(Btn('Next', next, 'pri sm')); }
  next();
  return () => { picker.remove(); board.destroy(); };
};

/* ================= Tactic or not? ================= */
VIEWS.ton = () => {
  const L = trainLayout('Tactic or not?', 'Positions from real games. Only some hold a tactic. Decide, then play your move.');
  const cand = tonCandidates(); let st = null, n = 0;
  const board = Board(L.left, { onMove: (o, d) => onMove(o, d) });
  board.line = () => st && st.src && S.games[st.src.gameId] ? { start: S.games[st.src.gameId].start || START, sans: S.games[st.src.gameId].sans } : null;
  const msg = h('div', { class: 'pmsg' }), acts = h('div', { class: 'row' }), score = h('div', { class: 'muted small' });
  L.panel.append(msg, acts, score);
  const coachHost = h('div'); L.right.append(coachHost);
  async function next() {
    acts.innerHTML = ''; coachHost.innerHTML = ''; msg.textContent = 'Finding a position…'; board.clearDraw();
    const wantYes = Math.random() < 0.5 || !cand.no.length;
    for (let tries = 0; tries < 8; tries++) {
      const src = (wantYes ? cand.yes : cand.no).shift() || cand.yes.shift() || cand.no.shift(); if (!src) break;
      const a = await analyse(src.fen, { depth: SET.depth + 1, multipv: 2 }); if (!a || a.over || a.lines.length < 2) continue;
      const me = new Chess(src.fen).turn(); const w1 = povWin(a.lines[0].cp, me), w2 = povWin(a.lines[1].cp, me);
      const mt = detectMotifs(src.fen, a.lines[0].pv, a.lines[0].cp);
      const tactic = w1 - w2 >= 15 && w1 >= 60 && mt.motifs.some(x => x !== 'series of checks');
      const quiet = w1 - w2 < 6;
      if (!tactic && !quiet) continue;
      st = { fen: src.fen, me, tactic, a, mt, call: null, src };
      board.orient(me); board.set(src.fen, null, null); board.setEval(null);
      msg.innerHTML = ''; msg.append(h('b', {}, `${sideName(me)} to move. `), 'Is there a tactic here?');
      acts.innerHTML = ''; acts.append(Btn('Yes, there\'s a tactic', () => call(true), 'pri sm'), Btn('No, just a good move', () => call(false), 'sm'));
      score.textContent = `${S.ton.ok}/${S.ton.n} right overall`;
      return;
    }
    msg.textContent = 'Not enough positions yet. Import and analyse more games.';
  }
  function call(yes) { st.call = yes; msg.innerHTML = ''; msg.append(h('b', {}, yes ? 'Then find it. ' : 'Then play a good move. '), 'Make your move on the board.'); acts.innerHTML = ''; board.set(st.fen, null, st.me); }
  async function onMove(o, d) {
    if (!st || st.call == null) return;
    const g = new Chess(st.fen); const pc = g.get(o); const m = safeMove(g, { from: o, to: d, promotion: pc && pc.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined }); if (!m) return;
    board.set(g.fen(), [m.from, m.to], null); msg.textContent = 'Checking…';
    const r = await evaluateMoves(st.fen, [m.san], SET.depth + 1); const lost = parseFloat(r.moves[0].win_chance_lost) || 0;
    const rightCall = st.call === st.tactic, goodMove = lost < (st.tactic ? 4 : 7);
    S.ton.n++; if (rightCall && goodMove) S.ton.ok++; n++;
    recordPuzzle({ id: 'ton:' + st.fen.split(' ')[0], theme: st.tactic ? mainTheme(st.mt.motifs) : 'positional' }, rightCall && goodMove, 'ton'); planTick('ton');
    const best = st.a.lines[0];
    msg.innerHTML = '';
    msg.append(h('b', { class: rightCall ? 'okc' : 'badc' }, rightCall ? '✓ Right call. ' : '✗ Wrong call. '), st.tactic ? `There was a tactic: ${sanLineText(st.fen, best.san.slice(0, 4))} (${st.mt.motifs.map(x => MOTIF_NICE[x] || x).join(', ').toLowerCase()}). ` : `No tactic here. A good move was ${best.san[0]}${st.a.lines[1] ? ' or ' + st.a.lines[1].san[0] : ''}. `,
      h('br'), goodMove ? `Your ${m.san} was ${r.moves[0].grade}.` : `Your ${m.san} was a ${r.moves[0].grade} (${r.moves[0].score}).`,
      !st.tactic && !st.call ? '' : !st.tactic ? h('div', { class: 'small muted' }, 'Lesson: looking for tactics is right, but when there isn\'t one, a calm improving move beats a forced attack.') : !st.call ? h('div', { class: 'small muted' }, 'Lesson: before every move, check all checks, captures and threats. That\'s how you spot these in games.') : '');
    board.draw([{ from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4), color: 'green' }], []);
    acts.innerHTML = ''; acts.append(Btn('Next position', next, 'pri sm'), Btn('Explain', () => { coachHost.innerHTML = ''; const host = coachHost; const c = CoachPanel(boardCtx(board, () => st.fen, 'a "tactic or not?" exercise')); host.append(c.el); c.send(st.tactic ? 'Explain the tactic in this position and how I could have spotted it.' : 'Why is there no tactic here, and what is the best plan?', 'pos'); }, 'sm'));
    score.textContent = `${S.ton.ok}/${S.ton.n} right overall`;
  }
  next();
  return () => board.destroy();
};

/* ================= Sparring partner ================= */
const OPENINGS = [
  ['Any opening', ''], ['Italian Game', 'e4 e5 Nf3 Nc6 Bc4'], ['Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'], ['Sicilian Defence', 'e4 c5'], ['French Defence', 'e4 e6 d4 d5'], ['Caro-Kann', 'e4 c6 d4 d5'],
  ['Scandinavian', 'e4 d5'], ['Modern Defence', 'e4 g6 d4 Bg7'], ['Queen\'s Gambit', 'd4 d5 c4'], ['London System', 'd4 d5 Bf4'], ['King\'s Indian', 'd4 Nf6 c4 g6'], ['English Opening', 'c4'],
];
const SPAR = { opening: 0, side: 'w', style: 'balanced', trades: 'balanced', rating: null, check: true };
VIEWS.spar = (arg = {}) => {
  if (arg.from || arg.fen || arg.play) return sparPlay(arg);
  const main = $('#main'); const r = SPAR.rating || clamp(Math.round(myRating() / 50) * 50, 600, 2600);
  const chips = (label, opts, key) => h('div', { class: 'optgroup' }, h('div', { class: 'card-k' }, label), h('div', { class: 'chipset' }, opts.map(([v, t]) => h('button', { class: 'chipbtn' + (SPAR[key] === v ? ' on' : ''), onclick: e => { SPAR[key] = v; e.currentTarget.parentElement.querySelectorAll('.chipbtn').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, t))));
  const rs = h('input', { type: 'range', min: 600, max: 2600, step: 50, value: r, 'aria-label': 'Partner strength' }); const rl = h('b', {}, r);
  rs.oninput = () => { rl.textContent = rs.value; SPAR.rating = +rs.value; }; SPAR.rating = r;
  const hasGames = analysedCount() > 0;
  main.append(h('button', { class: 'back', onclick: () => go('train') }, '← Train'),
    h('h1', {}, 'A sparring partner who plays like a person'),
    h('p', { class: 'lead' }, 'Kit plays human moves at your level, in the style you choose: sometimes good, sometimes greedy, never like a cold engine. Practise an opening, or play on from a position in your own games.'),
    h('div', { class: 'card spar' },
      chips('Opening', OPENINGS.map((o, i) => [i, o[0]]), 'opening'),
      chips('You play', [['w', 'White'], ['b', 'Black'], ['r', 'Random']], 'side'),
      chips('Kit\'s style', [['attacking', 'Attacking'], ['balanced', 'Balanced'], ['solid', 'Solid']], 'style'),
      chips('Trades', [['trades', 'Trades pieces'], ['balanced', 'Balanced'], ['keeps', 'Keeps pieces on']], 'trades'),
      h('div', { class: 'optgroup' }, h('div', { class: 'card-k' }, 'Kit\'s strength'), h('div', { class: 'row' }, rs, rl, h('small', { class: 'muted' }, S.profile.rating ? `(you: ${S.profile.rating})` : ''))),
      h('label', { class: 'inline' }, (() => { const c = h('input', { type: 'checkbox', checked: SPAR.check, onchange: () => { SPAR.check = c.checked; } }); return c; })(), ' Coach watches for blunders and stops you before you play one (like a coach sitting next to you)'),
      h('div', { class: 'row', style: 'margin-top:12px' }, Btn('Play', () => go('spar', { play: true }), 'pri'),
        hasGames ? Btn('Finish a winning position from my games', () => go('spar', { from: 'win' }), '') : null,
        hasGames ? Btn('Defend a worse one', () => go('spar', { from: 'bad' }), '') : null,
        hasGames ? Btn('Play an endgame from my games', () => go('spar', { from: 'end' }), '') : null)));
};
function sparPlay(arg) {
  const L = trainLayout('Sparring with Kit', `${SPAR.style[0].toUpperCase() + SPAR.style.slice(1)} style · about ${SPAR.rating || myRating()}`);
  let startFen = START, note = null, book = OPENINGS[SPAR.opening] ? OPENINGS[SPAR.opening][1].split(' ').filter(Boolean) : [];
  let me = SPAR.side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : SPAR.side;
  if (arg.from) { const pos = sparPositions(arg.from)[0]; if (pos) { startFen = pos.fen; note = pos.note; me = new Chess(pos.fen).turn(); book = []; } else { toast('No suitable positions in your games yet.'); } }
  if (arg.fen) { startFen = arg.fen; me = arg.me || new Chess(arg.fen).turn(); book = []; }
  const g = new Chess(startFen); const sans = []; let over = false, pending = null;
  const board = Board(L.left, { orientation: me, onMove: (o, d) => userMove(o, d) });
  board.line = () => ({ start: startFen, sans });
  const msg = h('div', { class: 'pmsg' }), acts = h('div', { class: 'row' }), movesEl = h('div', { class: 'movelist' });
  L.panel.append(msg, acts, movesEl);
  msg.append(note ? h('div', {}, note) : h('div', {}, `You're ${sideName(me)}. ${book.length ? 'Kit will steer into the ' + OPENINGS[SPAR.opening][0] + '. ' : ''}Good luck!`));
  acts.append(Btn('Resign', () => end('resign'), 'sm ghost'), Btn('Offer draw', () => { const a = Engine.ready ? null : null; void a; analyse(g.fen(), { depth: 10, multipv: 1 }).then(x => { const w = x && x.lines[0] ? povWin(x.lines[0].cp, opp(me)) : 50; if (w < 55) end('draw'); else toast('Kit declines. Kit thinks it\'s better.'); }); }, 'sm ghost'));
  function render() { movesEl.innerHTML = ''; let p = plyOf(startFen); sans.forEach((s, i) => { if ((p + i) % 2 === 0 || i === 0) movesEl.append(h('span', { class: 'n' }, Math.floor((p + i) / 2) + 1 + ((p + i) % 2 ? '...' : '.'))); movesEl.append(h('span', { class: 'mv' }, s)); }); movesEl.scrollTop = movesEl.scrollHeight; }
  function turn() {
    render(); const hist = g.history({ verbose: true }); const lm = hist.length ? [hist[hist.length - 1].from, hist[hist.length - 1].to] : null;
    if (g.isGameOver()) return end(g.isCheckmate() ? (g.turn() === me ? 'lost' : 'won') : 'draw');
    board.set(g.fen(), lm, g.turn() === me ? me : null);
    if (g.turn() !== me) setTimeout(kitMove, 250);
  }
  async function kitMove() {
    if (over) return;
    const ply = sans.length;
    if (book[ply] && startFen === START) { const m = safeMove(g, book[ply]); if (m) { sans.push(m.san); beep(m.captured ? 'capture' : 'move'); return turn(); } }
    const mv = await humanMove(g.fen(), SPAR.rating || myRating(), SPAR.style, SPAR.trades, startFen === START ? g.history({ verbose: true }).map(x => x.from + x.to) : null);
    if (over) return;
    const m = mv && safeMove(g, uciToObj(mv)); if (!m) { const any = g.moves({ verbose: true })[0]; if (!any) return turn(); g.move(any); sans.push(any.san); } else { sans.push(m.san); beep(m.captured ? 'capture' : 'move'); }
    turn();
  }
  async function userMove(o, d) {
    if (over) return; const pc = g.get(o); const promo = pc && pc.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
    const t = new Chess(g.fen()); const m = safeMove(t, { from: o, to: d, promotion: promo }); if (!m) return turn();
    const inBook = book[sans.length] === m.san;
    if (SPAR.check && !inBook && !pending) {
      board.set(t.fen(), [m.from, m.to], null);
      const before = await analyse(g.fen(), { depth: 10, multipv: 1 }); const after = t.isGameOver() ? null : await analyse(t.fen(), { depth: 10, multipv: 1 });
      if (before && after && before.lines[0] && after.lines[0]) {
        const drop = povWin(before.lines[0].cp, me) - povWin(after.lines[0].cp, me);
        if (drop >= 15 && povWin(before.lines[0].cp, me) > 20) {
          pending = { o, d, promo };
          const thr = after.lines[0].san[0];
          msg.innerHTML = ''; msg.append(h('b', { class: 'badc' }, `Hold on. Before you play ${m.san}: `), 'what can Kit do in reply? Check every check, capture and threat for Kit.', h('div', { class: 'small muted' }, 'Coaches call this a blunder check. Doing it every move is the quickest way to stop losing pieces.'));
          acts.innerHTML = ''; acts.append(Btn('Take it back and think again', () => { pending = null; msg.innerHTML = ''; msg.append(h('div', {}, 'Good. Look for what Kit threatens, then pick a safer move.')); resetActs(); turn(); }, 'pri sm'), Btn(`Play ${m.san} anyway`, () => { const p = pending; pending = { forced: true }; userMove(p.o, p.d).then(() => { pending = null; }); }, 'sm'), Btn('What would Kit play?', () => { board.draw([{ from: after.lines[0].pv[0].slice(0, 2), to: after.lines[0].pv[0].slice(2, 4), color: 'red' }], []); msg.append(h('div', { class: 'small' }, `Kit would answer ${thr}.`)); }, 'sm ghost'));
          return;
        }
      }
    }
    const mm = safeMove(g, { from: o, to: d, promotion: promo }); if (!mm) return turn();
    sans.push(mm.san); beep(mm.captured ? 'capture' : 'move'); resetActs(); turn();
  }
  function resetActs() { acts.innerHTML = ''; acts.append(Btn('Resign', () => end('resign'), 'sm ghost')); }
  function end(how) {
    if (over) return; over = true; Engine.stopTag('play');
    const res = how === 'won' ? (me === 'w' ? '1-0' : '0-1') : how === 'lost' || how === 'resign' ? (me === 'w' ? '0-1' : '1-0') : '1/2-1/2';
    S.spar.played++; if (how === 'won') S.spar.won++; planTick(arg.from === 'win' ? 'convert' : arg.from === 'bad' ? 'defend' : arg.from === 'end' ? 'endgame' : 'spar'); logActivity('spar');
    const id = 'spar:' + Date.now();
    const gm = { id, src: 'spar', url: '', white: me === 'w' ? (S.profile.name || 'You') : 'Kit', black: me === 'b' ? (S.profile.name || 'You') : 'Kit', we: me === 'w' ? S.profile.rating : SPAR.rating, be: me === 'b' ? S.profile.rating : SPAR.rating, res, me, date: today(), ts: Date.now(), tc: 'sparring', opening: OPENINGS[SPAR.opening] ? OPENINGS[SPAR.opening][0] : '', sans: sans.slice(), start: startFen === START ? null : startFen };
    if (sans.length >= 4) { saveGame(gm); queueAnalysis([id]); }
    board.set(g.fen(), null, null);
    msg.innerHTML = ''; msg.append(h('b', {}, { won: '🎉 You won!', lost: 'Kit wins this time.', resign: 'You resigned.', draw: 'Draw.' }[how]), ' ', sans.length >= 4 ? 'The game is saved. Review it with the coach to see the turning points.' : '');
    acts.innerHTML = ''; acts.append(sans.length >= 4 ? Btn('Review with the coach', () => go('review', { id }), 'pri sm') : null, Btn('Play again', () => go('spar', arg.from ? { from: arg.from } : { play: true }), 'sm'), Btn('Change settings', () => go('spar'), 'sm ghost'));
  }
  Engine.whenReady().then(ok => { if (!ok) { msg.textContent = 'Stockfish couldn\'t start here, so Kit can\'t play in this view.'; return; } turn(); });
  return () => { over = true; board.destroy(); };
}
// Kit's move choice, tuned to play like a human of the chosen rating.
// Targets (Lichess averages): accuracy about 70% at 1000, 80% at 1500, 87% at 2000, with roughly 2-3 blunders a game at
// 1000, 1-1.5 at 1500 and under 1 at 2000. Kit opens with normal moves and never blunders in the first moves of a game.
const KIT = {
  blunder: r => clamp(0.16 * Math.exp(-(r - 800) / 520), 0.008, 0.16),  // chance per move of a real blunder
  mistake: r => clamp(0.22 * Math.exp(-(r - 800) / 650), 0.03, 0.25),    // chance per move of a clear mistake
  temp: r => clamp(7 * Math.exp(-(r - 800) / 600), 0.8, 8),             // spread among the reasonable moves (win%)
  worst: r => clamp(55 - (r - 800) / 30, 20, 60),                       // the largest loss a blunder can be (win%)
};
// first moves people actually play, so the game starts like a real one
const KIT_BOOK = {
  '': [['e2e4', 45], ['d2d4', 35], ['g1f3', 10], ['c2c4', 10]],
  'e2e4': [['e7e5', 40], ['c7c5', 30], ['e7e6', 12], ['c7c6', 10], ['d7d5', 8]],
  'd2d4': [['d7d5', 45], ['g8f6', 45], ['e7e6', 10]],
  'g1f3': [['d7d5', 45], ['g8f6', 45], ['c7c5', 10]],
  'c2c4': [['e7e5', 35], ['g8f6', 40], ['c7c5', 25]],
};
const pickW = list => { let r = Math.random() * list.reduce((s, x) => s + x[1], 0); for (const x of list) if ((r -= x[1]) <= 0) return x[0]; return list[0][0]; };
async function humanMove(fen, rating, style, trades, hist) {
  const g = new Chess(fen); const me = g.turn();
  const ply = plyOf(fen);
  if (hist && ply < 2) { const bk = KIT_BOOK[hist.join(' ')]; if (bk) { const u = pickW(bk); if (safeMove(new Chess(fen), uciToObj(u))) return u; } }
  const legal = g.moves().length; if (!legal) return null;
  const a = await analyse(fen, { depth: rating >= 1800 ? 10 : 9, multipv: Math.min(legal, 40), tag: 'play' });
  if (!a || !a.lines.length) return null;
  const best = povWin(a.lines[0].cp, me);
  const all = a.lines.map(l => {
    const m = safeMove(new Chess(fen), uciToObj(l.pv[0]));
    const cpl = (me === 'w' ? 1 : -1) * (a.lines[0].cp - l.cp);
    return m && { uci: l.pv[0], m, loss: Math.max(0, best - povWin(l.cp, me)), cpl: isMateCp(a.lines[0].cp) || isMateCp(l.cp) ? 0 : cpl };
  }).filter(Boolean);
  const noCastle = !g.fen().split(' ')[2].includes(me === 'w' ? 'K' : 'k') && !g.fen().split(' ')[2].includes(me === 'w' ? 'Q' : 'q');
  const odd = c => c.m.piece === 'k' && !c.m.flags.includes('k') && !c.m.flags.includes('q') && ply < 50 && !noCastle; // pointless king walks
  const pick = (list, wf) => { const w = list.map(wf); let r = Math.random() * w.reduce((s, x) => s + x, 0); for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0) return list[i].uci; return list[0].uci; };
  const ph = clamp((ply - 10) / 10, 0, 1); // errors fade in after the opening moves
  const roll = Math.random();
  // a blunder or a mistake: a real move with a real cost, never an absurd one
  // windows in win% and, for lopsided positions where win% barely moves, in centipawns
  const errWin = roll < KIT.blunder(rating) * ph ? [18, KIT.worst(rating), 280, 800] : roll < (KIT.blunder(rating) + KIT.mistake(rating)) * ph ? [10, 18, 120, 280] : null;
  if (errWin) {
    const inWin = c => !odd(c) && c.loss <= errWin[1] && (c.loss >= errWin[0] || (c.cpl >= errWin[2] && c.cpl <= errWin[3]));
    const bad = all.filter(inWin);
    // prefer moves that look active or natural: captures, checks, central pushes and piece moves forward
    if (bad.length) return pick(bad, c => (c.m.captured ? 2 : 1) * (c.m.san.includes('+') ? 1.5 : 1) * (c.m.piece === 'q' && c.loss > 30 ? 0.5 : 1));
  }
  const T = KIT.temp(rating) * (ply < 12 ? 0.6 : 1);
  // normal moves: the few moves a player of this level would actually consider, not every quiet move on the board
  const top = ply < 12 ? 3 : Math.round(clamp(8 - (rating - 800) / 300, 3, 8));
  const ok = all.filter((c, i) => i === 0 || (i < top && c.loss < 8 && !odd(c)));
  const mat = material(g); const ahead = mat[me] - mat[opp(me)];
  return pick(ok, c => {
    const m = c.m; let bonus = 1;
    const toward = me === 'w' ? +m.to[1] - +m.from[1] : +m.from[1] - +m.to[1];
    if (style === 'attacking') { if (m.san.includes('+')) bonus *= 1.6; if (m.captured) bonus *= 1.2; if (toward > 0 && m.piece !== 'k') bonus *= 1.15; }
    if (style === 'solid') { if (toward < 0 && m.piece !== 'k') bonus *= 1.1; if (c.loss < 2) bonus *= 1.3; if (m.san.includes('+')) bonus *= 0.85; }
    if (m.captured && VAL[m.captured] === VAL[m.piece]) { if (trades === 'trades' || ahead >= 2) bonus *= 1.5; if (trades === 'keeps') bonus *= 0.6; }
    if (ply < 16 && /^[a-h]/.test(m.san) && 'abgh'.includes(m.from[0]) && !m.captured) bonus *= 0.35; // early flank pawn pushes are rare
    return Math.exp(-c.loss / T) * bonus;
  });
}
