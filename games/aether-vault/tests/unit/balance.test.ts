// A careful computer player goes through whole runs, so difficulty changes show up as numbers.
// `npm run balance` plays many more runs and prints a table.
import { expect, it } from "vitest";
import { solve, type Outcome } from "../../src/sim/reels";
import * as R from "../../src/sim/run";

/** `skill` is how many of the two charges the player bothers to use. */
function play(seed: number, skill: number) {
  const run = R.newRun(seed);
  let turns = 0;
  const odds: number[] = [];
  while (run.phase !== "dead" && run.phase !== "won" && turns < 400) {
    if (run.phase === "reward") {
      const p = run.doubles < R.MAX_DOUBLES ? R.ambushOdds(run) : 0;
      odds.push(p);
      if (p > 0.6 && run.hp > 30) R.doubleDown(run); else R.bank(run);
    } else if (run.phase === "workshop") {
      if (run.hp < 35) R.buyHeal(run);
      for (let r = 0; r < 3; r++) R.purge(run, r, "skull");
      const want = ["star", "greatsword", "tower", "heart", "prism", "coin"] as const;
      while (run.picks) R.draft(run, want.find((s) => run.offer.includes(s))!, run.picks);
      R.nextFloor(run);
    } else {
      turns++;
      R.castBolt(run);
      if ((run.phase as R.Phase) !== "ready") continue;
      const it = R.intent, inc = run.ambush ? 0 : it(run).kind === "attack" ? it(run).amount : 0;
      const need = run.enemy.hp + run.enemy.block;
      const value = run.ambush
        ? (o: Outcome) => (o.damage >= run.ambush ? 1 : 0)
        : (o: Outcome) => o.damage >= need ? 60 : o.damage + 1.2 * Math.min(o.block, inc) + o.mana + o.heal - 1.2 * o.hurt;
      const plan = solve(run.strips, value, skill);
      R.spin(run);
      run.charges = skill;
      for (;;) {
        const m = plan.move(run.stops, run.charges);
        if (m.type === "keep") break;
        if (m.type === "nudge") R.nudge(run, m.reel, m.by);
        else { run.held = [0, 1, 2].map((r) => !!(m.mask & (1 << r))) as R.Run["held"]; R.spin(run); }
      }
      R.strike(run);
    }
  }
  return { won: run.phase === "won", floor: run.floor, fight: run.fight, turns, gold: run.gold, odds };
}

it("careful players usually win, casual ones sometimes do, and nobody gets stuck", () => {
  const n = import.meta.env.BALANCE ? 120 : 30;
  const win = [2, 1].map((skill) => {
    const runs = Array.from({ length: n }, (_, i) => play(i * 7919 + 1, skill));
    const share = (f: (r: (typeof runs)[0]) => boolean) => +(runs.filter(f).length / n).toFixed(2);
    const avg = (xs: number[]) => +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2);
    const won = share((r) => r.won);
    if (import.meta.env.BALANCE)
      console.log(JSON.stringify({
        charges: skill, won, lostFirstFight: share((r) => r.floor === 1 && r.fight === 0), pastFloor1: share((r) => r.floor > 1),
        pastFloor2: share((r) => r.floor > 2), turns: avg(runs.map((r) => r.turns)), gold: avg(runs.map((r) => r.gold)), ambushOdds: avg(runs.flatMap((r) => r.odds)),
      }));
    expect(runs.every((r) => r.turns < 400)).toBe(true);
    return won;
  });
  expect(win[0]).toBeGreaterThan(0.5);
  expect(win[1]).toBeGreaterThan(0.05);
  expect(win[1]).toBeLessThan(win[0]);
});
