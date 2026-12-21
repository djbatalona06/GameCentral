import { describe, expect, it } from "vitest";
import { score, solve, tension, type Stops } from "../../src/sim/reels";
import * as R from "../../src/sim/run";
import { SYMBOLS, type Sym } from "../../src/sim/symbols";

const same = (s: Sym): Sym[] => [s, s, s];

describe("reels", () => {
  it("adds up single symbols when nothing lines up", () => {
    const o = score([["sword", "shield", "mana"], ["shield", "skull", "sword"], ["mana", "sword", "skull"]], [1, 1, 1]);
    expect(o).toMatchObject({ damage: 6, block: 4, mana: 2, hurt: 4, lines: [] });
  });
  it("multiplies every line by the number of lines", () => {
    const o = score([same("sword"), same("sword"), same("sword")], [1, 1, 1]);
    expect(o.lines).toHaveLength(5);
    expect(o.damage).toBe(9 * 2 + 5 * 8 * 5);
  });
  it("lets stars finish a line, but never a Skull line", () => {
    const strips: Sym[][] = [["coin", "star", "heart"], ["shield", "sword", "mana"], ["heart", "sword", "coin"]];
    expect(score(strips, [1, 1, 1]).lines).toEqual([{ line: 1, family: "sword" }]);
    strips[1][1] = strips[2][1] = "skull";
    expect(score(strips, [1, 1, 1]).lines).toEqual([]);
  });
  it("only builds jackpot tension when two real stars are lined up, and states the true chance", () => {
    const strips = R.newRun(1).strips;
    const stops: Stops = [6, 5, 0];
    expect(tension(strips, stops, 2)).toEqual({ level: 2, chance: 0.1 });
    expect(tension(strips, [0, 0, 0], 2).level).toBeLessThan(2);
  });
  it("shows ambush odds that match thousands of real spins", () => {
    const run = R.newRun(7);
    const target = R.ambushTarget(run);
    const plan = solve(run.strips, (o) => (o.damage >= target ? 1 : 0), 2);
    let wins = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      run.phase = "ready"; run.charges = 2; run.held = [false, false, false];
      R.spin(run);
      for (;;) {
        const m = plan.move(run.stops, run.charges);
        if (m.type === "keep") break;
        if (m.type === "nudge") R.nudge(run, m.reel, m.by);
        else { run.held = [0, 1, 2].map((r) => !!(m.mask & (1 << r))) as R.Run["held"]; R.spin(run); }
      }
      if (R.preview(run).damage >= target) wins++;
    }
    expect(wins / n).toBeCloseTo(plan.expected, 1);
    expect(Math.abs(wins / n - plan.expected)).toBeLessThan(0.015);
  });
  it("spins every strip position equally often", () => {
    const run = R.newRun(3), seen = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) { run.phase = "ready"; R.spin(run); seen[run.stops[2]]++; }
    for (const n of seen) expect(Math.abs(n / 20000 - 0.1)).toBeLessThan(0.01);
  });
});

describe("a run", () => {
  it("held reels stay put and only two charges are given", () => {
    const run = R.newRun(5);
    expect(R.toggleHold(run, 0)).toBe(false);
    R.spin(run);
    R.toggleHold(run, 0);
    const kept = run.stops[0];
    expect(R.spin(run)).toBe(true);
    expect(run.stops[0]).toBe(kept);
    expect(R.nudge(run, 1, 1)).toBe(true);
    expect(R.nudge(run, 1, 1)).toBe(false);
    expect(R.spin(run)).toBe(false);
  });
  it("a saved run gives the same luck after reloading", () => {
    const run = R.newRun(9);
    R.spin(run);
    const copy = JSON.parse(JSON.stringify(run)) as R.Run;
    expect(R.isRun(copy)).toBe(true);
    R.spin(run); R.spin(copy);
    expect(copy).toEqual(run);
  });
  it("rejects damaged saves", () => {
    for (const bad of [null, {}, { version: 2 }, { ...R.newRun(1), strips: [["nope"], [], []] }, { ...R.newRun(1), stops: [99, 0, 0] }]) expect(R.isRun(bad)).toBe(false);
  });
  it("blocks damage, and a winning blow beats your own Skulls", () => {
    const run = R.newRun(1);
    run.strips = [same("shield"), same("tower"), ["shield", "mana", "coin"]];
    run.stops = [1, 1, 1]; run.phase = "spun";
    expect(R.strike(run)).toMatchObject({ taken: 0 });
    run.strips = [same("sword"), same("sword"), same("skull")];
    run.stops = [1, 1, 1]; run.phase = "spun"; run.hp = 1; run.enemy.hp = 1;
    R.strike(run);
    expect(run).toMatchObject({ hp: 1, phase: "reward" });
  });
  it("banking keeps the prize; a lost ambush loses it and hurts", () => {
    const won = R.newRun(1);
    won.phase = "reward"; won.pot = 16;
    const lost = structuredClone(won);
    R.bank(won);
    expect(won).toMatchObject({ gold: 16, pot: 0, fight: 1, phase: "ready" });
    R.doubleDown(lost);
    lost.phase = "spun"; lost.strips = [same("shield"), same("shield"), same("shield")]; lost.stops = [0, 0, 0];
    expect(R.strike(lost)).toMatchObject({ ambush: "lost", taken: 8 });
    expect(lost).toMatchObject({ gold: 0, pot: 0, hp: R.MAX_HP - 8, fight: 1 });
  });
  it("winning ambushes doubles the prize, three times at most", () => {
    const run = R.newRun(1);
    run.phase = "reward"; run.pot = 10;
    run.strips = [same("sword"), same("sword"), same("sword")]; run.stops = [0, 0, 0];
    for (let i = 0; i < 3; i++) { expect(R.doubleDown(run)).toBe(true); R.spin(run); R.strike(run); }
    expect(run.pot).toBe(80);
    expect(R.doubleDown(run)).toBe(false);
  });
  it("hexes leave after the fight", () => {
    const run = R.newRun(1);
    run.strips[0].push("hex"); run.stops[0] = 10; run.enemy.hp = 1; run.mana = 10;
    R.castBolt(run);
    expect(run.phase).toBe("reward");
    expect(run.strips.flat()).not.toContain("hex");
    expect(R.isRun(run)).toBe(true);
  });
  it("the workshop changes the real reels and charges the right price", () => {
    const run = R.newRun(1);
    run.phase = "reward"; run.fight = 2; run.pot = 50;
    R.bank(run);
    expect(run).toMatchObject({ phase: "workshop", picks: 2 });
    const sym = run.offer[0];
    expect(R.draft(run, sym, 1)).toBe(true);
    expect(run.strips[1]).toHaveLength(11);
    expect(run.strips[1]).toContain(sym);
    expect(R.purge(run, 0, "skull")).toBe(true);
    expect(run.strips[0]).not.toContain("skull");
    expect(run.gold).toBe(10);
    expect(R.purge(run, 1, "skull")).toBe(false);
    R.nextFloor(run);
    expect(run).toMatchObject({ floor: 2, fight: 0, phase: "ready" });
  });
  it("every symbol has a description", () => {
    for (const s of Object.values(SYMBOLS)) expect(s.about.length).toBeGreaterThan(4);
  });
});
