// Engine self-check: perft counts, SAN, en passant, castling, promotion, game end.
global.window = {};
require('../docs/engine.js');
const E = global.window.ChessEngine;

let failures = 0;

function check(name, actual, expected) {
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${actual}${ok ? '' : ` (expected ${expected})`}`);
}

function perft(state, depth) {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const move of E.legalMoves(state)) {
    nodes += perft(E.makeMove(state, move), depth - 1);
  }
  return nodes;
}

function play(fen, sans) {
  let state = E.parseFEN(fen);
  for (const wanted of sans) {
    const legal = E.legalMoves(state);
    const found = legal.map((m) => E.san(state, m, legal)).filter((s) => s === wanted);
    if (!found.length) throw new Error(`move ${wanted} not legal in ${fen}`);
    const move = legal.find((m) => E.san(state, m, legal) === wanted);
    state = E.makeMove(state, move);
  }
  return state;
}

// Start position and the standard perft suite (shallow depths).
check('start d1', perft(E.parseFEN(E.START_FEN), 1), 20);
check('start d2', perft(E.parseFEN(E.START_FEN), 2), 400);
check('start d3', perft(E.parseFEN(E.START_FEN), 3), 8902);

const kiwipete = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
check('kiwipete d1', perft(E.parseFEN(kiwipete), 1), 48);
check('kiwipete d2', perft(E.parseFEN(kiwipete), 2), 2039);

const pos3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
check('pos3 d1', perft(E.parseFEN(pos3), 1), 14);
check('pos3 d2', perft(E.parseFEN(pos3), 2), 191);
check('pos3 d3', perft(E.parseFEN(pos3), 3), 2812);

const pos4 = 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1';
check('pos4 d1', perft(E.parseFEN(pos4), 1), 6);
check('pos4 d2', perft(E.parseFEN(pos4), 2), 264);
check('pos4 d3', perft(E.parseFEN(pos4), 3), 9467);

const pos5 = 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8';
check('pos5 d1', perft(E.parseFEN(pos5), 1), 44);
check('pos5 d2', perft(E.parseFEN(pos5), 2), 1486);

const pos6 = 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10';
check('pos6 d1', perft(E.parseFEN(pos6), 1), 46);
check('pos6 d2', perft(E.parseFEN(pos6), 2), 2079);

// SAN: Italian opening with castling.
const preCastle = play(E.START_FEN, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
const castleLegal = E.legalMoves(preCastle);
const castleMove = castleLegal.find((m) => m.flags && m.flags.castle && m.flags.castle === 'K');
check('castling available', Boolean(castleMove), true);
check('castling SAN', castleMove ? E.san(preCastle, castleMove, castleLegal) : 'none', 'O-O');
if (castleMove) {
  const castledState = E.makeMove(preCastle, castleMove);
  check('castled king on g1', castledState.board[6].t === 'k' && castledState.board[6].c === 'w', true);
  check('castled rook on f1', castledState.board[5].t === 'r' && castledState.board[5].c === 'w', true);
  check('castling rights gone', castledState.castling.K || castledState.castling.Q, false);
}

// En passant: 1.e4 a6 2.e5 d5 3.exd6.
const epState = play(E.START_FEN, ['e4', 'a6', 'e5', 'd5']);
const epLegal = E.legalMoves(epState);
const epMove = epLegal.find((m) => m.flags && m.flags.ep);
check('en passant exists', Boolean(epMove), true);
check('en passant SAN', epMove ? E.san(epState, epMove, epLegal) : 'none', 'exd6');
if (epMove) {
  const after = E.makeMove(epState, epMove);
  check('en passant removes pawn', after.board[35], null);
  check('en passant lands on d6', after.board[43] && after.board[43].t, 'p');
}

// Promotion: four options and SAN.
const promoFen = '8/P7/8/8/8/8/8/k6K w - - 0 1';
const promoState = E.parseFEN(promoFen);
const promoMoves = E.legalMoves(promoState).filter((m) => m.from === 48 && m.to === 56);
check('promotion move count', promoMoves.length, 4);
check('promotion SANs', promoMoves.map((m) => E.san(promoState, m, E.legalMoves(promoState))).sort().join(','), 'a8=B,a8=N,a8=Q+,a8=R+');

// Fool's mate.
const mate = play(E.START_FEN, ['f3', 'e5', 'g4', 'Qh4#']);
const mateStatus = E.gameStatus(mate, E.legalMoves(mate), 1);
check('fools mate over', mateStatus.over, true);
check('fools mate result', mateStatus.result, '0-1');
check('fools mate reason', mateStatus.reason, 'checkmate');

// Stalemate.
const stale = E.parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
const staleStatus = E.gameStatus(stale, E.legalMoves(stale), 1);
check('stalemate over', staleStatus.over, true);
check('stalemate result', staleStatus.result, '1/2-1/2');
check('stalemate reason', staleStatus.reason, 'stalemate');

// Insufficient material.
const bare = E.parseFEN('8/8/8/8/8/5k2/8/4K3 w - - 0 1');
const bareStatus = E.gameStatus(bare, E.legalMoves(bare), 1);
check('insufficient material', bareStatus.reason, 'insufficient material');

// Threefold repetition: knights out and back twice.
let rep = E.parseFEN(E.START_FEN);
const repKeys = [E.positionKey(rep)];
for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) {
  const legal = E.legalMoves(rep);
  const move = legal.find((m) => E.san(rep, m, legal) === san);
  rep = E.makeMove(rep, move);
  repKeys.push(E.positionKey(rep));
}
const lastKey = repKeys[repKeys.length - 1];
check('threefold count', repKeys.filter((k) => k === lastKey).length, 3);
const repStatus = E.gameStatus(rep, E.legalMoves(rep), repKeys.filter((k) => k === lastKey).length);
check('threefold reason', repStatus.reason, 'threefold repetition');

// Fifty-move rule.
const fifty = E.parseFEN('8/8/8/8/8/5k2/8/4K3 w - - 100 60');
const fiftyStatus = E.gameStatus(fifty, E.legalMoves(fifty), 1);
check('fifty-move rule', fiftyStatus.reason, 'fifty-move rule');

console.log(failures === 0 ? '\nAll engine checks passed.' : `\n${failures} engine check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
