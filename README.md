# Calisthenics Progression Lab

A planner and training log for bodyweight strength. It maps 47 push, pull, legs and core skills, gives each a clear standard, and works out what to aim for next from the sets you log.

**Live app:** https://clayfolks.github.io/calisthenics-progress-lab/

## Languages and tech stack

| Part | Built with |
| --- | --- |
| Web app (PWA) | HTML5, CSS3, JavaScript (ES modules), SVG charts, no build step |
| Mobile app | TypeScript, React Native (Expo) |
| Progress summary and SQLite loader | Python |
| Training database, views and example queries | SQL (SQLite) |
| REST API | Node.js |
| Skills, sample log and backups | JSON |

## What it does

- **Skill map:** prerequisites, standards, form cues and common faults for every skill, with achieved, in progress, ready and locked states
- **Next-session targets:** small steps up from your last session, and a lighter session after three without a gain
- **Session planner:** picks open skills from each track, and starts the rest timer when you mark a set done
- **Progress:** percent of standard over time, estimated date, weekly sets by track, push to pull balance and a record table
- **Timer:** rest presets with sound, and a stopwatch for holds that fills in the log
- **Data:** JSON backup and restore, CSV export and a Markdown report

The app opens with a sample log. Your own log starts when you choose **Start my own log** or log your first session, and it stays in your browser.

## How the numbers work

- **Percent of standard** counts your best sets, up to the number the standard asks for, each capped at its target.
- **Next session** adds two reps in total, or three seconds to each hold, starting with the lowest set. After three sessions without a gain it suggests one session at 80 percent.
- **Estimated date** is a straight line through up to eight recent sessions. It needs three sessions and a rising trend, and it is an estimate.

This is general training information, not medical advice.

## Run it

```bash
npm start              # web app and REST API on http://localhost:3000
npm test
npm run test:python    # Python and SQL checks
npm run sync           # after editing data/ or web/core.js
npm run vectors        # after changing engine behavior
```

The web app and REST API need Node 20 or newer and no packages.

### REST API (Node.js)

POST bodies are a backup from the app: `{ "log": [...], "achieved": {...} }`, plus the options shown.

| Method | Path | Options |
| --- | --- | --- |
| GET | `/api/health` | |
| GET | `/api/skills` | |
| POST | `/api/status` | |
| POST | `/api/plan` | `"tracks": ["push", "pull"], "perTrack": 2` |
| POST | `/api/progress` | `"date": "2026-12-27"` |

### Python and SQLite

Standard library only. Use **Save backup** in the app to get the input file.

```bash
python3 python/progress.py calisthenics-backup.json
python3 python/to_sqlite.py calisthenics-backup.json training.db
sqlite3 -box training.db < sql/queries.sql
```

`sql/schema.sql` defines the views `session_results`, `weekly_volume` and `personal_records`. The Python and SQL results are tested against the JavaScript engine through `tests/vectors.json`.

### Mobile app (Expo)

```bash
cd mobile
npm install
npm start
```

## Free and Pro

The free preview includes the full skill map with cues, targets and logging for the Push track, the rest timer, and JSON backup. Pro unlocks logging and planning for pull, legs and core, two exercises per track, weekly volume, balance and records, the hold stopwatch, and CSV and report export.

- [Calisthenics Progression Lab Pro Unlock, $4.99 on Payhip](https://payhip.com/b/YLPIU)
- [Calisthenics Progression Lab Pro Unlock, $4.99 on Ko-fi](https://ko-fi.com/s/15e257177e)
- [ClayFolks Bundle 3 — 9 Pro Apps & Kits, $24.99 on Payhip](https://payhip.com/b/kYZSI) or [$24.99 on Ko-fi](https://ko-fi.com/s/345e9e7b12): includes Calisthenics Progression Lab Pro
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94): unlocks Pro here and in the other ClayFolks Pro apps

To activate, click **Unlock Pro** in the app and paste your license key. The key is checked on your device.

## License

MIT. Copyright (c) 2026 ClayFolks.
