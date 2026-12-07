// Builds docs/pieces.js (window.PIECE_SVG) from the SVG files in pieces-src/.
const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'pieces-src');
const outFile = path.join(__dirname, '..', 'docs', 'pieces.js');

const ids = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
const parts = [];

for (const id of ids) {
  const file = path.join(srcDir, `${id}.svg`);
  let svg = fs.readFileSync(file, 'utf8').trim();
  const open = svg.indexOf('>');
  const close = svg.lastIndexOf('</svg>');
  if (open < 0 || close < 0) throw new Error(`bad svg: ${file}`);
  let inner = svg.slice(open + 1, close).trim();
  // The inline color-scheme hint is irrelevant once the markup lives inside a symbol.
  inner = inner.replace(/\sstyle="color-scheme:[^"]*"/g, '');
  parts.push(`  ${id}: ${JSON.stringify(inner)}`);
}

const out = `// Cburnett chess piece artwork (Colin M.L. Burnett, CC BY-SA 3.0),
// inlined as SVG symbol content. Source: lichess-org/lila public/piece/cburnett.
window.PIECE_SVG = {
${parts.join(',\n')}
};
`;
fs.writeFileSync(outFile, out);
console.log('wrote', outFile, fs.statSync(outFile).size, 'bytes');
