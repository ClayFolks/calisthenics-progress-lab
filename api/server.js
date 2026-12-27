// Made by Farbod Yekta.
// Calisthenics Progression Lab REST API. Node 20+, no dependencies. Also serves the web app from web/.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../web/core.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "web");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png" };
const LIMIT = 2 * 1024 * 1024;
const fail = (status, message) => Object.assign(new Error(message), { status });
const bad = (run) => { try { return run(); } catch (e) { throw fail(400, e.message); } };

const { skills } = JSON.parse(await readFile(path.join(root, "data/skills.json"), "utf8"));
const read = (b) => bad(() => core.fromBackup({ app: "calisthenics-progress-lab", ...b }, skills));
const when = (b) => { const d = b.date || core.today(); if (typeof d !== "string" || !/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d))) throw fail(400, "date must look like 2026-01-31."); return d; };

// POST bodies are a backup from the app: { "log": [...], "achieved": {...} }, plus the options below.
const routes = {
  "GET /api/health": () => ({ ok: true }),
  "GET /api/skills": () => skills,
  "POST /api/status": (b) => { const s = read(b); return core.states(skills, s.log, s.achieved); },
  "POST /api/plan": (b) => {
    const s = read(b), tracks = b.tracks || core.TRACKS;
    if (!Array.isArray(tracks) || !tracks.every((t) => core.TRACKS.includes(t))) throw fail(400, "tracks may hold: " + core.TRACKS.join(", ") + ".");
    return core.planSession(skills, s.log, s.achieved, { tracks, perTrack: Math.min(3, Math.max(1, Math.round(Number(b.perTrack)) || 1)) });
  },
  "POST /api/progress": (b) => {
    const s = read(b), date = when(b);
    return { weeks: core.weekly(skills, s.log, date), balance: core.balance(skills, s.log, date), records: core.records(skills, s.log), forecasts: Object.fromEntries(skills.map((x) => [x.id, core.forecast(x, s.log)]).filter(([, f]) => f)) };
  },
};

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMIT) throw fail(413, "Request body is over 2 MB.");
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw fail(400, "Body must be valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw fail(400, "Body must be a JSON object.");
  return value;
}

async function serveStatic(pathname, res) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { throw fail(400, "Bad path."); }
  const file = path.join(web, rel.endsWith("/") ? rel + "index.html" : rel);
  if (!file.startsWith(web + path.sep)) throw fail(404, "Not found.");
  const body = await readFile(file).catch(() => { throw fail(404, "Not found."); });
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(body);
}

export const server = http.createServer(async (req, res) => {
  const send = (status, value) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    if (req.method === "OPTIONS") { res.writeHead(204, { "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" }).end(); return; }
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname.startsWith("/api/")) {
      const route = routes[req.method + " " + pathname];
      if (!route) throw Object.keys(routes).some((r) => r.endsWith(" " + pathname)) ? fail(405, "Method not allowed.") : fail(404, "Not found.");
      send(200, route(req.method === "POST" ? await readBody(req) : {}));
    } else if (req.method === "GET") await serveStatic(pathname, res);
    else throw fail(405, "Method not allowed.");
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(e.status || 500, { error: e.status ? e.message : "Internal error." });
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log("Calisthenics Progression Lab on http://localhost:" + port));
}
