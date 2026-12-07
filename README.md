# Free Chess

Play chess in the browser: against a friend on the same device, against
Stockfish, or online with anyone using a shareable invite code. No accounts,
no installs, no game server.

**Live site: https://boom-boom-web.github.io/chess/**

## Features

- **Three ways to play** — second player on one device, computer opponent, or
  online with an invite code.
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
- **Complete rules** — castling, en passant, promotion, stalemate, threefold
  repetition, the fifty-move rule and insufficient-material draws, plus SAN
  move notation.
- **Quality of life** — chess clocks (3/5/10/15/30 minutes), undo, board
  flip, captured-piece tray with material score, sounds, keyboard shortcuts
  (`N` new game, `U` undo, `F` flip), and a responsive single-column layout
  on phones.
- **Offline build** — `docs/offline.html` is the entire app in one file; save
  it and it keeps working with no internet at all.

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

The repository ships Pages-ready: `docs/` is the published site, every asset
is loaded with relative paths (so it works at
`https://boom-boom-web.github.io/chess/` and from any subdirectory), and the
Stockfish build plus the offline page are committed — no CI step is required
to have a working site.

**Option A — GitHub Actions (recommended, one setting):**

1. Push this repository to GitHub as `BOOM-BOOM-web/chess`.
2. Open **Settings → Pages**, and set **Source** to **GitHub Actions**.
3. Push (or re-run the workflow). `.github/workflows/deploy-pages.yml`
   rebuilds the offline page and publishes `docs/`; it also switches Pages
   into Actions mode itself on the first run when permissions allow.

**Option B — deploy from branch (zero CI):**

1. Push the repository.
2. Open **Settings → Pages**, choose **Deploy from a branch**, branch
   `main`, folder `/docs`, and save.
3. Delete `.github/workflows/deploy-pages.yml` first (or ignore its red
   checks) — the branch source makes the Actions deployment unnecessary.

Note: GitHub Pages is free for public repositories; private repositories
need a paid plan. After the first deployment the live URL is
`https://boom-boom-web.github.io/chess/`.

## Running locally

```bash
node server.js                    # serves docs/ at http://localhost:3000
```

The Stockfish builds are committed, so nothing else is needed; the fetch
script below is only required if `docs/stockfish/` was removed:

```bash
bash scripts/fetch-stockfish.sh   # re-downloads the pinned, sha256-verified build
```

The app itself is plain JavaScript with no build step and no npm
dependencies. Generated files (`docs/pieces.js` and `docs/offline.html`) can
be rebuilt with:

```bash
node scripts/build-pieces.js        # regenerates docs/pieces.js from pieces-src/
node scripts/build-standalone.js    # regenerates docs/offline.html
```

## Tests

```bash
npm install playwright && npx playwright install chromium
bash scripts/run-all-tests.sh
```

The suite covers the rules engine (including perft), the AI fallback chain,
UI behaviour, the game review pipeline, a full two-browser online multiplayer
session via the real signalling server, and the offline single-file build. It
fetches the pinned Stockfish build automatically if it is not present yet.

## Repository layout

| Path | Contents |
| --- | --- |
| `docs/` | The deployed site (GitHub Pages artifact root) |
| `scripts/` | Build scripts and the test suite |
| `pieces-src/` | Source SVG artwork for the pieces |
| `server.js` | Tiny static dev server (serves `docs/`) |
| `.github/workflows/` | GitHub Pages deployment workflow |

The Stockfish 10 builds (`docs/stockfish/sf10/`) and the single-file offline
build (`docs/offline.html`) are committed, so a fresh clone and the deployed
site work with zero build steps. Both stay reproducible: the Stockfish
artifacts come from a pinned upstream release that `scripts/fetch-stockfish.sh`
re-downloads and sha256-verifies before regenerating the text-only loaders,
and `docs/offline.html` is rebuilt by `node scripts/build-standalone.js` (the
deployment workflow does this on every push).

## How it works

- `docs/engine.js` — a self-contained rules engine (`window.ChessEngine`):
  legal move generation, SAN notation, draw detection. Validated by perft.
- `docs/uci.js` + `docs/stockfish/` — loads Stockfish in a Web Worker via the
  UCI protocol. The wasm binary ships as base64 text, which works on any
  static host (including GitHub Pages) without special MIME configuration.
- `docs/net.js` — PeerJS wrapper for hosting/joining rooms and exchanging
  move, offer and control messages over an ordered, reliable data channel.
- `docs/review.js` — runs Stockfish at depth over every position and
  classifies each move against the engine's best line.
- `.github/workflows/deploy-pages.yml` — fetches Stockfish, builds the
  offline page and deploys `docs/` to GitHub Pages on every push to `main`.

## Credits and licenses

- Project code: MIT — see [LICENSE](LICENSE).
- [Stockfish 10](https://stockfishchess.org/): GPL-3.0. The builds in
  `docs/stockfish/sf10/` are unmodified Stockfish 10 artifacts.
- Chess piece artwork by Colin M.L. Burnett, CC-BY-SA 3.0 (`pieces-src/`).
- [PeerJS](https://peerjs.com/): MIT (vendored in `docs/vendor/`).
