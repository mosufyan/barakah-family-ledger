#!/usr/bin/env python3
"""Keeps the Dynamic Island still in the Guide's films. Taking a screenshot while recording makes the simulator drop it for a moment,
so it is drawn on every picture, in the place and shape the simulator has it.
   python3 scripts/steady_island.py <film.mp4>...   mends films already made"""
import subprocess, sys
from pathlib import Path

# On a film 600 wide: left, top, width, height.
LEFT, TOP, WIDE, HIGH = 229, 21, 142, 55


def island(width):
    """The filter's second picture: a black pill with soft edges, and how to lay it over a film this wide."""
    k = width / 600
    w, h = round(WIDE * k), round(HIGH * k)
    r = h / 2
    far = f"hypot(max(max({r}-X-0.5\\,X+0.5-{w - r})\\,0)\\,Y+0.5-{r})"
    return f"color=black:s={w}x{h}:r=30,format=rgba,geq=r=0:g=0:b=0:a='255*clip({r}-{far}+0.5\\,0\\,1)',trim=end_frame=1,loop=-1:1[pill]", f"[pill]overlay={round(LEFT * k)}:{round(TOP * k)}:shortest=1"


def mend(film):
    width = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width", "-of", "csv=p=0", film], capture_output=True, text=True, check=True).stdout.strip().strip(","))
    pill, over = island(width)
    new = film.with_suffix(".new.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", film, "-filter_complex", f"{pill};[0:v]{over}", "-an", "-c:v", "libx265", "-preset", "medium", "-crf", "24",
                    "-tag:v", "hvc1", "-x265-params", "log-level=error:pools=2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", new], check=True, stdin=subprocess.DEVNULL)
    new.replace(film)


if __name__ == "__main__":
    for name in sys.argv[1:]:
        mend(Path(name))
        print(name)
