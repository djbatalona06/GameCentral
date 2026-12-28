// Proves every mission can be finished without any guard even getting curious.
// It films where the guards are at every moment, then searches the map through time for a way past them:
// walk, climb, jump, wait or sit in a hiding place. If this fails after a map edit, that map has become unfair.
import { describe, expect, it } from "vitest";
import { levelIds, loadLevel } from "../../src/levels";
import { idle, Sim } from "../../src/sim/sim";
import { T } from "../../src/sim/tuning";
import { graph, near, type Node } from "./walk";

const STEP = 0.25, LIMIT = 240, TRIES = 300_000; // seconds, and how long to look before calling it unfair
interface Pose { x: number; y: number; face: number }
type Spot = [node: Node, t: number, meter: number];

/** Seconds from every spot to the goal, ignoring guards. Points the search the right way. */
function distances(goals: Node[]) {
  const d = new Map(goals.map((n) => [n, 0])), q = [...goals];
  for (const n of q) for (const m of n.into) if (!d.has(m)) { d.set(m, d.get(n)! + STEP); q.push(m); }
  return d;
}

describe.each(levelIds)("%s", (id) => {
  it("can be finished completely unseen", () => {
    const level = loadLevel(id), sim = new Sim(level), p = sim.player, all = graph(sim.world, level.spawn), number = new Map(all.map((n, i) => [n, i]));
    const film: { poses: Pose[]; wet: boolean }[] = []; // the patrols, with nobody there to disturb them
    for (let i = 0; i <= LIMIT * 60; i++) { if (i % (STEP * 60) === 0) film.push({ poses: sim.guards.map((g) => ({ x: g.x, y: g.y, face: g.face })), wet: sim.downpour }); p.hidden = true; sim.tick(idle()); sim.events.length = 0; }
    p.hidden = false; sim.crowd.folk = []; // passers-by get in a guard's way now and then; do not count on it
    const at = (t: number) => film[Math.min(t, film.length - 1)], out = new Set<number>(), hides = new Set(all.filter((n) => sim.hideSpots.some((h) => near(h, 1.2)(n))));
    /** How much closer to being noticed a moment here brings you. Negative means guards are forgetting. */
    const notice = (n: Node, t: number, noisy: boolean) => {
      const f = at(t); let most = -T.forget; sim.downpour = f.wet; Object.assign(p, { x: n.x, y: n.y, z: n.z, blending: !!sim.world.zone("crowd", n.x, n.y, n.z) });
      sim.guards.forEach((g, i) => {
        const q = f.poses[i], d = Math.hypot(q.x - n.x, q.y - n.y); if (d > 12 || out.has(g.id)) return;
        if (noisy && !g.flies && d < T.noise.land) { most = 99; return; }
        Object.assign(g, q); g.state = "patrol"; g.jumpy = 0; most = Math.max(most, g.notice() || -T.forget);
      });
      return most;
    };
    const go = ([from, t0, m0]: Spot, goal: (s: Spot) => boolean, toward: Map<Node, number>): Spot | null => {
      let tries = 0, f = 0; const best = new Map<number, number>(), queue: Spot[][] = [];
      const add = (n: Node, t: number, dt: number, m: number, noisy = false) => {
        const h = toward.get(n); if (h === undefined || (t + dt) * STEP > LIMIT) return;
        for (let k = 1; k <= dt; k += 2) m = Math.max(0, m + notice(n, t + k, noisy) * STEP * Math.min(2, dt));
        const k = number.get(n)! * 4000 + t + dt; if (m >= T.suspicious || (best.get(k) ?? 9) <= m) return;
        best.set(k, m); (queue[Math.max(f, t + dt - t0 + Math.round((h * 1.6) / STEP))] ??= []).push([n, t + dt, m]);
      };
      queue[0] = [[from, t0, m0]];
      for (; f < queue.length; f++) for (const s of queue[f] ?? []) {
        if (goal(s)) return s;
        if (++tries > TRIES) return null;
        const [n, t, m] = s;
        if (hides.has(n)) for (const w of [4, 12, 24]) { if ((t + w) * STEP < LIMIT) (queue[f + w] ??= []).push([n, t + w, 0]); if (tries > 50_000) break; }
        add(n, t, 1, m);
        for (const e of n.out) add(e.to, t, e.run ? 4 : 1, m, e.run);
      }
      return null;
    };
    let now: Spot | null = [all[0], 0, 0];
    for (const o of [...level.objectives].sort((a, b) => a.step - b.step)) {
      const i = sim.guards.findIndex((g) => g.name === o.id), wait = Math.ceil(o.secs / STEP);
      const close = (n: Node, g: Pose) => Math.abs(n.z - o.z) < 0.3 && Math.hypot(n.x - g.x, n.y - g.y) < 1.05;
      const behind = ([n, t]: Spot) => { const g = at(t).poses[i], a = Math.atan2(n.y - g.y, n.x - g.x) - g.face; return close(n, g) && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 1.7; };
      const quiet = ([n, t, m]: Spot) => { if (!near(o, 1)(n)) return false; for (let k = 0; k < wait; k++) if ((m = Math.max(0, m + notice(n, t + k, false) * STEP)) >= T.suspicious) return false; return true; };
      now = go(now!, i < 0 ? quiet : behind, distances(all.filter(i < 0 ? near(o, 1) : (n) => film.some((f) => close(n, f.poses[i])))));
      expect(now, `reach ${o.id} unseen`).not.toBe(null);
      if (i < 0) now = [now![0], now![1] + wait, T.suspicious * 0.9]; else out.add(sim.guards[i].id);
    }
    now = go(now!, ([n]) => near(level.exit)(n), distances(all.filter(near(level.exit)))); expect(now, "reach the exit unseen").not.toBe(null);
    console.log(`${id}: unseen in about ${Math.round(now![1] * STEP)} s, Quick is ${level.par} s`);
  });
});
