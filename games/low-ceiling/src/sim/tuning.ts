// Every number that changes how the game feels. One unit = one map square (about 1.2 metres).
export const LEVEL = 1.5; // height of one storey
export const T = {
  radius: 0.28,
  walk: 2.7,
  run: 4.8,
  sneak: 1.6,
  mantle: 1.65, // tallest wall you can pull yourself onto without a pipe
  leap: 3.4, // widest gap you can jump
  leapUp: 2.3, // widest gap when landing a storey higher
  drop: 3.1, // tallest safe drop
  climbSpeed: 2.4,
  hp: 3,
  lureRange: 5,
  lureRadius: 7,

  // How far noises carry. Heavy rain halves all of these.
  noise: { run: 3.4, runLoud: 5.6, walkLoud: 2.6, mantle: 1.6, land: 1.8, landPerUnit: 1.1, takedown: 1.8 },

  // Sight. Angles are half-angles in radians.
  sight: {
    walker: { near: 3.6, nearArc: 1.05, far: 7.2, farArc: 0.4, rate: 1 },
    spotter: { near: 3, nearArc: 0.7, far: 11, farArc: 0.24, rate: 0.9 },
    drone: { near: 2.1, nearArc: 9, far: 2.1, farArc: 9, rate: 0.8 },
    auditor: { near: 4.2, nearArc: 1.1, far: 8.2, farArc: 0.45, rate: 1.35 },
    target: { near: 3, nearArc: 0.9, far: 5.5, farArc: 0.4, rate: 0.7 },
  },
  light: 1.5, // seen this much faster under a lamp
  sneakSeen: 0.6,
  runSeen: 1.4,
  crowdSeen: 0.12,
  rainRange: 0.78,
  forget: 0.4, // how fast the meter empties, per second
  forgetDelay: 0.6,
  suspicious: 0.35,

  speed: { patrol: 1.35, investigate: 2.1, chase: 4.15, drone: 1.5, droneChase: 3 },
  callRadius: { walker: 8, spotter: 13, drone: 10, auditor: 10, target: 12 },
  searchTime: 11,
  jumpyTime: 20,
  ceiling: 3, // during a downpour, rooftops at storey 3 are inside the cloud: hidden beyond this distance

  // Keeping your speed. A tidy landing, a wall run or a swing gives a short burst.
  boost: { secs: 1, run: 1.16 },
  wallrun: 5.4, // widest gap you can cross with a wall beside you
  swing: 6.6, // widest gap you can cross with a yellow bar in the middle
  zip: 8.5, // zip line speed
  hangDrop: 1.3, // an edge must be at least this tall to hang from
  roll: 0.4, // a rolled landing makes this much of the usual noise

  // Fighting. Guards have balance, not health: empty it and they are open for a takedown.
  fight: {
    balance: { walker: 4, spotter: 2, drone: 1, auditor: 6, target: 3 },
    jab: { hit: 1, secs: 0.26, reach: 1.35 },
    sweep: { hit: 2, secs: 0.4, reach: 1.6 },
    kick: { hit: 1, secs: 0.36, reach: 1.6 },
    push: 1.7, // how far a kick sends someone
    windup: 0.65, heavy: 0.95, // seconds of warning before a normal and an unblockable blow
    reach: 1.25,
    parry: 0.36, perfect: 0.16, // how long Guard works after you press it, and the perfect part of that
    parryHit: 2, stun: 1.1, chirpStun: 1.6,
    dodge: 2.1, dodgeSecs: 0.3, perfectDodge: 0.22, counter: 1.8,
    open: 2.6, // seconds a guard stays open
    chain: 1.5, chainReach: 4.6,
    attackers: 2, // the rest circle and wait their turn
    seen: { jab: 3, sweep: 2, kick: 2 }, // do the same thing more often than this in a row and guards read it
    calm: 9, heal: 4,
  },

  // Standing out. Below `low` you are just another person in the street.
  profile: { low: 0.4, walk: 0.1, sneak: 0.45, run: 0.75, climb: 0.9, up: 3, down: 0.45 },
  crowd: { near: 1.7, enough: 3, scare: 4.5, scared: 9 },
  wanted: 12, // seconds with nobody after you before the city forgets
} as const;

export type Archetype = keyof typeof T.sight;

export const UPGRADES = {
  soles: { name: "Soft soles", max: 2, cost: [3, 5], text: ["Running and landing are 25% quieter.", "Running and landing are 45% quieter."] },
  hands: { name: "Quick hands", max: 2, cost: [3, 5], text: ["Climb and tamper 30% faster.", "Climb and tamper 60% faster."] },
  crowd: { name: "Familiar face", max: 1, cost: [4], text: ["Auditors no longer see straight through a crowd."] },
  lures: { name: "Chirper pouch", max: 2, cost: [2, 4], text: ["Carry 3 chirpers.", "Carry 4 chirpers."] },
  coat: { name: "Rain slicker", max: 2, cost: [3, 4], text: ["In a downpour you are noticed 25% slower.", "In a downpour you are noticed 50% slower."] },
  wind: { name: "Second wind", max: 1, cost: [5], text: ["Take one more hit before you are caught."] },
} as const;
export type UpgradeId = keyof typeof UPGRADES;
export type Upgrades = Partial<Record<UpgradeId, number>>;
