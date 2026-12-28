// The whole mission as plain data and rules, ticking 60 times a second. The screen only reads from this.
import { Guard } from "./guard";
import type { Level, Objective } from "./level";
import { Nav } from "./nav";
import { T, type Upgrades } from "./tuning";
import { World, type Move } from "./world";

export interface Input { x: number; y: number; run: boolean; sneak: boolean; use: boolean; usePressed: boolean; lurePressed: boolean }
export const idle = (): Input => ({ x: 0, y: 0, run: false, sneak: false, use: false, usePressed: false, lurePressed: false });

export type EventKind =
  | "step" | "noise" | "vault" | "mantle" | "leap" | "drop" | "land" | "climb" | "climbDown" | "huh" | "alert" | "shot" | "hurt" | "caught"
  | "takedown" | "hide" | "unhide" | "lure" | "chirp" | "objective" | "letter" | "downpour" | "drizzle" | "exit" | "won" | "checkpoint" | "tamper";
export interface GameEvent { kind: EventKind; x: number; y: number; z: number; size: number; id?: string }

export type ContextAction = "takedown" | "hide" | "leave" | "climb" | "take" | "tamper" | null;

export interface Checkpoint {
  x: number; y: number; z: number; time: number; lures: number;
  done: string[]; letters: string[]; downed: number[];
  stats: { detections: number; takedowns: number };
}

export function rngFrom(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const DT = 1 / 60;

export class Sim {
  readonly world: World; readonly nav: Nav; readonly rng: () => number;
  guards: Guard[] = [];
  readonly hideSpots: { x: number; y: number; z: number }[];
  player = {
    x: 0, y: 0, z: 0, face: Math.PI / 2, speed: 0, hp: 3, hidden: false, sneaking: false, running: false, blending: false, safe: 0,
    move: null as (Move & { t: number; x0: number; y0: number; z0: number }) | null, strike: 0,
  };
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
    Object.assign(p, { x: c.x, y: c.y, z: c.z, speed: 0, hp: this.maxHp, hidden: false, sneaking: false, running: false, blending: false, safe: 0, move: null, strike: 0 });
    this.time = c.time; this.lures = c.lures; this.done = [...c.done]; this.letters = [...c.letters]; this.stats = { ...c.stats };
    this.guards = this.level.guards.map((g) => new Guard(g, this));
    for (const g of this.guards) if (c.downed.includes(g.id)) g.knockOut();
    this.status = "play"; this.hold = 0; this.events = []; this.flying = null; this.exitTold = false; this.context = null;
    this.downpour = this.rainClock.wet;
  }

  save() {
    const p = this.player;
    this.checkpoint = {
      x: p.x, y: p.y, z: p.z, time: this.time, lures: this.lures, done: [...this.done], letters: [...this.letters],
      downed: this.guards.filter((g) => g.down).map((g) => g.id), stats: { ...this.stats },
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

  hurt(by: Guard) {
    const p = this.player;
    if (p.safe > 0 || this.status !== "play" || p.move) return;
    p.hp--; p.safe = 1.5; this.hold = 0;
    this.emit("hurt", p.x, p.y, p.z);
    if (p.hp > 0) return;
    this.status = "caught";
    this.emit("caught", by.x, by.y, by.z);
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
    }
    for (const g of this.guards) g.tick(DT);
    const p = this.player;
    for (const l of this.level.letters) if (!this.letters.includes(l.id) && Math.hypot(l.x - p.x, l.y - p.y) < 0.8 && Math.abs(l.z - p.z) < 0.5) { this.letters.push(l.id); this.emit("letter", l.x, l.y, l.z, 0, l.id); }
    if (!this.open.length) {
      const e = this.level.exit;
      if (!this.exitTold) { this.exitTold = true; this.emit("exit", e.x, e.y, e.z); }
      if (Math.hypot(e.x - p.x, e.y - p.y) < 1.1 && Math.abs(e.z - p.z) < 0.5 && !p.move && !this.chased) { this.status = "won"; this.emit("won", p.x, p.y, p.z); }
    }
  }

  private quiet(r: number) { return r * (1 - [0, 0.25, 0.45][this.upgrades.soles ?? 0]); }

  private movePlayer(input: Input) {
    const p = this.player, w = this.world;
    p.safe = Math.max(0, p.safe - DT); p.strike = Math.max(0, p.strike - DT);
    if (p.move) {
      const m = p.move;
      m.t = Math.min(1, m.t + DT / m.secs);
      const e = m.kind === "climb" || m.kind === "climbDown" ? m.t : m.t * m.t * (3 - 2 * m.t);
      if (m.kind === "climb") { const up = Math.min(1, m.t / 0.88), on = Math.max(0, (m.t - 0.88) / 0.12); p.x = m.x0 + (m.x - m.x0) * on; p.y = m.y0 + (m.y - m.y0) * on; p.z = m.z0 + (m.z - m.z0) * up; }
      else if (m.kind === "climbDown") { const off = Math.min(1, m.t / 0.12), dn = Math.max(0, (m.t - 0.12) / 0.88); p.x = m.x0 + (m.x - m.x0) * off; p.y = m.y0 + (m.y - m.y0) * off; p.z = m.z0 + (m.z - m.z0) * dn; }
      else {
        const arc = m.kind === "leap" ? 0.9 : m.kind === "vault" ? 0.75 : m.kind === "mantle" ? 0.15 : 0.25;
        p.x = m.x0 + (m.x - m.x0) * e; p.y = m.y0 + (m.y - m.y0) * e;
        p.z = (m.kind === "drop" ? m.z0 + (m.z - m.z0) * m.t * m.t : m.z0 + (m.z - m.z0) * e) + Math.sin(m.t * Math.PI) * arc;
      }
      if (m.t >= 1) {
        p.move = null; p.x = m.x; p.y = m.y; p.z = m.z;
        const fell = Math.max(0, m.z0 - m.z);
        this.emit("land", p.x, p.y, p.z, fell);
        if (m.kind === "drop" || m.kind === "leap") this.noise(p.x, p.y, p.z, this.quiet((T.noise.land + fell * T.noise.landPerUnit) * (p.sneaking ? 0.25 : 1)));
        else if (m.kind !== "climb" && m.kind !== "climbDown" && !p.sneaking) this.noise(p.x, p.y, p.z, this.quiet(T.noise.mantle));
      }
      return;
    }
    const mag = Math.min(1, Math.hypot(input.x, input.y));
    if (p.hidden) { if (mag > 0.6) this.leaveHiding(input); return; }
    p.sneaking = input.sneak && !input.run;
    p.running = input.run && mag > 0.3;
    p.speed = 0;
    p.blending = !p.running && !!w.zone("crowd", p.x, p.y, p.z);
    if (mag < 0.15) { p.running = false; this.push = 0; this.stride = 0.2; return; }
    const dx = input.x / Math.hypot(input.x, input.y), dy = input.y / Math.hypot(input.x, input.y);
    p.face = Math.atan2(dy, dx);
    const max = p.running ? T.run : p.sneaking ? T.sneak : T.walk;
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
        const m = w.plan(p.x, p.y, p.z, dx, dy, p.running);
        if (m) this.begin(m);
      }
    } else this.push = 0;
    this.steps();
  }

  private begin(m: Move) {
    const p = this.player, fast = m.kind === "climb" || m.kind === "climbDown" ? 1 + 0.3 * (this.upgrades.hands ?? 0) : 1;
    p.move = { ...m, secs: m.secs / fast, t: 0, x0: p.x, y0: p.y, z0: p.z };
    p.face = m.kind === "climb" ? Math.atan2(m.y - p.y, m.x - p.x) : p.face;
    this.push = 0; this.hold = 0; p.blending = false;
    this.emit(m.kind, p.x, p.y, p.z);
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
    if (p.hidden || p.move) return null;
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
    const victim = this.victim();
    const near = !this.chased && this.open.find((o) => o.kind !== "target" && // shake off a chase first, or sprinting would beat sneaking
      Math.hypot(o.x - p.x, o.y - p.y) < 1.15 && Math.abs(o.z - p.z) < 0.5);
    const hide = this.hideSpots.find((h) => Math.abs(h.z - p.z) < 0.4 && Math.hypot(h.x - p.x, h.y - p.y) < 1.35);
    const pipe = this.world.climbNear(p.x, p.y, p.z);
    this.context = p.move ? null : p.hidden ? "leave" : victim ? "takedown" : near ? (near.kind as "take" | "tamper") : hide ? "hide" : pipe ? "climb" : null;

    if (near && input.use && !p.move && !victim && !p.hidden) {
      if (this.hold === 0) this.emit("tamper", near.x, near.y, near.z);
      this.hold += (DT / near.secs) * (1 + 0.3 * (this.upgrades.hands ?? 0));
      p.speed = 0;
      if (this.hold >= 1) { this.hold = 0; this.finish(near.id, near.x, near.y, near.z); }
    } else this.hold = 0;

    if (input.usePressed) {
      if (this.context === "leave") this.leaveHiding({ ...input, x: 0, y: 1 });
      else if (victim) {
        const x0 = p.x, y0 = p.y, a = Math.atan2(victim.y - y0, victim.x - x0);
        p.face = a; p.strike = 0.5; victim.knockOut(); this.stats.takedowns++;
        if (p.z - victim.z > 0.6) { p.sneaking = true; this.begin({ kind: "drop", x: victim.x, y: victim.y, z: victim.z, secs: 0.38 }); }
        this.emit("takedown", victim.x, victim.y, victim.z);
        this.noise(victim.x, victim.y, victim.z, T.noise.takedown);
        const o = this.open.find((q) => q.kind === "target" && q.id === victim.name);
        if (o) this.finish(o.id, victim.x, victim.y, victim.z);
      } else if (this.context === "hide" && hide) {
        // Diving in while someone is watching does not fool them.
        for (const g of this.guards) if (g.state === "chase" && g.seeing) g.known = { x: hide.x, y: hide.y };
        p.x = hide.x; p.y = hide.y; p.hidden = true; p.running = false; p.speed = 0; p.blending = false;
        this.emit("hide", p.x, p.y, p.z);
      } else if (this.context === "climb" && pipe) this.begin(this.world.climbMove(pipe.climb, pipe.up));
    }

    if (input.lurePressed && this.lures > 0 && !this.flying && !p.hidden && !p.move) {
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

  private finish(id: string, x: number, y: number, z: number) {
    this.done.push(id);
    this.emit("objective", x, y, z, 0, id);
    if (!this.chased && !this.player.move) this.save();
  }
}
