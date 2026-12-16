import * as THREE from "three";
import { COMPANION_BY_ID } from "../data/companions";
import { ELEMENT_COLORS, ITEMS } from "../data/world";
import { hash2 } from "../sim/rng";
import type { ItemId } from "../sim/types";
import type { PropKind } from "../sim/world";
import { box, build, cone, cyl, flatMat, ico, oct, shiftHSL, type Part } from "./geo";

// Every creature, prop and building is assembled here from simple shapes. Companions are built
// from data (body plan + element colours + rarity), so all 100 get a model without new art.

export interface CreatureModel {
  root: THREE.Group; // positioned by the renderer
  body: THREE.Group; // bobs and leans
  limbs: THREE.Object3D[]; // swing while walking (legs, wings or tail segments)
  limbMode: "walk" | "flap" | "sway" | "none";
  mat: THREE.MeshLambertMaterial;
  height: number;
  eye: number; // camera height in first person
}

const EYE = 0x1d2226;

const shade = (hex: number, l: number) => shiftHSL(new THREE.Color(hex), 0, 0, l).getHex();

function limb(geo: THREE.BufferGeometry, color: number, mat: THREE.Material, x: number, y: number, z: number, len: number): THREE.Object3D {
  const pivot = new THREE.Object3D();
  pivot.position.set(x, y, z);
  const g = build([{ geo, color, at: [0, -len / 2, 0] }]);
  pivot.add(new THREE.Mesh(g, mat));
  return pivot;
}

function creatureFrom(plan: string, main: number, accent: number, extras: Part[], scale = 1): CreatureModel {
  const mat = flatMat();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const limbs: THREE.Object3D[] = [];
  let parts: Part[] = [];
  let limbMode: CreatureModel["limbMode"] = "walk";
  let height = 1;
  let eye = 0.8;
  const dark = shade(main, -0.12);

  switch (plan) {
    case "quad":
      parts = [
        { geo: box(0.55, 0.42, 0.9), color: main, at: [0, 0.6, 0] },
        { geo: box(0.46, 0.42, 0.44), color: main, at: [0, 0.86, 0.52] },
        { geo: box(0.22, 0.16, 0.18), color: accent, at: [0, 0.78, 0.8] },
        { geo: cone(0.1, 0.28, 4), color: dark, at: [0.15, 1.15, 0.48] },
        { geo: cone(0.1, 0.28, 4), color: dark, at: [-0.15, 1.15, 0.48] },
        { geo: box(0.07, 0.07, 0.04), color: EYE, at: [0.12, 0.92, 0.75] },
        { geo: box(0.07, 0.07, 0.04), color: EYE, at: [-0.12, 0.92, 0.75] },
        { geo: box(0.16, 0.16, 0.5), color: accent, at: [0, 0.75, -0.6], rot: [0.5, 0, 0] },
      ];
      for (const [x, z] of [[0.18, 0.3], [-0.18, 0.3], [0.18, -0.3], [-0.18, -0.3]]) limbs.push(limb(box(0.15, 0.42, 0.15), dark, mat, x, 0.42, z, 0.42));
      height = 1.1;
      eye = 0.95;
      break;
    case "biped":
      parts = [
        { geo: box(0.52, 0.55, 0.38), color: main, at: [0, 0.82, 0] },
        { geo: box(0.5, 0.46, 0.46), color: main, at: [0, 1.32, 0.02] },
        { geo: box(0.36, 0.16, 0.06), color: accent, at: [0, 1.28, 0.25] },
        { geo: box(0.07, 0.08, 0.04), color: EYE, at: [0.11, 1.38, 0.26] },
        { geo: box(0.07, 0.08, 0.04), color: EYE, at: [-0.11, 1.38, 0.26] },
        { geo: box(0.14, 0.42, 0.14), color: dark, at: [0.34, 0.86, 0] },
        { geo: box(0.14, 0.42, 0.14), color: dark, at: [-0.34, 0.86, 0] },
      ];
      limbs.push(limb(box(0.17, 0.55, 0.17), dark, mat, 0.13, 0.56, 0, 0.55), limb(box(0.17, 0.55, 0.17), dark, mat, -0.13, 0.56, 0, 0.55));
      height = 1.6;
      eye = 1.38;
      break;
    case "flyer":
      parts = [
        { geo: ico(0.32, 0), color: main, at: [0, 1.15, 0], scale: [1, 0.9, 1.25] },
        { geo: box(0.32, 0.3, 0.3), color: main, at: [0, 1.3, 0.32] },
        { geo: box(0.06, 0.06, 0.04), color: EYE, at: [0.08, 1.36, 0.48] },
        { geo: box(0.06, 0.06, 0.04), color: EYE, at: [-0.08, 1.36, 0.48] },
        { geo: cone(0.05, 0.3, 3), color: accent, at: [0.08, 1.55, 0.36] },
        { geo: cone(0.05, 0.3, 3), color: accent, at: [-0.08, 1.55, 0.36] },
        { geo: box(0.2, 0.08, 0.4), color: accent, at: [0, 1.05, -0.4] },
      ];
      for (const side of [1, -1]) {
        const w = new THREE.Object3D();
        w.position.set(0.15 * side, 1.2, 0);
        w.add(new THREE.Mesh(build([{ geo: box(0.75, 0.04, 0.45), color: accent, at: [0.38 * side, 0, 0] }]), mat));
        limbs.push(w);
      }
      limbMode = "flap";
      height = 1.5;
      eye = 1.3;
      break;
    case "blob":
      parts = [
        { geo: ico(0.5, 1), color: main, at: [0, 0.5, 0], scale: [1, 0.85, 1] },
        { geo: ico(0.2, 0), color: accent, at: [0, 0.78, 0.22] },
        { geo: box(0.08, 0.1, 0.04), color: EYE, at: [0.15, 0.62, 0.46] },
        { geo: box(0.08, 0.1, 0.04), color: EYE, at: [-0.15, 0.62, 0.46] },
      ];
      limbMode = "none";
      height = 1;
      eye = 0.7;
      break;
    case "serpent": {
      parts = [
        { geo: box(0.4, 0.38, 0.5), color: main, at: [0, 0.45, 0.45] },
        { geo: box(0.32, 0.12, 0.2), color: accent, at: [0, 0.36, 0.75] },
        { geo: box(0.06, 0.06, 0.04), color: EYE, at: [0.12, 0.55, 0.71] },
        { geo: box(0.06, 0.06, 0.04), color: EYE, at: [-0.12, 0.55, 0.71] },
      ];
      let prev: THREE.Object3D | null = null;
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Object3D();
        const s = 0.36 - i * 0.06;
        seg.position.set(0, prev ? 0 : 0.3, prev ? -0.36 : 0.15);
        seg.add(new THREE.Mesh(build([{ geo: box(s, s, 0.4), color: i % 2 ? accent : main, at: [0, 0, -0.2] }]), mat));
        (prev ?? body).add(seg);
        limbs.push(seg);
        prev = seg;
      }
      limbMode = "sway";
      height = 0.8;
      eye = 0.6;
      break;
    }
  }
  body.add(new THREE.Mesh(build([...parts, ...extras]), mat));
  for (const l of limbs) if (!l.parent) body.add(l);
  root.scale.setScalar(scale);
  return { root, body, limbs, limbMode, mat, height: height * scale, eye: eye * scale };
}

export function companionModel(id: string): CreatureModel {
  const def = COMPANION_BY_ID[id];
  const [m, a] = ELEMENT_COLORS[def.element];
  const h = hash2(def.num, 3) - 0.5;
  const main = shiftHSL(new THREE.Color(m), h * 0.06, 0, h * 0.08).getHex();
  const extras: Part[] = [];
  const top = def.body === "biped" ? 1.65 : def.body === "flyer" ? 1.5 : def.body === "blob" ? 1.0 : def.body === "serpent" ? 0.7 : 1.15;
  const front = def.body === "quad" ? 0.5 : def.body === "serpent" ? 0.45 : 0;
  if (["Rare", "Epic", "Legendary", "Mythic"].includes(def.rarity)) extras.push({ geo: oct(0.12), color: a, at: [0, top + 0.12, front] });
  if (["Legendary", "Mythic"].includes(def.rarity)) extras.push({ geo: new THREE.TorusGeometry(0.28, 0.04, 4, 10), color: 0xf2d27a, at: [0, top + 0.35, front], rot: [Math.PI / 2, 0, 0] });
  const scale = def.rarity === "Mythic" ? 1.3 : def.rarity === "Legendary" ? 1.2 : 1;
  return creatureFrom(def.body, main, a, extras, scale);
}

export function heroModel(): CreatureModel {
  const cloak = 0x2f5d62;
  const m = creatureFrom("biped", cloak, 0xd9a37a, [
    { geo: cyl(0.42, 0.42, 0.06, 8), color: 0x3a3226, at: [0, 1.6, 0.02] },
    { geo: cone(0.26, 0.38, 6), color: 0x3a3226, at: [0, 1.8, 0.02] },
    { geo: box(0.6, 0.7, 0.08), color: shade(cloak, -0.08), at: [0, 0.92, -0.24] },
    { geo: cyl(0.04, 0.04, 1.7, 4), color: 0x7a5a3a, at: [0.42, 0.95, 0.18] },
    { geo: oct(0.13), color: 0xe0a43a, at: [0.42, 1.85, 0.18] },
  ]);
  m.mat.emissive.setHex(0x000000);
  return m;
}

export function enemyModel(kind: string): CreatureModel {
  switch (kind) {
    case "thornling":
      return creatureFrom("quad", 0x2f3d2c, 0x6b3b3b, [
        { geo: cone(0.08, 0.35, 4), color: 0x9c3b30, at: [0, 0.95, 0.1] },
        { geo: cone(0.08, 0.3, 4), color: 0x9c3b30, at: [0, 0.92, -0.2] },
        { geo: cone(0.08, 0.25, 4), color: 0x9c3b30, at: [0, 0.88, -0.45] },
        { geo: box(0.08, 0.06, 0.04), color: 0xff7a4a, at: [0.12, 0.93, 0.76] },
        { geo: box(0.08, 0.06, 0.04), color: 0xff7a4a, at: [-0.12, 0.93, 0.76] },
      ], 0.9);
    case "shardspitter":
      return creatureFrom("blob", 0x4e3a66, 0x7fd1c7, [
        { geo: cone(0.16, 0.5, 5), color: 0x7fd1c7, at: [0, 0.6, 0.55], rot: [Math.PI / 2, 0, 0] },
        { geo: oct(0.16), color: 0x7fd1c7, at: [0.3, 0.95, -0.1] },
        { geo: oct(0.12), color: 0x7fd1c7, at: [-0.28, 0.9, -0.2] },
      ], 0.95);
    default:
      return creatureFrom("biped", 0x2d2a3a, 0x5a4a7a, [
        { geo: cone(0.14, 0.45, 4), color: 0x7fd1c7, at: [0.4, 1.25, -0.05] },
        { geo: cone(0.14, 0.45, 4), color: 0x7fd1c7, at: [-0.4, 1.25, -0.05] },
        { geo: box(0.1, 0.06, 0.04), color: 0xff7a4a, at: [0.11, 1.38, 0.26] },
        { geo: box(0.1, 0.06, 0.04), color: 0xff7a4a, at: [-0.11, 1.38, 0.26] },
      ], 1.8);
  }
}

// ------------------------------------------------------------------ props

export function propGeometry(kind: PropKind): THREE.BufferGeometry {
  switch (kind) {
    case "tree":
      return build([
        { geo: cyl(0.22, 0.3, 1.8, 5), color: 0x6b4a30, at: [0, 0.9, 0] },
        { geo: ico(1.3, 0), color: 0x4f8a3c, at: [0, 2.5, 0], jitter: 0.12 },
        { geo: ico(0.95, 0), color: 0x6aa34a, at: [0.3, 3.3, 0.1], jitter: 0.12 },
      ]);
    case "pine":
      return build([
        { geo: cyl(0.16, 0.22, 1.2, 5), color: 0x5a3f2a, at: [0, 0.6, 0] },
        { geo: cone(1.2, 1.6, 6), color: 0x2f5e45, at: [0, 1.8, 0], jitter: 0.1 },
        { geo: cone(0.95, 1.4, 6), color: 0x3a6e52, at: [0, 2.7, 0], jitter: 0.1 },
        { geo: cone(0.65, 1.2, 6), color: 0x4a7f60, at: [0, 3.5, 0], jitter: 0.1 },
      ]);
    case "rock":
      return build([{ geo: ico(0.9, 0), color: 0x8a8f94, at: [0, 0.35, 0], scale: [1.2, 0.7, 1], jitter: 0.15 }]);
    case "bush":
      return build([{ geo: ico(0.6, 0), color: 0x5c9440, at: [0, 0.35, 0], scale: [1.2, 0.8, 1.1], jitter: 0.15 }]);
    case "cactus":
      return build([
        { geo: cyl(0.25, 0.28, 2.2, 6), color: 0x5f8f4a, at: [0, 1.1, 0] },
        { geo: cyl(0.15, 0.15, 0.8, 5), color: 0x5f8f4a, at: [0.4, 1.3, 0], rot: [0, 0, -0.9] },
        { geo: cyl(0.14, 0.14, 0.7, 5), color: 0x6a9a52, at: [-0.35, 1.6, 0], rot: [0, 0, 0.9] },
      ]);
    case "glassSpire":
      return build([
        { geo: oct(0.6), color: 0x9fe0e6, at: [0, 1.4, 0], scale: [0.6, 2.4, 0.6] },
        { geo: oct(0.35), color: 0xc7f0f2, at: [0.5, 0.6, 0.2], scale: [0.6, 1.8, 0.6], rot: [0, 0, -0.4] },
      ]);
    case "bigCap":
      return build([
        { geo: cyl(0.35, 0.5, 3.2, 6), color: 0xd8cfe6, at: [0, 1.6, 0] },
        { geo: cyl(0.6, 2.6, 1.1, 8), color: 0x8a5cc2, at: [0, 3.6, 0], jitter: 0.1 },
        { geo: ico(0.2, 0), color: 0xf2e7ff, at: [1.2, 3.4, 0.6] },
        { geo: ico(0.16, 0), color: 0xf2e7ff, at: [-0.8, 3.5, -1] },
      ]);
    case "smallCap":
      return build([
        { geo: cyl(0.08, 0.1, 0.5, 5), color: 0xe6dcf0, at: [0, 0.25, 0] },
        { geo: cyl(0.1, 0.4, 0.25, 6), color: 0x6ad0c2, at: [0, 0.55, 0] },
      ]);
    case "iceSpire":
      return build([
        { geo: cone(0.7, 3.2, 5), color: 0xd6ecff, at: [0, 1.6, 0], jitter: 0.08 },
        { geo: cone(0.4, 1.8, 5), color: 0xb8d8f0, at: [0.6, 0.9, 0.2], rot: [0, 0, -0.3] },
      ]);
  }
}

export function nodeGeometry(item: ItemId): THREE.BufferGeometry {
  const c = new THREE.Color(ITEMS[item].color).getHex();
  switch (item) {
    case "wood":
      return build([
        { geo: cyl(0.35, 0.4, 0.5, 6), color: 0x7a5534, at: [0, 0.25, 0] },
        { geo: cyl(0.15, 0.15, 1, 5), color: 0x8f6640, at: [0.3, 0.15, 0.4], rot: [0, 0.3, Math.PI / 2] },
        { geo: cyl(0.15, 0.15, 1, 5), color: 0x8f6640, at: [0.3, 0.42, 0.4], rot: [0, -0.2, Math.PI / 2] },
      ]);
    case "fiber":
      return build([0, 1, 2, 3, 4].map((i) => ({ geo: cone(0.09, 1.1, 3), color: i % 2 ? 0x8fbf5a : 0xa7cf6a, at: [Math.sin(i * 1.3) * 0.25, 0.55, Math.cos(i * 1.3) * 0.25] as [number, number, number], rot: [Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3] as [number, number, number] })));
    case "stone":
      return build([
        { geo: ico(0.4, 0), color: 0xa0a5aa, at: [0, 0.3, 0], jitter: 0.1 },
        { geo: ico(0.28, 0), color: 0x8a9096, at: [0.4, 0.2, 0.2], jitter: 0.1 },
      ]);
    case "spores":
      return build([
        { geo: ico(0.4, 1), color: c, at: [0, 0.4, 0] },
        { geo: ico(0.22, 0), color: 0xe6d6ff, at: [0.35, 0.25, 0.2] },
      ]);
    default: // glass, frost, crystal
      return build([
        { geo: oct(0.3), color: c, at: [0, 0.6, 0], scale: [0.8, 2, 0.8] },
        { geo: oct(0.22), color: c, at: [0.3, 0.35, 0.1], scale: [0.8, 1.6, 0.8], rot: [0, 0, -0.5] },
        { geo: oct(0.2), color: c, at: [-0.25, 0.3, -0.15], scale: [0.8, 1.5, 0.8], rot: [0.4, 0, 0.4] },
      ]);
  }
}

export function hutGeometry(roof: number): THREE.BufferGeometry {
  return build([
    { geo: box(3.4, 0.3, 3.4), color: 0x6f665a, at: [0, 0.15, 0] },
    { geo: box(2.8, 2, 2.8), color: 0xb79a72, at: [0, 1.3, 0], jitter: 0.05 },
    { geo: cone(2.6, 1.6, 4), color: roof, at: [0, 3.1, 0], rot: [0, Math.PI / 4, 0] },
    { geo: box(0.8, 1.3, 0.1), color: 0x4a3626, at: [0, 0.95, 1.42] },
    { geo: box(0.5, 0.5, 0.1), color: 0xf2d27a, at: [0.9, 1.6, 1.42] },
  ]);
}

export function shrineGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: cyl(2.2, 2.5, 0.4, 8), color: 0x8c8a82, at: [0, 0.2, 0] },
    { geo: cyl(1.6, 1.9, 0.35, 8), color: 0x9e9b92, at: [0, 0.55, 0] },
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    parts.push({ geo: box(0.4, 2.6, 0.4), color: 0x8c8a82, at: [Math.cos(a) * 1.9, 1.5, Math.sin(a) * 1.9], jitter: 0.08 });
  }
  return build(parts);
}

export function loreGeometry(): THREE.BufferGeometry {
  return build([
    { geo: box(0.7, 1.3, 0.3), color: 0x7f8580, at: [0, 0.6, 0], rot: [0.1, 0, 0.08], jitter: 0.1 },
    { geo: box(0.35, 0.35, 0.05), color: 0xf2d27a, at: [0, 0.8, 0.17], rot: [0.1, 0, 0.08] },
  ]);
}
