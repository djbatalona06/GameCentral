import { BIOMES, type EnemyKind } from "../data/world";
import { mulberry32 } from "./rng";
import { biomeAt, heightAt, slopeAt, PLAY_RADIUS, WATER_LEVEL } from "./terrain";
import type { BiomeId, ItemId } from "./types";

// Places everything in the world from one seed: gathering spots, enemy camps, shrines, hidden
// lore stones, decorative trees and rocks, and Hearthstead's buildings.

export interface ResourceNode {
  id: number;
  item: ItemId;
  biome: BiomeId;
  x: number;
  z: number;
  /** 0 when picked; grows back to 1. */
  ready: number;
}

export interface Camp {
  id: number;
  biome: BiomeId;
  x: number;
  z: number;
  kinds: EnemyKind[];
}

export interface Shrine {
  id: string;
  biome: BiomeId;
  x: number;
  z: number;
}

export interface LoreStone {
  id: string;
  biome: BiomeId;
  x: number;
  z: number;
}

export type PropKind = "tree" | "pine" | "rock" | "cactus" | "glassSpire" | "bigCap" | "smallCap" | "iceSpire" | "bush";
export interface Prop {
  kind: PropKind;
  x: number;
  z: number;
  scale: number;
  rot: number;
  /** Collision radius (0 = walk through). */
  solid: number;
}

export interface Building {
  station: string;
  x: number;
  z: number;
  rot: number;
}

export interface WorldLayout {
  nodes: ResourceNode[];
  camps: Camp[];
  shrines: Shrine[];
  lore: LoreStone[];
  props: Prop[];
  buildings: Building[];
}

const NODE_ITEM: Record<BiomeId, ItemId[]> = {
  verdant: ["wood", "wood", "fiber", "fiber", "stone"],
  dunes: ["glass", "glass", "stone", "crystal"],
  mycelium: ["spores", "spores", "fiber", "crystal"],
  skyshard: ["frost", "frost", "stone", "crystal"],
};

const CAMP_KINDS: Record<BiomeId, EnemyKind[][]> = {
  verdant: [["thornling", "thornling"], ["thornling", "thornling", "shardspitter"], ["thornling", "shardspitter"]],
  dunes: [["thornling", "shardspitter", "shardspitter"], ["gloambrute", "thornling"], ["shardspitter", "shardspitter", "thornling"]],
  mycelium: [["gloambrute", "shardspitter"], ["thornling", "thornling", "thornling", "shardspitter"], ["gloambrute", "thornling", "thornling"]],
  skyshard: [["gloambrute", "gloambrute"], ["gloambrute", "shardspitter", "shardspitter"], ["thornling", "thornling", "gloambrute", "shardspitter"]],
};

/** Hand-picked shrine spots (one per biome), so they feel placed rather than random. */
const SHRINE_SPOTS: Record<BiomeId, [number, number]> = {
  verdant: [-34, 30],
  dunes: [104, 18],
  mycelium: [-52, 86],
  skyshard: [-58, -92],
};

export const HEARTH_STATIONS: Building[] = [
  { station: "grove", x: -9, z: -7, rot: 0.7 },
  { station: "dig", x: 9, z: -7, rot: -0.7 },
  { station: "study", x: 11, z: 6, rot: -2.2 },
  { station: "training", x: -11, z: 6, rot: 2.2 },
  { station: "expedition", x: 0, z: 13, rot: Math.PI },
];

export function buildWorld(seed: number): WorldLayout {
  const rand = mulberry32(seed);
  const taken: { x: number; z: number; r: number }[] = HEARTH_STATIONS.map((b) => ({ x: b.x, z: b.z, r: 5 }));
  taken.push({ x: 0, z: 0, r: 16 });
  for (const b of Object.keys(SHRINE_SPOTS) as BiomeId[]) taken.push({ x: SHRINE_SPOTS[b][0], z: SHRINE_SPOTS[b][1], r: 8 });

  const free = (x: number, z: number, r: number) => taken.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > (t.r + r) ** 2);
  const dry = (x: number, z: number) => heightAt(x, z) > WATER_LEVEL + 0.4;
  const pick = (minR: number, maxR: number, want: BiomeId | null, keep: number, maxSlope = 1.1) => {
    for (let tries = 0; tries < 200; tries++) {
      const a = rand() * Math.PI * 2;
      const r = minR + Math.sqrt(rand()) * (maxR - minR);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (want && biomeAt(x, z) !== want) continue;
      if (!dry(x, z) || slopeAt(x, z) > maxSlope || !free(x, z, keep)) continue;
      taken.push({ x, z, r: keep });
      return { x, z };
    }
    return null;
  };

  const shrines: Shrine[] = (Object.keys(SHRINE_SPOTS) as BiomeId[]).map((b) => ({ id: `shrine-${b}`, biome: b, x: SHRINE_SPOTS[b][0], z: SHRINE_SPOTS[b][1] }));

  const camps: Camp[] = [];
  let campId = 0;
  for (const b of Object.keys(BIOMES) as BiomeId[]) {
    const [minR, maxR] = b === "verdant" ? [30, 62] : [84, PLAY_RADIUS - 8];
    const list = CAMP_KINDS[b];
    const count = b === "verdant" ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const p = pick(minR, maxR, b, 14, 0.8);
      if (p) camps.push({ id: campId++, biome: b, x: p.x, z: p.z, kinds: list[i % list.length] });
    }
  }

  const nodes: ResourceNode[] = [];
  let nodeId = 0;
  for (const b of Object.keys(BIOMES) as BiomeId[]) {
    const [minR, maxR] = b === "verdant" ? [18, 66] : [76, PLAY_RADIUS - 4];
    const count = b === "verdant" ? 46 : 38;
    for (let i = 0; i < count; i++) {
      const p = pick(minR, maxR, b, 3);
      if (p) nodes.push({ id: nodeId++, item: NODE_ITEM[b][i % NODE_ITEM[b].length], biome: b, x: p.x, z: p.z, ready: 1 });
    }
  }

  const lore: LoreStone[] = [];
  for (const b of Object.keys(BIOMES) as BiomeId[]) {
    const [minR, maxR] = b === "verdant" ? [24, 66] : [80, PLAY_RADIUS - 6];
    for (let i = 0; i < 6; i++) {
      const p = pick(minR, maxR, b, 4);
      if (p) lore.push({ id: `lore-${b}-${i}`, biome: b, x: p.x, z: p.z });
    }
  }

  const props: Prop[] = [];
  const DECOR: Record<BiomeId, [PropKind, number, number][]> = {
    // kind, weight, collision radius
    verdant: [["tree", 5, 0.7], ["bush", 3, 0], ["rock", 2, 0.9], ["pine", 1, 0.6]],
    dunes: [["cactus", 3, 0.5], ["rock", 3, 1], ["glassSpire", 2, 0.8]],
    mycelium: [["bigCap", 3, 1], ["smallCap", 5, 0], ["rock", 1, 0.9]],
    skyshard: [["pine", 4, 0.6], ["iceSpire", 2, 0.9], ["rock", 3, 1]],
  };
  for (const b of Object.keys(BIOMES) as BiomeId[]) {
    const [minR, maxR] = b === "verdant" ? [20, 72] : [70, PLAY_RADIUS + 4];
    const count = b === "verdant" ? 260 : 190;
    const table = DECOR[b];
    const totalW = table.reduce((s, t) => s + t[1], 0);
    for (let i = 0; i < count; i++) {
      const p = pick(minR, maxR, b, 1.6, 1.6);
      if (!p) continue;
      let roll = rand() * totalW;
      let entry = table[0];
      for (const t of table) {
        roll -= t[1];
        if (roll <= 0) {
          entry = t;
          break;
        }
      }
      const scale = 0.75 + rand() * 0.6;
      props.push({ kind: entry[0], x: p.x, z: p.z, scale, rot: rand() * Math.PI * 2, solid: entry[2] * scale });
    }
  }

  return { nodes, camps, shrines, lore, props, buildings: HEARTH_STATIONS };
}
