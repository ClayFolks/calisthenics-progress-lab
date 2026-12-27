-- Made by Farbod Yekta.
-- SQLite schema for a training log. python/to_sqlite.py fills it from an app backup.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS skills (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  track    TEXT NOT NULL CHECK (track IN ('push', 'pull', 'legs', 'core')),
  level    INTEGER NOT NULL,
  sets     INTEGER NOT NULL CHECK (sets > 0),
  target   INTEGER NOT NULL CHECK (target > 0),
  unit     TEXT NOT NULL CHECK (unit IN ('reps', 'seconds')),
  per_side INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS prerequisites (
  skill_id TEXT NOT NULL REFERENCES skills (id),
  needs_id TEXT NOT NULL REFERENCES skills (id),
  PRIMARY KEY (skill_id, needs_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id       TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL REFERENCES skills (id),
  date     TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS sessions_by_skill ON sessions (skill_id, date);

CREATE TABLE IF NOT EXISTS session_sets (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  amount     INTEGER NOT NULL CHECK (amount > 0),
  PRIMARY KEY (session_id, position)
);

-- One row per session: best set, total, and the share of the standard it reached.
-- Only the best sets count toward the standard, each capped at the target.
CREATE VIEW IF NOT EXISTS session_results AS
WITH ranked AS (
  SELECT session_id, amount, ROW_NUMBER() OVER (PARTITION BY session_id ORDER BY amount DESC, position) AS place
  FROM session_sets
)
SELECT s.id, s.date, s.skill_id, k.name, k.track, k.unit,
       COUNT(*) AS sets, MAX(r.amount) AS best_set, SUM(r.amount) AS total,
       ROUND(1.0 * SUM(CASE WHEN r.place <= k.sets THEN MIN(r.amount, k.target) ELSE 0 END) / (k.sets * k.target), 4) AS completion
FROM sessions s
JOIN skills k ON k.id = s.skill_id
JOIN ranked r ON r.session_id = s.id
GROUP BY s.id;

-- Sets per track for each week that starts on a Monday.
CREATE VIEW IF NOT EXISTS weekly_volume AS
SELECT date(date, 'weekday 0', '-6 days') AS week,
       SUM(CASE WHEN track = 'push' THEN sets ELSE 0 END) AS push,
       SUM(CASE WHEN track = 'pull' THEN sets ELSE 0 END) AS pull,
       SUM(CASE WHEN track = 'legs' THEN sets ELSE 0 END) AS legs,
       SUM(CASE WHEN track = 'core' THEN sets ELSE 0 END) AS core,
       COUNT(DISTINCT date) AS sessions
FROM session_results
GROUP BY week
ORDER BY week;

-- Best set and best session total for each skill, with the first date each was reached.
CREATE VIEW IF NOT EXISTS personal_records AS
SELECT DISTINCT skill_id AS skill, name,
       FIRST_VALUE(best_set) OVER (PARTITION BY skill_id ORDER BY best_set DESC, date) AS best_set,
       FIRST_VALUE(date) OVER (PARTITION BY skill_id ORDER BY best_set DESC, date) AS best_set_date,
       FIRST_VALUE(total) OVER (PARTITION BY skill_id ORDER BY total DESC, date) AS best_total,
       FIRST_VALUE(date) OVER (PARTITION BY skill_id ORDER BY total DESC, date) AS best_total_date
FROM session_results;
