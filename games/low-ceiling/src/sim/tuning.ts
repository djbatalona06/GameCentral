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
