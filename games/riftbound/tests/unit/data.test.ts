import { describe, expect, it } from "vitest";
import { COMPANIONS, STARTERS, COMPANION_BY_ID } from "../../src/data/companions";

describe("companion roster", () => {
  it("has exactly 100 companions with unique ids", () => {
    expect(COMPANIONS).toHaveLength(100);
    expect(new Set(COMPANIONS.map((c) => c.id)).size).toBe(100);
  });

  it("follows the rarity split 30 / 24 / 18 / 14 / 10 / 4", () => {
    const count = (r: string) => COMPANIONS.filter((c) => c.rarity === r).length;
    expect([count("Common"), count("Uncommon"), count("Rare"), count("Epic"), count("Legendary"), count("Mythic")]).toEqual([30, 24, 18, 14, 10, 4]);
  });

  it("has 12 playable companions, each with a full kit", () => {
    const playable = COMPANIONS.filter((c) => c.status === "playable");
    expect(playable).toHaveLength(12);
    for (const c of playable) {
      expect(c.active?.effects.length, c.id).toBeGreaterThan(0);
      expect(c.passive, c.id).toBeDefined();
      expect(c.idle, c.id).toBeDefined();
      expect(c.active?.name, c.id).toBe(c.signature);
      if (!STARTERS.includes(c.id)) expect(c.cost, c.id).toBeDefined();
    }
  });

  it("starters are playable", () => {
    for (const id of STARTERS) expect(COMPANION_BY_ID[id].status).toBe("playable");
  });

  it("uses no em dashes in player-facing text", () => {
    const text = JSON.stringify(COMPANIONS);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});
