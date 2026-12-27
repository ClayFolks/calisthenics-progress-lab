# Made by Farbod Yekta.
"""Load an app backup into SQLite, ready for the views in sql/schema.sql.

    python3 python/to_sqlite.py calisthenics-backup.json training.db

Running it again with a newer backup replaces the log. Standard library only.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load(db: sqlite3.Connection, skills: list[dict], log: list[dict]) -> int:
    """Create the schema, then replace its contents in one transaction."""
    db.executescript((ROOT / "sql/schema.sql").read_text("utf-8"))
    with db:
        for table in ("session_sets", "sessions", "prerequisites", "skills"):
            db.execute(f"DELETE FROM {table}")
        db.executemany(
            "INSERT INTO skills VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [(s["id"], s["name"], s["track"], s["level"], s["standard"]["sets"], s["standard"]["target"], s["standard"]["unit"], int(s.get("perSide", False))) for s in skills],
        )
        db.executemany("INSERT INTO prerequisites VALUES (?, ?)", [(s["id"], n) for s in skills for n in s["needs"]])
        db.executemany("INSERT INTO sessions VALUES (?, ?, ?, ?)", [(e["id"], e["skill"], e["date"], e.get("note", "")) for e in log])
        db.executemany("INSERT INTO session_sets VALUES (?, ?, ?)", [(e["id"], i, n) for e in log for i, n in enumerate(e["sets"], 1)])
    return len(log)


def main() -> int:
    parser = argparse.ArgumentParser(description="Load a Calisthenics Progression Lab backup into SQLite.")
    parser.add_argument("backup", type=Path)
    parser.add_argument("database", type=Path)
    args = parser.parse_args()
    try:
        backup = json.loads(args.backup.read_text("utf-8"))
        skills = json.loads((ROOT / "data/skills.json").read_text("utf-8"))["skills"]
        db = sqlite3.connect(args.database)
        try:
            count = load(db, skills, backup["log"])
        finally:
            db.close()
    except (OSError, ValueError, KeyError, TypeError, sqlite3.Error) as error:
        print(f"to_sqlite: could not load the backup ({type(error).__name__}: {error})", file=sys.stderr)
        return 1
    print(f"Loaded {count} sessions into {args.database}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
