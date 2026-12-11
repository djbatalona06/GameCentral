// Distances and sweeps between the hero's body and the level, for the character motor.
//
// Plain words: the hero's body is a "capsule", like a pill standing on its end. These functions
// answer two questions: "how far is the pill from this wall, and which way is the wall facing?"
// (contacts) and "if the pill slides this far, does it hit anything, and where?" (sweeps).
//
// The level is made of axis-aligned boxes, sloped ramps and (optionally) a terrain heightfield.
// A vertical capsule against a box has a neat closed form: the closest point on the box is found by
// clamping, so no general-purpose solver (like Jolt's GJK) is needed.

import { type V3, clamp, v3 } from "../math";
import { type Aabb, rampHeight, rayAabb } from "../world/World";
import type { RampDef } from "../world/types";
import type { Heightfield } from "../world/Heightfield";

/** The hero's body: a vertical capsule whose bottom touches `y = foot`. */
export interface Capsule {
  x: number;
  z: number;
  /** Bottom of the capsule (the hero's feet plus the character padding). */
  foot: number;
  radius: number;
  height: number;
}

export interface ShapeContact {
  /** Point on the surface nearest the capsule. */
  point: V3;
  /** Direction from the surface to the capsule (Jolt's contact normal). */
  normal: V3;
  /** The surface's own facing direction (Jolt's surface normal): a box face, a ramp top. */
  surface: V3;
  /** Gap between capsule and surface; negative when overlapping. */
  distance: number;
}

/** Centres of the capsule's bottom and top spheres. */
export const capsuleEnds = (c: Capsule) => ({ y0: c.foot + c.radius, y1: c.foot + Math.max(c.radius, c.height - c.radius) });

/** Face direction of a box for a direction from the box to a point outside it. */
function boxFace(dx: number, dy: number, dz: number): V3 {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);
  if (ay >= ax && ay >= az) return v3(0, Math.sign(dy) || 1, 0);
  if (ax >= az) return v3(Math.sign(dx), 0, 0);
  return v3(0, 0, Math.sign(dz));
}

/** Contact between a vertical capsule and a box. */
export function capsuleBox(c: Capsule, b: Aabb): ShapeContact {
  const { y0, y1 } = capsuleEnds(c);
  const r = c.radius;
  const cx = clamp(c.x, b.min.x, b.max.x);
  const cz = clamp(c.z, b.min.z, b.max.z);
  // Nearest heights on the capsule's core segment and on the box.
  let sy: number;
  let by: number;
  if (y1 < b.min.y) {
    sy = y1;
    by = b.min.y;
  } else if (y0 > b.max.y) {
    sy = y0;
    by = b.max.y;
  } else {
    sy = by = clamp((y0 + y1) / 2, Math.max(y0, b.min.y), Math.min(y1, b.max.y));
  }
  const dx = c.x - cx;
  const dy = sy - by;
  const dz = c.z - cz;
  const d = Math.hypot(dx, dy, dz);
  if (d > 1e-6) {
    const normal = v3(dx / d, dy / d, dz / d);
    return { point: v3(cx, by, cz), normal, surface: boxFace(dx, dy, dz), distance: d - r };
  }
  // The core segment is inside the box: push out the shortest way.
  const options: Array<{ push: number; n: V3; p: V3 }> = [
    { push: b.max.y - y0 + r, n: v3(0, 1, 0), p: v3(c.x, b.max.y, c.z) },
    { push: y1 - b.min.y + r, n: v3(0, -1, 0), p: v3(c.x, b.min.y, c.z) },
    { push: b.max.x - c.x + r, n: v3(1, 0, 0), p: v3(b.max.x, sy, c.z) },
    { push: c.x - b.min.x + r, n: v3(-1, 0, 0), p: v3(b.min.x, sy, c.z) },
    { push: b.max.z - c.z + r, n: v3(0, 0, 1), p: v3(c.x, sy, b.max.z) },
    { push: c.z - b.min.z + r, n: v3(0, 0, -1), p: v3(c.x, sy, b.min.z) },
  ];
  let best = options[0];
  for (const o of options) if (o.push < best.push) best = o;
  return { point: best.p, normal: best.n, surface: best.n, distance: -best.push };
}

/** Upward-facing normal of a ramp's top surface. */
export function rampNormal(r: RampDef): V3 {
  const run = r.axis === "x" ? r.max.x - r.min.x : r.max.z - r.min.z;
  const s = (r.max.y - r.min.y) / Math.max(1e-6, run);
  const n = Math.hypot(s, 1);
  return r.axis === "x" ? v3((-r.dir * s) / n, 1 / n, 0) : v3(0, 1 / n, (-r.dir * s) / n);
}

/** Contact with the top of a ramp (only while the capsule stands over it, as before). */
export function capsuleRamp(c: Capsule, r: RampDef): ShapeContact | null {
  const { y0 } = capsuleEnds(c);
  const h = rampHeight(r, c.x, c.z);
  if (h === null) return null;
  if (y0 - h < -0.6) return null; // underneath the ramp, not on it
  const n = rampNormal(r);
  const gap = (y0 - h) * n.y; // distance from the sphere centre to the sloped plane
  const point = v3(c.x - n.x * gap, y0 - n.y * gap, c.z - n.z * gap);
  return { point, normal: n, surface: n, distance: gap - c.radius };
}

/** Contact with the terrain heightfield (only where it is enabled for the level). */
export function capsuleTerrain(c: Capsule, hf: Heightfield): ShapeContact | null {
  const { y0 } = capsuleEnds(c);
  const h = hf.height(c.x, c.z);
  if (Number.isNaN(h) || y0 - h < -1) return null;
  const n = hf.normal(c.x, c.z);
  const gap = (y0 - h) * n.y;
  const point = v3(c.x - n.x * gap, y0 - n.y * gap, c.z - n.z * gap);
  return { point, normal: n, surface: n, distance: gap - c.radius };
}

export interface SweepHit {
  /** Share of the movement completed before touching (0..1). */
  fraction: number;
  /** Surface direction where it was hit. */
  surface: V3;
}

/**
 * Slides a capsule by `disp` and returns the first thing it touches. Things it already overlaps at
 * the start are ignored (Jolt's "ignore initial overlap"), so the solver, not the sweep, pushes out.
 * Boxes are first swept as boxes grown by the capsule (square corners), which finds where the
 * capsule *could* first touch. Near an edge the real, rounded capsule touches later (or not at all),
 * so from there we step forward by the exact gap until it really touches ("conservative
 * advancement"). Without this, she would stand on thin air up to one radius past a box's edge.
 */
export function sweepCapsule(c: Capsule, disp: V3, boxes: Aabb[], ramps: RampDef[], terrain: Heightfield | null): SweepHit | null {
  const L = Math.hypot(disp.x, disp.y, disp.z);
  if (L < 1e-9) return null;
  const dir = v3(disp.x / L, disp.y / L, disp.z / L);
  const { y0, y1 } = capsuleEnds(c);
  const r = c.radius;
  const o = v3(c.x, y0, c.z);
  let best: SweepHit | null = null;
  let bestT = L;
  for (const b of boxes) {
    const grown: Aabb = { min: v3(b.min.x - r, b.min.y - r - (y1 - y0), b.min.z - r), max: v3(b.max.x + r, b.max.y + r, b.max.z + r) };
    if (o.x > grown.min.x && o.x < grown.max.x && o.y > grown.min.y && o.y < grown.max.y && o.z > grown.min.z && o.z < grown.max.z) continue;
    const hit = rayAabb(o, dir, grown, bestT);
    if (!hit || hit.t >= bestT || !(hit.normal.x || hit.normal.y || hit.normal.z)) continue;
    let t = hit.t;
    let surface = hit.normal;
    let touched = false;
    for (let i = 0; i < 24 && t < bestT; i++) {
      const sc = capsuleBox({ ...c, x: c.x + dir.x * t, z: c.z + dir.z * t, foot: c.foot + dir.y * t }, b);
      if (sc.distance < 1e-4) {
        touched = true;
        if (i > 0) surface = sc.surface;
        break;
      }
      t += sc.distance;
    }
    if (touched && t < bestT) {
      bestT = t;
      best = { fraction: t / L, surface };
    }
  }
  for (const rp of ramps) {
    const start = capsuleRamp(c, rp);
    const n = rampNormal(rp);
    const along = n.x * dir.x + n.y * dir.y + n.z * dir.z;
    if (!start || start.distance < 0 || along >= -1e-9) continue;
    const t = start.distance / -along;
    if (t >= bestT) continue;
    const end = { ...c, x: c.x + dir.x * t, z: c.z + dir.z * t, foot: c.foot + dir.y * t };
    if (rampHeight(rp, end.x, end.z) === null) continue;
    bestT = t;
    best = { fraction: t / L, surface: n };
  }
  if (terrain) {
    const hit = terrain.raycast(v3(o.x, o.y - r, o.z), dir, bestT);
    if (hit && hit.t > 1e-4 && hit.t < bestT) {
      bestT = hit.t;
      best = { fraction: hit.t / L, surface: hit.normal };
    }
  }
  return best;
}
