import { COMPANION_BY_ID } from "../data/companions";
import { BIOMES, BIOME_ORDER, ENEMIES, STATIONS, STATION_MAX, stationUpgradeCost, type EnemyKind } from "../data/world";
import { offlineSeconds, produce, settle, slotsFor } from "./idle";
import {
  addBond,
  addMastery,
  addXp,
  companionStats,
  heroStats,
  newOwned,
  partyBonus,
  skillCooldownMult,
  skillPower,
  type PartyBonus,
} from "./progression";
import { angleDiff, clamp, damp, mulberry32 } from "./rng";
import { migrate, newSave, type SaveData } from "./save";
import { canSummon, summon } from "./summoning";
import { biomeAt, heightAt, PLAY_RADIUS, WATER_LEVEL } from "./terrain";
import type { AbilityDef, BiomeId, Effect, ItemId, StationId, StatusId } from "./types";
import { buildWorld, type WorldLayout } from "./world";

// The whole game's rules in one place. It runs at a fixed 60 steps a second, never touches
// three.js, and reports what happened through `events`, which the renderer, audio and HUD read.

export const STEP = 1 / 60;

export interface InputFrame {
  /** World-space movement wish, length 0..1 (already turned to match the camera). */
  moveX: number;
  moveZ: number;
  attack: boolean;
  dodge: boolean;
  skill: boolean;
  use: boolean;
  jump: boolean;
  switchTo: number | null;
}
export const emptyInput = (): InputFrame => ({ moveX: 0, moveZ: 0, attack: false, dodge: false, skill: false, use: false, jump: false, switchTo: null });

export type ActorKind = "hero" | "companion" | "enemy";
export type EnemyState = "idle" | "chase" | "windup" | "recover" | "return";

export interface Intent {
  label: string;
  x: number;
  z: number;
  radius: number;
  t: number;
  total: number;
}

export interface Actor {
  id: number;
  kind: ActorKind;
  /** Companion id, "hero", or enemy kind. */
  cid: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: number;
  grounded: boolean;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  reach: number;
  size: number;
  down: boolean;
  downT: number;
  attackCd: number;
  skillCd: number;
  skillMax: number;
  dodgeT: number;
  dodgeCd: number;
  swingT: number;
  hitT: number;
  status: Record<StatusId, number>;
  burnDps: number;
  shieldT: number;
  shieldR: number;
  speedBuffT: number;
  speedBuffM: number;
  tauntT: number;
  tauntBy: number;
  // enemies
  state: EnemyState;
  stateT: number;
  target: number;
  intent: Intent | null;
  homeX: number;
  homeZ: number;
  campId: number;
  biome: BiomeId;
  respawnT: number;
  tier: number;
}

export type SimEvent =
  | { type: "hit"; x: number; y: number; z: number; amount: number; onEnemy: boolean }
  | { type: "dodged"; x: number; y: number; z: number }
  | { type: "heal"; x: number; y: number; z: number; amount: number }
  | { type: "swing"; actor: number }
  | { type: "bolt"; from: number; x: number; z: number }
  | { type: "skill"; actor: number; name: string; x: number; z: number; facing: number; effects: Effect[] }
  | { type: "slam"; x: number; z: number; radius: number }
  | { type: "defeat"; actor: number; x: number; y: number; z: number }
  | { type: "down"; actor: number }
  | { type: "gain"; item: ItemId; amount: number }
  | { type: "levelup"; who: string; level: number }
  | { type: "bond"; who: string; bond: number }
  | { type: "mastery"; who: string; mastery: number }
  | { type: "shrine"; id: string }
  | { type: "lore"; id: string }
  | { type: "blocked"; biome: BiomeId }
  | { type: "biome"; biome: BiomeId }
  | { type: "wipe" }
  | { type: "summon"; id: string }
  | { type: "switch"; index: number }
  | { type: "toast"; text: string }
  | { type: "pulse-ready" };

export interface Interactable {
  kind: "node" | "shrine" | "station" | "lore";
  id: string;
  label: string;
  x: number;
  z: number;
}

export const HERO_SKILL: AbilityDef = {
  name: "Rift Strike",
  desc: "Slam the ground with your staff, hurting and dazing everything around you.",
  cooldown: 7,
  effects: [{ kind: "damage", power: 1.4, radius: 3.4, shape: "circle", status: "stun", statusTime: 0.8 }],
};

const AGGRO = 13;
const LEASH = 32;
const GATHER_TIME = 0.8;
const NODE_REGROW = 120;
const RESPAWN = 50;

const freshStatus = (): Record<StatusId, number> => ({ burn: 0, slow: 0, root: 0, stun: 0 });

export class GameSim {
  save: SaveData;
  world: WorldLayout;
  actors: Actor[] = [];
  /** hero first, then party companions in slot order. */
  party: Actor[] = [];
  events: SimEvent[] = [];
  time = 0;
  mode: "play" | "pulse" = "play";
  /** 0..100. At 100 the Tactical Pulse can be used. */
  pulse = 0;
  pulseQueue: number[] = [];
  /** Companions use their skills on their own when it helps. */
  autoSkills = true;
  reducedMotion = false;
  timeScale = 1;
  revealT = 0;
  revealR = 0;
  revealX = 0;
  revealZ = 0;
  gather: { node: number; t: number } | null = null;
  biome: BiomeId = "verdant";
  combatT = 99;
  private nextId = 1;
  private idleT = 0;
  private blockedT = 0;
  private pendingSkills: { actor: number; at: number }[] = [];
  private rand = mulberry32(99);
  private solids: Map<string, { x: number; z: number; r: number }[]> = new Map();
  private bonus: PartyBonus = { atk: 0, def: 0, speed: 0, gather: 0, regen: 0, pulse: 0 };

  constructor(save?: SaveData) {
    this.save = save ?? newSave(Date.now());
    this.world = buildWorld(this.save.seed);
    this.indexSolids();
    this.rebuildParty();
    for (const camp of this.world.camps) camp.kinds.forEach((k, i) => this.spawnEnemy(k, camp.id, camp.biome, camp.x, camp.z, i));
    this.biome = biomeAt(this.save.hero.x, this.save.hero.z);
  }

  static load(raw: unknown, now = Date.now()): GameSim {
    return new GameSim(migrate(raw, now));
  }

  // ---------------------------------------------------------------- setup

  private indexSolids() {
    const add = (x: number, z: number, r: number) => {
      const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
      let list = this.solids.get(k);
      if (!list) this.solids.set(k, (list = []));
      list.push({ x, z, r });
    };
    for (const p of this.world.props) if (p.solid > 0) add(p.x, p.z, p.solid);
    for (const b of this.world.buildings) add(b.x, b.z, 2.6);
    for (const s of this.world.shrines) add(s.x, s.z, 1.6);
  }

  private blankActor(kind: ActorKind, cid: string, x: number, z: number): Actor {
    return {
      id: this.nextId++, kind, cid, x, y: heightAt(x, z), z, vx: 0, vy: 0, vz: 0, facing: 0, grounded: true,
      hp: 1, maxHp: 1, atk: 1, def: 0, speed: 5, reach: 2, size: 0.5, down: false, downT: 0,
      attackCd: 0, skillCd: 0, skillMax: 1, dodgeT: 0, dodgeCd: 0, swingT: 0, hitT: 0,
      status: freshStatus(), burnDps: 0, shieldT: 0, shieldR: 0, speedBuffT: 0, speedBuffM: 1, tauntT: 0, tauntBy: 0,
      state: "idle", stateT: 0, target: 0, intent: null, homeX: x, homeZ: z, campId: -1, biome: "verdant", respawnT: 0, tier: 1,
    };
  }

  /** Recreate the party's actors from the save (after a summon, a party change, or loading). */
  rebuildParty() {
    const old = new Map(this.party.map((a) => [a.cid, a]));
    const hx = this.party[0]?.x ?? this.save.hero.x;
    const hz = this.party[0]?.z ?? this.save.hero.z;
    this.actors = this.actors.filter((a) => a.kind === "enemy");
    const list: Actor[] = [];
    const heroPrev = old.get("hero");
    const hero = heroPrev ?? this.blankActor("hero", "hero", hx, hz);
    const hs = heroStats(this.save.hero.level);
    Object.assign(hero, { maxHp: hs.maxHp, atk: hs.atk, def: hs.def, speed: hs.speed, reach: hs.reach, size: 0.45, skillMax: HERO_SKILL.cooldown });
    if (!heroPrev) hero.hp = hero.maxHp;
    list.push(hero);
    this.save.party.forEach((cid, i) => {
      const prev = old.get(cid);
      const a = prev ?? this.blankActor("companion", cid, hx + Math.cos(i * 2.1) * 2, hz + Math.sin(i * 2.1) * 2);
      const st = companionStats(cid, this.save.owned[cid]);
      const ab = COMPANION_BY_ID[cid].active;
      Object.assign(a, { maxHp: st.maxHp, atk: st.atk, def: st.def, speed: st.speed, reach: st.reach, size: COMPANION_BY_ID[cid].body === "blob" ? 0.5 : 0.45 });
      a.skillMax = (ab?.cooldown ?? 8) * skillCooldownMult(this.save.owned[cid]);
      if (!prev) a.hp = a.maxHp;
      a.hp = Math.min(a.hp, a.maxHp);
      list.push(a);
    });
    this.party = list;
    this.actors.unshift(...list);
    this.save.active = clamp(this.save.active, 0, list.length - 1);
    this.bonus = partyBonus(this.save.party, this.save.owned);
  }

  private spawnEnemy(kind: EnemyKind, campId: number, biome: BiomeId, cx: number, cz: number, i: number) {
    const def = ENEMIES[kind];
    const a = this.blankActor("enemy", kind, cx + Math.cos(i * 2.4) * 3, cz + Math.sin(i * 2.4) * 3);
    const tier = BIOMES[biome].tier;
    Object.assign(a, {
      maxHp: Math.round(def.hp * tier), atk: def.atk * tier, speed: def.speed, reach: def.reach,
      size: kind === "gloambrute" ? 1.0 : 0.5, campId, biome, tier, homeX: a.x, homeZ: a.z, facing: this.rand() * 6.28,
    });
    a.hp = a.maxHp;
    this.actors.push(a);
  }

  // ---------------------------------------------------------------- queries

  get active(): Actor {
    return this.party[this.save.active] ?? this.party[0];
  }

  openBiomes(): BiomeId[] {
    const n = Object.keys(this.save.owned).length;
    return BIOME_ORDER.filter((b) => n >= BIOMES[b].unlockOwned);
  }

  isOpen(b: BiomeId): boolean {
    return Object.keys(this.save.owned).length >= BIOMES[b].unlockOwned;
  }

  enemies(): Actor[] {
    return this.actors.filter((a) => a.kind === "enemy" && !a.down);
  }

  /** Enemies that are currently fighting the party. */
  engaged(): Actor[] {
    return this.actors.filter((a) => a.kind === "enemy" && !a.down && (a.state === "chase" || a.state === "windup" || a.state === "recover"));
  }

  loreVisible(id: string): boolean {
    if (this.save.loreFound.includes(id)) return false;
    const l = this.world.lore.find((s) => s.id === id);
    if (!l) return false;
    const a = this.active;
    if ((l.x - a.x) ** 2 + (l.z - a.z) ** 2 < 14 ** 2) return true;
    return this.revealT > 0 && (l.x - this.revealX) ** 2 + (l.z - this.revealZ) ** 2 < this.revealR ** 2;
  }

  nearestInteractable(): Interactable | null {
    const a = this.active;
    let best: Interactable | null = null;
    let bestD = Infinity;
    const consider = (it: Interactable, range: number) => {
      const d = Math.hypot(it.x - a.x, it.z - a.z);
      if (d < range && d < bestD) {
        bestD = d;
        best = it;
      }
    };
    for (const n of this.world.nodes) if (n.ready >= 1) consider({ kind: "node", id: String(n.id), label: `Gather ${n.item}`, x: n.x, z: n.z }, 2.6);
    for (const s of this.world.shrines) consider({ kind: "shrine", id: s.id, label: "Resonance Shrine", x: s.x, z: s.z }, 4);
    for (const b of this.world.buildings) consider({ kind: "station", id: b.station, label: STATIONS[b.station as StationId].name, x: b.x, z: b.z }, 4.2);
    return best;
  }

  // ---------------------------------------------------------------- step

  step(dt: number, input: InputFrame) {
    if (this.mode === "pulse") return;
    const real = dt;
    this.timeScale = damp(this.timeScale, 1, 2.5, real);
    dt *= this.timeScale;
    this.time += dt;
    this.save.playSeconds += real;
    this.combatT += dt;

    this.idleT += real;
    if (this.idleT >= 1) {
      this.tickIdle(this.idleT);
      this.idleT = 0;
    }
    if (this.revealT > 0) this.revealT -= dt;
    if (this.blockedT > 0) this.blockedT -= dt;

    if (input.switchTo !== null) this.switchTo(input.switchTo);
    if (this.active.down) {
      const next = this.party.findIndex((p) => !p.down);
      if (next < 0) return this.wipe();
      this.switchTo(next);
    }

    for (const p of this.pendingSkills.splice(0)) {
      if (p.at > this.time) {
        this.pendingSkills.push(p);
        continue;
      }
      const a = this.actors.find((x) => x.id === p.actor);
      if (a && !a.down) this.useSkill(a, true);
    }

    this.controlActive(dt, input);
    this.party.forEach((p, i) => {
      if (i !== this.save.active) this.follower(p, i, dt);
    });
    for (const a of this.actors) if (a.kind === "enemy") this.enemyThink(a, dt);
    for (const a of this.actors) this.tickActor(a, dt);
    this.tickWorld(dt);

    const inCombat = this.engaged().length > 0;
    if (inCombat) {
      this.combatT = 0;
      this.addPulse(dt * 1.6);
    }
    this.save.hero.x = this.party[0].x;
    this.save.hero.z = this.party[0].z;
  }

  private tickIdle(seconds: number) {
    const out = produce(this.save.stations, seconds, this.openBiomes());
    settle(this.save.idleCarry, out.items, this.save.inventory as unknown as Record<string, number>);
    for (const [cid, xp] of Object.entries(out.xpEach)) {
      const key = `xp:${cid}`;
      this.save.idleCarry[key] = (this.save.idleCarry[key] ?? 0) + xp;
      const whole = Math.floor(this.save.idleCarry[key]);
      if (whole > 0 && this.save.owned[cid]) {
        this.save.idleCarry[key] -= whole;
        if (addXp(this.save.owned[cid], whole) > 0) this.events.push({ type: "levelup", who: cid, level: this.save.owned[cid].level });
      }
    }
    // Bond grows while companions travel with you.
    for (const cid of this.save.party) {
      const o = this.save.owned[cid];
      if (o && addBond(o, seconds)) {
        this.events.push({ type: "bond", who: cid, bond: o.bond });
        this.bonus = partyBonus(this.save.party, this.save.owned);
      }
    }
  }

  /** Rewards for time away. Call once after loading. */
  applyOffline(now: number): { seconds: number; items: Record<string, number>; levels: string[] } {
    const seconds = offlineSeconds(this.save.lastSeen, now);
    this.save.lastSeen = now;
    const items: Record<string, number> = {};
    const levels: string[] = [];
    if (seconds < 60) return { seconds: 0, items, levels };
    const out = produce(this.save.stations, seconds, this.openBiomes());
    Object.assign(items, settle(this.save.idleCarry, out.items, this.save.inventory as unknown as Record<string, number>));
    for (const [cid, xp] of Object.entries(out.xpEach)) {
      const o = this.save.owned[cid];
      if (o && addXp(o, Math.floor(xp)) > 0) levels.push(cid);
    }
    this.rebuildParty();
    return { seconds, items, levels };
  }

  switchTo(index: number) {
    if (index < 0 || index >= this.party.length || index === this.save.active) return;
    if (this.party[index].down) return;
    this.save.active = index;
    this.gather = null;
    this.events.push({ type: "switch", index });
  }

  private wipe() {
    // Everyone is recalled to Hearthstead, healed to half. Nothing is lost.
    this.events.push({ type: "wipe" });
    this.party.forEach((p, i) => {
      p.down = false;
      p.hp = Math.round(p.maxHp * 0.5);
      this.place(p, Math.cos(i * 1.7) * 2, 5 + Math.sin(i * 1.7) * 2);
    });
    for (const e of this.actors) if (e.kind === "enemy") this.resetEnemy(e);
    this.save.active = 0;
  }

  private place(a: Actor, x: number, z: number) {
    a.x = x;
    a.z = z;
    a.y = heightAt(x, z);
    a.vx = a.vy = a.vz = 0;
  }

  private moveSpeed(a: Actor): number {
    let s = a.speed * a.speedBuffM;
    if (a.kind !== "enemy") s *= 1 + this.bonus.speed;
    if (a.status.slow > 0) s *= 0.55;
    if (a.status.root > 0 || a.status.stun > 0) s = 0;
    if (a.y < WATER_LEVEL + 0.15) s *= 0.7;
    return s;
  }

  private controlActive(dt: number, input: InputFrame) {
    const a = this.active;
    const len = Math.hypot(input.moveX, input.moveZ);
    const mx = len > 1 ? input.moveX / len : input.moveX;
    const mz = len > 1 ? input.moveZ / len : input.moveZ;
    const speed = this.moveSpeed(a);
    if (a.dodgeT > 0) {
      // keep dodge momentum
    } else {
      a.vx = damp(a.vx, mx * speed, 14, dt);
      a.vz = damp(a.vz, mz * speed, 14, dt);
    }
    if (len > 0.15 && a.status.stun <= 0) a.facing = Math.atan2(mx, mz);

    if (input.dodge && a.dodgeCd <= 0 && a.status.stun <= 0 && a.status.root <= 0) {
      const dir = len > 0.15 ? Math.atan2(mx, mz) : a.facing;
      a.vx = Math.sin(dir) * 15;
      a.vz = Math.cos(dir) * 15;
      a.dodgeT = 0.32;
      a.dodgeCd = 0.85;
      a.facing = dir;
      this.gather = null;
    }
    if (input.jump && a.grounded && a.status.stun <= 0 && a.status.root <= 0) {
      a.vy = 7.2;
      a.grounded = false;
    }
    if (input.attack && a.attackCd <= 0 && a.status.stun <= 0) {
      const t = this.nearestEnemy(a, 6);
      if (t) a.facing = Math.atan2(t.x - a.x, t.z - a.z);
      this.basicAttack(a, t);
      this.gather = null;
    }
    if (input.skill && a.skillCd <= 0 && a.status.stun <= 0) {
      const t = this.nearestEnemy(a, 9);
      if (t) a.facing = Math.atan2(t.x - a.x, t.z - a.z);
      this.useSkill(a, false);
    }
    if (input.use) this.interact();

    if (this.gather) {
      if (len > 0.2) this.gather = null;
      else {
        this.gather.t += dt;
        if (this.gather.t >= GATHER_TIME) this.finishGather();
      }
    }
  }

  private interact() {
    const it = this.nearestInteractable();
    if (!it) return;
    if (it.kind === "node") this.gather = { node: Number(it.id), t: 0 };
    // Shrines and stations open screens; the UI watches nearestInteractable() for that.
  }

  private finishGather() {
    const n = this.world.nodes[this.gather!.node];
    this.gather = null;
    if (!n || n.ready < 1) return;
    n.ready = 0;
    const base = 2 + Math.floor(this.rand() * 3);
    let amount = Math.round(base * (1 + this.bonus.gather));
    if (this.active.kind === "companion" && COMPANION_BY_ID[this.active.cid].role === "Gatherer") amount += 1;
    this.gain(n.item, amount);
    if (this.rand() < 0.25) this.gain("shards", 1);
  }

  gain(item: ItemId, amount: number) {
    if (amount <= 0) return;
    this.save.inventory[item] += amount;
    this.events.push({ type: "gain", item, amount });
  }

  private follower(p: Actor, slot: number, dt: number) {
    const lead = this.active;
    if (p.down) {
      p.vx = damp(p.vx, 0, 10, dt);
      p.vz = damp(p.vz, 0, 10, dt);
      return;
    }
    const target = this.engaged().length ? this.nearestEnemy(p, 16) : null;
    let gx: number;
    let gz: number;
    if (target) {
      const d = Math.hypot(target.x - p.x, target.z - p.z);
      const want = Math.max(1.4, p.reach * 0.85);
      if (d > want) {
        gx = target.x;
        gz = target.z;
      } else {
        gx = p.x;
        gz = p.z;
      }
      p.facing = Math.atan2(target.x - p.x, target.z - p.z);
      if (d <= p.reach + target.size && p.attackCd <= 0 && p.status.stun <= 0) this.basicAttack(p, target);
      if (this.autoSkills && p.skillCd <= 0 && p.status.stun <= 0 && this.skillHelps(p)) this.useSkill(p, false);
    } else {
      const ang = lead.facing + Math.PI + (slot - 1.5) * 0.9;
      gx = lead.x + Math.sin(ang) * 2.6;
      gz = lead.z + Math.cos(ang) * 2.6;
    }
    const dx = gx - p.x;
    const dz = gz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 34) {
      this.place(p, lead.x - Math.sin(lead.facing) * 2, lead.z - Math.cos(lead.facing) * 2);
      return;
    }
    const sp = this.moveSpeed(p) * (dist > 6 ? 1.25 : 1);
    const k = dist > 0.6 ? 1 : 0;
    p.vx = damp(p.vx, k * (dx / (dist || 1)) * sp, 10, dt);
    p.vz = damp(p.vz, k * (dz / (dist || 1)) * sp, 10, dt);
    if (!target && dist > 0.6) p.facing = Math.atan2(dx, dz);
    if (p.grounded && lead.vy > 3 && dist < 6) p.vy = 6.5;
  }

  /** Simple rules for when a companion should use its skill by itself. */
  private skillHelps(p: Actor): boolean {
    const ab = COMPANION_BY_ID[p.cid]?.active;
    if (!ab) return false;
    const near = (r: number) => this.engaged().filter((e) => Math.hypot(e.x - p.x, e.z - p.z) < r).length;
    for (const e of ab.effects) {
      if (e.kind === "heal" && this.party.some((m) => !m.down && m.hp / m.maxHp < 0.55)) return true;
      if ((e.kind === "shield" || e.kind === "taunt") && near(8) >= 2) return true;
      if (e.kind === "damage" && near(e.radius + 1.5) >= 1) return true;
    }
    return false;
  }

  private nearestEnemy(a: Actor, range: number): Actor | null {
    let best: Actor | null = null;
    let bd = range * range;
    for (const e of this.actors) {
      if (e.kind !== "enemy" || e.down) continue;
      const d = (e.x - a.x) ** 2 + (e.z - a.z) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private basicAttack(a: Actor, target: Actor | null) {
    const ranged = a.reach > 4;
    a.attackCd = a.kind === "hero" ? 0.42 : ranged ? 0.9 : 0.6;
    a.swingT = 0.25;
    this.events.push({ type: "swing", actor: a.id });
    const atk = a.atk * (1 + this.bonus.atk);
    if (ranged) {
      if (!target || Math.hypot(target.x - a.x, target.z - a.z) > a.reach + target.size) return;
      this.events.push({ type: "bolt", from: a.id, x: target.x, z: target.z });
      this.damage(a, target, atk * 0.9);
      return;
    }
    const reach = a.reach + 0.4;
    for (const e of this.actors) {
      if (e.kind !== "enemy" || e.down) continue;
      const dx = e.x - a.x;
      const dz = e.z - a.z;
      const d = Math.hypot(dx, dz) - e.size;
      if (d > reach) continue;
      if (Math.abs(angleDiff(a.facing, Math.atan2(dx, dz))) > 1.15 && d > 0.6) continue;
      this.damage(a, e, atk);
    }
  }

  /** Use the actor's active skill. `free` skips the cooldown check (Tactical Pulse). */
  useSkill(a: Actor, free: boolean) {
    const ab = a.kind === "hero" ? HERO_SKILL : COMPANION_BY_ID[a.cid]?.active;
    if (!ab || a.down) return;
    if (!free && a.skillCd > 0) return;
    const owned = this.save.owned[a.cid];
    const power = skillPower(owned);
    a.skillCd = a.skillMax;
    a.swingT = 0.35;
    if (owned && addMastery(owned)) {
      this.events.push({ type: "mastery", who: a.cid, mastery: owned.mastery });
      a.skillMax = ab.cooldown * skillCooldownMult(owned);
    }
    const target = this.nearestEnemy(a, 10);
    if (target) a.facing = Math.atan2(target.x - a.x, target.z - a.z);
    const atk = a.atk * (1 + this.bonus.atk) * power;
    for (const e of ab.effects) this.applyEffect(a, e, atk, target);
    this.events.push({ type: "skill", actor: a.id, name: ab.name, x: a.x, z: a.z, facing: a.facing, effects: ab.effects });
  }

  private applyEffect(a: Actor, e: Effect, atk: number, target: Actor | null) {
    switch (e.kind) {
      case "dash": {
        let dist = e.distance;
        if (target) dist = Math.min(dist, Math.max(0, Math.hypot(target.x - a.x, target.z - a.z) - 1.2));
        const steps = 8;
        for (let i = 0; i < steps; i++) {
          const nx = a.x + (Math.sin(a.facing) * dist) / steps;
          const nz = a.z + (Math.cos(a.facing) * dist) / steps;
          if (!this.walkable(nx, nz, a)) break;
          a.x = nx;
          a.z = nz;
        }
        a.dodgeT = Math.max(a.dodgeT, 0.2);
        break;
      }
      case "damage":
        for (const t of this.actors) {
          if (t.kind !== "enemy" || t.down || !this.inShape(a, t, e.shape, e.radius)) continue;
          this.damage(a, t, atk * e.power);
          if (e.status) t.status[e.status] = Math.max(t.status[e.status], e.statusTime ?? 1);
          if (e.status === "burn") t.burnDps = atk * 0.25;
          if (e.status === "stun" && t.intent) {
            t.intent = null;
            t.state = "recover";
            t.stateT = 0.6;
          }
        }
        break;
      case "heal":
        for (const p of this.party) {
          if (Math.hypot(p.x - a.x, p.z - a.z) > e.radius) continue;
          const amount = Math.round(p.maxHp * e.fraction);
          if (p.down) {
            p.down = false;
            p.hp = amount;
          } else p.hp = Math.min(p.maxHp, p.hp + amount);
          this.events.push({ type: "heal", x: p.x, y: p.y + 1.2, z: p.z, amount });
        }
        break;
      case "shield":
        for (const p of this.party) if (Math.hypot(p.x - a.x, p.z - a.z) <= e.radius) Object.assign(p, { shieldT: e.duration, shieldR: e.reduction });
        break;
      case "taunt":
        for (const t of this.actors) if (t.kind === "enemy" && !t.down && Math.hypot(t.x - a.x, t.z - a.z) <= e.radius) Object.assign(t, { tauntT: e.duration, tauntBy: a.id });
        break;
      case "buff":
        for (const p of this.party) if (Math.hypot(p.x - a.x, p.z - a.z) <= e.radius) Object.assign(p, { speedBuffT: e.duration, speedBuffM: e.mult });
        break;
      case "reveal":
        Object.assign(this, { revealT: e.duration, revealR: e.radius, revealX: a.x, revealZ: a.z });
        break;
    }
  }

  private inShape(a: Actor, t: Actor, shape: "circle" | "cone" | "line", radius: number): boolean {
    const dx = t.x - a.x;
    const dz = t.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d - t.size > radius) return false;
    if (shape === "circle") return true;
    const along = dx * Math.sin(a.facing) + dz * Math.cos(a.facing);
    if (along < -0.5) return false;
    if (shape === "cone") return Math.abs(angleDiff(a.facing, Math.atan2(dx, dz))) < 0.75 || d < 1;
    const side = Math.abs(dx * Math.cos(a.facing) - dz * Math.sin(a.facing));
    return side < 1.2 + t.size;
  }

  private damage(src: Actor, t: Actor, raw: number) {
    if (t.down) return;
    if (t.dodgeT > 0 && t.kind !== "enemy") {
      this.events.push({ type: "dodged", x: t.x, y: t.y + 1.4, z: t.z });
      return;
    }
    let dmg = raw * (0.9 + this.rand() * 0.2) * (1 - t.def);
    if (t.kind !== "enemy") dmg *= 1 - this.bonus.def;
    if (t.shieldT > 0) dmg *= 1 - t.shieldR;
    dmg = Math.max(1, Math.round(dmg));
    t.hp -= dmg;
    t.hitT = 0.18;
    this.events.push({ type: "hit", x: t.x, y: t.y + 1.2 + t.size, z: t.z, amount: dmg, onEnemy: t.kind === "enemy" });
    if (t.kind === "enemy") {
      this.addPulse(dmg * 0.3);
      if (t.state === "idle" || t.state === "return") {
        t.state = "chase";
        t.target = src.id;
      }
    }
    if (t.hp <= 0) this.knockOut(t);
  }

  private addPulse(v: number) {
    const before = this.pulse;
    this.pulse = Math.min(100, this.pulse + v * (1 + this.bonus.pulse));
    if (before < 100 && this.pulse >= 100) this.events.push({ type: "pulse-ready" });
  }

  private knockOut(t: Actor) {
    t.hp = 0;
    t.down = true;
    t.intent = null;
    if (t.kind === "enemy") {
      t.respawnT = RESPAWN;
      this.events.push({ type: "defeat", actor: t.id, x: t.x, y: t.y, z: t.z });
      this.save.defeats[t.biome]++;
      const def = ENEMIES[t.cid as EnemyKind];
      this.gain("shards", def.shards[0] + Math.floor(this.rand() * (def.shards[1] - def.shards[0] + 1)));
      const xp = Math.round(def.xp * t.tier);
      if (addXp(this.save.hero, xp) > 0) {
        this.events.push({ type: "levelup", who: "hero", level: this.save.hero.level });
        this.rebuildParty();
      }
      let leveled = false;
      for (const cid of this.save.party) {
        const o = this.save.owned[cid];
        if (o && addXp(o, Math.round(xp * 0.8)) > 0) {
          this.events.push({ type: "levelup", who: cid, level: o.level });
          leveled = true;
        }
      }
      if (leveled) this.rebuildParty();
    } else {
      t.downT = 0;
      this.events.push({ type: "down", actor: t.id });
    }
  }

  private resetEnemy(e: Actor) {
    this.place(e, e.homeX, e.homeZ);
    Object.assign(e, { hp: e.maxHp, down: false, state: "idle", intent: null, status: freshStatus(), tauntT: 0, respawnT: 0 });
  }

  private enemyThink(e: Actor, dt: number) {
    const lead = this.active;
    if (e.down) {
      e.respawnT -= dt;
      if (e.respawnT <= 0 && Math.hypot(lead.x - e.homeX, lead.z - e.homeZ) > 40) this.resetEnemy(e);
      return;
    }
    const far = Math.hypot(lead.x - e.x, lead.z - e.z);
    if (far > 90) return; // asleep
    const def = ENEMIES[e.cid as EnemyKind];
    if (e.status.stun > 0) {
      e.vx = e.vz = 0;
      return;
    }
    e.stateT -= dt;

    // Pick who to fight.
    let target: Actor | undefined;
    if (e.tauntT > 0) target = this.party.find((p) => p.id === e.tauntBy && !p.down);
    if (!target) {
      let bd = (e.state === "idle" || e.state === "return" ? AGGRO : AGGRO + 8) ** 2;
      for (const p of this.party) {
        if (p.down) continue;
        const d = (p.x - e.x) ** 2 + (p.z - e.z) ** 2;
        if (d < bd) {
          bd = d;
          target = p;
        }
      }
    }
    const fromHome = Math.hypot(e.x - e.homeX, e.z - e.homeZ);

    switch (e.state) {
      case "idle": {
        if (target && this.isOpen(e.biome)) {
          e.state = "chase";
          e.target = target.id;
          break;
        }
        if (e.stateT <= 0) {
          e.stateT = 2 + this.rand() * 3;
          e.facing = this.rand() * Math.PI * 2;
        }
        const wander = fromHome > 5 ? Math.atan2(e.homeX - e.x, e.homeZ - e.z) : e.facing;
        e.facing = wander;
        this.steer(e, Math.sin(wander), Math.cos(wander), 0.25, dt);
        break;
      }
      case "chase": {
        if (!target || fromHome > LEASH) {
          e.state = "return";
          break;
        }
        e.target = target.id;
        const dx = target.x - e.x;
        const dz = target.z - e.z;
        const d = Math.hypot(dx, dz);
        e.facing = Math.atan2(dx, dz);
        if (d <= def.reach + target.size) {
          e.state = "windup";
          e.stateT = def.windup;
          const at = e.cid === "gloambrute" ? { x: e.x + (dx / d) * 1.5, z: e.z + (dz / d) * 1.5 } : { x: target.x, z: target.z };
          e.intent = { label: def.intent, x: at.x, z: at.z, radius: def.radius, t: def.windup, total: def.windup };
          e.vx = e.vz = 0;
        } else this.steer(e, dx / d, dz / d, 1, dt);
        break;
      }
      case "windup": {
        e.vx = damp(e.vx, 0, 12, dt);
        e.vz = damp(e.vz, 0, 12, dt);
        if (e.intent) e.intent.t = Math.max(0, e.stateT);
        if (e.stateT <= 0 && e.intent) {
          const it = e.intent;
          e.intent = null;
          e.swingT = 0.3;
          if (e.cid === "gloambrute") this.events.push({ type: "slam", x: it.x, z: it.z, radius: it.radius });
          if (e.cid === "shardspitter") this.events.push({ type: "bolt", from: e.id, x: it.x, z: it.z });
          for (const p of this.party) if (!p.down && Math.hypot(p.x - it.x, p.z - it.z) <= it.radius + p.size) this.damage(e, p, e.atk);
          e.state = "recover";
          e.stateT = e.cid === "gloambrute" ? 1.1 : 0.7;
        }
        break;
      }
      case "recover":
        e.vx = damp(e.vx, 0, 8, dt);
        e.vz = damp(e.vz, 0, 8, dt);
        if (e.stateT <= 0) e.state = target ? "chase" : "return";
        break;
      case "return": {
        const dx = e.homeX - e.x;
        const dz = e.homeZ - e.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.5) {
          e.state = "idle";
          e.hp = e.maxHp;
          break;
        }
        e.facing = Math.atan2(dx, dz);
        this.steer(e, dx / d, dz / d, 1.2, dt);
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.2 * dt);
        if (target && fromHome < LEASH * 0.6) e.state = "chase";
        break;
      }
    }
  }

  private steer(a: Actor, dx: number, dz: number, mult: number, dt: number) {
    const s = this.moveSpeed(a) * mult;
    a.vx = damp(a.vx, dx * s, 8, dt);
    a.vz = damp(a.vz, dz * s, 8, dt);
  }

  private tickActor(a: Actor, dt: number) {
    for (const k of ["burn", "slow", "root", "stun"] as StatusId[]) if (a.status[k] > 0) a.status[k] -= dt;
    if (a.status.burn > 0 && !a.down) {
      a.hp -= a.burnDps * dt;
      if (a.hp <= 0) this.knockOut(a);
    }
    a.attackCd -= dt;
    a.skillCd = Math.max(0, a.skillCd - dt);
    a.dodgeCd -= dt;
    if (a.dodgeT > 0) {
      a.dodgeT -= dt;
      a.vx *= Math.exp(-3 * dt);
      a.vz *= Math.exp(-3 * dt);
    }
    a.swingT -= dt;
    a.hitT -= dt;
    if (a.shieldT > 0) a.shieldT -= dt;
    if (a.tauntT > 0) a.tauntT -= dt;
    if (a.speedBuffT > 0) {
      a.speedBuffT -= dt;
      if (a.speedBuffT <= 0) a.speedBuffM = 1;
    }

    if (a.kind !== "enemy") {
      if (a.down) {
        a.downT += dt;
        if (this.combatT > 6 && a.downT > 8) {
          a.down = false;
          a.hp = Math.round(a.maxHp * 0.3);
        }
      } else {
        let regen = this.bonus.regen * a.maxHp;
        if (this.combatT > 5) regen += a.maxHp * 0.05;
        a.hp = Math.min(a.maxHp, a.hp + regen * dt);
      }
    }
    if (a.down && a.kind === "enemy") return;

    // Movement with ground, gravity and obstacles.
    const nx = a.x + a.vx * dt;
    const nz = a.z + a.vz * dt;
    if (this.walkable(nx, a.z, a)) a.x = nx;
    else a.vx = 0;
    if (this.walkable(a.x, nz, a)) a.z = nz;
    else a.vz = 0;
    this.pushOut(a);
    const ground = heightAt(a.x, a.z);
    a.vy -= 22 * dt;
    a.y += a.vy * dt;
    if (a.y <= ground) {
      a.y = ground;
      a.vy = 0;
      a.grounded = true;
    } else if (a.y - ground > 0.05) a.grounded = false;
  }

  private walkable(x: number, z: number, a: Actor): boolean {
    if (Math.hypot(x, z) > PLAY_RADIUS) return false;
    const b = biomeAt(x, z);
    if (a.kind !== "enemy" && !this.isOpen(b)) {
      if (a === this.active && this.blockedT <= 0) {
        this.events.push({ type: "blocked", biome: b });
        this.blockedT = 2.5;
      }
      return false;
    }
    if (a.kind === "enemy" && b !== a.biome && Math.hypot(x - a.homeX, z - a.homeZ) > 20) return false;
    // steep walls stop you
    const climb = heightAt(x, z) - heightAt(a.x, a.z);
    return climb < 0.9 || !a.grounded;
  }

  private pushOut(a: Actor) {
    const cx = Math.floor(a.x / 8);
    const cz = Math.floor(a.z / 8);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = this.solids.get(`${cx + i},${cz + j}`);
        if (!list) continue;
        for (const s of list) {
          const dx = a.x - s.x;
          const dz = a.z - s.z;
          const min = s.r + a.size * 0.8;
          const d2 = dx * dx + dz * dz;
          if (d2 < min * min && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            a.x = s.x + (dx / d) * min;
            a.z = s.z + (dz / d) * min;
          }
        }
      }
  }

  private tickWorld(dt: number) {
    for (const n of this.world.nodes) if (n.ready < 1) n.ready = Math.min(1, n.ready + dt / NODE_REGROW);
    const a = this.active;
    const b = biomeAt(a.x, a.z);
    if (b !== this.biome) {
      this.biome = b;
      this.events.push({ type: "biome", biome: b });
    }
    for (const s of this.world.shrines) {
      if (!this.save.shrinesFound.includes(s.id) && Math.hypot(s.x - a.x, s.z - a.z) < 7) {
        this.save.shrinesFound.push(s.id);
        this.events.push({ type: "shrine", id: s.id });
      }
    }
    for (const l of this.world.lore) {
      if (this.save.loreFound.includes(l.id) || !this.loreVisible(l.id)) continue;
      if (Math.hypot(l.x - a.x, l.z - a.z) < 2.4) {
        this.save.loreFound.push(l.id);
        this.events.push({ type: "lore", id: l.id });
        this.gain("lore", 5);
        this.gain("shards", 2);
      }
    }
  }

  // ---------------------------------------------------------------- Tactical Pulse

  canPulse(): boolean {
    return this.mode === "play" && this.pulse >= 100 && this.engaged().length > 0;
  }

  /** Freeze the fight so the player can read every enemy's next move and plan skills. */
  startPulse(): boolean {
    if (!this.canPulse()) return false;
    this.mode = "pulse";
    this.pulseQueue = [];
    return true;
  }

  togglePulseQueue(actorId: number) {
    const i = this.pulseQueue.indexOf(actorId);
    if (i >= 0) this.pulseQueue.splice(i, 1);
    else if (this.party.some((p) => p.id === actorId && !p.down)) this.pulseQueue.push(actorId);
  }

  /** Unfreeze. Queued skills fire one after another, ignoring cooldowns, and enemies get a beat slower. */
  resolvePulse() {
    if (this.mode !== "pulse") return;
    this.mode = "play";
    this.pulse = 0;
    this.pulseQueue.forEach((id, i) => this.pendingSkills.push({ actor: id, at: this.time + i * 0.22 }));
    this.pulseQueue = [];
    for (const e of this.engaged()) if (e.state === "windup") e.stateT += 0.5;
    if (!this.reducedMotion) this.timeScale = 0.35;
  }

  // ---------------------------------------------------------------- menus

  trySummon(id: string): boolean {
    const ok = summon(id, this.save, newOwned);
    if (ok) {
      this.rebuildParty();
      this.events.push({ type: "summon", id });
    }
    return ok;
  }

  summonCheck(id: string) {
    return canSummon(id, this.save);
  }

  /** Put a companion in the party (max 3), at a station, or nowhere (resting). */
  assign(cid: string, where: StationId | "party" | null): string | null {
    if (!this.save.owned[cid]) return "You do not have that companion.";
    if (where === "party" && !this.save.party.includes(cid) && this.save.party.length >= 3) return "The party is full (3).";
    if (where && where !== "party") {
      const st = this.save.stations[where];
      if (!st.assigned.includes(cid) && st.assigned.length >= slotsFor(st.level)) return `${STATIONS[where].name} is full.`;
    }
    const activeCid = this.active.cid;
    this.save.party = this.save.party.filter((x) => x !== cid);
    for (const st of Object.values(this.save.stations)) st.assigned = st.assigned.filter((x) => x !== cid);
    if (where === "party") this.save.party.push(cid);
    else if (where) this.save.stations[where].assigned.push(cid);
    this.rebuildParty();
    const idx = this.party.findIndex((p) => p.cid === activeCid);
    this.save.active = idx >= 0 ? idx : 0;
    return null;
  }

  upgradeStation(id: StationId): string | null {
    const st = this.save.stations[id];
    if (st.level >= STATION_MAX) return "Already at the top level.";
    const cost = stationUpgradeCost(st.level + 1);
    for (const [k, v] of Object.entries(cost) as [ItemId, number][]) if (this.save.inventory[k] < v) return "Not enough materials.";
    for (const [k, v] of Object.entries(cost) as [ItemId, number][]) this.save.inventory[k] -= v;
    st.level++;
    return null;
  }

  /** Snapshot for storage. */
  toSave(now: number): SaveData {
    this.save.lastSeen = now;
    return JSON.parse(JSON.stringify(this.save));
  }

  drainEvents(): SimEvent[] {
    return this.events.splice(0);
  }
}
