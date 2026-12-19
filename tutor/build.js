// Builds the Chess Tutor: service worker for the website, a single offline HTML file, and the Claude artifact variant.
// Usage: node build.js <outDir>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = __dirname, OUT = process.argv[2] || path.join(SRC, '..', '..', 'dist-tutor');
const JS = ['puzzles.js', 'core.js', 'insight.js', 'games.js', 'coach.js', 'board.js', 'views.js', 'train.js', 'main.js'];
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
// 1. service worker for the website (lists every file, versioned by content hash)
const files = ['index.html', 'style.css', 'manifest.webmanifest', 'icon.svg', ...JS, ...fs.readdirSync(path.join(SRC, 'vendor')).map(f => 'vendor/' + f)];
const hash = crypto.createHash('sha1'); for (const f of files) hash.update(fs.readFileSync(path.join(SRC, f))); const build = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(SRC, 'sw.js'), read('sw.template.js').replace('__BUILD__', 'ct-' + build).replace('__FILES__', JSON.stringify(['./', ...files])));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
// 2. single offline file (engine embedded)
const css = ['vendor/chessground.base.css', 'vendor/chessground.cburnett.css', 'style.css'].map(read).join('\n');
const embed = 'window.SF_EMBED={js:' + JSON.stringify(read('vendor/stockfish-19-lite-single.js')) + ',wasm:"' + fs.readFileSync(path.join(SRC, 'vendor/stockfish-19-lite-single.wasm')).toString('base64') + '"};';
const scripts = [read('vendor/chess.global.js'), read('vendor/chessground.global.js'), embed, ...JS.map(read)].map(x => x.replace(/<\/script/gi, '<\\/script'));
let html = read('index.html')
  .replace(/<!--CSS-->[\s\S]*?<!--\/CSS-->/, () => '<style>\n' + css + '\n</style>')
  .replace(/<!--JS-->[\s\S]*?<!--\/JS-->/, () => scripts.map(x => '<script>\n' + x + '\n</script>').join('\n'))
  .replace('<link rel="manifest" href="manifest.webmanifest">', '')
  .replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', `<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(read('icon.svg')).toString('base64')}">`);
fs.writeFileSync(path.join(OUT, 'chess-tutor-offline.html'), html);
// 3. Claude artifact variant: our files only; libraries and the engine load from jsDelivr
const cl = path.join(OUT, 'claude'); fs.mkdirSync(cl);
for (const f of ['style.css', 'icon.svg', ...JS]) fs.copyFileSync(path.join(SRC, f), path.join(cl, f));
const ch = read('index.html')
  .replace(/<!--CSS-->[\s\S]*?<!--\/CSS-->/, ['chessground.base.css', 'chessground.cburnett.css'].map(f => `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/chessground@9.2.1/assets/${f}">`).join('\n') + '\n<link rel="stylesheet" href="style.css">')
  .replace(/<!--JS-->[\s\S]*?<!--\/JS-->/, `<script type="module">
import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';
import { Chessground } from 'https://cdn.jsdelivr.net/npm/chessground@9.2.1/+esm';
window.ChessLib = { Chess }; window.Chessground = Chessground;
window.SF_CDN = 'https://cdn.jsdelivr.net/npm/stockfish@19.0.1/bin/stockfish-19-asm.js';
for (const src of ${JSON.stringify(JS)}) await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.body.append(s); });
</script>`)
  .replace('<link rel="manifest" href="manifest.webmanifest">\n', '');
fs.writeFileSync(path.join(cl, 'index.html'), ch);
console.log('built', build, '→', OUT, '· offline', Math.round(html.length / 1024), 'KB');
