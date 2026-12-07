#!/bin/bash
# Downloads the pinned Stockfish 10 artifacts, verifies their sha256 hashes
# and regenerates the text-only loader variants. Keeps binary blobs out of
# git while making builds reproducible.
#
# Usage: scripts/fetch-stockfish.sh [target-dir]
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
DIR="${1:-$here/../docs/stockfish/sf10}"
mkdir -p "$DIR"

BASE="https://raw.githubusercontent.com/nmrugg/stockfish.js/v10.0.2/src"

fetch() { # url dest expected-sha256
  echo "fetching $1"
  curl -fsSL "$1" -o "$2"
  echo "$3  $2" | sha256sum -c - >/dev/null
}

# Pinned upstream (official Stockfish.js v10.0.2 release):
fetch "$BASE/stockfish.wasm"   "$DIR/stockfish.wasm"    782f305b7925d9c135317031e1710227184cd7e14255e87a9f98425141caa962
fetch "$BASE/stockfish.js"     "$DIR/stockfish.wasm.js" e9efe5d7758f51784a565db0c490082069d6986c3a7652d23b9241b7e00aef16
fetch "$BASE/stockfish.asm.js" "$DIR/stockfish.js"      90e3c0639d41282e6f4cc99c3d3eb0afb67c27910d6d7546cd4f1803134258e4

python3 "$here/make-sf-net.py" "$DIR"
echo "Stockfish files ready in $DIR"
