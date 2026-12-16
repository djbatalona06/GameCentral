import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Tiny helpers for building chunky low-poly models out of coloured boxes, cones and the like.
// Every model is one merged geometry with vertex colours, so a whole forest can be a handful of
// draw calls.

const _c = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

/**
 * Nudge a colour's hue, saturation and lightness the way a person sees it (sRGB).
 * three.js's own offsetHSL works in linear space, where dark colours sit near zero, so taking
 * even 10% off a dark teal turns it pure black. Doing the maths in sRGB keeps it a darker teal.
 */
export function shiftHSL(c: THREE.Color, dh: number, ds: number, dl: number): THREE.Color {
  c.getHSL(_hsl, THREE.SRGBColorSpace);
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  return c.setHSL((_hsl.h + dh + 1) % 1, clamp01(_hsl.s + ds), clamp01(_hsl.l + dl), THREE.SRGBColorSpace);
}

export function tint(geo: THREE.BufferGeometry, color: number, jitter = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    _c.setHex(color);
    if (jitter) shiftHSL(_c, 0, 0, (Math.sin(i * 12.9898) * 0.5) * jitter);
    for (let k = 0; k < 3 && i + k < n; k++) {
      cols[(i + k) * 3] = _c.r;
      cols[(i + k) * 3 + 1] = _c.g;
      cols[(i + k) * 3 + 2] = _c.b;
    }
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  if (g.attributes.uv) g.deleteAttribute("uv");
  return g;
}

export interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  jitter?: number;
}

export function box(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d);
}
export function cone(r: number, h: number, seg = 5): THREE.BufferGeometry {
  return new THREE.ConeGeometry(r, h, seg);
}
export function cyl(rt: number, rb: number, h: number, seg = 6): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rt, rb, h, seg);
}
export function ico(r: number, detail = 0): THREE.BufferGeometry {
  return new THREE.IcosahedronGeometry(r, detail);
}
export function oct(r: number): THREE.BufferGeometry {
  return new THREE.OctahedronGeometry(r, 0);
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Merge coloured parts into a single geometry. */
export function build(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map((p) => {
    const g = tint(p.geo, p.color, p.jitter ?? 0);
    _e.set(...(p.rot ?? [0, 0, 0]));
    _q.setFromEuler(_e);
    _p.set(...(p.at ?? [0, 0, 0]));
    _s.set(...(p.scale ?? [1, 1, 1]));
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    return g;
  });
  const merged = mergeGeometries(geos, false)!;
  merged.computeVertexNormals();
  return merged;
}

/** Shared flat-shaded material that reads vertex colours. */
export const flatMat = (opts: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...opts });
