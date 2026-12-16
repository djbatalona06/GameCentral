import type { BiomeId, Element, ItemId, Rarity, Role, StationId } from "../sim/types";

export interface BiomeDef {
  id: BiomeId;
  name: string;
  blurb: string;
  /** Companions you must own before its rift barrier opens. */
  unlockOwned: number;
  /** Enemy strength multiplier. */
  tier: number;
  /** Ground colours, low to high, as 0xRRGGBB. */
  ground: [number, number, number];
  /** Resources its gathering spots give. */
  items: ItemId[];
  fog: number;
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  verdant: {
    id: "verdant",
    name: "Verdant Hollow",
    blurb: "Soft hills and old trees around Hearthstead. Where every explorer starts.",
    unlockOwned: 0,
    tier: 1,
    ground: [0x4f7a3a, 0x6b9447, 0x8fae5c],
    items: ["wood", "fiber", "stone"],
    fog: 0x9cc3c9,
  },
  dunes: {
    id: "dunes",
    name: "Glass Dunes",
    blurb: "Wind-cut sand over buried glass towers. Bright, hot and full of old secrets.",
    unlockOwned: 4,
    tier: 1.9,
    ground: [0xc49a5a, 0xd9b673, 0xead08f],
    items: ["glass", "stone", "crystal"],
    fog: 0xe4c99b,
  },
  mycelium: {
    id: "mycelium",
    name: "Mycelium Deep",
    blurb: "A sunken basin under a roof of giant caps. Glowing pools and things that whisper.",
    unlockOwned: 6,
    tier: 2.8,
    ground: [0x3b3350, 0x4d4466, 0x67598a],
    items: ["spores", "crystal", "fiber"],
    fog: 0x4a3f63,
  },
  skyshard: {
    id: "skyshard",
    name: "Skyshard Peaks",
    blurb: "Frozen ridges split by floating shards of sky. The hardest climb in the Vale.",
    unlockOwned: 8,
    tier: 4,
    ground: [0x7d8a99, 0xb7c6d4, 0xeef3f7],
    items: ["frost", "stone", "crystal"],
    fog: 0xcfe0ec,
  },
};

export const BIOME_ORDER: BiomeId[] = ["verdant", "dunes", "mycelium", "skyshard"];

export const ITEMS: Record<ItemId, { name: string; color: string }> = {
  wood: { name: "Wood", color: "#a57744" },
  fiber: { name: "Fiber", color: "#8fbf5a" },
  stone: { name: "Stone", color: "#9aa0a6" },
  glass: { name: "Glass", color: "#9fe0e6" },
  spores: { name: "Spores", color: "#b48ee0" },
  frost: { name: "Frost", color: "#d6ecff" },
  crystal: { name: "Crystal", color: "#7fd1c7" },
  shards: { name: "Echo Shards", color: "#e0a43a" },
  lore: { name: "Lore", color: "#e8e1c9" },
};
export const ITEM_ORDER: ItemId[] = ["wood", "fiber", "stone", "glass", "spores", "frost", "crystal", "shards", "lore"];

export const ELEMENT_COLORS: Record<Element, [number, number]> = {
  Nature: [0x6fae4a, 0xd8e9a8],
  Flame: [0xe0703a, 0xffd08a],
  Frost: [0x8ec9e8, 0xf2fbff],
  Storm: [0x7d7fd6, 0xf0e27a],
  Stone: [0x8b8478, 0xd2c6b0],
  Tide: [0x3f8fc4, 0xbfe8f2],
  Light: [0xf0d470, 0xfff8de],
  Shade: [0x4b4466, 0xa99bd6],
};

export const RARITY_COLORS: Record<Rarity, string> = {
  Common: "#a9b0a3",
  Uncommon: "#7fbf6a",
  Rare: "#5da3d9",
  Epic: "#b48ee0",
  Legendary: "#e0a43a",
  Mythic: "#e57373",
};

export const RARITY_STATS: Record<Rarity, { hp: number; atk: number }> = {
  Common: { hp: 100, atk: 10 },
  Uncommon: { hp: 112, atk: 11.5 },
  Rare: { hp: 126, atk: 13 },
  Epic: { hp: 142, atk: 15 },
  Legendary: { hp: 160, atk: 17 },
  Mythic: { hp: 185, atk: 20 },
};

export const ROLE_STATS: Record<Role, { hp: number; atk: number; def: number; speed: number; reach: number }> = {
  Defender: { hp: 1.4, atk: 0.8, def: 0.25, speed: 0.95, reach: 2.2 },
  Striker: { hp: 0.9, atk: 1.3, def: 0, speed: 1.05, reach: 2.4 },
  Support: { hp: 1.0, atk: 0.75, def: 0.05, speed: 1.0, reach: 8 },
  Scout: { hp: 0.9, atk: 1.0, def: 0, speed: 1.15, reach: 2.4 },
  Gatherer: { hp: 1.05, atk: 0.85, def: 0.1, speed: 1.0, reach: 2.2 },
  Artisan: { hp: 1.05, atk: 0.9, def: 0.1, speed: 1.0, reach: 7 },
};

export type EnemyKind = "thornling" | "shardspitter" | "gloambrute";
export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  atk: number;
  speed: number;
  /** How close it must be to attack. */
  reach: number;
  /** Seconds of warning before the hit lands (shown on the ground and in the Tactical Pulse). */
  windup: number;
  /** Size of the hit area. */
  radius: number;
  intent: string;
  shards: [number, number];
  xp: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  thornling: { kind: "thornling", name: "Thornling", hp: 42, atk: 7, speed: 3.4, reach: 1.8, windup: 0.6, radius: 1.6, intent: "Bite", shards: [1, 2], xp: 12 },
  shardspitter: { kind: "shardspitter", name: "Shardspitter", hp: 30, atk: 6, speed: 2.6, reach: 10, windup: 0.9, radius: 1.4, intent: "Shard shot", shards: [1, 2], xp: 14 },
  gloambrute: { kind: "gloambrute", name: "Gloam Brute", hp: 150, atk: 18, speed: 2.2, reach: 3, windup: 1.3, radius: 3.6, intent: "Ground slam", shards: [3, 5], xp: 45 },
};

export interface StationDef {
  id: StationId;
  name: string;
  desc: string;
  /** Output per companion per hour at level 1. */
  output: Partial<Record<ItemId | "xp", number>>;
  likes: Role[];
}

export const STATIONS: Record<StationId, StationDef> = {
  grove: { id: "grove", name: "Grove Camp", desc: "Cuts wood and twists fiber.", output: { wood: 30, fiber: 20 }, likes: ["Gatherer", "Artisan"] },
  dig: { id: "dig", name: "Crystal Dig", desc: "Digs up stone and the odd crystal.", output: { stone: 24, crystal: 3 }, likes: ["Gatherer", "Defender"] },
  study: { id: "study", name: "Lore Table", desc: "Reads old stones for lore.", output: { lore: 6 }, likes: ["Support", "Artisan"] },
  training: { id: "training", name: "Training Ring", desc: "Companions here gain experience.", output: { xp: 120 }, likes: ["Striker", "Defender"] },
  expedition: { id: "expedition", name: "Expedition Post", desc: "Scouts the wild for echo shards and the best opened biome's goods.", output: { shards: 4 }, likes: ["Scout"] },
};
export const STATION_ORDER: StationId[] = ["grove", "dig", "study", "training", "expedition"];

/** Station upgrade cost to reach `level` (2..5). */
export const stationUpgradeCost = (level: number): Partial<Record<ItemId, number>> => ({
  wood: 40 * level * level,
  stone: 30 * level * level,
  ...(level >= 3 ? { crystal: 4 * level } : {}),
  ...(level >= 4 ? { lore: 10 * level } : {}),
});
export const STATION_MAX = 5;

/** Away rewards stop counting after this long. */
export const OFFLINE_CAP_HOURS = 6;
