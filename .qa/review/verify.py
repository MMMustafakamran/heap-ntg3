#!/usr/bin/env python3
"""Second-agent verify list (REVIEW §11, owner 2026-12-04): every non-pass first verdict goes to an independent verifier.

    python 2-shared/qa-kit/review/verify.py 3-output/<date> [--review <review root>] [--batch 3]

Reads the first verdicts in <review>/verdicts/*.jsonl (auto-pass.jsonl is skipped: those clips are not reviewed).
A clip that has several verdict lines keeps the one from the newest file (file mtime, then line order). Every clip
whose verdict is not `pass` (new_failure, finding_changed, finding_resolved, status_mismatch, rerecord, or a line
that does not parse) is written to <review>/packets/verify-batches.json with its card, sheets, run dir, events,
frames, video, error log and recorder config, plus the first verdict. Each verifier gets one batch and
qa-kit/review/VERIFY-BRIEF.md and writes <review>/verify/<n>.jsonl.
"""
from __future__ import annotations

import argparse, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import day as dayq  # noqa: E402
import packet  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def first_verdicts(vd_root):
    """{clip: verdict dict}; newest file wins. Unparseable lines are recovered by regex and marked `unparsed`."""
    out = {}
    files = [f for f in glob.glob(os.path.join(vd_root, "*.jsonl")) if os.path.basename(f) != "auto-pass.jsonl"]
    for f in sorted(files, key=lambda p: (os.path.getmtime(p), p)):
        with open(f, encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    objs = [json.loads(line)]
                except ValueError:  # two objects on one line, or a broken one: recover clip + verdict
                    objs = [{"clip": m.group(1), "verdict": (re.search(r'"verdict"\s*:\s*"(\w+)"', line[m.start():]) or [None, "unparsed"])[1],
                             "unparsed": True, "raw": line[m.start():m.start() + 400]}
                            for m in re.finditer(r'"clip"\s*:\s*"([^"]+)"', line)]
                for o in objs:
                    if isinstance(o, dict) and o.get("clip"):
                        out[o["clip"]] = {**o, "_file": os.path.basename(f)}
    return out


def packet_entries(pk_root):
    """{clip: index entry + repo/run/dir} for the newest run of each clip in <review>/packets/<repo>/r<id>/."""
    out = {}
    for idx in glob.glob(os.path.join(pk_root, "*", "r*", "index.json")):
        d = os.path.dirname(idx)
        repo, rid = os.path.basename(os.path.dirname(d)), os.path.basename(d)[1:]
        for c in (packet.rjson(idx, {}) or {}).get("clips", []):
            if c.get("run") not in (rid, None) or not rid.isdigit():
                continue
            k = c["clip"]
            if k not in out or int(rid) > int(out[k]["run"]):
                out[k] = {**c, "repo": repo, "run": rid, "dir": d}
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("day")
    ap.add_argument("--review", help="review root (default <day>/review)")
    ap.add_argument("--batch", type=int, default=3)
    a = ap.parse_args()
    day = os.path.abspath(a.day)
    root = os.path.abspath(a.review) if a.review else os.path.join(day, "review")
    pk_root = os.path.join(root, "packets")
    verdicts = first_verdicts(os.path.join(root, "verdicts"))
    entries = packet_entries(pk_root)
    dirs = dayq.repo_dirs()
    todo, missing = [], []
    for clip, v in sorted(verdicts.items()):
        if v.get("verdict") == "pass" and not v.get("unparsed"):
            continue
        c = entries.get(clip)
        if not c:
            missing.append(clip)
            continue
        e = dayq.batch_entry(c, dirs)
        if not e.get("run_dir"):  # packets built before 2026-12-04 carry no dig-in paths: derive them
            rd = packet.run_files(os.path.join(day, "runs", c["repo"], "r" + c["run"]))
            vid = os.path.join(rd, "videos")
            e.update({"run_dir": rd, "events": os.path.join(vid, clip + ".events.jsonl"),
                      "timeline": os.path.join(vid, clip + ".timeline.json"),
                      "frames": os.path.join(vid, clip + ".frames") if os.path.isdir(os.path.join(vid, clip + ".frames")) else None,
                      "video": next((p for p in (os.path.join(vid, clip + ".webm"), os.path.join(vid, clip + ".mp4"),
                                                 os.path.join(rd, "narration", clip + ".narrated.mp4")) if os.path.exists(p)), None)})
            if e.get("repo_dir") and c.get("slug"):
                rp = packet.load_repo(os.path.join(e["repo_dir"], "assignment.json"))
                e["config"] = packet.page_config_file(rp, c["slug"])
        e["first_verdict"] = {k: v for k, v in v.items() if k != "_file"}
        e["first_verdict_file"] = v.get("_file")
        todo.append(e)
    n_b = max(1, (len(todo) + a.batch - 1) // a.batch) if todo else 0
    batches = [todo[i::n_b] for i in range(n_b)] if n_b else []
    os.makedirs(pk_root, exist_ok=True)
    out = os.path.join(pk_root, "verify-batches.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(batches, f, ensure_ascii=False, indent=1)
    by = {}
    for e in todo:
        by[e["first_verdict"].get("verdict")] = by.get(e["first_verdict"].get("verdict"), 0) + 1
    print(f"{len(verdicts)} first verdicts; {len(todo)} to verify ({', '.join(f'{k} {n}' for k, n in sorted(by.items()))}) "
          f"in {n_b} batches of <= {a.batch} -> {out}")
    if missing:
        print(f"{len(missing)} verdict clip(s) with no packet in {pk_root}: {', '.join(missing[:10])}")


if __name__ == "__main__":
    main()
