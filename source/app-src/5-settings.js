/* ---------- settings ---------- */
function seg(opts, cur, onPick) {
  const el = h('div', { class: 'seg' });
  const draw = v => { el.innerHTML = ''; for (const [k, label] of opts) el.append(h('button', { class: k === v ? 'on' : '', onclick: () => { onPick(k); draw(k); } }, label)); };
  draw(cur); return el;
}
function toggleRow(title, sub, key, after) {
  const t = h('button', { class: 'toggle' + (SET[key] ? ' on' : ''), role: 'switch', 'aria-checked': SET[key] ? 'true' : 'false', 'aria-label': title });
  t.onclick = () => { SET[key] = !SET[key]; t.classList.toggle('on', SET[key]); t.setAttribute('aria-checked', SET[key]); saveSet(); after && after(); };
  return h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', {}, title), sub ? h('small', {}, sub) : null), t);
}
const BOARDS = [['default', 'Default', '#ecd8bd', '#a7795a'], ['lichess', 'Lichess', '#f0d9b5', '#b58863'], ['green', 'Green', '#eeeed2', '#769656'], ['blue', 'Blue', '#dee3e6', '#8ca2ad'], ['darkblue', 'Dark Blue', '#c4d1dc', '#4b6d8e']];
const PIECES = window.SF_CDN ? [['lichess', 'Lichess']] : [['lichess', 'Lichess'], ['staunty', 'Staunty'], ['ivory', 'Ivory']];
function currentPgn() {
  const startFen = G.fens[0]; const g = new Chess(startFen); for (const s of G.sans.slice(0, G.view)) g.move(s);
  const hdr = startFen === START ? '' : `[SetUp "1"]\n[FEN "${startFen}"]\n\n`;
  return hdr + g.pgn().replace(/^\[.*\]\n/gm, '').trim();
}
function lichessUrl() { const fen = G.fens[G.view]; return 'https://lichess.org/analysis/standard/' + fen.replace(/ /g, '_') + '?color=' + (S.C ? cname(S.C.color) : 'white'); }
function openSettings() {
  const C = S.C;
  const soundBtn = h('button', { class: 'btn sm', onclick: () => { SET.sound = !SET.sound; saveSet(); drawSound(); if (SET.sound) sound('good'); } });
  const drawSound = () => { soundBtn.innerHTML = ''; soundBtn.append(icon(SET.sound ? 'sound' : 'mute'), SET.sound ? 'Sound on' : 'Sound off'); };
  drawSound();
  const boardSw = h('div', { class: 'swatches' }); const drawBoards = () => { boardSw.innerHTML = ''; for (const [k, n, l, d] of BOARDS) boardSw.append(h('button', { class: 'swatch' + (SET.board === k ? ' on' : ''), onclick: () => { SET.board = k; saveSet(); drawBoards(); } }, h('div', { class: 'sq' }, h('i', { style: `background:${l}` }), h('i', { style: `background:${d}` }), h('i', { style: `background:${d}` }), h('i', { style: `background:${l}` })), n)); };
  drawBoards();
  const pieceSw = h('div', { class: 'swatches' }); const drawPieces = () => { pieceSw.innerHTML = ''; for (const [k, n] of PIECES) pieceSw.append(h('button', { class: 'swatch' + (SET.pieces === k ? ' on' : ''), onclick: () => { SET.pieces = k; saveSet(); drawPieces(); } }, h('div', { class: 'pc', style: `background-image:url('${pieceUrl(k)}')` }), n)); };
  drawPieces();
  const notesDesc = h('p', { class: 'desc' }, NOTES_DESC[SET.notes]);
  const body = [
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, soundBtn, C ? h('button', { class: 'btn sm', onclick: () => { m.close(); openLinePicker(); } }, icon('grid'), 'Select line') : null),
    h('h4', {}, 'Help'),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Coach notes')), h('div', { style: 'margin-top:8px' }, seg([['auto', 'Auto'], ['every', 'Every move'], ['tap', 'On tap']], SET.notes, v => { SET.notes = v; saveSet(); notesDesc.textContent = NOTES_DESC[v]; })), (() => { return notesDesc; })()),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Arrows')), h('div', { style: 'margin-top:8px' }, seg([['off', 'Off'], ['notes', 'With notes'], ['always', 'Always']], SET.arrows, v => { SET.arrows = v; saveSet(); }))),
    toggleRow('Evaluation bar', 'Deep Stockfish 17.1 evaluations for every book position', 'evalBar', () => updateEval()),
    h('h4', {}, 'Looks'),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Board')), h('div', { style: 'margin-top:8px' }, boardSw)),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Pieces'), window.SF_CDN ? h('small', {}, 'Staunty and Ivory are on the website version.') : null), h('div', { style: 'margin-top:8px' }, pieceSw)),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Board size'), h('small', {}, 'On phones the board always fills the width.')), h('div', { style: 'margin-top:8px' }, seg([['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full']], SET.size, v => { SET.size = v; saveSet(); setTimeout(() => cg && cg.redrawAll(), 50); }))),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Coach text size')), h('div', { style: 'margin-top:8px' }, seg([['d', 'Default'], ['l', 'Large'], ['xl', 'Extra large']], SET.text, v => { SET.text = v; saveSet(); }))),
    C ? [h('h4', {}, 'This course'),
      h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', {}, 'Training depth'), h('small', {}, 'Progress on all lines is kept when switching')), h('button', { class: 'btn sm', onclick: () => { m.close(); openDepth(C); } }, TIERS[depthOf(C)].name + ' ›')),
      toggleRow('Skip the shared start', 'Start each line where it branches off. Kicks in after your first finished line.', 'skipShared')] : null,
    h('h4', {}, 'Arena'),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { class: 'l' }, h('b', {}, 'Opponent strength'), h('small', {}, 'Once the game leaves your repertoire, Stockfish plays at this level.')), h('div', { style: 'margin-top:8px' }, seg([[2, 'Easy'], [6, 'Club'], [12, 'Strong'], [20, 'Max']], SET.arenaLevel, v => { SET.arenaLevel = +v; saveSet(); }))),
    h('h4', {}, 'Sound and feel'),
    toggleRow('Confetti', 'Celebrate finished lines and records', 'confetti'),
    C ? [h('h4', {}, 'Share this position'),
      h('div', { class: 'sharebtns' },
        h('a', { class: 'btn sm', href: lichessUrl(), target: '_blank', rel: 'noopener' }, 'Open in Lichess ↗'),
        h('button', { class: 'btn sm', onclick: () => copyText(currentPgn() || '*', 'PGN') }, 'Copy PGN'),
        h('button', { class: 'btn sm', onclick: () => copyText(G.fens[G.view], 'FEN') }, 'Copy FEN'))] : null,
    h('h4', {}, 'Your progress'),
    h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', { 'data-synctext': '' }, Sync.label()), h('small', {}, inClaude() ? 'Inside Claude your progress follows your Claude account to any device.' : Gist.on ? 'Every change is saved here and to a private Gist on your GitHub, so any browser you connect stays in step.' : 'Right now progress is saved in this browser only. Set up sync below to use it in every browser.'))),
    inClaude() ? null : h('div', { class: 'setrow' }, h('div', { class: 'l' }, h('b', {}, 'Sync across browsers and devices'), h('small', { 'data-gist': '' }, Gist.label())),
      Gist.on ? h('div', { style: 'display:flex;gap:6px' }, h('button', { class: 'btn sm', onclick: () => Gist.pull() }, 'Sync now'), h('button', { class: 'btn sm ghost', onclick: () => confirmBox('Stop syncing this browser?', 'Disconnect', () => { Gist.disconnect(); m.close(); openSettings(); }) }, 'Disconnect'))
        : h('button', { class: 'btn sm pri', onclick: () => { m.close(); openGistSetup(); } }, 'Set up sync')),
    h('div', { class: 'sharebtns' },
      h('button', { class: 'btn sm', onclick: () => copyText(exportCode(), 'Transfer code') }, 'Copy transfer code'),
      h('button', { class: 'btn sm', onclick: () => openImport() }, 'Paste a code'),
      h('button', { class: 'btn sm', onclick: () => downloadText(`line-lab-backup-${today()}.json`, JSON.stringify(P)) }, 'Download backup'),
      C ? h('button', { class: 'btn sm ghost', onclick: () => confirmBox(`Reset ${C.short}?`, 'Reset', () => resetCourse(C)) }, 'Reset this course') : null),
  ];
  const m = openModal('Settings', body);
}
const NOTES_DESC = { auto: "Explains a move the first time and after a mistake. Moves you know, it just asks.", every: 'Explains every move, even the ones you know.', tap: 'Stays quiet. Tap Hint when you want an explanation.' };
function pieceUrl(set) { const rules = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } }); const rule = rules.find(x => x.selectorText && x.selectorText.includes(`.ps-${set} .cg-wrap piece.knight.white`)) || rules.find(x => x.selectorText && /piece\.knight\.white/.test(x.selectorText) && !x.selectorText.includes('.ps-')); return rule ? rule.style.backgroundImage.replace(/^url\(["']?|["']?\)$/g, '') : ''; }
function openImport() {
  const ta = h('textarea', { class: 'code', placeholder: 'Paste a transfer code (starts with LL1.) or the contents of a backup file' });
  const m = openModal('Load progress', h('p', { class: 'desc' }, 'Your current progress is merged with it. For each move the most recent review wins.'), ta,
    h('div', { style: 'display:flex;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn pri', onclick: () => { if (importData(ta.value)) { m.close(); toast('Progress loaded'); rerender(); } else toast("That code didn't work. Check it was copied in full."); } }, 'Load')));
}
function resetCourse(C) {
  P.reset[C.id] = Date.now();
  for (const k of Object.keys(P.cards)) if (k.startsWith(C.id + '|')) delete P.cards[k];
  for (const L of C.lines) delete P.disc[L.id];
  for (const k of Object.keys(P.mcards)) if (P.mcards[k].course === C.id) P.mcards[k].retired = true;
  for (const k of Object.keys(P.modes)) if (k.startsWith(C.id + ':')) P.modes[k] = 0;
  for (const k of Object.keys(P.mcards)) if (P.mcards[k].course === C.id) { P.mcards[k].upd = Date.now(); Sync.putM(P.mcards[k]); }
  saveP(); Sync.metaSoon(0); toast(`${C.short} reset`); openCourse(C);
}

function openGistSetup() {
  const inp = h('input', { type: 'password', placeholder: 'Paste the token (starts with ghp_)', autocomplete: 'off', style: 'width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--text);font:inherit' });
  const msg = h('p', { class: 'desc' });
  const go = h('button', { class: 'btn pri block', onclick: async () => {
    if (!inp.value.trim()) return; go.disabled = true; msg.textContent = 'Connecting…';
    const ok = await Gist.connect(inp.value);
    if (ok) { m.close(); toast('Sync is on. Your progress is merged and saved to GitHub.'); rerender(); }
    else { go.disabled = false; msg.textContent = Gist.state === 'bad' ? "GitHub didn't accept that token. Make sure the gist box was ticked." : "Couldn't reach GitHub. Check your connection and try again."; Gist.disconnect(); }
  } }, 'Connect');
  const m = openModal('Sync across browsers',
    h('p', { class: 'desc' }, 'Your progress is kept in a private Gist on your own GitHub account. There is nothing else to sign up for. Do this once in each browser or device.'),
    h('ol', { style: 'padding-left:20px;line-height:1.7;margin:14px 0' },
      h('li', {}, h('a', { href: 'https://github.com/settings/tokens/new?scopes=gist&description=Line%20Lab%20sync', target: '_blank', rel: 'noopener' }, 'Open this GitHub page ↗'), ' (sign in if asked). The "gist" box is already ticked.'),
      h('li', {}, 'Set Expiration to "No expiration", then press ', h('b', {}, 'Generate token'), ' at the bottom.'),
      h('li', {}, 'Copy the token and paste it here. Keep it somewhere safe, like a note, to use in your other browsers.')),
    inp, msg, h('div', { style: 'margin-top:12px' }, go),
    h('p', { class: 'desc' }, 'The token only lets Line Lab read and write your gists. It stays in this browser and is sent only to GitHub.'));
  setTimeout(() => inp.focus(), 50);
}
