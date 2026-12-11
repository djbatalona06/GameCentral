// A grid of ground heights, made from each chapter's Blender terrain (scripts/bake-heightfields.mjs).
//
// Plain words: imagine laying graph paper over the land and writing down how high the ground is at
// every corner of every square. To find the height anywhere in between, blend the four corners
// around that spot. That's all this is, and it lets the game ask "how high is the hill here?"
// without touching the 3D model.
//
// Ported from Terrain3D (MIT, © Cory Petkovsek, Roope Palmroos and contributors,
// https://github.com/TokisanGames/Terrain3D): `Terrain3DData::get_height` (bilinear blend of the
// four nearest samples, NaN marks a hole), `get_normal` (central differences) and
// `get_raycast_result` (march along the ray, then refine). Terrain3D splits the world into regions
// of N×N samples; Meridian's terrains are small, so one region covers the whole chapter.

import { type V3, v3 } from "../math";

export interface HeightfieldData {
  /** World x and z of sample (0, 0). */
  originX: number;
  originZ: number;
  /** Metres between samples (Terrain3D's vertex_spacing). */
  spacing: number;
  /** Samples along x and z. */
  w: number;
  h: number;
  /** Row-major heights (z rows of x samples). NaN = no ground (a hole or outside the bake). */
  heights: Float32Array;
}

/** File format: "MHF1", then w, h (uint32), originX, originZ, spacing, minY, maxY (float32), then w*h uint16. 0 = hole. */
export const HEIGHTFIELD_MAGIC = 0x3146484d; // "MHF1" little-endian

export class Heightfield {
  constructor(readonly d: HeightfieldData) {}

  /** Reads a baked `.height.bin` file. */
  static decode(buf: ArrayBuffer): Heightfield {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== HEIGHTFIELD_MAGIC) throw new Error("Not a Meridian heightfield file");
    const w = dv.getUint32(4, true);
    const h = dv.getUint32(8, true);
    const originX = dv.getFloat32(12, true);
    const originZ = dv.getFloat32(16, true);
    const spacing = dv.getFloat32(20, true);
    const minY = dv.getFloat32(24, true);
    const maxY = dv.getFloat32(28, true);
    const q = new Uint16Array(buf, 32, w * h);
    const heights = new Float32Array(w * h);
    const step = (maxY - minY) / 65534;
    for (let i = 0; i < q.length; i++) heights[i] = q[i] === 0 ? NaN : minY + (q[i] - 1) * step;
    return new Heightfield({ originX, originZ, spacing, w, h, heights });
  }

  /** Writes the compact file (heights quantised to 1/65534 of the height range, about 1 mm). */
  encode(): ArrayBuffer {
    const { w, h, heights } = this.d;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const y of heights) {
      if (Number.isNaN(y)) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (minY === Infinity) minY = maxY = 0;
    if (maxY - minY < 1e-6) maxY = minY + 1e-3;
    const buf = new ArrayBuffer(32 + w * h * 2);
    const dv = new DataView(buf);
    dv.setUint32(0, HEIGHTFIELD_MAGIC, true);
    dv.setUint32(4, w, true);
    dv.setUint32(8, h, true);
    dv.setFloat32(12, this.d.originX, true);
    dv.setFloat32(16, this.d.originZ, true);
    dv.setFloat32(20, this.d.spacing, true);
    dv.setFloat32(24, minY, true);
    dv.setFloat32(28, maxY, true);
    const q = new Uint16Array(buf, 32, w * h);
    const k = 65534 / (maxY - minY);
    for (let i = 0; i < heights.length; i++) q[i] = Number.isNaN(heights[i]) ? 0 : 1 + Math.round((heights[i] - minY) * k);
    return buf;
  }

  private sample(ix: number, iz: number): number {
    const { w, h, heights } = this.d;
    if (ix < 0 || iz < 0 || ix >= w || iz >= h) return NaN;
    return heights[iz * w + ix];
  }

  /** Ground height at (x, z), blending the four nearest samples. NaN where there is no ground. */
  height(x: number, z: number): number {
    const { originX, originZ, spacing } = this.d;
    const fx = (x - originX) / spacing;
    const fz = (z - originZ) / spacing;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = this.sample(ix, iz);
    const h10 = this.sample(ix + 1, iz);
    const h01 = this.sample(ix, iz + 1);
    const h11 = this.sample(ix + 1, iz + 1);
    // Any missing corner makes the whole square a hole, as in Terrain3D.
    if (Number.isNaN(h00 + h10 + h01 + h11)) return NaN;
    const a = h00 + (h10 - h00) * tx;
    const b = h01 + (h11 - h01) * tx;
    return a + (b - a) * tz;
  }

  /** Upward-facing surface direction at (x, z) from the slope around it. */
  normal(x: number, z: number): V3 {
    const e = this.d.spacing;
    const l = this.height(x - e, z);
    const r = this.height(x + e, z);
    const b = this.height(x, z - e);
    const f = this.height(x, z + e);
    if (Number.isNaN(l + r + b + f)) return v3(0, 1, 0);
    const nx = l - r;
    const nz = b - f;
    const ny = 2 * e;
    const n = Math.hypot(nx, ny, nz);
    return v3(nx / n, ny / n, nz / n);
  }

  /**
   * First point where a ray meets the ground, within `maxT` metres. Walks along the ray in half-cell
   * steps until it goes below the ground, then halves the gap until it's within a millimetre.
   */
  raycast(origin: V3, dir: V3, maxT: number): { t: number; point: V3; normal: V3 } | null {
    const step = this.d.spacing * 0.5;
    const above = (t: number) => {
      const y = origin.y + dir.y * t;
      const g = this.height(origin.x + dir.x * t, origin.z + dir.z * t);
      return Number.isNaN(g) ? null : y - g;
    };
    let prevT = 0;
    let prev = above(0);
    for (let t = step; ; t += step) {
      const tt = Math.min(t, maxT);
      const cur = above(tt);
      if (cur !== null && cur <= 0 && (prev === null || prev > 0)) {
        let lo = prev === null ? tt : prevT;
        let hi = tt;
        if (prev !== null) {
          for (let i = 0; i < 24 && hi - lo > 1e-3; i++) {
            const mid = (lo + hi) / 2;
            const m = above(mid);
            if (m !== null && m <= 0) hi = mid;
            else lo = mid;
          }
        }
        const point = { x: origin.x + dir.x * hi, y: origin.y + dir.y * hi, z: origin.z + dir.z * hi };
        return { t: hi, point, normal: this.normal(point.x, point.z) };
      }
      prevT = tt;
      prev = cur;
      if (tt >= maxT) return null;
    }
  }
}
