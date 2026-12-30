// Saved games. Everything stays on the player's own device in IndexedDB.
// Each slot keeps its last good copy too, so a half-written or damaged save never loses the whole game.
import type { Checkpoint } from "./sim/sim";
import { T, UPGRADES, type UpgradeId, type Upgrades } from "./sim/tuning";
import { levelIds } from "./levels";

export const VERSION = 2;
export interface Challenge { unseen: boolean; gentle: boolean; quick: boolean; letters: string[]; best: number }
export interface SaveGame {
  schemaVersion: number; slotId: number; createdAt: number; updatedAt: number; playtimeSec: number;
  campaign: { currentMissionId: string; missionsCompleted: string[]; checkpoint: { missionId: string; state: Checkpoint } | null; city: Checkpoint | null };
  progression: { currency: number; upgrades: Upgrades };
  stats: { takedowns: number; detections: number };
  challenges: Record<string, Challenge>;
}
export interface Settings {
  music: number; sound: number; rain: number; lessRain: boolean; bigText: boolean; buzz: boolean;
  difficulty: number; runToggle: boolean; mirror: boolean; size: number; opacity: number; deadZone: number; seenInstall: boolean; lastSlot: number;
}
export const DEFAULTS: Settings = {
  music: 0.6, sound: 0.8, rain: 0.6, lessRain: false, bigText: false, buzz: true,
  difficulty: 1, runToggle: false, mirror: false, size: 1, opacity: 0.8, deadZone: 0.14, seenInstall: false, lastSlot: 0,
};

const now = () => Math.floor(Date.now() / 1000);
export const newSave = (slotId: number): SaveGame => ({
  schemaVersion: VERSION, slotId, createdAt: now(), updatedAt: now(), playtimeSec: 0,
  campaign: { currentMissionId: levelIds[0], missionsCompleted: [], checkpoint: null, city: null },
  progression: { currency: 0, upgrades: {} }, stats: { takedowns: 0, detections: 0 }, challenges: {},
});

// ---- Checking: saves can come from an old version or a pasted code, so nothing in them is trusted.
const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const words = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === "string" && s.length < 40))].slice(0, 40) : []);

/** Steps that turn an old save into the next version. Index 0 turns version 1 into version 2, and so on. */
const MIGRATIONS: ((s: Record<string, unknown>) => Record<string, unknown>)[] = [
  (s) => ({ ...s, campaign: { ...obj(s.campaign), city: null } }), // version 2 added the open city
];

/** Where someone was, and what they had done. Null if the position makes no sense. */
function checkpoint(raw: unknown): Checkpoint | null {
  const q = obj(raw), qs = obj(q.stats), jobs = words(q.jobs);
  if (![q.x, q.y, q.z].every((n) => typeof n === "number" && Number.isFinite(n) && n >= -1 && n <= 200)) return null;
  return {
    x: q.x as number, y: q.y as number, z: q.z as number, time: num(q.time, 0, 360000, 0), lures: Math.floor(num(q.lures, 0, T.hp + 1, 0)), done: words(q.done), letters: words(q.letters),
    downed: Array.isArray(q.downed) ? q.downed.filter((n): n is number => Number.isInteger(n)).slice(0, 40) : [], ...(jobs.length ? { jobs } : {}),
    stats: { detections: Math.floor(num(qs.detections, 0, 999, 0)), takedowns: Math.floor(num(qs.takedowns, 0, 999, 0)) },
  };
}

export function checked(raw: unknown, slotId: number): SaveGame {
  let s = obj(raw);
  const v = s.schemaVersion;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw new Error("That is not a Low Ceiling save.");
  if (v > VERSION) throw new Error("That save is from a newer version of the game. Update first, then try again.");
  for (let i = v; i < VERSION; i++) s = MIGRATIONS[i - 1](s);
  const c = obj(s.campaign), p = obj(s.progression), st = obj(s.stats), ch = obj(s.challenges), up = obj(p.upgrades), cp = obj(c.checkpoint), state = checkpoint(cp.state);
  const done = words(c.missionsCompleted).filter((id) => levelIds.includes(id));
  const open = (id: unknown): id is string => typeof id === "string" && levelIds.includes(id) && levelIds.slice(0, levelIds.indexOf(id)).every((k) => done.includes(k));
  const upgrades: Upgrades = {};
  for (const id of Object.keys(UPGRADES) as UpgradeId[]) { const n = Math.floor(num(up[id], 0, UPGRADES[id].max, 0)); if (n) upgrades[id] = n; }
  const challenges: SaveGame["challenges"] = {};
  for (const id of levelIds) if (ch[id]) { const k = obj(ch[id]); challenges[id] = { unseen: k.unseen === true, gentle: k.gentle === true, quick: k.quick === true, letters: words(k.letters), best: num(k.best, 0, 36000, 0) }; }
  return {
    schemaVersion: VERSION, slotId, createdAt: num(s.createdAt, 0, 1e11, now()), updatedAt: num(s.updatedAt, 0, 1e11, now()), playtimeSec: num(s.playtimeSec, 0, 1e9, 0),
    campaign: {
      currentMissionId: open(c.currentMissionId) ? c.currentMissionId : levelIds.find((id) => !done.includes(id)) ?? levelIds[0], missionsCompleted: done,
      checkpoint: open(cp.missionId) && state ? { missionId: cp.missionId, state } : null,
      city: done.length ? checkpoint(c.city) : null, // the city opens after the first mission
    },
    progression: { currency: Math.floor(num(p.currency, 0, 999, 0)), upgrades },
    stats: { takedowns: Math.floor(num(st.takedowns, 0, 1e6, 0)), detections: Math.floor(num(st.detections, 0, 1e6, 0)) },
    challenges,
  };
}

export function checkedSettings(raw: unknown): Settings {
  const s = obj(raw), out = { ...DEFAULTS } as Record<string, unknown>;
  const range: Record<string, [number, number]> = { music: [0, 1], sound: [0, 1], rain: [0, 1], difficulty: [0.5, 1.5], size: [0.8, 1.4], opacity: [0.3, 1], deadZone: [0.1, 0.18], lastSlot: [0, 3] };
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) { const d = DEFAULTS[k]; if (typeof d === "boolean") out[k] = typeof s[k] === "boolean" ? s[k] : d; else out[k] = num(s[k], ...range[k], d); }
  return out as unknown as Settings;
}

// ---- Save codes: text a player can copy to another phone.
/** A short fingerprint that catches typing mistakes and damaged saves. It is not a lock against cheating. */
export function sum(text: string) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); }
export const toCode = (s: SaveGame) => { const j = JSON.stringify(s); return `LC1.${sum(j)}.${btoa(String.fromCharCode(...new TextEncoder().encode(j)))}`; };
export function fromCode(code: string, slotId: number): SaveGame {
  const [tag, mark, body] = code.replace(/\s/g, "").split(".");
  if (tag !== "LC1" || !body || code.length > 60000) throw new Error("That does not look like a save code.");
  let text = "";
  try { text = new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))); } catch { /* reported just below */ }
  if (!text || sum(text) !== mark) throw new Error("Part of that code is missing. Copy the whole thing and try again.");
  return checked(JSON.parse(text), slotId);
}

// ---- Storage
let db: Promise<IDBDatabase | null> | null = null;
const memory = new Map<string, unknown>(); // used when the browser blocks storage, so the game still runs
export let blocked = false;
const open = () => (db ??= new Promise((ok) => {
  const fail = () => { blocked = true; ok(null); };
  try {
    const r = indexedDB.open("low-ceiling", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result);
    r.onerror = fail;
  } catch { fail(); }
}));
async function get(key: string): Promise<unknown> {
  const d = await open();
  if (!d) return memory.get(key);
  return new Promise((ok) => { const r = d.transaction("kv").objectStore("kv").get(key); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); });
}
/** One transaction: either every line is saved or none is. */
async function put(rows: [string, unknown][]): Promise<void> {
  const d = await open();
  if (!d) { for (const [k, v] of rows) memory.set(k, v); return; }
  return new Promise((ok, no) => {
    const t = d.transaction("kv", "readwrite"), s = t.objectStore("kv");
    for (const [k, v] of rows) if (v === undefined) s.delete(k); else s.put(v, k);
    t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
  });
}

const read = (row: unknown, slot: number): SaveGame | null => {
  const r = obj(row);
  if (typeof r.data !== "string" || sum(r.data) !== r.sum) return null;
  try { return checked(JSON.parse(r.data), slot); } catch { return null; }
};
export const loadSlot = async (n: number) => read(await get(`slot${n}`), n) ?? read(await get(`slot${n}.last`), n);
export async function storeSlot(s: SaveGame) {
  s.updatedAt = now();
  const data = JSON.stringify(s), key = `slot${s.slotId}`, old = await get(key);
  await put([[key, { data, sum: sum(data) }], ...(read(old, s.slotId) ? [[`${key}.last`, old] as [string, unknown]] : [])]);
}
export const clearSlot = (n: number) => put([[`slot${n}`, undefined], [`slot${n}.last`, undefined]]);
/** The first time, a phone set to "reduce motion" starts with less rain and no shaking. */
export const loadSettings = async () => checkedSettings((await get("settings")) ?? { lessRain: !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches });
export const storeSettings = (s: Settings) => put([["settings", { ...s }]]);
