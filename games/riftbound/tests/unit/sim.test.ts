import { describe, expect, it } from "vitest";
import { emptyInput, GameSim, STEP } from "../../src/sim/GameSim";
import { migrate, newSave } from "../../src/sim/save";
import { buildWorld } from "../../src/sim/world";
import { biomeAt, heightAt } from "../../src/sim/terrain";

const run = (sim: GameSim, seconds: number, input = emptyInput()) => {
  for (let i = 0; i < seconds / STEP; i++) sim.step(STEP, input);
};

describe("world", () => {
  it("is the same for the same seed", () => {
    const a = buildWorld(5);
    const b = buildWorld(5);
    expect(a.nodes.map((n) => [n.x, n.z])).toEqual(b.nodes.map((n) => [n.x, n.z]));
  });

  it("has a shrine, camps, nodes and lore stones in every biome", () => {
    const w = buildWorld(20261216);
    for (const b of ["verdant", "dunes", "mycelium", "skyshard"]) {
      expect(w.shrines.filter((s) => s.biome === b)).toHaveLength(1);
      expect(w.camps.filter((c) => c.biome === b).length).toBeGreaterThanOrEqual(3);
      expect(w.nodes.filter((n) => n.biome === b).length).toBeGreaterThan(20);
      expect(w.lore.filter((n) => n.biome === b).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("puts each shrine in its own biome", () => {
    for (const s of buildWorld(1).shrines) expect(biomeAt(s.x, s.z)).toBe(s.biome);
  });

  it("keeps Hearthstead flat", () => {
    expect(Math.abs(heightAt(0, 0) - heightAt(8, 8))).toBeLessThan(0.3);
  });
});

describe("game rules", () => {
  it("starts with the explorer and three starters", () => {
    const sim = new GameSim(newSave(0));
    expect(sim.party.map((p) => p.cid)).toEqual(["hero", "emberkit", "pebblet", "dewdrop"]);
  });

  it("moves the active character with input and lands on the ground", () => {
    const sim = new GameSim(newSave(0));
    const x0 = sim.active.x;
    run(sim, 1, { ...emptyInput(), moveX: 1 });
    expect(sim.active.x).toBeGreaterThan(x0 + 3);
    expect(sim.active.y).toBeCloseTo(heightAt(sim.active.x, sim.active.z), 1);
  });

  it("switches characters", () => {
    const sim = new GameSim(newSave(0));
    run(sim, 0.1, { ...emptyInput(), switchTo: 2 });
    expect(sim.active.cid).toBe("pebblet");
  });

  it("will not let you walk into a biome you have not opened", () => {
    const sim = new GameSim(newSave(0));
    sim.active.x = 66;
    sim.active.z = 0;
    run(sim, 3, { ...emptyInput(), moveX: 1 });
    expect(sim.active.x).toBeLessThan(72);
    expect(sim.drainEvents().some((e) => e.type === "blocked")).toBe(true);
  });

  it("defeats an enemy with basic attacks and pays shards", () => {
    const sim = new GameSim(newSave(0));
    const camp = sim.world.camps.find((c) => c.biome === "verdant")!;
    const enemy = sim.actors.find((a) => a.kind === "enemy" && a.campId === camp.id)!;
    enemy.hp = 1;
    sim.active.x = enemy.x - 1;
    sim.active.z = enemy.z;
    sim.active.facing = Math.PI / 2;
    const before = sim.save.inventory.shards;
    run(sim, 0.5, { ...emptyInput(), attack: true });
    expect(enemy.down).toBe(true);
    expect(sim.save.inventory.shards).toBeGreaterThan(before);
    expect(sim.save.defeats.verdant).toBeGreaterThanOrEqual(1);
  });

  it("Tactical Pulse freezes the fight, then fires queued skills", () => {
    const sim = new GameSim(newSave(0));
    const enemy = sim.actors.find((a) => a.kind === "enemy" && a.biome === "verdant")!;
    sim.active.x = enemy.x - 3;
    sim.active.z = enemy.z;
    run(sim, 0.3);
    expect(sim.engaged().length).toBeGreaterThan(0);
    sim.pulse = 100;
    expect(sim.startPulse()).toBe(true);
    const t = sim.time;
    run(sim, 1);
    expect(sim.time).toBe(t); // frozen
    const ember = sim.party.find((p) => p.cid === "emberkit")!;
    ember.skillCd = 5; // on cooldown, but the pulse lets it act anyway
    sim.togglePulseQueue(ember.id);
    sim.resolvePulse();
    sim.drainEvents();
    run(sim, 0.5);
    expect(sim.pulse).toBeLessThan(100);
  });

  it("summons at a shrine only when everything is paid for", () => {
    const save = newSave(0);
    const sim = new GameSim(save);
    expect(sim.trySummon("mossling")).toBe(false); // shrine not found yet
    save.shrinesFound.push("shrine-verdant");
    expect(sim.trySummon("mossling")).toBe(false); // too poor
    Object.assign(save.inventory, { wood: 20, fiber: 10, shards: 3 });
    expect(sim.trySummon("mossling")).toBe(true);
    expect(save.inventory.wood).toBe(0);
    expect(save.owned.mossling).toBeDefined();
    expect(sim.trySummon("mossling")).toBe(false); // only once
    expect(sim.trySummon("rustshell")).toBe(false); // planned companions cannot be summoned yet
  });

  it("assigns companions between the party and stations", () => {
    const sim = new GameSim(newSave(0));
    expect(sim.assign("emberkit", "grove")).toBeNull();
    expect(sim.save.party).not.toContain("emberkit");
    expect(sim.party.map((p) => p.cid)).not.toContain("emberkit");
    expect(sim.assign("emberkit", "party")).toBeNull();
    expect(sim.save.stations.grove.assigned).not.toContain("emberkit");
  });
});

describe("saves", () => {
  it("round-trips through JSON", () => {
    const sim = new GameSim(newSave(0));
    sim.save.inventory.wood = 42;
    const back = migrate(JSON.parse(JSON.stringify(sim.toSave(1000))), 2000);
    expect(back.inventory.wood).toBe(42);
    expect(back.lastSeen).toBe(1000);
  });

  it("repairs broken or hostile saves", () => {
    const s = migrate({ version: 1, inventory: { wood: -5, stone: "lots" }, owned: { fake: {}, emberkit: { level: 999 } }, party: ["fake", "emberkit"] }, 0);
    expect(s.inventory.wood).toBe(0);
    expect(s.inventory.stone).toBe(0);
    expect(s.owned.fake).toBeUndefined();
    expect(s.owned.emberkit.level).toBe(30);
    expect(s.party).toEqual(["emberkit"]);
    expect(migrate("garbage", 0).version).toBe(1);
    expect(migrate({ version: 99 }, 0).party).toHaveLength(3);
  });
});
