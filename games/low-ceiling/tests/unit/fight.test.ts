// Fighting is meant to be read, not mashed. These tests play whole fights to prove it.
import { describe, expect, it } from "vitest";
import { BANK, TAKEDOWN_SECS } from "../../src/sim/fight";
import { CANCEL, idle, type Sim } from "../../src/sim/sim";
import { T } from "../../src/sim/tuning";
import { play, run, yard, type Obj } from "./yard";

const F = T.fight;
const foe = (x: number, y: number, name: string, archetype = "walker"): Obj => ({ type: "guard", x, y, name, p: { archetype, face: 0 }, line: [[0, 0], [0.4, 0]] });
const angry = (s: Sim) => { s.guards.forEach((g) => g.anger()); return s; };
/** Waits until the first guard is this many seconds from landing a blow. */
const until = (s: Sim, left: number, heavy = false) => { const g = s.guards[0]; for (let i = 0; i < 3000; i++) { if (g.aim > 0) g.heavy = heavy; if (g.aim > 0 && (1 - g.aim) * (heavy ? F.heavy : F.windup) <= left) return g; s.tick(idle()); } throw new Error("no blow came"); };

describe("a fight", () => {
  const three = () => angry(yard([foe(16, 12, "b"), foe(16, 8, "c")], { at: [13, 10, 0] }));
  it("someone who reads three guards beats them; someone who mashes Hit does not", () => {
    const good = play(three(), true), bad = play(three(), false);
    expect(good.guards.every((g) => g.down)).toBe(true); expect(good.player.hp).toBeGreaterThan(0);
    expect(bad.status).toBe("caught");
  });
  it("only two guards swing at once", () => {
    const s = angry(yard([foe(13, 12, "b"), foe(13, 8, "c"), foe(15, 10, "d")], { at: [13, 10, 0], up: { wind: 1 } })); let most = 0;
    for (let i = 0; i < 600; i++) { s.player.safe = 9; s.tick(idle()); most = Math.max(most, s.guards.filter((g) => g.aim > 0).length); }
    expect(most).toBe(F.attackers);
  });
  it("nothing holds you still for more than 0.4 seconds, and every blow can be broken off", () => {
    for (const k of ["jab", "sweep", "kick"] as const) { expect(F[k].secs).toBeLessThanOrEqual(0.4); expect(CANCEL[k]).toBeLessThan(0.7); }
    for (const t of Object.values(TAKEDOWN_SECS)) expect(t).toBeLessThanOrEqual(0.4);
  });
});

describe("Guard", () => {
  it("in time: blocks and stuns. Just in time: they are wide open", () => {
    const s = angry(yard([], { at: [11.2, 10, 0] })), g = until(s, 0.28); const k = run(s, 0.35, { guardPressed: true });
    expect(k).toContain("parry"); expect(g.stun).toBeGreaterThan(0); expect(g.balance).toBe(F.balance.walker - F.parryHit); expect(s.player.hp).toBe(3);
    const q = angry(yard([], { at: [11.2, 10, 0] })), h = until(q, 0.08); expect(run(q, 0.2, { guardPressed: true })).toContain("perfect"); expect(h.open).toBeGreaterThan(0);
  });
  it("does not stop a heavy blow, but a dodge does, and a late dodge doubles your next hit", () => {
    const s = angry(yard([], { at: [11.2, 10, 0] })); until(s, 0.1, true); run(s, 0.3, { guardPressed: true }); expect(s.player.hp).toBe(2);
    const q = angry(yard([], { at: [11.2, 10, 0] })); until(q, 0.1, true); const k = run(q, 0.3, { guardPressed: true, y: 1 });
    expect(q.player.hp).toBe(3); expect(k).toContain("perfect"); expect(q.player.counter).toBeGreaterThan(0);
  });
  it("again and again brings heavy blows", () => {
    const share = (turtle: number) => { const s = angry(yard([], { at: [11.2, 10, 0] })); let n = 0, heavy = 0; for (let i = 0; i < 9000; i++) { s.player.safe = 9; s.player.turtle = turtle; s.tick(idle()); for (const e of s.events.splice(0)) if (e.kind === "windup") { n++; if (e.id) heavy++; } } return heavy / n; };
    expect(share(4)).toBeGreaterThan(share(0) + 0.3);
  });
  it("next to an edge drops you off it instead of doing nothing, and rolls the landing", () => {
    const s = yard([{ type: "building", x: 2, y: 2, w: 4, h: 4, p: { levels: 1 } }], { guard: null, at: [5.7, 4, 1] });
    const k = run(s, 0.8, { x: 1, guardPressed: true }); expect(k).toContain("roll"); expect(s.player.z).toBe(0); expect(s.player.boost).toBeGreaterThan(0);
  });
});

describe("Hit", () => {
  it("the same trick too often gets read", () => {
    const s = angry(yard([], { at: [11.2, 10, 0] })), g = s.guards[0], seen: string[] = [];
    for (let i = 0; i < 5; i++) { g.balance = 9; g.aim = 0; s.player.safe = 9; seen.push(...run(s, 0.3, { hitPressed: true })); }
    expect(seen).toContain("read");
  });
  it("an auditor's clipboard stops jabs but not sweeps", () => {
    const s = angry(yard([], { guard: "auditor", at: [11.2, 10, 0] })); s.turn = () => false; expect(run(s, 0.25, { hitPressed: true })).toContain("block"); expect(s.guards[0].balance).toBe(6);
    const q = angry(yard([], { guard: "auditor", at: [11.2, 10, 0] })); q.player.safe = 9; run(q, 0.7, { hitPressed: true, hit: true }); expect(q.guards[0].balance).toBeLessThan(6);
  });
  it("finishes an open guard, then chains to the next", () => {
    const s = angry(yard([foe(14, 10, "b")], { at: [11.2, 10, 0] })); s.player.safe = 9; const [b, g] = s.guards; g.off(99);
    run(s, 0.4, { hitPressed: true }); expect(g.down).toBe(true); expect(b.down).toBe(false);
    run(s, 0.4, { hitPressed: true }); expect(b.down).toBe(true); expect(s.stats.takedowns).toBe(2);
  });
});

describe("using the place", () => {
  const shoved = (extra: Obj[], z = 0) => { const s = yard(extra, { at: [9.2, 10, z] }); const g = s.guards[0]; g.z = z * 1.5; g.face = Math.PI; angry(s); g.balance = 2; s.player.safe = 9; s.tick(idle()); s.tick(idle()); expect(s.context).toBe("shove"); const k = run(s, 0.1, { usePressed: true }); expect(g.down).toBe(true); return { g, k }; };
  it("walls, edges and water all finish a wobbling guard, and the prompt says so", () => {
    expect(shoved([{ type: "building", x: 11, y: 8, w: 2, h: 4, p: { levels: 1 } }]).k).toContain("slam");
    expect(shoved([{ type: "water", x: 11, y: 6, w: 4, h: 8 }]).g.wet).toBe(true);
    const roof = shoved([{ type: "building", x: 6, y: 8, w: 5, h: 4, p: { levels: 1 } }], 1); expect(roof.g.z).toBe(0); expect(roof.g.gone).toBe(true);
  });
  it("a chirper in the ear stuns, and knocks a drone out of the air", () => {
    const s = angry(yard([], { at: [8.5, 10, 0] })); s.player.safe = 9; s.guards[0].x = 15.7; s.player.face = 0; run(s, 0.6, { lurePressed: true }); expect(s.guards[0].stun).toBeGreaterThan(0);
    const q = yard([], { guard: "drone", at: [5.4, 10, 0] }); q.player.face = 0; run(q, 0.7, { lurePressed: true }); expect(q.guards[0].down).toBe(true);
  });
});

it("the takedown bank has a finish for every mood, side and tool", () => {
  for (const mood of Object.values(BANK)) for (const side of Object.values(mood)) for (const id of Object.values(side)) expect(TAKEDOWN_SECS[id]).toBeGreaterThan(0);
});
