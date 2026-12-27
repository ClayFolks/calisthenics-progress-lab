// Made by Farbod Yekta.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { server } from "../api/server.js";

let base;
before(async () => { await new Promise((r) => server.listen(0, r)); base = "http://localhost:" + server.address().port; });
after(() => { server.close(); server.closeAllConnections(); });
const post = async (path, body) => { const r = await fetch(base + path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }); return [r.status, await r.json()]; };
const log = [{ date: "2026-12-20", skill: "push-up", sets: [15, 15, 15] }, { date: "2026-12-22", skill: "dip", sets: [6, 5, 5] }];

test("each endpoint answers", async () => {
  assert.equal((await (await fetch(base + "/api/skills")).json()).length, 47);
  assert.equal((await post("/api/status", { log }))[1]["push-up"].state, "achieved");
  assert.deepEqual((await post("/api/plan", { log, tracks: ["push"] }))[1].map((p) => p.skill), ["dip"]);
  const [, p] = await post("/api/progress", { log, date: "2026-12-27" });
  assert.equal(p.weeks.at(-1).push, 3);
  assert.equal(p.records.length, 2);
});
test("bad input is refused", async () => {
  assert.equal((await post("/api/status", {}))[0], 400);
  assert.equal((await post("/api/status", { log: [{ skill: "x" }] }))[0], 400);
  assert.equal((await post("/api/plan", { log, tracks: ["arms"] }))[0], 400);
  assert.equal((await post("/api/progress", { log, date: "soon" }))[0], 400);
  assert.equal((await post("/api/plan", "{oops"))[0], 400);
  assert.equal((await fetch(base + "/api/plan")).status, 405);
  assert.equal((await fetch(base + "/api/none")).status, 404);
});
test("web app is served without leaving its folder", async () => {
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await fetch(base + "/..%2fpackage.json")).status, 404);
});
