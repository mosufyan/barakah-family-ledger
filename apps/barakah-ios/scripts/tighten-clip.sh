#!/bin/sh
# Turns a raw simulator recording into a short clip for the welcome page:
# long still stretches (the time between taps) are cut down to a short pause, and the
# result is saved as H.264 at iPhone 18 Pro size with a poster picture beside it.
#   sh scripts/tighten-clip.sh raw.mov out-name [pause-seconds]
set -eu
RAW="$1"; NAME="$2"; HOLD="${3:-0.9}"
OUT="$(cd "$(dirname "$0")/../../barakah-web/public/clips/ios" 2>/dev/null && pwd || true)"
[ -n "$OUT" ] || { mkdir -p "$(dirname "$0")/../../barakah-web/public/clips/ios"; OUT="$(cd "$(dirname "$0")/../../barakah-web/public/clips/ios" && pwd)"; }
LOG="$(mktemp)"
ffmpeg -hide_banner -i "$RAW" -vf "fps=30,scale=402:-2,freezedetect=n=0.003:d=$HOLD" -an -f null - 2> "$LOG"
# Keep everything except the part of each still stretch after the first HOLD seconds.
EXPR="$(python3 -I - "$LOG" "$HOLD" <<'PY'
import re, sys
log = open(sys.argv[1]).read(); hold = float(sys.argv[2])
starts = [float(x) for x in re.findall(r"freeze_start: ([0-9.]+)", log)]
ends = [float(x) for x in re.findall(r"freeze_end: ([0-9.]+)", log)]
cuts = [(s + hold, e) for s, e in zip(starts, ends + [1e9] * (len(starts) - len(ends))) if e - s > hold]
print("*".join(f"not(between(t,{a:.3f},{b:.3f}))" for a, b in cuts) or "1")
PY
)"
ffmpeg -y -loglevel error -i "$RAW" -vf "fps=30,select='$EXPR',setpts=N/30/TB,scale=804:-2" -an -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -movflags +faststart "$OUT/$NAME.mp4"
# The still shown before it plays comes from late in the clip, where the feature itself is on screen.
AT="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NAME.mp4" | awk '{printf "%.2f", $1 * 0.7}')"
ffmpeg -y -loglevel error -ss "$AT" -i "$OUT/$NAME.mp4" -frames:v 1 -q:v 4 "$OUT/$NAME.jpg"
rm -f "$LOG"
ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$OUT/$NAME.mp4"
