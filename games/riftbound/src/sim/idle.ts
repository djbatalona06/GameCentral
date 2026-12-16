import { COMPANION_BY_ID } from "../data/companions";
import { OFFLINE_CAP_HOURS, STATIONS, BIOMES, BIOME_ORDER } from "../data/world";
import type { BiomeId, ItemId, StationId } from "./types";

// Idle production. The same function runs every second while you play and once, for the whole
// gap, when you come back. That way being away and staying in the game always give the same
// amounts. Browsers do not keep games running in the background, so this is the reliable way.

export interface StationState {
  level: number;
  assigned: string[];
}

export const slotsFor = (level: number): number => 1 + level;
export const levelBonus = (level: number): number => 1 + (level - 1) * 0.25;

/** Per-hour output of one companion at one station. */
export function companionRate(stationId: StationId, companionId: string, level: number): number {
  const station = STATIONS[stationId];
  const def = COMPANION_BY_ID[companionId];
  if (!def) return 0;
  let mult = levelBonus(level);
  if (station.likes.includes(def.role)) mult += 0.5;
  if (def.idle?.station === stationId) mult += def.idle.bonus;
  return mult;
}

export type Production = Partial<Record<ItemId | "xp", number>>;

/** What the stations make in `seconds`. Experience is per companion; other output is pooled. */
export function produce(
  stations: Record<StationId, StationState>,
  seconds: number,
  openBiomes: BiomeId[],
): { items: Production; xpEach: Record<string, number> } {
  const hours = seconds / 3600;
  const items: Production = {};
  const xpEach: Record<string, number> = {};
  const best = [...openBiomes].sort((a, b) => BIOME_ORDER.indexOf(b) - BIOME_ORDER.indexOf(a))[0] ?? "verdant";
  for (const id of Object.keys(stations) as StationId[]) {
    const st = stations[id];
    for (const cid of st.assigned) {
      const m = companionRate(id, cid, st.level) * hours;
      for (const [k, v] of Object.entries(STATIONS[id].output) as [ItemId | "xp", number][]) {
        if (k === "xp") xpEach[cid] = (xpEach[cid] ?? 0) + v * m;
        else items[k] = (items[k] ?? 0) + v * m;
      }
      if (id === "expedition") {
        // Expeditions also bring back the main goods of the furthest biome you have opened.
        const item = BIOMES[best].items[0];
        items[item] = (items[item] ?? 0) + 14 * m;
      }
    }
  }
  return { items, xpEach };
}

/**
 * How many seconds of away time to reward. Capped at six hours. If the clock went backwards
 * (a changed device clock), nothing is rewarded rather than trusting it.
 */
export function offlineSeconds(lastSeen: number, now: number): number {
  if (!Number.isFinite(lastSeen) || now <= lastSeen) return 0;
  return Math.min((now - lastSeen) / 1000, OFFLINE_CAP_HOURS * 3600);
}

/** Move whole units from a fractional carry into the inventory; keep the remainder for later. */
export function settle(carry: Record<string, number>, add: Production, into: Record<string, number>): Record<string, number> {
  const gained: Record<string, number> = {};
  for (const [k, v] of Object.entries(add)) {
    carry[k] = (carry[k] ?? 0) + (v ?? 0);
    const whole = Math.floor(carry[k]);
    if (whole > 0) {
      carry[k] -= whole;
      into[k] = (into[k] ?? 0) + whole;
      gained[k] = whole;
    }
  }
  return gained;
}
