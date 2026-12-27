// Made by Farbod Yekta.
// Writes tests/vectors.json, the shared cases that the Python and SQL code must reproduce.
import { readFileSync, writeFileSync } from "node:fs";
import * as core from "../web/core.js";

const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
const { skills } = read("skills.json");
const date = "2026-12-27";
const { log } = core.sampleState(read("sample-log.json"), date);
// Extra cases: a session with too few sets, one with extra sets, and a skill with a single session.
log.push({ id: "x1", date: "2026-12-26", skill: "squat", sets: [25, 20], note: "" }, { id: "x2", date: "2026-12-27", skill: "glute-bridge", sets: [20, 5, 20, 20, 9], note: "" }, { id: "x3", date: "2026-12-27", skill: "l-sit", sets: [3], note: "" });
const targets = Object.fromEntries(skills.map((s) => { const { kind, sets } = core.nextTarget(s, log); return [s.id, { kind, sets }]; }));
const out = {
  date, log, targets,
  completion: Object.fromEntries(log.map((e) => [e.id, core.completion(skills.find((s) => s.id === e.skill), e.sets)])),
  forecasts: Object.fromEntries(skills.map((s) => [s.id, core.forecast(s, log)])),
  weeks: core.weekly(skills, log, date),
  records: core.records(skills, log),
};
writeFileSync(new URL("../tests/vectors.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log("Wrote vectors for " + log.length + " sessions");
