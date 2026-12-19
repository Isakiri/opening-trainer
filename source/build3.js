const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const SRC = '/home/user/app3', OUT = '/home/user/dist3';
fs.rmSync(OUT, { recursive: true, force: true });
const site = OUT + '/site'; fs.mkdirSync(site + '/vendor', { recursive: true });
execSync(`cat ${SRC}/src/1-core.js ${SRC}/src/2-model.js ${SRC}/src/3-engine-board.js ${SRC}/src/4-ui.js ${SRC}/src/5-settings.js ${SRC}/src/6-modes.js ${SRC}/src/7-main.js > ${SRC}/app.js`);
for (const f of ['index.html', 'style.css', 'app.js', 'data.js', 'pieces.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(SRC + '/' + f, site + '/' + f);
for (const f of ['chess.global.js', 'chessground.global.js', 'chessground.base.css', 'stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) fs.copyFileSync(SRC + '/vendor/' + f, site + '/vendor/' + f);
fs.cpSync(SRC + '/pieces', site + '/pieces', { recursive: true });
fs.writeFileSync(site + '/LICENSES.txt', `Line Lab: chess opening trainer for the Italian Game and the Modern Defense.

Third-party parts:
- chessground 9.2.1 (lichess.org), GPL-3.0: https://github.com/lichess-org/chessground
- chess.js 1.4.0, BSD-2-Clause: https://github.com/jhlywa/chess.js
- Stockfish 19 (stockfish.js lite single-threaded build), GPL-3.0: https://github.com/nmrugg/stockfish.js
- Piece sets from lichess.org (see pieces/LICENSES-lichess.md):
  cburnett by Colin M.L. Burnett (GPL-2.0+); Staunty by sadsnake1 (CC BY-NC-SA 4.0); Shahi Ivory Brown by Tamer Karatekin (free for personal and commercial use, no modification).

Because GPL-3.0 code is included, the app as a whole is distributed under GPL-3.0. The source is the files in this folder.
`);
const read = f => fs.readFileSync(site + '/' + f, 'utf8');
// single offline file: everything inlined, engine embedded as base64, piece images inlined
const piecesInline = execSync('node /home/user/tools/pieces-css.js pieces inline').toString();
let html = read('index.html');
const css = [read('vendor/chessground.base.css'), piecesInline, read('style.css')].join('\n');
const sfjs = read('vendor/stockfish-19-lite-single.js');
const wasm = fs.readFileSync(site + '/vendor/stockfish-19-lite-single.wasm').toString('base64');
const embed = 'window.SF_EMBED={js:' + JSON.stringify(sfjs) + ',wasm:"' + wasm + '"};';
const js = [read('vendor/chess.global.js'), read('vendor/chessground.global.js'), read('data.js'), embed, read('app.js')].map(x => x.replace(/<\/script/gi, '<\\/script'));
const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64');
html = html.replace(/<!--CSS-->[\s\S]*?<!--\/CSS-->/, () => '<style>\n' + css + '\n</style>')
  .replace(/<!--JS-->[\s\S]*?<!--\/JS-->/, () => js.map(x => '<script>\n' + x + '\n</script>').join('\n'))
  .replace('<link rel="manifest" href="manifest.webmanifest">', '')
  .replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', `<link rel="icon" href="${icon}">`)
  .replace('<link rel="apple-touch-icon" href="icon-192.png">', '');
fs.writeFileSync(OUT + '/line-lab-offline.html', html);
fs.copyFileSync(OUT + '/line-lab-offline.html', site + '/line-lab-offline.html');
const files = [];
(function walk(d, rel) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), r = rel ? rel + '/' + f : f; if (fs.statSync(p).isDirectory()) walk(p, r); else if (!['sw.js', 'line-lab-offline.html', 'LICENSES.txt'].includes(r) && !r.endsWith('.md')) files.push(r); } })(site, '');
const hash = crypto.createHash('sha1'); for (const f of files.sort()) hash.update(fs.readFileSync(site + '/' + f)); const build = hash.digest('hex').slice(0, 10);
fs.writeFileSync(site + '/sw.js', fs.readFileSync(SRC + '/sw.js', 'utf8').replace('__BUILD__', build).replace('__FILES__', JSON.stringify(['./', ...files])));
console.log('site', build, files.length, 'files; offline', Math.round(html.length / 1024), 'KB');
// Claude artifact variant: only files written here; libraries and the engine load from jsDelivr
const cl = OUT + '/claude'; fs.mkdirSync(cl, { recursive: true });
for (const f of ['app.js', 'style.css', 'data.js', 'icon.svg']) fs.copyFileSync(site + '/' + f, cl + '/' + f);
fs.writeFileSync(cl + '/pieces.css', execSync('node /home/user/tools/pieces-css.js').toString().split('\n').filter(l => !l.startsWith('.ps-lichess')).join('\n')
  .replace(/url\('pieces\/(staunty|ivory)\/(\w+)\.svg'\)/g, (m, s, k) => `url('https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/${s === 'ivory' ? 'shahi-ivory-brown' : s}/${k}.svg')`));
let ch = fs.readFileSync(SRC + '/index.html', 'utf8')
  .replace(/<!--CSS-->[\s\S]*?<!--\/CSS-->/, `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/chessground@9.2.1/assets/chessground.base.css">\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/chessground@9.2.1/assets/chessground.cburnett.css">\n<link rel="stylesheet" href="pieces.css">\n<link rel="stylesheet" href="style.css">`)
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
