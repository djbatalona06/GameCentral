import { COMPANION_BY_ID, STARTERS } from "../data/companions";
import { ITEM_ORDER, STATION_ORDER, BIOME_ORDER } from "../data/world";
import { newOwned, type OwnedCompanion } from "./progression";
import type { StationState } from "./idle";
import type { BiomeId, ItemId, StationId } from "./types";

// The save file: everything needed to rebuild a game. Stored in IndexedDB as plain JSON.
// `version` lets older saves be upgraded when the format changes (see migrate()).

export const SAVE_VERSION = 1;

export interface SaveData {
  version: number;
  seed: number;
  createdAt: number;
  lastSeen: number;
  playSeconds: number;
  inventory: Record<ItemId, number>;
  owned: Record<string, OwnedCompanion>;
  party: string[];
  /** 0 = the explorer, 1..3 = party slot. */
  active: number;
  hero: { level: number; xp: number; x: number; z: number };
  stations: Record<StationId, StationState>;
  idleCarry: Record<string, number>;
  shrinesFound: string[];
  loreFound: string[];
  defeats: Record<BiomeId, number>;
  summons: number;
  tutorialDone: boolean;
}

export function newSave(now: number, seed = 20261216): SaveData {
  const owned: Record<string, OwnedCompanion> = {};
  for (const id of STARTERS) owned[id] = newOwned();
  return {
    version: SAVE_VERSION,
    seed,
    createdAt: now,
    lastSeen: now,
    playSeconds: 0,
    inventory: Object.fromEntries(ITEM_ORDER.map((k) => [k, 0])) as Record<ItemId, number>,
    owned,
    party: [...STARTERS],
    active: 0,
    hero: { level: 1, xp: 0, x: 0, z: -5 },
    stations: Object.fromEntries(STATION_ORDER.map((k) => [k, { level: 1, assigned: [] }])) as unknown as Record<StationId, StationState>,
    idleCarry: {},
    shrinesFound: [],
    loreFound: [],
    defeats: Object.fromEntries(BIOME_ORDER.map((b) => [b, 0])) as Record<BiomeId, number>,
    summons: 0,
    tutorialDone: false,
  };
}

const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/**
 * Turn anything read from storage (or an imported file) into a valid save. Unknown companions,
 * missing fields and out-of-range numbers are repaired rather than trusted.
 */
export function migrate(raw: unknown, now: number): SaveData {
  const base = newSave(now);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<SaveData>;
  if (typeof r.version !== "number" || r.version > SAVE_VERSION) return base;
  // (Future formats upgrade here: if (r.version === 1) { ...; r.version = 2; })

  const s: SaveData = { ...base };
  s.seed = num(r.seed, base.seed);
  s.createdAt = num(r.createdAt, now);
  s.lastSeen = num(r.lastSeen, now);
  s.playSeconds = num(r.playSeconds, 0, 0);
  for (const k of ITEM_ORDER) s.inventory[k] = Math.floor(num(r.inventory?.[k], 0, 0, 1e9));
  s.owned = {};
  for (const [id, o] of Object.entries(r.owned ?? {})) {
    if (!COMPANION_BY_ID[id] || COMPANION_BY_ID[id].status !== "playable") continue;
    s.owned[id] = {
      level: Math.floor(num(o?.level, 1, 1, 30)),
      xp: num(o?.xp, 0, 0),
      bond: Math.floor(num(o?.bond, 0, 0, 5)),
      bondXp: num(o?.bondXp, 0, 0),
      mastery: Math.floor(num(o?.mastery, 0, 0, 5)),
      masteryXp: num(o?.masteryXp, 0, 0),
    };
  }
  for (const id of STARTERS) s.owned[id] ??= newOwned();
  const assigned = new Set<string>();
  for (const k of STATION_ORDER) {
    const st = r.stations?.[k];
    const list = (Array.isArray(st?.assigned) ? st.assigned : []).filter((id) => s.owned[id] && !assigned.has(id));
    list.forEach((id) => assigned.add(id));
    s.stations[k] = { level: Math.floor(num(st?.level, 1, 1, 5)), assigned: list };
  }
  s.party = (Array.isArray(r.party) ? r.party : []).filter((id) => s.owned[id] && !assigned.has(id)).slice(0, 3);
  s.active = Math.floor(num(r.active, 0, 0, s.party.length));
  s.hero = {
    level: Math.floor(num(r.hero?.level, 1, 1, 30)),
    xp: num(r.hero?.xp, 0, 0),
    x: num(r.hero?.x, 0, -150, 150),
    z: num(r.hero?.z, 4, -150, 150),
  };
  s.idleCarry = {};
  for (const [k, v] of Object.entries(r.idleCarry ?? {})) s.idleCarry[k] = num(v, 0, 0, 1);
  s.shrinesFound = Array.isArray(r.shrinesFound) ? r.shrinesFound.filter((x) => typeof x === "string") : [];
  s.loreFound = Array.isArray(r.loreFound) ? r.loreFound.filter((x) => typeof x === "string") : [];
  for (const b of BIOME_ORDER) s.defeats[b] = Math.floor(num(r.defeats?.[b], 0, 0));
  s.summons = Math.floor(num(r.summons, 0, 0));
  s.tutorialDone = r.tutorialDone === true;
  return s;
}
