/* Node unit test for ChessReview.classifyGame with synthetic evals. */
global.window = {};
require('../docs/engine.js');
require('../docs/review.js');
const E = window.ChessEngine;
const R = window.ChessReview;

function ev(cpWhite, best, second) {
  return { cpWhite, mateWhite: 0, bestUci: best || null, secondCpWhite: second == null ? null : second };
}

function build(uciList) {
  const positions = [E.parseFEN(E.START_FEN)];
  const sans = [];
  for (const u of uciList) {
    const legal = E.legalMoves(positions[positions.length - 1]);
    const from = E.squareIndex(u.slice(0, 2));
    const to = E.squareIndex(u.slice(2, 4));
    const promo = u.length > 4 ? u[4] : null;
    const move = legal.find((m) => m.from === from && m.to === to && (m.promo || null) === promo);
    if (!move) throw new Error('bad uci ' + u);
    sans.push(E.san(positions[positions.length - 1], move, legal));
    positions.push(E.makeMove(positions[positions.length - 1], move));
  }
  return { positions, sans };
}

let failures = 0;
function expect(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + '  got=' + JSON.stringify(got) + (ok ? '' : '  want=' + JSON.stringify(want)));
  if (!ok) failures++;
}

/* 1. Book moves + last book annotation flag (e4 e5 Nf3 is all book; Nf3 is last) */
{
  const g = build(['e2e4', 'e7e5', 'g1f3']);
  const evals = [ev(60, 'e2e4', -20), ev(60, 'e7e5', 40), ev(60, 'g1f3', 30), ev(60, null, null)];
  const data = R.classifyGame({ positions: g.positions, sans: g.sans, uciMoves: ['e2e4', 'e7e5', 'g1f3'], evals });
  expect('book line', data.moves.map((m) => m.cls + ':' + m.san), ['book:e4', 'book:e5', 'book:Nf3']);
  expect('last book flag', data.moves.map((m) => m.lastBook), [false, false, true]);
}

/* 2. Blunder: white throws away a won position (played != best, drop > 20) */
{
  const g = build(['a2a3', 'e7e5']);
  const evals = [ev(800, 'd2d4', 300), ev(-200, 'e7e5', -100), ev(-200, null, null)];
  const data = R.classifyGame({ positions: g.positions, sans: g.sans, uciMoves: ['a2a3', 'e7e5'], evals });
  expect('miss instead of blunder (win was available)', data.moves[0].cls + ':' + data.moves[0].san, 'miss:a3');
}

/* 3. Miss: winning move available (wBest >= 62, drop >= 12) but played mediocre */
{
  const g = build(['e2e4', 'e7e5', 'a2a3', 'g8f6']);
  const evals = [
    ev(30, 'e2e4', 10), ev(30, 'e7e5', 10),
    ev(900, 'd1h5', 500), ev(300, 'g8f6', 100), ev(300, null, null)
  ];
  const data = R.classifyGame({ positions: g.positions, sans: g.sans, uciMoves: ['e2e4', 'e7e5', 'a2a3', 'g8f6'], evals });
  expect('miss', data.moves[2].cls + ':' + data.moves[2].san, 'miss:a3');
}

/* 4. Forced: the mover has exactly one legal move (Qh5+ vs Kh8, only Kg8) */
{
  const state = E.parseFEN('7k/6p1/8/7Q/8/8/8/6K1 b - - 0 1');
  const legal = E.legalMoves(state);
  if (legal.length !== 1) throw new Error('fixture broken, legal=' + legal.length);
  const san = E.san(state, legal[0], legal);
  const after = E.makeMove(state, legal[0]);
  const evals = [ev(-500, 'h8g8', null), ev(-400, null, null)];
  const data = R.classifyGame({ positions: [state, after], sans: [san], uciMoves: ['h8g8'], evals });
  expect('forced', data.moves[0].cls, 'forced');
}

/* 5. Great: best move where the 2nd best is far worse (non-book first move) */
{
  const g = build(['a2a3', 'e7e5']);
  const evals = [ev(100, 'a2a3', -400), ev(100, 'e7e5', 50), ev(100, null, null)];
  const data = R.classifyGame({ positions: g.positions, sans: g.sans, uciMoves: ['a2a3', 'e7e5'], evals });
  expect('great', data.moves[0].cls, 'great');
}

/* 6. Brilliant: best move + real queen sacrifice, still winning after the reply */
{
  const state = E.parseFEN('3qk3/3p4/8/8/8/8/8/3QK3 w - - 0 1');
  const legal = E.legalMoves(state);
  const move = legal.find((m) => E.squareName(m.from) === 'd1' && E.squareName(m.to) === 'd7');
  const san = E.san(state, move, legal);
  const pos1 = E.makeMove(state, move); // Qxd7+
  const reply = E.legalMoves(pos1).find((m) => E.squareName(m.from) === 'd8' && E.squareName(m.to) === 'd7');
  const pos2 = E.makeMove(pos1, reply); // Qxd7 recapture -> white lost Q for P
  const evals = [ev(500, 'd1d7', -200), ev(500, 'd8d7', 100), ev(500, null, null)];
  const data = R.classifyGame({ positions: [state, pos1, pos2], sans: [san, 'Qxd7'], uciMoves: ['d1d7', 'd8d7'], evals });
  expect('brilliant', data.moves[0].cls, 'brilliant');
}

/* 7. Accuracy bands from a +100 baseline (white mover, non-book move) */
{
  const bands = [[80, 'excellent'], [50, 'good'], [0, 'inaccuracy'], [-100, 'mistake'], [-400, 'blunder']];
  for (const [afterCp, want] of bands) {
    const g = build(['a2a3', 'e7e5']);
    const evals = [ev(100, 'd2d4', 40), ev(afterCp, 'e7e5', afterCp - 50), ev(afterCp, null, null)];
    const data = R.classifyGame({ positions: g.positions, sans: g.sans, uciMoves: ['a2a3', 'e7e5'], evals });
    expect('band ' + want + ' (after ' + afterCp + ')', data.moves[0].cls, want);
  }
}

/* 8. Best exactly matches engine best */
{
  const g = build(['g1f3']);
  const evals = [ev(30, 'g1f3', 10), ev(30, null, null)];
  const data = R.classifyGame({ positions: g.positions, sans: g.sans, uciMoves: ['g1f3'], evals });
  // g1f3 is a book start, so it is book; verify best detection with a non-book move:
  const g2 = build(['a2a3']);
  const evals2 = [ev(30, 'a2a3', 10), ev(30, null, null)];
  const data2 = R.classifyGame({ positions: g2.positions, sans: g2.sans, uciMoves: ['a2a3'], evals: evals2 });
  expect('best exact', data2.moves[0].cls, 'best');
  expect('book start', data.moves[0].cls, 'book');
}

/* 9. formatEval */
expect('formatEval 33', R.formatEval(33, 0), '+0.33');
expect('formatEval -120', R.formatEval(-120, 0), '-1.20');
expect('formatEval mate', R.formatEval(0, -3), '-M3');
expect('formatEval 1230', R.formatEval(1230, 0), '+12.3');

console.log(failures ? failures + ' FAILURES' : 'ALL PASS');
process.exit(failures ? 1 : 0);
