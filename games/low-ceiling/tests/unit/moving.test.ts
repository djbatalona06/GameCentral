// Getting about, and blending in: every verb has to work from real button presses.
import { describe, expect, it } from "vitest";
import { idle, type Sim } from "../../src/sim/sim";
import { T } from "../../src/sim/tuning";
import { run, yard, type Obj } from "./yard";

const block = (x: number, w: number, levels = 1, y = 2, h = 6): Obj => ({ type: "building", x, y, w, h, p: { levels } });
const alone = { guard: null };

describe("parkour", () => {
  it("a wall beside a wide gap can be run along", () => {
    const gap = [block(2, 4), block(11, 5)];
    expect(run(yard(gap, { ...alone, at: [5, 6, 1] }), 1.5, { x: 1, run: true })).not.toContain("wallrun");
    const s = yard([...gap, block(2, 14, 2, 8, 2)], { ...alone, at: [5, 7.5, 1] }), k = run(s, 1.5, { x: 1, run: true });
    expect(k).toContain("wallrun"); expect(s.player.z).toBe(1.5); expect(s.player.boost).toBeGreaterThan(0);
  });
  it("a bar over a wide gap can be swung on", () => {
    const s = yard([block(2, 4), block(12, 5), { type: "bar", x: 8.6, y: 5, p: { z: 2 } }], { ...alone, at: [5, 5, 1] });
    expect(run(s, 1.7, { x: 1, run: true })).toContain("swing"); expect(s.player.x).toBeGreaterThan(12);
  });
  it("a zip line carries you, and Guard lets go early", () => {
    const line: Obj = { type: "zip", x: 5, y: 4, p: { z: 2, to: 0 }, line: [[0, 0], [15, 0]] }, tall = block(2, 4, 2);
    const s = yard([tall, line], { ...alone, at: [5, 4, 2] }); s.tick(idle()); expect(s.context).toBe("zip");
    run(s, 2.5, { usePressed: true }); expect([Math.round(s.player.x), s.player.z]).toEqual([20, 0]);
    const q = yard([tall, line], { ...alone, at: [5, 4, 2] }); run(q, 1.3, { usePressed: true }); run(q, 1.5, { guardPressed: true }); expect(q.player.x).toBeLessThan(19); expect(q.player.z).toBe(0);
  });
  it("sneaking off an edge hangs there; you can shuffle, climb back, or let go", () => {
    const hang = () => { const s = yard([block(2, 4)], { ...alone, at: [5.5, 4, 1] }); run(s, 0.75, { x: 1, sneak: true }); expect(s.state).toBe("hang"); return s; };
    const a = hang(); run(a, 0.5, { y: 1 }); expect(a.player.y).toBeGreaterThan(4.5); run(a, 1.2, { x: -1 }); expect(a.player.z).toBe(1.5);
    const b = hang(); run(b, 1, { x: 1 }); expect(b.player.z).toBe(0);
    const c = hang(), from = c.player.x; run(c, 1, { guardPressed: true }); expect(c.player.z).toBe(0); expect(c.player.x).toBeGreaterThan(from + 1.5);
  });
  it("you can jump off a pipe halfway", () => {
    const s = yard([block(6, 5, 2), { type: "pipe", x: 5.6, y: 5 }], { ...alone, at: [5.2, 5, 0] }); run(s, 0.7, { usePressed: true }); expect(s.player.z).toBeGreaterThan(0.8);
    run(s, 1, { x: -1, guardPressed: true }); expect(s.player.z).toBe(0); expect(s.player.x).toBeLessThan(4.5);
  });
  it("keeps its speed: a good move makes the next stretch faster", () => {
    const time = (roll: boolean) => { const s = yard([block(2, 4)], { ...alone, at: [5.4, 4, 1] }); let t = 0; for (; s.player.x < 11 && t < 5; t += 1 / 60) s.tick({ ...idle(), x: 1, run: true, guardPressed: roll && !!s.player.move }); return t; };
    expect(time(true)).toBeLessThan(time(false));
  });
  it("a roll is quieter than a plain landing", () => {
    const size = (roll: boolean) => { const s = yard([block(2, 4)], { ...alone, at: [5.4, 4, 1] }); let most = 0; for (let i = 0; i < 60; i++) { s.tick({ ...idle(), x: 1, run: true, guardPressed: roll && !!s.player.move }); for (const e of s.events.splice(0)) if (e.kind === "noise" && s.player.z === 0) most = Math.max(most, e.size * (s.player.move ? 0 : 1)); if (most) break; } return most; };
    expect(size(true)).toBeLessThan(size(false) / 2);
  });
  it("someone on the roof can be pulled over the edge", () => {
    const s = yard([block(2, 4)], { at: [5.5, 4, 1] }), g = s.guards[0]; run(s, 0.75, { x: 1, sneak: true }); Object.assign(g, { x: 5.2, y: 4.2, z: 1.5, face: Math.PI });
    run(s, 0.1, { hitPressed: true }); expect(g.down).toBe(true); expect(g.z).toBe(0);
  });
});

describe("blending in", () => {
  const crowd: Obj = { type: "crowd", x: 12, y: 8, w: 5, h: 4 };
  const met = (s: Sim, secs: number, i = {}) => { let most = 0; for (let t = 0; t < secs; t += 1 / 60) { s.tick({ ...idle(), ...i }); most = Math.max(most, s.guards[0].meter); } return most; };
  it("in the city nobody minds a walk, a run earns a stare, and a fight brings a chase", () => {
    expect(met(yard([], { city: true }), 2)).toBe(0);
    const s = yard([], { city: true, at: [14, 6, 0] }), m = met(s, 1.6, { y: 1, run: true }); expect(m).toBeGreaterThan(0.2); expect(m).toBeLessThanOrEqual(0.7); expect(s.chased).toBe(false);
    const q = yard([], { city: true }); run(q, 0.1, { hitPressed: true }); run(q, 1); expect(q.chased).toBe(true); expect(q.wanted).toBeGreaterThan(0);
  });
  it("private places are private, even in the city", () => { expect(met(yard([{ type: "private", x: 12, y: 8, w: 6, h: 4 }], { city: true }), 1)).toBe(1); });
  it("the city forgets once you have been gone a while", () => {
    const s = yard([], { city: true }); run(s, 0.1, { hitPressed: true }); run(s, 1); Object.assign(s.player, { x: 1, y: 19 });
    expect(run(s, 50)).toContain("clear"); expect(s.wanted).toBe(0);
  });
  it("a crowd that has been frightened off hides nobody", () => {
    const s = yard([crowd], { guard: null }); s.tick(idle()); expect(s.player.blending).toBe(true);
    s.crowd.scare(14, 10, 0, 9); s.tick(idle()); expect(s.player.blending).toBe(false);
    run(s, T.crowd.scared + 12); expect(s.player.blending).toBe(true);
  });
  it("people in the way make you harder to notice", () => {
    const s = yard([]), before = s.guards[0].notice(); s.crowd.folk = [12, 12.6].map((x) => ({ x, y: 10, z: 0, face: 0, look: 0, moving: false, mode: "stroll", home: null, until: 0, to: null, wait: 9 }));
    expect(s.guards[0].notice()).toBeLessThan(before * 0.5);
  });
  it("friends: a busker gathers cover, a dockhand holds someone, a runner leads them away", () => {
    const pal = (name: string) => { const s = yard([{ type: "helper", name, x: 13, y: 10.6 }, ...(name === "busker" ? [crowd] : [])], { at: [13, 11.4, 0], city: true }); return s; };
    const b = pal("busker"); run(b, 0.1, { usePressed: true }); expect(b.crowd.folk.some((f) => f.mode === "gather")).toBe(true);
    const d = pal("dockhand"); d.guards[0].anger(); run(d, 0.1, { usePressed: true }); expect(d.guards[0].open).toBeGreaterThan(0);
    const r = pal("runner"); r.guards[0].anger(); run(r, 0.1, { usePressed: true }); expect(r.guards[0].state).toBe("investigate");
    expect(r.helpers[0].rest).toBeGreaterThan(30);
  });
});

describe("street jobs", () => {
  const job = (kind: string, p: Record<string, unknown> = {}, line?: [number, number][]): Obj => ({ type: "job", name: "j", x: 14, y: 12, p: { kind, clue: "c", end: "e", pay: 2, secs: 2, ...p }, line });
  const done = (s: Sim) => s.jobs.done.includes("j");
  it("stay secret until you come near", () => { const s = yard([job("listen")], { ...alone, at: [3, 3, 0], city: true }); run(s, 1); expect(s.jobs.open).toEqual([]); Object.assign(s.player, { x: 13, y: 10 }); expect(run(s, 0.1)).toContain("jobfound"); });
  it("listen: near, not on top of them", () => { const s = yard([job("listen")], { ...alone, at: [14, 12, 0], city: true }); run(s, 3); expect(done(s)).toBe(false); s.player.y = 10; run(s, 2.2); expect(done(s)).toBe(true); });
  it("read: hold Use. question and brawl: deal with the right people", () => {
    const s = yard([job("read")], { ...alone, at: [14, 11, 0], city: true }); run(s, 2.2, { use: true }); expect(done(s)).toBe(true);
    const q = yard([job("question"), { type: "guard", x: 13, y: 11, name: "j", p: { archetype: "walker", face: 0 } }], { ...alone, at: [12.2, 11, 0], city: true }); run(q, 0.2, { usePressed: true }); expect(done(q)).toBe(true);
  });
  it("follow: keep up without crowding them. dash: beat the clock", () => {
    const path: [number, number][] = [[0, 0], [8, 0]];
    const s = yard([job("follow", {}, path)], { ...alone, at: [11, 12, 0], city: true }); run(s, 7, { x: 0.45 }); expect(done(s)).toBe(true);
    const c = yard([job("follow", {}, path)], { ...alone, at: [13.6, 12, 0], city: true }); expect(run(c, 3, { x: 0.5 })).toContain("joblost");
    const d = yard([job("dash", { secs: 3 }, path)], { ...alone, at: [14, 12, 0], city: true }); run(d, 2.5, { x: 1, run: true }); expect(done(d)).toBe(true);
    const w = yard([job("dash", { secs: 3 }, path)], { ...alone, at: [14, 12, 0], city: true }); expect(run(w, 3.2)).toContain("joblost");
  });
});
