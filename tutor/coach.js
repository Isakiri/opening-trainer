/* Chess Tutor — the AI coach: prompts, tools, Claude connection, chat panel with clickable moves. */
'use strict';

/* ================= coaching prompts ================= */
// Built from research on what good human coaches do (see README): teach the thinking, not just the move;
// one or two ideas at a time; concrete short lines; the student's own games first; ask before telling;
// honest, specific encouragement; turn every review into a few takeaways.
const COACH_BASE = `You are a chess coach inside a training app. Stockfish is your calculator; you are the teacher.

How you work:
- Never guess about the position. Call position_briefing before you make any claim about it, and check every move or line you mention with evaluate_moves or play_line. Only state lines the engine confirmed.
- Teach the thinking, not just the move. When a move was a mistake, name the thinking error behind it (didn't check what the opponent's last move threatened, didn't look at checks and captures first, hoped the opponent wouldn't see it, rushed in a winning position, played a natural-looking move without calculating) and give the habit that prevents it.
- One or two ideas per answer. Concrete beats vague: show a short line (2 to 4 moves) rather than general principles.
- Explain in human terms what an evaluation means ("White is winning, about a rook up in effect"), and why the best move works: what it attacks, what it stops, what it opens.
- Write every move in SAN with its move number, like 16.Qb8+ or 16...Nxb8, and a sequence like 16.Qb8+ Nxb8 17.Rd8#, so the app can make the moves clickable. Name squares plainly (e5, f7).
- Use draw_on_board to show the key idea with one to three arrows or highlighted squares. Use show_line_on_board when the answer is about a position a few moves ahead.
- When it helps, connect the position to the student's own patterns from get_student_profile (for example "this is the third time this month a knight fork came after a queen move"). Don't force it.
- Be honest and warm. Praise specific good decisions. Never mock a mistake: mistakes are the material we train on.
- Finish by calling suggest_followups with two or three short questions the student might want to ask next, written in the student's voice.
- Keep answers short: usually under 180 words. Use short bullet points with a bold lead-in when there are several reasons. Plain text and simple Markdown only.`;

const STYLES = {
  coach: { name: 'Coach', who: 'For club players', desc: 'A verdict, the key ideas, and short lines. Numbers when they help.', prompt: `Style: Coach (for club players).
Start with a one-line verdict that names the best move or the key idea. Then "Why it works" as two or three short bullet points. Then, in one or two sentences, what the natural alternatives allow, with their short lines. You may add a small table of the top candidate moves with their evaluations.` },
  trainer: { name: 'Trainer', who: 'For improving players', desc: 'Asks questions and gives hints so you find it yourself.', prompt: `Style: Trainer (Socratic, for improving players).
Don't give the answer straight away. First ask the student what they see: checks, captures and threats for both sides, or which piece is badly placed. Give hints in steps: first the theme (for example "look for a fork"), then the piece, then the square. Reveal the full answer only when the student asks for it, gets it right, or has tried twice. When they get it, explain why it works in two or three bullets and name the pattern so they can recognise it next time. If the student just wants a quick explanation of a move that was played, give it briefly and end with one question that makes them think.` },
  beginner: { name: 'Beginner', who: 'For casual players', desc: 'One idea in plain words. No numbers.', prompt: `Style: Beginner (for new and casual players).
Explain one idea only, in plain everyday words. Don't show evaluation numbers or long lines: at most one move and the reply. Say what the pieces are doing ("your knight on f3 is guarding the pawn on e5"). If a chess term is needed (fork, pin), explain it in a few words. Be encouraging and finish with one simple habit to remember.` },
};
function stylePrompt() { if (SET.style === 'custom' && SET.customPrompt.trim()) return 'Style (written by the student):\n' + SET.customPrompt.trim(); return (STYLES[SET.style] || STYLES.coach).prompt; }
function systemPrompt(ctx) {
  const lvl = S.profile.rating ? `The student is rated about ${S.profile.rating}${S.profile.name ? ' and is called ' + S.profile.name : ''}.` : 'The student\'s rating is unknown; assume a club player.';
  return `${COACH_BASE}\n\n${stylePrompt()}\n\n${lvl}\n\nWhere you are: ${ctx.where || 'an analysis board'}.`;
}

/* ================= tools the coach can call ================= */
function makeTools(ctx) {
  const T = [
    { name: 'position_briefing', description: 'Facts about the position currently on the board: side to move, material, phase, engine evaluation with the top candidate moves and lines, tactics in the best line, hanging pieces, checks and captures available, and the opponent\'s threat. Call this first.', inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: async () => briefing(ctx.fen(), { depth: SET.depth + 3, multipv: 3 }) },
    { name: 'evaluate_moves', description: 'Evaluate up to 5 candidate moves (SAN, legal in the current position) with the engine: score, grade compared with the best move, win chance lost, the best reply line, and tactical motifs.', inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string' }, description: 'Moves in SAN, e.g. ["Qb8+", "Qc3"]' } }, required: ['moves'], additionalProperties: false },
      execute: async ({ moves }) => evaluateMoves(ctx.fen(), moves || [], SET.depth + 2) },
    { name: 'play_line', description: 'Play a sequence of SAN moves from the current position and return a briefing of the position at the end. Use it for "what if" questions.', inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string' } } }, required: ['moves'], additionalProperties: false },
      execute: async ({ moves }) => { const g = new Chess(ctx.fen()); const played = []; for (const s of moves || []) { const m = safeMove(g, s); if (!m) return { error: `${s} is not legal after ${played.join(' ') || 'the current position'}`, played }; played.push(m.san); } return { played: sanLineText(ctx.fen(), played), briefing: await briefing(g.fen(), { depth: SET.depth + 1, multipv: 2 }) }; } },
    { name: 'list_legal_moves', description: 'List the legal moves in the current position, optionally only those of the piece on one square.', inputSchema: { type: 'object', properties: { square: { type: 'string' } }, additionalProperties: false },
      execute: async ({ square }) => { const g = new Chess(ctx.fen()); return { moves: g.moves(square ? { square } : undefined) }; } },
    { name: 'detect_tactics', description: 'Name the tactical motifs (fork, pin, skewer, discovered attack, mate, sacrifice, hanging piece...) in a line of SAN moves from the current position, or in the engine\'s best line if no moves are given.', inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string' } } }, additionalProperties: false },
      execute: async ({ moves }) => { const fen = ctx.fen(); let ucis; if (moves && moves.length) ucis = a2u(fen, moves); else { const a = await analyse(fen, { depth: SET.depth + 2, multipv: 1 }); ucis = a && a.lines[0] ? a.lines[0].pv : []; } const r = detectMotifs(fen, ucis); return { line: sanLineText(fen, uciLineToSan(fen, ucis, 7)), ...r }; } },
    { name: 'draw_on_board', description: 'Draw arrows and highlight squares on the student\'s board. Colors: green (good idea), red (threat or mistake), blue (alternative), yellow (attention). Replaces earlier drawings.', inputSchema: { type: 'object', properties: { arrows: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, color: { type: 'string', enum: ['green', 'red', 'blue', 'yellow'] } }, required: ['from', 'to'], additionalProperties: false } }, squares: { type: 'array', items: { type: 'object', properties: { square: { type: 'string' }, color: { type: 'string', enum: ['green', 'red', 'blue', 'yellow'] } }, required: ['square'], additionalProperties: false } } }, additionalProperties: false },
      execute: async ({ arrows, squares }) => { ctx.draw(arrows || [], squares || []); return { ok: true }; } },
    { name: 'show_line_on_board', description: 'Show the position after a sequence of SAN moves from the current position on the student\'s board (they can step back to the game).', inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string' } } }, required: ['moves'], additionalProperties: false },
      execute: async ({ moves }) => { const g = new Chess(ctx.fen()); const played = []; let last = null; for (const s of moves || []) { const m = safeMove(g, s); if (!m) break; played.push(m.san); last = [m.from, m.to]; } if (!played.length) return { error: 'no legal moves' }; ctx.showLine(g.fen(), last, sanLineText(ctx.fen(), played)); return { shown: sanLineText(ctx.fen(), played) }; } },
    { name: 'suggest_followups', description: 'Offer two or three short follow-up questions as buttons, in the student\'s voice.', inputSchema: { type: 'object', properties: { questions: { type: 'array', items: { type: 'string' } } }, required: ['questions'], additionalProperties: false },
      execute: async ({ questions }) => { ctx.followups((questions || []).slice(0, 3)); return { ok: true }; } },
    { name: 'get_student_profile', description: 'The student\'s rating, the strengths and focus areas from their player report (built from their own recent games), their most common mistake types, and this week\'s training focus.', inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: async () => studentProfile() },
  ];
  if (ctx.game) T.push({ name: 'get_game_context', description: 'The game being reviewed: players, ratings, result, opening, the moves with grades (best, inaccuracy, mistake, blunder), and the student\'s key mistakes with their likely cause.', inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: async () => gameContext(ctx.game(), ctx.ply ? ctx.ply() : null) });
  return T;
}
function studentProfile() {
  const r = getReport(); const p = S.plan;
  if (!r) return { rating: S.profile.rating || 'unknown', note: 'Not enough analysed games yet for a report.' };
  return { rating: r.rating, games_analysed: r.games, results: `${r.wins} wins, ${r.draws} draws, ${r.losses} losses`, accuracy: Math.round(r.accMe) + '% (opponents ' + Math.round(r.accThem) + '%)',
    strengths: r.strengths.map(k => AREAS[k].title), focus_areas: r.focus.map(k => AREAS[k].title), common_mistake_causes: r.causes.slice(0, 4).map(([c, n]) => `${CAUSE_NICE[c]} (${n})`),
    week_focus: p ? AREAS[p.focus].title : null, puzzle_themes: Object.entries(S.themes).map(([k, v]) => `${MOTIF_NICE[k] || k}: ${v.ok}/${v.ok + v.fail} solved`).slice(0, 8) };
}
function gameContext(gm, ply) {
  const mi = moveInfo(gm) || [];
  const moves = []; for (let i = 0; i < gm.sans.length; i++) { const x = mi[i]; moves.push((i % 2 === 0 ? (i / 2 + 1) + '.' : '') + gm.sans[i] + (x && x.grade !== 'ok' && x.grade !== 'best' ? `(${x.grade})` : '')); }
  return { white: `${gm.white}${gm.we ? ' (' + gm.we + ')' : ''}`, black: `${gm.black}${gm.be ? ' (' + gm.be + ')' : ''}`, student_plays: sideName(gm.me), result: gm.res, opening: gm.opening, time_control: gm.tc,
    current_move: ply != null && ply > 0 ? moveLabel(ply - 1, gm.sans[ply - 1]) + ' was just played' : 'start of the game', moves: moves.join(' '),
    student_mistakes: mi.filter(x => x.mine && x.causes).map(x => ({ move: moveLabel(x.ply, x.san), grade: x.grade, best_was: uciLineToSan(gameFens(gm).fens[x.ply], [x.best])[0], likely_cause: x.causes.map(c => CAUSE_NICE[c]).join(', ') })) };
}

/* ================= talking to Claude ================= */
// Inside Claude: the platform's sample() with page tools. On the website: the student's own Anthropic API key with the official SDK.
const AI = {
  sample: undefined,
  async backend() {
    if (SET.aiOff) return null;
    if (inClaude()) { if (this.sample === undefined) { try { this.sample = await window.claude.use('sample'); } catch { this.sample = null; } } if (this.sample) return 'claude'; }
    if (SET.aiKey) return 'key';
    return null;
  },
  async sdk() {
    if (!this._sdk) { const mod = await import('https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.23.0/+esm'); const Anthropic = mod.default || mod.Anthropic; this._sdk = new Anthropic({ apiKey: SET.aiKey, dangerouslyAllowBrowser: true }); this._key = SET.aiKey; }
    if (this._key !== SET.aiKey) { this._sdk = null; return this.sdk(); }
    return this._sdk;
  },
  // history: [{role, content:string}] ending with a user message. onText(fullText). onTool(name).
  async ask(history, ctx, { onText, onTool, signal } = {}) {
    const be = await this.backend(); if (!be) throw Object.assign(new Error('no-ai'), { code: 'no_ai' });
    const tools = makeTools(ctx).map(t => ({ ...t, execute: async inp => { onTool && onTool(t.name); try { return await t.execute(inp || {}); } catch (e) { console.warn('tool', t.name, e); return { error: String(e && e.message || e) }; } } }));
    const sys = systemPrompt(ctx);
    if (be === 'claude') {
      const input = history.map((m, i) => i === 0 && m.role === 'user' ? { role: 'user', content: `[Instructions for you as the coach]\n${sys}\n\n[Student]\n${m.content}` } : m);
      const r = await this.sample(input, { tools, modelTier: 'default', cache: false, signal, onText: x => onText && onText(x.text) });
      return r.text;
    }
    const client = await this.sdk();
    const msgs = history.map(m => ({ role: m.role, content: m.content }));
    const apiTools = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
    let text = '';
    for (let step = 0; step < 10; step++) {
      const params = { model: SET.aiModel || 'claude-opus-5-5', max_tokens: 16000, thinking: { type: 'adaptive' }, system: sys, messages: msgs, tools: apiTools };
      const prefix = text ? text + '\n\n' : '';
      const run = withFallback => {
        const st = withFallback ? client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal }) : client.messages.stream(params, { signal });
        let acc = '';
        st.on('text', d => { acc += d; onText && onText(prefix + acc); });
        return st.finalMessage();
      };
      let msg;
      try { msg = await run(!this.noFallback); }
      catch (e) { if (!this.noFallback && /fallback|beta|400/i.test(String(e && e.message || e))) { this.noFallback = true; msg = await run(false); } else throw e; }
      const t = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
      if (t) text = prefix + t;
      msgs.push({ role: 'assistant', content: msg.content });
      if (msg.stop_reason === 'refusal') return text || 'I can\'t help with that one.';
      if (msg.stop_reason !== 'tool_use') break;
      const results = await Promise.all(msg.content.filter(b => b.type === 'tool_use').map(async b => { const tool = tools.find(x => x.name === b.name); let out; try { out = tool ? await tool.execute(b.input) : { error: 'unknown tool' }; } catch (e) { out = { error: String(e) }; } return { type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out).slice(0, 12000) }; }));
      msgs.push({ role: 'user', content: results });
    }
    return text;
  },
  async once(prompt, ctx) { let out = ''; await this.ask([{ role: 'user', content: prompt }], ctx, { onText: t => { out = t; } }).then(t => { out = t || out; }); return out; },
};

/* ================= the engine coach (works with no AI at all) ================= */
async function engineExplain(kind, ctx) {
  const fen = ctx.fen(); const g = new Chess(fen); const stm = g.turn();
  const b = await briefing(fen, { depth: SET.depth + 2, multipv: 3 });
  const L = [];
  if (b.result) return b.result;
  if (kind === 'last' && ctx.lastMove) {
    const lm = ctx.lastMove();
    if (lm) {
      const words = { best: 'the engine\'s top choice', ok: 'a good move', inaccuracy: 'an inaccuracy', mistake: 'a mistake', blunder: 'a blunder' };
      L.push(`**${moveLabel(lm.ply, lm.san)}** was ${words[lm.grade] || 'played'}.`);
      if (lm.grade === 'mistake' || lm.grade === 'blunder' || lm.grade === 'inaccuracy') {
        const before = new Chess(lm.fenBefore); const bestSan = lm.best ? uciLineToSan(lm.fenBefore, [lm.best])[0] : null;
        if (bestSan) L.push(`- **Better was ${moveLabel(lm.ply, bestSan)}.** ${lm.pv && lm.pv.length ? 'The idea: ' + sanLineText(lm.fenBefore, uciLineToSan(lm.fenBefore, lm.pv, 5)) + '.' : ''}`);
        if (lm.causes) for (const c of lm.causes) L.push(`- **${CAUSE_NICE[c]}.** ${CAUSE_TIP[c]}`);
        if (lm.reply) L.push(`- The punishment: after ${moveLabel(lm.ply, lm.san)} the opponent can play ${moveLabel(lm.ply + 1, lm.reply)}.`);
        void before;
      }
    }
  }
  if (b.evaluation && b.evaluation.verdict) L.push(`**Position:** ${b.evaluation.verdict} (${b.evaluation.score}). ${b.material.balance[0].toUpperCase() + b.material.balance.slice(1)}. ${sideName(stm)} to move.`);
  if (b.candidates && b.candidates.length) {
    const c = b.candidates[0];
    L.push(`**Best now: ${c.move}** — ${c.line}.${b.onlyMove ? ' It\'s the only good move here.' : ''}`);
    if (b.tacticsInBestLine && b.tacticsInBestLine.length) L.push(`- Tactics in that line: ${b.tacticsInBestLine.map(x => MOTIF_NICE[x] || x).join(', ')}.${b.tacticNotes ? ' ' + b.tacticNotes.slice(0, 2).join('; ') + '.' : ''}`);
    for (const x of b.candidates.slice(1)) L.push(`- Also possible: ${x.line} (${x.score}, ${x.loss_vs_best} lost).`);
  }
  if (b.opponentThreat && typeof b.opponentThreat === 'object') L.push(`**Watch out:** ${b.opponentThreat.note}${b.opponentThreat.motifs.length ? ' (' + b.opponentThreat.motifs.map(x => MOTIF_NICE[x] || x).join(', ').toLowerCase() + ')' : ''}.`);
  const hp = b.hangingPieces; const mine = stm === 'w' ? hp.white : hp.black; const theirs = stm === 'w' ? hp.black : hp.white;
  if (mine.length) L.push(`- Loose ${sideName(stm)} pieces: ${mine.join(', ')}.`);
  if (theirs.length) L.push(`- Loose ${sideName(opp(stm))} pieces you can target: ${theirs.join(', ')}.`);
  if (b.candidates && b.candidates[0]) { const u = a2u(fen, [b.candidates[0].move])[0]; if (u) ctx.draw([{ from: u.slice(0, 2), to: u.slice(2, 4), color: 'green' }], []); }
  return L.join('\n');
}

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
// ctx: { where, fen(), game?(), ply?(), lastMove?(), fenAtPly?(ply), draw(arrows, squares), showLine(fen, last, label), preview(fen,lm,label,pin), hoverSquare(sq,on) }
function CoachPanel(ctx, opts = {}) {
  const log = h('div', { class: 'chat', 'aria-live': 'polite' });
  const input = h('textarea', { rows: 1, placeholder: 'Ask about this position or a move…', 'aria-label': 'Ask the coach' });
  const sendBtn = h('button', { class: 'btn pri', onclick: () => send(input.value) }, 'Send');
  const quick = h('div', { class: 'quick' });
  const styleSel = h('select', { 'aria-label': 'Coach style', onchange: () => { SET.style = styleSel.value; saveSet(); toast(`Coach style: ${styleSel.selectedOptions[0].textContent}`); } },
    Object.entries(STYLES).map(([k, s]) => h('option', { value: k }, s.name)), h('option', { value: 'custom' }, 'My prompt'));
  styleSel.value = SET.style;
  const history = []; let busy = false, ctrl = null;
  const el = h('div', { class: 'coachp' },
    h('div', { class: 'coach-head' }, h('b', {}, 'Coach'), h('span', { class: 'muted small', id: 'aiState' }, ''), h('span', { class: 'sp' }), styleSel),
    log, quick,
    h('div', { class: 'ask' }, input, sendBtn));
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });
  AI.backend().then(be => { const s = el.querySelector('#aiState'); if (s) s.textContent = be === 'claude' ? '· Claude' : be === 'key' ? '· Claude (your key)' : '· engine coach'; });
  function setQuick(list) {
    quick.innerHTML = '';
    for (const [label, fn] of list) quick.append(h('button', { class: 'btn sm', onclick: fn, disabled: busy }, label));
  }
  function defaultQuick() {
    const q = [];
    if (ctx.lastMove && ctx.lastMove()) q.push(['Explain last move', () => send('Explain the last move: was it good, and what was the idea or the problem?', 'last')]);
    q.push(['Explain position', () => send('Explain this position: who is better, what are the key ideas for both sides, and what should the side to move do?', 'pos')]);
    q.push(['What\'s the best move?', () => send('What\'s the best move here, and why?', 'pos')]);
    for (const x of (opts.extraQuick ? opts.extraQuick() : [])) q.push(x);
    setQuick(q);
  }
  function bubble(role, content) {
    const b = h('div', { class: 'msg ' + role });
    if (role === 'user') { const at = ctx.ply && ctx.ply() != null && ctx.game ? (ctx.ply() > 0 ? 'after ' + moveLabel(ctx.ply() - 1, ctx.game().sans[ctx.ply() - 1]) : 'start') : null; if (at) b.append(h('div', { class: 'at' }, '📍 ' + at)); b.append(h('div', {}, content)); }
    else b.append(content);
    log.append(b); log.scrollTop = log.scrollHeight; return b;
  }
  async function send(text, kind) {
    text = (text || '').trim(); if (!text || busy) return;
    input.value = ''; input.style.height = 'auto';
    bubble('user', text);
    const fenAtAsk = ctx.fen();
    const body = h('div', { class: 'body' }); const chips = h('div', { class: 'chips' }); const msg = bubble('coach', h('div', {}, chips, body));
    body.append(h('span', { class: 'typing' }, 'Thinking…'));
    busy = true; setQuick([]); sendBtn.disabled = true;
    const fctx = Object.create(ctx); fctx.fen = () => fenAtAsk;
    let follow = [];
    fctx.followups = qs => { follow = qs; };
    const render = t => { body.innerHTML = ''; body.append(renderCoachText(t || '…', fctx)); log.scrollTop = log.scrollHeight; };
    let answer = '';
    try {
      const be = await AI.backend();
      if (!be) {
        answer = await engineExplain(kind === 'last' ? 'last' : 'pos', fctx);
        if (!kind) answer = '_The AI coach isn\'t connected, so here is what the engine sees. Open Settings → AI coach to connect Claude for full answers to any question._\n\n' + answer;
        render(answer);
      } else {
        history.push({ role: 'user', content: `${text}\n\n(Position on the board, FEN: ${fenAtAsk}${ctx.game && ctx.ply ? `; this is the game position after ply ${ctx.ply()}` : ''})` });
        ctrl = new AbortController();
        answer = await AI.ask(history, fctx, { signal: ctrl.signal, onText: t => render(t), onTool: name => { if (![...chips.children].some(c => c.dataset.n === name)) chips.append(h('span', { class: 'chip', 'data-n': name }, '✓ ' + name)); } });
        render(answer); history.push({ role: 'assistant', content: answer || '(no answer)' });
      }
    } catch (e) {
      console.warn(e);
      if (history.length && history[history.length - 1].role === 'user') history.pop();
      const m = String(e && (e.message || e.code) || e);
      if (e && e.code === 'not_granted') { render('Claude access wasn\'t granted for this page, so here is the engine\'s view.\n\n' + await engineExplain('pos', fctx)); }
      else if (/401|authentication|invalid x-api-key/i.test(m)) render('Your Anthropic API key was rejected. Check it in Settings → AI coach.');
      else if (/rate/i.test(m)) render('The AI is busy (rate limited). Try again in a minute. Meanwhile, here is the engine\'s view:\n\n' + await engineExplain('pos', fctx));
      else render('Something went wrong talking to the coach (' + m.slice(0, 120) + '). Here is the engine\'s view instead:\n\n' + await engineExplain('pos', fctx));
    }
    busy = false; sendBtn.disabled = false;
    if (follow.length) { const f = h('div', { class: 'follow' }); for (const q of follow) f.append(h('button', { class: 'btn sm', onclick: () => send(q) }, q)); msg.append(f); log.scrollTop = log.scrollHeight; }
    defaultQuick();
  }
  defaultQuick();
  if (opts.greeting) bubble('coach', renderCoachText(opts.greeting, ctx));
  return { el, send, refresh: defaultQuick, clear: () => { log.innerHTML = ''; history.length = 0; }, say: t => bubble('coach', renderCoachText(t, ctx)), stop: () => ctrl && ctrl.abort() };
}
