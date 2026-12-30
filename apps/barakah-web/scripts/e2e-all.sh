#!/bin/bash
# Every browser test, one screen size at a time and the assistant's own tests apart, each run on
# its own server with its own in-memory database. All tests share one test owner, whose daily assistant allowance (200 questions,
# 50 spoken turns) runs out when the three sizes share a server, and the later tests fail.
# Build first: npm run build. Pass extra Playwright arguments after the script name.
set -uo pipefail
cd "$(dirname "$0")/.."
failed=0; port=${E2E_PORT:-3019}
for size in desktop phone tablet; do
  for part in rest assistant; do
    echo "== $size, $part (port $port)"
    E2E_PORT=$port E2E_PART=$part npx playwright test --project="$size" "$@" || failed=1
    port=$((port + 200))
  done
done
exit $failed
