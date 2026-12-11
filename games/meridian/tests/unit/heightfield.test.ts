// Tests for the Terrain3D-style heightfield (src/sim/world/Heightfield.ts).
import { describe, expect, it } from "vitest";
import { Heightfield, HEIGHTFIELD_MAGIC } from "../../src/sim/world/Heightfield";
import { World } from "../../src/sim/world/World";
import { testLevel } from "./helpers";

/** A 10 x 10 grid, 1 m apart, starting at (0, 0), shaped by `f`. */
function grid(f: (x: number, z: number) => number, spacing = 1, w = 10, h = 10) {
  const heights = new Float32Array(w * h);
  for (let iz = 0; iz < h; iz++) for (let ix = 0; ix < w; ix++) heights[iz * w + ix] = f(ix * spacing, iz * spacing);
  return new Heightfield({ originX: 0, originZ: 0, spacing, w, h, heights });
}

describe("heightfield", () => {
  it("blends heights smoothly between samples (bilinear)", () => {
    const hf = grid((x, z) => 2 * x + z); // a flat tilted plane: bilinear is exact on it
    expect(hf.height(3, 4)).toBeCloseTo(10, 5);
    expect(hf.height(3.5, 4.25)).toBeCloseTo(11.25, 5);
  });

  it("says NaN outside the map and in holes", () => {
    const hf = grid(() => 1);
    expect(hf.height(-1, 2)).toBeNaN();
    expect(hf.height(2, 50)).toBeNaN();
    hf.d.heights[5 * 10 + 5] = NaN; // a hole at (5, 5)
    expect(hf.height(5.2, 5.2)).toBeNaN();
    expect(hf.height(2, 2)).toBe(1);
  });

  it("points normals up the right way", () => {
    expect(grid(() => 3).normal(4, 4).y).toBeCloseTo(1, 5);
    const n = grid((x) => x).normal(4, 4); // rises toward +x at 45°
    expect(n.x).toBeCloseTo(-Math.SQRT1_2, 3);
    expect(n.y).toBeCloseTo(Math.SQRT1_2, 3);
  });

  it("finds where a ray hits the ground", () => {
    const hf = grid((x) => x * 0.5);
    const hit = hf.raycast({ x: 4, y: 10, z: 4 }, { x: 0, y: -1, z: 0 }, 20);
    expect(hit).not.toBeNull();
    expect(hit!.point.y).toBeCloseTo(2, 2);
    expect(hit!.t).toBeCloseTo(8, 2);
    expect(hf.raycast({ x: 4, y: 10, z: 4 }, { x: 0, y: 1, z: 0 }, 20)).toBeNull();
  });

  it("saves and loads (MHF1) within a centimetre, keeping holes", () => {
    const hf = grid((x, z) => Math.sin(x) * 3 + z * 0.2, 2);
    hf.d.heights[12] = NaN;
    const buf = hf.encode();
    expect(new DataView(buf).getUint32(0, true)).toBe(HEIGHTFIELD_MAGIC);
    const back = Heightfield.decode(buf);
    expect(back.d.w).toBe(10);
    expect(back.d.spacing).toBe(2);
    expect(back.d.heights[12]).toBeNaN();
    for (let i = 0; i < 100; i++) if (i !== 12) expect(Math.abs(back.d.heights[i] - hf.d.heights[i])).toBeLessThan(0.01);
  });

  it("is only seen by raycasts that ask for it (camera and thrown things)", () => {
    const world = new World(testLevel());
    world.heightfield = new Heightfield({ originX: 15, originZ: -10, spacing: 1, w: 20, h: 20, heights: new Float32Array(400).fill(5) });
    const down = { x: 0, y: -1, z: 0 };
    const from = { x: 20, y: 20, z: 0 };
    expect(world.raycast(from, down, 30, { terrain: true })?.point.y).toBeCloseTo(5, 2);
    expect(world.raycast(from, down, 30)?.point.y).toBeCloseTo(0, 2); // straight to the floor box
  });
});
