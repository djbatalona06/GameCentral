// How people stand and move. Feet and feet-per-second: a person is about 6 tall, faces +z, and their right hand is at -x.
// A pose says where the hips, hands and feet go; people.js bends the elbows and knees to reach.
//   hip [x,y,z]   lean/turn: [pitch, yaw, roll] of hips and chest   head [pitch, yaw]
//   rh lh rf lf: hands and feet   grip + bat: where the bottom hand is and which way the bat points
// Everything is for a right-hander. mirror() makes the left-handed one.
const STAND = {
  hip: [0, 2.66, 0], hips: [0, 0, 0], chest: [0.04, 0, 0], head: [0, 0, 0],
  rh: [-0.98, 2.5, 0.3], lh: [0.98, 2.5, 0.3], rf: [-0.42, 0, 0], lf: [0.42, 0, 0.06], rt: [-0.15, 0], lt: [0.15, 0],
  grip: [0, 0, 0], bat: [0, 1, 0],
};
const p = (over) => ({ ...STAND, ...over });

export const POSES = {
  idle: STAND,
  ready: p({ hip: [0, 2.15, -0.3], hips: [0.35, 0, 0], chest: [0.62, 0, 0], head: [-0.08, 0, 0], rh: [-0.72, 1.95, 1.15], lh: [0.62, 1.8, 1.3], rf: [-0.98, 0, 0.1], lf: [0.98, 0, 0.1], rt: [-0.35, 0], lt: [0.35, 0] }),
  squat: p({ hip: [0, 1.2, -0.35], hips: [0.2, 0, 0], chest: [0.3, 0, 0], rh: [-0.7, 1.55, 0.3], lh: [0.15, 2.25, 1.75], rf: [-0.85, 0, 0.15], lf: [0.85, 0, 0.15], rt: [-0.6, 0.1], lt: [0.6, 0.1] }),
  umpire: p({ hip: [0, 2.2, -0.2], hips: [0.3, 0, 0], chest: [0.55, 0, 0], head: [0.05, 0, 0], rh: [-0.75, 1.9, 0.75], lh: [0.75, 1.9, 0.75], rf: [-0.8, 0, 0], lf: [0.8, 0, 0.3] }),
  punchOut: p({ hip: [0, 2.6, 0], chest: [-0.05, -0.5, 0], rh: [-0.7, 4.3, 0.4], lh: [0.5, 3.4, 1.4], rf: [-0.7, 0, -0.2], lf: [0.6, 0, 0.5] }),
  safe: p({ hip: [0, 2.35, 0], chest: [0.3, 0, 0], rh: [-2.1, 3.7, 0.5], lh: [2.1, 3.7, 0.5], rf: [-0.9, 0, 0], lf: [0.9, 0, 0] }),

  // pitcher: +z is home plate
  set: p({ hips: [0, -1.45, 0], chest: [0.03, -1.4, 0], rh: [-0.78, 3.45, 0.02], lh: [-0.8, 3.5, 0.18], rf: [0.05, 0, -0.38], lf: [-0.02, 0, 0.42], rt: [-1.5, 0], lt: [-1.2, 0] }),
  peek: p({ hip: [0, 2.5, -0.1], hips: [0.15, -0.5, 0], chest: [0.45, -0.4, 0], head: [-0.05, 0, 0], rh: [-0.6, 2.1, -0.5], lh: [0.4, 2.6, 0.9], rf: [-0.1, 0, -0.35], lf: [0.3, 0, 0.6], rt: [-1.3, 0], lt: [-0.3, 0] }),
  kick: p({ hip: [0, 2.72, -0.12], hips: [-0.08, -1.7, 0], chest: [-0.12, -1.75, 0], rh: [-0.62, 3.95, 0.0], lh: [-0.62, 4.0, 0.2], rf: [0.05, 0, -0.38], lf: [-1.0, 2.35, 0.35], rt: [-1.5, 0], lt: [-1.2, 0.6] }),
  stride: p({ hip: [0, 2.15, 1.45], hips: [0.05, -0.85, 0], chest: [-0.08, -1.25, 0.12], rh: [-0.55, 5.05, -0.35], lh: [0.25, 4.05, 3.15], rf: [0.05, 0.05, -0.38], lf: [0.05, 0.12, 3.5], rt: [-1.3, 0.4], lt: [-0.2, -0.3] }),
  release: p({ hip: [0.05, 2.1, 2.35], hips: [0.25, 0.1, 0], chest: [0.5, 0.35, 0.22], rh: [-0.85, 5.15, 4.0], lh: [0.75, 3.3, 2.7], rf: [-0.25, 0.35, 0.1], lf: [0.05, 0, 3.5], rt: [-0.4, 1.0], lt: [0, 0] }),
  finish: p({ hip: [0.1, 2.1, 2.75], hips: [0.55, 0.6, 0], chest: [1.15, 0.75, 0.1], head: [0.15, 0, 0], rh: [0.75, 1.45, 3.9], lh: [1.35, 3.0, 2.3], rf: [-1.15, 1.1, 1.7], lf: [0.05, 0, 3.5], rt: [-0.2, 1.0], lt: [0, 0] }),
  land: p({ hip: [0, 2.2, 3.1], hips: [0.3, 0, 0], chest: [0.55, 0, 0], head: [-0.05, 0, 0], rh: [-0.75, 2.1, 4.2], lh: [0.7, 2.1, 4.3], rf: [-0.95, 0, 3.3], lf: [0.85, 0, 3.5] }),

  // batter: +z is the plate, +x is the pitcher
  stance: p({ hip: [-0.05, 2.38, -0.15], hips: [0.15, 0.1, 0], chest: [0.28, -0.1, 0], head: [0.02, 1.25, 0], rf: [-0.88, 0, -0.05], lf: [0.78, 0, 0.02], rt: [0, 0], lt: [0.35, 0], grip: [-0.55, 3.95, 0.72], bat: [-0.42, 0.88, -0.22] }),
  waggle: p({ hip: [0.02, 2.42, -0.15], hips: [0.15, 0.1, 0], chest: [0.26, -0.05, 0], head: [0.02, 1.25, 0], rf: [-0.88, 0, -0.05], lf: [0.78, 0, 0.02], rt: [0, 0], lt: [0.35, 0], grip: [-0.42, 3.85, 0.8], bat: [-0.1, 0.98, 0.12] }),
  load: p({ hip: [-0.38, 2.32, -0.15], hips: [0.12, -0.2, 0], chest: [0.26, -0.5, 0], head: [0.02, 1.25, 0], rf: [-0.88, 0, -0.05], lf: [0.62, 0.42, 0.1], rt: [0, 0], lt: [0.2, 0.3], grip: [-0.95, 4.0, 0.45], bat: [0.05, 0.86, -0.5] }),
  launch: p({ hip: [-0.05, 2.25, -0.1], hips: [0.1, 0.55, 0], chest: [0.24, 0.05, 0], head: [0.1, 1.1, 0], rf: [-0.88, 0.05, -0.05], lf: [1.1, 0, 0.05], rt: [0.4, 0.2], lt: [0.9, 0], grip: [-0.15, 3.4, 1.05], bat: [-0.92, 0.32, 0.22] }),
  contact: p({ hip: [0.18, 2.2, 0], hips: [0.02, 1.15, 0], chest: [0.2, 0.95, -0.12], head: [0.35, 0.75, 0], rf: [-0.8, 0.14, 0], lf: [1.18, 0, 0.05], rt: [1.0, 0.6], lt: [1.0, 0], grip: [0.62, 3.0, 1.5], bat: [0.12, -0.12, 1] }),
  extend: p({ hip: [0.25, 2.22, 0], hips: [-0.02, 1.45, 0], chest: [0.05, 1.45, -0.12], head: [0.15, 1.1, 0], rf: [-0.75, 0.2, 0], lf: [1.18, 0, 0.05], rt: [1.3, 0.8], lt: [1.0, 0], grip: [1.35, 3.45, 1.15], bat: [0.95, 0.12, 0.3] }),
  follow: p({ hip: [0.28, 2.3, 0], hips: [-0.08, 1.7, 0], chest: [-0.12, 2.05, 0], head: [-0.1, 1.3, 0], rf: [-0.7, 0.25, 0], lf: [1.18, 0, 0.05], rt: [1.5, 0.9], lt: [1.0, 0], grip: [1.25, 4.35, -0.1], bat: [-0.35, 0.3, -0.9] }),
  leanIn: p({ hip: [0, 2.35, 0.45], hips: [0.1, -0.4, 0], chest: [0.35, -0.95, 0.15], head: [0.2, 0.6, 0], rf: [-0.85, 0, 0.1], lf: [0.75, 0, 0.25], grip: [-0.15, 3.45, 0.7], bat: [-0.6, 0.8, 0.2] }),
  slump: p({ hip: [0, 2.6, 0], chest: [0.3, 0.3, 0], head: [0.65, 0.3, 0], grip: [0.9, 2.3, 0.6], bat: [0.25, -0.95, 0.2] }),
  slam: p({ hip: [0, 2.7, 0], chest: [-0.2, 0, 0], head: [-0.2, 0, 0], grip: [0.1, 5.4, 0.2], bat: [0, 0.6, -0.8] }),
  slammed: p({ hip: [0, 2.0, -0.2], hips: [0.3, 0, 0], chest: [0.95, 0, 0], head: [0.4, 0, 0], rf: [-0.7, 0, 0], lf: [0.7, 0, 0], grip: [0, 1.9, 1.4], bat: [0, -0.75, 0.65] }),

  // in the field
  scoop: p({ hip: [0, 1.55, -0.3], hips: [0.6, 0, 0], chest: [1.15, 0, 0], head: [0.5, 0, 0], rh: [-0.25, 0.75, 1.55], lh: [0.25, 0.42, 1.65], rf: [-1.15, 0, -0.1], lf: [1.1, 0, 0.25] }),
  reachUp: p({ hip: [0, 2.7, 0], chest: [-0.12, 0, 0], head: [-0.55, 0, 0], rh: [-0.55, 4.4, 0.75], lh: [0.35, 6.05, 0.7], rf: [-0.6, 0, -0.1], lf: [0.6, 0, 0.3] }),
  glove: p({ hip: [0, 2.55, 0], chest: [0.1, 0, 0], rh: [-0.35, 3.7, 1.15], lh: [0.2, 3.75, 1.3], rf: [-0.6, 0, -0.2], lf: [0.6, 0, 0.4] }),
  cock: p({ hip: [0, 2.5, -0.1], hips: [0, -1.0, 0], chest: [-0.08, -1.3, 0], rh: [-0.7, 4.85, -1.0], lh: [0.35, 4.1, 1.55], rf: [-0.3, 0, -0.7], lf: [0.25, 0.3, 1.1], rt: [-1.2, 0], lt: [-0.2, 0] }),
  sling: p({ hip: [0, 2.3, 0.5], hips: [0.2, 0.2, 0], chest: [0.42, 0.45, 0.15], rh: [-0.6, 4.9, 2.1], lh: [0.8, 3.1, 0.7], rf: [-0.4, 0.3, -0.7], lf: [0.2, 0, 1.5], rt: [-0.4, 0.9], lt: [0, 0] }),
  stretch: p({ hip: [0, 1.75, 0.7], hips: [0.2, 0, 0], chest: [0.35, 0.3, 0], rh: [-0.9, 2.9, 0.8], lh: [0.3, 3.7, 2.7], rf: [-0.3, 0, -1.2], lf: [0.2, 0, 2.5], rt: [-0.5, 0.8], lt: [0, 0] }),

  // running, sliding and trouble
  slide: p({ hip: [0, 0.62, 0], hips: [-0.8, 0.3, 0], chest: [-0.75, 0.25, 0], head: [0.1, 0, 0], rh: [-1.35, 0.9, -1.1], lh: [1.1, 2.5, -0.6], rf: [-0.5, 0.15, 1.25], lf: [0.25, 0.55, 2.5], rt: [-0.6, -0.3], lt: [0, -1.0] }),
  cheer: p({ hip: [0, 2.7, 0], chest: [-0.15, 0, 0], head: [-0.25, 0, 0], rh: [-0.95, 5.7, 0.3], lh: [0.95, 5.7, 0.3], rf: [-0.6, 0, 0], lf: [0.6, 0, 0] }),
  jabR: p({ hip: [0, 2.4, 0.3], hips: [0.1, 0.4, 0], chest: [0.2, 0.8, 0], rh: [-0.05, 4.1, 2.3], lh: [0.5, 3.9, 0.8], rf: [-0.5, 0.1, -0.8], lf: [0.5, 0, 0.8] }),
  jabL: p({ hip: [0, 2.4, 0.3], hips: [0.1, -0.4, 0], chest: [0.2, -0.8, 0], rh: [-0.5, 3.9, 0.8], lh: [0.05, 4.1, 2.3], rf: [-0.5, 0, 0.8], lf: [0.5, 0.1, -0.8] }),
  guard: p({ hip: [0, 2.35, 0], hips: [0.1, -0.3, 0], chest: [0.2, -0.3, 0], rh: [-0.35, 4.0, 0.85], lh: [0.35, 4.0, 1.15], rf: [-0.6, 0, -0.5], lf: [0.5, 0, 0.6] }),
  reel: p({ hip: [0, 2.3, -0.4], hips: [-0.2, 0.3, 0], chest: [-0.5, 0.4, 0.2], head: [-0.6, 0.5, 0], rh: [-1.6, 3.9, 0.2], lh: [1.6, 4.3, -0.1], rf: [-0.6, 0, -0.9], lf: [0.5, 0.4, 0.5] }),
};

// Timed moves: [seconds from the start, pose]. The first step blends from wherever the body already is.
export const CLIPS = {
  windup: [[0.45, 'kick'], [0.62, 'kick'], [0.86, 'stride'], [0.98, 'release'], [1.14, 'finish'], [1.6, 'land']],
  swing: [[0.05, 'launch'], [0.11, 'contact'], [0.17, 'extend'], [0.32, 'follow'], [1.0, 'follow']],
  stride: [[0.28, 'load']],
  leanIn: [[0.14, 'leanIn'], [0.8, 'leanIn']],
  slam: [[0.3, 'slam'], [0.42, 'slammed'], [0.75, 'slam'], [0.86, 'slammed'], [1.8, 'slump']],
  slump: [[0.5, 'slump'], [2.0, 'slump']],
  toss: [[0.16, 'cock'], [0.28, 'sling'], [0.6, 'sling']],
  scoop: [[0.1, 'scoop'], [0.3, 'scoop']],
  reachUp: [[0.12, 'reachUp'], [0.5, 'reachUp']],
  glove: [[0.08, 'glove'], [0.3, 'glove']],
  punchOut: [[0.18, 'punchOut'], [0.9, 'punchOut']],
  safe: [[0.18, 'safe'], [0.9, 'safe']],
  jab: [[0.07, 'jabR'], [0.16, 'jabR'], [0.34, 'guard']],
  jabLeft: [[0.07, 'jabL'], [0.16, 'jabL'], [0.34, 'guard']],
  reel: [[0.1, 'reel'], [0.34, 'reel'], [0.6, 'guard']],
  brawl: [[0.12, 'jabR'], [0.3, 'guard'], [0.42, 'jabL'], [0.62, 'guard'], [0.8, 'reel'], [1.1, 'guard']],
};
export const RELEASE_AT = 0.98, CONTACT_AT = 0.11;

// A pose as one flat row of numbers, so blending two is a single loop.
export const FIELDS = [['hip', 3], ['hips', 3], ['chest', 3], ['head', 3], ['rh', 3], ['lh', 3], ['rf', 3], ['lf', 3], ['rt', 2], ['lt', 2], ['grip', 3], ['bat', 3]];
export const AT = {};
export const SIZE = FIELDS.reduce((n, [k, len]) => ((AT[k] = n), n + len), 0);
const flat = (pose) => Float32Array.from(FIELDS.flatMap(([k]) => pose[k]));
const flip = (v, len) => (len === 3 ? [-v[0], v[1], v[2]] : [-v[0], v[1]]);
function mirror(q) {
  const swap = { rh: 'lh', lh: 'rh', rf: 'lf', lf: 'rf', rt: 'lt', lt: 'rt' };
  const turn = (v) => [v[0], -v[1], -v[2]];
  return Object.fromEntries(FIELDS.map(([k, len]) => [k, ['hips', 'chest', 'head'].includes(k) ? turn(q[k]) : flip(q[swap[k] ?? k], len)]));
}
export const FLAT = { R: {}, L: {} };
for (const [name, pose] of Object.entries(POSES)) { FLAT.R[name] = flat(pose); FLAT.L[name] = flat(mirror(pose)); }
