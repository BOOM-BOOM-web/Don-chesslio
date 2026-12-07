#!/bin/bash
# Runs the whole test suite: engine unit tests, AI, UI e2e, review, online
# multiplayer and the offline single-file build. Requires node + playwright
# (npm install playwright && npx playwright install chromium).
set -u
cd "$(dirname "$0")/.."

# Regenenerate generated assets so the suite always tests what the build produces.
node scripts/build-pieces.js || exit 1
node scripts/build-standalone.js || exit 1

# The Stockfish builds are fetched (not committed); grab them if missing.
if [ ! -f docs/stockfish/sf10/stockfish.wasm.b64.js ]; then
  bash scripts/fetch-stockfish.sh || exit 1
fi

pkill -f "node.*server\.js" 2>/dev/null || true
sleep 0.3
nohup node server.js > /tmp/chess-test-server.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT

for i in $(seq 1 40); do
  if curl -s -o /dev/null http://127.0.0.1:3000/; then break; fi
  sleep 0.25
done

fail=0
run() {
  local name="$1"; shift
  echo ""
  echo "=== $name ==="
  if timeout 420 "$@"; then
    echo "[$name OK]"
  else
    echo "[$name FAILED]"
    fail=1
  fi
}

run test-engine      node scripts/test-engine.js
run test-ai          node scripts/test-ai.js
run test-classify    node scripts/test-classify.js
run test-ui-extra    node scripts/test-ui-extra.js
run test-computer    node scripts/test-computer.js
run test-review      node scripts/test-review.js
run test-online      node scripts/test-online.js
run test-standalone  node scripts/test-standalone.js

echo ""
if [ "$fail" -eq 0 ]; then echo "ALL-TESTS-OK"; else echo "SOME-TESTS-FAILED"; fi
exit "$fail"
