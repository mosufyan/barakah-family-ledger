#!/bin/bash
# Takes real pictures of the iPhone app for the welcome page and the guides, with the films' made-up household
# on this Mac (never the live site, which films.sh makes sure of).
#   APP=<path to a simulator Barakah.app> bash scripts/capture-screens.sh
# Each place a guide opens becomes apps/barakah-web/public/screens/ios/<place>.jpg, and
# Barakah/Resources/Screens/screen-<place>.jpg for the app's own Guide.
set -euo pipefail
cd "$(dirname "$0")/.."
out=../barakah-web/public/screens/ios; shots=$(mktemp -d); trap 'rm -rf "$shots"' EXIT
mkdir -p "$out" Barakah/Resources/Screens
# PLACES="transactions zakat" takes only those.
places=${PLACES:-$(cd ../barakah-web && node -e 'import("./src/guides.js").then(({ guidesFor }) => console.log([...new Set(guidesFor("ios", "owner").map((g) => g.open))].join(" ")))')}
TEST_RUNNER_FILM_SCREENS=$shots TEST_RUNNER_FILM_PLACES=$places NO_RECORDING=1 LONGEST=900 bash scripts/films.sh light testScreens
for place in $places; do
  name=$(echo "$place" | tr '/' '-')
  # Two-thirds size is still sharp on a phone-sized frame, and a third of the weight.
  sips -s format jpeg -s formatOptions 82 -Z 1748 "$shots/$name.png" --out "$out/$name.jpg" >/dev/null
  # The app's own Guide shows the same picture.
  cp "$out/$name.jpg" "Barakah/Resources/Screens/screen-$name.jpg"
  echo "ok $place"
done
