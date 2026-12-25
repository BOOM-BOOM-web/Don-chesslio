/* Chess UI: board, clocks, move list, promotion, undo, computer opponent,
   and the chess.com-style game review (classification, eval graph, navigation). */
(function () {
  'use strict';

  const E = window.ChessEngine;
  const R = window.ChessReview;
  const FILES = 'abcdefgh';
  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const PROMO_ORDER = ['q', 'r', 'b', 'n'];
  const MATE_CP = 10000;

  const els = {
    board: document.getElementById('board'),
    turnDot: document.getElementById('turnDot'),
    turnText: document.getElementById('turnText'),
    resultText: document.getElementById('resultText'),
    clocks: document.getElementById('clocks'),
    clockW: document.getElementById('clockW'),
    clockB: document.getElementById('clockB'),
    timeW: document.getElementById('timeW'),
    timeB: document.getElementById('timeB'),
    capW: document.getElementById('capW'),
    capB: document.getElementById('capB'),
    scoreW: document.getElementById('scoreW'),
    scoreB: document.getElementById('scoreB'),
    moves: document.getElementById('moves'),
    btnNew: document.getElementById('btnNew'),
    btnUndo: document.getElementById('btnUndo'),
    btnFlip: document.getElementById('btnFlip'),
    clockSelect: document.getElementById('clockSelect'),
    modeSelect: document.getElementById('modeSelect'),
    sideSelect: document.getElementById('sideSelect'),
    levelSelect: document.getElementById('levelSelect'),
    aiOptions: document.getElementById('aiOptions'),
    engineInfo: document.getElementById('engineInfo'),
    promoModal: document.getElementById('promoModal'),
    promoChoices: document.getElementById('promoChoices'),
    promoCancel: document.getElementById('promoCancel'),
    panel: document.getElementById('panel'),
    statusCard: document.getElementById('statusCard'),
    capturedCard: document.getElementById('capturedCard'),
    movesCard: document.getElementById('movesCard'),
    controlsCard: document.getElementById('controlsCard'),
    reviewCard: document.getElementById('reviewCard'),
    btnReview: document.getElementById('btnReview'),
    btnReviewTop: document.getElementById('btnReviewTop'),
    btnReviewClose: document.getElementById('btnReviewClose'),
    reviewIcon: document.getElementById('reviewIcon'),
    reviewText: document.getElementById('reviewText'),
    reviewEval: document.getElementById('reviewEval'),
    reviewProg: document.getElementById('reviewProg'),
    reviewBar: document.getElementById('reviewBar'),
    reviewProgText: document.getElementById('reviewProgText'),
    reviewMoves: document.getElementById('reviewMoves'),
    reviewGraph: document.getElementById('reviewGraph'),
    navFirst: document.getElementById('navFirst'),
    navPrev: document.getElementById('navPrev'),
    navNext: document.getElementById('navNext'),
    navLast: document.getElementById('navLast'),
    evalbar: document.getElementById('evalbar'),
    evalbarFill: document.getElementById('evalbarFill'),
    evalbarNum: document.getElementById('evalbarNum'),
    arrows: document.getElementById('arrows'),
    onlineOptions: document.getElementById('onlineOptions'),
    onlineSide: document.getElementById('onlineSide'),
    btnHost: document.getElementById('btnHost'),
    btnJoinToggle: document.getElementById('btnJoinToggle'),
    btnJoin: document.getElementById('btnJoin'),
    joinRow: document.getElementById('joinRow'),
    joinCode: document.getElementById('joinCode'),
    roomRow: document.getElementById('roomRow'),
    roomCode: document.getElementById('roomCode'),
    btnCancelRoom: document.getElementById('btnCancelRoom'),
    onlineStatus: document.getElementById('onlineStatus'),
    btnResign: document.getElementById('btnResign'),
    btnDraw: document.getElementById('btnDraw'),
    btnRematch: document.getElementById('btnRematch'),
    btnPgn: document.getElementById('btnPgn'),
    offerModal: document.getElementById('offerModal'),
    offerText: document.getElementById('offerText'),
    offerAccept: document.getElementById('offerAccept'),
    offerDecline: document.getElementById('offerDecline')
  };

  const S = {
    game: null,
    legal: [],
    selected: -1,
    targets: new Map(),
    flipped: false,
    over: false,
    status: null,
    pending: null,
    snapshots: [],
    sans: [],
    captured: { w: [], b: [] },
    repKeys: [],
    lastMove: null,
    mode: 'two',
    humanColor: 'w',
    level: 'normal',
    thinking: false,
    thinkingLabel: '',
    engine: null,
    enginePromise: null,
    engineName: '',
    engineReady: false,
    uciMoves: [],
    aiToken: 0,
    clock: { enabled: true, minutes: 10, times: { w: 600000, b: 600000 }, running: false, active: 'w', last: 0 },
    confirmNew: false,
    confirmTimer: 0,
    joinOpen: false,
    onlineError: '',
    offer: null,
    resignArmed: false,
    resignTimer: 0,
    drag: null,
    markDrag: null,
    suppressClick: false,
    marks: { arrows: new Map(), squares: new Map() },
    online: { connected: false, myColor: 'w', hostColor: 'w', minutes: 10 },
    review: {
      active: false,
      running: false,
      token: 0,
      snapshot: null,
      analysed: null,
      cursor: 0,
      progress: 0,
      total: 0
    }
  };

  // ---------- pieces ----------

  function injectDefs() {
    const defs = document.getElementById('pieceDefs');
    for (const [id, inner] of Object.entries(window.PIECE_SVG)) {
      const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');
      symbol.setAttribute('id', 'p-' + id);
      symbol.setAttribute('viewBox', '0 0 45 45');
      symbol.innerHTML = inner;
      defs.appendChild(symbol);
    }
  }

  function pieceSvg(color, type, className) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 45 45');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#p-' + color + type.toUpperCase());
    svg.appendChild(use);
    return svg;
  }

  // ---------- game setup ----------

  function resetReview() {
    S.review.token += 1;
    S.review.active = false;
    S.review.running = false;
    S.review.snapshot = null;
    S.review.analysed = null;
    S.review.cursor = 0;
    S.review.progress = 0;
    S.review.total = 0;
    els.arrows.innerHTML = '';
  }

  function newGame() {
    abortThinking();
    resetReview();
    S.game = E.parseFEN(E.START_FEN);
    S.legal = E.legalMoves(S.game);
    S.selected = -1;
    S.targets.clear();
    S.over = false;
    S.status = null;
    S.pending = null;
    S.snapshots = [];
    S.sans = [];
    S.captured = { w: [], b: [] };
    S.repKeys = [E.positionKey(S.game)];
    S.lastMove = null;
    S.uciMoves = [];
    S.drag = null;
    S.markDrag = null;
    S.marks.arrows.clear();
    S.marks.squares.clear();

    S.mode =
      els.modeSelect.value === 'computer'
        ? 'computer'
        : els.modeSelect.value === 'online'
          ? 'online'
          : 'two';
    if (S.mode === 'online') {
      S.humanColor = S.online.connected ? S.online.myColor : 'w';
      S.clock.minutes = S.online.connected
        ? S.online.minutes
        : Number(els.clockSelect.value) || 0;
    } else {
      S.humanColor = els.sideSelect.value === 'b' ? 'b' : 'w';
      S.clock.minutes = Number(els.clockSelect.value) || 0;
    }
    S.level = els.levelSelect.value || 'normal';
    S.flipped = S.mode !== 'two' && S.humanColor === 'b';
    S.clock.enabled = S.clock.minutes > 0;
    S.clock.times = { w: S.clock.minutes * 60000, b: S.clock.minutes * 60000 };
    S.clock.running = false;
    S.clock.active = 'w';
    S.clock.last = performance.now();
    hidePromo();
    hideOffer();
    resetNewConfirm();
    renderAll();

    if (S.mode === 'computer' && !S.over && S.game.turn !== S.humanColor) {
      scheduleComputerMove();
    }
  }

  // ---------- selection & moves ----------

  function targetsFor(i) {
    const map = new Map();
    for (const move of S.legal) {
      if (move.from !== i) continue;
      if (!map.has(move.to)) map.set(move.to, []);
      map.get(move.to).push(move);
    }
    return map;
  }

  function selectSquare(i) {
    S.selected = i;
    S.targets = targetsFor(i);
    sound('select');
    renderBoard();
  }

  function clearSelection() {
    S.selected = -1;
    S.targets.clear();
    renderBoard();
  }

  function onBoardClick(event) {
    if (S.suppressClick) {
      S.suppressClick = false;
      return;
    }
    if (S.review.active) return;
    if (S.over || S.pending || S.thinking) return;
    if (S.mode === 'computer' && S.game.turn !== S.humanColor) return;
    if (S.mode === 'online' && (!S.online.connected || S.game.turn !== S.humanColor)) return;
    const square = event.target.closest('.sq');
    if (!square) return;
    const i = Number(square.dataset.i);

    if (S.selected >= 0 && S.targets.has(i)) {
      const moves = S.targets.get(i);
      if (moves[0].promo) {
        openPromo(moves);
        return;
      }
      applyMove(moves[0]);
      return;
    }

    const piece = S.game.board[i];
    if (piece && piece.c === S.game.turn) {
      if (S.selected === i) clearSelection();
      else selectSquare(i);
    } else {
      clearSelection();
    }
  }

  function applyMove(move, opts) {
    S.snapshots.push({
      game: E.cloneState(S.game),
      sans: S.sans.slice(),
      captured: { w: S.captured.w.slice(), b: S.captured.b.slice() },
      repKeys: S.repKeys.slice(),
      clockTimes: { w: S.clock.times.w, b: S.clock.times.b },
      lastMove: S.lastMove,
      uciMoves: S.uciMoves.slice()
    });

    const sanText = E.san(S.game, move, S.legal);
    if (move.capture) S.captured[move.piece.c].push(move.capture);

    S.game = E.makeMove(S.game, move);
    const uciText =
      E.squareName(move.from) + E.squareName(move.to) + (move.promo ? move.promo : '');
    S.sans.push(sanText);
    S.uciMoves.push(uciText);
    S.repKeys.push(E.positionKey(S.game));
    S.legal = E.legalMoves(S.game);
    S.selected = -1;
    S.targets.clear();
    S.lastMove = { from: move.from, to: move.to };
    S.marks.arrows.clear();
    S.marks.squares.clear();

    const mover = move.piece.c;
    if (S.clock.enabled) {
      const now = performance.now();
      S.clock.times[mover] = Math.max(0, S.clock.times[mover] - (now - S.clock.last));
      S.clock.last = now;
      S.clock.active = S.game.turn;
      S.clock.running = true;
      if (S.mode === 'online' && S.online.connected && !(opts && opts.remote)) {
        ChessNet.send({ t: 'mv', uci: uciText, time: Math.round(S.clock.times[mover]) });
      }
    } else {
      S.clock.last = performance.now();
      if (S.mode === 'online' && S.online.connected && !(opts && opts.remote)) {
        ChessNet.send({ t: 'mv', uci: uciText });
      }
    }

    const repetitions = S.repKeys.filter((k) => k === S.repKeys[S.repKeys.length - 1]).length;
    S.status = E.gameStatus(S.game, S.legal, repetitions);
    if (S.status.over) {
      S.over = true;
      S.clock.running = false;
      sound('end');
    } else if (E.inCheck(S.game, S.game.turn)) {
      sound('check');
    } else if (move.capture) {
      sound('capture');
    } else {
      sound('move');
    }

    renderAll();

    if (S.mode === 'computer' && !S.over && S.game.turn !== S.humanColor) {
      scheduleComputerMove();
    }
  }

  // ---------- computer opponent ----------

  function abortThinking() {
    S.aiToken += 1;
    S.thinking = false;
    if (S.engine) S.engine.send('stop');
  }

  function ensureEngine() {
    if (!S.enginePromise) {
      S.thinkingLabel = 'Loading engine…';
      renderPanel();
      S.enginePromise = window.ChessEngineLoader.createEngine()
        .then((engine) => {
          S.engine = engine;
          S.engineName = engine ? engine.name : 'Built-in engine';
          S.engineReady = true;
          if (engine) applyEngineOptions();
          renderPanel();
        })
        .catch(() => {
          S.engine = null;
          S.engineName = 'Built-in engine';
          S.engineReady = true;
          renderPanel();
        });
    }
    return S.enginePromise;
  }

  function applyEngineOptions() {
    const engine = S.engine;
    if (!engine) return;
    if (S.level === 'easy') {
      engine.send('setoption name UCI_LimitStrength value true');
      engine.send('setoption name UCI_Elo value 1350');
    } else {
      engine.send('setoption name UCI_LimitStrength value false');
      engine.send('setoption name Skill Level value ' + (S.level === 'hard' ? 20 : 8));
    }
  }

  function uciToMove(uci) {
    if (!uci || uci.length < 4 || uci === '(none)') return null;
    const from = E.squareIndex(uci.slice(0, 2));
    const to = E.squareIndex(uci.slice(2, 4));
    const promo = uci.length > 4 ? uci[4].toLowerCase() : null;
    const candidates = S.legal.filter(
      (move) => move.from === from && move.to === to && (move.promo || null) === promo
    );
    return candidates[0] || null;
  }

  async function engineBestMove(movetimeMs) {
    const engine = S.engine;
    if (!engine) return null;
    const res = await engine.analyse({
      moves: S.uciMoves.slice(),
      movetime: movetimeMs,
      multipv: 1
    });
    return uciToMove(res.best);
  }

  function scheduleComputerMove() {
    if (S.over) return;
    const token = ++S.aiToken;
    S.thinking = true;
    S.thinkingLabel = S.engine ? 'Computer is thinking…' : 'Loading engine…';
    renderAll();

    const thinkTime = S.level === 'easy' ? 400 : S.level === 'normal' ? 800 : 1500;

    setTimeout(() => {
      const run = async () => {
        let move = null;
        try {
          if (S.mode === 'computer') await ensureEngine();
          if (token !== S.aiToken) return;
          if (S.engine) {
            applyEngineOptions();
            move = await engineBestMove(thinkTime);
          }
          if (!move) move = window.ChessAI.bestMove(S.game, S.level);
        } catch (error) {
          move = window.ChessAI.bestMove(S.game, S.level);
        }
        if (token !== S.aiToken) return;
        S.thinking = false;
        if (!move) {
          const fallback = S.legal;
          move = fallback[Math.floor(Math.random() * fallback.length)] || null;
        }
        if (!move) return;
        applyMove(move);
      };
      run();
    }, 180);
  }

  function undo() {
    if (S.review.active) return;
    if (S.mode === 'online') return;
    if (!S.snapshots.length) return;
    abortThinking();
    hidePromo();
    restoreSnapshot(S.snapshots.pop());
    // In computer mode, back out the engine's reply as well so it is the human's turn.
    if (S.mode === 'computer' && S.snapshots.length && S.game.turn !== S.humanColor) {
      restoreSnapshot(S.snapshots.pop());
    }
    renderAll();
  }

  function restoreSnapshot(snap) {
    S.game = snap.game;
    S.sans = snap.sans;
    S.captured = snap.captured;
    S.repKeys = snap.repKeys;
    S.clock.times = snap.clockTimes;
    S.lastMove = snap.lastMove;
    S.uciMoves = snap.uciMoves || [];
    S.over = false;
    S.status = null;
    S.legal = E.legalMoves(S.game);
    S.selected = -1;
    S.targets.clear();
    S.clock.active = S.game.turn;
    S.clock.running = S.clock.enabled && S.sans.length > 0;
    S.clock.last = performance.now();
  }

  // ---------- online multiplayer ----------

  function oppositeColor(color) {
    return color === 'w' ? 'b' : 'w';
  }

  function hideOffer() {
    S.offer = null;
    els.offerModal.hidden = true;
  }

  function showOffer(text, onAccept, onDecline) {
    S.offer = { onAccept, onDecline };
    els.offerText.textContent = text;
    els.offerModal.hidden = false;
  }

  function endOnlineGame(opts) {
    if (S.over) return;
    S.over = true;
    S.clock.running = false;
    hideOffer();
    if (opts && opts.winner) {
      const whiteWins = opts.winner === 'w';
      S.status = {
        over: true,
        result: whiteWins ? '1-0' : '0-1',
        reason: opts.reason || 'resignation',
        winner: whiteWins ? 'White' : 'Black'
      };
    } else {
      S.status = {
        over: true,
        result: '1/2-1/2',
        reason: (opts && opts.reason) || 'draw agreed',
        winner: null
      };
    }
    els.btnDraw.textContent = 'Offer draw';
    els.btnRematch.textContent = 'Rematch';
    sound('end');
    renderPanel();
  }

  function startRematch() {
    /* host-authoritative: swap colors, push the new config, restart both */
    S.online.hostColor = oppositeColor(S.online.hostColor);
    S.online.myColor = S.online.hostColor;
    ChessNet.send({ t: 'cfg', color: S.online.hostColor, minutes: S.online.minutes });
    setTimeout(() => {
      ChessNet.send({ t: 'start' });
      els.modeSelect.value = 'online';
      newGame();
    }, 200);
  }

  function renderOnlineUI() {
    const isOnline = els.modeSelect.value === 'online';
    els.onlineOptions.hidden = !isOnline;
    if (!isOnline) return;
    const st = ChessNet.state;
    const busy = st === 'creating' || st === 'joining' || st === 'waiting';
    els.btnHost.disabled = busy;
    els.btnJoinToggle.disabled = busy;
    els.joinRow.hidden = !S.joinOpen || busy || st === 'connected';
    els.roomRow.hidden = !(st === 'waiting' || st === 'creating');
    els.roomCode.textContent = ChessNet.code ? ChessNet.code.toUpperCase() : '—';
    let text = '';
    let bad = false;
    if (st === 'creating' || st === 'joining') text = 'Connecting…';
    else if (st === 'waiting') text = 'Waiting for your opponent to join…';
    else if (st === 'connected') text = S.over ? 'Connected.' : 'Opponent connected — game on.';
    else if (st === 'closed') {
      text = 'Opponent left the room.';
      bad = true;
    } else if (st === 'error') {
      text = S.onlineError || 'Connection problem.';
      bad = true;
    }
    els.onlineStatus.textContent = text;
    els.onlineStatus.classList.toggle('bad', bad);
  }

  function showOnlineError(message) {
    S.onlineError = message;
    renderOnlineUI();
  }

  function onNetMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'cfg':
        /* msg.color is the HOST's color; the guest plays the opposite */
        S.online.myColor = msg.color === 'b' ? 'w' : 'b';
        S.online.minutes = Number(msg.minutes) || 0;
        break;
      case 'start':
        els.modeSelect.value = 'online';
        newGame();
        break;
      case 'mv': {
        if (S.over) break;
        if (S.review.active) exitReview();
        hidePromo();
        const move = uciToMove(msg.uci);
        if (!move) {
          console.warn('bad remote move', msg.uci);
          break;
        }
        applyMove(move, { remote: true });
        if (S.clock.enabled && typeof msg.time === 'number') {
          const mover = S.game.turn === 'w' ? 'b' : 'w';
          S.clock.times[mover] = Math.max(0, msg.time);
          renderClocks();
        }
        break;
      }
      case 'resign':
        if (!S.over) {
          endOnlineGame({ winner: oppositeColor(S.humanColor), reason: 'opponent resigned' });
        }
        break;
      case 'drawreq':
        showOffer(
          'Your opponent offers a draw.',
          () => {
            ChessNet.send({ t: 'drawok' });
            endOnlineGame({ winner: null, reason: 'draw agreed' });
          },
          () => {
            ChessNet.send({ t: 'drawno' });
          }
        );
        break;
      case 'drawok':
        if (!S.over) endOnlineGame({ winner: null, reason: 'draw agreed' });
        break;
      case 'drawno':
        els.btnDraw.textContent = 'Offer draw';
        break;
      case 'rematch':
        showOffer(
          'Your opponent wants a rematch.',
          () => {
            ChessNet.send({ t: 'rematchok' });
            if (ChessNet.isHost) startRematch();
          },
          () => {
            ChessNet.send({ t: 'rematchno' });
          }
        );
        break;
      case 'rematchok':
        if (ChessNet.isHost) startRematch();
        break;
      case 'rematchno':
        els.btnRematch.textContent = 'Rematch';
        break;
      case 'flag':
        if (!S.over) {
          endOnlineGame({
            winner: oppositeColor(msg.loser || S.humanColor),
            reason: 'flag fall'
          });
        }
        break;
      default:
        break;
    }
  }

  function setupNet() {
    ChessNet.on('connected', ({ isHost }) => {
      S.online.connected = true;
      S.onlineError = '';
      if (isHost) {
        ChessNet.send({ t: 'cfg', color: S.online.hostColor, minutes: S.online.minutes });
        setTimeout(() => {
          ChessNet.send({ t: 'start' });
          els.modeSelect.value = 'online';
          newGame();
        }, 200);
      }
      renderOnlineUI();
    });
    ChessNet.on('message', onNetMessage);
    ChessNet.on('disconnected', ({ intentional }) => {
      S.online.connected = false;
      hideOffer();
      if (!intentional && !S.over) {
        S.over = true;
        S.status = {
          over: true,
          result: '—',
          reason: 'opponent disconnected',
          winner: null
        };
        sound('end');
        renderPanel();
      }
      renderOnlineUI();
    });
    ChessNet.on('error', ({ detail }) => {
      S.onlineError = 'Connection problem (' + (detail || 'unknown') + ').';
      renderOnlineUI();
    });
    ChessNet.on('status', () => renderOnlineUI());
  }

  function requestResign() {
    if (S.mode !== 'online' || S.over || !S.online.connected) return;
    if (!S.resignArmed) {
      S.resignArmed = true;
      els.btnResign.textContent = 'Confirm resign?';
      S.resignTimer = setTimeout(() => {
        S.resignArmed = false;
        els.btnResign.textContent = 'Resign';
      }, 3000);
      return;
    }
    S.resignArmed = false;
    clearTimeout(S.resignTimer);
    els.btnResign.textContent = 'Resign';
    ChessNet.send({ t: 'resign' });
    endOnlineGame({ winner: oppositeColor(S.humanColor), reason: 'resignation' });
  }

  function offerDrawOnline() {
    if (S.mode !== 'online' || S.over || !S.online.connected) return;
    ChessNet.send({ t: 'drawreq' });
    els.btnDraw.textContent = 'Draw offered…';
    setTimeout(() => {
      els.btnDraw.textContent = 'Offer draw';
    }, 3000);
  }

  function offerRematch() {
    if (S.mode !== 'online' || !S.over || !S.online.connected) return;
    ChessNet.send({ t: 'rematch' });
    els.btnRematch.textContent = 'Rematch offered…';
    setTimeout(() => {
      els.btnRematch.textContent = 'Rematch';
    }, 3000);
  }

  // ---------- PGN export ----------

  function pgnDate() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }

  function playerName(color) {
    if (S.mode === 'computer') return color === S.humanColor ? 'Player' : 'Computer';
    return color === 'w' ? 'White' : 'Black';
  }

  function buildPgn() {
    const result = S.over && S.status ? S.status.result : '*';
    const tags = [
      '[Event "Casual game"]',
      '[Site "Free Chess"]',
      '[Date "' + pgnDate() + '"]',
      '[White "' + playerName('w') + '"]',
      '[Black "' + playerName('b') + '"]',
      '[Result "' + result + '"]'
    ];
    let text = tags.join('\n') + '\n\n';
    let line = '';
    const push = (token) => {
      if (!line) line = token;
      else if (line.length + 1 + token.length <= 80) line += ' ' + token;
      else {
        text += line + '\n';
        line = token;
      }
    };
    for (let i = 0; i < S.sans.length; i += 2) {
      push(i / 2 + 1 + '.');
      push(S.sans[i]);
      if (S.sans[i + 1] !== undefined) push(S.sans[i + 1]);
    }
    push(result);
    if (line) text += line + '\n';
    return text;
  }

  function downloadPgn(text) {
    const blob = new Blob([text], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'game-' + pgnDate() + '.pgn';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportPgn() {
    if (!S.sans.length) return;
    const text = buildPgn();
    try {
      await navigator.clipboard.writeText(text);
      els.btnPgn.textContent = 'Copied!';
    } catch (error) {
      downloadPgn(text);
      els.btnPgn.textContent = 'Saved!';
    }
    setTimeout(() => {
      els.btnPgn.textContent = 'Export PGN';
    }, 1500);
  }

  // ---------- drag & drop ----------

  const DRAG_THRESHOLD = 5;
  let dragOverEl = null;

  function canInteract() {
    if (S.review.active || S.over || S.pending || S.thinking) return false;
    if (S.mode === 'computer' && S.game.turn !== S.humanColor) return false;
    if (S.mode === 'online' && (!S.online.connected || S.game.turn !== S.humanColor)) return false;
    return true;
  }

  function squareFromPoint(x, y) {
    const rect = els.board.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    const col = Math.floor(((x - rect.left) / rect.width) * 8);
    const row = Math.floor(((y - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    /* matches renderBoard(): display col/row -> board index (180 degrees when flipped) */
    return S.flipped ? row * 8 + (7 - col) : (7 - row) * 8 + col;
  }

  function setDragOver(i) {
    const el = i >= 0 ? els.board.querySelector('.sq[data-i="' + i + '"]') : null;
    if (dragOverEl === el) return;
    if (dragOverEl) dragOverEl.classList.remove('drag-over');
    dragOverEl = el;
    if (el) el.classList.add('drag-over');
  }

  function makeGhost(from) {
    const piece = S.game.board[from];
    const rect = els.board.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = rect.width / 8 + 'px';
    ghost.style.height = rect.height / 8 + 'px';
    ghost.appendChild(pieceSvg(piece.c, piece.t, 'pc'));
    document.body.appendChild(ghost);
    const src = els.board.querySelector('.sq[data-i="' + from + '"] .pc');
    if (src) src.classList.add('dragging-src');
    return ghost;
  }

  function onBoardPointerDown(event) {
    if (event.button === 2) {
      beginMark(event);
      return;
    }
    if (event.button !== 0) return;
    if (!canInteract()) return;
    const squareEl = event.target.closest('.sq');
    if (!squareEl) return;
    const i = Number(squareEl.dataset.i);
    const piece = S.game.board[i];
    if (!piece || piece.c !== S.game.turn) return;
    S.drag = {
      from: i,
      targets: targetsFor(i),
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      ghost: null,
      over: -1
    };
  }

  function onPointerMove(event) {
    if (S.drag && event.pointerId === S.drag.pointerId) {
      const drag = S.drag;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return;
        drag.moved = true;
        drag.ghost = makeGhost(drag.from);
      }
      drag.ghost.style.left = event.clientX + 'px';
      drag.ghost.style.top = event.clientY + 'px';
      const over = squareFromPoint(event.clientX, event.clientY);
      const valid = over >= 0 && drag.targets.has(over) ? over : -1;
      if (valid !== drag.over) {
        drag.over = valid;
        setDragOver(valid);
      }
      return;
    }
    if (S.markDrag && event.pointerId === S.markDrag.pointerId) {
      const to = squareFromPoint(event.clientX, event.clientY);
      if (to !== S.markDrag.to) {
        S.markDrag.to = to;
        renderArrows();
      }
    }
  }

  function clearDragVisuals(drag) {
    if (drag.ghost) drag.ghost.remove();
    setDragOver(-1);
    const src = els.board.querySelector('.pc.dragging-src');
    if (src) src.classList.remove('dragging-src');
  }

  function onPointerUp(event) {
    if (S.drag && event.pointerId === S.drag.pointerId) {
      const drag = S.drag;
      S.drag = null;
      clearDragVisuals(drag);
      if (!drag.moved) return; /* plain click — onBoardClick handles it */
      S.suppressClick = true;
      setTimeout(() => {
        S.suppressClick = false;
      }, 0);
      if (!canInteract()) return;
      const to = squareFromPoint(event.clientX, event.clientY);
      const moves = to >= 0 ? S.legal.filter((m) => m.from === drag.from && m.to === to) : [];
      if (moves.length) {
        if (moves[0].promo) {
          S.selected = drag.from;
          S.targets = targetsFor(drag.from);
          renderBoard();
          openPromo(moves);
        } else {
          applyMove(moves[0]);
        }
      } else {
        selectSquare(drag.from);
      }
      return;
    }
    if (S.markDrag && event.pointerId === S.markDrag.pointerId) endMark(event);
  }

  function onPointerCancel(event) {
    if (S.drag && event.pointerId === S.drag.pointerId) {
      const drag = S.drag;
      S.drag = null;
      clearDragVisuals(drag);
      return;
    }
    if (S.markDrag && event.pointerId === S.markDrag.pointerId) {
      S.markDrag = null;
      renderArrows();
    }
  }

  // ---------- right-click arrows & square marks ----------

  const MARK_COLORS = { r: '#fa412d', b: '#749bbf', y: '#f2b135' };

  function beginMark(event) {
    const squareEl = event.target.closest('.sq');
    if (!squareEl) return;
    S.markDrag = {
      from: Number(squareEl.dataset.i),
      to: -1,
      color: event.shiftKey ? 'y' : event.ctrlKey || event.altKey ? 'b' : 'r',
      pointerId: event.pointerId
    };
    renderArrows();
  }

  function endMark(event) {
    const md = S.markDrag;
    S.markDrag = null;
    if (!md) return;
    const to = squareFromPoint(event.clientX, event.clientY);
    if (to === md.from || to < 0) {
      /* right-click without dragging: cycle the square's highlight */
      const cur = S.marks.squares.get(md.from);
      if (cur === md.color) S.marks.squares.delete(md.from);
      else S.marks.squares.set(md.from, md.color);
    } else {
      const key = md.from + '-' + to;
      if (S.marks.arrows.get(key) === md.color) S.marks.arrows.delete(key);
      else S.marks.arrows.set(key, md.color);
    }
    refreshBoardView();
  }

  function drawUserMarks() {
    if (S.markDrag && S.markDrag.to >= 0 && S.markDrag.to !== S.markDrag.from) {
      els.arrows.appendChild(
        arrowElements(
          E.squareName(S.markDrag.from),
          E.squareName(S.markDrag.to),
          MARK_COLORS[S.markDrag.color],
          0.5
        )
      );
    }
    for (const [key, color] of S.marks.arrows) {
      const sep = key.indexOf('-');
      els.arrows.appendChild(
        arrowElements(
          E.squareName(Number(key.slice(0, sep))),
          E.squareName(Number(key.slice(sep + 1))),
          MARK_COLORS[color],
          0.9
        )
      );
    }
  }

  // ---------- promotion ----------

  function openPromo(moves) {
    S.pending = moves;
    const color = moves[0].piece.c;
    els.promoChoices.innerHTML = '';
    for (const type of PROMO_ORDER) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'promo-btn';
      button.appendChild(pieceSvg(color, type, 'promo-pc'));
      const label = document.createElement('span');
      label.textContent = PIECE_NAMES[type];
      button.appendChild(label);
      button.addEventListener('click', () => {
        const move = S.pending.find((m) => m.promo === type);
        S.pending = null;
        hidePromo();
        if (move) applyMove(move);
      });
      els.promoChoices.appendChild(button);
    }
    els.promoModal.hidden = false;
    renderBoard();
  }

  function hidePromo() {
    els.promoModal.hidden = true;
  }

  function cancelPromo() {
    S.pending = null;
    hidePromo();
    clearSelection();
  }

  // ---------- clocks ----------

  function tick() {
    const now = performance.now();
    const clock = S.clock;
    if (S.review.active || !clock.enabled || !clock.running || S.over || S.pending) {
      clock.last = now;
      return;
    }
    const delta = now - clock.last;
    clock.last = now;
    clock.times[clock.active] -= delta;

    if (clock.times[clock.active] <= 0) {
      clock.times[clock.active] = 0;
      clock.running = false;
      S.over = true;
      S.status = {
        over: true,
        result: clock.active === 'w' ? '0-1' : '1-0',
        reason: 'flag fall',
        winner: clock.active === 'w' ? 'Black' : 'White'
      };
      sound('end');
      renderPanel();
      if (S.mode === 'online' && S.online.connected) {
        ChessNet.send({ t: 'flag', loser: clock.active });
      }
    }
    renderClocks();
  }

  function formatTime(ms) {
    ms = Math.max(0, ms);
    if (ms < 10000) {
      const seconds = Math.floor(ms / 1000);
      const tenths = Math.floor((ms % 1000) / 100);
      return '0:' + String(seconds).padStart(2, '0') + '.' + tenths;
    }
    const total = Math.ceil(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes + ':' + String(seconds).padStart(2, '0');
  }

  function renderClocks() {
    els.timeW.textContent = formatTime(S.clock.times.w);
    els.timeB.textContent = formatTime(S.clock.times.b);
    els.clockW.classList.toggle('active', S.clock.enabled && S.clock.active === 'w' && !S.over);
    els.clockB.classList.toggle('active', S.clock.enabled && S.clock.active === 'b' && !S.over);
    els.clockW.classList.toggle('low', S.clock.times.w < 30000);
    els.clockB.classList.toggle('low', S.clock.times.b < 30000);
  }

  // ---------- game review ----------

  function terminalEval(state, legal) {
    const status = E.gameStatus(state, legal, 0);
    if (!status.over) return null;
    if (status.reason === 'checkmate') {
      const whiteWins = status.winner === 'White';
      return {
        cpWhite: whiteWins ? MATE_CP : -MATE_CP,
        mateWhite: whiteWins ? 1 : -1,
        bestUci: null,
        secondCpWhite: null
      };
    }
    return { cpWhite: 0, mateWhite: 0, bestUci: null, secondCpWhite: null };
  }

  function normalizeUciScore(res, stm) {
    const conv = (score) => {
      if (!score) return { cpWhite: 0, mateWhite: 0 };
      if (score.type === 'mate') {
        const v = score.value;
        /* v > 0: the side to move mates in v; v < 0: the side to move is mated */
        const mateWhite = v === 0 ? (stm === 'w' ? -1 : 1) : stm === 'w' ? v : -v;
        return { cpWhite: Math.sign(mateWhite || 1) * MATE_CP, mateWhite };
      }
      return { cpWhite: stm === 'w' ? score.value : -score.value, mateWhite: 0 };
    };
    const main = conv(res.score);
    return {
      cpWhite: main.cpWhite,
      mateWhite: main.mateWhite,
      bestUci: res.best,
      secondCpWhite: res.second ? conv(res.second).cpWhite : null
    };
  }

  async function analysePosition(state, movesUci, legal) {
    const term = terminalEval(state, legal);
    if (term) return term;
    if (S.engine) {
      try {
        const res = await S.engine.analyse({
          moves: movesUci,
          movetime: 1000,
          multipv: 2
        });
        if (res.score || res.best) return normalizeUciScore(res, state.turn);
      } catch (error) {
        console.warn('engine analysis failed, using built-in:', error);
      }
    }
    const res = window.ChessAI.analyse(state, { depth: 3, movetime: 320 });
    const list = res.list;
    if (!list.length) return { cpWhite: 0, mateWhite: 0, bestUci: null, secondCpWhite: null };
    const stm = state.turn;
    const persp = (cp) => (stm === 'w' ? cp : -cp);
    return {
      cpWhite: persp(list[0].score),
      mateWhite: 0,
      bestUci: list[0].uci,
      secondCpWhite: list.length > 1 ? persp(list[1].score) : null
    };
  }

  function setReviewProgress(done, total) {
    els.reviewProg.hidden = false;
    els.reviewBar.style.width = Math.round((done / Math.max(1, total)) * 100) + '%';
    els.reviewProgText.textContent =
      'Analyzing position ' + done + ' of ' + total + (S.engine ? '' : ' (built-in engine)') + '…';
  }

  async function runReview() {
    const token = S.review.token;
    const snapshot = S.review.snapshot;
    const total = snapshot.positions.length;
    setReviewProgress(0, total);
    els.reviewText.textContent = 'Analyzing the game…';

    await ensureEngine();
    if (token !== S.review.token) return;
    setReviewProgress(0, total);

    const evals = [];
    for (let k = 0; k < total; k++) {
      const legal = E.legalMoves(snapshot.positions[k]);
      const ev = await analysePosition(snapshot.positions[k], snapshot.uciMoves.slice(0, k), legal);
      if (token !== S.review.token) return;
      evals.push(ev);
      setReviewProgress(k + 1, total);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    S.review.analysed = R.classifyGame({
      positions: snapshot.positions,
      sans: snapshot.sans,
      uciMoves: snapshot.uciMoves,
      evals
    });
    S.review.running = false;
    if (token !== S.review.token) return;

    els.reviewProg.hidden = true;
    renderReviewList();
    els.btnReview.disabled = false;
    seek(0);
    renderPanel();
  }

  function startReview() {
    if (!S.sans.length) {
      els.reviewText.textContent = 'Play some moves first, then start a review.';
      return;
    }
    abortThinking();
    hidePromo();
    clearSelection();
    resetReview();
    S.review.active = true;
    S.review.running = true;
    S.review.snapshot = {
      positions: S.snapshots.map((snap) => E.cloneState(snap.game)).concat([E.cloneState(S.game)]),
      sans: S.sans.slice(),
      uciMoves: S.uciMoves.slice()
    };
    S.review.cursor = 0;
    S.review.total = S.review.snapshot.positions.length;
    renderAll();
    runReview();
  }

  function exitReview() {
    resetReview();
    renderAll();
  }

  function seek(k) {
    const source = S.review.analysed || S.review.snapshot;
    if (!source) return;
    const max = source.positions.length - 1;
    const prev = S.review.cursor;
    S.review.cursor = Math.max(0, Math.min(max, k));

    if (S.review.analysed && S.review.cursor !== prev) {
      const target = S.review.cursor > prev ? S.review.cursor - 1 : S.review.cursor;
      const mv = S.review.analysed.moves[target];
      if (mv) sound(mv.san.indexOf('x') >= 0 || mv.san.indexOf('#') >= 0 ? 'capture' : 'move');
    }

    renderBoard();
    renderArrows();
    updateEvalBar();
    renderReviewHeader();
    highlightReviewList();
    if (S.review.analysed) {
      R.renderGraph(els.reviewGraph, S.review.analysed, S.review.cursor);
    }
  }

  function renderReviewHeader() {
    if (!S.review.analysed) {
      els.reviewIcon.innerHTML = '';
      els.reviewText.textContent = S.review.running ? 'Analyzing the game…' : 'Start position.';
      els.reviewEval.textContent = '';
      return;
    }
    const note = R.annotate(S.review.analysed, S.review.cursor);
    els.reviewIcon.innerHTML = R.iconHtml(note.cls);
    els.reviewText.textContent = note.text;
    const ev = S.review.analysed.evals[S.review.cursor];
    els.reviewEval.textContent = R.formatEval(ev.cpWhite, ev.mateWhite);
  }

  function renderReviewList() {
    const data = S.review.analysed;
    els.reviewMoves.innerHTML = '';
    if (!data) {
      const empty = document.createElement('div');
      empty.className = 'rempty';
      empty.textContent = S.review.running ? 'Analyzing…' : 'No reviewed moves.';
      els.reviewMoves.appendChild(empty);
      return;
    }
    for (let i = 0; i < data.moves.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'rrow';
      const no = document.createElement('span');
      no.className = 'rno';
      no.textContent = i / 2 + 1 + '.';
      row.appendChild(no);
      for (const j of [i, i + 1]) {
        if (j >= data.moves.length) break;
        const mv = data.moves[j];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rmv';
        btn.dataset.k = String(j + 1);
        btn.title = R.meta(mv.cls) ? R.meta(mv.cls).label : mv.cls;
        btn.innerHTML = R.iconHtml(mv.cls);
        const san = document.createElement('span');
        san.className = 'rsan';
        san.textContent = mv.san;
        btn.appendChild(san);
        btn.addEventListener('click', () => seek(j + 1));
        row.appendChild(btn);
      }
      els.reviewMoves.appendChild(row);
    }
    highlightReviewList();
  }

  function highlightReviewList() {
    const k = S.review.cursor;
    for (const btn of els.reviewMoves.querySelectorAll('.rmv')) {
      btn.classList.toggle('cur', Number(btn.dataset.k) === k);
    }
    const current = els.reviewMoves.querySelector('.rmv.cur');
    if (current) current.scrollIntoView({ block: 'nearest' });
  }

  function updateEvalBar() {
    els.evalbar.classList.toggle('flipped', S.flipped);
    if (!S.review.active || !S.review.analysed) {
      els.evalbarNum.textContent = '';
      els.evalbarFill.style.height = '50%';
      return;
    }
    const ev = S.review.analysed.evals[S.review.cursor];
    const win = R.winPercent(ev.cpWhite);
    els.evalbarFill.style.height = win.toFixed(1) + '%';
    els.evalbarNum.textContent = R.formatEval(ev.cpWhite, ev.mateWhite);
  }

  // ---------- arrows overlay ----------

  function squarePoint(sq) {
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq[1]) - 1;
    /* matches renderBoard(): unflipped shows rank 8 at the top, flipped is 180° */
    const col = S.flipped ? 7 - f : f;
    const row = S.flipped ? r : 7 - r;
    return [(col + 0.5) * 12.5, (row + 0.5) * 12.5];
  }

  function arrowElements(fromSq, toSq, color, opacity) {
    const [x1, y1] = squarePoint(fromSq);
    const [x2, y2] = squarePoint(toSq);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const headLen = 4.8;
    const headW = 4.6;
    const tailGap = 1.7;
    const sx = x1 + ux * tailGap;
    const sy = y1 + uy * tailGap;
    const bx = x2 - ux * headLen * 0.8;
    const by = y2 - uy * headLen * 0.8;
    const tipX = x2 - ux * 0.9;
    const tipY = y2 - uy * 0.9;
    const px = -uy;
    const py = ux;
    const svgNS = 'http://www.w3.org/2000/svg';
    const group = document.createElementNS(svgNS, 'g');
    group.setAttribute('opacity', String(opacity));

    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', sx);
    line.setAttribute('y1', sy);
    line.setAttribute('x2', bx);
    line.setAttribute('y2', by);
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '3');
    line.setAttribute('stroke-linecap', 'round');
    group.appendChild(line);

    const head = document.createElementNS(svgNS, 'polygon');
    const points = [
      tipX + ',' + tipY,
      bx + px * headW * 0.5 + ',' + (by + py * headW * 0.5),
      bx - px * headW * 0.5 + ',' + (by - py * headW * 0.5)
    ].join(' ');
    head.setAttribute('points', points);
    head.setAttribute('fill', color);
    group.appendChild(head);
    return group;
  }

  function renderArrows() {
    els.arrows.innerHTML = '';
    if (S.review.active && S.review.analysed) {
      const k = S.review.cursor;
      if (k >= 1) {
        const move = S.review.analysed.moves[k - 1];
        if (move) {
          const meta = R.meta(move.cls);
          const GOOD = new Set(['best', 'brilliant', 'great', 'book', 'forced', 'excellent', 'good']);
          /* best alternative underneath (drawn first), played move on top */
          if (!GOOD.has(move.cls) && move.bestUci && move.bestUci !== move.uci) {
            els.arrows.appendChild(arrowElements(move.bestUci.slice(0, 2), move.bestUci.slice(2, 4), '#81b64c', 0.85));
          }
          if (meta) {
            els.arrows.appendChild(arrowElements(move.uci.slice(0, 2), move.uci.slice(2, 4), meta.color, 0.9));
          }
        }
      }
    }
    drawUserMarks();
  }

  // ---------- rendering ----------

  function viewState() {
    if (S.review.active && S.review.snapshot) {
      const source = S.review.analysed || S.review.snapshot;
      const k = Math.min(S.review.cursor, source.positions.length - 1);
      const lastMove = k > 0 ? moveMeta(k - 1) : null;
      return { state: source.positions[k], lastMove };
    }
    return { state: S.game, lastMove: S.lastMove };
  }

  function moveMeta(index) {
    const u = S.review.snapshot.uciMoves[index];
    return {
      from: E.squareIndex(u.slice(0, 2)),
      to: E.squareIndex(u.slice(2, 4))
    };
  }

  function renderAll() {
    renderBoard();
    renderPanel();
    renderArrows();
    updateEvalBar();
  }

  function renderBoard() {
    const vs = viewState();
    const state = vs.state;
    const checkSq = E.inCheck(state, state.turn) ? E.findKing(state.board, state.turn) : -1;
    const fragment = document.createDocumentFragment();
    const interactive = !S.review.active;

    for (let display = 0; display < 64; display++) {
      // Normal orientation: white at the bottom (a1 bottom-left). Flipped: 180-degree turn.
      const i = S.flipped
        ? (display >> 3) * 8 + (7 - (display & 7))
        : (7 - (display >> 3)) * 8 + (display & 7);
      const r = i >> 3;
      const c = i & 7;
      const piece = state.board[i];

      const square = document.createElement('div');
      square.className = 'sq ' + ((r + c) & 1 ? 'dark' : 'light');
      square.dataset.i = String(i);
      square.setAttribute('role', 'gridcell');
      square.setAttribute(
        'aria-label',
        E.squareName(i) + (piece ? ', ' + (piece.c === 'w' ? 'white' : 'black') + ' ' + PIECE_NAMES[piece.t] : ', empty')
      );

      if (interactive && piece && piece.c === state.turn && !S.over) square.classList.add('own');
      if (interactive && S.selected === i) square.classList.add('sel');
      if (vs.lastMove && (vs.lastMove.from === i || vs.lastMove.to === i)) square.classList.add('last');
      const mark = S.marks.squares.get(i);
      if (mark) square.classList.add('mark-' + mark);
      if (checkSq === i) square.classList.add('check');
      if (interactive && S.targets.has(i)) {
        const isCapture = S.targets.get(i).some((m) => m.capture);
        square.classList.add(isCapture ? 'target-cap' : 'target');
      }

      if (display >> 3 === 7) {
        const file = document.createElement('span');
        file.className = 'coord file';
        file.textContent = FILES[c];
        square.appendChild(file);
      }
      if ((display & 7) === 0) {
        const rank = document.createElement('span');
        rank.className = 'coord rank';
        rank.textContent = String(r + 1);
        square.appendChild(rank);
      }

      if (piece) square.appendChild(pieceSvg(piece.c, piece.t, 'pc'));

      fragment.appendChild(square);
    }

    els.board.replaceChildren(fragment);
  }

  function resultText(status) {
    switch (status.reason) {
      case 'checkmate':
        return 'Checkmate — ' + status.winner + ' wins';
      case 'stalemate':
        return 'Draw by stalemate';
      case 'fifty-move rule':
        return 'Draw by the fifty-move rule';
      case 'threefold repetition':
        return 'Draw by threefold repetition';
      case 'insufficient material':
        return 'Draw by insufficient material';
      case 'flag fall':
        return status.winner + ' wins on time';
      default:
        return status.reason;
    }
  }

  function renderPanel() {
    const turnName = S.game.turn === 'w' ? 'White' : 'Black';
    els.turnDot.className = 'turn-dot ' + S.game.turn + (S.thinking ? ' pulse' : '');

    if (S.thinking) {
      els.turnText.textContent = S.thinkingLabel || 'Computer is thinking…';
    } else if (S.over) {
      els.turnText.textContent = 'Game over';
    } else {
      const checked = E.inCheck(S.game, S.game.turn);
      const who =
        S.mode === 'computer'
          ? S.game.turn === S.humanColor
            ? 'Your move'
            : 'Computer to move'
          : S.mode === 'online'
            ? S.game.turn === S.humanColor
              ? 'Your move'
              : 'Opponent to move'
            : turnName + ' to move';
      els.turnText.textContent = who + (checked ? ' — check!' : '');
    }

    els.aiOptions.hidden = S.mode !== 'computer';
    if (S.mode === 'computer') {
      const engineLabel = S.engine
        ? S.engineName
        : S.engineReady
          ? 'built-in (fallback)'
          : 'loading…';
      els.engineInfo.textContent = 'Engine: ' + engineLabel;
    } else {
      els.engineInfo.textContent = '';
    }

    if (S.over && S.status) {
      els.resultText.hidden = false;
      els.resultText.innerHTML = '';
      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = S.status.result;
      const text = document.createElement('span');
      text.textContent = resultText(S.status);
      els.resultText.append(score, text);
    } else {
      els.resultText.hidden = true;
      els.resultText.innerHTML = '';
    }

    els.clocks.hidden = !S.clock.enabled;
    if (S.clock.enabled) renderClocks();

    renderCaptured();
    renderMoves();
    els.btnUndo.disabled = S.snapshots.length === 0;
    els.btnPgn.disabled = !S.sans.length;
    const onlineLive = S.mode === 'online';
    els.btnUndo.hidden = onlineLive;
    els.btnResign.hidden = !(onlineLive && S.online.connected && !S.over);
    els.btnDraw.hidden = !(onlineLive && S.online.connected && !S.over);
    els.btnRematch.hidden = !(onlineLive && S.online.connected && S.over);
    els.btnFlip.setAttribute('aria-pressed', String(S.flipped));
    renderOnlineUI();

    // review vs play panel visibility
    const rev = S.review.active;
    els.statusCard.hidden = rev;
    els.capturedCard.hidden = rev;
    els.movesCard.hidden = rev;
    els.controlsCard.hidden = rev;
    els.reviewCard.hidden = !rev;
    els.panel.classList.toggle('is-review', rev);
    els.evalbar.hidden = !rev;
    els.btnReviewTop.hidden = rev;

    if (rev) {
      const navDisabled = !S.review.analysed;
      for (const btn of [els.navFirst, els.navPrev, els.navNext, els.navLast]) {
        btn.disabled = navDisabled;
      }
      els.reviewGraph.hidden = !S.review.analysed;
      if (!S.review.analysed) {
        renderReviewList();
      }
      renderReviewHeader();
      if (S.review.analysed) {
        R.renderGraph(els.reviewGraph, S.review.analysed, S.review.cursor);
      }
    }
  }

  function renderCaptured() {
    const sorted = (list) => list.slice().sort((a, b) => VALUES[b.t] - VALUES[a.t]);
    const fill = (container, list) => {
      container.innerHTML = '';
      if (!list.length) {
        const empty = document.createElement('span');
        empty.className = 'cap-empty';
        empty.textContent = '—';
        container.appendChild(empty);
        return;
      }
      for (const piece of sorted(list)) container.appendChild(pieceSvg(piece.c, piece.t, 'cap-pc'));
    };

    fill(els.capW, S.captured.w);
    fill(els.capB, S.captured.b);

    const whiteScore = S.captured.w.reduce((sum, p) => sum + VALUES[p.t], 0);
    const blackScore = S.captured.b.reduce((sum, p) => sum + VALUES[p.t], 0);
    const diff = whiteScore - blackScore;
    els.scoreW.textContent = diff > 0 ? '+' + diff : '';
    els.scoreB.textContent = diff < 0 ? '+' + -diff : '';
  }

  function renderMoves() {
    const list = els.moves;
    list.innerHTML = '';
    if (!S.sans.length) {
      const empty = document.createElement('li');
      empty.className = 'moves-empty';
      empty.textContent = 'No moves yet';
      list.appendChild(empty);
      return;
    }
    for (let i = 0; i < S.sans.length; i += 2) {
      const item = document.createElement('li');
      const number = document.createElement('span');
      number.className = 'mv-no';
      number.textContent = i / 2 + 1 + '.';
      const white = document.createElement('span');
      white.className = 'mv';
      white.textContent = S.sans[i];
      item.append(number, white);
      if (S.sans[i + 1] !== undefined) {
        const black = document.createElement('span');
        black.className = 'mv';
        black.textContent = S.sans[i + 1];
        item.appendChild(black);
      }
      list.appendChild(item);
    }
    list.scrollTop = list.scrollHeight;
  }

  // ---------- new game confirmation ----------

  function resetNewConfirm() {
    S.confirmNew = false;
    clearTimeout(S.confirmTimer);
    els.btnNew.textContent = 'New game';
    els.btnNew.classList.remove('danger');
  }

  function requestNewGame() {
    if (S.mode === 'online' && S.online.connected) {
      if (!S.confirmNew) {
        S.confirmNew = true;
        els.btnNew.textContent = 'Leave game & reset?';
        els.btnNew.classList.add('danger');
        S.confirmTimer = setTimeout(resetNewConfirm, 3000);
        return;
      }
      resetNewConfirm();
      ChessNet.leave();
      S.online.connected = false;
      newGame();
      return;
    }
    if (S.snapshots.length && !S.over && !S.confirmNew) {
      S.confirmNew = true;
      els.btnNew.textContent = 'Confirm new game?';
      els.btnNew.classList.add('danger');
      S.confirmTimer = setTimeout(resetNewConfirm, 3000);
      return;
    }
    newGame();
  }

  // ---------- sound ----------

  let audio = null;

  function sound(kind) {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const now = audio.currentTime;

      const tone = (frequency, start, duration, volume, type) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = type || 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(volume, now + start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(now + start);
        oscillator.stop(now + start + duration + 0.02);
      };

      if (kind === 'move') tone(260, 0, 0.09, 0.05, 'triangle');
      else if (kind === 'capture') {
        tone(190, 0, 0.1, 0.06, 'square');
        tone(130, 0.05, 0.13, 0.045, 'square');
      } else if (kind === 'check') {
        tone(520, 0, 0.11, 0.045, 'sine');
        tone(680, 0.1, 0.14, 0.045, 'sine');
      } else if (kind === 'end') {
        tone(392, 0, 0.2, 0.05, 'sine');
        tone(523.25, 0.13, 0.28, 0.05, 'sine');
      } else if (kind === 'select') {
        tone(430, 0, 0.035, 0.015, 'sine');
      }
    } catch (error) {
      /* audio is optional */
    }
  }

  // ---------- events ----------

  function refreshBoardView() {
    renderBoard();
    renderArrows();
    updateEvalBar();
  }

  function bindEvents() {
    els.board.addEventListener('click', onBoardClick);

    els.btnPgn.addEventListener('click', exportPgn);
    els.board.addEventListener('contextmenu', (event) => event.preventDefault());
    els.board.addEventListener('pointerdown', onBoardPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);

    els.btnNew.addEventListener('click', requestNewGame);
    els.btnUndo.addEventListener('click', undo);
    els.btnFlip.addEventListener('click', () => {
      S.flipped = !S.flipped;
      refreshBoardView();
    });

    els.clockSelect.addEventListener('change', () => {
      S.clock.minutes = Number(els.clockSelect.value) || 0;
      if (!S.snapshots.length) newGame();
    });

    els.modeSelect.addEventListener('change', () => {
      els.aiOptions.hidden = els.modeSelect.value !== 'computer';
      if (els.modeSelect.value !== 'online' && ChessNet.state !== 'idle') {
        ChessNet.leave();
        S.online.connected = false;
      }
      /* switching modes is a context switch — always start a fresh game */
      newGame();
    });

    els.sideSelect.addEventListener('change', () => {
      if (!S.snapshots.length) newGame();
    });

    els.levelSelect.addEventListener('change', () => {
      S.level = els.levelSelect.value || 'normal';
      applyEngineOptions();
    });

    els.btnReview.addEventListener('click', startReview);
    els.btnReviewTop.addEventListener('click', startReview);
    els.btnReviewClose.addEventListener('click', exitReview);
    els.navFirst.addEventListener('click', () => seek(0));
    els.navPrev.addEventListener('click', () => seek(S.review.cursor - 1));
    els.navNext.addEventListener('click', () => seek(S.review.cursor + 1));
    els.navLast.addEventListener('click', () => {
      const source = S.review.analysed || S.review.snapshot;
      if (source) seek(source.positions.length - 1);
    });

    R.bindGraphSeek(els.reviewGraph, (k) => seek(k));

    window.addEventListener('resize', () => {
      if (S.review.active && S.review.analysed) {
        R.renderGraph(els.reviewGraph, S.review.analysed, S.review.cursor);
      }
    });

    els.promoCancel.addEventListener('click', cancelPromo);

    els.btnHost.addEventListener('click', async () => {
      if (ChessNet.connected || ChessNet.state === 'waiting' || ChessNet.state === 'creating') return;
      S.online.minutes = Number(els.clockSelect.value) || 0;
      const side = els.onlineSide.value;
      S.online.hostColor =
        side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side === 'b' ? 'b' : 'w';
      S.onlineError = '';
      renderOnlineUI();
      try {
        await ChessNet.host();
        renderOnlineUI();
      } catch (error) {
        showOnlineError(error.message);
      }
    });

    els.btnJoinToggle.addEventListener('click', () => {
      S.joinOpen = !S.joinOpen;
      renderOnlineUI();
      if (S.joinOpen) els.joinCode.focus();
    });

    els.btnJoin.addEventListener('click', async () => {
      const code = els.joinCode.value.trim();
      if (!code) {
        els.joinCode.focus();
        return;
      }
      S.onlineError = '';
      renderOnlineUI();
      try {
        await ChessNet.join(code);
        renderOnlineUI();
      } catch (error) {
        showOnlineError(error.message);
      }
    });

    els.joinCode.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        els.btnJoin.click();
      }
    });

    els.btnCancelRoom.addEventListener('click', () => {
      ChessNet.leave();
      S.onlineError = '';
      renderOnlineUI();
    });

    els.roomCode.addEventListener('click', async () => {
      const code = ChessNet.code;
      if (!code) return;
      const link = location.origin + location.pathname + '?join=' + code;
      try {
        await navigator.clipboard.writeText(link);
        els.roomCode.textContent = 'Copied!';
        setTimeout(() => {
          els.roomCode.textContent = code.toUpperCase();
        }, 1500);
      } catch (error) {
        /* clipboard unavailable — the code is still visible */
      }
    });

    els.btnResign.addEventListener('click', requestResign);
    els.btnDraw.addEventListener('click', offerDrawOnline);
    els.btnRematch.addEventListener('click', offerRematch);

    els.offerAccept.addEventListener('click', () => {
      const offer = S.offer;
      hideOffer();
      if (offer && offer.onAccept) offer.onAccept();
    });
    els.offerDecline.addEventListener('click', () => {
      const offer = S.offer;
      hideOffer();
      if (offer && offer.onDecline) offer.onDecline();
    });
    els.offerModal.addEventListener('click', (event) => {
      if (event.target === els.offerModal) return; /* don't dismiss offers on stray clicks */
    });
    els.promoModal.addEventListener('click', (event) => {
      if (event.target === els.promoModal) cancelPromo();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (S.pending) cancelPromo();
        else if (S.review.active) exitReview();
        else if (S.marks.arrows.size || S.marks.squares.size) {
          S.marks.arrows.clear();
          S.marks.squares.clear();
          refreshBoardView();
        }
        return;
      }
      const tag = (event.target.tagName || '').toLowerCase();
      if (tag === 'select' || tag === 'input' || tag === 'textarea') return;

      if (S.review.active) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          seek(S.review.cursor - 1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          seek(S.review.cursor + 1);
        } else if (event.key === 'Home') {
          event.preventDefault();
          seek(0);
        } else if (event.key === 'End') {
          event.preventDefault();
          const source = S.review.analysed || S.review.snapshot;
          if (source) seek(source.positions.length - 1);
        } else if (event.key === 'n' || event.key === 'N') {
          requestNewGame();
        } else if (event.key === 'f' || event.key === 'F') {
          S.flipped = !S.flipped;
          refreshBoardView();
        }
        return;
      }

      if (event.key === 'n' || event.key === 'N') requestNewGame();
      else if (event.key === 'u' || event.key === 'U') undo();
      else if (event.key === 'f' || event.key === 'F') {
        S.flipped = !S.flipped;
        refreshBoardView();
      }
    });
  }

  // ---------- boot ----------

  injectDefs();
  bindEvents();
  setupNet();
  newGame();
  setInterval(tick, 100);

  // invite links (?join=CODE pre-fills and auto-joins)
  try {
    const joinCode = new URLSearchParams(location.search).get('join');
    if (joinCode) {
      els.modeSelect.value = 'online';
      S.joinOpen = true;
      renderOnlineUI();
      els.joinCode.value = joinCode;
      setTimeout(() => els.btnJoin.click(), 700);
    }
  } catch (error) {
    /* URLSearchParams unavailable — ignore */
  }

  // debug/testing handle
  window.__reviewState = S.review;
})();
