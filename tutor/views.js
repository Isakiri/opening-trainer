/* Chess Tutor — screens: Today, Games, Review, Report, Coach board, Settings, and routing. */
'use strict';
let VIEW = null, cleanup = null;
const VIEWS = {};
function go(view, arg) {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  Engine.stopTag('eval'); Engine.stopTag('play'); Engine.stopTag('coach');
  VIEW = view;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.go === view || (b.dataset.go === 'train' && ['puzzles', 'ghost', 'ton', 'spar'].includes(view)) || (b.dataset.go === 'games' && view === 'review')));
  const main = $('#main'); main.innerHTML = ''; main.className = 'v-' + view;
  const c = (VIEWS[view] || VIEWS.home)(arg || {});
  if (typeof c === 'function') cleanup = c;
  window.scrollTo({ top: 0 });
  try { history.replaceState(null, '', '#' + view + (arg && arg.id ? '/' + encodeURIComponent(arg.id) : '')); } catch {}
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); go(b.dataset.go); } });
function askYes(title, text, yes, fn) { const close = modal(title, h('p', {}, text), h('div', { class: 'row' }, h('button', { class: 'btn red', onclick: () => { close(); fn(); } }, yes))); }
const Btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: fn }, label);
const pill = (t, cls = '') => h('span', { class: 'pill ' + cls }, t);

/* ================= Today ================= */
VIEWS.home = () => {
  const main = $('#main');
  const n = Object.keys(S.games).length;
  if (!n && !S.profile.skipSetup) return renderSetup(main);
  const rep = getReport(); const plan = buildPlan(); const td = plan.days.find(d => d.date === today());
  const st = streak();
  main.append(h('div', { class: 'kicker' }, new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
    h('h1', {}, `${greet()}${S.profile.name ? ', ' + S.profile.name : ''}.`),
    h('p', { class: 'lead' }, rep ? `This week we're working on `  : 'Your coach builds a plan from your own games. ', rep ? h('b', {}, AREAS[plan.focus].title.toLowerCase()) : null, rep ? '. A few minutes a day is enough.' : 'Import some games to get your player report.'));
  const grid = h('div', { class: 'today' });
  // today's tasks
  const tasks = h('div', { class: 'card tasks' }, h('div', { class: 'card-k' }, 'Today'), h('h3', {}, td ? 'Your training for today' : 'Rest day'));
  if (td) for (const t of td.tasks) {
    const T = TASKS[t.kind]; const done = t.done >= t.n;
    tasks.append(h('div', { class: 'task' + (done ? ' done' : '') },
      h('span', { class: 'tick' }, done ? '✓' : ''),
      h('div', { class: 'tmain' }, h('b', {}, T.label), h('small', {}, done ? 'Done' : `${t.done}/${t.n} ${t.n === 1 ? T.unit : T.unit + 's'}`)),
      h('button', { class: 'btn sm' + (done ? '' : ' pri'), onclick: () => go(T.view, T.arg) }, done ? 'Again' : t.done ? 'Continue' : 'Start')));
  }
  // week strip
  const wk = h('div', { class: 'week' });
  for (const d of plan.days) {
    const done = d.tasks.every(t => t.done >= t.n), started = d.tasks.some(t => t.done > 0); const isT = d.date === today(); const past = d.date < today();
    wk.append(h('div', { class: 'wd' + (isT ? ' today' : '') + (done ? ' done' : started ? ' started' : past ? ' missed' : '') }, h('small', {}, new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })), h('i', {}, done ? '✓' : started ? '•' : '')));
  }
  tasks.append(h('div', { class: 'card-k', style: 'margin-top:16px' }, 'This week'), wk, h('p', { class: 'muted small' }, `Streak: ${st} day${st === 1 ? '' : 's'}${st >= 3 ? ' 🔥' : ''}. `, h('a', { href: '#plan', 'data-go': 'plan' }, 'See the whole week')));
  grid.append(tasks);
  // report snapshot
  const side = h('div', { class: 'col' });
  if (rep) {
    const f = rep.areas.find(a => a.key === plan.focus);
    side.append(h('div', { class: 'card focus' }, h('div', { class: 'card-k' }, 'This week\'s focus'), h('h3', {}, AREAS[plan.focus].title), h('p', {}, AREAS[plan.focus].desc),
      f ? cmpBar(f) : null, h('div', { class: 'row' }, Btn('Open your report', () => go('report'), 'sm'))));
  } else {
    const a = AN.queue.length;
    side.append(h('div', { class: 'card' }, h('div', { class: 'card-k' }, 'Player report'), h('h3', {}, a ? 'Analysing your games…' : 'Import a few more games'), h('p', { class: 'muted' }, a ? `${a} game${a === 1 ? '' : 's'} left. Your report appears after 3 or more are done.` : 'Your report needs at least 3 analysed games.'), Btn('Go to Games', () => go('games'), 'sm')));
  }
  const toReview = Object.values(S.games).filter(g => g.an && g.an.done && !g.reviewed && g.src !== 'spar').sort((a, b) => b.ts - a.ts).slice(0, 3);
  if (toReview.length) side.append(h('div', { class: 'card' }, h('div', { class: 'card-k' }, 'New games to review'), toReview.map(gameRow)));
  side.append(h('div', { class: 'card quicklinks' }, h('div', { class: 'card-k' }, 'Jump in'),
    h('div', { class: 'qgrid' }, [['Analysis board', 'coach', '💬'], ['Puzzles', 'puzzles', '🧩'], ['Ghost puzzles', 'ghost', '👻'], ['Tactic or not?', 'ton', '❓'], ['Sparring partner', 'spar', '♟'], ['Openings', null, '📖']].map(([l, v, i]) =>
      v ? h('button', { class: 'ql', onclick: () => go(v) }, h('span', {}, i), l) : h('a', { class: 'ql', href: OPENINGS_URL, target: '_blank', rel: 'noopener' }, h('span', {}, i), l)))));
  grid.append(side);
  main.append(grid);
};
const OPENINGS_URL = '../';
function greet() { const hr = new Date().getHours(); return hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; }
function cmpBar(a) {
  const max = a.better === 'lower' ? Math.max(a.me, a.them) * 1.3 || 1 : (a.key === 'opening' || a.key === 'middlegame' || a.key === 'endgame' ? 100 : 100);
  const bar = (v, cls, label) => h('div', { class: 'cmp-row' }, h('small', {}, label), h('div', { class: 'cmp-track' }, h('i', { class: cls, style: `width:${clamp(100 * v / max, 2, 100)}%` })), h('b', {}, fmtArea(a, v)));
  return h('div', { class: 'cmp' }, bar(a.me, 'me', 'You'), bar(a.them, 'them', 'Opponents'), h('small', { class: 'muted' }, a.unit + (a.better === 'lower' ? ' (lower is better)' : '')));
}
function renderSetup(main) {
  const li = h('input', { placeholder: 'Lichess username', value: S.profile.lichess, 'aria-label': 'Lichess username' });
  const cc = h('input', { placeholder: 'Chess.com username', value: S.profile.chesscom, 'aria-label': 'Chess.com username' });
  const nm = h('input', { placeholder: 'What should the coach call you?', value: S.profile.name, 'aria-label': 'Your name' });
  const mins = h('select', { 'aria-label': 'Minutes per day' }, [10, 15, 20, 30, 45].map(m => h('option', { value: m }, `${m} minutes a day`))); mins.value = S.profile.minutes;
  const styles = h('div', { class: 'stylepick' }, Object.entries(LEVELS).map(([k, s]) => h('button', { class: 'stylebtn' + (lvl() === k ? ' on' : ''), onclick: e => { SET.level = k; saveSet(); styles.querySelectorAll('.stylebtn').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, h('b', {}, s.name), h('span', {}, s.desc))));
  const status = h('p', { class: 'muted small' });
  const go_ = async () => {
    S.profile.lichess = li.value.trim(); S.profile.chesscom = cc.value.trim(); S.profile.name = nm.value.trim(); S.profile.minutes = +mins.value; saveS(true);
    if (!S.profile.lichess && !S.profile.chesscom) { status.textContent = 'Add at least one username, or skip and paste games later.'; return; }
    status.textContent = 'Importing…';
    try { const n = await importAll(30, t => { status.textContent = t; }); toast(`Imported ${n} games. Analysis has started.`); go('games'); }
    catch (e) { status.textContent = e.message || String(e); }
  };
  main.append(h('div', { class: 'hero' },
    h('div', { class: 'kicker' }, 'Your personal chess tutor · free, runs in your browser'),
    h('h1', { class: 'big' }, 'Let\'s get to know ', h('em', {}, 'your'), ' game.'),
    h('p', { class: 'lead' }, 'Connect your games and the tutor analyses them, writes your player report, and builds a short daily plan around what will help you most: puzzles from your own mistakes, visualisation, "tactic or not?", and games against a sparring partner at your level. Ask the coach about any move: every answer comes from Stockfish, with no account and no API key.')),
    h('div', { class: 'card setup' },
      h('div', { class: 'grid2' }, h('label', {}, 'Lichess', li), h('label', {}, 'Chess.com', cc), h('label', {}, 'Your name (optional)', nm), h('label', {}, 'Time per day', mins)),
      h('div', { class: 'card-k', style: 'margin-top:14px' }, 'How much should the coach tell you?'), styles,
      h('div', { class: 'row', style: 'margin-top:14px' }, Btn('Import my last 30 games', go_, 'pri'), Btn('Skip for now', () => { S.profile.skipSetup = true; S.profile.name = nm.value.trim(); saveS(true); go('home'); }, 'ghost')), status));
}
async function importAll(max, onStatus) {
  let all = []; const errs = [];
  if (S.profile.lichess) { try { all = all.concat(await importLichess(S.profile.lichess, max, onStatus)); } catch (e) { errs.push('Lichess: ' + friendlyNetErr(e)); } }
  if (S.profile.chesscom) { try { all = all.concat(await importChessCom(S.profile.chesscom, max, onStatus)); } catch (e) { errs.push('Chess.com: ' + friendlyNetErr(e)); } }
  if (!all.length && errs.length) throw new Error(errs.join(' · '));
  const n = addGames(all);
  if (errs.length) toast(errs.join(' · '));
  return n;
}
function friendlyNetErr(e) { const m = e && e.message || String(e); return /Failed to fetch|NetworkError|Load failed|blocked/i.test(m) ? 'couldn\'t reach the site from here. Paste your games as PGN instead, or open the tutor\'s website version.' : m; }

/* ================= Plan ================= */
VIEWS.plan = () => {
  const main = $('#main'); const plan = buildPlan(); const rep = getReport();
  main.append(h('div', { class: 'kicker' }, 'Week of ' + new Date(plan.week + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' })),
    h('h1', {}, 'Your plan for the week'),
    h('p', { class: 'lead' }, 'Main focus: ', h('b', {}, AREAS[plan.focus].title), '. Second: ', AREAS[plan.second] ? AREAS[plan.second].title : '—', '. ', rep ? 'Chosen from your player report.' : 'A starting focus until your report is ready.'),
    h('div', { class: 'row' }, Btn('Rebuild the plan', () => { buildPlan(true); go('plan'); }, 'sm'), h('label', { class: 'inline' }, 'Time per day ', (() => { const s = h('select', { onchange: () => { S.profile.minutes = +s.value; saveS(); buildPlan(true); go('plan'); } }, [10, 15, 20, 30, 45].map(m => h('option', { value: m }, m + ' min'))); s.value = S.profile.minutes; return s; })())));
  const list = h('div', { class: 'days' });
  for (const d of plan.days) {
    const isT = d.date === today(); const done = d.tasks.every(t => t.done >= t.n);
    list.append(h('div', { class: 'card day' + (isT ? ' today' : '') },
      h('div', { class: 'dhead' }, h('b', {}, new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' })), done ? pill('done', 'ok') : isT ? pill('today', 'acc') : d.date < today() ? pill(d.tasks.some(t => t.done) ? 'started' : 'missed') : pill('coming up')),
      d.tasks.map(t => h('div', { class: 'dt' + (t.done >= t.n ? ' done' : '') }, h('span', {}, (t.done >= t.n ? '✓ ' : '○ ') + TASKS[t.kind].label), h('small', {}, `${t.done}/${t.n}`), isT && t.done < t.n ? h('button', { class: 'btn sm', onclick: () => go(TASKS[t.kind].view, TASKS[t.kind].arg) }, 'Start') : null))));
  }
  main.append(list, h('p', { class: 'muted small' }, 'Why this mix: good coaches work on your own weaknesses first, in short regular sessions, with active practice (finding moves yourself) rather than watching. Each day mixes calculation, visualisation and real games so the skill transfers to your play.'));
};

/* ================= Games ================= */
function gameRow(gm) {
  const s = myScore(gm); const sum = gm.sum ? gm.sum[gm.me] : null;
  const st = gm.an && gm.an.done ? (gm.reviewed ? pill('reviewed', 'ok') : pill('ready to review', 'acc')) : AN.cur === gm.id ? pill(`analysing ${Math.round((gm.an && gm.an.prog || 0) * 100)}%`) : pill(AN.queue.includes(gm.id) ? 'queued' : 'not analysed');
  return h('div', { class: 'grow', onclick: () => go('review', { id: gm.id }), role: 'button', tabindex: 0, onkeydown: e => { if (e.key === 'Enter') go('review', { id: gm.id }); } },
    h('span', { class: 'res r' + (s === 1 ? 'w' : s === 0 ? 'l' : 'd') }, s === 1 ? 'W' : s === 0 ? 'L' : '½'),
    h('div', { class: 'gmain' }, h('b', {}, `vs ${oppName(gm)}${oppRating(gm) ? ' (' + oppRating(gm) + ')' : ''}`), h('small', {}, [gm.date, gm.src === 'spar' ? 'sparring' : gm.speed || gm.tc, sideName(gm.me), gm.opening].filter(Boolean).join(' · '))),
    sum ? h('div', { class: 'gacc' }, h('b', {}, sum.acc + '%'), h('small', {}, sum.blunders ? plural(sum.blunders, 'blunder') : sum.mistakes ? plural(sum.mistakes, 'mistake') : 'clean')) : null, st);
}
VIEWS.games = () => {
  const main = $('#main');
  const user = h('input', { placeholder: 'Username', 'aria-label': 'Username', value: S.profile.lichess || S.profile.chesscom });
  const site = h('select', { 'aria-label': 'Site' }, h('option', { value: 'lichess' }, 'Lichess'), h('option', { value: 'chesscom' }, 'Chess.com')); if (!S.profile.lichess && S.profile.chesscom) site.value = 'chesscom';
  site.onchange = () => { user.value = site.value === 'lichess' ? S.profile.lichess : S.profile.chesscom; };
  const cnt = h('select', { 'aria-label': 'How many games' }, [10, 30, 50, 100].map(n => h('option', { value: n }, `last ${n}`))); cnt.value = 30;
  const status = h('span', { class: 'muted small' });
  const imp = async () => {
    const u = user.value.trim(); if (!u) { toast('Enter a username'); return; }
    if (site.value === 'lichess') S.profile.lichess = u; else S.profile.chesscom = u; saveS();
    status.textContent = 'Importing…';
    try { const list = site.value === 'lichess' ? await importLichess(u, +cnt.value, t => { status.textContent = t; }) : await importChessCom(u, +cnt.value, t => { status.textContent = t; }); const n = addGames(list); status.textContent = n ? `Added ${n} new game${n === 1 ? '' : 's'}. Analysing in the background.` : 'No new games.'; renderList(); }
    catch (e) { status.textContent = friendlyNetErr(e); }
  };
  const paste = () => {
    const ta = h('textarea', { rows: 10, placeholder: '[Event "..."]\n[White "..."]\n...\n1. e4 e5 2. Nf3 ...' });
    const me = h('input', { placeholder: 'Your name in these games', value: S.profile.lichess || S.profile.chesscom });
    const close = modal('Paste games (PGN)', h('p', { class: 'muted' }, 'Paste one or many games. From Lichess: Share & export → PGN. From Chess.com: Share → PGN.'), ta, h('label', {}, 'Your name in these games ', me),
      h('div', { class: 'row' }, Btn('Add games', () => { const list = splitPgns(ta.value).map(p => gameFromPgn(p, me.value.trim())).filter(Boolean); if (!list.length) { toast('No games found in that text.'); return; } const n = addGames(list); close(); toast(`Added ${n} game${n === 1 ? '' : 's'}`); renderList(); }, 'pri')));
  };
  const prog = h('div', { class: 'anprog' });
  const listEl = h('div', { class: 'glist' });
  main.append(h('h1', {}, 'Your games'), h('p', { class: 'lead' }, 'The tutor analyses every game with Stockfish, finds your mistakes and why they happened, and turns them into training.'),
    h('div', { class: 'card importer' }, h('div', { class: 'row' }, site, user, cnt, Btn('Import', imp, 'pri'), Btn('Paste PGN', paste), Btn('Load PGN file', loadFile)), status,
      inClaude() ? h('p', { class: 'muted small' }, 'Inside Claude the page can\'t reach Lichess or Chess.com directly. Download your games as a PGN file instead (on Lichess: ', h('a', { href: 'https://lichess.org/api/games/user/' + encodeURIComponent(S.profile.lichess || 'YOUR_NAME') + '?max=50&clocks=true&opening=true', target: '_blank', rel: 'noopener' }, 'this link'), ' with your username; on Chess.com: your game archive → Download), then press Load PGN file. Or use the website version, which imports by username.') : null), prog, listEl);
  function loadFile() {
    const fi = h('input', { type: 'file', accept: '.pgn,.txt,application/x-chess-pgn,text/plain', multiple: true });
    fi.onchange = async () => { let txt = ''; for (const f of fi.files) txt += '\n\n' + await f.text(); const me = S.profile.lichess || S.profile.chesscom; const list = splitPgns(txt).map(p => gameFromPgn(p, me)).filter(Boolean); if (!list.length) { toast('No games found in that file.'); return; } const n = addGames(list); status.textContent = `Added ${n} game${n === 1 ? '' : 's'}. Analysing in the background.`; renderList(); };
    fi.click();
  }
  function renderList() {
    const all = Object.values(S.games).sort((a, b) => b.ts - a.ts);
    listEl.innerHTML = '';
    if (!all.length) { listEl.append(h('p', { class: 'muted' }, 'No games yet. Import from Lichess or Chess.com, or paste a PGN.')); return; }
    for (const g of all) listEl.append(gameRow(g));
    listEl.append(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn sm red', onclick: () => askYes('Remove all imported games?', 'Your plan and puzzle history stay.', 'Remove games', () => { for (const id of Object.keys(S.games)) Sync.delGame(id); S.games = {}; AN.queue = []; S.report = null; saveS(true); renderList(); }) }, 'Remove all games')));
  }
  function renderProg() {
    prog.innerHTML = '';
    if (AN.failed) prog.append(h('div', { class: 'card warn' }, 'Stockfish couldn\'t start here, so games can\'t be analysed in this view. The website version runs it.'));
    else if (AN.queue.length) { const cur = AN.cur && S.games[AN.cur]; const p = cur && cur.an ? cur.an.prog || 0 : 0; prog.append(h('div', { class: 'card anbox' }, h('b', {}, `Analysing: ${AN.queue.length} game${AN.queue.length === 1 ? '' : 's'} to go`), h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(p * 100)}%` })), h('small', { class: 'muted' }, `Stockfish depth ${SET.depth}. This runs in the background while you use the rest of the app.`))); }
  }
  renderList(); renderProg();
  const pending = Object.values(S.games).filter(g => !(g.an && g.an.done)).map(g => g.id); if (pending.length) queueAnalysis(pending.sort((a, b) => S.games[b].ts - S.games[a].ts));
  let last = 0;
  AN.onProgress = () => { const t = Date.now(); if (t - last < 600 && AN.queue.length) return; last = t; renderProg(); if (VIEW === 'games') renderList(); };
  return () => { AN.onProgress = null; };
};

/* ================= shared analysis layout: board | engine + moves | coach ================= */
function anaLayout(main, headKids) {
  const left = h('div', { class: 'acol abrd' }), mid = h('div', { class: 'acol amid' }), right = h('div', { class: 'acol acoach' });
  if (headKids) main.append(h('div', { class: 'rhead' }, headKids));
  main.append(h('div', { class: 'ana' }, left, mid, right));
  return { left, mid, right };
}
function navBar(btns) { return h('div', { class: 'nav' }, btns.map(([t, title, fn, cls]) => h('button', { class: 'btn sm ' + (cls || ''), title, 'aria-label': title, onclick: fn }, t))); }

/* ================= Review ================= */
VIEWS.review = ({ id }) => {
  const main = $('#main'); const gm = S.games[id];
  if (!gm) { main.append(h('p', {}, 'That game isn\'t here any more. ', h('a', { href: '#games', 'data-go': 'games' }, 'Back to games'))); return; }
  const { fens, ucis } = gameFens(gm); let ply = fens.length - 1; let retry = null, quizCb = null;
  const L = anaLayout(main, [h('button', { class: 'back', onclick: () => go('games') }, '← Games'),
    h('div', {}, h('h2', {}, `${gm.white}${gm.we ? ' (' + gm.we + ')' : ''} – ${gm.black}${gm.be ? ' (' + gm.be + ')' : ''}`), h('small', { class: 'muted' }, [gm.res, gm.opening, gm.date, gm.tc].filter(Boolean).join(' · '), gm.url ? [' · ', h('a', { href: gm.url, target: '_blank', rel: 'noopener' }, 'original ↗')] : null))]);
  const board = Board(L.left, { orientation: gm.me, onMove: (o, d) => onBoardMove(o, d) });
  board.line = () => ({ start: gm.start || START, sans: gm.sans });
  const mnav = h('div', { class: 'nav2' }), info = h('div', { class: 'minfo' }), graphHost = h('div');
  L.left.append(navBar([['⏮', 'Start', () => to(0)], ['◀', 'Back (←)', () => to(ply - 1)], ['▶', 'Forward (→)', () => to(ply + 1)], ['⏭', 'End', () => to(fens.length - 1)], ['⇅', 'Flip (F)', () => { board.flip(); badge(); }]]), info, mnav, graphHost);
  const eng = EnginePanel(board);
  const table = MoveTable({ onPick: p => to(p) });
  L.mid.append(eng.el, h('div', { class: 'tabsm' }, h('b', {}, 'Moves'), h('span', { class: 'muted small' }, gm.opening || '')), table.el);
  let graph = null;
  const ctx = {
    where: `reviewing the student's game`, fen: () => retry ? retry.fen : fens[ply], game: () => gm, ply: () => ply, fenAtPly: p => fens[p] || null,
    lastMove: () => { if (ply < 1) return null; const mi = moveInfo(gm); const x = mi && mi[ply - 1]; return { ply: ply - 1, san: gm.sans[ply - 1], fenBefore: fens[ply - 1], causes: x && x.mine ? x.causes : null }; },
    draw: (a, s) => board.draw(a, s), showLine: (f, l, label) => board.preview(f, l, label, true), preview: (f, l, label, pin) => board.preview(f, l, label, pin), hoverSquare: (s, on) => board.hoverSquare(s, on),
    pauseEngine: () => eng.pause(), resumeEngine: () => { if (!retry && !quizCb) eng.resume(); },
    startQuiz: cb => { quizCb = cb; eng.pause(true); const f = fens[ply]; board.clearDraw(); board.badge(null); board.set(f, ply ? [ucis[ply - 1].slice(0, 2), ucis[ply - 1].slice(2, 4)] : null, new Chess(f).turn()); },
    endQuiz: () => { quizCb = null; to(ply); },
  };
  const coach = CoachPanel(ctx, { extraQuick: () => { const x = curMistake(); const q = []; if (x) q.push(['Find a better move', () => startRetry(x), 'pri']); q.push(['Review this game', wrapUp]); return q; } });
  L.right.append(coach.el);
  function curMistake() { const mi = moveInfo(gm); if (!mi || ply < 1) return null; const x = mi[ply - 1]; return x && x.mine && (x.grade === 'mistake' || x.grade === 'blunder') ? x : null; }
  function renderMoves() { const mi = moveInfo(gm) || []; table.render({ sans: gm.sans, cur: ply, grades: gm.sans.map((s, i) => mi[i] ? mi[i].grade : ''), evs: gm.an && gm.an.done ? gm.sans.map((s, i) => gm.an.ev[i + 1]) : [] }); }
  function badge() { const mi = moveInfo(gm); const x = mi && ply > 0 ? mi[ply - 1] : null; board.badge(x && ['inaccuracy', 'mistake', 'blunder'].includes(x.grade) ? ucis[ply - 1].slice(2, 4) : null, x && x.grade); }
  function to(p) {
    if (retry) endRetry(); if (quizCb) { quizCb = null; coach.endQuiz(); }
    ply = clamp(p, 0, fens.length - 1); board.restore(true); board.clearDraw();
    board.set(fens[ply], ply ? [ucis[ply - 1].slice(0, 2), ucis[ply - 1].slice(2, 4)] : null, null);
    const ev = gm.an && gm.an.ev[ply]; board.setEval(ev == null ? null : ev);
    if (graph) graph.set(ply);
    eng.resume(); eng.set(fens[ply]);
    renderMoves(); renderInfo(); badge(); coach.refresh();
  }
  function renderInfo() {
    info.innerHTML = ''; mnav.innerHTML = '';
    const mi = moveInfo(gm);
    if (!mi) { info.append(h('div', { class: 'card slim' }, gm.an && gm.an.prog ? `Analysing the game… ${Math.round(gm.an.prog * 100)}%` : AN.queue.includes(gm.id) ? 'Queued for analysis…' : Btn('Analyse this game', () => queueAnalysis([gm.id]), 'sm pri'))); return; }
    const mine = mi.filter(x => x.mine && (x.grade === 'mistake' || x.grade === 'blunder'));
    const idx = mine.findIndex(x => x.ply + 1 === ply);
    const prevM = mine.filter(x => x.ply + 1 < ply).pop(), nextM = mine.find(x => x.ply + 1 > ply);
    mnav.append(h('button', { class: 'btn sm', disabled: !prevM, onclick: () => prevM && to(prevM.ply + 1) }, '◀ Your mistake'), h('span', { class: 'muted small' }, mine.length ? `${idx >= 0 ? idx + 1 + ' of ' : ''}${plural(mine.length, 'mistake')} by you` : 'No mistakes by you 🎉'), h('button', { class: 'btn sm', disabled: !nextM, onclick: () => nextM && to(nextM.ply + 1) }, 'Your mistake ▶'));
    if (ply > 0) {
      const x = mi[ply - 1]; const bestSan = x.best ? uciLineToSan(fens[ply - 1], [x.best])[0] : null;
      const gtxt = { best: 'Best move', ok: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' }[x.grade];
      info.append(h('div', { class: 'gline grade-' + x.grade }, h('b', {}, gtxt), ' ', h('span', {}, moveLabel(ply - 1, x.san)), ' ', h('small', { class: 'muted' }, `(${fmtCp(x.cpAfter)})`),
        x.grade !== 'best' && x.grade !== 'ok' && bestSan ? h('span', { class: 'muted' }, ' · better was ', h('b', {}, bestSan)) : null,
        x.mine && x.causes ? h('span', { class: 'gcause' }, x.causes.map(c => CAUSE_NICE[c]).join(', ').toLowerCase()) : null));
      if (x.mine && x.causes) info.append(h('div', { class: 'row' }, Btn('Find a better move', () => startRetry(x), 'sm pri'), Btn('Why was it a mistake?', () => coach.run(`Why was ${moveLabel(ply - 1, x.san)} a mistake?`, 'last'), 'sm')));
      if (x.grade !== 'best' && x.grade !== 'ok' && x.best) board.draw([{ from: x.best.slice(0, 2), to: x.best.slice(2, 4), color: 'blue' }], []);
    }
    if (ply === fens.length - 1) info.append(h('div', { class: 'card slim' }, h('b', {}, 'End of the game. '), gm.reviewed ? 'You\'ve reviewed this game.' : 'Wrap up with your takeaways.', ' ', Btn('Give me my takeaways', wrapUp, 'sm pri')));
  }
  function startRetry(x) {
    ply = x.ply + 1; renderMoves(); eng.pause(true); board.badge(null);
    retry = { x, fen: fens[x.ply], tries: 0, hint: 0 };
    board.restore(true); board.clearDraw(); board.set(fens[x.ply], x.ply ? [ucis[x.ply - 1].slice(0, 2), ucis[x.ply - 1].slice(2, 4)] : null, gm.me);
    info.innerHTML = '';
    info.append(h('div', { class: 'card slim retry' }, h('b', {}, `Your move as ${sideName(gm.me)}. In the game you played ${x.san}. Find something better.`),
      h('div', { class: 'small muted', id: 'retryMsg' }, 'Take your time: look at checks, captures and threats for both sides first.'),
      h('div', { class: 'row', style: 'margin-top:6px' }, Btn('Hint', () => retryHint(), 'sm'), Btn('Show answer', () => retryReveal(), 'sm'), Btn('Stop', () => to(ply), 'sm ghost'))));
  }
  function endRetry() { retry = null; }
  async function onBoardMove(o, d) {
    const fen0 = quizCb ? fens[ply] : retry ? retry.fen : null; if (!fen0) return;
    const g = new Chess(fen0); const piece = g.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
    const m = safeMove(g, { from: o, to: d, promotion: promo }); if (!m) return;
    if (quizCb) { const ok = await quizCb(m.san); if (!ok && quizCb) board.set(fen0, null, g.turn() === 'w' ? 'b' : 'w'); else if (ok) board.set(g.fen(), [m.from, m.to], null); return; }
    const msg = $('#retryMsg'); msg.textContent = 'Checking with Stockfish…';
    const r = await evaluateMoves(retry.fen, [m.san], SET.depth + 2); if (!retry) return;
    const res = r.moves[0]; const lost = parseFloat(res.win_chance_lost) || 0;
    const pz = { id: `g:${gm.id}:${retry.x.ply}`, theme: mainTheme(retry.x.bestMotifs || []) };
    if (lost < 5) {
      beep('good'); msg.innerHTML = ''; msg.append(h('b', { class: 'okc' }, `✓ ${m.san} works! `), `(${res.score}). ` + (res.motifs.length ? 'Theme: ' + res.motifs.map(t => MOTIF_NICE[t] || t).join(', ') + '. ' : ''));
      if (!retry.tries) recordPuzzle(pz, true, 'retry'); planTick('retry');
      const fenR = retry.fen; board.set(g.fen(), [m.from, m.to], null); retry = null;
      const c2 = Object.assign(Object.create(ctx), { fen: () => fenR }); coachCandidate(c2, m.san).then(t => coach.say(t.replace(/^\*\*(\S+) would be /, '**$1 is ')));
    } else {
      beep('bad'); retry.tries++;
      msg.innerHTML = ''; msg.append(h('b', { class: 'badc' }, `✗ ${m.san} isn't it`), ` (${res.score}). `, res.best_reply_line ? `The answer to it: ${res.best_reply_line}. ` : '', retry.tries >= 2 ? 'Want a hint?' : 'Try again.');
      if (retry.tries === 1) recordPuzzle(pz, false, 'retry');
      const rep = res.best_reply_line && a2u(g.fen(), [res.best_reply_line.replace(/^\d+\.+\s?/, '').split(' ')[0]])[0];
      board.draw(rep ? [{ from: rep.slice(0, 2), to: rep.slice(2, 4), color: 'red' }] : [], []);
      setTimeout(() => { if (retry) board.set(retry.fen, null, gm.me); }, 900);
    }
  }
  function retryHint() {
    if (!retry) return; retry.hint++; const x = retry.x; const msg = $('#retryMsg');
    const th = mainTheme(x.bestMotifs || []);
    if (retry.hint === 1) msg.textContent = th !== 'positional' ? `Hint: look for ${HINT_PHRASE[th] || th}.` : `Hint: ${x.causes && x.causes.includes('missed threat') ? 'what does your opponent threaten? Deal with that first.' : 'which of your pieces could do more?'}`;
    else if (retry.hint === 2) { msg.textContent = `Hint: move the ${pieceOn(new Chess(retry.fen), x.best.slice(0, 2))}.`; board.draw([], [{ square: x.best.slice(0, 2), color: 'yellow' }]); }
    else retryReveal();
  }
  function retryReveal() { if (!retry) return; const x = retry.x; const san = uciLineToSan(retry.fen, x.pv, 4); $('#retryMsg').textContent = `The answer: ${sanLineText(retry.fen, san)}.`; board.draw([{ from: x.best.slice(0, 2), to: x.best.slice(2, 4), color: 'green' }], []); if (!retry.tries) recordPuzzle({ id: `g:${gm.id}:${x.ply}`, theme: mainTheme(x.bestMotifs || []) }, false, 'retry'); }
  function wrapUp() { if (!(gm.an && gm.an.done)) { toast('The game is still being analysed.'); return; } gm.reviewed = true; saveGame(gm); planTick('review'); coach.say(gameTakeaways(gm)); }
  const onKey = e => { if (e.target.closest('input,textarea,select')) return; if (e.key === 'ArrowLeft') to(ply - 1); if (e.key === 'ArrowRight') to(ply + 1); if (e.key === 'f') { board.flip(); badge(); } };
  document.addEventListener('keydown', onKey);
  const drawGraph = () => { graphHost.innerHTML = ''; if (gm.an && gm.an.done) { graph = EvalGraph(gm, p => to(p)); graphHost.append(graph.el); graph.set(ply); } };
  drawGraph();
  if (!(gm.an && gm.an.done)) queueAnalysis([gm.id]);
  window.onGameAnalysed = gid => { if (gid === gm.id && VIEW === 'review') { drawGraph(); to(ply); } };
  AN.onProgress = gid => { if (gid === gm.id && !(gm.an && gm.an.done)) renderInfo(); };
  const first = (moveInfo(gm) || []).find(x => x.mine && (x.grade === 'blunder' || x.grade === 'mistake'));
  to(first ? first.ply + 1 : fens.length - 1);
  if (!gm.opened) { gm.opened = true; saveGame(gm); }
  return () => { document.removeEventListener('keydown', onKey); window.onGameAnalysed = null; AN.onProgress = null; coach.stop(); eng.pause(); board.destroy(); };
};

/* ================= Report ================= */
VIEWS.report = () => {
  const main = $('#main'); const r = getReport();
  if (!r) { main.append(h('h1', {}, 'Your player report'), h('p', { class: 'lead' }, `The report needs at least 3 analysed games. You have ${analysedCount()}.`), Btn('Go to Games', () => go('games'), 'pri')); return; }
  main.append(h('div', { class: 'kicker' }, `Built from your last ${r.games} games · ${S.profile.rating ? 'rated about ' + S.profile.rating : ''}`),
    h('h1', {}, 'Your player report'),
    h('p', { class: 'lead' }, `${r.wins} wins, ${r.draws} draws, ${r.losses} losses. Your accuracy was ${Math.round(r.accMe)}% against your opponents' ${Math.round(r.accThem)}%. Every number here is compared with the players you actually faced, so it's a fair comparison with people rated like you.`));
  const sect = (title, keys, cls) => keys.length ? h('div', {}, h('h2', {}, title), h('div', { class: 'areas' }, keys.map(k => { const a = r.areas.find(x => x.key === k); return h('div', { class: 'card area ' + cls }, h('h3', {}, a.title), h('p', { class: 'muted' }, a.desc), cmpBar(a), cls === 'work' ? h('div', { class: 'row' }, FOCUS_TASKS[k].slice(0, 2).map(t => Btn(TASKS[t].label, () => go(TASKS[t].view, TASKS[t].arg), 'sm'))) : null); }))) : null;
  main.append(sect('What you do well', r.strengths, 'good'), sect('What we\'ll work on', r.focus, 'work'));
  const sumBox = h('div', { class: 'card coachsum' }, h('div', { class: 'card-k' }, 'Coach\'s summary'), renderCoachText(templateSummary(r), { fen: () => START, draw() {}, preview() {}, hoverSquare() {} }));
  main.append(sumBox);
  main.append(h('h2', {}, 'All areas'), h('div', { class: 'card' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Area'), h('th', {}, 'You'), h('th', {}, 'Opponents'), h('th', {}, ''))),
    h('tbody', {}, r.areas.slice().sort((a, b) => b.edge - a.edge).map(a => h('tr', {}, h('td', {}, a.title, h('br'), h('small', { class: 'muted' }, a.unit)), h('td', { class: 'n' }, fmtArea(a, a.me)), h('td', { class: 'n' }, fmtArea(a, a.them)), h('td', {}, a.edge > 0.05 ? pill('stronger', 'ok') : a.edge < -0.05 ? pill('weaker', 'bad') : pill('similar'))))))));
  if (r.causes.length) main.append(h('h2', {}, 'Why your mistakes happen'), h('div', { class: 'areas' }, r.causes.slice(0, 4).map(([c, n]) => h('div', { class: 'card' }, h('h3', {}, CAUSE_NICE[c], ' ', h('small', { class: 'muted' }, `${n}×`)), h('p', {}, CAUSE_TIP[c])))));
  if (r.openings.length) main.append(h('h2', {}, 'Your openings'), h('div', { class: 'card' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Opening'), h('th', {}, 'Games'), h('th', {}, 'Score'), h('th', {}, 'Position at move 12'))),
    h('tbody', {}, r.openings.map(o => h('tr', {}, h('td', {}, o.name), h('td', { class: 'n' }, o.n), h('td', { class: 'n' }, o.pct + '%'), h('td', { class: 'n' }, o.ev == null ? '–' : (o.ev >= 0 ? '+' : '') + (o.ev / 100).toFixed(1))))))),
    h('p', { class: 'muted small' }, 'Position at move 12 is the average engine evaluation from your side. Negative means you usually come out of that opening worse. ', h('a', { href: OPENINGS_URL, target: '_blank', rel: 'noopener' }, 'Train your openings ↗')));
  main.append(h('div', { class: 'row', style: 'margin-top:18px' }, Btn('Build my week around this', () => { buildPlan(true); go('plan'); }, 'pri')));
};
function templateSummary(r) {
  const f = r.focus[0] && AREAS[r.focus[0]], s = r.strengths[0] && AREAS[r.strengths[0]];
  return `${s ? `**What you do well:** ${s.title.toLowerCase()}. ` : ''}${f ? `\n\n**Biggest gain:** ${f.title.toLowerCase()}. ${f.desc}` : ''}\n\n**This week:** short daily sessions built around that, using positions from your own games, so the fix shows up where you actually lose points.${r.causes[0] ? `\n\n**Habit to start now:** ${CAUSE_TIP[r.causes[0][0]]}` : ''}`;
}

/* ================= Board (analysis board with the coach) ================= */
VIEWS.coach = (arg) => {
  const main = $('#main');
  let startFen = arg.fen || START, hist = [], idx = -1, g = new Chess(startFen), quizCb = null;
  const L = anaLayout(main);
  const board = Board(L.left, { orientation: arg.orient || 'w', onMove: (o, d) => onMove(o, d) });
  board.line = () => ({ start: startFen, sans: hist });
  const status = h('div', { class: 'gline muted' }, '');
  L.left.append(navBar([['⏮', 'Start', () => nav(-999)], ['◀', 'Back (←)', () => nav(-1)], ['▶', 'Forward (→)', () => nav(1)], ['⏭', 'End', () => nav(999)], ['⇅', 'Flip (F)', () => board.flip()]]),
    h('div', { class: 'row' }, Btn('Load PGN / FEN', loadDlg, 'sm'), Btn('Save PGN', savePgn, 'sm'), Btn('Play vs sparring partner', () => go('spar'), 'sm'), Btn('New', () => { startFen = START; hist = []; idx = -1; show(); }, 'sm ghost')), status);
  const eng = EnginePanel(board, { onLine: sans => { hist = hist.slice(0, idx + 1).concat(sans); idx = hist.length - 1; show(); } });
  const table = MoveTable({ onPick: p => { idx = p - 1; show(); } });
  L.mid.append(eng.el, h('div', { class: 'tabsm' }, h('b', {}, 'Moves'), h('span', { class: 'muted small' }, 'Click an engine move to play it')), table.el);
  const fenAt = i => { const x = new Chess(startFen); for (let k = 0; k <= i; k++) x.move(hist[k]); return x.fen(); };
  const ctx = { where: 'a free analysis board', fen: () => g.fen(), draw: (a, s) => board.draw(a, s), showLine: (f, l, lab) => board.preview(f, l, lab, true), preview: (f, l, lab, pin) => board.preview(f, l, lab, pin), hoverSquare: (s, on) => board.hoverSquare(s, on),
    lastMove: () => idx >= 0 ? { ply: plyOf(startFen) + idx, san: hist[idx], fenBefore: fenAt(idx - 1) } : null,
    fenAtPly: p => { const x = new Chess(startFen); if (plyOf(startFen) === p) return x.fen(); for (let i = 0; i <= idx; i++) { x.move(hist[i]); if (plyOf(x.fen()) === p) return x.fen(); } return null; },
    pauseEngine: () => eng.pause(), resumeEngine: () => { if (!quizCb) eng.resume(); },
    startQuiz: cb => { quizCb = cb; eng.pause(true); board.clearDraw(); }, endQuiz: () => { quizCb = null; eng.resume(); } };
  const coach = CoachPanel(ctx, { greeting: arg.greeting || 'Make moves or load a game, then use the buttons or ask, for example **"what about Bc4?"**, **"threats"** or **"plan"**. Every answer is checked by Stockfish.' });
  L.right.append(coach.el);
  async function onMove(o, d) {
    const p = g.get(o); const promo = p && p.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
    const t = new Chess(g.fen()); const m = safeMove(t, { from: o, to: d, promotion: promo }); if (!m) return show();
    if (quizCb) { const ok = await quizCb(m.san); if (!ok) { board.set(g.fen(), null, g.turn()); return; } }
    beep(m.captured ? 'capture' : 'move'); hist = hist.slice(0, idx + 1); hist.push(m.san); idx++; show();
  }
  function nav(d) { idx = clamp(idx + d, -1, hist.length - 1); show(); }
  function show() {
    g = new Chess(startFen); let last = null; for (let i = 0; i <= idx; i++) { const m = g.move(hist[i]); last = [m.from, m.to]; }
    board.restore(true); board.clearDraw(); board.set(g.fen(), last, g.turn());
    table.render({ sans: hist, startPly: plyOf(startFen), cur: idx + 1 });
    status.textContent = g.isCheckmate() ? 'Checkmate.' : g.isDraw() ? 'Draw.' : `${sideName(g.turn())} to move${g.inCheck() ? ' (in check)' : ''}.`;
    eng.set(g.fen()); coach.refresh();
  }
  function savePgn() { const x = new Chess(startFen); hist.forEach(s => x.move(s)); if (startFen !== START) { x.header('SetUp', '1', 'FEN', startFen); } download('analysis.pgn', x.pgn(), 'application/x-chess-pgn'); }
  function loadDlg() {
    const ta = h('textarea', { rows: 6, placeholder: 'Paste a FEN or a PGN' });
    const close = modal('Load a position or game', ta, h('div', { class: 'row' }, Btn('Load', () => {
      const t = ta.value.trim(); try { const x = new Chess(t); startFen = x.fen(); hist = []; idx = -1; close(); show(); return; } catch {}
      const x = new Chess(); try { x.loadPgn(t); const hd = x.header(); startFen = hd.FEN || START; hist = x.history(); idx = hist.length - 1; close(); show(); } catch { toast('That isn\'t a FEN or PGN I can read.'); }
    }, 'pri')));
  }
  const onKey = e => { if (e.target.closest('input,textarea,select')) return; if (e.key === 'ArrowLeft') nav(-1); if (e.key === 'ArrowRight') nav(1); if (e.key === 'f') board.flip(); };
  document.addEventListener('keydown', onKey);
  show();
  return () => { document.removeEventListener('keydown', onKey); coach.stop(); eng.pause(); board.destroy(); };
};

/* ================= Settings ================= */
VIEWS.settings = () => {
  const main = $('#main');
  const inp = (obj, key, label, desc, type = 'text', after) => { const i = h('input', { type, value: obj[key] ?? '', 'aria-label': label, onchange: () => { obj[key] = type === 'number' ? +i.value : i.value.trim(); obj === SET ? saveSet() : saveS(); after && after(); } }); return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), i); };
  const tog = (key, label, desc) => { const b = h('button', { class: 'tog' + (SET[key] ? ' on' : ''), 'aria-pressed': String(!!SET[key]), 'aria-label': label, onclick: () => { SET[key] = !SET[key]; saveSet(); b.classList.toggle('on', SET[key]); b.setAttribute('aria-pressed', String(SET[key])); } }); return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), b); };
  const sel = (key, label, desc, opts) => { const s = h('select', { 'aria-label': label, onchange: () => { SET[key] = isNaN(+s.value) ? s.value : +s.value; saveSet(); } }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = SET[key]; return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), s); };
  const levels = h('div', { class: 'stylepick' }, Object.entries(LEVELS).map(([k, l]) => h('button', { class: 'stylebtn' + (lvl() === k ? ' on' : ''), onclick: e => { SET.level = k; saveSet(); levels.querySelectorAll('.stylebtn').forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }, h('b', {}, l.name), h('span', {}, l.desc))));
  main.append(h('h1', {}, 'Settings'),
    h('h2', {}, 'You'), h('div', { class: 'set' }, inp(S.profile, 'name', 'Name', 'What the coach calls you'), inp(S.profile, 'lichess', 'Lichess username'), inp(S.profile, 'chesscom', 'Chess.com username'), inp(S.profile, 'rating', 'Rating', 'Filled in from your newest game; used for the sparring partner', 'number'),
      h('div', { class: 'opt' }, h('label', {}, 'Time per day', h('small', {}, 'Your weekly plan fits this')), (() => { const s = h('select', { onchange: () => { S.profile.minutes = +s.value; saveS(); buildPlan(true); } }, [10, 15, 20, 30, 45].map(m => h('option', { value: m }, m + ' minutes'))); s.value = S.profile.minutes; return s; })())),
    h('h2', {}, 'Coach'), h('p', { class: 'muted' }, 'The coach runs entirely on Stockfish in your browser: no account, no API key, nothing to pay. Choose how much it tells you.'), levels,
    h('h2', {}, 'Board and engine'), h('div', { class: 'set' }, tog('sound', 'Sounds'), tog('coords', 'Board coordinates'), tog('showEval', 'Show the evaluation bar'), tog('arrow', 'Best-move arrow', 'Stockfish\'s best move as a pale blue arrow on the board'),
      sel('depth', 'Game analysis depth', 'Deeper is more accurate but slower, especially for importing many games', [[9, 'Fast (depth 9)'], [11, 'Normal (depth 11)'], [14, 'Deep (depth 14)']]),
      sel('liveDepth', 'Live analysis depth', 'How deep Stockfish searches next to the board', [[14, 'Quick (14)'], [18, 'Normal (18)'], [22, 'Deep (22)']])),
    h('h2', {}, 'Your data'), h('div', { class: 'set' },
      h('div', { class: 'opt' }, h('label', {}, 'Where your progress is saved', h('small', {}, Sync.label()))),
      h('div', { class: 'opt' }, h('label', {}, 'Back up', h('small', {}, 'Profile, games, analysis, plan and puzzle history in one file')), Btn('Download', () => download(`chess-tutor-backup-${today()}.json`, JSON.stringify({ app: 'chess-tutor', v: 1, state: S, settings: SET })), 'sm')),
      h('div', { class: 'opt' }, h('label', {}, 'Restore', h('small', {}, 'Load a backup file (merges games)')), Btn('Load file', restore, 'sm')),
      h('div', { class: 'opt' }, h('label', {}, 'Start over', h('small', {}, 'Deletes everything in this browser')), h('button', { class: 'btn sm red', onclick: () => askYes('Delete all tutor data?', 'Games, report, plan and puzzle history will be deleted.', 'Delete everything', () => { for (const id of Object.keys(S.games)) Sync.delGame(id); S = {}; normState(); saveS(true); go('home'); }) }, 'Reset'))),
    h('p', { class: 'muted small' }, 'Engine: Stockfish 19 (GPL-3.0). Board: chessground (GPL-3.0). Rules: chess.js (BSD-2). Pieces: cburnett.'));
};
function restore() {
  const inp = h('input', { type: 'file', accept: '.json,application/json' });
  inp.onchange = async () => { try { const j = JSON.parse(await inp.files[0].text()); if (j.app !== 'chess-tutor' || !j.state) throw 0; const games = { ...S.games, ...(j.state.games || {}) }; S = j.state; S.games = games; normState(); if (j.settings) { Object.assign(SET, j.settings); saveSet(); } saveS(true); for (const g of Object.values(S.games)) Sync.putGame(g); toast('Restored'); go('home'); } catch { toast('That file isn\'t a Chess Tutor backup.'); } };
  inp.click();
}
