// Sanity check for the built-in fallback engine.
global.window = {};
require('../docs/engine.js');
require('../docs/ai.js');
const E = global.window.ChessEngine;
const AI = global.window.ChessAI;

let state = E.parseFEN(E.START_FEN);
for (const level of ['easy', 'normal', 'hard']) {
  const started = Date.now();
  const move = AI.bestMove(state, level);
  const ms = Date.now() - started;
  const legal = E.legalMoves(state);
  const key = (m) => m.from + '-' + m.to + '-' + (m.promo || '');
  const ok = legal.some((m) => key(m) === key(move));
  console.log(`${level}: ${move ? E.squareName(move.from) + E.squareName(move.to) + (move.promo || '') : 'none'} in ${ms}ms legal=${ok}`);
  if (!ok) process.exit(1);
}

// Play 30 plies hard vs easy to make sure nothing crashes and the game progresses.
state = E.parseFEN(E.START_FEN);
for (let ply = 0; ply < 30; ply++) {
  const level = ply % 2 === 0 ? 'hard' : 'easy';
  const move = AI.bestMove(state, level);
  if (!move) break;
  const legal = E.legalMoves(state);
  if (!legal.some((m) => m.from === move.from && m.to === move.to && (m.promo || null) === (move.promo || null))) {
    console.log('ILLEGAL MOVE at ply', ply);
    process.exit(1);
  }
  state = E.makeMove(state, move);
}
console.log('30-ply game finished, halfmove clock =', state.half, 'fullmove =', state.full);
console.log('All AI checks passed.');
