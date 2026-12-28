// One guard: what it notices, and what it does about it.
// Patrol -> Suspicious -> Investigate -> Chase -> Search -> Return. Guards only ever know where you
// WERE last seen or heard, never where you are.
import type { GuardSpawn } from "./level";
import type { Sim } from "./sim";
import { LEVEL, T, type Archetype } from "./tuning";

export type GuardState = "patrol" | "suspicious" | "investigate" | "chase" | "search" | "return" | "down";
type P = { x: number; y: number };

const turnTo = (a: number, b: number, by: number) => {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + Math.max(-by, Math.min(by, d));
};

export class Guard {
  readonly id: number; readonly type: Archetype; readonly name: string; readonly z: number;
  x: number; y: number; face: number;
  state: GuardState = "patrol";
  meter = 0; // 0..1, how sure it is that it sees you
  seeing = false;
  known: P = { x: 0, y: 0 };
  moving = false;
  aim = 0; // 0..1 while lining up a shot or a grab
  jumpy = 0;
  private leg = 0; private step = 1; private wait = 0; private clock = 0; private unseen = 9;
  private route: P[] = []; private repath = 0; private spots: P[] = []; private cooldown = 0; private look = 0; private wakes = 0;

  constructor(private spawn: GuardSpawn, private sim: Sim) {
    this.id = spawn.id; this.type = spawn.type; this.name = spawn.name;
    this.x = spawn.path[0].x; this.y = spawn.path[0].y; this.z = spawn.type === "drone" ? 6 : spawn.z;
    this.face = spawn.face;
  }

  get down() { return this.state === "down"; }
  get flies() { return this.type === "drone"; }
  /** How far it sees right now, rain included. The screen draws this same number. */
  get range() { return T.sight[this.type].far * (this.sim.downpour && !this.flies ? T.rainRange : 1); }
  get near() { return T.sight[this.type].near * (this.sim.downpour && !this.flies ? T.rainRange : 1); }

  /** How fast this guard is noticing the player, per second. 0 means it cannot see them. */
  notice(): number {
    const { sim } = this, p = sim.player, s = T.sight[this.type];
    if (p.hidden) return 0;
    const dx = p.x - this.x, dy = p.y - this.y, dist = Math.hypot(dx, dy);
    const lamp = sim.world.zone("light", p.x, p.y, p.z);
    const stretch = p.sneaking ? 0.88 : 1; // never above 1: guards must not see past the shape on screen
    const far = this.range * stretch, near = this.near * stretch;
    if (dist > far) return 0;
    // People on the street do not look up: only one storey of difference counts. Spotters look down on everything.
    const dz = p.z - this.z;
    if (this.type === "spotter" ? dz > LEVEL * 1.1 : !this.flies && Math.abs(dz) > LEVEL * 1.1) return 0;
    if (sim.downpour && p.z >= LEVEL * 3 - 0.1 && dist > T.ceiling) return 0;
    const off = dist < 0.6 ? 0 : Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - this.face), Math.cos(Math.atan2(dy, dx) - this.face)));
    const focal = off < s.farArc, side = off < s.nearArc && dist < near;
    if (!focal && !side) return 0;
    const chest = p.z + (p.sneaking ? 0.6 : 0.95);
    if (!sim.world.sees(this.x, this.y, this.z + (this.flies ? 0 : 1.3), p.x, p.y, chest)) return 0;
    let rate = focal ? 2.3 - 1.7 * (dist / far) : 1.1 - 0.7 * (dist / near);
    rate *= s.rate * sim.difficulty;
    if (lamp) rate *= T.light;
    if (p.sneaking) rate *= T.sneakSeen;
    if (p.running) rate *= T.runSeen;
    if (this.jumpy > 0) rate *= 1.4;
    if (sim.downpour) rate *= 1 - 0.25 * (sim.upgrades.coat ?? 0);
    if (p.blending && this.state !== "chase" && (this.type !== "auditor" || sim.upgrades.crowd)) rate *= T.crowdSeen;
    return rate;
  }

  /** A noise reached this guard. */
  hear(at: P) {
    if (this.flies || this.down || this.state === "chase") return;
    this.known = { ...at };
    if (this.state === "investigate" || this.state === "search") { this.go("investigate"); return; }
    this.go("suspicious");
    this.meter = Math.max(this.meter, T.suspicious);
  }

  knockOut() { this.state = "down"; this.meter = 0; this.moving = false; this.seeing = false; this.aim = 0; }

  private go(state: GuardState) {
    if (state === this.state && state !== "investigate") return;
    const was = this.state;
    this.state = state; this.clock = 0; this.route = []; this.repath = 0; this.aim = 0;
    if (state === "suspicious") this.sim.emit("huh", this.x, this.y, this.z);
    if (state === "chase") {
      this.sim.emit("alert", this.x, this.y, this.z);
      if (was !== "search") this.sim.stats.detections++;
      for (const g of this.sim.guards) {
        if (g !== this && !g.down && g.state !== "chase" && Math.hypot(g.x - this.x, g.y - this.y) < T.callRadius[this.type]) {
          g.known = { ...this.known };
          g.go("investigate");
        }
      }
    }
    if (state === "search") {
      this.spots = [];
      const rng = this.sim.rng;
      for (let i = 0; i < 4; i++) { const a = rng() * 6.28, r = 1.5 + rng() * 3; this.spots.push({ x: this.known.x + Math.cos(a) * r, y: this.known.y + Math.sin(a) * r }); }
      // Look inside the nearest hiding place, but only if you were chased into that area.
      const spot = this.sim.hideSpots.filter((h) => Math.hypot(h.x - this.known.x, h.y - this.known.y) < (this.type === "auditor" ? 4 : 1.8))[0];
      if (spot) this.spots.unshift(spot);
    }
    if (state === "return") this.jumpy = T.jumpyTime;
  }

  tick(dt: number) {
    if (this.down) return;
    const { sim } = this, p = sim.player;
    this.clock += dt;
    this.jumpy = Math.max(0, this.jumpy - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.moving = false;

    const rate = this.notice();
    this.seeing = rate > 0;
    if (this.seeing) {
      this.meter = Math.min(1, this.meter + rate * dt);
      this.unseen = 0;
      if (this.meter > 0.2) this.known = { x: p.x, y: p.y };
    } else {
      this.unseen += dt;
      if (this.unseen > T.forgetDelay && this.state !== "chase") this.meter = Math.max(this.state === "investigate" || this.state === "suspicious" ? 0.2 : 0, this.meter - T.forget * dt);
    }
    if (this.meter >= 1 && this.state !== "chase") this.go("chase");
    else if (this.meter >= T.suspicious && (this.state === "patrol" || this.state === "return")) this.go("suspicious");

    // Finding a knocked-out workmate.
    if (!this.flies && this.state !== "chase" && this.state !== "investigate") {
      for (const g of sim.guards) if (g.down && g.z === this.z && this.canSeeSpot(g.x, g.y)) { this.known = { x: g.x, y: g.y }; this.wakes = g.id; this.go("investigate"); break; }
    }

    switch (this.state) {
      case "patrol": this.patrol(dt); break;
      case "suspicious":
        this.turn(this.known, dt * 5);
        if (this.clock > 1.3) this.go("investigate");
        break;
      case "investigate":
        if (this.clock > 16) this.go("return");
        else if (this.walk(this.known, T.speed.investigate, dt)) {
          this.wake();
          this.sweep(dt);
          if (this.look > 2.6) { this.look = 0; this.go("return"); }
        } else this.look = 0;
        break;
      case "chase": this.chase(dt); break;
      case "search":
        this.meter = Math.max(this.meter, 0.3);
        if (this.clock > T.searchTime || !this.spots.length) { this.go("return"); break; }
        if (this.walk(this.spots[0], T.speed.investigate, dt)) {
          const s = this.spots[0];
          if (p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 1) { sim.flushOut(); this.meter = 1; this.known = { x: p.x, y: p.y }; this.go("chase"); break; }
          this.sweep(dt);
          if (this.look > 1.2) { this.look = 0; this.spots.shift(); this.route = []; this.repath = 0; }
        } else this.look = 0;
        break;
      case "return":
        if (this.walk(this.spawn.path[this.leg], T.speed.patrol * 1.2, dt)) this.go("patrol");
        break;
    }
    if (this.state !== "patrol" && this.state !== "return" && this.spawn.path.length === 1 && this.type === "spotter") { this.x = this.spawn.path[0].x; this.y = this.spawn.path[0].y; }
  }

  private canSeeSpot(x: number, y: number) {
    const d = Math.hypot(x - this.x, y - this.y), a = Math.atan2(y - this.y, x - this.x) - this.face;
    return d < this.range * 0.85 && (d < 1.5 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < T.sight[this.type].nearArc) && this.sim.world.sees(this.x, this.y, this.z + 1.3, x, y, this.z + 0.3);
  }

  private wake() {
    const g = this.sim.guards.find((q) => q.id === this.wakes && q.down);
    this.wakes = 0;
    if (!g || g.type === "target" || Math.hypot(g.x - this.x, g.y - this.y) > 2) return;
    g.state = "return"; g.jumpy = this.jumpy = T.jumpyTime * 2; g.clock = 0; g.route = []; g.repath = 0;
    this.sim.emit("huh", g.x, g.y, g.z);
  }

  private patrol(dt: number) {
    const path = this.spawn.path;
    if (path.length === 1) { // standing post: look side to side
      this.face = this.spawn.face + Math.sin(this.sim.time * 0.55 + this.id) * (this.type === "spotter" ? 0.95 : 0.6);
      return;
    }
    if (this.wait > 0) { this.wait -= dt; this.face += Math.sin(this.wait * 3) * dt * 0.9; return; }
    if (!this.walk(path[this.leg], this.flies ? T.speed.drone : T.speed.patrol, dt)) return;
    this.wait = this.spawn.wait;
    if (this.spawn.loop) this.leg = (this.leg + 1) % path.length;
    else {
      if (this.leg + this.step < 0 || this.leg + this.step >= path.length) this.step *= -1;
      this.leg += this.step;
    }
    this.route = []; this.repath = 0;
  }

  private chase(dt: number) {
    const { sim } = this, p = sim.player;
    if (this.unseen > 2.6) { this.go("search"); return; }
    this.meter = 1;
    const d = Math.hypot(p.x - this.x, p.y - this.y);
    const shoots = this.type === "spotter" || this.flies;
    if (this.seeing) this.turn(p, dt * 8);
    if (this.type === "target") { this.walk(sim.level.exit, 2.2, dt); return; } // runs, does not fight
    if (shoots) {
      if (this.flies) this.walk(this.known, T.speed.droneChase, dt);
      if (this.seeing && this.cooldown <= 0) {
        this.aim += dt / 1.5;
        if (this.aim >= 1) { this.aim = 0; this.cooldown = 1.6; sim.emit("shot", this.x, this.y, this.z); sim.hurt(this); }
      } else if (!this.seeing) this.aim = Math.max(0, this.aim - dt * 2);
      if (this.type === "spotter") return;
    } else if (d < 0.85 && Math.abs(p.z - this.z) < 0.6 && !p.hidden) {
      this.aim += dt / 0.35;
      if (this.aim >= 1 && this.cooldown <= 0) { this.aim = 0; this.cooldown = 1.3; sim.hurt(this); }
    } else {
      this.aim = 0;
      if (this.cooldown < 0.9) this.walk(this.known, T.speed.chase, dt);
    }
  }

  private sweep(dt: number) { this.look += dt; this.face += Math.cos(this.look * 2.6) * dt * 2.2; }
  private turn(to: P, by: number) { if (!this.flies) this.face = turnTo(this.face, Math.atan2(to.y - this.y, to.x - this.x), by); }

  /** Steps towards a point. True once there (or as near as it can get). */
  private walk(to: P, speed: number, dt: number): boolean {
    if (this.flies) this.route = [to];
    else if ((this.repath -= dt) <= 0) {
      this.route = this.sim.nav.path(this, to, this.z);
      this.repath = this.state === "chase" ? 0.35 : 4;
    }
    while (this.route.length && Math.hypot(this.route[0].x - this.x, this.route[0].y - this.y) < 0.12) this.route.shift();
    if (!this.route.length) return true;
    const n = this.route[0], a = Math.atan2(n.y - this.y, n.x - this.x), d = Math.hypot(n.x - this.x, n.y - this.y);
    if (!this.flies && !(this.state === "chase" && this.seeing)) this.face = turnTo(this.face, a, dt * 6);
    const s = Math.min(d, speed * dt);
    this.x += Math.cos(a) * s; this.y += Math.sin(a) * s;
    this.moving = true;
    return false;
  }
}
