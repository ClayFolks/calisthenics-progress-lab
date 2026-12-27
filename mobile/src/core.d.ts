// Made by Farbod Yekta.
export type Track = "push" | "pull" | "legs" | "core";
export type SkillState = "achieved" | "active" | "ready" | "locked";
export interface Skill { id: string; name: string; track: Track; level: number; needs: string[]; standard: { sets: number; target: number; unit: string }; perSide?: boolean; equipment: string; muscles: string; cues: string[]; fault: string }
export interface Entry { id: string; date: string; skill: string; sets: number[]; note: string }
export interface Status { state: SkillState; progress: number; date: string | null; sessions: number; implied: boolean }
export interface Target { kind: "start" | "build" | "deload" | "advance"; sets: number[]; reason: string }
export function today(now?: Date): string;
export function history(log: Entry[], id: string): Entry[];
export function states(skills: Skill[], log: Entry[], achieved: Record<string, string>): Record<string, Status>;
export function nextTarget(skill: Skill, log: Entry[]): Target;
export function forecastText(skill: Skill, log: Entry[], date: string): string;
export function planSession(skills: Skill[], log: Entry[], achieved: Record<string, string>, options?: { tracks?: Track[]; perTrack?: number }): (Target & { skill: string })[];
export function parseSets(text: string): number[] | null;
export function standardText(skill: Skill): string;
export function fromBackup(data: unknown, skills: Skill[]): { log: Entry[]; achieved: Record<string, string> };
