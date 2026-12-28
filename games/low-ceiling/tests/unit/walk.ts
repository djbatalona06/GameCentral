// A test pilot. It maps a level using the game's own movement rules, so if it finds a way
// from A to B, a player can too.
import { DT, idle, type Sim } from "../../src/sim/sim";
import { T } from "../../src/sim/tuning";
import type { World } from "../../src/sim/world";

export type P3 = { x: number; y: number; z: number };
export interface Node extends P3 { out: { to: Node; run: boolean; dx: number; dy: number }[]; into: Node[] }
const G = 0.5;
const key = (p: P3) => `${Math.round(p.x / G)},${Math.round(p.y / G)},${Math.round(p.z * 4)}`;
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);

/** Every spot reachable from the start, and the walk or parkour move joining each pair. */
export function graph(w: World, start: P3): Node[] {
  const first: Node = { x: Math.round(start.x / G) * G, y: Math.round(start.y / G) * G, z: start.z, out: [], into: [] };
  const seen = new Map([[key(first), first]]);
  const all = [first];
  for (const n of all) for (const [dx, dy] of DIRS) {
    let p: P3 = { x: Math.round((n.x + dx * 0.6) / G) * G, y: Math.round((n.y + dy * 0.6) / G) * G, z: n.z }, run = false;
    if (![0.33, 0.66, 1].every((t) => w.canStand(n.x + (p.x - n.x) * t, n.y + (p.y - n.y) * t, n.z, T.radius + 0.02))) {
      if (dx * dy > 0.1 || dx * dy < -0.1) continue; // jumps go straight up, down, left or right; diagonal ones slide first
      let { x, y } = n; // run right up to whatever is in the way, then jump
      for (let d = 0; d < 0.7 && w.canStand(x + dx * 0.08, y + dy * 0.08, n.z); d += 0.08) { x += dx * 0.08; y += dy * 0.08; }
      if (w.canStand(x + dx * 0.08, y + dy * 0.08, n.z)) continue;
      const m = w.plan(x, y, n.z, dx, dy, true);
      if (!m) continue;
      p = m; run = true;
    }
    let to = seen.get(key(p));
    if (!to) { to = { x: p.x, y: p.y, z: p.z, out: [], into: [] }; seen.set(key(p), to); all.push(to); }
    n.out.push({ to, run, dx, dy }); to.into.push(n);
  }
  return all;
}

export const near = (a: P3, r = 0.9) => (p: P3) => Math.hypot(a.x - p.x, a.y - p.y) < r && Math.abs(a.z - p.z) < 0.4;

type Leg = P3 & { run: boolean; dx: number; dy: number };
function route(all: Node[], at: P3, goal: (p: P3) => boolean): Leg[] {
  const gap = (n: Node) => Math.hypot(n.x - at.x, n.y - at.y) + 9 * Math.abs(n.z - at.z);
  const start = all.reduce((a, b) => (gap(b) < gap(a) ? b : a));
  const from = new Map<Node, { n: Node; leg: Leg } | null>([[start, null]]);
  const queue = [start];
  for (const n of queue) {
    if (goal(n)) {
      const legs: Leg[] = [];
      for (let k = from.get(n); k; k = from.get(k.n)) legs.unshift(k.leg);
      return [{ ...start, run: false, dx: 0, dy: 0 }, ...legs];
    }
    for (const e of n.out) if (!from.has(e.to)) { from.set(e.to, { n, leg: { x: e.to.x, y: e.to.y, z: e.to.z, run: e.run, dx: e.dx, dy: e.dy } }); queue.push(e.to); }
  }
  return [];
}

/** Drives the real player to a goal with real button presses. Returns seconds taken, or -1 if stuck. */
export function pilot(sim: Sim, all: Node[], goal: P3, r = 1, limit = 120): number {
  const there = near(goal, r);
  let path: Leg[] = [], t = 0, stuck = 0, tries = 0;
  while (t < limit) {
    const p = sim.player;
    if (there(p) && !p.move) return t;
    if (sim.status !== "play") return sim.status === "won" ? t : -1;
    const input = idle();
    if (!p.move) {
      if (!path.length || stuck > 1) { path = route(all, p, near(goal, r * 0.85)); stuck = 0; if (!path.length || ++tries > 12) return -1; }
      const n = path[0], d = Math.hypot(n.x - p.x, n.y - p.y), level = Math.abs(n.z - p.z) < 0.3;
      const landed = n.run && level && d < 0.45; // jump done: walk the last few steps so the next jump starts from the right spot
      if (level && d < (!path[1] || path[1].run ? 0.05 : 0.15)) { path.shift(); stuck = 0; continue; }
      if (n.run && !landed) { input.run = true; input.x = n.dx; input.y = n.dy; } else { const s = Math.max(0.2, Math.min(1, d / 0.3)); input.x = ((n.x - p.x) / d) * s; input.y = ((n.y - p.y) / d) * s; }
      stuck += DT;
    } else stuck = 0;
    sim.tick(input);
    t += DT;
  }
  return -1;
}
