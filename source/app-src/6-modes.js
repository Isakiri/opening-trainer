/* ---------- modes ---------- */
function startMode(k, arg = {}) {
  S.token = Symbol(); clearTimers(); S.shapes = []; S.modeKey = k; S.mode = null; S.hintUsed = false;
  closeModal(); renderPanel(); session();
  ({ learn: learnStart, practice: practiceStart, drill: drillStart, time: timeStart, puzzles: puzzleStart, arena: arenaStart })[k](arg);
}
const animDelay = () => 420;
// how far into a line we can jump because the user already knows the shared start
function sharedPrefix(C, L, mustBeDisc = true) {
  if (!SET.skipShared) return 0; if (!C.lines.some(x => x !== L && isDisc(x))) return 0;
  let best = 0;
  for (const o of C.lines) { if (o === L || (mustBeDisc && !isDisc(o))) continue; let i = 0; while (i < L.plies.length && i < o.plies.length && o.plies[i].san === L.plies[i].san) i++; best = Math.max(best, i); }
  // start just before the first new move, but always leave the opponent's last move to animate
  return Math.max(0, Math.min(best, L.plies.length - 1) - 1);
}
function jumpTo(L, n) { G.reset(); for (let i = 0; i < n; i++) { const g = G.game(); const mv = g.move(L.plies[i].san); G.push(mv, g.fen()); } drawBoard(); }
// The line runner shared by Learn, Practice, Drill and Time.
// opts: from (ply), teach(p) -> bool, onRight(p, info), onWrong(p, mv), onDone(stats), quick (shorter delays)
function runLine(L, opts) {
  const C = S.C; const R = { L, ply: opts.from || 0, wrong: {}, hinted: {}, opts };
  S.run = R; G.movable = null; jumpTo(L, R.ply);
  const step = () => {
    if (R.ply >= L.plies.length) { G.movable = null; S.shapes = []; drawBoard(); return opts.onDone(R); }
    const p = L.plies[R.ply];
    if (!p.ours) { G.movable = null; drawBoard(); later(() => { playMove(p.san); R.ply++; opts.onOpp && opts.onOpp(p); step(); }, R.ply === (opts.from || 0) ? 350 : (opts.quick ? 220 : animDelay())); return; }
    G.movable = C.color; R.waiting = p;
    const teach = opts.teach ? opts.teach(p) : false; const showArrow = SET.arrows === 'always' ? !!opts.arrowsOk : SET.arrows === 'notes' && teach;
    S.shapes = showArrow ? [arrow(p.from, p.to)] : []; drawBoard();
    opts.onAsk && opts.onAsk(p, teach);
  };
  R.step = step;
  S.mode = {
    onMove(mv, fenAfter) {
      const p = R.waiting; if (!p) return drawBoard();
      if (mv.san === p.san) {
        R.waiting = null; G.push(mv, fenAfter); sound(mv.captured ? 'capture' : 'move'); S.shapes = []; drawBoard(); flash('good');
        R.ply++; opts.onRight && opts.onRight(p, R); later(step, opts.quick ? 120 : 260);
      } else {
        drawBoard(); flash('bad'); sound('bad'); R.wrong[R.ply] = (R.wrong[R.ply] || 0) + 1;
        if (SET.arrows !== 'off' || opts.alwaysArrowOnWrong) { S.shapes = [arrow(p.from, p.to, 'green'), arrow(mv.from, mv.to, 'red')]; drawBoard(); }
        opts.onWrong && opts.onWrong(p, mv, R);
      }
    },
    hint() { const p = R.waiting; if (!p) return; R.hinted[R.ply] = true; S.shapes = [arrow(p.from, p.to, 'blue')]; drawBoard(); const n = noteAt(C, p.fenBefore, p.san); say(['blue', 'Hint'], P_(mvTag(R.ply, p.san), n || 'This is the repertoire move here.')); opts.onHint && opts.onHint(p, R); },
  };
  step(); return R;
}
function doHint() { if (!G.atEnd) navTo(G.fens.length - 1); if (S.mode && S.mode.hint) S.mode.hint(); else toast('No hint here. Pick a mode to train.'); }
function oppNote(C) { const i = G.sans.length; if (!i || SET.notes === 'tap') return null; const n = noteAt(C, G.fens[i - 1], G.sans[i - 1]); return n ? P_(mvTag(startPlyOf() + i - 1, G.sans[i - 1]), n) : null; }
function coachForMove(C, p, ply, teach) {
  const n = noteAt(C, p.fenBefore, p.san);
  if (teach) say(['info', isLearned(p.card) ? 'Reminder' : 'New move'], oppNote(C), P_(mvTag(ply, p.san), n || 'Play this move. It is the main move of the repertoire here.'));
  else say(null, oppNote(C), P_(`Your move. What do you play after ${lastMoveText()}?`));
}
function lastMoveText() { const i = G.sans.length; if (!i) return 'the start'; const ply = startPlyOf() + i - 1; return moveNum(ply) + ' ' + G.sans[i - 1]; }
function startPlyOf() { const f = G.fens[0].split(' '); return (parseInt(f[5]) - 1) * 2 + (f[1] === 'b' ? 1 : 0); }
function wrongText(C, p, mv, R) {
  const n = noteAt(C, p.fenBefore, p.san);
  const inBook = bookMoves(C, p.fenBefore).some(b => b.san === mv.san);
  say(['bad', 'Not this one'], P_(`${mv.san} isn't the move here. Play `, h('b', {}, p.san), '.'), n ? P_(n) : null);
}

/* ----- Learn ----- */
function nextLearnLine(C) { return linesIn(C).slice().sort((a, b) => a.rank - b.rank || a.idx - b.idx).find(l => !isDisc(l)); }
function learnStart(arg) {
  const C = S.C; const L = arg.line || nextLearnLine(C);
  if (!L) {
    G.reset(); G.movable = null; drawBoard();
    const nextTier = Object.keys(TIERS).find(k => TIERS[k].rank === depthRank(C) + 1);
    say(['good', 'All discovered'], P_(`You've discovered every line in ${TIERS[depthOf(C)].name}.`), P_(nextTier ? `Keep them fresh with Practice, or go deeper with ${TIERS[nextTier].name}.` : 'Keep them fresh with Practice, Drill and Arena.'));
    session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('practice') }, 'Practice'), nextTier ? h('button', { class: 'btn sm', onclick: () => { P.depth[C.id] = nextTier; saveP(); renderTop(); startMode('learn'); } }, `Go to ${TIERS[nextTier].name}`) : null));
    return;
  }
  const from = sharedPrefix(C, L);
  learnPhase(L, from, 1);
}
function learnPhase(L, from, phase) {
  const C = S.C;
  const newCards = L.cardIds.filter(id => !isLearned(id));
  session(h('div', { class: 'row' }, h('span', {}, phase === 1 ? 'Learning' : 'From memory'), h('span', {}, TIERS[L.tier].name)), h('div', { style: 'font-weight:700' }, L.name),
    h('div', { class: 'row' }, h('span', {}, phase === 1 ? `${plural(newCards.length, 'new move')} in this line` : 'No hints this time. Play the whole line.'), h('button', { class: 'btn sm ghost', onclick: () => startMode('learn', { line: L }) }, 'Restart')));
  if (phase === 1) say(['info', 'New line'], P_(h('b', {}, L.name)), P_(from ? 'We skip the moves you already know and start where this line branches off.' : 'Watch the moves and play yours on the board. I explain each new move.'));
  else say(['blue', 'Now from memory'], P_('Play the same line again, without help. Your moves get saved for review.'));
  runLine(L, {
    from, arrowsOk: phase === 1,
    teach: p => phase === 1 && (SET.notes === 'every' || (SET.notes === 'auto' && !isLearned(p.card))),
    onAsk: (p, teach) => { if (phase === 1) coachForMove(C, p, S.run.ply, teach); else say(null, P_(`Your move after ${lastMoveText()}.`)); },
    onWrong: (p, mv, R) => wrongText(C, p, mv, R),
    onDone: R => {
      if (phase === 1) { say(['good', 'Line complete'], P_('Nice. Now play it once more from memory to lock it in.')); later(() => learnPhase(L, from, 2), 1300); return; }
      // grade: moves you got right first time are Good, mistakes come back soon
      L.plies.forEach((p, i) => { if (!p.ours || i < from) return; const known = isLearned(p.card); if (R.wrong[i]) grade(p.card, 1); else if (!known) grade(p.card, 3); });
      for (const id of L.cardIds) if (!isLearned(id)) grade(id, 3); // moves before the branch point that were somehow never graded
      P.disc[L.id] = Date.now(); bumpMode(C, 'learn'); saveP(); sound('done'); confetti();
      const s = courseStats(C); const nl = nextLearnLine(C);
      const unlocked = MODES.filter(m => linesIn(C).filter(isDisc).length === m.need);
      say(['good', 'Line discovered'], P_(h('b', {}, L.name), ` is saved. ${s.disc}/${s.lines} discovered.`), Object.keys(R.wrong).length ? P_('The moves you missed will come back in Practice soon.') : P_('Perfect recall.'), unlocked.length ? P_(`Unlocked: ${unlocked.map(m => m.name).join(', ')}.`) : null);
      session(h('div', { class: 'acts' }, nl ? h('button', { class: 'btn pri sm', onclick: () => startMode('learn') }, 'Next line ›') : null, h('button', { class: 'btn sm', onclick: () => startMode('drill', { line: L }) }, 'Drill this line'), s.due ? h('button', { class: 'btn sm', onclick: () => startMode('practice') }, `Practice (${s.due})`) : null));
      renderTop(); renderPanel();
    },
  });
}

/* ----- Practice (spaced repetition) ----- */
function practiceStart(arg) {
  const C = S.C; S.prac = { done: 0, right: 0, extra: !!arg.extra };
  practiceNext();
}
function practiceNext() {
  const C = S.C; const pr = S.prac;
  const due = dueCards(C); const mist = dueMistakes(C);
  if (!due.length && mist.length && !pr.extra) return mistakeCard(mist[0]);
  let L, from = 0;
  if (due.length && !pr.extra) {
    const first = due.sort((a, b) => P.cards[a.id].due - P.cards[b.id].due)[0];
    const cands = C.lines.filter(l => isDisc(l) && first.lines.has(l.id) && l.rank <= depthRank(C));
    const dueSet = new Set(due.map(d => d.id));
    L = cands.sort((a, b) => b.cardIds.filter(id => dueSet.has(id)).length - a.cardIds.filter(id => dueSet.has(id)).length)[0];
    const firstDuePly = L.plies.findIndex(p => p.ours && dueSet.has(p.card));
    from = SET.skipShared ? Math.max(0, firstDuePly - 1) : 0;
  } else {
    const disc = linesIn(C).filter(isDisc);
    if (!disc.length) { say(null, P_('Discover a line first. Press Learn.')); return; }
    if (!pr.extra) {
      G.reset(); G.movable = null; drawBoard();
      say(['good', 'All caught up'], P_(pr.done ? `Done: ${pr.right}/${pr.done} moves right first time.` : 'Nothing is due right now.'), P_('Come back later, or keep going with extra practice.'));
      session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => { pr.extra = true; practiceNext(); } }, 'Extra practice'), nextLearnLine(C) ? h('button', { class: 'btn sm', onclick: () => startMode('learn') }, 'Learn a new line') : null));
      if (pr.done) { bumpMode(C, 'practice'); renderPanel(); }
      return;
    }
    L = disc.sort((a, b) => lineMastery(a) - lineMastery(b) + (Math.random() - .5) * .3)[0];
    from = sharedPrefix(C, L) ? Math.max(0, Math.floor(Math.random() * Math.min(6, L.plies.length - 2))) : 0;
  }
  const dueNow = new Set(dueCards(C).map(c => c.id));
  const left = () => dueCards(C).length + dueMistakes(C).length;
  const box = () => session(h('div', { class: 'row' }, h('span', {}, pr.extra ? 'Extra practice' : 'Due moves left'), h('span', { class: 'big' }, pr.extra ? pr.done : left())), h('div', { class: 'row' }, h('span', {}, L.name), h('span', {}, pr.done ? `${Math.round(100 * pr.right / pr.done)}% first try` : '')));
  box();
  say(null, P_('Play your moves.'), P_(h('small', { style: 'color:var(--muted)' }, L.name)));
  runLine(L, {
    from, arrowsOk: false,
    teach: () => SET.notes === 'every',
    onAsk: (p, teach) => teach ? coachForMove(C, p, S.run.ply, true) : say(null, P_(`Your move after ${lastMoveText()}.`)),
    onRight: (p, R) => { const i = R.ply - 1; pr.done++; const clean = !R.wrong[i] && !R.hinted[i]; if (clean) pr.right++; if (dueNow.has(p.card) || R.wrong[i] || R.hinted[i]) grade(p.card, R.wrong[i] ? 1 : R.hinted[i] ? 2 : 3); dueNow.delete(p.card); box(); if (clean) say(['good', 'Correct'], P_(mvTag(i, p.san))); },
    onWrong: (p, mv, R) => wrongText(C, p, mv, R),
    onHint: () => {},
    onDone: () => { renderPanel(); renderTop(); later(practiceNext, 700); },
  });
}
function mistakeCard(mc) {
  const C = S.C; const pr = S.prac;
  G.reset(mc.fen); G.movable = C.color; S.shapes = []; drawBoard();
  session(h('div', { class: 'row' }, h('span', {}, 'From your Arena games'), h('span', { class: 'big' }, dueCards(C).length + dueMistakes(C).length)));
  say(['info', 'Arena mistake'], P_('You went wrong here in a game. Find the better move.'));
  let tries = 0;
  S.mode = {
    onMove(mv) {
      if (mv.san === mc.san) { sound('good'); flash('good'); const g = G.game(); g.move(mv.san); G.push(mv, g.fen()); G.movable = null; drawBoard(); const now = Date.now(); Object.assign(mc, fsrs(mc, tries ? 1 : 3, now), { upd: now }); if (mc.s >= 21) mc.retired = true; P.mcards[mc.id] = mc; saveP(); Sync.putM(mc); pr.done++; if (!tries) pr.right++; say(['good', 'Correct'], P_(h('b', {}, mc.san), mc.why ? ' ' + mc.why : '')); later(practiceNext, 1100); }
      else { tries++; drawBoard(); flash('bad'); sound('bad'); S.shapes = tries >= 2 ? [arrow(mc.from, mc.to)] : []; drawBoard(); say(['bad', 'Try again'], P_(tries >= 2 ? `The move is ${mc.san}.` : `${mv.san} isn't it. Look again.`)); }
    },
    hint() { tries = Math.max(tries, 1); S.shapes = [arrow(mc.from, mc.to, 'blue')]; drawBoard(); },
  };
}

/* ----- Drill ----- */
function drillStart(arg) {
  const C = S.C; const disc = linesIn(C).filter(isDisc);
  if (!disc.length && !arg.line) return say(null, P_('Discover a line first.'));
  S.drill = S.drill && S.drill.C === C ? S.drill : { C, perfect: 0, runs: 0 };
  const L = arg.line || disc.sort((a, b) => lineMastery(a) - lineMastery(b) + (Math.random() - .5) * .4)[0];
  S.drill.fixed = !!arg.line;
  drillRun(L, 0);
}
function drillRun(L, streakN) {
  const C = S.C; const D = S.drill;
  const box = () => session(h('div', { class: 'row' }, h('span', {}, 'Drill'), h('span', {}, `${D.perfect} perfect runs`)), h('div', { style: 'font-weight:700' }, L.name), h('div', { class: 'row' }, h('span', {}, streakN ? `Clean in a row: ${streakN}/2` : 'Play the whole line from memory.'), h('button', { class: 'btn sm ghost', onclick: () => openLinePicker() }, 'Change line')));
  box(); say(null, P_('From the start, no hints. Two clean runs in a row and the line is drilled.'));
  runLine(L, {
    from: 0, arrowsOk: false, teach: () => false,
    onAsk: () => say(null, P_(`Your move after ${lastMoveText()}.`)),
    onWrong: (p, mv, R) => wrongText(C, p, mv, R),
    onRight: (p, R) => { const i = R.ply - 1; if (R.wrong[i]) grade(p.card, 1); else if (isDue(p.card)) grade(p.card, R.hinted[i] ? 2 : 3); },
    onDone: R => {
      D.runs++; const clean = !Object.keys(R.wrong).length && !Object.keys(R.hinted).length;
      if (clean) { D.perfect++; sound('done'); }
      if (clean && streakN + 1 >= 2) {
        bumpMode(C, 'drill'); confetti();
        say(['good', 'Drilled'], P_(h('b', {}, L.name), ' is solid. Two clean runs in a row.'));
        const disc = linesIn(C).filter(isDisc).filter(l => l !== L);
        session(h('div', { class: 'acts' }, disc.length ? h('button', { class: 'btn pri sm', onclick: () => startMode('drill') }, 'Next line ›') : null, h('button', { class: 'btn sm', onclick: () => drillRun(L, 0) }, 'Again')));
        renderPanel(); return;
      }
      say(clean ? ['good', 'Clean run'] : ['bad', 'Again'], P_(clean ? 'One more clean run.' : `${plural(Object.keys(R.wrong).length, 'mistake')}. Let's go again from the top.`));
      later(() => drillRun(L, clean ? streakN + 1 : 0), 1200);
    },
  });
}

/* ----- Time trial ----- */
const TT = 90;
function timeStart() {
  const C = S.C; const key = C.id + ':time';
  G.reset(); G.movable = null; drawBoard();
  say(['info', 'Time'], P_(`${TT} seconds. Play as many correct moves as you can. A wrong move costs 5 seconds.`), P_(`Your best: ${P.best[key] || 0}`));
  session(h('div', { class: 'acts' }, h('button', { class: 'btn pri', onclick: () => timeGo() }, 'Start')));
}
function timeGo() {
  const C = S.C; const T = S.tt = { left: TT * 1000, score: 0, miss: 0, end: Date.now() + TT * 1000 };
  const clock = h('span', { class: 'clock' }); const sc = h('span', { class: 'big' }, '0');
  session(h('div', { class: 'row' }, clock, h('span', {}, 'Score ', sc)));
  const tick = () => { T.left = T.end - Date.now(); if (T.left <= 0) return timeOver(); clock.textContent = (T.left / 1000).toFixed(1); clock.classList.toggle('low', T.left < 10000); };
  S.timers.push(setInterval(tick, 100)); tick();
  const next = () => {
    const disc = linesIn(C).filter(isDisc); const L = disc[Math.floor(Math.random() * disc.length)];
    const from = Math.max(0, Math.floor(Math.random() * Math.max(1, L.plies.length - 6)));
    runLine(L, { from, quick: true, arrowsOk: false, teach: () => false,
      onAsk: () => say(null, P_('Go!')),
      onRight: () => { T.score++; sc.textContent = T.score; },
      onWrong: (p, mv) => { T.end -= 5000; T.miss++; sound('bad'); say(['bad', '−5 s'], P_(`It was ${p.san}.`)); const R = S.run; R.waiting = null; later(() => { playMove(p.san); R.ply++; S.shapes = []; R.step(); }, 500); },
      onDone: () => later(next, 150) });
  };
  next();
}
function timeOver() {
  const C = S.C; const T = S.tt; clearTimers(); S.token = Symbol(); G.movable = null; drawBoard(); S.mode = null;
  const key = C.id + ':time'; const rec = T.score > (P.best[key] || 0); if (rec) { P.best[key] = T.score; confetti(); }
  bumpMode(C, 'time'); sound('done');
  say([rec ? 'good' : 'info', rec ? 'New record' : 'Time'], P_(`You scored ${T.score} with ${plural(T.miss, 'mistake')}.`), P_(`Best: ${P.best[key]}`));
  session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('time') }, 'Play again')));
  renderPanel();
}

/* ----- Puzzles ----- */
// a puzzle is open once you know a line that reaches the position just before the opponent's mistake
function puzzleList(C) {
  return DATA.puzzles.filter(p => {
    if (p.course !== C.id) return false;
    if (!p.pk) { const g = new Chess(); p.moves.slice(0, -1).forEach(m => g.move(m)); p.pk = fkey(g.fen()); }
    const n = C.nodes.get(p.pk); if (!n) return false;
    for (const m of n.moves.values()) for (const id of m.lines) { const L = C.lineById.get(id); if (L.rank <= depthRank(C) && isDisc(L)) return true; }
    return false;
  });
}
function puzzleStart() {
  const C = S.C; const list = puzzleList(C);
  if (!list.length) { G.reset(); drawBoard(); say(null, P_('No puzzles yet for the lines you have discovered. Learn a few more lines.')); return; }
  const unsolved = list.filter(p => !(P.puz[p.id] && P.puz[p.id].ok));
  const pool = unsolved.length ? unsolved : list.slice().sort((a, b) => ((P.puz[a.id] || {}).last || 0) - ((P.puz[b.id] || {}).last || 0)).slice(0, 8);
  const pz = pool[Math.floor(Math.random() * Math.min(pool.length, unsolved.length ? 3 : pool.length))];
  const solved = list.filter(p => P.puz[p.id] && P.puz[p.id].ok).length;
  session(h('div', { class: 'row' }, h('span', {}, 'Puzzles solved'), h('span', { class: 'big' }, `${solved}/${list.length}`)));
  G.reset(); G.movable = null; const pre = pz.moves.length - 1;
  for (let i = 0; i < pre; i++) { const g = G.game(); const mv = g.move(pz.moves[i]); G.push(mv, g.fen()); }
  drawBoard();
  say(['info', 'Puzzle'], P_('Your opponent is about to leave the book…'));
  let tries = 0;
  later(() => {
    playMove(pz.moves[pre]); G.movable = C.color; drawBoard();
    say(['info', 'Punish it'], P_(`${moveNum(pre)} ${pz.moves[pre]} is a mistake. Find the best reply.`));
    const g0 = G.game(); const sol = g0.move(pz.sol);
    const finish = ok => { const r = P.puz[pz.id] || { ok: 0, fail: 0 }; ok ? r.ok++ : r.fail++; r.last = Date.now(); P.puz[pz.id] = r; bumpMode(C, 'puzzles'); saveP(); };
    S.mode = {
      onMove(mv) {
        if (mv.san === pz.sol) { const g = G.game(); g.move(mv.san); G.push(mv, g.fen()); G.movable = null; sound('good'); flash('good'); drawBoard(); finish(tries === 0); if (!tries) confetti();
          say(['good', tries ? 'Solved' : 'Solved first try'], P_(h('b', {}, pz.sol), '. ', pz.eval === 'mate' ? 'It leads to a forced mate.' : `Stockfish rates the position ${fmtCp(pz.eval)} for you after it.`));
          session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('puzzles') }, 'Next puzzle ›'))); }
        else { tries++; drawBoard(); flash('bad'); sound('bad'); if (tries >= 2) { S.shapes = [arrow(sol.from, sol.to)]; drawBoard(); say(['bad', 'Not quite'], P_(`The answer is ${pz.sol}. Play it to continue.`)); } else say(['bad', 'Try again'], P_(`${mv.san} doesn't punish it. Look for something forcing.`)); }
      },
      hint() { tries = Math.max(tries, 1); const g = G.game(); const sq = sol.from; S.shapes = [{ orig: sq, brush: 'blue' }]; drawBoard(); say(['blue', 'Hint'], P_('Use the highlighted piece.')); },
    };
  }, 700);
}

/* ----- Arena ----- */
function arenaStart() {
  const C = S.C; const A = S.arena = { log: [], inBook: true, over: false, moments: [] };
  G.reset(); G.movable = null; drawBoard();
  say(['info', 'Arena'], P_(`You play ${C.color === 'w' ? 'White' : 'Black'}. The opponent plays your repertoire lines first, then Stockfish takes over.`), P_('Every move gets graded. Mistakes become practice cards.'));
  arenaBox();
  Engine.whenReady(); S.mode = arenaMode;
  later(arenaTurn, 500);
}
function arenaBox() {
  const A = S.arena;
  session(h('div', { class: 'row' }, h('span', {}, A.inBook ? 'In your repertoire' : 'Out of book'), h('span', {}, `${A.moments.filter(m => m.bad).length} mistakes`)),
    h('div', { class: 'acts' }, h('button', { class: 'btn sm', onclick: () => arenaTakeback() }, icon('undo'), 'Take back'), h('button', { class: 'btn sm', onclick: () => arenaEnd('resign') }, icon('flag'), 'Resign'), h('button', { class: 'btn sm ghost', onclick: () => startMode('arena') }, 'New game')));
}
function arenaTurn() {
  const C = S.C; const A = S.arena; if (A.over) return;
  const g = G.game();
  if (g.isGameOver()) return arenaEnd();
  if (g.turn() === C.color) { G.movable = C.color; drawBoard(); A.evalBefore = null; arenaPreEval(); return; }
  G.movable = null; drawBoard();
  const book = bookMoves(C, g.fen());
  if (A.inBook && book.length) {
    const tot = book.reduce((s, m) => s + m.lines.size, 0); let r = Math.random() * tot; let pick = book[0];
    for (const m of book) { if ((r -= m.lines.size) <= 0) { pick = m; break; } }
    later(() => { playMove(pick.san); later(arenaTurn, 150); }, 500);
  } else {
    if (A.inBook) { A.inBook = false; arenaBox(); say(['info', 'Out of book'], P_('Your repertoire ends here. Now it is you against Stockfish. Find good moves.')); }
    const tok = S.token;
    Engine.run(g.fen(), { skill: SET.arenaLevel, movetime: 300 + SET.arenaLevel * 40, tag: 'arena' }).then(r => {
      if (S.token !== tok || A.over) return;
      if (!r || !r.best) { const ms = g.moves(); if (!ms.length) return arenaEnd(); return later(() => { playMove(ms[Math.floor(Math.random() * ms.length)]); arenaTurn(); }, 300); }
      const gg = G.game(); const mv = gg.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); playMove(mv.san); later(arenaTurn, 100);
    });
  }
}
function arenaPreEval() { const fen = G.fen; const A = S.arena; if (bookMoves(S.C, fen).length && A.inBook) return; A.pre = Engine.run(fen, { depth: 13, multipv: 1, tag: 'grade' }); }
S.mode = null;
const arenaMode = {
  onMove(mv, fenAfter) {
    const C = S.C; const A = S.arena; if (A.over) return;
    const fenBefore = G.fen; const book = bookMoves(C, fenBefore).filter(b => b.ours);
    G.push(mv, fenAfter); G.movable = null; sound(mv.captured ? 'capture' : 'move'); drawBoard();
    const ply = startPlyOf() + G.sans.length - 1;
    if (A.inBook && book.length) {
      if (book.some(b => b.san === mv.san)) { say(['good', 'Book move'], P_(mvTag(ply, mv.san), noteAt(C, fenBefore, mv.san) || 'That is your repertoire move.')); A.moments.push({ ply, san: mv.san, good: true }); later(arenaTurn, 250); }
      else {
        const want = book[0]; A.inBook = false;
        addMistake(C, fenBefore, want.san, want.from, want.to, `Your repertoire plays ${want.san} here.`);
        A.moments.push({ ply, san: mv.san, bad: true, best: want.san, why: 'left the repertoire' });
        say(['bad', 'Left your repertoire'], P_(`${mv.san} isn't in your repertoire. The move is `, h('b', {}, want.san), '.'), P_('Take it back to play the book move, or play on.'));
        arenaBox(); later(arenaTurn, 900);
      }
      return;
    }
    const pre = A.pre || Engine.run(fenBefore, { depth: 13, tag: 'grade' });
    const tok = S.token;
    say(null, P_('Checking your move…'));
    Promise.all([pre, Engine.run(fenAfter, { depth: 13, tag: 'grade2' })]).then(([a, b]) => {
      if (S.token !== tok) return;
      if (!a || !b || !a.info || !b.info) { later(arenaTurn, 200); return; }
      const me = C.color; const sgn = me === 'w' ? 1 : -1;
      const before = sgn * whiteCp(a.info, fenBefore), after = sgn * whiteCp(b.info, fenAfter);
      const wp = cp => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
      const drop = (wp(before) - wp(after)) * 100;
      const best = a.best; const gb = new Chess(fenBefore); let bestMv = null; try { bestMv = best ? gb.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }) : null; } catch {}
      const isBest = bestMv && bestMv.san === mv.san;
      let tag, kind;
      if (isBest || drop < 2) { tag = isBest ? 'Best move' : 'Excellent'; kind = 'good'; }
      else if (drop < 6) { tag = 'Good'; kind = 'good'; }
      else if (drop < 12) { tag = 'Inaccuracy'; kind = 'info'; }
      else if (drop < 22) { tag = 'Mistake'; kind = 'bad'; }
      else { tag = 'Blunder'; kind = 'bad'; }
      const bad = kind === 'bad';
      A.moments.push({ ply, san: mv.san, bad, tag, best: bestMv && bestMv.san, ev: after });
      if (bad && bestMv) addMistake(C, fenBefore, bestMv.san, bestMv.from, bestMv.to, `Stockfish prefers ${bestMv.san}.`);
      say([kind, tag], P_(mvTag(ply, mv.san), bad && bestMv ? `Better was ${bestMv.san}. ` : '', `Eval: ${fmtCp(after * sgn)}`), bad ? P_('Take it back and try again, or play on. This position is saved for Practice.') : null);
      arenaBox(); later(arenaTurn, bad ? 700 : 250);
    });
  },
  hint() {
    const C = S.C; const fen = G.fen; const book = bookMoves(C, fen).filter(b => b.ours);
    if (S.arena.inBook && book.length) { S.shapes = [arrow(book[0].from, book[0].to, 'blue')]; drawBoard(); say(['blue', 'Hint'], P_(`Your repertoire plays ${book[0].san}.`)); return; }
    say(['blue', 'Hint'], P_('Thinking…'));
    Engine.run(fen, { depth: 14, tag: 'hint' }).then(r => { if (!r || !r.best || G.fen !== fen) return; S.shapes = [arrow(r.best.slice(0, 2), r.best.slice(2, 4), 'blue')]; drawBoard(); say(['blue', 'Hint'], P_('Stockfish suggests the blue arrow.')); });
  },
};
function arenaTakeback() {
  const C = S.C; const A = S.arena; if (!A) return;
  Engine.stopTag('arena'); Engine.stopTag('grade'); Engine.stopTag('grade2'); S.token = Symbol();
  if (A.over) A.over = false;
  // undo back to the last position where it is our move
  let n = 0; do { G.pop(); n++; } while (G.sans.length && G.game().turn() !== C.color);
  if (!G.sans.length && G.game().turn() !== C.color) { return startMode('arena'); }
  const ply = startPlyOf() + G.sans.length;
  A.moments = A.moments.filter(m => m.ply < ply);
  // are we back inside the book?
  A.inBook = isInBook(C, G.fens);
  G.movable = C.color; S.shapes = []; drawBoard(); arenaBox(); say(null, P_('Taken back. Your move.')); A.pre = null; arenaPreEval();
}
function isInBook(C, fens) { for (let i = 0; i < fens.length - 1; i++) { const n = C.nodes.get(fkey(fens[i])); if (!n) return false; const g = new Chess(fens[i]); const san = G.sans[i]; if (!n.moves.has(san) || n.moves.get(san).minRank > depthRank(C)) return false; } return true; }
function arenaEnd(why) {
  const C = S.C; const A = S.arena; if (A.over) return; A.over = true; G.movable = null; drawBoard(); Engine.stopTag('arena');
  const g = G.game(); let res;
  if (why === 'resign') res = 'You resigned.';
  else if (g.isCheckmate()) res = g.turn() === C.color ? 'Checkmate. You lost this one.' : 'Checkmate! You won.';
  else if (g.isDraw()) res = 'Draw.'; else res = 'Game over.';
  if (g.isCheckmate() && g.turn() !== C.color) confetti();
  bumpMode(C, 'arena');
  const bad = A.moments.filter(m => m.bad);
  say(['info', 'Game over'], P_(res), P_(bad.length ? `Key moments: ${bad.map(m => `${moveNum(m.ply)} ${m.san} (better ${m.best})`).join(', ')}. They are saved for Practice.` : 'No mistakes. Excellent game.'));
  session(h('div', { class: 'acts' }, h('button', { class: 'btn pri sm', onclick: () => startMode('arena') }, 'New game'), why === 'resign' ? null : h('button', { class: 'btn sm', onclick: () => arenaTakeback() }, icon('undo'), 'Take back'), bad.length ? h('button', { class: 'btn sm', onclick: () => startMode('practice') }, 'Practice mistakes') : null));
  renderPanel();
}
function addMistake(C, fen, san, from, to, why) {
  const id = `${C.id}|${fkey(fen)}|${san}`;
  const now = Date.now(); const old = P.mcards[id];
  P.mcards[id] = { ...(old || {}), id, course: C.id, fen, san, from, to, why, due: now, upd: now, retired: false };
  saveP(); Sync.putM(P.mcards[id]);
}
