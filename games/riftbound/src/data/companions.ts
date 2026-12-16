import type { BiomeId, BodyPlan, CompanionDef, Element, Rarity, Role } from "../sim/types";

// The full roster of 100 companions. Every one has a name, rarity, element, role, home biome,
// body shape and signature skill from day one. The 12 marked "playable" (see KITS below) also
// have finished abilities, summon costs and lines. The rest are "planned": they show in the
// Companion Book and at shrines, and get their kits in later content updates.

type Row = [name: string, rarity: string, element: Element, role: Role, habitat: string, body: string, signature: string];

const RARITY: Record<string, Rarity> = { C: "Common", U: "Uncommon", R: "Rare", E: "Epic", L: "Legendary", M: "Mythic" };
const HABITAT: Record<string, BiomeId> = { v: "verdant", d: "dunes", m: "mycelium", s: "skyshard" };
const BODY: Record<string, BodyPlan> = { q: "quad", b: "biped", f: "flyer", o: "blob", s: "serpent" };

const ROWS: Row[] = [
  // Common (30)
  ["Mossling", "C", "Nature", "Gatherer", "v", "b", "Root Tug"],
  ["Pebblet", "C", "Stone", "Defender", "v", "o", "Shell Up"],
  ["Emberkit", "C", "Flame", "Striker", "v", "q", "Spark Pounce"],
  ["Dewdrop", "C", "Tide", "Support", "v", "o", "Splash Mend"],
  ["Thistlepup", "C", "Nature", "Scout", "v", "q", "Burr Dash"],
  ["Glimmoth", "C", "Light", "Scout", "v", "f", "Lantern Flutter"],
  ["Twigsnap", "C", "Nature", "Artisan", "v", "b", "Quick Whittle"],
  ["Puffcap", "C", "Nature", "Support", "m", "o", "Spore Puff"],
  ["Sandskip", "C", "Stone", "Scout", "d", "q", "Dune Hop"],
  ["Cinderbug", "C", "Flame", "Gatherer", "d", "f", "Ash Sift"],
  ["Frostnib", "C", "Frost", "Striker", "s", "b", "Chill Nip"],
  ["Breezle", "C", "Storm", "Scout", "v", "f", "Gust Step"],
  ["Pondle", "C", "Tide", "Gatherer", "v", "o", "Reed Fish"],
  ["Burrowby", "C", "Stone", "Gatherer", "m", "q", "Dig Line"],
  ["Shadewick", "C", "Shade", "Scout", "m", "b", "Dim Slip"],
  ["Sunsprout", "C", "Light", "Support", "v", "b", "Warm Bloom"],
  ["Rattlepod", "C", "Nature", "Defender", "d", "o", "Seed Rattle"],
  ["Clinkit", "C", "Stone", "Artisan", "d", "b", "Ore Tap"],
  ["Driftfeather", "C", "Storm", "Support", "s", "f", "Updraft"],
  ["Mudmuncher", "C", "Tide", "Defender", "v", "q", "Mud Wall"],
  ["Glowgrub", "C", "Light", "Gatherer", "m", "s", "Lumen Trail"],
  ["Snipwing", "C", "Storm", "Striker", "v", "f", "Feather Dart"],
  ["Brambleback", "C", "Nature", "Defender", "v", "q", "Thorn Coat"],
  ["Flickerfox", "C", "Flame", "Scout", "d", "q", "Mirage Trot"],
  ["Icicub", "C", "Frost", "Defender", "s", "q", "Frost Hug"],
  ["Duskmouse", "C", "Shade", "Gatherer", "m", "q", "Night Forage"],
  ["Coralcrab", "C", "Tide", "Artisan", "d", "o", "Pinch Polish"],
  ["Sparkwhisk", "C", "Storm", "Artisan", "v", "q", "Static Sort"],
  ["Lichenlump", "C", "Nature", "Support", "m", "o", "Soft Patch"],
  ["Kilnbird", "C", "Flame", "Artisan", "d", "f", "Bake Brick"],
  // Uncommon (24)
  ["Rustshell", "U", "Stone", "Defender", "d", "o", "Bulwark Roll"],
  ["Vinewhip", "U", "Nature", "Striker", "v", "s", "Lash Snare"],
  ["Glasswing", "U", "Light", "Scout", "d", "f", "Prism Glide"],
  ["Fungaloo", "U", "Nature", "Support", "m", "b", "Mycel Link"],
  ["Hailhound", "U", "Frost", "Striker", "s", "q", "Hail Rush"],
  ["Stormpip", "U", "Storm", "Striker", "s", "f", "Arc Peck"],
  ["Tidewhistle", "U", "Tide", "Support", "v", "s", "Calm Current"],
  ["Ashstrider", "U", "Flame", "Scout", "d", "q", "Cinder Sprint"],
  ["Gloomcap", "U", "Shade", "Defender", "m", "o", "Murk Veil"],
  ["Quartzback", "U", "Stone", "Defender", "d", "q", "Crystal Brace"],
  ["Lanternbat", "U", "Light", "Scout", "m", "f", "Echo Light"],
  ["Chimeworm", "U", "Storm", "Gatherer", "m", "s", "Resonant Bore"],
  ["Ferngallop", "U", "Nature", "Scout", "v", "q", "Fern Bound"],
  ["Smeltpaw", "U", "Flame", "Artisan", "d", "b", "Hot Forge"],
  ["Rimeowl", "U", "Frost", "Support", "s", "f", "Still Air"],
  ["Silthopper", "U", "Tide", "Scout", "m", "q", "Spring Leap"],
  ["Dustveil", "U", "Shade", "Striker", "d", "s", "Sand Shroud"],
  ["Pollenpuff", "U", "Light", "Gatherer", "v", "f", "Honey Haul"],
  ["Boulderbuddy", "U", "Stone", "Gatherer", "s", "b", "Heave"],
  ["Mistmink", "U", "Tide", "Striker", "v", "q", "Fog Bite"],
  ["Weavlet", "U", "Shade", "Artisan", "m", "b", "Silk Stitch"],
  ["Kindlehorn", "U", "Flame", "Defender", "v", "q", "Hearth Guard"],
  ["Squallkit", "U", "Storm", "Defender", "s", "q", "Wind Wall"],
  ["Shardling", "U", "Frost", "Artisan", "s", "b", "Ice Cut"],
  // Rare (18)
  ["Mirage Lynx", "R", "Light", "Striker", "d", "q", "Twin Image"],
  ["Sporeward", "R", "Nature", "Defender", "m", "b", "Fungal Bastion"],
  ["Glacier Ram", "R", "Frost", "Defender", "s", "q", "Avalanche Charge"],
  ["Thundermoth", "R", "Storm", "Support", "s", "f", "Static Field"],
  ["Obsidian Asp", "R", "Stone", "Striker", "d", "s", "Glass Fang"],
  ["Deepcurrent Eel", "R", "Tide", "Striker", "m", "s", "Undertow"],
  ["Hollow Stag", "R", "Nature", "Support", "v", "q", "Antler Bloom"],
  ["Cinder Sentinel", "R", "Flame", "Defender", "d", "b", "Molten Plate"],
  ["Veilwalker", "R", "Shade", "Scout", "m", "b", "Phase Step"],
  ["Dunewright", "R", "Stone", "Artisan", "d", "b", "Sandglass Craft"],
  ["Aurora Finch", "R", "Light", "Support", "s", "f", "Ribbon Song"],
  ["Bogtender", "R", "Tide", "Gatherer", "v", "b", "Marsh Harvest"],
  ["Rootseer", "R", "Nature", "Scout", "m", "s", "Deep Sense"],
  ["Galecutter", "R", "Storm", "Striker", "s", "f", "Crosswind Slash"],
  ["Lumen Jelly", "R", "Light", "Gatherer", "m", "o", "Glow Bloom"],
  ["Frostforge Badger", "R", "Frost", "Artisan", "s", "q", "Cold Temper"],
  ["Emberwisp", "R", "Flame", "Support", "v", "f", "Kindle Ally"],
  ["Gloomstalker", "R", "Shade", "Striker", "m", "q", "Ambush Pulse"],
  // Epic (14)
  ["Prismara", "E", "Light", "Striker", "d", "f", "Refraction Beam"],
  ["Thornmother", "E", "Nature", "Support", "v", "b", "Brambleheart"],
  ["Stormcaller Ibis", "E", "Storm", "Support", "s", "f", "Squall Ward"],
  ["Magma Warden", "E", "Flame", "Defender", "d", "b", "Caldera Shield"],
  ["Mycelord", "E", "Nature", "Artisan", "m", "o", "Network Bloom"],
  ["Riftfox", "E", "Shade", "Scout", "m", "q", "Rift Hop"],
  ["Tidebreaker", "E", "Tide", "Defender", "v", "q", "Breakwater"],
  ["Crystal Wyrmling", "E", "Frost", "Striker", "s", "s", "Shard Breath"],
  ["Sandsage", "E", "Stone", "Support", "d", "b", "Dune Oracle"],
  ["Echo Owl", "E", "Shade", "Support", "m", "f", "Recall Hoot"],
  ["Ironbloom", "E", "Stone", "Artisan", "v", "o", "Metal Garden"],
  ["Skyline Heron", "E", "Storm", "Scout", "s", "f", "High Survey"],
  ["Ashen Monarch", "E", "Flame", "Striker", "d", "f", "Ember Swarm"],
  ["Glacial Muse", "E", "Frost", "Support", "s", "b", "Frozen Moment"],
  // Legendary (10)
  ["Verdant Regent", "L", "Nature", "Defender", "v", "q", "Grove Fortress"],
  ["Sunforge Drake", "L", "Flame", "Striker", "d", "s", "Solar Forge"],
  ["Abyssal Lumina", "L", "Light", "Support", "m", "o", "Deeplight"],
  ["Tempest Roc", "L", "Storm", "Striker", "s", "f", "Eye of the Storm"],
  ["Monolith Sentinel", "L", "Stone", "Defender", "d", "b", "Ancient Stand"],
  ["Tidecrown Leviathan", "L", "Tide", "Support", "v", "s", "Rising Tide"],
  ["Hoarfrost Stag", "L", "Frost", "Scout", "s", "q", "White Path"],
  ["Umbral Weaver", "L", "Shade", "Artisan", "m", "b", "Night Loom"],
  ["Chorus Golem", "L", "Stone", "Artisan", "s", "b", "Resonant Build"],
  ["Starseed Wanderer", "L", "Light", "Scout", "d", "b", "Meteor Trail"],
  // Mythic (4)
  ["Valeheart", "M", "Nature", "Support", "v", "q", "Heart of the Vale"],
  ["Riftborn Echo", "M", "Shade", "Striker", "m", "b", "Echo Rupture"],
  ["Skyshard Sovereign", "M", "Frost", "Defender", "s", "f", "Crown of Shards"],
  ["Ember of First Dawn", "M", "Flame", "Support", "d", "f", "Dawnfire"],
];

/** Finished kits. Keys are companion ids. */
const KITS: Record<string, Partial<CompanionDef>> = {
  emberkit: {
    personality: "Restless and brave. Pounces first, asks questions never.",
    passive: { name: "Warm Paws", desc: "Party attack +8%.", kind: "atk", value: 0.08 },
    active: {
      name: "Spark Pounce",
      desc: "Leap forward and burst into sparks, burning enemies where it lands.",
      cooldown: 6,
      effects: [
        { kind: "dash", distance: 6 },
        { kind: "damage", power: 1.6, radius: 2.6, shape: "circle", status: "burn", statusTime: 3 },
      ],
    },
    idle: { station: "training", bonus: 0.2 },
    lines: ["Something moved. Can I chase it?", "Sparks ready!", "That was fun. Again!"],
  },
  pebblet: {
    personality: "Slow, steady, and quietly proud of its shell.",
    passive: { name: "Steady Shell", desc: "Party takes 10% less damage.", kind: "def", value: 0.1 },
    active: {
      name: "Shell Up",
      desc: "Curl up and share the shell: the party takes 45% less damage for 4 s, and nearby enemies turn on Pebblet.",
      cooldown: 10,
      effects: [
        { kind: "shield", reduction: 0.45, duration: 4, radius: 7 },
        { kind: "taunt", radius: 7, duration: 3 },
      ],
    },
    idle: { station: "dig", bonus: 0.25 },
    lines: ["Hmm.", "I will stand here. You stand behind.", "Rocks are good company."],
  },
  dewdrop: {
    personality: "Cheerful worrier who counts everyone's scrapes.",
    passive: { name: "Morning Dew", desc: "The party slowly heals over time.", kind: "regen", value: 0.006 },
    active: {
      name: "Splash Mend",
      desc: "A cool wave heals the party by 30% and slows enemies close by.",
      cooldown: 9,
      effects: [
        { kind: "heal", fraction: 0.3, radius: 8 },
        { kind: "damage", power: 0.2, radius: 4.5, shape: "circle", status: "slow", statusTime: 2.5 },
      ],
    },
    idle: { station: "study", bonus: 0.2 },
    lines: ["Is everybody okay?", "Hold still, this might tickle.", "Puddles are just tiny lakes!"],
  },
  mossling: {
    personality: "Patient forager that hums to the trees.",
    passive: { name: "Green Thumb", desc: "Gathering gives 25% more.", kind: "gather", value: 0.25 },
    active: {
      name: "Root Tug",
      desc: "Roots burst up in front, holding enemies in place.",
      cooldown: 8,
      effects: [{ kind: "damage", power: 0.7, radius: 6, shape: "cone", status: "root", statusTime: 2.5 }],
    },
    idle: { station: "grove", bonus: 0.3 },
    cost: { wood: 20, fiber: 10, shards: 3 },
    requires: [],
    lines: ["The old oak says hello.", "Plenty to pick here.", "Roots hold. Roots always hold."],
  },
  thistlepup: {
    personality: "A burr-covered bundle of zoomies.",
    passive: { name: "Zoomies", desc: "Party moves 10% faster.", kind: "speed", value: 0.1 },
    active: {
      name: "Burr Dash",
      desc: "Dash in a straight line, sticking burrs on everything in the way.",
      cooldown: 5,
      effects: [
        { kind: "dash", distance: 7 },
        { kind: "damage", power: 1.1, radius: 7, shape: "line", status: "slow", statusTime: 2 },
      ],
    },
    idle: { station: "expedition", bonus: 0.25 },
    cost: { fiber: 20, shards: 5 },
    requires: [{ kind: "defeat", biome: "verdant", count: 5 }],
    lines: ["Race you!", "Burrs everywhere. Sorry. Not sorry.", "I found a path!"],
  },
  glimmoth: {
    personality: "Shy night-flier that collects lost lights.",
    passive: { name: "Night Sight", desc: "Fill the Tactical Pulse 15% faster.", kind: "pulse", value: 0.15 },
    active: {
      name: "Lantern Flutter",
      desc: "A flash of light dazes nearby enemies and reveals hidden things for 20 s.",
      cooldown: 14,
      effects: [
        { kind: "damage", power: 0.3, radius: 3.5, shape: "circle", status: "stun", statusTime: 1.2 },
        { kind: "reveal", radius: 45, duration: 20 },
      ],
    },
    idle: { station: "study", bonus: 0.3 },
    cost: { wood: 15, crystal: 3, shards: 6 },
    requires: [{ kind: "lore", count: 10 }],
    lines: ["Ooh. Shiny.", "I can see the dark from here.", "Follow the glow."],
  },
  puffcap: {
    personality: "Sleepy mushroom that sneezes helpful clouds.",
    passive: { name: "Soft Spores", desc: "The party slowly heals over time.", kind: "regen", value: 0.004 },
    active: {
      name: "Spore Puff",
      desc: "A sneeze of spores slows and hurts enemies around Puffcap and patches up the party a little.",
      cooldown: 8,
      effects: [
        { kind: "damage", power: 0.6, radius: 4.5, shape: "circle", status: "slow", statusTime: 3 },
        { kind: "heal", fraction: 0.1, radius: 8 },
      ],
    },
    idle: { station: "study", bonus: 0.2 },
    cost: { spores: 20, shards: 8 },
    requires: [],
    lines: ["Mmh... five more minutes.", "Ah... ahh... CHOO.", "Smells like rain down here."],
  },
  sandskip: {
    personality: "Twitchy desert hopper that never stays still.",
    passive: { name: "Light Feet", desc: "Party moves 6% faster.", kind: "speed", value: 0.06 },
    active: {
      name: "Dune Hop",
      desc: "A huge hop that leaves the whole party running 30% faster for 5 s.",
      cooldown: 9,
      effects: [
        { kind: "dash", distance: 8 },
        { kind: "buff", stat: "speed", mult: 1.3, duration: 5, radius: 10 },
      ],
    },
    idle: { station: "expedition", bonus: 0.3 },
    cost: { glass: 15, stone: 10, shards: 8 },
    requires: [],
    lines: ["Hot sand, hot sand!", "Hop hop hop.", "The dunes move at night, you know."],
  },
  frostnib: {
    personality: "Small, stern, and very sure it is a great warrior.",
    passive: { name: "Cold Focus", desc: "Party attack +6%.", kind: "atk", value: 0.06 },
    active: {
      name: "Chill Nip",
      desc: "A freezing peck in a wide arc that slows what it hits.",
      cooldown: 5,
      effects: [{ kind: "damage", power: 1.8, radius: 4, shape: "cone", status: "slow", statusTime: 2.5 }],
    },
    idle: { station: "training", bonus: 0.3 },
    cost: { frost: 20, stone: 15, shards: 12 },
    requires: [],
    lines: ["Fear me.", "Brr. I mean: hah!", "The peaks are mine."],
  },
  vinewhip: {
    personality: "Coiled, watchful, and fiercely loyal once trusted.",
    passive: { name: "Coil", desc: "Party attack +10%.", kind: "atk", value: 0.1 },
    active: {
      name: "Lash Snare",
      desc: "A long vine lash that binds every enemy in a line.",
      cooldown: 7,
      effects: [{ kind: "damage", power: 1.4, radius: 9, shape: "line", status: "root", statusTime: 2 }],
    },
    idle: { station: "grove", bonus: 0.2 },
    cost: { fiber: 30, wood: 20, shards: 12 },
    requires: [{ kind: "defeat", biome: "verdant", count: 15 }],
    lines: ["Ssstay close.", "Nothing gets past the vines.", "I see you."],
  },
  glasswing: {
    personality: "Graceful scout that maps the desert from above.",
    passive: { name: "Clear Sight", desc: "Fill the Tactical Pulse 20% faster.", kind: "pulse", value: 0.2 },
    active: {
      name: "Prism Glide",
      desc: "The party catches the light: 40% faster for 6 s, and hidden things nearby are revealed.",
      cooldown: 12,
      effects: [
        { kind: "buff", stat: "speed", mult: 1.4, duration: 6, radius: 12 },
        { kind: "reveal", radius: 30, duration: 12 },
      ],
    },
    idle: { station: "study", bonus: 0.3 },
    cost: { glass: 30, crystal: 6, shards: 14 },
    requires: [{ kind: "lore", count: 20 }],
    lines: ["The wind is clear today.", "I saw something glint over there.", "Light bends. So can we."],
  },
  "mirage-lynx": {
    personality: "Proud desert hunter that is never quite where it seems.",
    passive: { name: "Hunter's Eye", desc: "Party attack +12%.", kind: "atk", value: 0.12 },
    active: {
      name: "Twin Image",
      desc: "Blink forward and strike twice at once, dazing everything close.",
      cooldown: 9,
      effects: [
        { kind: "dash", distance: 4 },
        { kind: "damage", power: 2.2, radius: 3.5, shape: "circle", status: "stun", statusTime: 1.2 },
      ],
    },
    idle: { station: "training", bonus: 0.3 },
    cost: { glass: 40, crystal: 12, shards: 25 },
    requires: [
      { kind: "defeat", biome: "dunes", count: 20 },
      { kind: "owned", count: 6 },
    ],
    lines: ["Look again.", "You hesitated. I did not.", "Mirages are just honest light."],
  },
};

/** The three companions every new game starts with. */
export const STARTERS = ["emberkit", "pebblet", "dewdrop"];

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const COMPANIONS: CompanionDef[] = ROWS.map((r, i) => {
  const id = slug(r[0]);
  const kit = KITS[id];
  return {
    id,
    num: i + 1,
    name: r[0],
    rarity: RARITY[r[1]],
    element: r[2],
    role: r[3],
    habitat: HABITAT[r[4]],
    body: BODY[r[5]],
    signature: r[6],
    status: kit ? "playable" : "planned",
    ...kit,
  };
});

export const COMPANION_BY_ID: Record<string, CompanionDef> = Object.fromEntries(COMPANIONS.map((c) => [c.id, c]));

export const RARITY_ORDER: Rarity[] = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"];
