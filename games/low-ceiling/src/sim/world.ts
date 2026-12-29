// Geometry: what can be stood on, what blocks the way, who can see whom, and which parkour move fits.
import type { Box, Climb, Level, Zip, Zone } from "./level";
import { T } from "./tuning";

const STEP = 0.2; // ledges this small are walked over
const TALL = 1.2; // body height used for collisions

const CELL = 4, SPARE = 0.5; // boxes are filed by 4x4 square, so a city is as quick to ask about as one street
const NONE: Box[] = [];

export type MoveKind =
  | "vault" | "mantle" | "leap" | "drop" | "climb" | "climbDown" | "wallrun" | "swing" | "zip" // getting about
  | "dodge" | "jab" | "sweep" | "kick" | "takedown"; // fighting
export interface Move { kind: MoveKind; x: number; y: number; z: number; secs: number }

/** Holding on to an edge: which way is out, and how high the top is. */
export interface Hang { x: number; y: number; z: number; nx: number; ny: number; top: number }

export const inZone = (q: Zone, x: number, y: number) => {
  const dx = (x - q.x) / q.rx, dy = (y - q.y) / q.ry;
  return q.round ? dx * dx + dy * dy <= 1 : Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
};

export class World {
  private water: Zone[];
  readonly posts: { x: number; y: number }[];
  private cells = new Map<number, Box[]>();
  constructor(readonly level: Level) {
    this.water = level.zones.filter((q) => q.kind === "water");
    this.posts = level.deco.filter((d) => d.z === 0);
    for (const b of level.boxes) for (const k of this.keys(b.x0 - SPARE, b.y0 - SPARE, b.x1 + SPARE, b.y1 + SPARE)) { const c = this.cells.get(k); if (c) c.push(b); else this.cells.set(k, [b]); }
  }
  private *keys(x0: number, y0: number, x1: number, y1: number) {
    for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) yield j * 1000 + i;
  }
  private at(x: number, y: number) { return this.cells.get(Math.floor(y / CELL) * 1000 + Math.floor(x / CELL)) ?? NONE; }

  /** Height of the surface under a point, for someone whose feet are at z. -1 means open water. */
  support(x: number, y: number, z: number): number {
    let top = 0;
    for (const b of this.at(x, y)) if (b.z1 > top && b.z1 <= z + STEP && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) top = b.z1;
    if (top === 0 && this.water.some((q) => inZone(q, x, y))) return -1;
    return top;
  }

  surface(x: number, y: number, z: number): Box | null {
    return this.at(x, y).find((b) => Math.abs(b.z1 - z) < STEP && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) ?? null;
  }

  blocked(x: number, y: number, z: number, r: number = T.radius): boolean {
    if (x < r || y < r || x > this.level.w - r || y > this.level.h - r) return true;
    for (const b of this.at(x, y)) {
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
    for (const k of this.keys(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) for (const b of this.cells.get(k) ?? NONE) {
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
        const far = turn === 0.22 && (this.wallRun(x, y, z, dx, dy, below) ?? this.swing(x, y, z, dx, dy, below));
        if (far) return far;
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

  /** Is this a place to land coming from a gap? Gives its height, or null. */
  private lands(x: number, y: number, z: number, dx: number, dy: number, below: number): number | null {
    const h = this.support(x, y, z + STEP);
    if (h < 0 || h < z - T.mantle || h <= below + 0.4 || !this.canStand(x, y, h)) return null;
    return Math.abs(this.support(x + dx * 0.25, y + dy * 0.25, h) - h) > STEP ? null : h;
  }

  /** Too wide to jump, but there is a wall alongside: run along it. */
  private wallRun(x: number, y: number, z: number, dx: number, dy: number, below: number): Move | null {
    for (const side of [1, -1]) for (let d = 0.6; d <= T.wallrun; d += 0.1) {
      const px = x + dx * d, py = y + dy * d;
      if (d > T.leapUp) {
        const h = this.lands(px, py, z, dx, dy, below);
        if (h !== null) { if (this.clear(x, y, px, py, z + 0.25)) return { kind: "wallrun", x: px, y: py, z: h, secs: 0.2 + d * 0.13 }; break; }
      }
      if (!this.blocked(px - dy * side * 0.65, py + dx * side * 0.65, z + 0.4, 0.1)) { if (d > 1) break; }
    }
    return null;
  }

  /** A yellow bar over the gap: swing on it. */
  private swing(x: number, y: number, z: number, dx: number, dy: number, below: number): Move | null {
    for (const b of this.level.bars) {
      const on = (b.x - x) * dx + (b.y - y) * dy, off = Math.abs((b.y - y) * dx - (b.x - x) * dy);
      if (on < 0.9 || on > 3.7 || off > 0.9 || b.z < z + 0.6 || b.z > z + 2.8) continue;
      for (let d = on + 0.8; d <= Math.min(T.swing, on + 3.8); d += 0.1) {
        const px = x + dx * d, py = y + dy * d, h = this.lands(px, py, z, dx, dy, below);
        if (h !== null && this.clear(x, y, px, py, z + 0.25)) return { kind: "swing", x: px, y: py, z: h, secs: 0.3 + d * 0.13 };
      }
    }
    return null;
  }

  /** Lets go of a pipe, a ledge or a zip line and jumps: the first safe landing that way, furthest first. */
  eject(x: number, y: number, z: number, dx: number, dy: number): Move | null {
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8]) {
      const cx = dx * Math.cos(turn) - dy * Math.sin(turn), cy = dx * Math.sin(turn) + dy * Math.cos(turn);
      for (let d = T.leap; d >= 0.5; d -= 0.1) {
        const px = x + cx * d, py = y + cy * d, h = this.support(px, py, z + STEP);
        if (h >= 0 && z - h <= T.drop + 0.4 && this.canStand(px, py, h) && this.clear(x, y, px, py, z)) return { kind: "leap", x: px, y: py, z: h, secs: 0.2 + d * 0.1 + (z - h) * 0.08 };
      }
    }
    return null;
  }

  /** The edge just ahead, as something to hang from. */
  hang(x: number, y: number, z: number, dx: number, dy: number): Hang | null {
    const flat = Math.abs(dx) > Math.abs(dy), nx = flat ? Math.sign(dx) : 0, ny = flat ? 0 : Math.sign(dy);
    for (let d = 0.1; d < 0.8; d += 0.05) {
      if (this.support(x + nx * d, y + ny * d, z) > z - T.hangDrop) continue;
      const h = { x: x + nx * (d + 0.3), y: y + ny * (d + 0.3), z: z - T.hangDrop, nx, ny, top: z };
      return this.holds(h) ? h : null;
    }
    return null;
  }
  holds(h: Hang) { return !this.blocked(h.x, h.y, h.z, 0.2) && Math.abs(this.support(h.x - h.nx * 0.6, h.y - h.ny * 0.6, h.top) - h.top) < STEP; }

  zipNear(x: number, y: number, z: number): Zip | null {
    return this.level.zips.find((q) => Math.abs(q.z0 - z) < STEP && Math.hypot(q.x0 - x, q.y0 - y) < 1.2) ?? null;
  }

  /** What is just past someone if they get shoved that way: a wall to hit, an edge to go over, or water. */
  hazard(x: number, y: number, z: number, dx: number, dy: number): { kind: "wall" | "edge" | "water"; x: number; y: number; z: number } | null {
    for (let d = 0.3; d <= T.fight.push; d += 0.1) {
      const px = x + dx * d, py = y + dy * d;
      if (this.blocked(px, py, z, 0.2)) return { kind: "wall", x: px - dx * 0.15, y: py - dy * 0.15, z };
      const h = this.support(px, py, z);
      if (h < 0) return { kind: "water", x: px + dx * 0.4, y: py + dy * 0.4, z: -0.4 };
      if (h < z - 1) return { kind: "edge", x: px + dx * 0.4, y: py + dy * 0.4, z: this.support(px + dx * 0.4, py + dy * 0.4, z) };
    }
    return null;
  }

  private topAt(x: number, y: number) {
    let top = 0;
    for (const b of this.at(x, y)) if (b.z1 > top && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) top = b.z1;
    return top;
  }

  private clear(ax: number, ay: number, bx: number, by: number, z: number) {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25);
    for (let i = 1; i < n; i++) if (this.blocked(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, z, 0.15)) return false;
    return true;
  }
}
