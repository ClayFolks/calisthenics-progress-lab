// Made by Farbod Yekta.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as core from "../web/core.js";

const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
const { skills } = read("skills.json"), byId = new Map(skills.map((s) => [s.id, s]));
const DATE = "2026-12-27", sample = core.sampleState(read("sample-log.json"), DATE);
const pushUp = byId.get("push-up"), dip = byId.get("dip");
const logOf = (skill, ...sets) => sets.map((s, i) => ({ id: "e" + i, date: core.fromDay(core.toDay("2026-01-05") + i * 7), skill, sets: s, note: "" }));

test("skill data is complete and has no loops", () => {
  assert.equal(new Set(skills.map((s) => s.id)).size, skills.length);
  const depth = (id, seen = []) => { assert.ok(byId.has(id) && !seen.includes(id), id); return Math.max(0, ...byId.get(id).needs.map((n) => 1 + depth(n, [...seen, id]))); };
  for (const s of skills) { depth(s.id); assert.ok(core.TRACKS.includes(s.track) && s.cues.length === 3 && s.fault && s.standard.target > 0, s.id); }
});
test("dates and weeks", () => {
  assert.equal(core.monday("2026-12-27"), "2026-12-21");
  assert.equal(core.monday("2026-12-21"), "2026-12-21");
  assert.equal(core.monday("2027-01-01"), "2026-12-28");
  assert.equal(core.today(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});
test("completion caps each set and ignores extra sets", () => {
  assert.equal(core.completion(pushUp, [15, 15, 15]), 1);
  assert.equal(core.completion(pushUp, [45]), 0.3333);
  assert.equal(core.completion(pushUp, [15, 1, 15, 15]), 1);
});
test("states unlock in order, and achieving a skill covers what it needs", () => {
  const empty = core.states(skills, [], {});
  assert.equal(empty["incline-push-up"].state, "ready");
  assert.equal(empty["push-up"].state, "locked");
  const st = core.states(skills, logOf("push-up", [15, 15, 15]), {});
  assert.deepEqual(["push-up", "incline-push-up", "diamond-push-up", "archer-push-up", "dip"].map((id) => st[id].state), ["achieved", "achieved", "ready", "locked", "locked"]);
  assert.equal(st["push-up"].date, "2026-01-05");
  assert.equal(core.states(skills, [], { "muscle-up": DATE })["push-up"].state, "achieved");
});
test("next targets", () => {
  const t = (...sets) => core.nextTarget(dip, logOf("dip", ...sets));
  assert.deepEqual(t().sets, [6, 6, 6]);
  assert.deepEqual(t([10, 9, 8]).sets, [10, 10, 9]);
  assert.deepEqual(t([12, 12, 11]).sets, [12, 12, 12]);
  assert.equal(t([12, 12, 12]).kind, "advance");
  assert.deepEqual(t([10, 10, 9], [10, 9, 9], [10, 9, 9], [10, 10, 9]), { kind: "deload", sets: [8, 8, 7], reason: t([10, 10, 9], [10, 9, 9], [10, 9, 9], [10, 10, 9]).reason });
  assert.equal(t([8]).sets.length, 3);
});
test("forecast needs a rising trend", () => {
  const f = core.forecast(dip, logOf("dip", [6, 6, 6], [7, 7, 7], [8, 8, 8]));
  assert.deepEqual(f, { date: "2026-02-16", perWeek: 8.3 });
  assert.equal(core.forecast(dip, logOf("dip", [6, 6, 6], [7, 7, 7])), null);
  assert.equal(core.forecast(dip, logOf("dip", [8, 8, 8], [7, 7, 7], [6, 6, 6])), null);
  assert.equal(core.forecastText(dip, logOf("dip", [6, 6, 6], [7, 7, 7], [8, 8, 8]), "2026-03-01"), "Any session now");
});
test("weekly volume, balance and records add up", () => {
  const weeks = core.weekly(skills, sample.log, DATE, 12), total = core.sum(weeks.flatMap((w) => core.TRACKS.map((t) => w[t])));
  assert.equal(total, core.sum(sample.log.map((e) => e.sets.length)));
  assert.equal(core.balance(skills, [], DATE).ratio, null);
  const [r] = core.records([dip], logOf("dip", [9, 5], [9, 9], [8, 8, 2]));
  assert.deepEqual([r.set, r.setDate, r.total, r.totalDate], [9, "2026-01-05", 18, "2026-01-12"]);
});
test("a session plan uses open skills only", () => {
  const plan = core.planSession(skills, sample.log, sample.achieved, { perTrack: 2 }), st = core.states(skills, sample.log, sample.achieved);
  assert.equal(plan.length, 8);
  for (const p of plan) assert.ok(["active", "ready"].includes(st[p.skill].state));
  assert.equal(core.planSession(skills, [], {}, { tracks: ["legs"] }).length, 1);
});
test("set parsing", () => {
  assert.deepEqual(core.parseSets("8, 7 6"), [8, 7, 6]);
  assert.deepEqual(core.parseSets("30s/25s"), [30, 25]);
  for (const bad of ["", "abc", "0", "9999"]) assert.equal(core.parseSets(bad), null);
});
test("backup round trip and validation", () => {
  assert.deepEqual(core.fromBackup(JSON.parse(JSON.stringify(core.toBackup(sample))), skills), sample);
  const bad = (log) => () => core.fromBackup({ app: "calisthenics-progress-lab", log }, skills);
  assert.throws(bad([{ skill: "nope", date: DATE, sets: [1] }]), /unknown skill/);
  assert.throws(bad([{ skill: "dip", date: "2026-02-30", sets: [1] }]), /date/);
  assert.throws(bad([{ skill: "dip", date: DATE, sets: [-1] }]), /sets/);
  assert.throws(() => core.fromBackup({}, skills), /not a Calisthenics/);
  const twins = core.fromBackup({ app: "calisthenics-progress-lab", log: [1, 2].map(() => ({ id: "a", skill: "dip", date: DATE, sets: [1] })) }, skills);
  assert.equal(new Set(twins.log.map((e) => e.id)).size, 2);
});
test("CSV and report", () => {
  const csv = core.toCsv(skills, [{ id: "a", date: DATE, skill: "dip", sets: [9, 8], note: 'felt "good", easy' }]);
  assert.equal(csv.split("\r\n")[1], DATE + ',push,Parallel bar dip,reps,9 8,9,17,47,"felt ""good"", easy"');
  assert.match(core.report(skills, sample, DATE), /\| Parallel bar dip \| 3 × 12 reps \| 83% \|/);
});
