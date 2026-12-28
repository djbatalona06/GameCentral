// Geometry: what can be stood on, what blocks the way, who can see whom, and which parkour move fits.
import type { Box, Climb, Level, Zone } from "./level";
import { T } from "./tuning";

const STEP = 0.2; // ledges this small are walked over
const TALL = 1.2; // body height used for collisions

export type MoveKind = "vault" | "mantle" | "leap" | "drop" | "climb" | "climbDown";
export interface Move { kind: MoveKind; x: number; y: number; z: number; secs: number }

export const inZone = (q: Zone, x: number, y: number) => {
  const dx = (x - q.x) / q.rx, dy = (y - q.y) / q.ry;
  return q.round ? dx * dx + dy * dy <= 1 : Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
};

export class World {
  private water: Zone[];
  readonly posts: { x: number; y: number }[];
  constructor(readonly level: Level) {
    this.water = level.zones.filter((q) => q.kind === "water");
    this.posts = level.deco.filter((d) => d.z === 0);
  }

  /** Height of the surface under a point, for someone whose feet are at z. -1 means open water. */
  support(x: number, y: number, z: number): number {
    let top = 0;
    for (const b of this.level.boxes) if (b.z1 > top && b.z1 <= z + STEP && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) top = b.z1;
    if (top === 0 && this.water.some((q) => inZone(q, x, y))) return -1;
    return top;
  }

  surface(x: number, y: number, z: number): Box | null {
    return this.level.boxes.find((b) => Math.abs(b.z1 - z) < STEP && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) ?? null;
  }

  blocked(x: number, y: number, z: number, r: number = T.radius): boolean {
    if (x < r || y < r || x > this.level.w - r || y > this.level.h - r) return true;
    for (const b of this.level.boxes) {
      if (b.z1 <= z + STEP || b.z0 >= z + TALL) continue;
      const dx = x - Math.max(b.x0, Math.min(b.x1, x)), dy = y - Math.max(b.y0, Math.min(b.y1, y));
      if (dx * dx + dy * dy < r * r) return true;
    }
    if (z < 0.5) for (const p of this.posts) if ((x - p.x) ** 2 + (y - p.y) ** 2 < (r + 0.12) ** 2) return true;
    return false;
  }

  canStand(x: number, y: number, z: number, r: number = T.radius): boolean {
    return Math.abs(this.support(x, y, z) - z) <= STEP && !this.blocked(x, y, z, r);
  }

  /** Straight line of sight in 3D. */
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const d = [bx - ax, by - ay, bz - az];
    const a = [ax, ay, az];
    for (const b of this.level.boxes) {
      const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
      let t0 = 0, t1 = 1;
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (a[i] <= lo[i] || a[i] >= hi[i]) t0 = 2; continue; }
        const p = (lo[i] - a[i]) / d[i], q = (hi[i] - a[i]) / d[i];
        t0 = Math.max(t0, Math.min(p, q));
        t1 = Math.min(t1, Math.max(p, q));
      }
      if (t0 < t1) return false;
    }
    return true;
  }

  /** The zones of one kind covering a spot. Lamps and crowds only count at their own height. */
  zone(kind: Zone["kind"], x: number, y: number, z: number): Zone | null {
    return this.level.zones.find((q) => q.kind === kind && Math.abs(q.z - z) < 1 && inZone(q, x, y)) ?? null;
  }

  climbNear(x: number, y: number, z: number, reach = 0.95): { climb: Climb; up: boolean } | null {
    for (const climb of this.level.climbs) {
      if (Math.abs(z - climb.z0) < STEP && Math.hypot(x - climb.x, y - climb.y) < reach) return { climb, up: true };
      if (Math.abs(z - climb.z1) < STEP && Math.hypot(x - climb.tx, y - climb.ty) < reach) return { climb, up: false };
    }
    return null;
  }

  climbMove(c: Climb, up: boolean): Move {
    const secs = (c.z1 - c.z0) / T.climbSpeed + 0.3;
    return up ? { kind: "climb", x: c.tx, y: c.ty, z: c.z1, secs } : { kind: "climbDown", x: c.x, y: c.y, z: c.z0, secs };
  }

  /**
   * The parkour brain. Someone at (x,y,z) pushes in a direction and cannot simply walk there:
   * which move gets them past it? Returns null if the way is shut.
   * `leap: false` is the careful version used while sneaking, which lowers you off the edge instead.
   */
  plan(x: number, y: number, z: number, dx: number, dy: number, leap: boolean): Move | null {
    const c = this.climbNear(x, y, z);
    if (c?.up) {
      const len = Math.hypot(c.climb.tx - x, c.climb.ty - y);
      if (((c.climb.tx - x) * dx + (c.climb.ty - y) * dy) / len > 0.55) return this.climbMove(c.climb, true);
    }
    const ax = x + dx * (T.radius + 0.2), ay = y + dy * (T.radius + 0.2);
    return this.blocked(ax, ay, z, 0.1) ? this.planUp(x, y, z, dx, dy) : this.planOver(x, y, z, dx, dy, leap, c?.climb);
  }

  private planUp(x: number, y: number, z: number, dx: number, dy: number): Move | null {
    // Low and thin: hop straight over it.
    let top = z;
    for (let d = 0.3; d <= 2.1; d += 0.1) {
      const px = x + dx * d, py = y + dy * d;
      top = Math.max(top, this.topAt(px, py));
      if (top > z + 0.95) break;
      if (d > 0.7 && this.canStand(px, py, z)) return { kind: "vault", x: px, y: py, z, secs: 0.42 };
    }
    // Otherwise climb on top, if it is within reach. Feeling a little to each side forgives clipped corners.
    for (const side of [0, 0.18, -0.18, 0.36, -0.36]) for (let d = 0.5; d <= 1.2; d += 0.1) {
      const px = x + dx * d - dy * side, py = y + dy * d + dx * side;
      const h = this.support(px, py, z + T.mantle - STEP);
      if (h > z + STEP && this.canStand(px, py, h)) return { kind: "mantle", x: px, y: py, z: h, secs: 0.24 + 0.2 * (h - z) };
    }
    return null;
  }

  private planOver(x: number, y: number, z: number, dx: number, dy: number, leap: boolean, pipe?: Climb): Move | null {
    if (leap) {
      const below = this.support(x + dx * 0.7, y + dy * 0.7, z);
      // Aim straight first, then a little to each side, so near misses still land.
      for (const turn of [0, 0.22, -0.22, 0.44, -0.44]) {
        const cx = dx * Math.cos(turn) - dy * Math.sin(turn), cy = dx * Math.sin(turn) + dy * Math.cos(turn);
        for (let d = 0.8; d <= T.leap; d += 0.1) {
          const px = x + cx * d, py = y + cy * d;
          const h = this.support(px, py, z + T.mantle - STEP);
          if (h > z + 0.7 && d > T.leapUp) break;
          if (h < z - T.mantle || h <= below + 0.4 || h < 0) continue;
          if (!this.canStand(px, py, h) || Math.abs(this.support(px + cx * 0.25, py + cy * 0.25, h) - h) > STEP) continue;
          if (!this.clear(x, y, px, py, Math.max(z, h) + 0.25)) break;
          return { kind: "leap", x: px, y: py, z: h, secs: 0.22 + d * 0.13 };
        }
      }
    }
    if (pipe && !leap) return this.climbMove(pipe, false);
    for (let d = 0.6; d <= 1.1; d += 0.1) {
      const px = x + dx * d, py = y + dy * d;
      const h = this.support(px, py, z);
      if (h < 0 || h >= z - STEP || z - h > T.drop) continue;
      if (this.canStand(px, py, h)) return { kind: "drop", x: px, y: py, z: h, secs: 0.2 + 0.11 * (z - h) + (leap ? 0 : 0.25) };
    }
    return null;
  }

  private topAt(x: number, y: number) {
    let top = 0;
    for (const b of this.level.boxes) if (b.z1 > top && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) top = b.z1;
    return top;
  }

  private clear(ax: number, ay: number, bx: number, by: number, z: number) {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25);
    for (let i = 1; i < n; i++) if (this.blocked(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, z, 0.15)) return false;
    return true;
  }
}
