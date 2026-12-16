// Shared types for the game's data and simulation. Nothing in here knows about three.js.

export type Element = "Nature" | "Flame" | "Frost" | "Storm" | "Stone" | "Tide" | "Light" | "Shade";
export type Role = "Defender" | "Striker" | "Support" | "Scout" | "Gatherer" | "Artisan";
export type Rarity = "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary" | "Mythic";
export type BiomeId = "verdant" | "dunes" | "mycelium" | "skyshard";
export type BodyPlan = "quad" | "biped" | "flyer" | "blob" | "serpent";
export type ItemId = "wood" | "fiber" | "stone" | "glass" | "spores" | "frost" | "crystal" | "shards" | "lore";
export type StationId = "grove" | "dig" | "study" | "training" | "expedition";
export type StatusId = "burn" | "slow" | "root" | "stun";

/** One thing an ability does. Abilities are lists of these, so new companions need data, not code. */
export type Effect =
  | { kind: "damage"; power: number; radius: number; shape: "circle" | "cone" | "line"; status?: StatusId; statusTime?: number }
  | { kind: "heal"; fraction: number; radius: number }
  | { kind: "shield"; reduction: number; duration: number; radius: number }
  | { kind: "taunt"; radius: number; duration: number }
  | { kind: "dash"; distance: number }
  | { kind: "buff"; stat: "speed" | "atk"; mult: number; duration: number; radius: number }
  | { kind: "reveal"; radius: number; duration: number };

export interface AbilityDef {
  name: string;
  desc: string;
  cooldown: number; // seconds
  effects: Effect[];
}

/** A constant bonus a companion gives the whole party while it is in the party. */
export type PassiveDef =
  | { name: string; desc: string; kind: "atk" | "def" | "speed" | "gather" | "regen" | "pulse"; value: number };

export type SummonReq =
  | { kind: "defeat"; biome: BiomeId; count: number }
  | { kind: "owned"; count: number }
  | { kind: "lore"; count: number }
  | { kind: "shrines"; count: number };

export interface CompanionDef {
  id: string;
  num: number; // 1..100, its page in the Companion Book
  name: string;
  rarity: Rarity;
  element: Element;
  role: Role;
  habitat: BiomeId;
  body: BodyPlan;
  signature: string; // name of its active skill
  status: "playable" | "planned";
  personality?: string;
  passive?: PassiveDef;
  active?: AbilityDef;
  idle?: { station: StationId; bonus: number };
  cost?: Partial<Record<ItemId, number>>;
  requires?: SummonReq[];
  lines?: string[]; // things it says
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
