// The rules a player relies on: what guards see, hear and do, and what each move costs.
import { describe, expect, it } from "vitest";
import { parseLevel } from "../../src/sim/level";
import { DT, idle, Sim, type Input } from "../../src/sim/sim";
import type { Upgrades } from "../../src/sim/tuning";

type Obj = { type: string; x: number; y: number; w?: number; h?: number; name?: string; p?: Record<string, unknown>; line?: [number, number][] };
/** A 30 by 20 empty yard with one guard at (10, 10) facing right, plus whatever a test adds. */
function yard(objects: Obj[] = [], o: { guard?: string | null; at?: [number, number, number]; wet?: boolean; up?: Upgrades; difficulty?: number } = {}) {
  const list: Obj[] = [{ type: "spawn", x: o.at?.[0] ?? 14, y: o.at?.[1] ?? 10, p: { z: o.at?.[2] ?? 0 } }, { type: "exit", x: 29, y: 19 }, { type: "objective", name: "far", x: 1, y: 1, p: { kind: "take", label: "x" } }, ...objects];
  if (o.guard !== null) list.push({ type: "guard", x: 10, y: 10, name: "g", p: { archetype: o.guard ?? "walker", face: 0 }, line: [[0, 0], [0.4, 0]] });
  const bag = (p: Record<string, unknown> = {}) => Object.entries(p).map(([name, value]) => ({ name, value }));
  const level = parseLevel("test", {
    width: 30, height: 20, tilewidth: 32, properties: bag({ firstRain: o.wet ? 0 : 9999, wet: 9999 }),
    layers: [{ name: "all", type: "objectgroup", objects: list.map((q, id) => ({ id, name: q.name ?? "", type: q.type, x: q.x * 32, y: q.y * 32, width: (q.w ?? 0) * 32, height: (q.h ?? 0) * 32, properties: bag(q.p), polyline: q.line?.map(([x, y]) => ({ x: x * 32, y: y * 32 })) })) }],
  });
  return new Sim(level, o.up, o.difficulty ?? 1);
}
function run(sim: Sim, secs: number, input: Partial<Input> = {}) {
  const kinds: string[] = [];
  for (let t = 0; t < secs; t += DT) { sim.tick({ ...idle(), ...input }); kinds.push(...sim.events.splice(0).map((e) => e.kind)); input = { ...input, usePressed: false, lurePressed: false }; }
  return kinds;
}
const wall: Obj = { type: "building", x: 11.5, y: 8, w: 0.5, h: 4, p: { levels: 1 } };
const roof: Obj = { type: "building", x: 13, y: 8, w: 6, h: 6, p: { levels: 1 } };

describe("seeing", () => {
  it("a guard spots you in the open, then chases", () => { const s = yard(); run(s, 1); expect(s.guards[0].state).toBe("chase"); expect(s.stats.detections).toBe(1); });
  it("walls block sight", () => { const s = yard([wall]); run(s, 1); expect(s.guards[0].meter).toBe(0); });
  it("nobody sees behind themselves", () => { const s = yard([], { at: [7, 10, 0] }); expect(s.guards[0].notice()).toBe(0); });
  it("closer is faster, sneaking is slower, lamps and running are faster", () => {
    const rate = (at: number, o: Partial<{ sneaking: boolean; running: boolean }> = {}, extra: Obj[] = []) => { const s = yard(extra, { at: [at, 10, 0] }); Object.assign(s.player, o); return s.guards[0].notice(); };
    expect(rate(12)).toBeGreaterThan(rate(16));
    expect(rate(14, { sneaking: true })).toBeLessThan(rate(14));
    expect(rate(14, { running: true })).toBeGreaterThan(rate(14));
    expect(rate(14, {}, [{ type: "light", x: 12, y: 8, w: 4, h: 4 }])).toBeGreaterThan(rate(14));
  });
  it("never sees past the shape drawn on screen, even under a lamp", () => {
    for (const wet of [false, true]) for (let x = 11; x < 24; x += 0.25) { const s = yard([{ type: "light", x: 0, y: 0, w: 30, h: 20 }], { at: [x, 10, 0], wet }); s.tick(idle()); if (x - s.guards[0].x > s.guards[0].range) expect(s.guards[0].notice()).toBe(0); }
  });
  it("a short glimpse makes a guard curious, not angry", () => {
    const s = yard([], { at: [15, 10, 0] }), g = s.guards[0];
    while (g.meter < 0.4) s.tick(idle());
    Object.assign(s.player, { x: 5, y: 3 }); run(s, 3);
    expect(["suspicious", "investigate"]).toContain(g.state);
    run(s, 25); expect(g.state).toBe("patrol"); expect(s.stats.detections).toBe(0);
  });
  it("two storeys up is out of a street guard's sight but not a spotter's", () => {
    const tall: Obj = { ...roof, x: 12.5, p: { levels: 2 } };
    expect(yard([tall], { at: [13, 10, 2] }).guards[0].notice()).toBe(0);
    const s = yard([roof], { guard: "spotter", at: [16, 10, 0] }); s.guards[0].face = 0; Object.assign(s.guards[0], { z: 3 }); Object.assign(s.player, { x: 12.2, y: 10 });
    expect(s.guards[0].notice()).toBeGreaterThan(0);
  });
  it("crowds hide walkers from guards but not from auditors, unless you bought Familiar face", () => {
    const crowd: Obj = { type: "crowd", x: 12, y: 8, w: 6, h: 4 }, rate = (guard: string, up: Upgrades = {}) => { const s = yard([crowd], { guard, up }); s.tick(idle()); return s.guards[0].notice(); };
    expect(rate("walker")).toBeLessThan(0.2); expect(rate("auditor")).toBeGreaterThan(0.8); expect(rate("auditor", { crowd: 1 })).toBeLessThan(0.3);
  });
  it("a downpour shortens views, and the slicker slows noticing further", () => {
    expect(yard([], { wet: true }).guards[0].range).toBeLessThan(yard().guards[0].range);
    expect(yard([], { wet: true, up: { coat: 2 } }).guards[0].notice()).toBeLessThan(yard([], { wet: true }).guards[0].notice());
  });
  it("the difficulty slider changes how fast guards notice", () => { expect(yard([], { difficulty: 0.5 }).guards[0].notice()).toBeLessThan(yard([], { difficulty: 1.5 }).guards[0].notice() / 2.5); });
});

describe("hearing", () => {
  it("running is heard, walking is not", () => {
    const s = yard([], { at: [8, 10, 0] }); run(s, 0.6, { x: 0.001, y: 1, run: true }); expect(s.guards[0].state).not.toBe("patrol");
    const q = yard([], { at: [8, 10, 0] }); run(q, 0.6, { y: 1 }); expect(q.guards[0].state).toBe("patrol");
  });
  it("heavy rain halves how far noise carries", () => {
    const s = yard([], { at: [5, 10, 0] }), w = yard([], { at: [5, 10, 0], wet: true });
    s.noise(5, 10, 0, 6); w.noise(5, 10, 0, 6);
    expect(s.guards[0].state).toBe("suspicious"); expect(w.guards[0].state).toBe("patrol");
  });
  it("a chirper pulls a guard to where it lands, and you can run out", () => {
    const s = yard([{ type: "building", x: 8.6, y: 9, w: 0.4, h: 5, p: { levels: 1 } }], { at: [8, 11, 0] }); s.player.face = Math.PI / 2;
    const heard = run(s, 3, { lurePressed: true });
    expect(heard).toContain("chirp"); expect(s.lures).toBe(1); expect(s.guards[0].state).toBe("investigate"); expect(s.guards[0].known.y).toBeGreaterThan(14);
    run(s, 1, { lurePressed: true }); run(s, 1, { lurePressed: true }); expect(s.lures).toBe(0);
  });
});

describe("chases", () => {
  it("three grabs and you are caught; Second wind gives one more", () => {
    const hits = (up: Upgrades) => { const s = yard([], { up }); const k = run(s, 25); expect(s.status).toBe("caught"); return k.filter((e) => e === "hurt").length; };
    expect(hits({})).toBe(3); expect(hits({ wind: 1 })).toBe(4);
  });
  it("breaking line of sight ends in a search, then back to patrol", () => {
    const s = yard(); run(s, 1); expect(s.chased).toBe(true);
    Object.assign(s.player, { x: 2, y: 18 }); run(s, 3.5); expect(s.guards[0].state).toBe("search");
    run(s, 35); expect(s.guards[0].state).toBe("patrol");
  });
  it("you can't grab a goal or leave while being chased", () => {
    const s = yard([], { at: [14, 10, 0], up: { wind: 1 } }); run(s, 1); expect(s.chased).toBe(true);
    Object.assign(s.player, { x: 1.2, y: 1.2, safe: 99 }); s.guards[0].meter = 1; run(s, 0.5, { use: true }); expect(s.hold).toBe(0);
    s.done.push("far"); Object.assign(s.player, { x: 29, y: 19 }); run(s, 0.5); expect(s.status).toBe("play");
    run(s, 6); expect(s.status).toBe("won");
  });
  it("hiding out of sight works", () => {
    const s = yard([{ type: "prop", name: "bin", x: 4, y: 4, w: 1, h: 0.8, p: { tall: 0.9, hide: true } }], { at: [4.5, 5.2, 0] });
    run(s, 0.1, { usePressed: true }); expect(s.player.hidden).toBe(true); expect(s.guards[0].notice()).toBe(0);
    run(s, 0.2, { y: 1 }); expect(s.player.hidden).toBe(false);
  });
});

describe("takedowns", () => {
  it("work from behind, never from the front", () => {
    const s = yard([], { at: [9.2, 10, 0] }); run(s, 0.05, { usePressed: true }); expect(s.guards[0].down).toBe(true); expect(s.stats.takedowns).toBe(1);
    const q = yard([], { at: [11.3, 10, 0] }); q.tick(idle()); expect(q.context).toBe(null);
  });
  it("auditors only fall to a drop from above", () => {
    const s = yard([], { guard: "auditor", at: [9.2, 10, 0] }); s.tick(idle()); expect(s.context).toBe(null);
    const q = yard([{ type: "building", x: 7, y: 8, w: 2.4, h: 4, p: { levels: 1 } }], { guard: "auditor", at: [9, 10, 1] }); q.tick(idle()); expect(q.context).toBe("takedown");
    run(q, 1, { usePressed: true }); expect(q.guards[0].down).toBe(true); expect(q.player.z).toBe(0);
  });
  it("a workmate who finds the body wakes them up", () => {
    const s = yard([{ type: "guard", x: 16, y: 10, name: "h", p: { archetype: "walker", face: 180 }, line: [[0, 0], [-0.3, 0]] }], { at: [3, 17, 0] });
    s.guards[0].knockOut(); const k = run(s, 12); expect(k).toContain("huh"); expect(s.guards.every((g) => !g.down)).toBe(true);
  });
});

describe("moving", () => {
  it("walking stops at a roof edge; running jumps the gap", () => {
    const two: Obj[] = [{ type: "building", x: 2, y: 2, w: 4, h: 4, p: { levels: 1 } }, { type: "building", x: 8, y: 2, w: 4, h: 4, p: { levels: 1 } }];
    const s = yard(two, { guard: null, at: [4, 4, 1] }); run(s, 3, { x: 1 }); expect(s.player.x).toBeLessThan(6.1); expect(s.player.z).toBe(1.5);
    const k = run(s, 1.2, { x: 1, run: true }); expect(k).toContain("leap"); expect(s.player.x).toBeGreaterThan(8); expect(s.player.z).toBe(1.5);
  });
  it("one storey can be climbed by hand, two storeys need a pipe", () => {
    const at = (levels: number) => { const s = yard([{ ...roof, p: { levels } }], { guard: null, at: [12, 10, 0] }); run(s, 1.1, { x: 1, run: true }); return s.player.z; };
    expect(at(1)).toBe(1.5); expect(at(2)).toBe(0);
  });
});

it("a finished goal saves a checkpoint that puts everything back", () => {
  const s = yard([], { at: [1.5, 1.5, 0] }); run(s, 2, { use: true }); expect(s.done).toEqual(["far"]);
  const cp = structuredClone(s.checkpoint); s.lures = 0; Object.assign(s.player, { x: 9, hp: 1 }); s.restore();
  expect([s.player.x, s.player.hp, s.lures, s.done]).toEqual([1.5, 3, 2, ["far"]]);
  expect(new Sim(s.level, {}, 1, cp).done).toEqual(["far"]);
});

it("the same seed and buttons always give the same mission", () => {
  const go = () => { const s = yard([wall], { at: [14, 6, 0] }); run(s, 20, { x: -0.6, y: 0.3 }); return JSON.stringify([s.player, s.guards.map((g) => [g.x, g.y, g.state])]); };
  expect(go()).toBe(go());
});
