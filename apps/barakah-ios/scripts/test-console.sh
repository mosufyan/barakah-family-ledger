#!/bin/bash
# Checks the Admin console on the iPhone: the real app in a simulator, every page and every refusal, against a
# made-up service on this Mac. Nothing leaves it. Needs the website built (npx vite build in ../barakah-web).
#   scripts/test-console.sh light|dark          APP=<a simulator Barakah.app>  uses that build
#   CONSOLE_TESTS=testEveryPage               only that one
#   CONSOLE_SHOTS=<folder>                      keeps a picture of each page
#   FILM_SIM=<name>                             another simulator, while the films use theirs
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-light}
case $mode in light) port=${FILM_PORT:-3050}; dark=0 ;; dark) port=${FILM_PORT:-3060}; dark=1 ;; *) echo "light or dark?"; exit 1 ;; esac
work=${FILM_WORK:-${TMPDIR:-/tmp}/barakah-films}/console-$mode; mkdir -p "$work"
sim=${FILM_SIM:-Barakah Films $mode}
export FILM_PORT=$port FILM_MAIL=$work/mail.log FILM_CONSOLE=$work/console.key FILM_CHAT=1
rm -f "$FILM_MAIL" "$FILM_CONSOLE"
udid=$(xcrun simctl list devices available | grep -F "    $sim (" | head -1 | grep -oE '[0-9A-F-]{36}' || true)
[ -n "$udid" ] || udid=$(xcrun simctl create "$sim" "iPhone 18 Pro")
xcrun simctl shutdown "$udid" 2>/dev/null || true; xcrun simctl boot "$udid"; xcrun simctl bootstatus "$udid" >/dev/null
xcrun simctl spawn "$udid" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
xcrun simctl spawn "$udid" defaults write com.apple.Accessibility ReduceMotionEnabled -bool true
xcrun simctl spawn "$udid" notifyutil -s com.apple.BiometricKit.enrollmentChanged 1 -p com.apple.BiometricKit.enrollmentChanged
if [ -z "${APP:-}" ]; then
  xcodebuild build -project Barakah.xcodeproj -scheme Barakah -destination "id=$udid" -derivedDataPath "$work/app" >"$work/app.log" 2>&1
  APP=$work/app/Build/Products/Debug-iphonesimulator/Barakah.app
fi
xcodebuild build-for-testing -project Films/Films.xcodeproj -scheme Films -destination "id=$udid" -derivedDataPath "$work/tests" >"$work/tests.log" 2>&1 || { grep error: "$work/tests.log"; exit 1; }
server=
trap '[ -z "$server" ] || kill $server 2>/dev/null || true; rm -f "$FILM_CONSOLE"; xcrun simctl shutdown "$udid" 2>/dev/null || true' EXIT
failed=0
# Each has its own service: the console lets nobody try more than 5 times in 15 minutes, and these try often.
for one in ${CONSOLE_TESTS:-testEveryPage testHousehold testAccess testOwnAuthenticator}; do
  [ -z "$server" ] || { kill $server; wait $server 2>/dev/null || true; }
  rm -f "$FILM_MAIL" "$FILM_CONSOLE"
  bash Films/server/server.sh >"$work/server.log" 2>&1 & server=$!
  for _ in $(seq 60); do curl -sf "http://127.0.0.1:$port/api/health" >/dev/null && break; sleep 0.5; done
  node Films/server/seed.mjs >"$work/seed.log"; node Films/server/seed-console.mjs
  xcrun simctl uninstall "$udid" com.mohammedsufyan.familyledger 2>/dev/null || true; xcrun simctl install "$udid" "$APP"
  for name in SignIn/testSignIn "ConsoleTests/$one"; do
    TEST_RUNNER_CONSOLE_SECRET=$(cat "$FILM_CONSOLE") TEST_RUNNER_CONSOLE_SHOTS=${CONSOLE_SHOTS:-} TEST_RUNNER_FILM_DARK=$dark TEST_RUNNER_FILM_PORT=$port \
      xcodebuild test-without-building -project Films/Films.xcodeproj -scheme Films -destination "id=$udid" -derivedDataPath "$work/tests" \
      -parallel-testing-enabled NO -collect-test-diagnostics never -test-timeouts-enabled YES -maximum-test-execution-time-allowance 900 -only-testing:"Films/$name" >"$work/$(basename "$name").log" 2>&1 \
      && echo "ok   $name" || { echo "FAIL $name"; grep -hE "error:|^STUCK" "$work/$(basename "$name").log" | cut -c1-900 | sort -u; failed=1; }
  done
done
exit $failed
