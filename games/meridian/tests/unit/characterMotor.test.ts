// Tests for the Jolt-style character motor (src/sim/physics/CharacterMotor.ts), driven through the
// real PlayerController so they check what the player actually feels.
import { describe, expect, it } from "vitest";
import { LevelBuilder } from "../../src/sim/world/LevelBuilder";
import { GameSim, defaultGameplay } from "../../src/sim/GameSim";
import { TUNING } from "../../src/config/tuning";
import { DT, frame, player, run, testChapter } from "./helpers";

const SKY = { top: "#000", bottom: "#000", fog: "#000", fogDensity: 0 };

/** A flat yard plus whatever the test adds. */
function yard(add: (b: LevelBuilder) => void) {
  return () => {
    const b = new LevelBuilder("motor", SKY);
    b.box([-30, -1, -30], [30, 0, 30], "ground");
    add(b);
    b.checkpoint("start", [0, 0, 0], 0, "Start");
    return b.build();
  };
}

describe("character motor", () => {
  it("slides along a wall when running into it at an angle (no sticky walls)", () => {
    // testLevel's wall spans z = 10..12. Run diagonally into it.
    const { world, p } = player([-3, 0, 8]);
    run(p, world, 90, frame({ move: [0.7071, 0.7071] }));
    expect(p.pos.z).toBeLessThanOrEqual(10 - TUNING.player.radius + 0.02);
    expect(p.pos.x).toBeGreaterThan(2); // kept moving sideways along the wall
    expect(p.grounded).toBe(true);
  });

  it("walks up a gentle 30° ramp", () => {
    const level = yard((b) => b.ramp([-2, 0, 2], [2, 1.155, 4], "z", 1)); // 1.155 / 2 = tan 30°
    const { world, p } = player([0, 0, 0], 0, level());
    run(p, world, 120, frame({ move: [0, 1] }));
    expect(p.pos.z).toBeGreaterThan(4);
  });

  it("cannot run up a 60° slope", () => {
    const level = yard((b) => b.ramp([-2, 0, 2], [2, 3.46, 4], "z", 1)); // 3.46 / 2 = tan 60°
    const { world, p } = player([0, 0, 0], 0, level());
    let maxY = 0;
    run(p, world, 180, () => {
      maxY = Math.max(maxY, p.pos.y);
      return frame({ move: [0, 1] });
    });
    expect(maxY).toBeLessThan(1);
  });

  it("steps up a 0.35 m kerb but not a 0.5 m block", () => {
    const low = yard((b) => b.box([-3, 0, 2], [3, 0.35, 25], "stone"));
    const a = player([0, 0, 0], 0, low());
    run(a.p, a.world, 90, frame({ move: [0, 1] }));
    expect(a.p.pos.z).toBeGreaterThan(3);
    expect(a.p.pos.y).toBeCloseTo(0.35, 2);

    const high = yard((b) => b.box([-3, 0, 2], [3, 0.5, 6], "stone"));
    const c = player([0, 0, 0], 0, high());
    run(c.p, c.world, 90, frame({ move: [0, 1] }));
    expect(c.p.pos.z).toBeLessThan(2);
    expect(c.p.pos.y).toBeCloseTo(0, 2);
  });

  it("stays glued to a ramp while running down it (no hopping)", () => {
    // Falls toward +z: high at z = 2, low at z = 6 (about 20°).
    const level = yard((b) => {
      b.box([-2, 0, -2], [2, 1.46, 2], "stone");
      b.ramp([-2, 0, 2], [2, 1.46, 6], "z", -1);
    });
    const { world, p } = player([0, 1.46, 0], 0, level());
    let airFrames = 0;
    run(p, world, 100, () => {
      if (p.pos.z > 2.2 && p.pos.z < 5.8 && !p.grounded) airFrames++;
      return frame({ move: [0, 1] });
    });
    expect(p.pos.z).toBeGreaterThan(6);
    expect(airFrames).toBe(0);
  });

  it("eases out of a wall it starts slightly inside", () => {
    const { world, p } = player([0, 0, 10 - TUNING.player.radius + 0.06]); // 6 cm into the wall
    run(p, world, 30, frame());
    expect(p.pos.z).toBeLessThanOrEqual(10 - TUNING.player.radius + 0.021);
    expect(p.pos.y).toBeCloseTo(0, 2);
  });

  it("keeps a moving platform's speed after jumping off it", () => {
    const level = () => {
      const b = new LevelBuilder("movers", SKY);
      b.box([-10, -1, -10], [30, 0, 10], "ground");
      b.box([-1, 2, 2], [1, 3, 4], "metal", { group: "raft" });
      b.mover("m1", "raft", [[0, 0, 0], [12, 0, 0]], 2, { pause: 0 });
      b.checkpoint("start", [0, 3, 3], 0, "Start");
      return b.build();
    };
    const s = new GameSim(testChapter(level), defaultGameplay());
    for (let i = 0; i < 30; i++) s.step(DT, frame());
    s.step(DT, frame({ pressed: ["jump"] }));
    expect(s.player.vel.x).toBeGreaterThan(1.5); // the raft moves at 2 m/s along +x
    const x0 = s.player.pos.x;
    for (let i = 0; i < 20; i++) s.step(DT, frame());
    expect(s.player.pos.x - x0).toBeGreaterThan(0.5);
  });
});
