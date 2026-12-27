// Made by Farbod Yekta.
import * as core from "./core.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plural = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
const pct = (n) => Math.round(n * 100) + "%";
const nice = (date) => new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC", ...(date.slice(0, 4) === core.today().slice(0, 4) ? {} : { year: "numeric" }) });

const FREE_TRACK = "push", STORE = "cpl.state";
const VIEWS = [["map", "Skill map"], ["session", "Session"], ["progress", "Progress"], ["log", "Log"]];
const LABEL = { achieved: "Achieved", active: "In progress", ready: "Ready to start", locked: "Locked" };
const main = $("#main");

let skills = [], tracks = [], byId = new Map(), sample = null;
let state = { log: [], achieved: {} }, isSample = true, st = {};
let view = "map", track = "all", chosen = "archer-push-up", editing = null, chartSkill = "dip";
const plan = { tracks: null, perTrack: 1, items: null };

const pro = window.ClayFolksPro.init({ ...window.ClayFolksProConfig, app: "calisthenics-progress-lab", mount: "#pro-slot", freeLabel: "Free preview", onChange: () => { plan.items = plan.tracks = null; if (skills.length) render(); } });
const unlocked = () => pro.isUnlocked();
const open = (s) => unlocked() || s.track === FREE_TRACK;

/* ---------- Small helpers ---------- */

let toastTimer;
function toast(message) { const t = $("#toast"); t.textContent = message; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2600); }
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const lockRow = (title, text) => '<div class="block locked-row"><p><strong>' + title + '</strong><br><span class="dim">' + text + '</span></p><button type="button" class="btn primary" data-act="unlock">Unlock Pro</button></div>';
const need = (what, run) => { if (pro.requirePro(what)) run(); };

function save() {
  isSample = false;
  if (plan.items && !plan.items.some((p) => p.done.includes(true))) plan.items = null;
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { toast("This browser is not saving data. Download a backup before you close the page."); }
}
/** Any change made while the sample is showing starts a fresh personal log. */
function own() { if (isSample) { state = { log: [], achieved: {} }; isSample = false; return true; } return false; }

/* ---------- Shell ---------- */

function render() {
  st = core.states(skills, state.log, state.achieved);
  $("#notice").hidden = !isSample;
  $("#tabs").innerHTML = VIEWS.map(([id, label], i) => '<button type="button" role="tab" data-view="' + id + '" aria-selected="' + (id === view) + '" title="Shortcut ' + (i + 1) + '">' + label + "</button>").join("");
  const count = (list) => list.filter((s) => st[s.id].state === "achieved").length;
  $("#tracks").innerHTML = [{ id: "all", name: "All tracks" }, ...tracks].map((t) => { const list = t.id === "all" ? skills : skills.filter((s) => s.track === t.id), n = count(list); return '<button type="button" class="trk t-' + t.id + (track === t.id ? " on" : "") + '" data-track="' + t.id + '" aria-pressed="' + (track === t.id) + '"><span>' + t.name + "</span><span>" + n + " / " + list.length + '</span><span class="track-bar"><i style="width:' + (n / list.length) * 100 + '%"></i></span></button>'; }).join("");
  VIEW[view]();
  detail();
}
const VIEW = {};

/* ---------- Skill map ---------- */

VIEW.map = () => {
  const width = Math.max(300, main.clientWidth - (innerWidth > 760 ? 44 : 28));
  main.innerHTML = '<div class="head"><h1>Skill map</h1><div class="legend">' + Object.entries(LABEL).map(([k, v]) => '<span><i class="' + k + '"></i>' + v + "</span>").join("") + "</div></div>" + tracks.filter((t) => track === "all" || track === t.id).map((t) => lane(t, width)).join("");
};
function lane(t, width) {
  const list = skills.filter((s) => s.track === t.id), cols = Math.max(...list.map((s) => s.level)), top = Math.min(...list.map((s) => s.row)), rows = Math.max(...list.map((s) => s.row)) - top + 1;
  const cw = Math.max(136, (width + 16) / cols), nw = cw - 16, rh = 78, nh = 64;
  const at = (s) => [(s.level - 1) * cw, (s.row - top) * rh];
  const paths = list.flatMap((s) => s.needs.filter((n) => byId.get(n).track === t.id).map((n) => {
    const [x1, y1] = at(byId.get(n)), [x2, y2] = at(s), a = x1 + nw, b = x2, m = b - 8;
    return '<path class="' + (st[n].state === "achieved" ? "done" : "") + '" d="M' + a + " " + (y1 + nh / 2) + (y1 === y2 ? "H" + b : "H" + m + "V" + (y2 + nh / 2) + "H" + b) + '"/>';
  }));
  return '<section class="lane t-' + t.id + '"><h2>' + t.name + '</h2><div class="graph"><div style="width:' + (cols * cw - 16) + "px;height:" + (rows * rh - 14) + 'px"><svg width="100%" height="100%" aria-hidden="true">' + paths.join("") + "</svg>" + list.map((s) => {
    const o = st[s.id], [x, y] = at(s);
    return '<button type="button" class="node ' + o.state + (s.id === chosen ? " sel" : "") + '" data-skill="' + s.id + '" aria-label="' + esc(s.name + ", " + LABEL[o.state] + (o.state === "active" ? ", " + pct(o.progress) : "") + ", standard " + core.standardText(s)) + '" style="left:' + x + "px;top:" + y + "px;width:" + nw + "px;--p:" + pct(o.progress) + '"><b>' + esc(s.name) + "</b><small>" + s.standard.sets + " × " + core.amount(s, s.standard.target) + (o.state === "active" ? ", " + pct(o.progress) : "") + "</small></button>";
  }).join("") + "</div></div></section>";
}

/* ---------- Skill detail ---------- */

function detail() {
  const s = byId.get(chosen), o = st[s.id], entries = core.history(state.log, s.id), rec = core.records([s], state.log)[0], next = core.nextTarget(s, state.log);
  const link = (id) => '<button type="button" data-skill="' + id + '">' + esc(byId.get(id).name) + (st[id].state === "achieved" ? " ✓" : "") + "</button>";
  const opens = skills.filter((x) => x.needs.includes(s.id));
  const edit = editing && state.log.find((e) => e.id === editing);
  $("#detail").className = "detail t-" + s.track;
  $("#detail").innerHTML = '<section><p class="state">' + LABEL[o.state] + (o.state === "active" ? ", " + pct(o.progress) + " of standard" : o.date ? " " + nice(o.date) : "") + "</p><h1>" + esc(s.name) + '</h1><dl class="facts"><dt>Standard</dt><dd>' + core.standardText(s) + "</dd><dt>Equipment</dt><dd>" + esc(s.equipment) + "</dd><dt>Works</dt><dd>" + esc(s.muscles) + "</dd>" + (rec ? "<dt>Best set</dt><dd>" + core.amount(s, rec.set) + ", " + nice(rec.setDate) + "</dd><dt>Sessions</dt><dd>" + rec.sessions + "</dd>" : "") + (o.state === "active" && open(s) ? "<dt>Estimate</dt><dd>" + ((t) => (/^\d/.test(t) ? "Standard by " + nice(t) : t))(core.forecastText(s, state.log, core.today())) + "</dd>" : "") + "</dl></section>" +
    (open(s) ? '<section><h2>' + (edit ? "Edit session" : "Next session") + "</h2>" + (edit ? "" : '<p class="target">' + next.sets.join(", ") + (s.standard.unit === "seconds" ? " s" : "") + '</p><p class="dim" style="margin-bottom:12px">' + esc(o.state === "achieved" && !entries.length ? "Keep it in your warm-up." : next.reason) + "</p>") +
      '<form class="form" id="logForm" novalidate><div class="two"><label>Date<input type="date" id="fDate" value="' + (edit ? edit.date : core.today()) + '" max="' + core.today() + '" required></label><label>' + (s.standard.unit === "seconds" ? "Seconds" : "Reps") + " per set" + '<input type="text" id="fSets" inputmode="text" autocomplete="off" placeholder="' + next.sets.join(", ") + '" value="' + (edit ? edit.sets.join(", ") : "") + '"></label></div><label>Note<input type="text" id="fNote" maxlength="300" autocomplete="off" value="' + esc(edit ? edit.note : "") + '"></label><p class="bad" id="fErr" role="alert" hidden></p><div class="line"><button class="btn primary">' + (edit ? "Save changes" : "Log session") + "</button>" + (edit ? '<button type="button" class="btn" data-act="cancel-edit">Cancel</button>' : '<button type="button" class="btn" data-act="mark">' + (state.achieved[s.id] ? "Undo achieved" : o.state === "achieved" ? "" : "Mark achieved") + "</button>") + "</div></form></section>"
      : '<section><h2>Track this skill</h2><p class="dim" style="margin-bottom:12px">The free preview logs the Push track. Pro adds pull, legs and core, with next-session targets for every skill.</p><button type="button" class="btn primary" data-act="unlock">Unlock Pro</button></section>') +
    "<section><h2>Form cues</h2><ul>" + s.cues.map((c) => "<li>" + esc(c) + "</li>").join("") + '</ul><h2 style="margin:14px 0 5px">Common fault</h2><p>' + esc(s.fault) + "</p></section>" +
    (s.needs.length || opens.length ? "<section>" + (s.needs.length ? '<h2>Needs first</h2><div class="links">' + s.needs.map(link).join("") + "</div>" : "") + (opens.length ? '<h2 style="' + (s.needs.length ? "margin-top:14px" : "") + '">Leads to</h2><div class="links">' + opens.map((x) => link(x.id)).join("") + "</div>" : "") + "</section>" : "");
  const mark = $('[data-act="mark"]'); if (mark && !mark.textContent) mark.remove();
  $("#logForm")?.addEventListener("submit", (e) => { e.preventDefault(); submitLog(s); });
}
function submitLog(s) {
  const sets = core.parseSets($("#fSets").value), date = $("#fDate").value, err = $("#fErr");
  const problem = !sets ? "Enter the sets as numbers, like 8, 7, 6." : !date || date > core.today() ? "Pick a date up to today." : "";
  err.hidden = !problem; err.textContent = problem;
  if (problem) { if (!sets) $("#fSets").focus(); return; }
  const note = $("#fNote").value.trim(), before = st[s.id].state;
  if (editing) { Object.assign(state.log.find((e) => e.id === editing), { sets, date, note }); editing = null; save(); render(); toast("Session updated"); return; }
  const fresh = own();
  add([{ skill: s.id, sets, date, note }]);
  toast(st[s.id].state === "achieved" && before !== "achieved" ? s.name + ": standard met" : fresh ? "Your own log is started" : "Session logged");
}
function add(entries) {
  const base = Date.now().toString(36);
  entries.forEach((e, i) => state.log.push({ id: base + i, note: "", ...e }));
  save(); render();
}

/* ---------- Session ---------- */

function buildPlan() {
  const pick = (plan.tracks || (unlocked() ? core.TRACKS : [FREE_TRACK])).filter((t) => unlocked() || t === FREE_TRACK);
  plan.tracks = pick;
  plan.items = core.planSession(skills, state.log, state.achieved, { tracks: pick, perTrack: plan.perTrack }).map((p) => ({ ...p, done: p.sets.map(() => false) }));
}
VIEW.session = () => {
  if (!plan.items) buildPlan();
  const done = plan.items.reduce((n, p) => n + p.done.filter(Boolean).length, 0), total = plan.items.reduce((n, p) => n + p.sets.length, 0);
  main.innerHTML = '<div class="head"><h1>Today\'s session</h1><div class="line">' + tracks.map((t) => '<label class="check"><input type="checkbox" data-plan="' + t.id + '"' + (plan.tracks.includes(t.id) ? " checked" : "") + ">" + t.name + "</label>").join("") + '<select id="per" aria-label="Exercises per track"><option value="1">1 per track</option><option value="2"' + (plan.perTrack === 2 ? " selected" : "") + ">2 per track</option></select></div></div>" +
    (plan.items.length ? plan.items.map((p, i) => { const s = byId.get(p.skill), u = s.standard.unit === "seconds" ? "seconds" : "reps"; return '<section class="block ex t-' + s.track + '"><div><h2><button type="button" class="btn quiet" style="padding:0;min-height:0;color:inherit;font-weight:inherit" data-skill="' + s.id + '">' + esc(s.name) + '</button></h2><p class="dim">Standard ' + core.standardText(s) + "</p></div><div class=\"sets\">" + p.sets.map((n, k) => '<div class="set' + (p.done[k] ? " done" : "") + '"><input type="number" min="1" max="3600" inputmode="numeric" data-i="' + i + '" data-k="' + k + '" value="' + n + '" aria-label="' + esc(s.name) + " set " + (k + 1) + " " + u + '"><button type="button" data-done="' + i + "," + k + '" aria-pressed="' + p.done[k] + '">' + (p.done[k] ? "Done" : u === "seconds" ? "s" : "Set " + (k + 1)) + "</button></div>").join("") + '</div><p class="dim">' + esc(p.reason) + "</p></section>"; }).join("") +
      '<div class="line"><button type="button" class="btn primary" data-act="log-plan"' + (done ? "" : " disabled") + ">Log " + (done ? plural(done, "finished set") : "finished sets") + '</button><span class="dim">' + done + " of " + total + " sets done. Marking a set starts the rest timer.</span></div>" : '<p class="empty">' + (plan.tracks.length ? "Nothing open in these tracks. Every skill here is achieved or still locked." : "Pick at least one track.") + "</p>") +
    (unlocked() ? "" : '<div style="margin-top:18px">' + lockRow("Plan pull, legs and core", "Pro builds full sessions from every track, with next targets, deload weeks and two exercises per track.") + "</div>");
  $("#per").addEventListener("change", (e) => { if (!unlocked() && e.target.value === "2") { pro.requirePro("Two exercises per track"); e.target.value = "1"; return; } plan.perTrack = Number(e.target.value); plan.items = null; VIEW.session(); });
};
main.addEventListener("input", (e) => { const { i, k } = e.target.dataset; if (i !== undefined) plan.items[i].sets[k] = Math.min(3600, Math.max(1, Math.round(Number(e.target.value)) || 1)); });
main.addEventListener("change", (e) => {
  const t = e.target.dataset.plan;
  if (t) {
    if (!unlocked() && t !== FREE_TRACK) { e.target.checked = false; pro.requirePro("Planning this track"); return; }
    plan.tracks = core.TRACKS.filter((x) => (x === t ? e.target.checked : plan.tracks.includes(x)));
    plan.items = null; VIEW.session();
  }
  if (e.target.id === "cSkill") { chartSkill = e.target.value; VIEW.progress(); }
});
function logPlan() {
  const list = plan.items.map((p) => ({ skill: p.skill, sets: p.sets.filter((_, k) => p.done[k]), date: core.today() })).filter((e) => e.sets.length);
  own(); plan.items = null; view = "log";
  add(list);
  toast(plural(list.length, "exercise") + " logged");
}

/* ---------- Progress ---------- */

function lineChart(s) {
  const list = core.history(state.log, s.id), w = Math.max(320, Math.min(760, main.clientWidth - 90)), h = 230, L = 42, R = 16, T = 16, B = 28;
  const xs = list.map((e) => core.toDay(e.date)), a = xs[0], b = Math.max(xs.at(-1), a + 1);
  const x = (d) => L + ((d - a) / (b - a)) * (w - L - R), y = (v) => T + (1 - v) * (h - T - B);
  const pts = list.map((e, i) => [x(xs[i]), y(core.completion(s, e.sets)), e]);
  return '<svg class="chart t-' + s.track + '" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + esc(s.name + ": percent of standard by session, from " + pct(core.completion(s, list[0].sets)) + " to " + pct(core.completion(s, list.at(-1).sets))) + '">' + [0, 0.25, 0.5, 0.75, 1].map((v) => '<line class="' + (v === 1 ? "goal" : "grid") + '" x1="' + L + '" x2="' + (w - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + pct(v) + "</text>").join("") +
    '<text x="' + L + '" y="' + (h - 6) + '">' + nice(list[0].date) + "</text>" + (list.length > 1 ? '<text x="' + (w - R) + '" y="' + (h - 6) + '" text-anchor="end">' + nice(list.at(-1).date) + "</text>" : "") + '<path class="plot" d="M' + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + '"/>' + pts.map((p) => '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4"><title>' + nice(p[2].date) + ": " + p[2].sets.join(", ") + "</title></circle>").join("") + "</svg>";
}
function weekChart(weeks) {
  const w = Math.max(320, Math.min(620, main.clientWidth * 0.56)), h = 220, L = 30, T = 12, B = 26, peak = Math.max(4, ...weeks.map((k) => core.TRACKS.reduce((n, t) => n + k[t], 0))), stepY = Math.max(5, Math.ceil(peak / 20) * 5), top = Math.ceil(peak / stepY) * stepY, bw = (w - L) / weeks.length;
  const y = (v) => T + (1 - v / top) * (h - T - B);
  let out = "";
  for (let v = 0; v <= top; v += stepY) out += '<line class="grid" x1="' + L + '" x2="' + w + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 7) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + "</text>";
  weeks.forEach((k, i) => {
    let base = 0;
    for (const t of core.TRACKS) { if (!k[t]) continue; out += '<g class="t-' + t + '"><rect x="' + (L + i * bw + bw * 0.16) + '" width="' + bw * 0.68 + '" y="' + y(base + k[t]) + '" height="' + (y(base) - y(base + k[t]) - 1) + '"><title>Week of ' + nice(k.week) + ": " + k[t] + " " + t + " sets</title></rect></g>"; base += k[t]; }
    if (weeks.length < 7 || i % 2 === 0) out += '<text x="' + (L + i * bw + bw / 2) + '" y="' + (h - 7) + '" text-anchor="middle">' + nice(k.week) + "</text>";
  });
  return '<svg class="chart" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="Sets per week by track. Latest week: ' + core.TRACKS.map((t) => weeks.at(-1)[t] + " " + t).join(", ") + '">' + out + '</svg><div class="keys">' + tracks.map((t) => '<span class="t-' + t.id + '">' + t.name + "</span>").join("") + "</div>";
}
VIEW.progress = () => {
  const recs = core.records(skills, state.log), logged = recs.map((r) => byId.get(r.skill)).filter(open);
  if (!recs.length) { main.innerHTML = '<div class="head"><h1>Progress</h1></div><p class="empty">Log a session and your charts start here.</p>'; return; }
  if (logged.length && !logged.some((s) => s.id === chartSkill)) chartSkill = logged[0].id;
  const s = byId.get(chartSkill), weeks = core.weekly(skills, state.log, core.today()), b = core.balance(skills, state.log, core.today());
  const verdict = b.ratio === null ? "Log both push and pull work to compare them." : b.ratio > 1.3 ? "Push is well ahead. Add pulling sets." : b.ratio < 0.75 ? "Pull is well ahead. Add pushing sets." : "Push and pull are in balance.";
  main.innerHTML = '<div class="head"><h1>Progress</h1><div class="line"><button type="button" class="btn" data-act="report">Save report</button></div></div>' +
    (logged.length ? '<section class="block"><div class="head"><h2>Percent of standard</h2><select id="cSkill" aria-label="Skill">' + logged.map((x) => '<option value="' + x.id + '"' + (x.id === chartSkill ? " selected" : "") + ">" + esc(x.name) + "</option>").join("") + "</select></div>" + lineChart(s) + '<p class="dim" style="margin-top:8px">Next: ' + core.nextTarget(s, state.log).sets.join(", ") + ". " + esc(core.nextTarget(s, state.log).reason) + "</p></section>" : "") +
    (unlocked() ? '<div class="pair"><section class="block"><h2>Sets per week</h2>' + weekChart(weeks) + '</section><section class="block"><h2>Push to pull, 28 days</h2><p class="big">' + b.push + " to " + b.pull + '</p><p class="dim">' + (b.ratio === null ? "" : "Ratio " + b.ratio + ". ") + verdict + '</p><h2 style="margin:20px 0 4px">Training days</h2><p class="big">' + weeks.at(-1).sessions + '</p><p class="dim">this week, ' + weeks.at(-2).sessions + ' last week</p></section></div><section class="block"><h2>Records</h2><div class="scroll"><table><thead><tr><th>Skill</th><th class="r">Best set</th><th>Reached</th><th class="r">Best total</th><th>Reached</th><th class="r">Sessions</th></tr></thead><tbody>' + recs.map((r) => { const x = byId.get(r.skill); return '<tr class="t-' + x.track + '"><td><span class="dot"></span>' + esc(x.name) + '</td><td class="r">' + core.amount(x, r.set) + "</td><td>" + nice(r.setDate) + '</td><td class="r">' + core.amount(x, r.total) + "</td><td>" + nice(r.totalDate) + '</td><td class="r">' + r.sessions + "</td></tr>"; }).join("") + "</tbody></table></div></section>"
      : lockRow("Weekly volume, balance and records", "Pro charts every track, compares push with pull, keeps a record table and saves a Markdown report."));
};

/* ---------- Log ---------- */

VIEW.log = () => {
  const list = [...state.log].filter((e) => track === "all" || byId.get(e.skill).track === track).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  main.innerHTML = '<div class="head"><h1>Training log</h1><div class="line"><button type="button" class="btn" data-act="csv">Export CSV</button><button type="button" class="btn" data-act="backup">Save backup</button><button type="button" class="btn" data-act="restore">Restore</button>' + (state.log.length && !isSample ? '<button type="button" class="btn" data-act="wipe">Delete all</button>' : "") + "</div></div>" +
    (list.length ? '<section class="block"><div class="scroll"><table><thead><tr><th>Date</th><th>Skill</th><th>Sets</th><th class="r">Standard</th><th>Note</th><th></th></tr></thead><tbody>' + list.slice(0, 400).map((e) => { const s = byId.get(e.skill); return '<tr class="t-' + s.track + '"><td>' + nice(e.date) + '</td><td><span class="dot"></span>' + esc(s.name) + "</td><td>" + e.sets.join(", ") + (s.standard.unit === "seconds" ? " s" : "") + '</td><td class="r">' + pct(core.completion(s, e.sets)) + '</td><td class="dim">' + esc(e.note) + "</td><td class=\"r\">" + (isSample ? "" : '<button type="button" class="btn small" data-edit="' + esc(e.id) + '">Edit</button> <button type="button" class="btn small" data-del="' + esc(e.id) + '" aria-label="Delete ' + esc(s.name) + " " + e.date + '">Delete</button>') + "</td></tr>"; }).join("") + "</tbody></table></div>" + (list.length > 400 ? '<p class="dim" style="margin-top:10px">Showing the latest 400 of ' + list.length + ". The CSV has them all.</p>" : "") + "</section>" : '<p class="empty">Nothing logged here yet. Pick a skill on the map and log its first session.</p>');
};

/* ---------- Timer ---------- */

const timer = { mode: "rest", length: 90, left: 90000, held: 0, running: false, from: 0, tick: 0 };
let audio;
function beep() {
  if (!$("#sound").checked) return;
  try { audio ||= new AudioContext(); for (const [i, f] of [660, 660, 880].entries()) { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * 0.22; o.frequency.value = f; g.gain.setValueAtTime(0.18, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.18); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.2); } } catch { /* no audio available */ }
}
const value = () => { const gone = timer.running ? Date.now() - timer.from : 0; return timer.mode === "rest" ? Math.max(0, timer.left - gone) : timer.held + gone; };
function paintClock() {
  const ms = value(), sec = timer.mode === "rest" ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  $("#clock").textContent = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  $("#clock").classList.toggle("done", timer.mode === "rest" && ms === 0);
  $("#clockBar i").style.width = (timer.mode === "rest" ? ms / (timer.length * 10) : 0) + "%";
  if (timer.mode === "rest" && timer.running && ms === 0) { stopTimer(); timer.left = 0; beep(); toast("Rest is over"); paintTimer(); }
}
function stopTimer() { const v = value(); timer.running = false; clearInterval(timer.tick); if (timer.mode === "rest") timer.left = v; else timer.held = v; }
function startTimer() { if (timer.mode === "rest" && timer.left <= 0) timer.left = timer.length * 1000; try { audio ||= new AudioContext(); audio.resume(); } catch { /* no audio available */ } timer.from = Date.now(); timer.running = true; clearInterval(timer.tick); timer.tick = setInterval(paintClock, 200); }
function resetTimer() { stopTimer(); timer.left = timer.length * 1000; timer.held = 0; paintTimer(); }
function toggleTimer() { if (timer.running) stopTimer(); else startTimer(); paintTimer(); }
function rest(seconds = timer.length) { stopTimer(); timer.mode = "rest"; timer.length = seconds; timer.left = seconds * 1000; startTimer(); paintTimer(); }
function paintTimer() {
  $("#timerMode").innerHTML = [["rest", "Rest"], ["hold", "Hold"]].map(([id, label]) => '<button type="button" data-timer="' + id + '" class="' + (timer.mode === id ? "on" : "") + '" aria-pressed="' + (timer.mode === id) + '">' + label + "</button>").join("");
  $("#presets").innerHTML = timer.mode === "rest" ? [60, 90, 120, 180].map((n) => '<button type="button" class="btn small" data-rest="' + n + '">' + Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0") + "</button>").join("") : timer.held >= 1000 && !timer.running ? '<button type="button" class="btn small" data-act="use-hold">Add ' + Math.floor(timer.held / 1000) + " s to the log form</button>" : '<span class="dim">Time a plank, hang or lever</span>';
  $("#clockBar").hidden = timer.mode !== "rest";
  $("#timerGo").textContent = timer.running ? (timer.mode === "rest" ? "Pause" : "Stop") : "Start";
  paintClock();
}
$("#timerGo").addEventListener("click", toggleTimer);
$("#timerReset").addEventListener("click", resetTimer);

/* ---------- Actions ---------- */

const stamp = () => core.today();
function choose(id) { chosen = id; editing = null; if (view === "map") { for (const n of document.querySelectorAll(".node")) n.classList.toggle("sel", n.dataset.skill === id); } detail(); }
const ACT = {
  unlock: () => pro.open(),
  own: () => { own(); save(); plan.items = null; render(); toast("Empty log ready. Mark the skills you already have as achieved."); },
  mark: () => { own(); if (state.achieved[chosen]) delete state.achieved[chosen]; else state.achieved[chosen] = core.today(); plan.items = null; save(); render(); },
  "cancel-edit": () => { editing = null; detail(); },
  "log-plan": logPlan,
  report: () => need("Progress reports", () => download("calisthenics-report-" + stamp() + ".md", core.report(skills, state, core.today()), "text/markdown")),
  csv: () => need("CSV export", () => download("calisthenics-log-" + stamp() + ".csv", core.toCsv(skills, state.log), "text/csv")),
  backup: () => download("calisthenics-backup-" + stamp() + ".json", JSON.stringify(core.toBackup(state), null, 1), "application/json"),
  restore: () => $("#file").click(),
  wipe: () => { if (confirm("Delete all " + state.log.length + " sessions and achieved skills? Save a backup first if you may want them again.")) { state = { log: [], achieved: {} }; plan.items = null; save(); render(); } },
  "use-hold": () => { const f = $("#fSets"); if (!f) { pro.requirePro("Logging this skill"); return; } f.value = (f.value.trim() ? f.value.trim().replace(/,$/, "") + ", " : "") + Math.floor(timer.held / 1000); resetTimer(); f.focus(); },
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.act) ACT[d.act]();
  else if (d.view) { view = d.view; render(); main.scrollTop = 0; }
  else if (d.track) { track = d.track; if (view !== "map" && view !== "log") view = "map"; render(); }
  else if (d.skill) { choose(d.skill); if (innerWidth <= 760) $("#detail").scrollIntoView({ block: "start" }); }
  else if (d.done) { const [i, k] = d.done.split(","); const p = plan.items[i]; p.done[k] = !p.done[k]; if (p.done[k]) rest(); VIEW.session(); $('[data-done="' + d.done + '"]').focus(); }
  else if (d.edit) { const x = state.log.find((q) => q.id === d.edit); if (!open(byId.get(x.skill))) { pro.requirePro("Editing this track"); return; } chosen = x.skill; editing = d.edit; detail(); $("#fSets").focus(); }
  else if (d.del) { state.log = state.log.filter((x) => x.id !== d.del); if (editing === d.del) editing = null; plan.items = null; save(); render(); toast("Session deleted"); }
  else if (d.rest) rest(Number(d.rest));
  else if (d.timer) { if (d.timer === "hold" && !pro.requirePro("The hold stopwatch")) return; stopTimer(); timer.mode = d.timer; resetTimer(); }
});
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector("dialog[open]") || e.target.closest?.(".cfp-overlay")) return;
  const k = e.key.toLowerCase();
  if (/^[1-4]$/.test(k)) { view = VIEWS[k - 1][0]; render(); }
  else if (k === "l" && $("#fSets")) { e.preventDefault(); $("#fSets").focus(); }
  else if (k === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); toggleTimer(); }
  else if (k === "r") resetTimer();
  else if (k === "[" || k === "]") { const i = skills.findIndex((s) => s.id === chosen); choose(skills[(i + (k === "]" ? 1 : -1) + skills.length) % skills.length].id); }
  else if (k === "?") $("#help").showModal();
});
$("#file").addEventListener("change", async (e) => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  try {
    const next = core.fromBackup(JSON.parse(await file.text()), skills);
    if (!isSample && state.log.length && !confirm("Replace your current log of " + plural(state.log.length, "session") + " with this backup of " + next.log.length + "?")) return;
    state = next; plan.items = null; editing = null; save(); render(); toast(plural(next.log.length, "session") + " restored");
  } catch (x) { toast(x instanceof SyntaxError ? "That file is not valid JSON." : x.message); }
});

/* ---------- Start ---------- */

const root = document.documentElement;
const themeLabel = () => { $("#themeBtn").textContent = root.dataset.theme === "dark" ? "Light theme" : "Dark theme"; $('meta[name="theme-color"]').content = root.dataset.theme === "dark" ? "#191d1a" : "#ffffff"; };
$("#themeBtn").addEventListener("click", () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; try { localStorage.setItem("cpl.theme", root.dataset.theme); } catch { /* storage is off */ } themeLabel(); });
$("#helpBtn").addEventListener("click", () => $("#help").showModal());
themeLabel(); paintTimer();

const load = async (f) => (await fetch(f)).json();
[{ skills, tracks }, sample] = await Promise.all([load("data/skills.json"), load("data/sample-log.json")]);
byId = new Map(skills.map((s) => [s.id, s]));
try { const saved = JSON.parse(localStorage.getItem(STORE)); if (saved) { state = core.fromBackup({ app: "calisthenics-progress-lab", ...saved }, skills); isSample = false; } } catch { toast("The saved log could not be read, so the sample is showing."); }
if (isSample) state = core.sampleState(sample, core.today());
render();
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; if (view === "map" || view === "progress") VIEW[view](); } });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
