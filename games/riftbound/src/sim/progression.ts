import { COMPANION_BY_ID } from "../data/companions";
import { RARITY_STATS, ROLE_STATS } from "../data/world";
import type { PassiveDef } from "./types";

// Levels, bond and mastery. Kept as small pure functions so balance changes are one-line edits.

export interface OwnedCompanion {
  level: number;
  xp: number;
  /** Bond grows by adventuring together; each bond level adds 3% to the passive. */
  bond: number;
  bondXp: number;
  /** Mastery grows by using the active skill; each level adds 6% skill power and trims 3% cooldown. */
  mastery: number;
  masteryXp: number;
}

export const MAX_LEVEL = 30;
export const MAX_BOND = 5;
export const MAX_MASTERY = 5;

export const xpToNext = (level: number): number => Math.round(60 * Math.pow(level, 1.45));
export const bondToNext = (bond: number): number => 90 * (bond + 1); // seconds in the party
export const masteryToNext = (m: number): number => 6 + m * 6; // skill uses

export const newOwned = (): OwnedCompanion => ({ level: 1, xp: 0, bond: 0, bondXp: 0, mastery: 0, masteryXp: 0 });

/** Add experience; returns how many levels were gained. */
export function addXp(o: { level: number; xp: number }, amount: number, cap = MAX_LEVEL): number {
  let gained = 0;
  o.xp += amount;
  while (o.level < cap && o.xp >= xpToNext(o.level)) {
    o.xp -= xpToNext(o.level);
    o.level++;
    gained++;
  }
  if (o.level >= cap) o.xp = 0;
  return gained;
}

export function addBond(o: OwnedCompanion, seconds: number): boolean {
  if (o.bond >= MAX_BOND) return false;
  o.bondXp += seconds;
  if (o.bondXp >= bondToNext(o.bond)) {
    o.bondXp -= bondToNext(o.bond);
    o.bond++;
    return true;
  }
  return false;
}

export function addMastery(o: OwnedCompanion): boolean {
  if (o.mastery >= MAX_MASTERY) return false;
  o.masteryXp++;
  if (o.masteryXp >= masteryToNext(o.mastery)) {
    o.masteryXp = 0;
    o.mastery++;
    return true;
  }
  return false;
}

export interface CombatStats {
  maxHp: number;
  atk: number;
  def: number; // fraction of damage ignored
  speed: number; // m/s
  reach: number;
}

const levelMult = (level: number) => 1 + (level - 1) * 0.08;

export function companionStats(id: string, o: OwnedCompanion): CombatStats {
  const def = COMPANION_BY_ID[id];
  const base = RARITY_STATS[def.rarity];
  const role = ROLE_STATS[def.role];
  const lm = levelMult(o.level);
  return {
    maxHp: Math.round(base.hp * role.hp * lm),
    atk: base.atk * role.atk * lm,
    def: role.def,
    speed: 6.2 * role.speed,
    reach: role.reach,
  };
}

export function heroStats(level: number): CombatStats {
  const lm = levelMult(level);
  return { maxHp: Math.round(120 * lm), atk: 12 * lm, def: 0.05, speed: 6.4, reach: 2.6 };
}

/** Party-wide bonuses from the passives of everyone in the party. */
export interface PartyBonus {
  atk: number;
  def: number;
  speed: number;
  gather: number;
  regen: number;
  pulse: number;
}

export function partyBonus(party: string[], owned: Record<string, OwnedCompanion>): PartyBonus {
  const b: PartyBonus = { atk: 0, def: 0, speed: 0, gather: 0, regen: 0, pulse: 0 };
  for (const id of party) {
    const p: PassiveDef | undefined = COMPANION_BY_ID[id]?.passive;
    const o = owned[id];
    if (!p || !o) continue;
    b[p.kind] += p.value * (1 + o.bond * 0.03);
  }
  b.def = Math.min(b.def, 0.5);
  return b;
}

export const skillPower = (o: OwnedCompanion | undefined): number => 1 + (o?.mastery ?? 0) * 0.06;
export const skillCooldownMult = (o: OwnedCompanion | undefined): number => 1 - (o?.mastery ?? 0) * 0.03;
