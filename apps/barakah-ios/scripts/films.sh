#!/bin/bash
# Records the Guide's films: the real app, a made-up family, light and dark, straight into Barakah/Films.
# Run it again for a guide whenever its screen or its steps change. Needs Xcode, ffmpeg and node, and the
# website built (npx vite build) because the films' own server serves it. No family data leaves this Mac:
# the server only asks for the day's exchange rates.
#   scripts/films.sh light                every film in light
#   scripts/films.sh dark testZakat       chosen scripts from Films/Scripts, in dark
#   APP=<path to a simulator Barakah.app>  uses that build instead of making one
set -euo pipefail
cd "$(dirname "$0")/.."
mode=$1; shift
case $mode in light) port=${FILM_PORT:-3030}; dark=0 ;; dark) port=${FILM_PORT:-3040}; dark=1 ;; *) echo "light or dark?"; exit 1 ;; esac
work=${FILM_WORK:-${TMPDIR:-/tmp}/barakah-films}/$mode; mkdir -p "$work" Barakah/Films
export FILM_PORT=$port FILM_MAIL=$work/mail.log FILM_START_FILE=$work/start.link
rm -f "$FILM_MAIL" "$FILM_START_FILE"

device="Barakah Films $mode"
udid=$(xcrun simctl list devices available | grep -F "    $device (" | head -1 | grep -oE '[0-9A-F-]{36}' || true)
[ -n "$udid" ] || udid=$(xcrun simctl create "$device" "iPhone 18 Pro")
# Restarted, so a recording left over from a run that was stopped cannot block this one.
xcrun simctl shutdown "$udid" 2>/dev/null || true; xcrun simctl boot "$udid"; xcrun simctl bootstatus "$udid" >/dev/null
xcrun simctl ui "$udid" appearance "$mode"
xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
xcrun simctl spawn "$udid" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
# A simulator that has once seen the Mac's keyboard hides its own, and the keys a film taps are then off the screen.
for key in AutomaticMinimizationEnabled HardwareKeyboardLastSeen; do xcrun simctl spawn "$udid" defaults write com.apple.keyboard.preferences $key -bool false; done
# The simulator can forget that Face ID is set up, and the app then asks for a passcode: so it is told again before every film.
enrol() { xcrun simctl spawn "$udid" notifyutil -s com.apple.BiometricKit.enrollmentChanged 1 -p com.apple.BiometricKit.enrollmentChanged; }
enrol

if [ -z "${APP:-}" ]; then
  xcodebuild build -project Barakah.xcodeproj -scheme Barakah -destination "id=$udid" -derivedDataPath "$work/app" >"$work/app.log" 2>&1
  APP=$work/app/Build/Products/Debug-iphonesimulator/Barakah.app
fi
# Only a Debug build can be pointed at this Mac. Any other would open the live site.
grep -rqa TestServer "$APP" || { echo "$APP is not a Debug build"; exit 1; }
xcrun simctl install "$udid" "$APP"
xcodebuild build-for-testing -project Films/Films.xcodeproj -scheme Films -destination "id=$udid" -derivedDataPath "$work/films" >"$work/films.log" 2>&1 || { grep error: "$work/films.log"; exit 1; }

bash Films/server/server.sh >"$work/server.log" 2>&1 & server=$!
trap 'kill $server 2>/dev/null || true; [ -z "${rec:-}" ] || kill -INT $rec 2>/dev/null || true; [ -z "${nudge:-}" ] || kill $nudge 2>/dev/null || true' EXIT
for _ in $(seq 60); do curl -sf "http://127.0.0.1:$port/api/health" >/dev/null && break; sleep 0.5; done
node Films/server/seed.mjs
# What Zakat from 2027 on can show: loans, and accounts that are left out.
node Films/server/seed-zakat.mjs
# A made-up file from another app, for the film about importing.
files=$(xcrun simctl get_app_container "$udid" com.apple.DocumentsApp groups | awk '$1 == "group.com.apple.FileProvider.LocalStorage" { $1 = ""; sub(/^[ \t]+/, ""); print }')
[ -z "$files" ] || { mkdir -p "$files/File Provider Storage"; cp Films/server/budget-app.csv "$files/File Provider Storage/"; }

run() { # one script, by its class and name
  TEST_RUNNER_FILM_START=$(cat "$FILM_START_FILE" 2>/dev/null || true) TEST_RUNNER_FILM_DARK=$dark TEST_RUNNER_FILM_PORT=$port xcodebuild test-without-building -project Films/Films.xcodeproj -scheme Films -destination "id=$udid" -derivedDataPath "$work/films" \
    -parallel-testing-enabled NO -collect-test-diagnostics never -test-timeouts-enabled YES -maximum-test-execution-time-allowance "${LONGEST:-240}" -only-testing:"Films/$1/$2" >"$work/$2.log" 2>&1 \
    && echo "ok   $2" || { echo "FAIL $2"; grep -hE "error:|^STUCK" "$work/$2.log" | cut -c1-900 | sort -u || true; return 1; }
}
# The welcome page's icons never stop moving, and Xcode waits for a still screen: so signing in is done with less motion.
motion() { xcrun simctl spawn "$udid" defaults write com.apple.Accessibility ReduceMotionEnabled -bool "$1"; xcrun simctl terminate "$udid" com.mohammedsufyan.familyledger 2>/dev/null || true; }
sign_in() { motion true; run SignIn testSignIn; motion false; }
sign_in
# One script on its own, with no camera: see scripts/capture-screens.sh.
[ -z "${NO_RECORDING:-}" ] || { enrol; run Screens "$1"; exit; }

# One film. A busy Mac can spoil one, so each gets a second try before it is named at the end.
record() {
  local class ok=0
  enrol
  # This one passes the welcome page, whose icons never stop (see motion).
  # Passkeys left by an earlier take are for a family that is gone, and iPhone would offer them.
  case $1 in testPasskeys) motion true; xcrun simctl keychain "$udid" reset ;; testAskPerson | testTwoStep | testStartHousehold) motion true ;; esac
  class=$(grep -lE "func $1\(" Films/Scripts/*Films.swift | head -1 | xargs basename | sed 's/\.swift//')
  xcrun simctl io "$udid" recordVideo --codec h264 --force "$work/raw.mov" 2>"$work/rec.log" & rec=$!
  for _ in $(seq 100); do grep -q "Recording started" "$work/rec.log" && break; sleep 0.1; done
  python3 -c 'import time; print(time.time())' >"$work/start"; cp "$work/start" "$work/$1.start"
  # The recorder can miss the last pictures of a movement, and a page then stays half closed in the film. Each screenshot makes it catch up.
  while :; do xcrun simctl io "$udid" screenshot --type jpeg "$work/nudge.jpg" >/dev/null 2>&1; sleep 0.3; done & nudge=$!
  run "$class" "$1" || ok=1
  kill $nudge; wait $nudge 2>/dev/null || true; nudge=
  kill -INT $rec; wait $rec 2>/dev/null || true; rec=
  [ $ok = 0 ] && python3 scripts/cut-films.py "$work" "$1"
}

[ $# -gt 0 ] || set -- $(grep -hoE 'func test[A-Za-z]+' Films/Scripts/*Films.swift | awk '{print $2}')
missed=; look=
for one in "$@"; do
  record "$one" && continue
  # Exit 3 is a film that was made but lost some pictures; anything else is a script that got stuck.
  [ $? = 3 ] || sign_in || true
  record "$one" && continue
  [ $? = 3 ] && look="$look $one" || missed="$missed $one"
done
[ -z "$look" ] || echo "LOOK AT THESE:$look"
[ -z "$missed" ] || { echo "NOT RECORDED:$missed"; exit 1; }
