// Made by Farbod Yekta.
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, Vibration, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as core from "./src/core";
import type { Entry, Skill, SkillState, Track } from "./src/core";
import { usePro } from "./src/pro";
import data from "./data/skills.json";

const skills = data.skills as Skill[];
const byId = new Map(skills.map((x) => [x.id, x]));
const STORE = "cpl.state";
const FREE_TRACK: Track = "push";
const LABEL: Record<SkillState, string> = { achieved: "Achieved", active: "In progress", ready: "Ready to start", locked: "Locked" };
const COLOR: Record<Track, string> = { push: "#2464a4", pull: "#b0481f", legs: "#2f7a4b", core: "#7a4a9c" };
interface Saved { log: Entry[]; achieved: Record<string, string> }

function RestTimer() {
  const [end, setEnd] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => { setNow(Date.now()); if (Date.now() >= end) { setEnd(0); Vibration.vibrate(500); } }, 250);
    return () => clearInterval(id);
  }, [end]);
  return (
    <View style={s.timer}>
      <Text style={s.clock} accessibilityRole="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</Text>
      {[60, 90, 180].map((n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={"Rest " + n + " seconds"} style={s.button} onPress={() => { setNow(Date.now()); setEnd(Date.now() + n * 1000); }}><Text style={s.text}>{Math.floor(n / 60)}:{String(n % 60).padStart(2, "0")}</Text></Pressable>)}
      {end > 0 && <Pressable accessibilityRole="button" style={s.button} onPress={() => setEnd(0)}><Text style={s.text}>Stop</Text></Pressable>}
    </View>
  );
}

export default function App() {
  const pro = usePro();
  const [saved, setSaved] = useState<Saved>({ log: [], achieved: {} });
  const [track, setTrack] = useState<Track>("push");
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    AsyncStorage.getItem(STORE).then((raw) => { if (raw) setSaved(core.fromBackup({ app: "calisthenics-progress-lab", ...JSON.parse(raw) }, skills)); }).catch(() => setMessage("The saved log could not be read."));
  }, []);
  const keep = (next: Saved) => { setSaved(next); AsyncStorage.setItem(STORE, JSON.stringify(next)).catch(() => setMessage("This device did not save the log.")); };

  const status = useMemo(() => core.states(skills, saved.log, saved.achieved), [saved]);
  const plan = useMemo(() => core.planSession(skills, saved.log, saved.achieved, { tracks: pro.unlocked ? undefined : [FREE_TRACK] }), [saved, pro.unlocked]);
  const skill = openId ? byId.get(openId) : undefined;
  const show = (id: string) => { const x = byId.get(id); if (x) setTrack(x.track); setOpenId(id); setText(""); setMessage(""); };
  const allowed = (x: Skill) => x.track === FREE_TRACK || pro.need("Logging the " + x.track + " track");

  const log = (x: Skill) => {
    if (!allowed(x)) return;
    const sets = core.parseSets(text);
    if (!sets) { setMessage("Enter the sets as numbers, like 8, 7, 6."); return; }
    keep({ ...saved, log: [...saved.log, { id: Date.now().toString(36), date: core.today(), skill: x.id, sets, note: "" }] });
    setText(""); setMessage("Session logged.");
  };
  const mark = (x: Skill) => {
    if (!allowed(x)) return;
    const achieved = { ...saved.achieved };
    if (achieved[x.id]) delete achieved[x.id]; else achieved[x.id] = core.today();
    keep({ ...saved, achieved });
  };

  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="light" />
      <View style={s.top}>
        <Text style={s.h1}>Calisthenics Progression Lab</Text>
        <Pressable accessibilityRole="button" style={s.proButton} onPress={pro.open}><Text style={s.proText}>{pro.unlocked ? "Pro" : "Unlock Pro"}</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {skill ? (
          <>
            <Pressable accessibilityRole="button" style={s.back} onPress={() => { setOpenId(null); setMessage(""); }}><Text style={s.text}>‹ All skills</Text></Pressable>
            <Text style={[s.state, { color: COLOR[skill.track] }]}>{LABEL[status[skill.id].state]}{status[skill.id].state === "active" ? ", " + Math.round(status[skill.id].progress * 100) + "% of standard" : ""}</Text>
            <Text style={s.title}>{skill.name}</Text>
            <Text style={s.text}>Standard {core.standardText(skill)}</Text>
            <Text style={s.dim}>{skill.equipment}. {skill.muscles}.</Text>
            {status[skill.id].state === "active" && <Text style={s.dim}>Estimate: {core.forecastText(skill, saved.log, core.today())}</Text>}
            <Text style={s.h2}>Next session</Text>
            <Text style={s.target}>{core.nextTarget(skill, saved.log).sets.join(", ")}{skill.standard.unit === "seconds" ? " s" : ""}</Text>
            <Text style={s.dim}>{core.nextTarget(skill, saved.log).reason}</Text>
            <TextInput accessibilityLabel={skill.standard.unit === "seconds" ? "Seconds per set" : "Reps per set"} style={s.input} placeholder={core.nextTarget(skill, saved.log).sets.join(", ")} placeholderTextColor="#5a655c" value={text} onChangeText={setText} />
            {message !== "" && <Text style={s.text} accessibilityLiveRegion="polite">{message}</Text>}
            <View style={s.row}>
              <Pressable accessibilityRole="button" style={[s.button, s.primary]} onPress={() => log(skill)}><Text style={s.primaryText}>Log session</Text></Pressable>
              <Pressable accessibilityRole="button" style={s.button} onPress={() => mark(skill)}><Text style={s.text}>{saved.achieved[skill.id] ? "Undo achieved" : "Mark achieved"}</Text></Pressable>
            </View>
            <Text style={s.h2}>Form cues</Text>
            {skill.cues.map((c) => <Text key={c} style={s.text}>• {c}</Text>)}
            <Text style={s.h2}>Common fault</Text>
            <Text style={s.text}>{skill.fault}</Text>
            {skill.needs.length > 0 && <Text style={s.h2}>Needs first</Text>}
            {skill.needs.map((n) => <Pressable key={n} accessibilityRole="button" style={s.back} onPress={() => show(n)}><Text style={s.text}>{byId.get(n)?.name}{status[n].state === "achieved" ? " ✓" : ""}</Text></Pressable>)}
            {core.history(saved.log, skill.id).length > 0 && <Text style={s.h2}>History</Text>}
            {core.history(saved.log, skill.id).slice(-10).reverse().map((e) => <View key={e.id} style={s.entry}><Text style={[s.text, s.flex]}>{e.date}</Text><Text style={s.text}>{e.sets.join(", ")}</Text><Pressable accessibilityRole="button" accessibilityLabel={"Delete session from " + e.date} style={s.remove} onPress={() => keep({ ...saved, log: saved.log.filter((x) => x.id !== e.id) })}><Text style={s.text}>×</Text></Pressable></View>)}
          </>
        ) : (
          <>
            <Text style={[s.h2, s.first]}>Today</Text>
            {plan.map((p) => { const x = byId.get(p.skill) as Skill; return <Pressable key={p.skill} accessibilityRole="button" style={[s.plan, { borderLeftColor: COLOR[x.track] }]} onPress={() => show(p.skill)}><Text style={[s.text, s.strong]}>{x.name}</Text><Text style={s.text}>{p.sets.join(", ")}{x.standard.unit === "seconds" ? " s" : ""}</Text></Pressable>; })}
            {!pro.unlocked && <Pressable accessibilityRole="button" style={s.button} onPress={() => pro.need("Planning pull, legs and core")}><Text style={s.text}>Add pull, legs and core with Pro</Text></Pressable>}
            <Text style={s.h2}>Skills</Text>
            <View style={s.tabs} accessibilityRole="tablist">{data.tracks.map((t) => { const id = t.id as Track; return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: track === id }} style={[s.tab, track === id && { backgroundColor: COLOR[id], borderColor: COLOR[id] }]} onPress={() => setTrack(id)}><Text style={[s.text, track === id && s.onColor]}>{t.name}</Text></Pressable>; })}</View>
            {skills.filter((x) => x.track === track).sort((a, b) => a.level - b.level).map((x) => {
              const o = status[x.id];
              return (
                <Pressable key={x.id} accessibilityRole="button" style={[s.skill, o.state === "locked" && s.locked]} onPress={() => show(x.id)}>
                  <View style={s.flex}><Text style={[s.text, s.strong]}>{x.name}</Text><Text style={s.dim}>{core.standardText(x)}</Text>{o.state === "active" && <View style={s.bar}><View style={{ height: 5, width: ((o.progress * 100).toFixed(0) + "%") as `${number}%`, backgroundColor: COLOR[x.track] }} /></View>}</View>
                  <Text style={[s.dim, o.state === "achieved" && { color: COLOR[x.track], fontWeight: "700" }]}>{LABEL[o.state]}</Text>
                </Pressable>
              );
            })}
            <Text style={[s.dim, s.foot]}>General training information, not medical advice.</Text>
          </>
        )}
      </ScrollView>
      <RestTimer />
      {pro.sheet}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f4f5f2" },
  flex: { flex: 1 },
  top: { backgroundColor: "#1b211c", paddingHorizontal: 16, paddingTop: 28, paddingBottom: 12, gap: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  h1: { color: "#fff", fontSize: 18, fontWeight: "700", flexShrink: 1 },
  proButton: { minHeight: 40, justifyContent: "center", paddingHorizontal: 14, borderRadius: 6, borderWidth: 1, borderColor: "#fff" },
  proText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  content: { padding: 16, paddingBottom: 32 },
  first: { marginTop: 0 },
  h2: { fontSize: 17, fontWeight: "700", color: "#1b211c", marginTop: 22, marginBottom: 8 },
  title: { fontSize: 27, fontWeight: "700", color: "#1b211c", marginBottom: 4 },
  state: { fontSize: 15, fontWeight: "700" },
  text: { fontSize: 16, lineHeight: 23, color: "#1b211c" },
  strong: { fontWeight: "600" },
  onColor: { color: "#fff", fontWeight: "700" },
  dim: { fontSize: 14, lineHeight: 20, color: "#5a655c" },
  target: { fontSize: 28, fontWeight: "700", color: "#1b211c" },
  input: { minHeight: 48, borderWidth: 1, borderColor: "#9aa396", borderRadius: 6, backgroundColor: "#fff", paddingHorizontal: 12, fontSize: 17, color: "#1b211c", marginVertical: 10 },
  row: { flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" },
  button: { minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 14, borderRadius: 6, borderWidth: 1, borderColor: "#9aa396", backgroundColor: "#fff" },
  primary: { backgroundColor: "#1b211c", borderColor: "#1b211c" },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  back: { minHeight: 44, justifyContent: "center" },
  plan: { flexDirection: "row", justifyContent: "space-between", gap: 12, backgroundColor: "#fff", borderLeftWidth: 5, borderRadius: 4, padding: 14, marginBottom: 8 },
  tabs: { flexDirection: "row", gap: 6, marginBottom: 6 },
  tab: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#9aa396", borderRadius: 6 },
  skill: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: "#d9ddd4" },
  locked: { opacity: 0.72 },
  bar: { height: 5, backgroundColor: "#d9ddd4", marginTop: 6 },
  entry: { flexDirection: "row", alignItems: "center", gap: 14, borderBottomWidth: 1, borderColor: "#d9ddd4" },
  remove: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  foot: { marginTop: 20 },
  timer: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderTopWidth: 1, borderColor: "#d9ddd4", backgroundColor: "#fff" },
  clock: { fontSize: 27, fontWeight: "700", color: "#1b211c", minWidth: 74, fontVariant: ["tabular-nums"] },
});
