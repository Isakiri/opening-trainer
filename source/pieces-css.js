// pieces.css: one class per piece set on the board wrapper; files are referenced by URL (site) and can be inlined for the offline build.
const fs = require('fs'); const base = process.argv[2] || 'pieces'; const inline = process.argv[3] === 'inline';
const sets = ['lichess', 'staunty', 'ivory']; const names = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
let css = '';
for (const s of sets) for (const c of ['w', 'b']) for (const p of Object.keys(names)) {
  const file = `/home/user/app3/pieces/${s}/${c}${p}.svg`;
  const url = inline ? 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64') : `${base}/${s}/${c}${p}.svg`;
  css += `.ps-${s} .cg-wrap piece.${names[p]}.${c === 'w' ? 'white' : 'black'}{background-image:url('${url}')}\n`;
}
process.stdout.write(css);
