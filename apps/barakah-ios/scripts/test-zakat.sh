#!/bin/bash
# Checks Zakat on the iPhone: the real app in a simulator of its own, every page from 2027 on, an earlier year, a frozen
# year and a Viewer, against a made-up family on this Mac. Needs the website built (npx vite build in ../barakah-web).
#   scripts/test-zakat.sh light|dark            APP=<a simulator Barakah.app>  uses that build
#   ZAKAT_TESTS=testMine                        only that one
#   ZAKAT_SHOTS=<folder>                        keeps a picture of each page
#   ZAKAT_SIM=<name> ZAKAT_TYPE=<iPhone model>  another simulator, such as a small one
#   ZAKAT_TEXT=accessibility-extra-large        at that text size
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-light}
case $mode in light) port=${FILM_PORT:-3070}; dark=0 ;; dark) port=${FILM_PORT:-3080}; dark=1 ;; *) echo "light or dark?"; exit 1 ;; esac
sim=${ZAKAT_SIM:-Barakah Zakat}
work=${FILM_WORK:-${TMPDIR:-/tmp}/barakah-films}/zakat-$mode; mkdir -p "$work"
export FILM_PORT=$port FILM_MAIL=$work/mail.log
udid=$(xcrun simctl list devices available | grep -F "    $sim (" | head -1 | grep -oE '[0-9A-F-]{36}' || true)
[ -n "$udid" ] || udid=$(xcrun simctl create "$sim" "${ZAKAT_TYPE:-iPhone 18 Pro}")
server=
trap '[ -z "$server" ] || kill $server 2>/dev/null || true; xcrun simctl shutdown "$udid" 2>/dev/null || true' EXIT
xcrun simctl shutdown "$udid" 2>/dev/null || true; xcrun simctl boot "$udid"; xcrun simctl bootstatus "$udid" >/dev/null
xcrun simctl ui "$udid" content_size "${ZAKAT_TEXT:-large}"
xcrun simctl ui "$udid" appearance "$mode"
xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
xcrun simctl spawn "$udid" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
xcrun simctl spawn "$udid" defaults write com.apple.Accessibility ReduceMotionEnabled -bool true
xcrun simctl spawn "$udid" notifyutil -s com.apple.BiometricKit.enrollmentChanged 1 -p com.apple.BiometricKit.enrollmentChanged
if [ -z "${APP:-}" ]; then
  xcodebuild build -project Barakah.xcodeproj -scheme Barakah -destination "id=$udid" -derivedDataPath "$work/app" >"$work/app.log" 2>&1
  APP=$work/app/Build/Products/Debug-iphonesimulator/Barakah.app
fi
# Only a Debug build can be pointed at this Mac. Any other would open the live site.
grep -rqa TestServer "$APP" || { echo "$APP is not a Debug build"; exit 1; }
xcodebuild build-for-testing -project Films/Films.xcodeproj -scheme Films -destination "id=$udid" -derivedDataPath "$work/tests" >"$work/tests.log" 2>&1 || { grep error: "$work/tests.log"; exit 1; }
failed=0
# Each has its own family, so one never sees what another changed.
for one in ${ZAKAT_TESTS:-testMine testGold testOthers testEarlier}; do
  # A code from a made-up authenticator can run out while it is typed, so a family is made again if that happens.
  for try in 1 2 3; do
    [ -z "$server" ] || { kill $server; wait $server 2>/dev/null || true; }
    rm -f "$FILM_MAIL"
    bash Films/server/server.sh >"$work/server.log" 2>&1 & server=$!
    for _ in $(seq 60); do curl -sf "http://127.0.0.1:$port/api/health" >/dev/null && break; sleep 0.5; done
    node Films/server/seed.mjs >"$work/seed.log" 2>&1 && node Films/server/seed-zakat.mjs >>"$work/seed.log" 2>&1 && break
    [ $try -lt 3 ] || { tail -5 "$work/seed.log"; exit 1; }
  done
  xcrun simctl uninstall "$udid" com.mohammedsufyan.familyledger 2>/dev/null || true; xcrun simctl install "$udid" "$APP"
  for name in SignIn/testSignIn "ZakatTests/$one"; do
    TEST_RUNNER_ZAKAT_SHOTS=${ZAKAT_SHOTS:-} TEST_RUNNER_FILM_DARK=$dark TEST_RUNNER_FILM_PORT=$port \
      xcodebuild test-without-building -project Films/Films.xcodeproj -scheme Films -destination "id=$udid" -derivedDataPath "$work/tests" \
      -parallel-testing-enabled NO -collect-test-diagnostics never -test-timeouts-enabled YES -default-test-execution-time-allowance 1800 -maximum-test-execution-time-allowance 1800 -only-testing:"Films/$name" >"$work/$(basename "$name").log" 2>&1 \
      && echo "ok   $name" || { echo "FAIL $name"; { grep -hE "error:|^STUCK|exceeded execution time" "$work/$(basename "$name").log" || true; } | cut -c1-900 | sort -u; failed=1; }
  done
done
exit $failed
