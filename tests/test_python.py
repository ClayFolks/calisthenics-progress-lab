# Made by Farbod Yekta.
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "python"))
import progress  # noqa: E402
import to_sqlite  # noqa: E402

VECTORS = json.loads((ROOT / "tests/vectors.json").read_text("utf-8"))
SKILLS = json.loads((ROOT / "data/skills.json").read_text("utf-8"))["skills"]
LOG = VECTORS["log"]


class Progress(unittest.TestCase):
    def test_matches_javascript(self):
        by_id = {s["id"]: s for s in SKILLS}
        for e in LOG:
            self.assertEqual(progress.completion(by_id[e["skill"]], e["sets"]), VECTORS["completion"][e["id"]])
        for s in SKILLS:
            with self.subTest(s["id"]):
                self.assertEqual(progress.next_target(s, LOG), VECTORS["targets"][s["id"]])
                self.assertEqual(progress.forecast(s, LOG), VECTORS["forecasts"][s["id"]])
        self.assertEqual(progress.weekly(SKILLS, LOG, VECTORS["date"]), VECTORS["weeks"])


class Database(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        to_sqlite.load(self.db, SKILLS, LOG)

    def test_views_match_javascript(self):
        self.assertEqual(dict(self.db.execute("SELECT id, completion FROM session_results")), VECTORS["completion"])
        columns = ("week", "push", "pull", "legs", "core", "sessions")
        weeks = [dict(zip(columns, row)) for row in self.db.execute("SELECT * FROM weekly_volume")]
        self.assertEqual(weeks, [w for w in VECTORS["weeks"] if w["sessions"]])
        records = {row[0]: row[2:] for row in self.db.execute("SELECT * FROM personal_records")}
        self.assertEqual(records, {r["skill"]: (r["set"], r["setDate"], r["total"], r["totalDate"]) for r in VECTORS["records"]})

    def test_loading_again_replaces_the_log(self):
        to_sqlite.load(self.db, SKILLS, LOG[:3])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM sessions").fetchone(), (3,))

    def test_example_queries_run(self):
        self.db.executescript((ROOT / "sql/queries.sql").read_text("utf-8"))


class CommandLine(unittest.TestCase):
    def test_both_tools(self):
        with tempfile.TemporaryDirectory() as tmp:
            backup, db = Path(tmp) / "b.json", Path(tmp) / "t.db"
            backup.write_text(json.dumps({"log": LOG}))
            run = lambda name, *a: subprocess.run([sys.executable, ROOT / "python" / name, *a], capture_output=True, text=True)
            self.assertIn("Parallel bar dip", run("progress.py", backup, "--date", VECTORS["date"]).stdout)
            self.assertEqual(run("to_sqlite.py", backup, db).returncode, 0)
            backup.write_text("{}")
            self.assertEqual(run("progress.py", backup).returncode, 1)
            self.assertEqual(run("to_sqlite.py", backup, db).returncode, 1)


if __name__ == "__main__":
    unittest.main()
