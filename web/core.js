// Made by Farbod Yekta.
// Calisthenics Progression Lab engine: skill states, next targets, forecasts, weekly volume, records and backups.
// Runs unchanged in browsers, Node.js and React Native. Dates are "YYYY-MM-DD" strings.

export const TRACKS = ["push", "pull", "legs", "core"];
const DAY = 86400000;
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
export const sum = (list) => list.reduce((a, b) => a + b, 0);
export const toDay = (date) => Math.round(Date.parse(date + "T00:00:00Z") / DAY);
export const fromDay = (day) => new Date(day * DAY).toISOString().slice(0, 10);
/** Today in the device's own time zone. */
export const today = (now = new Date()) => now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
/** Monday of the week that holds a date. */
export const monday = (date) => { const d = toDay(date); return fromDay(d - ((d + 3) % 7)); };
const validDate = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && fromDay(toDay(s)) === s;

export const amount = (skill, n) => n + (skill.standard.unit === "seconds" ? " s" : n === 1 ? " rep" : " reps");
export const standardText = (skill) => skill.standard.sets + " × " + amount(skill, skill.standard.target) + (skill.perSide ? " per side" : "");

/** Turns the bundled sample (day offsets) into a normal log that ends today. */
export function sampleState(sample, date) {
  const at = (ago) => fromDay(toDay(date) - ago);
  return {
    achieved: Object.fromEntries(Object.entries(sample.achieved).map(([id, ago]) => [id, at(ago)])),
    log: sample.entries.map((e, i) => ({ id: "s" + i, date: at(e.ago), skill: e.skill, sets: e.sets, note: "" })),
  };
}

export const history = (log, id) => log.filter((e) => e.skill === id).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** Share of the standard reached in one session, 0 to 1. Only the best sets count, each up to the target. */
export function completion(skill, sets) {
  const { sets: need, target } = skill.standard;
  const best = [...sets].sort((a, b) => b - a).slice(0, need);
  return round(sum(best.map((n) => Math.min(n, target))) / (need * target), 4);
}

/** State of every skill: achieved, active, ready or locked. Achieving a skill also covers everything it needs. */
export function states(skills, log, achieved = {}) {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const out = {};
  for (const s of skills) {
    const entries = history(log, s.id);
    const progress = entries.reduce((m, e) => Math.max(m, completion(s, e.sets)), 0);
    const met = entries.find((e) => completion(s, e.sets) === 1);
    const dates = [achieved[s.id], met && met.date].filter(Boolean).sort();
    out[s.id] = { state: "locked", progress, date: dates[0] || null, sessions: entries.length, implied: false };
  }
  const cover = (id) => { for (const n of byId.get(id).needs) if (!out[n].date && !out[n].implied) { out[n].implied = true; cover(n); } };
  for (const s of skills) if (out[s.id].date) cover(s.id);
  const done = (id) => Boolean(out[id].date) || out[id].implied;
  for (const s of skills) {
    const o = out[s.id];
    o.state = done(s.id) ? "achieved" : o.sessions ? "active" : s.needs.every(done) ? "ready" : "locked";
    if (o.state === "achieved") o.progress = 1;
  }
  return out;
}

/** True when the last three sessions did not beat the one before them. */
export function plateau(entries) {
  if (entries.length < 4) return false;
  const totals = entries.slice(-4).map((e) => sum(e.sets));
  return Math.max(...totals.slice(1)) <= totals[0];
}

/** What to aim for next time, with the reason. */
export function nextTarget(skill, log) {
  const { sets: need, target, unit } = skill.standard;
  const entries = history(log, skill.id);
  const last = entries[entries.length - 1];
  if (!last) { const n = Math.max(1, Math.ceil(target / 2)); return { kind: "start", sets: Array(need).fill(n), reason: "First session: start at half of the standard and leave two reps in reserve." }; }
  if (completion(skill, last.sets) === 1) return { kind: "advance", sets: Array(need).fill(target), reason: "You met the standard. Move on, or keep it as maintenance." };
  const base = [...last.sets].sort((a, b) => b - a).slice(0, need).map((n) => Math.min(n, target));
  while (base.length < need) base.push(Math.max(1, Math.ceil((base[base.length - 1] || target) * 0.8)));
  if (plateau(entries)) return { kind: "deload", sets: base.map((n) => Math.max(1, Math.floor(n * 0.8))), reason: "No gain in three sessions. Take one lighter session at 80 percent, then build again." };
  const step = unit === "seconds" ? 3 : 1;
  let left = unit === "seconds" ? need : 2;
  while (left > 0) {
    const low = Math.min(...base);
    if (low >= target) break;
    const i = base.indexOf(low);
    base[i] = Math.min(target, base[i] + step);
    left--;
  }
  base.sort((a, b) => b - a);
  return { kind: "build", sets: base, reason: unit === "seconds" ? "Add a few seconds to the shortest holds." : "Add two reps in total, starting with the lowest set." };
}

/** Straight-line estimate of when the standard will be met, from up to eight recent sessions. Null without a clear trend. */
export function forecast(skill, log) {
  const entries = history(log, skill.id).slice(-8);
  if (entries.length < 3 || plateau(entries) || entries.some((e) => completion(skill, e.sets) === 1)) return null;
  const xs = entries.map((e) => toDay(e.date)), ys = entries.map((e) => completion(skill, e.sets));
  const mx = sum(xs) / xs.length, my = sum(ys) / ys.length;
  const spread = sum(xs.map((x) => (x - mx) ** 2));
  if (!spread) return null;
  const slope = sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / spread;
  if (slope < 0.001) return null;
  const last = xs[xs.length - 1];
  const day = Math.max(last + 1, Math.ceil(round(mx + (1 - my) / slope, 6)));
  return day - last > 365 ? null : { date: fromDay(day), perWeek: round(slope * 7 * 100, 1) };
}

/** Forecast as text. A date that has already passed means the standard is within reach now. */
export function forecastText(skill, log, date) {
  const f = forecast(skill, log);
  return !f ? (plateau(history(log, skill.id)) ? "On a plateau" : "Not enough trend") : f.date <= date ? "Any session now" : f.date;
}

/** Sets per track for each of the last n weeks, oldest first. */
export function weekly(skills, log, date, weeks = 8) {
  const track = new Map(skills.map((s) => [s.id, s.track]));
  const first = toDay(monday(date)) - (weeks - 1) * 7;
  const out = Array.from({ length: weeks }, (_, i) => ({ week: fromDay(first + i * 7), push: 0, pull: 0, legs: 0, core: 0, sessions: 0 }));
  const days = out.map(() => new Set());
  for (const e of log) {
    const i = Math.floor((toDay(e.date) - first) / 7);
    if (!out[i] || !track.has(e.skill)) continue;
    out[i][track.get(e.skill)] += e.sets.length;
    days[i].add(e.date);
  }
  out.forEach((w, i) => { w.sessions = days[i].size; });
  return out;
}

/** Push and pull sets over the last 28 days. ratio is push divided by pull, or null without pull work. */
export function balance(skills, log, date) {
  const track = new Map(skills.map((s) => [s.id, s.track]));
  const end = toDay(date), out = { push: 0, pull: 0, ratio: null };
  for (const e of log) { const ago = end - toDay(e.date), t = track.get(e.skill); if (ago >= 0 && ago < 28 && (t === "push" || t === "pull")) out[t] += e.sets.length; }
  if (out.pull) out.ratio = round(out.push / out.pull);
  return out;
}

/** Best single set and best session total for each logged skill, with the date each was first reached. */
export function records(skills, log) {
  const out = [];
  for (const s of skills) {
    const entries = history(log, s.id);
    if (!entries.length) continue;
    const r = { skill: s.id, set: 0, setDate: "", total: 0, totalDate: "", sessions: entries.length, last: entries[entries.length - 1].date };
    for (const e of entries) {
      const top = Math.max(...e.sets), total = sum(e.sets);
      if (top > r.set) { r.set = top; r.setDate = e.date; }
      if (total > r.total) { r.total = total; r.totalDate = e.date; }
    }
    out.push(r);
  }
  return out;
}

/** Picks work for one session: up to perTrack open skills in each track, least recently trained first. */
export function planSession(skills, log, achieved, { tracks = TRACKS, perTrack = 1 } = {}) {
  const st = states(skills, log, achieved);
  return tracks.flatMap((t) => skills.filter((s) => s.track === t && (st[s.id].state === "active" || st[s.id].state === "ready"))
    .map((s) => ({ s, last: history(log, s.id).at(-1)?.date || "" }))
    .sort((a, b) => (st[a.s.id].state !== st[b.s.id].state ? (st[a.s.id].state === "active" ? -1 : 1) : a.last < b.last ? -1 : a.last > b.last ? 1 : a.s.level - b.s.level))
    .slice(0, perTrack)
    .map(({ s }) => ({ skill: s.id, ...nextTarget(s, log) })));
}

/** Cleans a set list from text like "8, 7 6". Returns null when nothing usable is there. */
export function parseSets(text) {
  const list = String(text).split(/[^0-9.]+/).filter(Boolean).map(Number);
  return list.length && list.length <= 20 && list.every((n) => Number.isFinite(n) && n > 0 && n <= 3600) ? list.map((n) => Math.max(1, Math.round(n))) : null;
}

export const toBackup = (state) => ({ app: "calisthenics-progress-lab", version: 1, achieved: state.achieved, log: state.log });

/** Reads a backup and drops nothing silently: throws with the first problem found. */
export function fromBackup(data, skills) {
  const known = new Set(skills.map((s) => s.id));
  if (!data || data.app !== "calisthenics-progress-lab" || !Array.isArray(data.log)) throw new Error("This file is not a Calisthenics Progression Lab backup.");
  const seen = new Set();
  const log = data.log.map((e, i) => {
    const where = "Entry " + (i + 1) + ": ";
    if (!e || !known.has(e.skill)) throw new Error(where + "unknown skill.");
    if (!validDate(e.date)) throw new Error(where + "the date must look like 2026-01-31.");
    if (!Array.isArray(e.sets) || !e.sets.length || e.sets.length > 20 || !e.sets.every((n) => Number.isInteger(n) && n > 0 && n <= 3600)) throw new Error(where + "sets must be whole numbers above zero.");
    let id = String(e.id || "e" + i);
    while (seen.has(id)) id += "x";
    seen.add(id);
    return { id, date: e.date, skill: e.skill, sets: e.sets, note: String(e.note || "").slice(0, 300) };
  });
  const achieved = {};
  for (const [id, date] of Object.entries(data.achieved || {})) { if (!known.has(id) || !validDate(date)) throw new Error("Achieved skills: " + id + " is not valid."); achieved[id] = date; }
  return { log, achieved };
}

const cell = (v) => { const s = String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCsv(skills, log) {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const rows = [...log].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map((e) => { const s = byId.get(e.skill); return [e.date, s.track, s.name, s.standard.unit, e.sets.join(" "), Math.max(...e.sets), sum(e.sets), Math.round(completion(s, e.sets) * 100), e.note || ""]; });
  return [["date", "track", "skill", "unit", "sets", "best_set", "total", "percent_of_standard", "note"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Markdown progress report. */
export function report(skills, state, date) {
  const st = states(skills, state.log, state.achieved), byId = new Map(skills.map((s) => [s.id, s]));
  const b = balance(skills, state.log, date);
  const title = (t) => t[0].toUpperCase() + t.slice(1);
  const line = (list) => "| " + list.join(" | ") + " |";
  return ["# Calisthenics progress report", "", "Date: " + date, "", "## Skills achieved", "", line(["Track", "Achieved", "In progress"]), line(["---", "---", "---"]),
    ...TRACKS.map((t) => { const list = skills.filter((s) => s.track === t); return line([title(t), list.filter((s) => st[s.id].state === "achieved").length + " of " + list.length, list.filter((s) => st[s.id].state === "active").map((s) => s.name).join(", ") || "None"]); }),
    "", "Push to pull, last 28 days: " + b.push + " to " + b.pull + " sets" + (b.ratio === null ? "" : " (" + b.ratio + ")"), "", "## Current work", "", line(["Skill", "Standard", "Progress", "Next session", "Estimated date"]), line(["---", "---", "---", "---", "---"]),
    ...skills.filter((s) => st[s.id].state === "active").map((s) => line([s.name, standardText(s), Math.round(st[s.id].progress * 100) + "%", nextTarget(s, state.log).sets.join(", "), forecastText(s, state.log, date)])),
    "", "## Records", "", line(["Skill", "Best set", "Reached", "Best session total", "Reached"]), line(["---", "---", "---", "---", "---"]),
    ...records(skills, state.log).map((r) => { const s = byId.get(r.skill); return line([s.name, amount(s, r.set), r.setDate, amount(s, r.total), r.totalDate]); }), ""].join("\n");
}
