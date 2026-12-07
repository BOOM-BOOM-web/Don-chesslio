// Builds docs/offline.html — the whole app (CSS, piece art, scripts and the
// single-threaded Stockfish build) inlined into one portable HTML file that
// works from file:// with no server and no internet.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'docs');
const outFile = path.join(root, 'offline.html');

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const scriptNames = ['vendor/peerjs.min.js', 'pieces.js', 'engine.js', 'ai.js', 'review.js', 'uci.js', 'net.js', 'app.js'];
const scripts = scriptNames.map((name) => fs.readFileSync(path.join(root, name), 'utf8'));

// Single-threaded Stockfish 10. The WebAssembly binary is reconstructed from
// the base64 copy that ships in the repo (keeps binary blobs out of git).
// The base64 is stored as a (chunked) JS string literal, so evaluate the
// snippet instead of pattern-matching it.
const sfLoader = fs.readFileSync(path.join(root, 'stockfish', 'sf10', 'stockfish.wasm.js'), 'utf8');
const b64Source = fs.readFileSync(path.join(root, 'stockfish', 'sf10', 'stockfish.wasm.b64.js'), 'utf8');
const sandbox = {};
new Function('self', b64Source)(sandbox);
const sfWasm = sandbox.__SF_B64__;
if (!sfWasm || sfWasm.length < 300000) {
  throw new Error('could not extract base64 wasm from stockfish.wasm.b64.js');
}

// Patch the loader so the wasm binary comes from an inline blob URL instead
// of a fetch; supports both known Stockfish 10 loader layouts.
const PATCHES = [
  'wasmBinaryFile=Module.wasmBinaryFile||"stockfish.wasm"',
  'wasmBinaryFile="stockfish.wasm"'
];
let patchedLoader = null;
for (const pat of PATCHES) {
  if (sfLoader.includes(pat)) {
    patchedLoader = sfLoader.replace(pat, 'wasmBinaryFile=self.__SF_WASM_URL__');
    break;
  }
}
if (patchedLoader === null) throw new Error('SF10 loader patch did not apply');

const inline = `window.STOCKFISH_INLINE = {
  loader: ${JSON.stringify(patchedLoader)},
  wasmB64: ${JSON.stringify(sfWasm)}
};`;

for (let i = 0; i < scriptNames.length; i++) {
  if (scripts[i].includes('</script')) throw new Error(`${scriptNames[i]} contains a closing script tag`);
}
if (patchedLoader.includes('</script')) throw new Error('SF10 loader contains a closing script tag');

html = html.replace(
  '<link rel="stylesheet" href="style.css">',
  '<style>\n' + css + '\n</style>'
);
html = html.replace(
  '<script src="vendor/peerjs.min.js"></script>\n  <script src="pieces.js"></script>\n  <script src="engine.js"></script>\n  <script src="ai.js"></script>\n  <script src="review.js"></script>\n  <script src="uci.js"></script>\n  <script src="net.js"></script>\n  <script src="app.js"></script>',
  '<script>\n' + inline + '\n</script>\n' +
  scriptNames.map((name, i) => '<script>\n' + scripts[i] + '\n</script>').join('\n')
);

for (const ref of ['href="style.css"', 'src="vendor/peerjs.min.js"', 'src="pieces.js"', 'src="engine.js"', 'src="ai.js"', 'src="review.js"', 'src="uci.js"', 'src="net.js"', 'src="app.js"']) {
  if (html.includes(ref)) throw new Error(`external reference was not inlined: ${ref}`);
}

fs.writeFileSync(outFile, html);
console.log('wrote', outFile, fs.statSync(outFile).size, 'bytes');
