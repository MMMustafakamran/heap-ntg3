#!/usr/bin/env python3
"""Move a CI run folder's video files into N size-balanced parts, one artifact each (report job).

  python split_clips.py out/run out/clips --parts 4

Moves <run>/videos/*.mp4|*.webm and <run>/narration/*.mp4 to <dest>/p<k>/<same relative path>,
largest first onto the lightest part. Everything else (timelines, frames, logs, checks, summary)
stays in <run>, which is uploaded as run-<date>. Unzipping run-<date> and every run-<date>-clips-<k>
into one folder gives back the run folder as it was (tools/fetch_run.py does that).
Why: one big zip was slow to download and one failed download lost the whole run.
"""
import argparse
import shutil
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("run", type=Path)
    ap.add_argument("dest", type=Path)
    ap.add_argument("--parts", type=int, default=4)
    a = ap.parse_args()
    files = [p for p in (a.run / "videos").glob("*") if p.is_file() and p.suffix in (".mp4", ".webm")]
    files += [p for p in (a.run / "narration").glob("*.mp4") if p.is_file()]
    load = [0] * a.parts
    for f in sorted(files, key=lambda p: p.stat().st_size, reverse=True):
        k = load.index(min(load))
        load[k] += f.stat().st_size
        dst = a.dest / f"p{k + 1}" / f.relative_to(a.run)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(f), str(dst))
    for k, b in enumerate(load):
        print(f"p{k + 1}: {b / 1e6:.0f} MB")
    print(f"{len(files)} video files in {a.parts} parts")


if __name__ == "__main__":
    main()
