import { describe, expect, it } from "vitest";
import { checked, checkedSettings, DEFAULTS, fromCode, newSave, toCode } from "../../src/save";
import { levelIds } from "../../src/levels";

const played = () => {
  const s = newSave(2);
  s.campaign.missionsCompleted = levelIds.slice(0, 2); s.campaign.currentMissionId = levelIds[2]; s.progression = { currency: 7, upgrades: { soles: 1 } };
  s.campaign.checkpoint = { missionId: levelIds[2], state: { x: 4, y: 5, z: 1.5, time: 30, lures: 1, done: ["tapA"], letters: [], downed: [3], stats: { detections: 1, takedowns: 0 } } };
  s.challenges[levelIds[0]] = { unseen: true, gentle: false, quick: true, letters: ["a"], best: 88 };
  return s;
};

describe("save codes", () => {
  it("survive a round trip, line breaks and all", () => { const s = played(), code = toCode(s); expect(fromCode(code.replace(/(.{60})/g, "$1\n "), 2)).toEqual(s); });
  it("go into the slot that asked for them", () => expect(fromCode(toCode(played()), 3).slotId).toBe(3));
  it("are refused when cut short, changed or nonsense", () => {
    const code = toCode(played());
    for (const bad of ["", "hello", "LC1.x.y", "LC1..", code.slice(0, -8), code.replace(/.$/, (c) => (c === "A" ? "B" : "A")), "x".repeat(70000)]) expect(() => fromCode(bad, 1)).toThrow(/code/);
  });
});

describe("checking a save", () => {
  it("leaves a good save alone", () => { const s = played(); expect(checked(JSON.parse(JSON.stringify(s)), 2)).toEqual(s); });
  it("refuses other files and saves from the future", () => {
    for (const bad of [null, 5, "x", [], {}, { schemaVersion: "1" }]) expect(() => checked(bad, 1)).toThrow();
    expect(() => checked({ ...played(), schemaVersion: 99 }, 1)).toThrow(/newer/);
  });
  it("repairs silly values instead of trusting them", () => {
    const s = checked({ schemaVersion: 1, campaign: { currentMissionId: "m5", missionsCompleted: ["m0", "nope", 3], checkpoint: { missionId: "m5", state: { x: 1, y: 1, z: 0 } } }, progression: { currency: 1e99, upgrades: { soles: 50, hack: 1 } }, challenges: { m0: { unseen: "yes", letters: [1, "a", "a"] } } }, 1);
    expect(s.campaign).toEqual({ currentMissionId: "m1", missionsCompleted: ["m0"], checkpoint: null, city: null }); // no skipping ahead
    expect(s.progression).toEqual({ currency: 999, upgrades: { soles: 2 } });
    expect(s.challenges.m0).toEqual({ unseen: false, gentle: false, quick: false, letters: ["a"], best: 0 });
  });
  it("brings a version 1 save forward without losing anything", () => {
    const s = played(), old = JSON.parse(JSON.stringify(s)); old.schemaVersion = 1; delete old.campaign.city;
    expect(checked(old, 2)).toEqual(s);
  });
  it("keeps your place in the city and the jobs you did there, once the city is open", () => {
    const s = played(); s.campaign.city = { ...s.campaign.checkpoint!.state, x: 140, jobs: ["leak"] };
    expect(checked(JSON.parse(JSON.stringify(s)), 2).campaign.city).toEqual(s.campaign.city);
    s.campaign.missionsCompleted = []; expect(checked(JSON.parse(JSON.stringify(s)), 2).campaign.city).toBe(null);
  });
  it("drops a checkpoint with a broken position", () => { const s = played(); (s.campaign.checkpoint!.state as { x: unknown }).x = "4"; expect(checked(s, 2).campaign.checkpoint).toBe(null); });
  it("keeps settings inside their sliders", () => expect(checkedSettings({ music: 9, difficulty: -1, mirror: true, buzz: "no" })).toEqual({ ...DEFAULTS, music: 1, difficulty: 0.5, mirror: true }));
});
