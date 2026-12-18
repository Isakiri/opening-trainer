const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = '/home/user/app', OUT = '/home/user/dist';
fs.rmSync(OUT, { recursive: true, force: true });
const site = OUT + '/site'; fs.mkdirSync(site + '/vendor', { recursive: true });
const data = JSON.parse(fs.readFileSync(SRC + '/data.json'));
data.evals = JSON.parse(fs.readFileSync(SRC + '/evals.json'));
data.puzzles = fs.existsSync(SRC + '/puzzles.json') ? JSON.parse(fs.readFileSync(SRC + '/puzzles.json')) : [];
const dataJs = 'window.DATA=' + JSON.stringify(data).replace(/</g, '\\u003c') + ';\n';
fs.writeFileSync(site + '/data.js', dataJs);
for (const f of ['index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png']) if (fs.existsSync(SRC + '/' + f)) fs.copyFileSync(SRC + '/' + f, site + '/' + f);
for (const f of fs.readdirSync(SRC + '/vendor')) fs.copyFileSync(SRC + '/vendor/' + f, site + '/vendor/' + f);
fs.writeFileSync(site + '/LICENSES.txt', 'Opening Trainer\n\nThird-party code included:\n- chessground 9.2.1 (lichess.org), GPL-3.0: https://github.com/lichess-org/chessground\n- chess.js 1.4.0, BSD-2-Clause: https://github.com/jhlywa/chess.js\n- Stockfish 19 (stockfish.js lite single-threaded build), GPL-3.0: https://github.com/nmrugg/stockfish.js\n- Piece set cburnett by Colin M.L. Burnett, GPL\n\nBecause GPL-3.0 code is included, this app as a whole is distributed under GPL-3.0. The source is the files in this folder.\n');
// single offline file: everything inlined, engine embedded as base64
const read = f => fs.readFileSync(site + '/' + f, 'utf8');
let html = read('index.html');
const css = ['vendor/chessground.base.css', 'vendor/chessground.brown.css', 'vendor/chessground.cburnett.css', 'style.css'].map(read).join('\n');
const sfjs = read('vendor/stockfish-19-lite-single.js');
const wasm = fs.readFileSync(site + '/vendor/stockfish-19-lite-single.wasm').toString('base64');
const embed = 'window.SF_EMBED={js:' + JSON.stringify(sfjs).replace(/<\/script/gi, '<\\/script') + ',wasm:"' + wasm + '"};';
const js = [read('vendor/chess.global.js'), read('vendor/chessground.global.js'), dataJs, embed, read('app.js')].map(x => x.replace(/<\/script/gi, '<\\/script'));
const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64');
html = html.replace(/<!--CSS-->[\s\S]*?<!--\/CSS-->/, '<style>\n' + css + '\n</style>')
  .replace(/<!--JS-->[\s\S]*?<!--\/JS-->/, () => js.map(x => '<script>\n' + x + '\n</script>').join('\n'))
  .replace('<link rel="manifest" href="manifest.webmanifest">', '')
  .replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', `<link rel="icon" href="${icon}">`)
  .replace('<link rel="apple-touch-icon" href="icon-192.png">', '');
fs.writeFileSync(site + '/opening-trainer-offline.html', html);
// service worker with file list + build hash
const files = [];
(function walk(d, rel) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), r = rel ? rel + '/' + f : f; if (fs.statSync(p).isDirectory()) walk(p, r); else if (!['sw.js', 'opening-trainer-offline.html', 'LICENSES.txt'].includes(r)) files.push(r); } })(site, '');
const hash = crypto.createHash('sha1'); for (const f of files.sort()) hash.update(fs.readFileSync(site + '/' + f)); const build = hash.digest('hex').slice(0, 10);
fs.writeFileSync(site + '/sw.js', fs.readFileSync(SRC + '/sw.js', 'utf8').replace('__BUILD__', build).replace('__FILES__', JSON.stringify(['./', ...files])));
console.log('built', build, files.length, 'files; offline file', Math.round(html.length / 1024), 'KB');
// ---- Claude artifact variant: only files written here; libraries load from the jsDelivr CDN ----
const cl = OUT + '/claude'; fs.mkdirSync(cl, { recursive: true });
for (const f of ['app.js', 'style.css', 'data.js', 'icon.svg']) fs.copyFileSync(site + '/' + f, cl + '/' + f);
let ch = fs.readFileSync(SRC + '/index.html', 'utf8')
  .replace(/<!--CSS-->[\s\S]*?<!--\/CSS-->/, ['chessground.base.css', 'chessground.brown.css', 'chessground.cburnett.css'].map(f => `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/chessground@9.2.1/assets/${f}">`).join('\n') + '\n<link rel="stylesheet" href="style.css">')
  .replace(/<!--JS-->[\s\S]*?<!--\/JS-->/, `<script type="module">
import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';
import { Chessground } from 'https://cdn.jsdelivr.net/npm/chessground@9.2.1/+esm';
window.ChessLib = { Chess }; window.Chessground = Chessground;
window.SF_CDN = 'https://cdn.jsdelivr.net/npm/stockfish@19.0.1/bin/stockfish-19-asm.js';
for (const src of ['data.js', 'app.js']) await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.body.append(s); });
</script>`)
  .replace('<link rel="manifest" href="manifest.webmanifest">\n', '').replace('<link rel="apple-touch-icon" href="icon-192.png">\n', '');
fs.writeFileSync(cl + '/index.html', ch);
console.log('claude variant ok');
