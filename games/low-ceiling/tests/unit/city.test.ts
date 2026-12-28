// Checks on the open city: you can get everywhere, never get stuck, and never walk far without something to do.
import { beforeAll, describe, expect, it } from "vitest";
import { levelIds, loadLevel } from "../../src/levels";
import { Sim } from "../../src/sim/sim";
import { inZone } from "../../src/sim/world";
import { graph, near, type Node } from "./walk";

const level = loadLevel("city"), sim = new Sim(level), { world } = sim;
const CELL = 8; // about ten metres
let spots: Node[] = [];
beforeAll(() => { spots = graph(world, level.spawn); }, 60_000);
const reach = (p: { x: number; y: number; z: number }, r?: number) => spots.some(near(p, r));
const at = (p: { x: number; y: number; z: number }) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z}`;

describe("the city", () => {
  it("every door, friend, job, hiding place, pipe and zip line can be reached", () => {
    const bad: string[] = [];
    for (const d of level.doors) if (!reach(d, 1.2)) bad.push(`door ${d.id} ${at(d)}`);
    for (const h of level.helpers) if (!reach(h, 1.2)) bad.push(`${h.kind} ${at(h)}`);
    for (const j of level.jobs) if (!reach(j, 1.2)) bad.push(`job ${j.id} ${at(j)}`);
    for (const h of sim.hideSpots) if (!reach(h, 1.3)) bad.push(`hide spot ${at(h)}`);
    for (const c of level.climbs) { if (!reach({ x: c.x, y: c.y, z: c.z0 }, 0.8)) bad.push(`pipe foot ${at({ ...c, z: c.z0 })}`); if (!world.canStand(c.tx, c.ty, c.z1)) bad.push(`pipe top ${c.x},${c.y}`); }
    for (const q of level.zips) {
      if (!reach({ x: q.x0, y: q.y0, z: q.z0 }, 1)) bad.push(`zip start ${q.x0},${q.y0},${q.z0}`);
      if (!world.canStand(q.x1, q.y1, q.z1)) bad.push(`zip end ${q.x1},${q.y1},${q.z1}`);
    }
    expect(bad).toEqual([]);
  });

  it("there is a door for every mission", () => expect(level.doors.map((d) => d.id).sort()).toEqual([...levelIds]));

  it("nobody can get stuck: the middle of the market is reachable from everywhere", () => {
    const ok = new Set(spots.filter(near(level.spawn)));
    for (const n of ok) for (const m of n.into) ok.add(m);
    expect(spots.filter((n) => !ok.has(n)).map(at).slice(0, 20)).toEqual([]);
  });

  it("guards can walk their patrols, and so can the people you follow", () => {
    const bad: string[] = [];
    const walks = [...level.guards.filter((g) => g.type !== "drone").map((g) => ({ name: `${g.type} ${g.id}`, path: g.path, z: g.z, loop: true })), ...level.jobs.filter((j) => j.kind === "follow").map((j) => ({ name: j.id, path: j.path, z: j.z, loop: false }))];
    for (const w of walks) w.path.forEach((p, i) => {
      if (!world.canStand(p.x, p.y, w.z, 0.26)) bad.push(`${w.name} point ${i} (${p.x.toFixed(1)},${p.y.toFixed(1)}) is blocked`);
      const q = w.path[i + 1] ?? (w.loop ? w.path[0] : null); if (!q) return;
      const end = sim.nav.path(p, q, w.z).at(-1);
      if (end && Math.hypot(end.x - q.x, end.y - q.y) > 0.3) bad.push(`${w.name} cannot walk ${i} -> ${i + 1}`);
    });
    expect(bad).toEqual([]);
  });

  it("no two pools overlap", () => {
    const w = level.zones.filter((q) => q.kind === "water");
    expect(w.flatMap((a, i) => w.slice(i + 1).filter((b) => a.rx + b.rx - Math.abs(a.x - b.x) > 0.02 && a.ry + b.ry - Math.abs(a.y - b.y) > 0.02))).toEqual([]);
  });

  it("the lattice: every ten metres there is a move to make, unless the map says it is quiet on purpose", () => {
    const dead: string[] = [];
    for (let j = 0; j < level.h / CELL; j++) for (let i = 0; i < level.w / CELL; i++) {
      const x0 = i * CELL, y0 = j * CELL, mine = spots.filter((n) => n.x >= x0 && n.x < x0 + CELL && n.y >= y0 && n.y < y0 + CELL);
      if (mine.length < 8) continue; // open water, or nearly all wall
      const cx = (x0 + Math.min(level.w, x0 + CELL)) / 2, cy = (y0 + Math.min(level.h, y0 + CELL)) / 2;
      if (level.zones.some((q) => q.kind === "quiet" && inZone(q, cx, cy))) continue;
      let moves = 0;
      for (const n of mine) for (let a = 0; a < 8; a++) if (world.blocked(n.x + Math.cos((a * Math.PI) / 4) * 0.55, n.y + Math.sin((a * Math.PI) / 4) * 0.55, n.z) || Math.abs(world.support(n.x + Math.cos((a * Math.PI) / 4) * 0.55, n.y + Math.sin((a * Math.PI) / 4) * 0.55, n.z) - n.z) > 0.2) { if (world.plan(n.x, n.y, n.z, Math.cos((a * Math.PI) / 4), Math.sin((a * Math.PI) / 4), true)) { moves++; break; } }
      if (moves < 3) dead.push(`${x0}-${x0 + CELL}, ${y0}-${y0 + CELL}: ${moves} moves from ${mine.length} spots`);
    }
    expect(dead).toEqual([]);
  });

  it("every district offers all three: somewhere to climb, someone to dodge or fight, and a crowd to vanish into", () => {
    const bad: string[] = [];
    for (const d of level.zones.filter((q) => q.kind === "district")) {
      const has = (p: { x: number; y: number }) => inZone(d, p.x, p.y);
      if (level.climbs.filter(has).length < 3) bad.push(`${d.name}: climbs`);
      if (level.guards.filter((g) => has(g.path[0])).length < 2) bad.push(`${d.name}: guards`);
      if (!level.zones.some((q) => q.kind === "crowd" && has(q))) bad.push(`${d.name}: crowd`);
      if (!level.jobs.some(has)) bad.push(`${d.name}: job`);
    }
    expect(bad).toEqual([]);
  });
});
