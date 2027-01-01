#!/usr/bin/env python3
"""Makes the public page's iPhone clips from the recordings scripts/films.sh left behind in light, so the website and the Guide show the same app.
   python3 scripts/web-clips.py <FILM_WORK>/light"""
import re, subprocess, sys
from pathlib import Path

from steady_island import island

work, here = Path(sys.argv[1]), Path(__file__).resolve().parent
web = here.parents[1] / "barakah-web"
out = web / "public/clips/ios"
LONGEST, HEAVIEST = 20, 1_500_000  # seconds and bytes: a clip on the page is short, and quick to load
# What the page shows, and the clips recorded under another name than their guide.
parts = re.search(r"export const PARTS = \[(.*?)\n\];", (web / "src/landingFeatures.js").read_text(), re.S)[1]
# The widget clip was made by hand: the film of that guide shows the recorder's own icon.
wanted = [id for id in re.findall(r'\["[^"]+", "([^"]+)"\]', parts) if id != "widgets"]
NAMED = {"daily-add": "add-transaction", "daily-budget": "budget"}


def seconds(film):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", film], capture_output=True, text=True, check=True).stdout)


def ffmpeg(*words):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, words)], check=True, stdin=subprocess.DEVNULL)


made, cut = set(), work / "web-cut.mp4"
for log in sorted(work.glob("test*.log")):
    raw, start = work / f"{log.stem}.mov", work / f"{log.stem}.start"
    if not raw.exists() or not start.exists():
        continue
    began = float(start.read_text())
    for guide, a, b in re.findall(r"FILM (\S+) ([\d.]+) ([\d.]+) M", log.read_text()):
        if guide not in wanted or guide in made:
            continue
        name = NAMED.get(guide, guide)
        pill, over = island(804)
        ffmpeg("-i", raw, "-filter_complex", f"{pill};[0:v]fps=30:start_time=0,tpad=stop_mode=clone:stop_duration=30,trim=start={float(a) - began:.2f}:duration={float(b) - float(a):.2f},setpts=PTS-STARTPTS,scale=804:-2[v];[v]{over}",
               "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", cut)
        subprocess.run(["sh", here / "tighten-clip.sh", cut, name, "0.7"], check=True, stdout=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
        film = out / f"{name}.mp4"
        long, crf = seconds(film), 26
        while long > LONGEST + 0.5 or film.stat().st_size > HEAVIEST:
            quicker = min(1, LONGEST / seconds(film))
            ffmpeg("-i", film, "-vf", f"setpts={quicker:.4f}*PTS,fps=30", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-pix_fmt", "yuv420p", "-movflags", "+faststart", cut)
            cut.replace(film)
            long, crf = seconds(film), crf + 2
        made.add(guide)
        print(f"{name}: {long:.1f}s, {film.stat().st_size // 1024} KB")
cut.unlink(missing_ok=True)
print("no recording: " + (", ".join(sorted(set(wanted) - made)) or "none"))
