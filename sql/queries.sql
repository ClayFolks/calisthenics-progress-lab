-- Made by Farbod Yekta.
-- Example questions for a database made with python/to_sqlite.py:
--   sqlite3 -box training.db < sql/queries.sql

-- Weekly sets by track
SELECT * FROM weekly_volume ORDER BY week DESC LIMIT 8;

-- Records
SELECT name, best_set, best_set_date, best_total, best_total_date FROM personal_records ORDER BY name;

-- Closest to the standard but not there yet
SELECT name, track, ROUND(100 * MAX(completion)) AS percent, COUNT(*) AS sessions
FROM session_results
GROUP BY skill_id
HAVING MAX(completion) < 1
ORDER BY percent DESC;

-- Gain from the first to the latest session, in percentage points
SELECT DISTINCT name,
       ROUND(100 * (LAST_VALUE(completion) OVER w - FIRST_VALUE(completion) OVER w)) AS gain
FROM session_results
WINDOW w AS (PARTITION BY skill_id ORDER BY date ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)
ORDER BY gain DESC;
