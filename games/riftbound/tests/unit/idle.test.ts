import { describe, expect, it } from "vitest";
import { offlineSeconds, produce, settle } from "../../src/sim/idle";
import { newSave } from "../../src/sim/save";
import { GameSim } from "../../src/sim/GameSim";

describe("idle production", () => {
  it("caps away time at six hours", () => {
    expect(offlineSeconds(0, 10 * 3600 * 1000)).toBe(6 * 3600);
    expect(offlineSeconds(0, 3600 * 1000)).toBe(3600);
  });

  it("gives nothing when the clock went backwards", () => {
    expect(offlineSeconds(5000, 1000)).toBe(0);
    expect(offlineSeconds(Number.NaN, 1000)).toBe(0);
  });

  it("one hour away equals 3600 one-second ticks", () => {
    const s = newSave(0);
    s.stations.grove.assigned = ["emberkit"];
    const once = produce(s.stations, 3600, ["verdant"]).items.wood!;
    let sum = 0;
    for (let i = 0; i < 3600; i++) sum += produce(s.stations, 1, ["verdant"]).items.wood!;
    expect(sum).toBeCloseTo(once, 6);
  });

  it("keeps fractions in the carry instead of losing them", () => {
    const carry: Record<string, number> = {};
    const inv: Record<string, number> = { wood: 0 };
    for (let i = 0; i < 10; i++) settle(carry, { wood: 0.25 }, inv);
    expect(inv.wood).toBe(2);
    expect(carry.wood).toBeCloseTo(0.5);
  });

  it("applies offline rewards once and moves lastSeen forward", () => {
    const save = newSave(0);
    save.party = ["pebblet", "dewdrop"];
    save.stations.grove.assigned = ["emberkit"];
    const sim = new GameSim(save);
    const res = sim.applyOffline(2 * 3600 * 1000);
    expect(res.seconds).toBe(7200);
    expect(sim.save.inventory.wood).toBeGreaterThan(50);
    expect(sim.applyOffline(2 * 3600 * 1000).seconds).toBe(0);
  });
});
