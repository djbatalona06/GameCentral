// People in the street. They stroll, gather to listen, and run from trouble. Standing among them hides you;
// so does having them between you and a guard. They use their own dice, so guards behave the same with or without them.
import type { Zone } from "./level";
import { rngFrom, type Sim } from "./sim";
import { T } from "./tuning";

export interface Folk {
  x: number; y: number; z: number; face: number; look: number; moving: boolean;
  mode: "stroll" | "gather" | "flee"; home: Zone | null; until: number; to: { x: number; y: number } | null; wait: number;
}
const FAR = 26; // nobody bothers to move further from the player than this

export class Crowd {
  folk: Folk[] = [];
  private rng: () => number;
  constructor(private sim: Sim, seed = 41) {
    this.rng = rngFrom(seed);
    const { level, world } = sim;
    const add = (home: Zone | null, x: number, y: number, z: number) => this.folk.push({ x, y, z, face: this.rng() * 6.28, look: Math.floor(this.rng() * 1000), moving: false, mode: "stroll", home, until: 0, to: null, wait: this.rng() * 5 });
    for (const q of level.zones) {
      if (q.kind !== "crowd") continue;
      for (let n = Math.min(14, Math.max(4, Math.round(q.rx * q.ry * 2.2))); n > 0; n--) for (let tries = 0; tries < 9; tries++) {
        const { x, y } = this.inside(q);
        if (world.canStand(x, y, q.z, 0.2)) { add(q, x, y, q.z); break; }
      }
    }
    if (level.open) for (let n = Math.round((level.w * level.h) / 130); n > 0; n--) for (let tries = 0; tries < 20; tries++) {
      const x = this.rng() * level.w, y = this.rng() * level.h;
      if (world.canStand(x, y, 0, 0.3) && !world.zone("private", x, y, 0) && !world.zone("quiet", x, y, 0)) { add(null, x, y, 0); break; }
    }
  }

  private inside(q: Zone) { return { x: q.x + (this.rng() * 2 - 1) * q.rx * 0.9, y: q.y + (this.rng() * 2 - 1) * q.ry * 0.9 }; }

  /** How many calm people are close enough to get lost among. */
  density(x: number, y: number, z: number) {
    let n = 0;
    for (const f of this.folk) if (f.mode !== "flee" && Math.abs(f.z - z) < 0.6 && Math.abs(f.x - x) < T.crowd.near && Math.hypot(f.x - x, f.y - y) < T.crowd.near) n++;
    return n;
  }

  /** Can someone hide in the crowd here? A crowd that has been scared off hides nobody. */
  covers(x: number, y: number, z: number) {
    const q = this.sim.world.zone("crowd", x, y, z);
    if (q) { let all = 0, gone = 0; for (const f of this.folk) if (f.home === q) { all++; if (f.mode === "flee") gone++; } if (gone * 2 <= all) return true; }
    return this.density(x, y, z) >= T.crowd.enough;
  }

  /** How many bodies stand between two points. */
  between(ax: number, ay: number, bx: number, by: number, z: number) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let n = 0;
    if (len > 1) for (const f of this.folk) {
      if (Math.abs(f.z - z) > 0.6) continue;
      const on = ((f.x - ax) * dx + (f.y - ay) * dy) / len;
      if (on > 0.5 && on < len - 0.4 && Math.abs((f.x - ax) * dy - (f.y - ay) * dx) / len < 0.3) n++;
    }
    return n;
  }

  scare(x: number, y: number, z: number, r: number = T.crowd.scare) {
    let any = false;
    for (const f of this.folk) if (Math.abs(f.z - z) < 2 && Math.hypot(f.x - x, f.y - y) < r) {
      if (f.mode !== "flee") any = true;
      const a = Math.atan2(f.y - y, f.x - x);
      f.mode = "flee"; f.until = this.sim.time + T.crowd.scared; f.to = { x: f.x + Math.cos(a) * 7, y: f.y + Math.sin(a) * 7 }; f.wait = 0;
    }
    if (any) this.sim.emit("flee", x, y, z);
  }

  gather(x: number, y: number, z: number, secs: number) {
    let ring = 0;
    for (const f of this.folk) if (f.mode === "stroll" && Math.abs(f.z - z) < 0.6 && Math.hypot(f.x - x, f.y - y) < 11 && ring < 12) {
      const a = ring * 2.4, r = 0.9 + ring * 0.13; ring++;
      f.mode = "gather"; f.until = this.sim.time + secs; f.to = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }; f.wait = 0;
    }
    return ring;
  }

  tick(dt: number) {
    const { world, player: p, time } = this.sim;
    for (const f of this.folk) {
      f.moving = false;
      if (Math.abs(f.x - p.x) > FAR || Math.abs(f.y - p.y) > FAR) continue;
      if (f.mode !== "stroll" && time > f.until) { f.mode = "stroll"; f.to = f.home ? this.inside(f.home) : null; f.wait = 0; }
      if (f.wait > 0) { f.wait -= dt; continue; }
      if (!f.to) {
        if (f.home) f.to = this.inside(f.home);
        else { const a = this.rng() * 6.28, d = 3 + this.rng() * 7; f.to = { x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d }; }
      }
      const dx = f.to.x - f.x, dy = f.to.y - f.y, d = Math.hypot(dx, dy), s = (f.mode === "flee" ? 3.4 : f.mode === "gather" ? 1.7 : 0.8) * dt;
      if (d < 0.1) { f.to = null; f.wait = f.mode === "stroll" ? 1 + this.rng() * 6 : f.mode === "gather" ? 1 : 0; if (f.mode === "gather") f.to = { x: f.x, y: f.y }; continue; }
      const nx = f.x + (dx / d) * s, ny = f.y + (dy / d) * s;
      f.face = Math.atan2(dy, dx);
      if (world.canStand(nx, ny, f.z, 0.2)) { f.x = nx; f.y = ny; f.moving = true; }
      else if (f.mode === "stroll" && f.home && !world.zone("crowd", f.x, f.y, f.z)) { f.x += (dx / d) * s; f.y += (dy / d) * s; f.moving = true; } // squeeze past things on the way home
      else { f.to = null; f.wait = f.mode === "flee" ? 0 : 0.4; if (f.mode === "flee") { const a = this.rng() * 6.28; f.to = { x: f.x + Math.cos(a) * 3, y: f.y + Math.sin(a) * 3 }; } }
    }
  }
}
