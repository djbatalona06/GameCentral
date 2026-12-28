// The finale is a black box: one target, one square, and no "right" way in. These tests play three different ways.
// (The unseen way, through the crowd, is proved move by move in ghost.test.ts.)
import { describe, expect, it } from "vitest";
import { loadLevel } from "../../src/levels";
import { idle, Sim } from "../../src/sim/sim";
import { graph, near, pilot } from "./walk";
import { play, run } from "./yard";

const start = () => { const sim = new Sim(loadLevel("m5")); return { sim, all: graph(sim.world, sim.level.spawn), vane: sim.guards.find((g) => g.type === "target")! }; };
const put = (s: Sim, x: number, y: number, z = 0) => Object.assign(s.player, { x, y, z, sneaking: true });

describe("Director Vane", () => {
  it("can be found four ways, and is not marked until you find them", () => {
    const { sim, all } = start();
    expect(sim.knows).toBe(false);
    for (const j of sim.level.jobs) if (j.kind !== "question") expect(all.some(near(j, 1.6)), `reach ${j.id}`).toBe(true);
    expect(sim.level.jobs.map((j) => j.kind).sort()).toEqual(["listen", "question", "read", "watch"]);
    put(sim, 6.6, 22.8); expect(run(sim, 5)).toContain("jobdone"); expect(sim.knows).toBe(true);
  });
  it("every friend and every wire end is somewhere you can stand", () => {
    const { sim } = start();
    for (const h of sim.helpers) expect(sim.world.canStand(h.x, h.y, h.z), h.kind).toBe(true);
    for (const z of sim.level.zips) { expect(sim.world.canStand(z.x0, z.y0, z.z0)).toBe(true); expect(sim.world.canStand(z.x1, z.y1, z.z1)).toBe(true); expect(z.z0).toBeGreaterThan(z.z1); }
  });
  it("over the roofs: ride the wire to the statue and drop as Vane walks under it", () => {
    const { sim, all, vane } = start(), wire = sim.level.zips[0];
    expect(pilot(sim, all, { x: wire.x0, y: wire.y0, z: wire.z0 })).toBeGreaterThan(0);
    while (sim.player.move) sim.tick(idle());
    expect(sim.context).toBe("zip"); run(sim, 3, { usePressed: true });
    expect(sim.player.z).toBeCloseTo(wire.z1);
    for (let i = 0; i < 60 * 60 && !vane.down; i++) sim.tick({ ...idle(), sneak: true, usePressed: Math.hypot(vane.x - sim.player.x, vane.y - sim.player.y) < 1.9 && sim.context === "takedown" });
    expect(vane.down).toBe(true); expect(sim.status).toBe("play");
  });
  it("straight at them: a good fighter can win it in the open", () => {
    const { sim, vane } = start(); put(sim, 17.4, 21);
    for (const g of sim.guards) if (Math.hypot(g.x - 17.4, g.y - 18) < 5 && !g.flies) g.anger();
    play(sim, true, 60, () => vane.down);
    expect(vane.down).toBe(true); expect(sim.player.hp).toBeGreaterThan(0);
  });
});
