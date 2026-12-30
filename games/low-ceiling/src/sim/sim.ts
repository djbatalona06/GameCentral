// The whole mission as plain data and rules, ticking 60 times a second. The screen only reads from this.
import { Crowd } from "./crowd";
import { connect, defend, finishable, isBlow, shovable, shove, strike, takedown, type Blow, type TakedownId, type Tool } from "./fight";
import { Guard } from "./guard";
import { Jobs } from "./jobs";
import type { Helper, Level, Objective } from "./level";
import { Nav } from "./nav";
import { T, type Upgrades } from "./tuning";
import { World, type Hang, type Move, type MoveKind } from "./world";

export interface Input {
  x: number; y: number; run: boolean; sneak: boolean; use: boolean; usePressed: boolean; lurePressed: boolean;
  hit: boolean; hitPressed: boolean; guardPressed: boolean;
}
export const idle = (): Input => ({ x: 0, y: 0, run: false, sneak: false, use: false, usePressed: false, lurePressed: false, hit: false, hitPressed: false, guardPressed: false });

export type EventKind =
  | "step" | "noise" | "vault" | "mantle" | "leap" | "drop" | "land" | "climb" | "climbDown" | "huh" | "alert" | "shot" | "hurt" | "caught"
  | "takedown" | "hide" | "unhide" | "lure" | "chirp" | "objective" | "letter" | "downpour" | "drizzle" | "exit" | "won" | "checkpoint" | "tamper"
  | "wallrun" | "swing" | "zip" | "hang" | "roll" | "dodge" | "jab" | "sweep" | "kick"
  | "windup" | "hit" | "block" | "read" | "parry" | "perfect" | "open" | "slam" | "splash" | "heal"
  | "flee" | "wanted" | "clear" | "door" | "ask" | "jobfound" | "jobdone" | "joblost" | "dash";
export interface GameEvent { kind: EventKind; x: number; y: number; z: number; size: number; id?: string }

export type ContextAction = "takedown" | "shove" | "hide" | "leave" | "climb" | "zip" | "take" | "tamper" | "read" | "ask" | "door" | null;

/** Everything the player can be doing. There is one of these at a time, and `CANCEL` says how soon you can break out of it. */
export type PlayerState = "idle" | "walk" | "sneak" | "run" | "blend" | "hidden" | "hang" | "parry" | MoveKind;
/** How far through each move (0..1) a new button press takes over. 1 means it has to finish. */
export const CANCEL: Record<MoveKind, number> = {
  vault: 1, mantle: 1, leap: 1, drop: 1, wallrun: 1, swing: 1, // in the air: Guard turns the landing into a roll
  climb: 0.05, climbDown: 0.05, zip: 0.05, // Guard lets go and jumps
  dodge: 0.6, jab: 0.5, sweep: 0.55, kick: 0.55, takedown: 0.6,
};

export interface Checkpoint {
  x: number; y: number; z: number; time: number; lures: number;
  done: string[]; letters: string[]; downed: number[]; jobs?: string[];
  stats: { detections: number; takedowns: number };
}

export function rngFrom(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const DT = 1 / 60;
const CALM = new Set<MoveKind>(["dodge", "jab", "sweep", "kick", "takedown"]); // no landing at the end of these

export class Sim {
  readonly world: World; readonly nav: Nav; readonly rng: () => number;
  guards: Guard[] = [];
  readonly hideSpots: { x: number; y: number; z: number }[];
  player = {
    x: 0, y: 0, z: 0, face: Math.PI / 2, speed: 0, hp: 3, hidden: false, sneaking: false, running: false, blending: false, safe: 0,
    move: null as (Move & { t: number; x0: number; y0: number; z0: number }) | null,
    grip: null as Hang | null, // hanging from an edge
    boost: 0, rolled: false, // a burst of speed, and whether this landing will be a roll
    parry: 9, counter: 0, chain: 0, turtle: 0, struck: false, // seconds since Guard; seconds left to hit back or chain; blocks in a row
    tool: "tube" as Tool, finish: null as TakedownId | null, // what the next takedown uses, and the last one done
    profile: 0, crime: 0, // how much you stand out, 0..1; seconds since you did something nobody should see
  };
  readonly crowd: Crowd; readonly jobs: Jobs; readonly helpers: (Helper & { rest: number })[];
  streak: { kind: Blow | ""; n: number } = { kind: "", n: 0 };
  wanted = 0; // city only: seconds until they stop looking for you
  pending = false; // something worth saving happened; save once it is quiet
  trap: ReturnType<typeof shovable> = null; // a guard you could shove into something
  /** Do we know where the target is? Missions with things to overhear keep it from you until you find out, or see for yourself. */
  knows = true;
  private calm = 0; private gap = 0; private next: "hit" | null = null; private letGo = 0;
  time = 0; lures = 2; done: string[] = []; letters: string[] = [];
  stats = { detections: 0, takedowns: 0 };
  events: GameEvent[] = [];
  status: "play" | "caught" | "won" = "play";
  downpour = false;
  hold = 0; // progress of the current objective hold, 0..1
  context: ContextAction = null;
  checkpoint: Checkpoint;
  flying: { x: number; y: number; z: number; t: number; x0: number; y0: number; z0: number } | null = null;
  private stride = 0; private push = 0; private exitTold = false;

  constructor(readonly level: Level, readonly upgrades: Upgrades = {}, public difficulty = 1, from?: Checkpoint | null, seed = 7) {
    this.world = new World(level);
    this.nav = new Nav(this.world);
    this.rng = rngFrom(seed);
    this.hideSpots = level.boxes.filter((b) => b.hide).map((b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: b.z0 }));
    this.helpers = level.helpers.map((h) => ({ ...h, rest: 0 }));
    this.crowd = new Crowd(this);
    this.jobs = new Jobs(this);
    this.checkpoint = from ?? { ...level.spawn, time: 0, lures: 2 + (upgrades.lures ?? 0), done: [], letters: [], downed: [], stats: { detections: 0, takedowns: 0 } };
    this.restore();
  }

  get maxHp() { return T.hp + (this.upgrades.wind ?? 0); }
  /** 0..1 through the current dry or wet spell, for the rain gauge. */
  get rainClock() {
    const { dry, wet, firstRain } = this.level, t = this.time - firstRain;
    if (t < 0) return { wet: false, part: this.time / firstRain };
    const c = t % (dry + wet);
    return c < wet ? { wet: true, part: c / wet } : { wet: false, part: (c - wet) / dry };
  }

  restore() {
    const c = this.checkpoint, p = this.player;
    Object.assign(p, { x: c.x, y: c.y, z: c.z, speed: 0, hp: this.maxHp, hidden: false, sneaking: false, running: false, blending: false, safe: 0, move: null, grip: null, boost: 0, rolled: false, parry: 9, counter: 0, chain: 0, turtle: 0, finish: null, profile: 0, crime: 0 });
    Object.assign(this, { wanted: 0, pending: false, trap: null, calm: 0, gap: 0, next: null, streak: { kind: "", n: 0 }, jobs: new Jobs(this, c.jobs), knows: this.level.open || !this.level.jobs.length });
    this.time = c.time; this.lures = c.lures; this.done = [...c.done]; this.letters = [...c.letters]; this.stats = { ...c.stats };
    this.guards = this.level.guards.map((g) => new Guard(g, this));
    for (const g of this.guards) if (c.downed.includes(g.id) || c.jobs?.includes(g.name)) { g.knockOut(); g.gone = this.level.open; }
    this.status = "play"; this.hold = 0; this.events = []; this.flying = null; this.exitTold = false; this.context = null;
    this.downpour = this.rainClock.wet;
  }

  save() {
    const p = this.player;
    this.checkpoint = {
      x: p.x, y: p.y, z: p.z, time: this.time, lures: this.lures, done: [...this.done], letters: [...this.letters],
      downed: this.level.open ? [] : this.guards.filter((g) => g.down).map((g) => g.id), jobs: [...this.jobs.done], stats: { ...this.stats },
    };
    this.emit("checkpoint", p.x, p.y, p.z);
  }

  emit(kind: EventKind, x: number, y: number, z: number, size = 0, id?: string) { this.events.push({ kind, x, y, z, size, id }); }

  noise(x: number, y: number, z: number, radius: number) {
    const r = this.downpour ? radius * 0.5 : radius;
    if (r < 0.5) return;
    this.emit("noise", x, y, z, r);
    for (const g of this.guards) if (Math.hypot(g.x - x, g.y - y) < (Math.abs(g.z - z) > 1 ? r * 0.7 : r)) g.hear({ x, y });
  }

  /** Objectives the player can do now. Step 2 waits until every step 1 is finished. */
  get open(): Objective[] {
    const left = this.level.objectives.filter((o) => !this.done.includes(o.id));
    const step = Math.min(...left.map((o) => o.step));
    return left.filter((o) => o.step === step);
  }

  get chased() { return this.guards.some((g) => g.state === "chase"); }

  get state(): PlayerState {
    const p = this.player;
    if (p.move) return p.move.kind;
    if (p.hidden) return "hidden";
    if (p.grip) return "hang";
    if (p.parry < T.fight.parry) return "parry";
    if (p.blending) return "blend";
    return p.speed < 0.1 ? "idle" : p.running ? "run" : p.sneaking ? "sneak" : "walk";
  }

  /** Would a guard mind you being here at all? In a mission, always. In the city, only if you broke a rule. */
  get trespass() {
    const p = this.player;
    return !this.level.open || this.wanted > 0 || p.crime > 0 || this.hold > 0 || !!this.world.zone("private", p.x, p.y, p.z);
  }
  /** How much of a guard's attention you earn: all of it when trespassing, otherwise only for standing out. */
  get standout() { return this.trespass ? 1 : Math.max(0, this.player.profile - T.profile.low) * 1.3; }

  /** Only a couple of guards swing at once. May this one start? */
  turn(g: Guard) {
    if (this.gap > 0 || this.guards.filter((q) => q !== g && q.aim > 0 && q.type !== "spotter" && !q.flies).length >= T.fight.attackers) return false;
    if (Math.hypot(g.x - this.player.x, g.y - this.player.y) < T.fight.reach) this.gap = 0.4;
    return true;
  }

  hurt(by: Guard, heavy = false, bolt = false) {
    const p = this.player;
    if (p.safe > 0 || this.status !== "play" || !defend(this, by, heavy, bolt)) return;
    p.hp--; p.safe = 1.5; this.hold = 0; this.calm = 0; p.chain = 0;
    this.emit("hurt", p.x, p.y, p.z);
    if (p.hp > 0) return;
    this.status = "caught";
    this.emit("caught", by.x, by.y, by.z);
  }

  /** A guard is out of it. */
  fell(g: Guard) {
    g.knockOut(); this.stats.takedowns++; this.player.crime = 3; this.streak = { kind: "", n: 0 };
    this.crowd.scare(g.x, g.y, g.z, 3);
    const o = this.open.find((q) => q.kind === "target" && q.id === g.name);
    if (o) this.finish(o.id, g.x, g.y, g.z);
  }

  flushOut() { if (this.player.hidden) { this.player.hidden = false; this.emit("unhide", this.player.x, this.player.y, this.player.z); } }

  tick(input: Input) {
    if (this.status !== "play") return;
    this.time += DT;
    const wet = this.rainClock.wet;
    if (wet !== this.downpour) { this.downpour = wet; this.emit(wet ? "downpour" : "drizzle", 0, 0, 0); }
    this.movePlayer(input);
    this.act(input);
    if (this.flying && (this.flying.t += DT / 0.55) >= 1) {
      const f = this.flying; this.flying = null;
      this.emit("chirp", f.x, f.y, f.z);
      this.noise(f.x, f.y, f.z, T.lureRadius);
      for (const g of this.guards) if (!g.down && Math.hypot(g.x - f.x, g.y - f.y) < (g.flies ? 2.1 : 1.1) && (g.flies || Math.abs(g.z - f.z) < 1)) { // right in the ear
        if (g.flies) { g.knockOut(); g.gone = true; g.z = Math.max(0, this.world.support(g.x, g.y, 6)); this.emit("slam", g.x, g.y, g.z, 0, "drone"); } else { g.stun = T.fight.chirpStun; g.aim = 0; }
      }
    }
    const p = this.player, near = (g: Guard) => !this.level.open || (Math.abs(g.x - p.x) < 26 && Math.abs(g.y - p.y) < 26); // in the city, far-off guards stand still
    this.guards.forEach((g, i) => {
      if (near(g)) g.tick(DT);
      else if (g.down && !this.jobs.done.includes(g.name)) this.guards[i] = new Guard(this.level.guards.find((q) => q.id === g.id)!, this); // someone else takes over the round
    });
    this.crowd.tick(DT);
    this.jobs.tick();
    if (!this.knows) this.knows = this.jobs.done.length > 0 || this.guards.some((g) => g.type === "target" && (g.down || (Math.hypot(g.x - p.x, g.y - p.y) < 9 && this.world.sees(p.x, p.y, p.z + 1.2, g.x, g.y, g.z + 1.2))));
    this.mood();
    for (const l of this.level.letters) if (!this.letters.includes(l.id) && Math.hypot(l.x - p.x, l.y - p.y) < 0.8 && Math.abs(l.z - p.z) < 0.5) { this.letters.push(l.id); this.emit("letter", l.x, l.y, l.z, 0, l.id); }
    if (this.pending && !this.chased && !p.move && !p.grip && !p.hidden) { this.pending = false; this.save(); }
    if (!this.open.length && !this.level.open) {
      const e = this.level.exit;
      if (!this.exitTold) { this.exitTold = true; this.emit("exit", e.x, e.y, e.z); }
      if (Math.hypot(e.x - p.x, e.y - p.y) < 1.1 && Math.abs(e.z - p.z) < 0.5 && !p.move && !this.chased) { this.status = "won"; this.emit("won", p.x, p.y, p.z); }
    }
  }

  /** Things that change slowly: standing out, being wanted, getting your breath back. */
  private mood() {
    const p = this.player, P = T.profile;
    this.gap = Math.max(0, this.gap - DT);
    p.counter = Math.max(0, p.counter - DT); p.chain = Math.max(0, p.chain - DT); p.crime = Math.max(0, p.crime - DT);
    for (const h of this.helpers) h.rest = Math.max(0, h.rest - DT);
    const want = p.crime > 0 ? 1 : p.move || p.grip ? P.climb : p.running ? P.run : p.hidden || p.blending || p.speed < 0.1 ? 0 : p.sneaking ? P.sneak : P.walk;
    p.profile = want > p.profile ? Math.min(want, p.profile + P.up * DT) : Math.max(want, p.profile - P.down * DT);
    if (this.chased) { if (!this.wanted && this.level.open) this.emit("wanted", p.x, p.y, p.z); this.wanted = T.wanted; this.calm = 0; }
    else {
      if (this.wanted > 0 && (this.wanted = Math.max(0, this.wanted - DT)) === 0 && this.level.open) this.emit("clear", p.x, p.y, p.z);
      p.turtle = 0; this.calm += DT;
      if (p.hp < this.maxHp && this.calm > T.fight.calm) { p.hp++; this.calm = T.fight.calm - T.fight.heal; this.emit("heal", p.x, p.y, p.z); }
    }
    this.trap = shovable(this);
  }

  private quiet(r: number) { return r * (1 - [0, 0.25, 0.45][this.upgrades.soles ?? 0]); }

  private movePlayer(input: Input) {
    const p = this.player, w = this.world;
    p.safe = Math.max(0, p.safe - DT); p.boost = Math.max(0, p.boost - DT); p.parry = Math.min(9, p.parry + DT);
    if (p.move) {
      const m = p.move;
      m.t = Math.min(1, m.t + DT / m.secs);
      const e = m.kind === "climb" || m.kind === "climbDown" ? m.t : m.t * m.t * (3 - 2 * m.t);
      if (m.kind === "climb") { const up = Math.min(1, m.t / 0.88), on = Math.max(0, (m.t - 0.88) / 0.12); p.x = m.x0 + (m.x - m.x0) * on; p.y = m.y0 + (m.y - m.y0) * on; p.z = m.z0 + (m.z - m.z0) * up; }
      else if (m.kind === "climbDown") { const off = Math.min(1, m.t / 0.12), dn = Math.max(0, (m.t - 0.12) / 0.88); p.x = m.x0 + (m.x - m.x0) * off; p.y = m.y0 + (m.y - m.y0) * off; p.z = m.z0 + (m.z - m.z0) * dn; }
      else {
        const arc = { leap: 0.9, vault: 0.75, mantle: 0.15, drop: 0.25, wallrun: 0.45, swing: 0.5, zip: -0.35, dodge: 0.12, kick: 0.1 }[m.kind as string] ?? 0;
        p.x = m.x0 + (m.x - m.x0) * e; p.y = m.y0 + (m.y - m.y0) * e;
        p.z = (m.kind === "drop" ? m.z0 + (m.z - m.z0) * m.t * m.t : m.z0 + (m.z - m.z0) * e) + Math.sin(m.t * Math.PI) * arc;
      }
      if (isBlow(m.kind) && !p.struck && m.t >= 0.45) { p.struck = true; connect(this, m.kind); }
      if (m.kind === "zip") { p.x = m.x0 + (m.x - m.x0) * m.t; p.y = m.y0 + (m.y - m.y0) * m.t; }
      if (m.t >= 1) {
        const air = m.kind === "drop" || m.kind === "leap" || m.kind === "swing" || m.kind === "wallrun" || m.kind === "zip";
        p.move = null; p.x = m.x; p.y = m.y; p.z = m.z;
        const fell = Math.max(0, m.z0 - m.z);
        if (!CALM.has(m.kind)) this.emit("land", p.x, p.y, p.z, fell);
        if (p.rolled || m.kind === "wallrun" || m.kind === "swing" || (m.kind === "mantle" && input.run)) p.boost = T.boost.secs;
        if (p.rolled) this.emit("roll", p.x, p.y, p.z);
        if (air) this.noise(p.x, p.y, p.z, this.quiet((T.noise.land + fell * T.noise.landPerUnit) * (p.sneaking ? 0.25 : p.rolled ? T.roll : 1)));
        else if (!CALM.has(m.kind) && m.kind !== "climb" && m.kind !== "climbDown" && !p.sneaking) this.noise(p.x, p.y, p.z, this.quiet(T.noise.mantle));
        p.rolled = false;
      }
      return;
    }
    if (p.grip) { this.hanging(input, p.grip); return; }
    const mag = Math.min(1, Math.hypot(input.x, input.y));
    if (p.hidden) { if (mag > 0.6) this.leaveHiding(input); return; }
    p.sneaking = input.sneak && !input.run;
    p.running = input.run && mag > 0.3;
    p.speed = 0;
    p.blending = !p.running && p.crime <= 0 && this.crowd.covers(p.x, p.y, p.z);
    if (mag < 0.15) { p.running = false; this.push = 0; this.stride = 0.2; return; }
    const dx = input.x / Math.hypot(input.x, input.y), dy = input.y / Math.hypot(input.x, input.y);
    p.face = Math.atan2(dy, dx);
    const max = (p.running ? T.run * (p.boost > 0 ? T.boost.run : 1) : p.sneaking ? T.sneak : T.walk) * (p.parry < T.fight.parry ? 0.4 : 1);
    const step = max * (p.running ? 1 : mag) * DT;
    const ox = p.x, oy = p.y;
    if (w.canStand(p.x + dx * step, p.y + dy * step, p.z)) { p.x += dx * step; p.y += dy * step; }
    else {
      if (w.canStand(p.x + dx * step, p.y, p.z)) p.x += dx * step;
      if (w.canStand(p.x, p.y + dy * step, p.z)) p.y += dy * step;
    }
    const s = this.world.support(p.x, p.y, p.z); if (s >= 0) p.z = s;
    const got = ((p.x - ox) * dx + (p.y - oy) * dy) / step;
    p.speed = Math.hypot(p.x - ox, p.y - oy) / DT;
    // Head-on contact acts at once; a glancing one (up to about 45 degrees) has to be held a moment.
    if (got < 0.6 && (p.running || p.sneaking)) {
      this.push += DT;
      if (this.push > (p.sneaking ? 0.3 : got < 0.3 ? 0.03 : 0.14)) {
        const m = w.plan(p.x, p.y, p.z, dx, dy, p.running), h = p.sneaking && m?.kind !== "climb" && m?.kind !== "climbDown" && m?.kind !== "vault" && m?.kind !== "mantle" ? w.hang(p.x, p.y, p.z, dx, dy) : null;
        if (h) this.grab(h); else if (m) this.begin(m);
      }
    } else this.push = 0;
    this.steps();
  }

  private grab(h: Hang) {
    const p = this.player;
    Object.assign(p, { x: h.x, y: h.y, z: h.z, grip: h, speed: 0, blending: false, face: Math.atan2(-h.ny, -h.nx) });
    this.push = 0; this.letGo = 0;
    this.emit("hang", p.x, p.y, p.z);
  }

  /** Holding an edge: shuffle along it, pull up, or keep pushing away to let go. */
  private hanging(input: Input, h: Hang) {
    const p = this.player, w = this.world, out = input.x * h.nx + input.y * h.ny, along = input.x * -h.ny + input.y * h.nx;
    p.speed = 0; p.running = false; p.sneaking = true;
    if (Math.abs(along) > 0.35 && Math.abs(along) > Math.abs(out)) {
      const s = Math.sign(along) * T.sneak * DT, to = { ...h, x: h.x - h.ny * s, y: h.y + h.nx * s };
      if (w.holds(to)) { p.grip = to; p.x = to.x; p.y = to.y; p.speed = T.sneak; }
    }
    this.letGo = Math.abs(out) > 0.5 ? this.letGo + DT : 0;
    if (this.letGo < 0.3) return;
    this.letGo = 0;
    if (out < 0) { // up and over
      const x = h.x - h.nx * 0.68, y = h.y - h.ny * 0.68;
      if (w.canStand(x, y, h.top)) { p.grip = null; this.begin({ kind: "mantle", x, y, z: h.top, secs: 0.45 }); }
    } else {
      const z = w.support(h.x, h.y, h.z);
      if (z >= 0 && h.z - z <= T.drop && w.canStand(h.x, h.y, z)) { p.grip = null; this.begin({ kind: "drop", x: h.x, y: h.y, z, secs: 0.2 + 0.12 * (h.z - z) }); }
    }
  }

  /** Guard: block standing still, dodge when pushing a way, let go when holding on, roll when landing. */
  private guard(input: Input) {
    const p = this.player, w = this.world, mag = Math.hypot(input.x, input.y), m = p.move;
    const dx = mag > 0.3 ? input.x / mag : p.grip ? p.grip.nx : m ? -Math.cos(p.face) : 0, dy = mag > 0.3 ? input.y / mag : p.grip ? p.grip.ny : m ? -Math.sin(p.face) : 0;
    if (m && !isBlow(m.kind)) {
      if (m.kind === "climb" || m.kind === "climbDown" || m.kind === "zip") { if (m.t > CANCEL[m.kind]) this.jumpOff(m.kind === "zip" && mag <= 0.3 ? -dx : dx, m.kind === "zip" && mag <= 0.3 ? -dy : dy); return; }
      if (m.kind !== "dodge" && m.kind !== "takedown") { p.rolled = true; return; }
      if (m.t < CANCEL[m.kind]) return;
    }
    if (p.grip) { this.jumpOff(dx, dy); return; }
    if (p.hidden) return;
    p.move = null;
    if (mag <= 0.3) { if (p.parry > 0.5) { p.parry = 0; if (this.chased) p.turtle++; } return; }
    for (let d = T.fight.dodge; d >= 0.8; d -= 0.2) {
      const x = p.x + dx * d, y = p.y + dy * d;
      let ok = true;
      for (let k = 0.3; k <= d && ok; k += 0.3) ok = w.canStand(p.x + dx * k, p.y + dy * k, p.z, 0.2);
      if (ok && w.canStand(x, y, p.z)) { this.begin({ kind: "dodge", x, y, z: p.z, secs: T.fight.dodgeSecs }); return; }
    }
    // No room to dodge: go over it, up it or off it instead.
    const way = w.plan(p.x, p.y, p.z, dx, dy, true) ?? w.eject(p.x, p.y, p.z, dx, dy);
    if (way) { this.begin(way); p.rolled = way.kind === "drop" || way.kind === "leap"; }
  }
  private jumpOff(dx: number, dy: number) {
    const p = this.player, m = this.world.eject(p.x, p.y, p.z, dx, dy);
    if (!m) return;
    p.grip = null; p.move = null; p.face = Math.atan2(dy, dx);
    this.begin(m);
  }

  /** Hit: finish someone who is open, or throw a jab. Held down it flows into a sweep; at a run it is a kick. */
  private swingAt(input: Input) {
    const p = this.player;
    if (p.move && !(isBlow(p.move.kind) && p.move.t >= CANCEL[p.move.kind]) && !(p.move.kind === "takedown" && p.move.t >= CANCEL.takedown)) { this.next = "hit"; return; }
    if (p.grip || p.hidden) { // reach out and pull someone in
      const g = this.guards.find((q) => !q.down && !q.flies && q.type !== "auditor" && Math.hypot(q.x - p.x, q.y - p.y) < 1.6 && (p.grip ? Math.abs(q.z - p.grip.top) < 0.4 : Math.abs(q.z - p.z) < 0.4) && q.state !== "chase");
      if (g && p.grip) takedown(this, g, "calm");
      else if (g) { p.crime = 0; g.gone = true; g.x = p.x; g.y = p.y; this.fell(g); this.emit("takedown", p.x, p.y, p.z, 0, "pull"); }
      return;
    }
    const done = finishable(this);
    if (done) { p.move = null; takedown(this, done.guard, done.mood); return; }
    p.move = null;
    strike(this, input.run && Math.hypot(input.x, input.y) > 0.3 ? "kick" : "jab", input);
  }

  begin(m: Move) {
    const p = this.player, fast = m.kind === "climb" || m.kind === "climbDown" ? 1 + 0.3 * (this.upgrades.hands ?? 0) : 1;
    p.move = { ...m, secs: m.secs / fast, t: 0, x0: p.x, y0: p.y, z0: p.z };
    p.face = m.kind === "climb" ? Math.atan2(m.y - p.y, m.x - p.x) : p.face;
    this.push = 0; this.hold = 0; p.blending = false;
    if (m.kind !== "takedown") this.emit(m.kind, p.x, p.y, p.z);
  }

  private steps() {
    const p = this.player;
    this.stride += p.speed * DT;
    if (this.stride < (p.running ? 1.35 : 0.85)) return;
    this.stride = 0;
    const loud = !!this.world.zone("puddle", p.x, p.y, p.z) || this.world.surface(p.x, p.y, p.z)?.skin === "metal";
    this.emit("step", p.x, p.y, p.z, p.sneaking ? 0.3 : p.running ? 1 : 0.6, loud ? "loud" : undefined);
    if (p.sneaking) return;
    if (p.running) this.noise(p.x, p.y, p.z, this.quiet(loud ? T.noise.runLoud : T.noise.run));
    else if (loud) this.noise(p.x, p.y, p.z, this.quiet(T.noise.walkLoud));
  }

  private leaveHiding(input: Input) {
    const p = this.player, h = this.hideSpots.find((s) => Math.hypot(s.x - p.x, s.y - p.y) < 0.1);
    const a = Math.atan2(input.y, input.x);
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) for (const d of [0.9, 1.2, 1.5]) {
      const x = p.x + Math.cos(a + turn) * d, y = p.y + Math.sin(a + turn) * d;
      if (this.world.canStand(x, y, h?.z ?? p.z)) { p.hidden = false; p.x = x; p.y = y; p.z = h?.z ?? p.z; this.emit("unhide", x, y, p.z); return; }
    }
  }

  /** The guard a takedown would hit right now: from behind, or by dropping from above. */
  private victim(): Guard | null {
    const p = this.player;
    if (p.hidden || p.move || p.grip) return null;
    let best: Guard | null = null, bd = 9;
    for (const g of this.guards) {
      if (g.down || g.flies) continue;
      const d = Math.hypot(g.x - p.x, g.y - p.y), above = p.z - g.z;
      if (g.state === "chase" && g.seeing) continue;
      if (above > 0.6 && above < 3.2 ? d > 2 : Math.abs(above) > 0.3 || d > 1.15) continue;
      if (above <= 0.6) {
        const a = Math.atan2(p.y - g.y, p.x - g.x) - g.face;
        if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.6 || g.type === "auditor") continue; // must be behind; auditors only from above
        if (!this.world.sees(p.x, p.y, p.z + 0.9, g.x, g.y, g.z + 0.9)) continue;
      }
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }

  private act(input: Input) {
    const p = this.player;
    if (p.move && isBlow(p.move.kind) && p.move.t >= 0.95 && input.hit && p.move.kind === "jab") { p.move = null; strike(this, "sweep", input); }
    if (input.hitPressed || (this.next && (!p.move || p.move.t >= CANCEL[p.move.kind]))) { this.next = null; this.swingAt(input); }
    if (input.guardPressed) this.guard(input);
    const ready = finishable(this), victim = this.victim(), trap = this.trap;
    const paper = this.chased ? null : this.jobs.read;
    const near = paper ? { id: paper.job.id, kind: "read" as const, secs: paper.job.secs, x: paper.x, y: paper.y, z: paper.job.z } : !this.chased && this.open.find((o) => o.kind !== "target" && // shake off a chase first, or sprinting would beat sneaking
      Math.hypot(o.x - p.x, o.y - p.y) < 1.15 && Math.abs(o.z - p.z) < 0.5);
    const hide = this.hideSpots.find((h) => Math.abs(h.z - p.z) < 0.4 && Math.hypot(h.x - p.x, h.y - p.y) < 1.35);
    const pipe = this.world.climbNear(p.x, p.y, p.z), zip = this.world.zipNear(p.x, p.y, p.z);
    const close = (q: { x: number; y: number; z: number }) => Math.abs(q.z - p.z) < 0.4 && Math.hypot(q.x - p.x, q.y - p.y) < 1.3;
    const helper = this.helpers.find((h) => h.rest <= 0 && close(h)), door = !this.chased && this.level.doors.find(close);
    this.context = p.move || p.grip ? null : p.hidden ? "leave" : trap ? "shove" : ready || victim ? "takedown" : near ? (near.kind as "take" | "tamper" | "read") : helper ? "ask" : door ? "door" : hide ? "hide" : zip ? "zip" : pipe ? "climb" : null;

    if (near && input.use && !p.move && !victim && !p.hidden && !p.grip) {
      if (this.hold === 0) this.emit("tamper", near.x, near.y, near.z);
      this.hold += (DT / near.secs) * (1 + 0.3 * (this.upgrades.hands ?? 0));
      p.speed = 0;
      if (this.hold >= 1) { this.hold = 0; if (paper) this.jobs.finish(near.id); else this.finish(near.id, near.x, near.y, near.z); }
    } else this.hold = 0;

    if (input.usePressed) {
      if (this.context === "leave") this.leaveHiding({ ...input, x: 0, y: 1 });
      else if (p.move || p.grip) { /* busy */ }
      else if (this.context === "shove" && trap) shove(this, trap.guard, trap.trap); // Use the street; Hit still finishes by hand
      else if (ready) takedown(this, ready.guard, ready.mood);
      else if (victim) takedown(this, victim, "calm");
      else if (this.context === "ask" && helper) this.ask(helper);
      else if (this.context === "door" && door) this.emit("door", p.x, p.y, p.z, 0, door.id);
      else if (this.context === "zip" && zip) {
        p.face = Math.atan2(zip.y1 - zip.y0, zip.x1 - zip.x0);
        this.begin({ kind: "zip", x: zip.x1, y: zip.y1, z: zip.z1, secs: Math.hypot(zip.x1 - zip.x0, zip.y1 - zip.y0) / T.zip + 0.15 });
      } else if (this.context === "hide" && hide) {
        // Diving in while someone is watching does not fool them.
        for (const g of this.guards) if (g.state === "chase" && g.seeing) g.known = { x: hide.x, y: hide.y };
        p.x = hide.x; p.y = hide.y; p.hidden = true; p.running = false; p.speed = 0; p.blending = false;
        this.emit("hide", p.x, p.y, p.z);
      } else if (this.context === "climb" && pipe) this.begin(this.world.climbMove(pipe.climb, pipe.up));
    }

    if (input.lurePressed && this.lures > 0 && !this.flying && !p.hidden && !p.move && !p.grip) {
      this.lures--;
      let x = p.x, y = p.y;
      for (let d = 0.4; d <= T.lureRange; d += 0.2) {
        const nx = p.x + Math.cos(p.face) * d, ny = p.y + Math.sin(p.face) * d;
        if (nx < 0.3 || ny < 0.3 || nx > this.level.w - 0.3 || ny > this.level.h - 0.3 || this.world.blocked(nx, ny, p.z + 0.9, 0.1)) break;
        x = nx; y = ny;
      }
      this.flying = { x, y, z: Math.max(0, this.world.support(x, y, p.z)), t: 0, x0: p.x, y0: p.y, z0: p.z + 1 };
      this.emit("lure", p.x, p.y, p.z);
    }
  }

  /** Friends in the street. One hides you, one fights for you, one runs for you. */
  private ask(h: Helper & { rest: number }) {
    const p = this.player, on = (g: Guard, r: number) => !g.down && !g.flies && Math.hypot(g.x - h.x, g.y - h.y) < r;
    h.rest = 40;
    if (h.kind === "busker") this.crowd.gather(h.x, h.y, h.z, 18);
    if (h.kind === "dockhand") this.guards.filter((g) => on(g, 9) && Math.abs(g.z - h.z) < 1).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y)).slice(0, 2).forEach((g, i) => { if (i) g.stun = 4; else { g.off(99); g.open = 5; } });
    if (h.kind === "runner") for (const g of this.guards) if (on(g, 18) && g.state !== "patrol") {
      const a = Math.atan2(h.y - p.y, h.x - p.x);
      g.distract({ x: Math.max(1, Math.min(this.level.w - 1, h.x + Math.cos(a) * 11)), y: Math.max(1, Math.min(this.level.h - 1, h.y + Math.sin(a) * 11)) }, 4);
    }
    this.emit("ask", h.x, h.y, h.z, 0, h.kind);
  }

  private finish(id: string, x: number, y: number, z: number) {
    this.done.push(id);
    this.emit("objective", x, y, z, 0, id);
    this.pending = true;
  }
}
