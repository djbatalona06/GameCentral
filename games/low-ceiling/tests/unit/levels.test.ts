import { beforeAll, describe, expect, it } from "vitest";
import { levelIds, loadLevel } from "../../src/levels";
import { DT, idle, Sim } from "../../src/sim/sim";
import { graph, near, pilot, type Node } from "./walk";


describe.each(levelIds)("level %s", (id) => {
  const level = loadLevel(id);
  const sim = new Sim(level);
  let spots: Node[] = [];
  beforeAll(() => { spots = graph(sim.world, level.spawn); });
  const reach = (p: { x: number; y: number; z: number }, r?: number) => spots.some(near(p, r));

  it("every goal, letter, hiding place and pipe can be reached", () => {
    const bad: string[] = [];
    if (!sim.world.canStand(level.spawn.x, level.spawn.y, level.spawn.z)) bad.push("spawn is inside something");
    for (const o of level.objectives) if (o.kind !== "target" && !reach(o)) bad.push(`objective ${o.id}`);
    for (const l of level.letters) if (!reach(l, 0.7)) bad.push(`letter ${l.id}`);
    for (const h of sim.hideSpots) if (!reach(h, 1.3)) bad.push(`hide spot ${h.x},${h.y}`);
    for (const h of level.hints) if (!reach(h, 1)) bad.push(`hint ${h.x},${h.y}`);
    for (const c of level.climbs) { if (!reach({ x: c.x, y: c.y, z: c.z0 }, 0.8)) bad.push(`pipe foot ${c.x},${c.y}`); if (!sim.world.canStand(c.tx, c.ty, c.z1)) bad.push(`pipe top ${c.x},${c.y}`); }
    if (!reach(level.exit)) bad.push("exit");
    expect(bad).toEqual([]);
  });

  it("nobody can get stuck: the exit is reachable from everywhere", () => {
    const ok = new Set(spots.filter(near(level.exit)));
    for (const n of ok) for (const m of n.into) ok.add(m);
    expect(spots.filter((n) => !ok.has(n)).map((n) => `${n.x.toFixed(1)},${n.y.toFixed(1)},${n.z}`).slice(0, 12)).toEqual([]);
  });

  it("no two pools overlap (the art tool draws doubled water as black)", () => {
    const w = level.zones.filter((q) => q.kind === "water");
    expect(w.flatMap((a, i) => w.slice(i + 1).filter((b) => a.rx + b.rx - Math.abs(a.x - b.x) > 0.02 && a.ry + b.ry - Math.abs(a.y - b.y) > 0.02))).toEqual([]);
  });

  it("guards can walk their whole patrol", () => {
    const bad: string[] = [];
    for (const g of level.guards) {
      if (g.type === "drone") continue;
      g.path.forEach((p, i) => {
        if (!sim.world.canStand(p.x, p.y, g.z, 0.26)) bad.push(`${g.type} ${g.id} point ${i} (${p.x},${p.y}) is blocked`);
        const q = g.path[(i + 1) % g.path.length], end = sim.nav.path(p, q, g.z).at(-1);
        if (g.path.length > 1 && end && Math.hypot(end.x - q.x, end.y - q.y) > 0.3) bad.push(`${g.type} ${g.id} cannot walk ${i} -> ${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("can be finished start to end with real button presses", () => {
    const s = new Sim(level);
    s.guards = s.guards.filter((g) => g.type === "target"); // the route is on trial here, not the hiding
    for (let guard = 0; s.open.length && guard < 9; guard++) {
      const o = s.open[0];
      if (o.kind === "target") {
        const g = s.guards.find((q) => q.name === o.id)!;
        g.tick = () => {}; // stand still for the test
        expect(pilot(s, spots, { x: g.x - Math.cos(g.face) * 0.8, y: g.y - Math.sin(g.face) * 0.8, z: g.z }, 0.4)).toBeGreaterThan(-1);
        s.tick({ ...idle(), use: true, usePressed: true });
        s.save();
      } else {
        expect(pilot(s, spots, o), `reach ${o.id}`).toBeGreaterThan(-1);
        for (let t = 0; t < 5 && !s.done.includes(o.id); t += DT) s.tick({ ...idle(), use: true });
      }
      expect(s.done).toContain(o.id);
      expect(s.checkpoint.done).toContain(o.id);
    }
    expect(pilot(s, spots, level.exit), `reach the exit from ${s.player.x.toFixed(2)},${s.player.y.toFixed(2)},${s.player.z}`).toBeGreaterThan(-1);
    expect(s.time).toBeLessThan(level.par);
  });
});
