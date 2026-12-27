# Made by Farbod Yekta.
"""Print a progress summary from an app backup. Standard library only.

    python3 python/progress.py calisthenics-backup.json [--date 2026-12-27] [--json]

Gives the same completion, targets and forecasts as web/core.js; tests/vectors.json checks both.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRACKS = ("push", "pull", "legs", "core")


def rounded(value: float, digits: int = 2) -> float:
    """Round halves up, as the JavaScript engine does."""
    scale = 10**digits
    return math.floor(value * scale + 0.5) / scale


def history(log: list[dict], skill_id: str) -> list[dict]:
    return sorted((e for e in log if e["skill"] == skill_id), key=lambda e: e["date"])


def completion(skill: dict, sets: list[int]) -> float:
    need, target = skill["standard"]["sets"], skill["standard"]["target"]
    best = sorted(sets, reverse=True)[:need]
    return rounded(sum(min(n, target) for n in best) / (need * target), 4)


def plateau(entries: list[dict]) -> bool:
    if len(entries) < 4:
        return False
    first, *rest = [sum(e["sets"]) for e in entries[-4:]]
    return max(rest) <= first


def next_target(skill: dict, log: list[dict]) -> dict:
    need, target, unit = (skill["standard"][k] for k in ("sets", "target", "unit"))
    entries = history(log, skill["id"])
    if not entries:
        return {"kind": "start", "sets": [max(1, math.ceil(target / 2))] * need}
    last = entries[-1]["sets"]
    if completion(skill, last) == 1:
        return {"kind": "advance", "sets": [target] * need}
    base = [min(n, target) for n in sorted(last, reverse=True)[:need]]
    while len(base) < need:
        base.append(max(1, math.ceil(base[-1] * 0.8)))
    if plateau(entries):
        return {"kind": "deload", "sets": [max(1, math.floor(n * 0.8)) for n in base]}
    step, moves = (3, need) if unit == "seconds" else (1, 2)
    for _ in range(moves):
        low = min(base)
        if low >= target:
            break
        base[base.index(low)] = min(target, low + step)
    return {"kind": "build", "sets": sorted(base, reverse=True)}


def forecast(skill: dict, log: list[dict]) -> dict | None:
    entries = history(log, skill["id"])[-8:]
    if len(entries) < 3 or plateau(entries) or any(completion(skill, e["sets"]) == 1 for e in entries):
        return None
    xs = [date.fromisoformat(e["date"]).toordinal() for e in entries]
    ys = [completion(skill, e["sets"]) for e in entries]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    spread = sum((x - mx) ** 2 for x in xs)
    if not spread:
        return None
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / spread
    if slope < 0.001:
        return None
    day = max(xs[-1] + 1, math.ceil(rounded(mx + (1 - my) / slope, 6)))
    if day - xs[-1] > 365:
        return None
    return {"date": date.fromordinal(day).isoformat(), "perWeek": rounded(slope * 700, 1)}


def weekly(skills: list[dict], log: list[dict], today: str, weeks: int = 8) -> list[dict]:
    track = {s["id"]: s["track"] for s in skills}
    now = date.fromisoformat(today)
    first = now - timedelta(days=now.weekday(), weeks=weeks - 1)
    out = [{"week": (first + timedelta(weeks=i)).isoformat(), **dict.fromkeys(TRACKS, 0), "sessions": 0} for i in range(weeks)]
    days: list[set[str]] = [set() for _ in out]
    for e in log:
        i = (date.fromisoformat(e["date"]) - first).days // 7
        if 0 <= i < weeks:
            out[i][track[e["skill"]]] += len(e["sets"])
            days[i].add(e["date"])
    for row, seen in zip(out, days):
        row["sessions"] = len(seen)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Summarize a Calisthenics Progression Lab backup.")
    parser.add_argument("backup", type=Path)
    parser.add_argument("--date", default=date.today().isoformat(), help="end date for the weekly table")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    try:
        date.fromisoformat(args.date)
        log = json.loads(args.backup.read_text("utf-8"))["log"]
        skills = json.loads((ROOT / "data/skills.json").read_text("utf-8"))["skills"]
        rows = []
        for s in skills:
            entries = history(log, s["id"])
            if entries:
                best = max(completion(s, e["sets"]) for e in entries)
                rows.append({"skill": s["name"], "unit": s["standard"]["unit"], "percent": round(best * 100), "next": next_target(s, log), "forecast": forecast(s, log)})
        weeks = weekly(skills, log, args.date)
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"progress: could not read the backup ({type(error).__name__}: {error})", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps({"skills": rows, "weeks": weeks}, indent=2))
        return 0
    print(f"{'Skill':<28}{'Standard':>9}  {'Next session':<16}Estimate")
    for r in rows:
        estimate = "met" if r["percent"] == 100 else r["forecast"]["date"] if r["forecast"] else "-"
        print(f"{r['skill']:<28}{r['percent']:>8}%  {', '.join(map(str, r['next']['sets'])):<16}{estimate}")
    print(f"\n{'Week':<12}" + "".join(f"{t:>6}" for t in TRACKS) + "  days")
    for w in weeks:
        print(f"{w['week']:<12}" + "".join(f"{w[t]:>6}" for t in TRACKS) + f"{w['sessions']:>6}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
