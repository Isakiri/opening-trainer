/* Chess Tutor — the coach panel. Everything it says comes from Stockfish and board facts (insight.js): no AI, no API key. */
'use strict';
const LEVELS = { simple: { name: 'Simple', desc: 'One idea at a time, in plain words, no numbers.' }, club: { name: 'Club', desc: 'The verdict, the key reasons and short lines.' }, detailed: { name: 'Detailed', desc: 'More reasons, every candidate move and longer lines.' } };

/* ================= rendering coach text: simple Markdown with clickable moves and squares ================= */
const SAN_RE = /(\d+)(\.\.\.|\.|…)\s?((?:O-O-O|O-O|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?)[+#]?)|\b((?:O-O-O|O-O|[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[NBRQ])?|[a-h][1-8]=[NBRQ])[+#]?)(?![\w])|\b([a-h][1-8])\b/g;
function renderCoachText(text, ctx) {
  const root = h('div', { class: 'md' });
  const lines = text.replace(/\r/g, '').split('\n');
  let list = null, table = null, para = [];
  const flushPara = () => { if (para.length) { root.append(h('p', {}, inline(para.join(' '), ctx))); para = []; } };
  for (let raw of lines) {
    const line = raw.trimEnd();
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flushPara(); list = null;
      const cells = line.trim().slice(1, -1).split('|').map(c => c.trim());
      if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
      if (!table) { table = h('table', { class: 'mdt' }); root.append(table); table.append(h('tr', {}, cells.map(c => h('th', {}, inline(c, ctx))))); }
      else table.append(h('tr', {}, cells.map(c => h('td', {}, inline(c, ctx)))));
      continue;
    } else table = null;
    const li = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (li && !/^\s*\d+\.\s*[NBRQKa-hO]/.test(line.trim()) || (li && /^\s*[-*•]/.test(line))) { flushPara(); if (!list) { list = h('ul'); root.append(list); } list.append(h('li', {}, inline(li[1], ctx))); continue; }
    const hd = line.match(/^#{1,4}\s+(.*)$/);
    if (hd) { flushPara(); list = null; root.append(h('h4', {}, inline(hd[1], ctx))); continue; }
    if (!line.trim()) { flushPara(); list = null; continue; }
    list = null; para.push(line.trim());
  }
  flushPara();
  return root;
}
function inline(text, ctx) {
  const frag = document.createDocumentFragment();
  // bold/italic split first
  const parts = text.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/g);
  let chain = null; // running position for unnumbered moves that continue a line
  for (const part of parts) {
    if (!part) continue;
    let target = frag, body = part;
    if (/^\*\*.*\*\*$/.test(part) || /^__.*__$/.test(part)) { target = h('b'); frag.append(target); body = part.slice(2, -2); }
    else if (/^`.*`$/.test(part)) { target = h('code'); frag.append(target); body = part.slice(1, -1); }
    let last = 0; SAN_RE.lastIndex = 0; let m;
    while ((m = SAN_RE.exec(body))) {
      if (m.index > last) { const gap = body.slice(last, m.index); target.append(gap.replace(/\*([^*]+)\*/g, '$1')); if (/\S/.test(gap)) chain = null; }
      last = m.index + m[0].length;
      if (m[6] && chain) { const g = new Chess(chain.fen()); const mv = safeMove(g, m[6]); if (mv) { m[4] = m[6]; m[6] = null; } }
      if (m[6]) { // a square
        target.append(h('span', { class: 'sqref', onmouseenter: () => ctx.hoverSquare && ctx.hoverSquare(m[6], true), onmouseleave: () => ctx.hoverSquare && ctx.hoverSquare(m[6], false) }, m[6]));
        continue;
      }
      const san = m[3] || m[4]; const numbered = !!m[3];
      let res = null;
      if (numbered) {
        const ply = (+m[1] - 1) * 2 + (m[2] === '.' ? 0 : 1);
        const bases = [];
        if (chain && plyOf(chain.fen()) === ply) bases.push(chain.fen());
        if (ctx.fenAtPly) { const f = ctx.fenAtPly(ply); if (f) bases.push(f); }
        const cur = ctx.fen(); if (plyOf(cur) === ply) bases.push(cur);
        if (ctx.baseFen && plyOf(ctx.baseFen()) === ply) bases.push(ctx.baseFen());
        for (const f of bases) { const g = new Chess(f); const mv = safeMove(g, san); if (mv) { res = { g, mv }; break; } }
      } else {
        if (chain) { const g = new Chess(chain.fen()); const mv = safeMove(g, san); if (mv) res = { g, mv }; }
        if (!res) { const g = new Chess(ctx.fen()); const mv = safeMove(g, san); if (mv) res = { g, mv }; }
      }
      if (!res) { target.append(m[0]); chain = null; continue; }
      chain = res.g;
      const fenAfter = res.g.fen(), lm = [res.mv.from, res.mv.to], label = m[0];
      target.append(h('span', { class: 'mvref', tabindex: 0, role: 'button', title: 'Show on the board',
        onmouseenter: () => ctx.preview(fenAfter, lm, label, false), onmouseleave: () => ctx.preview(null),
        onclick: () => ctx.preview(fenAfter, lm, label, true), onkeydown: e => { if (e.key === 'Enter') ctx.preview(fenAfter, lm, label, true); } }, label));
    }
    if (last < body.length) target.append(body.slice(last).replace(/\*([^*]+)\*/g, '$1'));
  }
  return frag;
}

/* ================= the coach panel ================= */
// ctx: { where, fen(), game?(), ply?(), lastMove?(), fenAtPly?(ply), draw(arrows, squares), showLine(fen, last, label), preview(fen,lm,label,pin), hoverSquare(sq,on),
//        startQuiz?(onMove(san) -> Promise), endQuiz?(), pauseEngine?(), resumeEngine?() }
function CoachPanel(ctx, opts = {}) {
  const log = h('div', { class: 'chat', 'aria-live': 'polite' });
  const input = h('input', { type: 'text', placeholder: 'Ask: "why not Nf3?", "threats", "plan", "hint"…', 'aria-label': 'Ask the coach' });
  const sendBtn = h('button', { class: 'btn sm pri', onclick: () => send(input.value) }, 'Ask');
  const quick = h('div', { class: 'quick' });
  const lvlSel = h('select', { class: 'sm', 'aria-label': 'How much detail', title: 'How much detail', onchange: () => { SET.level = lvlSel.value; saveSet(); toast(`Coach: ${LEVELS[SET.level].name.toLowerCase()} answers`); } },
    Object.entries(LEVELS).map(([k, s]) => h('option', { value: k }, s.name)));
  lvlSel.value = lvl();
  let busy = false, hintFen = null, hintLevel = 0, quiz = null, chatFen = null;
  const el = h('div', { class: 'coachp' },
    h('div', { class: 'coach-head' }, h('b', {}, 'Coach'), h('span', { class: 'pill eng' }, 'Stockfish 19'), h('span', { class: 'sp' }), lvlSel),
    log, quick, h('form', { class: 'ask', onsubmit: e => { e.preventDefault(); send(input.value); } }, input, sendBtn));
  function setQuick(list_) { quick.innerHTML = ''; for (const [label, fn, cls] of list_) quick.append(h('button', { type: 'button', class: 'btn sm ' + (cls || ''), onclick: fn, disabled: busy }, label)); }
  function defaultQuick() {
    const q = [['Explain position', () => run('Explain position', 'pos')], ['Best move?', () => run('Best move?', 'best')], ['Plan?', () => run('What\'s the plan?', 'plan')], ['Threats?', () => run('Threats?', 'threats')]];
    if (ctx.lastMove && ctx.lastMove()) q.push(['Judge last move', () => run('Judge the last move', 'last')]);
    q.push(['Hint', () => run('Hint', 'hint')]);
    if (ctx.startQuiz) q.push(['Quiz me', () => startQuiz()]);
    for (const x of (opts.extraQuick ? opts.extraQuick() : [])) q.push(x);
    setQuick(q);
  }
  function bubble(role, content) {
    const b = h('div', { class: 'msg ' + role });
    if (role === 'user') { const at = ctx.ply && ctx.ply() != null && ctx.game ? (ctx.ply() > 0 ? 'after ' + moveLabel(ctx.ply() - 1, ctx.game().sans[ctx.ply() - 1]) : 'start') : null; b.append(h('div', {}, content)); if (at) b.append(h('div', { class: 'at' }, at)); }
    else b.append(content);
    log.append(b); log.scrollTop = log.scrollHeight; return b;
  }
  // what did the student ask?
  function parse(text) {
    const t = text.trim(); const low = t.toLowerCase();
    const g = new Chess(ctx.fen());
    const tok = t.match(/\b(O-O-O|O-O|0-0-0|0-0|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[NBRQ])?[+#]?)/g) || [];
    for (const x of tok) { const san = x.replace(/0/g, 'O'); const m = safeMove(new Chess(g.fen()), san); if (m && !/^[a-h][1-8]$/.test(x) || (m && /\b(play|push|move|about|not|why)\b/.test(low))) return { kind: 'cand', san: m.san }; }
    if (/threat|danger|attack(ing)? me|safe/.test(low)) return { kind: 'threats' };
    if (/plan|idea|what should|how (do|should) i|strategy/.test(low)) return { kind: 'plan' };
    if (/hint|clue|help me find/.test(low)) return { kind: 'hint' };
    if (/quiz|test me/.test(low)) return { kind: 'quiz' };
    if (/last move|was .* (good|bad|mistake)|judge|my move|that move|why did|mistake|blunder/.test(low) && ctx.lastMove && ctx.lastMove()) return { kind: 'last' };
    if (/best|top move|engine|what (move|to play)|which move/.test(low)) return { kind: 'best' };
    return { kind: 'pos', unknown: !/explain|position|who|better|eval|winning|losing|equal/.test(low) };
  }
  async function answer(kind, extra) {
    if (kind === 'pos') return coachExplainPosition(ctx);
    if (kind === 'best') return coachBestMove(ctx);
    if (kind === 'plan') return coachPlan(ctx);
    if (kind === 'threats') return coachThreats(ctx);
    if (kind === 'last') return coachJudge(ctx, ctx.lastMove());
    if (kind === 'cand') return coachCandidate(ctx, extra);
    if (kind === 'hint') { const f = ctx.fen(); if (f !== hintFen) { hintFen = f; hintLevel = 0; } hintLevel++; return coachHint(ctx, hintLevel); }
    return coachExplainPosition(ctx);
  }
  async function run(label, kind, extra, note) {
    if (busy) return;
    if (chatFen && ctx.fen() !== chatFen) log.innerHTML = ''; // a new position: start a fresh conversation
    chatFen = ctx.fen();
    bubble('user', label);
    const body = h('div', { class: 'body' }, h('span', { class: 'typing' }, 'Stockfish is thinking…'));
    const msg = bubble('coach', body);
    busy = true; setQuick([]); sendBtn.disabled = true;
    ctx.pauseEngine && ctx.pauseEngine();
    const fenAtAsk = ctx.fen(); const fctx = Object.create(ctx); fctx.fen = () => fenAtAsk;
    let txt;
    try { txt = await answer(kind, extra); } catch (e) { console.warn(e); txt = 'Something went wrong while checking that position. Try again.'; }
    if (note) txt = note + '\n\n' + txt;
    body.innerHTML = ''; body.append(renderCoachText(txt, fctx));
    if (kind === 'hint' && hintLevel < 4) msg.append(h('div', { class: 'follow' }, h('button', { class: 'btn sm', onclick: () => run('Another hint', 'hint') }, hintLevel === 3 ? 'Show me the move' : 'Another hint')));
    log.scrollTop = log.scrollHeight;
    busy = false; sendBtn.disabled = false; ctx.resumeEngine && ctx.resumeEngine(); defaultQuick();
  }
  function send(text) {
    text = (text || '').trim(); if (!text || busy) return; input.value = '';
    const p = parse(text);
    if (p.kind === 'quiz') return startQuiz();
    run(text, p.kind, p.san, p.unknown ? '_I answer from Stockfish, so I can explain the position, the best move, a plan, threats, judge a move, or tell you about any move you name ("what about Bc4?"). Here\'s the position:_' : null);
  }
  // quiz: find the best move yourself; the board takes your answer
  async function startQuiz() {
    if (busy || !ctx.startQuiz) return;
    const fen = ctx.fen(); const g = new Chess(fen); if (g.isGameOver()) return;
    quiz = { fen, tries: 0 };
    if (chatFen && fen !== chatFen) log.innerHTML = ''; chatFen = fen;
    bubble('user', 'Quiz me');
    bubble('coach', renderCoachText(`**Your turn.** Find the best move for ${sideName(g.turn())} and play it on the board. Check the forcing moves first: checks, captures and threats.`, ctx));
    setQuick([['Hint', () => run('Hint', 'hint')], ['Give up', () => { endQuiz(); run('Show me the answer', 'best'); }], ['Stop quiz', () => { endQuiz(); defaultQuick(); }, 'ghost']]);
    ctx.startQuiz(async san => {
      if (!quiz) return false;
      const r = await evaluateMoves(quiz.fen, [san], SET.depth + 3); const x = r.moves[0]; const lost = parseFloat(x.win_chance_lost) || 0;
      if (lost < 4) { beep('good'); bubble('coach', renderCoachText(`**✓ ${san} — well found!**${quiz.tries ? '' : ' First try.'}\n\n` + await coachCandidate(Object.assign(Object.create(ctx), { fen: () => quiz.fen, draw: () => {} }), san).then(t => t.split('\n').slice(1).join('\n')), ctx)); endQuiz(); defaultQuick(); return true; }
      beep('bad'); quiz.tries++;
      bubble('coach', renderCoachText(`**✗ ${san} isn't it** (${x.score}).${x.best_reply_line ? ` The answer to it: ${x.best_reply_line}.` : ''} ${quiz.tries >= 2 ? 'Take a hint?' : 'Try again.'}`, ctx));
      return false;
    });
  }
  function endQuiz() { quiz = null; ctx.endQuiz && ctx.endQuiz(); }
  defaultQuick();
  if (opts.greeting) bubble('coach', renderCoachText(opts.greeting, ctx));
  return { el, send, run, refresh: () => { if (!quiz) defaultQuick(); }, clear: () => { log.innerHTML = ''; }, say: t => bubble('coach', renderCoachText(t, ctx)), stop: () => { endQuiz(); }, inQuiz: () => !!quiz, endQuiz };
}
