# Free Chess

Play chess in the browser: against a friend on the same device, against
Stockfish, or online with anyone using a shareable invite code. No accounts,
no installs, no game server.

**Live site: https://boom-boom-web.github.io/Don-chesslio/**

## Features

- **Three ways to play** — second player on one device, computer opponent, or
  online with an invite code.
- **Click or drag** — move pieces by clicking a square and then its target, or
  by dragging. Right-click drag draws arrows and right-click marks a square
  (Shift = yellow, Ctrl/Alt = blue), just like on the big chess sites.
- **Online multiplayer** — direct browser-to-browser play over WebRTC data
  channels. The PeerJS cloud is used only for signalling; game traffic never
  touches a server. Share a room code or a one-click invite link
  (`?join=CODE`), offer draws, resign, and rematch with colors swapped.
  Clocks stay in sync and turn-gating prevents illegal clicks.
- **Computer opponent** — Stockfish 10 compiled to WebAssembly with three
  strength levels, falling back to an asm.js build and finally to a small
  built-in JavaScript engine, so a move always comes out.
- **Game review** — chess.com-style per-move classification (brilliant, best,
  great, good, book, inaccuracy, miss, mistake, forced, blunder), an
  evaluation graph and eval bar, best-move arrows, and click/keyboard
  navigation through the analyzed game.
- **PGN export** — copy the finished (or in-progress) game to the clipboard
  as standard PGN with one click, including result headers.
- **Complete rules** — castling, en passant, promotion, stalemate, threefold
  repetition, the fifty-move rule and insufficient-material draws, plus SAN
  move notation.
- **Quality of life** — chess clocks (3/5/10/15/30 minutes), undo, board
  flip, captured-piece tray with material score, sounds, keyboard shortcuts
  (`N` new game, `U` undo, `F` flip), and a responsive single-column layout
  on phones.
- **Offline build** — `offline.html` is the entire app in one file; save it
  and it keeps working with no internet at all.

## Playing online

1. One player selects **Online (invite code)**, picks a side and clicks
   **Create game**.
2. They share the room code shown on screen (clicking the code chip copies a
   full invite link).
3. The other player either opens that link or selects **Online** and enters
   the code.
4. Moves, draw offers, resignations and rematches flow directly between the
   two browsers.

Both players need a modern browser; most home and mobile networks connect
without any configuration. Strictly firewalled corporate networks may block
the direct connection — that is a WebRTC limitation, not a bug.

## Deploy to GitHub Pages

Every asset is loaded with relative paths, so the site works from a
repository root at `https://<user>.github.io/<repo>/` and from any
subdirectory. The Stockfish build and the offline page are committed — no CI
step is required.

1. Open **Settings → Pages**.
2. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`, save.
3. After the first deployment the site is live at
   `https://<user>.github.io/<repo>/`.

Note: GitHub Pages is free for public repositories; private repositories
need a paid plan.

## Running locally

```bash
node server.js                    # serves the repo root at http://localhost:3000
```

The Stockfish builds are committed, so nothing else is needed; the fetch
script below is only required if `stockfish.wasm.b64.js` was removed:

```bash
bash fetch-stockfish.sh           # re-downloads the pinned, sha256-verified build
```

The app itself is plain JavaScript with no build step and no npm
dependencies. The single-file offline build can be regenerated with:

```bash
node build-standalone.js          # regenerates offline.html
```

`pieces.js` (the SVG piece artwork) is committed; `build-pieces.js`
regenerates it from `pieces-src/` if you have those SVG sources.

## Tests

```bash
npm install playwright && npx playwright install chromium
bash run-all-tests.sh
```

The suite covers the rules engine (including perft), the AI fallback chain,
UI behaviour (including drag-and-drop, right-click annotations and PGN
export), the game review pipeline, a full two-browser online multiplayer
session via the real signalling server, and the offline single-file build.

## Repository layout

| Path | Contents |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The UI: board, clocks, move list, game review |
| `engine.js` | Rules engine (`window.ChessEngine`): legal moves, SAN, draw detection |
| `ai.js` | Built-in fallback engine (negamax + quiescence) |
| `uci.js`, `stockfish.*` | Stockfish 10 loading over UCI in a Web Worker |
| `net.js`, `peerjs.min.js` | Online multiplayer over WebRTC data channels |
| `review.js` | Move classification, annotations and eval graph |
| `pieces.js` | Inlined SVG piece artwork (Cburnett set) |
| `offline.html` | The whole app in one portable file |
| `server.js` | Tiny static dev server |
| `build-standalone.js` | Rebuilds `offline.html` |
| `fetch-stockfish.sh`, `make-sf-net.py` | Re-download and regenerate the Stockfish builds |
| `test-*.js`, `run-all-tests.sh` | Test suite |

The Stockfish 10 builds and `offline.html` are committed, so a fresh clone
and the deployed site work with zero build steps. The Stockfish artifacts
come from a pinned upstream release that `fetch-stockfish.sh` re-downloads
and sha256-verifies.

## How it works

- `engine.js` — a self-contained rules engine (`window.ChessEngine`):
  legal move generation, SAN notation, draw detection. Validated by perft.
- `uci.js` + the committed Stockfish files — loads Stockfish 10 in a Web
  Worker via the UCI protocol. The wasm binary ships as base64 text, which
  works on any static host (including GitHub Pages) without special MIME
  configuration.
- `net.js` — PeerJS wrapper for hosting/joining rooms and exchanging
  move, offer and control messages over an ordered, reliable data channel.
- `review.js` — runs Stockfish over every position and classifies each move
  against the engine's best line.

## Credits and licenses

- Project code: MIT — see [LICENSE](LICENSE).
- [Stockfish 10](https://stockfishchess.org/): GPL-3.0. The committed builds
  are unmodified Stockfish 10 artifacts.
- Chess piece artwork by Colin M.L. Burnett, CC-BY-SA 3.0.
- [PeerJS](https://peerjs.com/): MIT (vendored as `peerjs.min.js`).
