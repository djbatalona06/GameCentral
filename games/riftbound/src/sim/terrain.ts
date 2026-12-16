import { hash2, smoothstep, clamp } from "./rng";
import type { BiomeId } from "./types";

// The world's shape as plain maths, so the game logic, the camera and the renderer all agree on
// where the ground is. The island is about 300 m across: Verdant Hollow in the middle, then
// Glass Dunes (east), Skyshard Peaks (north) and Mycelium Deep (south-west) around it.

export const WORLD_RADIUS = 150;
export const PLAY_RADIUS = 136;
export const WATER_LEVEL = -0.6;
export const INNER_RADIUS = 70; // Verdant Hollow ends here

const SECTORS: { id: BiomeId; angle: number }[] = [
  { id: "dunes", angle: 0 },
  { id: "skyshard", angle: (-2 * Math.PI) / 3 },
  { id: "mycelium", angle: (2 * Math.PI) / 3 },
];

function valueNoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, z: number, seed = 7, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * f, z * f, seed + i * 31);
    f *= 2;
    amp *= 0.5;
  }
  return sum / (1 - Math.pow(0.5, octaves)); // 0..1
}

/** How much each biome shapes this spot. Weights add up to 1. */
export function biomeWeights(x: number, z: number): Record<BiomeId, number> {
  const r = Math.hypot(x, z);
  const inner = 1 - smoothstep(INNER_RADIUS - 10, INNER_RADIUS + 10, r);
  const a = Math.atan2(z, x);
  const raw = SECTORS.map((s) => {
    let d = Math.abs(a - s.angle) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    return smoothstep(Math.PI * 0.45, Math.PI * 0.22, d);
  });
  const total = raw.reduce((p, c) => p + c, 0) || 1;
  const out = { verdant: inner } as Record<BiomeId, number>;
  SECTORS.forEach((s, i) => (out[s.id] = ((1 - inner) * raw[i]) / total));
  return out;
}

/** The biome you are standing in (the one that shapes the ground most). */
export function biomeAt(x: number, z: number): BiomeId {
  if (Math.hypot(x, z) < INNER_RADIUS) return "verdant";
  const a = Math.atan2(z, x);
  let best: BiomeId = "dunes";
  let bestD = Infinity;
  for (const s of SECTORS) {
    let d = Math.abs(a - s.angle) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}

function biomeHeight(id: BiomeId, x: number, z: number, r: number): number {
  switch (id) {
    case "verdant":
      return 1.2 + fbm(x * 0.025, z * 0.025, 11) * 6 - 2 + fbm(x * 0.1, z * 0.1, 3, 2) * 0.8;
    case "dunes": {
      const ridge = Math.sin(x * 0.11 + fbm(x * 0.02, z * 0.02, 5) * 6) * 0.5 + 0.5;
      return 2.4 + ridge * ridge * 4.5 + fbm(x * 0.04, z * 0.04, 17) * 2;
    }
    case "mycelium":
      return 0.6 + fbm(x * 0.05, z * 0.05, 23) * 3.2 - smoothstep(0.55, 0.8, fbm(x * 0.03, z * 0.03, 29)) * 3;
    case "skyshard": {
      const n = fbm(x * 0.03, z * 0.03, 41, 5);
      const ridged = 1 - Math.abs(n * 2 - 1);
      return 4 + ridged * ridged * 16 + smoothstep(INNER_RADIUS, 130, r) * 12;
    }
  }
}

/** Ground height in metres at (x, z). */
export function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const w = biomeWeights(x, z);
  let h = 0;
  for (const id of Object.keys(w) as BiomeId[]) if (w[id] > 0.001) h += w[id] * biomeHeight(id, x, z, r);
  // Flatten Hearthstead so buildings sit level.
  h = h + (2.2 - h) * (1 - smoothstep(12, 22, r));
  // The island slopes into the sea at its edge.
  const edge = smoothstep(PLAY_RADIUS - 6, WORLD_RADIUS, r);
  return h * (1 - edge) + -6 * edge;
}

/** Ground slope normal (approximate), used for placing props. */
export function slopeAt(x: number, z: number): number {
  const e = 0.75;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return clamp(Math.hypot(dx, dz) / (2 * e), 0, 10);
}
