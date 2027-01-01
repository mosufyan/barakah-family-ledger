#!/usr/bin/env python3
"""Cuts one recording into the Guide's films, and notes where each step begins (used by films.sh)."""
import json, re, subprocess, sys
from pathlib import Path

from steady_island import island

work, script = Path(sys.argv[1]), sys.argv[2]
out = Path(__file__).resolve().parents[1] / "Barakah/Films"
began = float((work / "start").read_text())
steps_file = out / "guide-steps.json"
# When each picture was taken. A busy Mac can lose some, and then a page that was opened never shows.
shown = sorted(began + float(t) for t in subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "packet=pts_time", "-of", "csv=p=0", work / "raw.mov"],
                                                        capture_output=True, text=True, check=True).stdout.replace(",", "").split())
lost = []


def still(film, look, length, steps, longest=2.4):
    """The parts to leave out: a busy Mac answers slowly, and nobody should watch a page that waits longer than this.
    Each step's words get that long too, also when the page itself does not change."""
    said = subprocess.run(["ffmpeg", "-hide_banner", "-i", film, "-vf", f"{look},freezedetect=n=-50dB:d={longest}", "-an", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    starts = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", said)]
    ends = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", said)] + [length]
    parts = []
    for start, end in zip(starts, ends):
        points = [start, *sorted(x for x in steps if start < x < end), end]
        parts += [(a + longest, b) for a, b in zip(points, points[1:]) if b - a > longest + 0.1]
    return parts


for name, a, b, marks, touches in re.findall(r"FILM (\S+) ([\d.]+) ([\d.]+) M([\d.,]*) T([\d.,]*)", (work / f"{script}.log").read_text()):
    lost += [f"{name} at {float(t) - float(a):.0f}s" for t in touches.split(",") if t and not any(float(t) - 0.8 < s < float(t) + 1.5 for s in shown)]
    a, b = float(a), float(b)
    film = out / f"guide-{name}.mp4"
    # The simulator records only pictures that differ, so the film is cut after they are spread out in time. Cut before, it would skip a still page it begins on.
    # Hardware is not used: x265 is far smaller at the same look, and every iPhone the app runs on plays it.
    look = f"fps=30:start_time=0,tpad=stop_mode=clone:stop_duration=30,trim=start={a - began:.2f}:duration={b - a:.2f},setpts=PTS-STARTPTS,scale=600:-2"
    at = [float(x) - a for x in marks.split(",") if x]
    # The island that comes and goes while recording must not pass for a page that moves.
    waits = still(work / "raw.mov", look + ",drawbox=x=229:y=21:w=142:h=55:color=black:t=fill", b - a, at)
    pill, over = island(600)
    drop = "+".join(f"between(t,{x:.2f},{y:.2f})" for x, y in waits)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", work / "raw.mov", "-filter_complex", f"{pill};[0:v]{look}" + (f",select='not({drop})',setpts=N/30/TB" if waits else "") + f"[v];[v]{over}",
                    "-an", "-c:v", "libx265", "-preset", "medium", "-crf", "28", "-tag:v", "hvc1", "-x265-params", "log-level=error", "-pix_fmt", "yuv420p", "-movflags", "+faststart", film], check=True)
    length = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", film], capture_output=True, text=True, check=True).stdout)
    notes = json.loads(steps_file.read_text()) if steps_file.exists() else {}
    notes[name] = [round(min(0.99, max(0, (x - sum(min(x, end) - start for start, end in waits if start < x)) / length)), 3) for x in at]
    steps_file.write_text(json.dumps(notes, indent=0, sort_keys=True) + "\n")
    print(f"     {name}: {length:.1f}s, {film.stat().st_size // 1024} KB, steps at {notes[name]}")
(work / "raw.mov").rename(work / f"{script}.mov")
if lost:
    print("     LOST PICTURES: " + ", ".join(lost))
    sys.exit(3)
