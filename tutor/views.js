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
    h('div', { class: 'qgrid' }, [['Ask the coach', 'coach', '💬'], ['Puzzles', 'puzzles', '🧩'], ['Ghost puzzles', 'ghost', '👻'], ['Tactic or not?', 'ton', '❓'], ['Sparring partner', 'spar', '♟'], ['Openings', null, '📖']].map(([l, v, i]) =>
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
  const styles = h('div', { class: 'stylepick' }, Object.entries(STYLES).map(([k, s]) => h('button', { class: 'stylebtn' + (SET.style === k ? ' on' : ''), onclick: e => { SET.style = k; saveSet(); styles.querySelectorAll('.stylebtn').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, h('b', {}, s.name), h('small', {}, s.who), h('span', {}, s.desc))));
  const status = h('p', { class: 'muted small' });
  const go_ = async () => {
    S.profile.lichess = li.value.trim(); S.profile.chesscom = cc.value.trim(); S.profile.name = nm.value.trim(); S.profile.minutes = +mins.value; saveS(true);
    if (!S.profile.lichess && !S.profile.chesscom) { status.textContent = 'Add at least one username, or skip and paste games later.'; return; }
    status.textContent = 'Importing…';
    try { const n = await importAll(30, t => { status.textContent = t; }); toast(`Imported ${n} games. Analysis has started.`); go('games'); }
    catch (e) { status.textContent = e.message || String(e); }
  };
  main.append(h('div', { class: 'hero' },
    h('div', { class: 'kicker' }, 'Your personal chess tutor · Stockfish + Claude'),
    h('h1', { class: 'big' }, 'Let\'s get to know ', h('em', {}, 'your'), ' game.'),
    h('p', { class: 'lead' }, 'Connect your games and the tutor analyses them, writes your player report, and builds a short daily plan around what will help you most: puzzles from your own mistakes, visualisation, "tactic or not?", and games against a sparring partner at your level. Ask the coach about any move.')),
    h('div', { class: 'card setup' },
      h('div', { class: 'grid2' }, h('label', {}, 'Lichess', li), h('label', {}, 'Chess.com', cc), h('label', {}, 'Your name (optional)', nm), h('label', {}, 'Time per day', mins)),
      h('div', { class: 'card-k', style: 'margin-top:14px' }, 'How should your coach talk to you?'), styles,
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

/* ================= Review ================= */
VIEWS.review = ({ id }) => {
  const main = $('#main'); const gm = S.games[id];
  if (!gm) { main.append(h('p', {}, 'That game isn\'t here any more. ', h('a', { href: '#games', 'data-go': 'games' }, 'Back to games'))); return; }
  const { fens, ucis } = gameFens(gm); let ply = fens.length - 1; let retry = null;
  const left = h('div', { class: 'lcol' }), right = h('div', { class: 'rcol' });
  main.append(h('div', { class: 'rhead' }, h('button', { class: 'back', onclick: () => go('games') }, '← Games'),
    h('div', {}, h('h2', {}, `${gm.white}${gm.we ? ' (' + gm.we + ')' : ''} – ${gm.black}${gm.be ? ' (' + gm.be + ')' : ''}`), h('small', { class: 'muted' }, [gm.res, gm.opening, gm.date, gm.tc].filter(Boolean).join(' · '), gm.url ? [' · ', h('a', { href: gm.url, target: '_blank', rel: 'noopener' }, 'original ↗')] : null))),
    h('div', { class: 'split' }, left, right));
  const board = Board(left, { orientation: gm.me, onMove: (o, d) => onBoardMove(o, d) });
  const nav = h('div', { class: 'nav' }, h('button', { class: 'btn sm', title: 'Start', onclick: () => to(0) }, '⏮'), h('button', { class: 'btn sm', title: 'Back (←)', onclick: () => to(ply - 1) }, '◀'), h('button', { class: 'btn sm', title: 'Forward (→)', onclick: () => to(ply + 1) }, '▶'), h('button', { class: 'btn sm', title: 'End', onclick: () => to(fens.length - 1) }, '⏭'), h('button', { class: 'btn sm', title: 'Flip (F)', onclick: () => board.flip() }, '⇅'));
  const mnav = h('div', { class: 'nav2' });
  const info = h('div', { class: 'minfo' });
  const movesEl = h('div', { class: 'movelist' });
  left.append(nav, mnav, info);
  const graphHost = h('div'); left.append(graphHost);
  let graph = null;
  const ctx = {
    where: `reviewing the student's game (${sideName(gm.me)} vs ${oppName(gm)})`,
    fen: () => retry ? retry.fen : fens[ply], game: () => gm, ply: () => ply,
    fenAtPly: p => fens[p] || null,
    lastMove: () => { if (ply < 1) return null; const mi = moveInfo(gm); const x = mi && mi[ply - 1]; return { ply: ply - 1, san: gm.sans[ply - 1], fenBefore: fens[ply - 1], grade: x ? x.grade : null, best: x && x.best, pv: x && x.pv, causes: x && x.causes, reply: x && x.reply }; },
    draw: (a, s) => board.draw(a, s), showLine: (f, l, label) => board.preview(f, l, label, true), preview: (f, l, label, pin) => board.preview(f, l, label, pin), hoverSquare: (s, on) => board.hoverSquare(s, on),
  };
  const coach = CoachPanel(ctx, { extraQuick: () => { const x = curMistake(); return x ? [['Find a better move', () => startRetry(x)]] : []; } });
  right.append(coach.el, movesEl);
  function curMistake() { const mi = moveInfo(gm); if (!mi || ply < 1) return null; const x = mi[ply - 1]; return x && x.mine && (x.grade === 'mistake' || x.grade === 'blunder') ? x : null; }
  function renderMoves() {
    movesEl.innerHTML = ''; const mi = moveInfo(gm) || [];
    gm.sans.forEach((s, i) => {
      if (i % 2 === 0) movesEl.append(h('span', { class: 'n' }, (i / 2 + 1) + '.'));
      const g = mi[i] ? mi[i].grade : ''; const mark = g === 'blunder' ? '??' : g === 'mistake' ? '?' : g === 'inaccuracy' ? '?!' : '';
      movesEl.append(h('button', { class: 'mv ' + g + (i + 1 === ply ? ' on' : '') + (mi[i] && mi[i].mine ? ' mine' : ''), onclick: () => to(i + 1) }, s + mark));
    });
    const on = movesEl.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function to(p) {
    if (retry) endRetry();
    ply = clamp(p, 0, fens.length - 1); board.restore(true); board.clearDraw();
    board.set(fens[ply], ply ? [ucis[ply - 1].slice(0, 2), ucis[ply - 1].slice(2, 4)] : null, null);
    const ev = gm.an && gm.an.ev[ply]; board.setEval(ev == null ? null : ev);
    if (graph) graph.set(ply);
    renderMoves(); renderInfo(); coach.refresh();
  }
  function renderInfo() {
    info.innerHTML = ''; mnav.innerHTML = '';
    const mi = moveInfo(gm);
    if (!mi) { info.append(h('div', { class: 'card slim' }, gm.an && gm.an.prog ? `Analysing… ${Math.round(gm.an.prog * 100)}%` : AN.queue.includes(gm.id) ? 'Queued for analysis…' : Btn('Analyse this game', () => queueAnalysis([gm.id]), 'sm pri'))); return; }
    const mine = mi.filter(x => x.mine && (x.grade === 'mistake' || x.grade === 'blunder'));
    const idx = mine.findIndex(x => x.ply + 1 === ply);
    const prevM = mine.filter(x => x.ply + 1 < ply).pop(), nextM = mine.find(x => x.ply + 1 > ply);
    mnav.append(h('button', { class: 'btn sm', disabled: !prevM, onclick: () => prevM && to(prevM.ply + 1) }, '◀ Your mistake'), h('span', { class: 'muted small' }, mine.length ? `${idx >= 0 ? idx + 1 + ' of ' : ''}${plural(mine.length, 'mistake')} by you` : 'No mistakes by you 🎉'), h('button', { class: 'btn sm', disabled: !nextM, onclick: () => nextM && to(nextM.ply + 1) }, 'Your mistake ▶'));
    if (ply > 0) {
      const x = mi[ply - 1]; const bestSan = x.best ? uciLineToSan(fens[ply - 1], [x.best])[0] : null;
      const gtxt = { best: 'Best move', ok: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' }[x.grade];
      info.append(h('div', { class: 'card slim grade-' + x.grade }, h('b', {}, `${moveLabel(ply - 1, x.san)} · ${gtxt}`), ' ', h('small', { class: 'muted' }, `${fmtCp(x.cpAfter)}`),
        x.grade !== 'best' && x.grade !== 'ok' && bestSan ? h('div', { class: 'small' }, 'Best was ', h('b', {}, bestSan), x.causes ? ' · ' + x.causes.map(c => CAUSE_NICE[c]).join(', ') : '') : null,
        x.mine && x.causes ? h('div', { class: 'row', style: 'margin-top:6px' }, Btn('Find a better move', () => startRetry(x), 'sm pri'), Btn('Why was it a mistake?', () => coach.send(`Why was ${moveLabel(ply - 1, x.san)} a mistake? What did I miss, and what habit would have stopped it?`, 'last'), 'sm')) : null));
      if (x.grade !== 'best' && x.grade !== 'ok' && x.best) board.draw([{ from: x.best.slice(0, 2), to: x.best.slice(2, 4), color: 'blue' }], []);
    }
    if (ply === fens.length - 1) info.append(h('div', { class: 'card slim' }, h('b', {}, 'End of the game. '), gm.reviewed ? 'You\'ve reviewed this game.' : 'Wrap up with three takeaways to carry into your next games.', h('div', { class: 'row', style: 'margin-top:6px' }, Btn('Give me my takeaways', wrapUp, 'sm pri'))));
  }
  function startRetry(x) {
    ply = x.ply + 1; renderMoves();
    retry = { x, fen: fens[x.ply], tries: 0, hint: 0 };
    board.restore(true); board.clearDraw(); board.set(fens[x.ply], x.ply ? [ucis[x.ply - 1].slice(0, 2), ucis[x.ply - 1].slice(2, 4)] : null, gm.me);
    info.innerHTML = '';
    info.append(h('div', { class: 'card slim retry' }, h('b', {}, `Your move as ${sideName(gm.me)}. In the game you played ${x.san}. Find something better.`),
      h('div', { class: 'small muted', id: 'retryMsg' }, 'Take your time: look at checks, captures and threats for both sides first.'),
      h('div', { class: 'row', style: 'margin-top:6px' }, Btn('Hint', () => retryHint(), 'sm'), Btn('Show answer', () => retryReveal(), 'sm'), Btn('Stop', () => to(ply), 'sm ghost'))));
  }
  function endRetry() { retry = null; }
  async function onBoardMove(o, d) {
    if (!retry) return;
    const g = new Chess(retry.fen); const piece = g.get(o); const promo = piece && piece.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined;
    const m = safeMove(g, { from: o, to: d, promotion: promo }); if (!m) return;
    const msg = $('#retryMsg'); msg.textContent = 'Checking with Stockfish…';
    const r = await evaluateMoves(retry.fen, [m.san], SET.depth + 1); if (!retry) return;
    const res = r.moves[0]; const lost = parseFloat(res.win_chance_lost) || 0;
    const pz = { id: `g:${gm.id}:${retry.x.ply}`, theme: mainTheme(retry.x.bestMotifs || []) };
    if (lost < 5) {
      beep('good'); msg.innerHTML = ''; msg.append(h('b', { class: 'okc' }, `✓ ${m.san} works! `), `(${res.score}). ` + (res.motifs.length ? 'Theme: ' + res.motifs.map(t => MOTIF_NICE[t] || t).join(', ') + '. ' : ''), 'Ask the coach why if you want the details.');
      if (!retry.tries) recordPuzzle(pz, true, 'retry'); planTick('retry');
      board.set(g.fen(), [m.from, m.to], null); retry = null;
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
    else if (retry.hint === 2) { msg.textContent = `Hint: move the piece on ${x.best.slice(0, 2)}.`; board.draw([], [{ square: x.best.slice(0, 2), color: 'yellow' }]); }
    else retryReveal();
  }
  function retryReveal() { if (!retry) return; const x = retry.x; const san = uciLineToSan(retry.fen, x.pv, 4); $('#retryMsg').textContent = `The answer: ${sanLineText(retry.fen, san)}.`; board.draw([{ from: x.best.slice(0, 2), to: x.best.slice(2, 4), color: 'green' }], []); if (!retry.tries) recordPuzzle({ id: `g:${gm.id}:${x.ply}`, theme: mainTheme(x.bestMotifs || []) }, false, 'retry'); }
  async function wrapUp() {
    gm.reviewed = true; saveGame(gm); planTick('review');
    const mi = moveInfo(gm) || [];
    const be = await AI.backend();
    if (be) coach.send('We\'ve finished reviewing this game. Give me my three most important takeaways from it as short bullet points, each a habit I can use in my next games, based on my actual mistakes (use get_game_context). Then one sentence on what I did well.');
    else {
      const causes = {}; for (const x of mi) if (x.mine && x.causes) for (const c of x.causes) causes[c] = (causes[c] || 0) + 1;
      const top = Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const s = gm.sum[gm.me];
      coach.say(`**Your takeaways from this game** (accuracy ${s.acc}%):\n` + (top.length ? top.map(([c, n]) => `- **${CAUSE_NICE[c]}** (${n}×): ${CAUSE_TIP[c]}`).join('\n') : '- No serious mistakes. Keep doing what you did: solid, safe moves and no loose pieces.') + `\n\nWell done for reviewing it. Reviewing your own games is the habit that improves players fastest.`);
    }
  }
  const onKey = e => { if (e.target.closest('input,textarea,select')) return; if (e.key === 'ArrowLeft') to(ply - 1); if (e.key === 'ArrowRight') to(ply + 1); if (e.key === 'f') board.flip(); };
  document.addEventListener('keydown', onKey);
  const drawGraph = () => { graphHost.innerHTML = ''; if (gm.an && gm.an.done) { graph = EvalGraph(gm, p => to(p)); graphHost.append(graph.el); graph.set(ply); } };
  drawGraph();
  if (!(gm.an && gm.an.done)) queueAnalysis([gm.id]);
  window.onGameAnalysed = gid => { if (gid === gm.id && VIEW === 'review') { drawGraph(); to(ply); } };
  AN.onProgress = gid => { if (gid === gm.id && !(gm.an && gm.an.done)) renderInfo(); };
  // start at your first mistake if there is one
  const first = (moveInfo(gm) || []).find(x => x.mine && (x.grade === 'blunder' || x.grade === 'mistake'));
  to(first ? first.ply + 1 : fens.length - 1);
  if (!gm.opened) { gm.opened = true; saveGame(gm); }
  return () => { document.removeEventListener('keydown', onKey); window.onGameAnalysed = null; AN.onProgress = null; coach.stop(); board.destroy(); };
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
  // AI summary
  const sumBox = h('div', { class: 'card coachsum' }, h('div', { class: 'card-k' }, 'Coach\'s summary'), h('div', { class: 'sumtext' }, h('p', { class: 'muted' }, 'Ask the coach to read your report and tell you what matters most.')), Btn('Write my summary', async () => {
    const t = sumBox.querySelector('.sumtext'); t.innerHTML = ''; t.append(h('p', { class: 'muted' }, 'Thinking…'));
    const ctx = { fen: () => START, draw() {}, showLine() {}, preview() {}, followups() {}, where: 'the player report page (no board)' };
    try { if (!(await AI.backend())) throw new Error('no-ai'); const txt = await AI.once('Read my player report with get_student_profile and write a short, honest coaching summary: what I do well, the one thing that would gain me the most rating points, and how this week\'s plan attacks it. Under 150 words. Do not call board tools.', ctx); t.innerHTML = ''; t.append(renderCoachText(txt, ctx)); }
    catch { t.innerHTML = ''; t.append(renderCoachText(templateSummary(r), ctx)); }
  }, 'sm'));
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

/* ================= Coach (analysis board) ================= */
VIEWS.coach = (arg) => {
  const main = $('#main');
  const left = h('div', { class: 'lcol' }), right = h('div', { class: 'rcol' });
  main.append(h('div', { class: 'rhead' }, h('div', {}, h('h2', {}, 'Ask the coach'), h('small', { class: 'muted' }, 'Set up any position, make moves, and ask about them. Paste a FEN or PGN to start from a game.'))), h('div', { class: 'split' }, left, right));
  let startFen = arg.fen || START, hist = [], idx = -1, g = new Chess(startFen);
  const board = Board(left, { orientation: arg.orient || 'w', onMove: (o, d) => { const p = g.get(o); const promo = p && p.type === 'p' && (d[1] === '8' || d[1] === '1') ? 'q' : undefined; const m = safeMove(g, { from: o, to: d, promotion: promo }); if (!m) return show(); beep(m.captured ? 'capture' : 'move'); hist = hist.slice(0, idx + 1); hist.push(m.san); idx++; show(); } });
  const engBox = h('div', { class: 'engline muted small' });
  const movesEl = h('div', { class: 'movelist' });
  left.append(h('div', { class: 'nav' }, h('button', { class: 'btn sm', onclick: () => nav(-99) }, '⏮'), h('button', { class: 'btn sm', onclick: () => nav(-1) }, '◀'), h('button', { class: 'btn sm', onclick: () => nav(1) }, '▶'), h('button', { class: 'btn sm', onclick: () => board.flip() }, '⇅'),
    h('button', { class: 'btn sm', onclick: loadDlg }, 'Load FEN/PGN'), h('button', { class: 'btn sm', onclick: () => { startFen = START; hist = []; idx = -1; show(); } }, 'Reset')), engBox, movesEl);
  const ctx = { where: 'a free analysis board', fen: () => g.fen(), draw: (a, s) => board.draw(a, s), showLine: (f, l, lab) => board.preview(f, l, lab, true), preview: (f, l, lab, pin) => board.preview(f, l, lab, pin), hoverSquare: (s, on) => board.hoverSquare(s, on),
    lastMove: () => idx >= 0 ? { ply: plyOf(startFen) + idx, san: hist[idx], fenBefore: (() => { const x = new Chess(startFen); for (let i = 0; i < idx; i++) x.move(hist[i]); return x.fen(); })() } : null,
    fenAtPly: p => { const x = new Chess(startFen); if (plyOf(startFen) === p) return x.fen(); for (let i = 0; i <= idx; i++) { x.move(hist[i]); if (plyOf(x.fen()) === p) return x.fen(); } return null; } };
  const coach = CoachPanel(ctx, { greeting: arg.greeting || 'Make a move or load a position, then ask me anything: "what\'s the plan here?", "why not Nf3?", "is there a tactic?".' });
  right.append(coach.el);
  function nav(d) { idx = clamp(idx + d, -1, hist.length - 1); show(); }
  function show() {
    g = new Chess(startFen); for (let i = 0; i <= idx; i++) g.move(hist[i]);
    board.restore(true); board.clearDraw(); board.set(g.fen(), null, g.turn());
    movesEl.innerHTML = ''; let p = plyOf(startFen);
    hist.forEach((s, i) => { if ((p + i) % 2 === 0 || i === 0) movesEl.append(h('span', { class: 'n' }, Math.floor((p + i) / 2) + 1 + ((p + i) % 2 ? '...' : '.'))); movesEl.append(h('button', { class: 'mv' + (i === idx ? ' on' : ''), onclick: () => { idx = i; show(); } }, s)); });
    coach.refresh();
    const fen = g.fen(); engBox.textContent = 'Stockfish thinking…';
    analyse(fen, { depth: SET.depth + 3, multipv: 1, tag: 'eval' }).then(a => { if (g.fen() !== fen) return; if (!a) { engBox.textContent = Engine.failed ? 'Stockfish isn\'t available here.' : ''; return; } if (a.over) { engBox.textContent = a.mate ? 'Checkmate.' : 'Draw.'; return; } const l = a.lines[0]; board.setEval(l.cp); engBox.textContent = `${fmtCp(l.cp)} · ${verdict(l.cp)} · best: ${sanLineText(fen, l.san.slice(0, 6))}`; });
  }
  function loadDlg() {
    const ta = h('textarea', { rows: 6, placeholder: 'FEN, or a PGN' });
    const close = modal('Load a position', ta, h('div', { class: 'row' }, Btn('Load', () => {
      const t = ta.value.trim(); try { const x = new Chess(t); startFen = x.fen(); hist = []; idx = -1; close(); show(); return; } catch {}
      const x = new Chess(); try { x.loadPgn(t); startFen = START; hist = x.history(); idx = hist.length - 1; close(); show(); } catch { toast('That isn\'t a FEN or PGN I can read.'); }
    }, 'pri')));
  }
  const onKey = e => { if (e.target.closest('input,textarea,select')) return; if (e.key === 'ArrowLeft') nav(-1); if (e.key === 'ArrowRight') nav(1); };
  document.addEventListener('keydown', onKey);
  show();
  return () => { document.removeEventListener('keydown', onKey); coach.stop(); board.destroy(); };
};

/* ================= Settings ================= */
VIEWS.settings = () => {
  const main = $('#main');
  const inp = (obj, key, label, desc, type = 'text', after) => { const i = h('input', { type, value: obj[key] ?? '', 'aria-label': label, onchange: () => { obj[key] = type === 'number' ? +i.value : i.value.trim(); obj === SET ? saveSet() : saveS(); after && after(); } }); return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), i); };
  const tog = (key, label, desc) => { const b = h('button', { class: 'tog' + (SET[key] ? ' on' : ''), 'aria-pressed': String(!!SET[key]), 'aria-label': label, onclick: () => { SET[key] = !SET[key]; saveSet(); b.classList.toggle('on', SET[key]); b.setAttribute('aria-pressed', String(SET[key])); } }); return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), b); };
  const sel = (key, label, desc, opts) => { const s = h('select', { 'aria-label': label, onchange: () => { SET[key] = isNaN(+s.value) ? s.value : +s.value; saveSet(); } }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = SET[key]; return h('div', { class: 'opt' }, h('label', {}, label, desc ? h('small', {}, desc) : null), s); };
  const aiStatus = h('small', {}, '…'); AI.backend().then(be => { aiStatus.textContent = be === 'claude' ? 'Connected: Claude (built in, because you opened the tutor inside Claude). Nothing to set up.' : be === 'key' ? 'Connected with your Anthropic API key.' : inClaude() ? 'Claude isn\'t available in this view.' : 'Not connected. The engine coach still explains positions, but can\'t answer free questions.'; });
  main.append(h('h1', {}, 'Settings'),
    h('h2', {}, 'You'), h('div', { class: 'set' }, inp(S.profile, 'name', 'Name', 'What the coach calls you'), inp(S.profile, 'lichess', 'Lichess username'), inp(S.profile, 'chesscom', 'Chess.com username'), inp(S.profile, 'rating', 'Rating', 'Filled in from your newest game; used to pitch explanations and the sparring partner', 'number'),
      h('div', { class: 'opt' }, h('label', {}, 'Time per day', h('small', {}, 'Your weekly plan fits this')), (() => { const s = h('select', { onchange: () => { S.profile.minutes = +s.value; saveS(); buildPlan(true); } }, [10, 15, 20, 30, 45].map(m => h('option', { value: m }, m + ' minutes'))); s.value = S.profile.minutes; return s; })())),
    h('h2', {}, 'AI coach'), h('div', { class: 'set' }, h('div', { class: 'opt' }, h('label', {}, 'Status', aiStatus)),
      inClaude() ? null : inp(SET, 'aiKey', 'Anthropic API key', 'Only needed on the website version. Stored in this browser only and sent only to Anthropic. Get one at console.anthropic.com.', 'password', () => { AI._sdk = null; }),
      inClaude() ? null : sel('aiModel', 'Model', 'Opus is the strongest teacher; Sonnet and Haiku are faster and cheaper', [['claude-opus-5-5', 'Claude Opus 5.5'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5'], ['claude-haiku-5-5', 'Claude Haiku 5.5']]),
      tog('aiOff', 'Use the engine coach only', 'Turns off Claude; explanations come from Stockfish and simple rules')),
    h('h2', {}, 'Make the coach your own'), promptEditor(),
    h('h2', {}, 'Board and engine'), h('div', { class: 'set' }, tog('sound', 'Sounds'), tog('coords', 'Board coordinates'), tog('showEval', 'Show the evaluation bar'),
      sel('depth', 'Analysis depth', 'Deeper is more accurate but slower, especially for importing many games', [[9, 'Fast (depth 9)'], [11, 'Normal (depth 11)'], [14, 'Deep (depth 14)']])),
    h('h2', {}, 'Your data'), h('div', { class: 'set' },
      h('div', { class: 'opt' }, h('label', {}, 'Where your progress is saved', h('small', {}, Sync.label()))),
      h('div', { class: 'opt' }, h('label', {}, 'Back up', h('small', {}, 'Profile, games, analysis, plan and puzzle history in one file')), Btn('Download', () => download(`chess-tutor-backup-${today()}.json`, JSON.stringify({ app: 'chess-tutor', v: 1, state: S, settings: { ...SET, aiKey: '' } })), 'sm')),
      h('div', { class: 'opt' }, h('label', {}, 'Restore', h('small', {}, 'Load a backup file (merges games)')), Btn('Load file', restore, 'sm')),
      h('div', { class: 'opt' }, h('label', {}, 'Start over', h('small', {}, 'Deletes everything in this browser')), h('button', { class: 'btn sm red', onclick: () => askYes('Delete all tutor data?', 'Games, report, plan and puzzle history will be deleted.', 'Delete everything', () => { for (const id of Object.keys(S.games)) Sync.delGame(id); S = {}; normState(); saveS(true); go('home'); }) }, 'Reset'))),
    h('p', { class: 'muted small' }, 'Engine: Stockfish 19 (GPL-3.0). Board: chessground (GPL-3.0). Rules: chess.js (BSD-2). Pieces: cburnett.'));
};
function promptEditor() {
  const ta = h('textarea', { rows: 6, placeholder: 'Write how you want the coach to teach you. Example: "Be blunt. Always ask me for my candidate moves first. Use the Socratic method. Relate everything to the King\'s Indian."' }); ta.value = SET.customPrompt;
  const show = h('pre', { class: 'promptshow' });
  const tabs = h('div', { class: 'stylepick' });
  const paint = () => { tabs.querySelectorAll('.stylebtn').forEach(b => b.classList.toggle('on', b.dataset.k === SET.style)); show.textContent = SET.style === 'custom' ? '' : STYLES[SET.style].prompt; show.hidden = SET.style === 'custom'; ta.hidden = SET.style !== 'custom'; };
  for (const [k, s] of Object.entries(STYLES).concat([['custom', { name: 'My prompt', who: 'Write your own', desc: 'Your words decide how the coach works for you.' }]])) tabs.append(h('button', { class: 'stylebtn', 'data-k': k, onclick: () => { SET.style = k; saveSet(); paint(); } }, h('b', {}, s.name), h('small', {}, s.who), h('span', {}, s.desc)));
  ta.addEventListener('input', () => { SET.customPrompt = ta.value; saveSet(); });
  const copyBtn = Btn('Start from the selected style', () => { const base = STYLES[SET.style] || STYLES.coach; SET.customPrompt = base.prompt.replace(/^Style:[^\n]*\n/, ''); SET.style = 'custom'; ta.value = SET.customPrompt; saveSet(); paint(); }, 'sm');
  const wrap = h('div', { class: 'card' }, h('p', { class: 'muted', style: 'margin-top:0' }, 'A prompt decides how the coach works for you: how deep it goes, how much it gives away, how long its answers are. Pick a style, or copy one and edit it.'), tabs, show, ta, h('div', { class: 'row' }, copyBtn), h('details', {}, h('summary', {}, 'What the coach always does (built from research on good human coaches)'), h('pre', { class: 'promptshow' }, COACH_BASE)));
  paint(); return wrap;
}
function restore() {
  const inp = h('input', { type: 'file', accept: '.json,application/json' });
  inp.onchange = async () => { try { const j = JSON.parse(await inp.files[0].text()); if (j.app !== 'chess-tutor' || !j.state) throw 0; const games = { ...S.games, ...(j.state.games || {}) }; S = j.state; S.games = games; normState(); if (j.settings) { const key = SET.aiKey; Object.assign(SET, j.settings, { aiKey: key }); saveSet(); } saveS(true); for (const g of Object.values(S.games)) Sync.putGame(g); toast('Restored'); go('home'); } catch { toast('That file isn\'t a Chess Tutor backup.'); } };
  inp.click();
}
