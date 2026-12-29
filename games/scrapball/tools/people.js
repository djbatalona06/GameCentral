// Draws every ballplayer from joints and thick lines. Runs inside a browser page (see art.mjs).
// One unit is 1/100 of a standing player. 0,0 is between the feet; up is negative.
// Jerseys are drawn in KEY, a pink nothing else uses; the game swaps it for the club's colour (src/stage/jersey.gdshader).
const KEY = '#FF00FF';
const INK = '#1B211C', PAPER = '#F5E6C4', MUSTARD = '#EFB63C', STAMP = '#B43C22', CLAY = '#B55A36';
const HAND = '#B97F56', WOOD = '#C98F4E', LEATHER = '#8A4B26';

function seeded(n) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, by) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const OUT = 2.6; // half the extra width of the ink outline

function line(g, pts, width, colour, outline = true) {
  const trace = () => {
    g.beginPath();
    g.moveTo(...pts[0]);
    for (const p of pts.slice(1)) g.lineTo(...p);
  };
  g.lineCap = g.lineJoin = 'round';
  if (outline) {
    trace();
    g.lineWidth = width + OUT * 2;
    g.strokeStyle = INK;
    g.stroke();
  }
  trace();
  g.lineWidth = width;
  g.strokeStyle = colour;
  g.stroke();
}

function shape(g, draw, fill, width = OUT) {
  g.beginPath();
  draw(g);
  g.lineJoin = 'round';
  if (width) {
    g.lineWidth = width * 2;
    g.strokeStyle = INK;
    g.stroke();
  }
  g.fillStyle = fill;
  g.fill();
}

// The middle joint of a two-part limb. bend is +1 or -1: which way the elbow or knee points.
function joint(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy) || 0.01, l1 + l2 - 0.1);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  const ux = dx / Math.hypot(dx, dy || 0.01), uy = dy / Math.hypot(dx || 0.01, dy);
  return [a[0] + ux * along - uy * off, a[1] + uy * along + ux * off];
}

function arm(g, from, hand, bend, club, glove) {
  const elbow = joint(from, hand, 16, 15, bend);
  line(g, [from, elbow, hand], 9, PAPER);
  line(g, [from, [(from[0] + elbow[0]) / 2, (from[1] + elbow[1]) / 2]], 10.5, club, false);
  if (glove) {
    g.save();
    g.translate(...hand);
    shape(g, (c) => { c.ellipse(0, -2, 9.5, 11, 0.2, 0, 7); }, LEATHER);
    shape(g, (c) => { c.ellipse(1, -1, 4.5, 6, 0.2, 0, 7); }, shade(LEATHER, -0.35), 0);
    g.restore();
  } else {
    shape(g, (c) => c.arc(...hand, 5.2, 0, 7), HAND);
  }
}

function leg(g, hip, foot, bend, club, toe) {
  const knee = joint(hip, foot, 20, 21, bend);
  const at = 0.12;
  const cuff = [knee[0] + (foot[0] - knee[0]) * at, knee[1] + (foot[1] - knee[1]) * at];
  line(g, [knee, foot], 8.5, club);
  line(g, [[cuff[0] * 0.5 + foot[0] * 0.5, cuff[1] * 0.5 + foot[1] * 0.5], [cuff[0] * 0.42 + foot[0] * 0.58, cuff[1] * 0.42 + foot[1] * 0.58]], 8.5, PAPER, false);
  line(g, [hip, knee, cuff], 13, '#EBDDB9');
  shape(g, (c) => c.ellipse(foot[0] + toe * 4, foot[1] + 1.5, 8.5, 4.2, 0, 0, 7), INK, 0.6);
}

function bat(g, grip, angle, length = 52) {
  g.save();
  g.translate(...grip);
  g.rotate(angle);
  shape(g, (c) => {
    c.moveTo(-5, -1.8); c.lineTo(length * 0.45, -2.6); c.quadraticCurveTo(length * 0.7, -5.4, length - 3, -5);
    c.quadraticCurveTo(length + 3, 0, length - 3, 5); c.quadraticCurveTo(length * 0.7, 5.4, length * 0.45, 2.6); c.lineTo(-5, 1.8); c.closePath();
  }, WOOD);
  shape(g, (c) => { c.rect(0, -1.7, 13, 3.4); }, INK, 0);
  g.restore();
}

function torso(g, hip, neck, club, view, number) {
  const dx = neck[0] - hip[0], dy = neck[1] - hip[1];
  g.save();
  g.translate(...hip);
  g.rotate(Math.atan2(dy, dx) + Math.PI / 2);
  const h = Math.hypot(dx, dy);
  const w = view === 'side' ? 0.86 : 1;
  shape(g, (c) => {
    c.moveTo(-13 * w, 3); c.quadraticCurveTo(-18 * w, -h * 0.45, -15 * w, -h + 2); c.quadraticCurveTo(0, -h - 7, 15 * w, -h + 2);
    c.quadraticCurveTo(18 * w, -h * 0.45, 13 * w, 3); c.closePath();
  }, club);
  // Belt, piping and a big number. The number is only for looks.
  shape(g, (c) => c.rect(-13 * w, -1, 26 * w, 4.4), INK, 0);
  shape(g, (c) => c.rect(-2.5, -1, 5, 4.4), MUSTARD, 0);
  if (view === 'front') {
    line(g, [[0, -h + 1], [0, -4]], 1.6, PAPER, false);
    line(g, [[-13, -h * 0.55], [-3, -h * 0.55]], 3, PAPER, false);
  } else if (view === 'back') {
    g.fillStyle = PAPER;
    g.font = `400 21px Slab`;
    g.textAlign = 'center';
    g.fillText(number, 0, -h * 0.28);
  } else {
    line(g, [[-1, -h + 2], [-2, -3]], 2.4, PAPER, false);
  }
  g.restore();
}

// Every pose: where the joints are. Front and back views face us; side views run to the right.
const POSES = {
  ready: { view: 'front', hip: [0, -34], neck: [0, -58], head: [0, -70], feet: [[-17, 0], [17, 0]], knees: [1, -1], hands: [[-15, -34], [17, -32]], elbows: [1, -1], glove: 1 },
  stand: { view: 'front', hip: [0, -40], neck: [0, -66], head: [0, -79], feet: [[-9, 0], [10, 0]], knees: [1, -1], hands: [[-17, -40], [21, -38]], elbows: [1, -1] },
  catch: { view: 'front', hip: [0, -39], neck: [2, -64], head: [0, -77], feet: [[-13, 0], [13, 0]], knees: [1, -1], hands: [[-19, -58], [16, -96]], elbows: [1, 1], glove: 1 },
  scoop: { view: 'front', hip: [0, -30], neck: [1, -50], head: [1, -60], feet: [[-20, 0], [20, 0]], knees: [1, -1], hands: [[-7, -18], [7, -12]], elbows: [1, -1], glove: 1 },
  throw: { view: 'side', hip: [0, -38], neck: [6, -62], head: [6, -76], feet: [[-20, 0], [24, 0]], knees: [-1, -1], hands: [[36, -66], [-10, -52]], elbows: [1, -1], glove: 1, shoulders: 5 },
  set: { view: 'front', hip: [0, -40], neck: [0, -66], head: [0, -79], feet: [[-7, 0], [8, 0]], knees: [1, -1], hands: [[-4, -55], [3, -55]], elbows: [1, -1], glove: 1 },
  kick: { view: 'front', hip: [-1, -41], neck: [-5, -67], head: [-5, -80], feet: [[-3, 0], [22, -34]], knees: [1, 1], hands: [[-7, -60], [1, -60]], elbows: [1, -1], glove: 1 },
  release: { view: 'front', hip: [3, -32], neck: [6, -56], head: [6, -68], feet: [[-20, -5], [19, 0]], knees: [1, -1], hands: [[-23, -84], [26, -44]], elbows: [1, -1], glove: 1 },
  stance: { view: 'side', hip: [-2, -36], neck: [0, -60], head: [5, -73], feet: [[-17, 0], [16, 0]], knees: [-1, -1], hands: [[-13, -62], [-9, -66]], elbows: [1, 1], bat: -2.0, shoulders: 7, flipKnee: true },
  swing: { view: 'side', hip: [3, -36], neck: [-1, -60], head: [2, -74], feet: [[-18, -3], [20, 0]], knees: [-1, -1], hands: [[25, -52], [29, -50]], elbows: [-1, -1], bat: 0.12, shoulders: 7 },
  follow: { view: 'side', hip: [3, -37], neck: [2, -62], head: [6, -75], feet: [[-16, -4], [18, 0]], knees: [-1, -1], hands: [[12, -78], [15, -82]], elbows: [1, 1], bat: -2.7, shoulders: 7 },
  lean: { view: 'side', hip: [4, -37], neck: [13, -59], head: [14, -73], feet: [[-14, 0], [15, 0]], knees: [-1, -1], hands: [[8, -50], [12, -48]], elbows: [-1, -1], bat: 2.3, shoulders: 6, pad: true },
  // The pitcher seen from behind the mound, and the catcher seen from there too.
  set_back: { view: 'back', hip: [0, -40], neck: [0, -66], head: [0, -79], feet: [[-8, 0], [7, 0]], knees: [1, -1], hands: [[-8, -56], [8, -56]], elbows: [1, -1], under: true },
  kick_back: { view: 'back', hip: [1, -41], neck: [5, -67], head: [5, -80], feet: [[-22, -34], [3, 0]], knees: [-1, -1], hands: [[-4, -60], [10, -60]], elbows: [1, -1], under: true },
  release_back: { view: 'back', hip: [-3, -32], neck: [-6, -56], head: [-6, -68], feet: [[-19, 0], [20, -5]], knees: [1, -1], hands: [[-26, -44], [23, -84]], elbows: [1, -1], glove: 0 },
  mitt: { view: 'front', hip: [0, -21], neck: [0, -42], head: [0, -55], feet: [[-19, 0], [19, 0]], knees: [1, -1], hands: [[-15, -24], [3, -40]], elbows: [1, -1], glove: 1, gear: true },
  crouch: { view: 'back', hip: [0, -21], neck: [0, -42], head: [0, -55], feet: [[-19, 0], [19, 0]], knees: [1, -1], hands: [[-13, -26], [17, -36]], elbows: [1, -1], glove: 1, gear: true },
  slide: { view: 'side', hip: [2, -9], neck: [-20, -23], head: [-28, -34], feet: [[33, -3], [22, -14]], knees: [-1, -1], hands: [[-32, -4], [-6, -34]], elbows: [1, 1], shoulders: 4 },
  shove: { view: 'side', hip: [-6, -37], neck: [4, -60], head: [6, -74], feet: [[-24, 0], [10, 0]], knees: [-1, -1], hands: [[34, -60], [32, -52]], elbows: [-1, -1], shoulders: 4 },
  cheer: { view: 'front', hip: [0, -41], neck: [0, -67], head: [0, -80], feet: [[-12, 0], [12, 0]], knees: [1, -1], hands: [[-25, -99], [25, -99]], elbows: [-1, 1] },
};

// A pose part of the way from one to another, for the frames in between.
function between(a, b, k, more = {}) {
  const mix = (p, q) => Array.isArray(p) ? p.map((v, i) => mix(v, q[i])) : p + (q - p) * k;
  const from = POSES[a], to = POSES[b], out = { ...(k < 0.5 ? from : to) };
  for (const part of ['hip', 'neck', 'head', 'feet', 'hands', 'bat']) if (from[part] !== undefined && to[part] !== undefined) out[part] = mix(from[part], to[part]);
  return { ...out, ...more };
}

// Eight frames of running: each foot sweeps back along the ground, then lifts and swings through.
for (let i = 0; i < 8; i++) {
  const turn = i * Math.PI / 4;
  const foot = (a) => [Math.cos(a) * 24 - 1, -Math.max(0, -Math.sin(a)) * 17];
  const up = Math.abs(Math.sin(turn)) * 3.5;
  const swing = Math.cos(turn);
  POSES[`run${i}`] = { view: 'side', hip: [-1, -37.5 - up], neck: [8, -61.5 - up], head: [12, -74.5 - up], feet: [foot(turn), foot(turn + Math.PI)], knees: [-1, -1],
    hands: [[3 - swing * 20, -47 - up - Math.abs(swing) * 3], [4 + swing * 20, -46 - up - Math.abs(swing) * 3]], elbows: [-1, -1], shoulders: 3 };
}
POSES.wind = between('set', 'kick', 0.5);
POSES.stride = between('kick', 'release', 0.5, { hands: [[-24, -58], [16, -60]] });
POSES.finish = { ...POSES.release, hip: [4, -30], neck: [9, -50], head: [10, -61], hands: [[14, -24], [27, -38]], elbows: [-1, -1] };
POSES.cock = { ...POSES.throw, hip: [-3, -38], neck: [-1, -63], head: [1, -77], hands: [[-27, -72], [22, -60]], elbows: [-1, -1] };
POSES.coil = { ...POSES.stance, hip: [-5, -35], neck: [-4, -59], head: [2, -72], feet: [[-17, 0], [12, -6]], hands: [[-18, -60], [-14, -64]], bat: -2.25 };
POSES.cut = between('coil', 'swing', 0.6, { bat: -0.75 });
POSES.sweep = between('swing', 'follow', 0.5, { bat: -1.2 });
// Losing it after strike three (src/stage/tantrum.gd), and the umpire who has to listen.
Object.assign(POSES, {
  rage_lift: { view: 'side', hip: [-1, -38], neck: [-3, -63], head: [1, -77], feet: [[-15, 0], [15, 0]], knees: [-1, -1], hands: [[-8, -95], [-4, -98]], elbows: [1, 1], bat: -2.0, shoulders: 7 },
  rage_slam: { view: 'side', hip: [-3, -33], neck: [11, -52], head: [18, -63], feet: [[-20, 0], [15, 0]], knees: [-1, -1], hands: [[27, -29], [31, -26]], elbows: [-1, -1], bat: 0.42, shoulders: 7 },
  rage_knee: { view: 'side', hip: [-3, -39], neck: [2, -63], head: [7, -76], feet: [[-8, 0], [13, -24]], knees: [-1, -1], hands: [[-10, -48], [34, -52]], elbows: [-1, 1], shoulders: 7 },
  rage_yell: { view: 'side', hip: [-4, -38], neck: [9, -60], head: [17, -72], feet: [[-20, 0], [12, 0]], knees: [-1, -1], hands: [[-20, -46], [-12, -40]], elbows: [1, 1], shoulders: 6 },
  rage_point: { view: 'side', hip: [-3, -38], neck: [6, -62], head: [12, -75], feet: [[-18, 0], [12, 0]], knees: [-1, -1], hands: [[-12, -42], [38, -66]], elbows: [1, 1], shoulders: 6 },
  rage_kick: { view: 'side', hip: [0, -39], neck: [-8, -62], head: [-6, -76], feet: [[-9, 0], [36, -20]], knees: [-1, -1], hands: [[-28, -56], [12, -52]], elbows: [1, 1], shoulders: 6 },
  rage_stomp: { view: 'front', hip: [0, -41], neck: [-1, -66], head: [-1, -79], feet: [[-10, 0], [13, -22]], knees: [1, 1], hands: [[-24, -70], [24, -70]], elbows: [-1, 1] },
  rage_down0: { view: 'side', hip: [4, -9], neck: [-20, -11], head: [-33, -13], feet: [[32, -30], [40, -5]], knees: [-1, -1], hands: [[-14, -40], [-4, -3]], elbows: [1, 1], shoulders: 4 },
  rage_down1: { view: 'side', hip: [4, -9], neck: [-20, -11], head: [-33, -15], feet: [[40, -6], [32, -32]], knees: [-1, -1], hands: [[-16, -3], [-8, -41]], elbows: [1, 1], shoulders: 4 },
  rage_sulk: { view: 'front', hip: [0, -38], neck: [0, -60], head: [0, -69], feet: [[-9, 0], [10, 0]], knees: [1, -1], hands: [[-15, -39], [15, -39]], elbows: [1, -1] },
  punch: { view: 'side', hip: [-2, -36], neck: [2, -60], head: [6, -74], feet: [[-20, 0], [16, 0]], knees: [-1, -1], hands: [[-16, -46], [35, -64]], elbows: [1, 1], shoulders: 6 },
  eject: { view: 'side', hip: [-2, -39], neck: [-4, -64], head: [0, -77], feet: [[-12, 0], [14, 0]], knees: [-1, -1], hands: [[-14, -44], [22, -98]], elbows: [1, 1], shoulders: 6 },
});
const BAT_BEHIND = ['stance', 'coil', 'follow', 'sweep', 'rage_lift'], BAT_IN_FRONT = ['cut', 'swing', 'lean', 'rage_slam'];

function drawPose(g, name, club, number = '7') {
  const p = POSES[name];
  const spread = p.shoulders ?? 13;
  const lean = Math.atan2(p.neck[0] - p.hip[0], p.hip[1] - p.neck[1]);
  const shoulder = (side) => [p.neck[0] + Math.cos(lean) * spread * side, p.neck[1] + 5 + Math.sin(lean) * spread * side];
  const hipOff = p.view === 'side' ? 3 : 7.5;
  const toes = p.view === 'side' ? [1, 1] : [-0.6, 0.6];
  const far = 0, near = 1;
  const limbArm = (i) => arm(g, shoulder(i ? 1 : -1), p.hands[i], p.elbows[i], club, p.glove === i);
  if (p.view === 'side') limbArm(far);
  if (p.under) { limbArm(far); limbArm(near); } // hands held in front of the chest, so the back covers them
  if (BAT_BEHIND.includes(name)) bat(g, p.hands[1], p.bat);
  leg(g, [p.hip[0] - hipOff, p.hip[1]], p.feet[far], p.knees[far], club, toes[0]);
  leg(g, [p.hip[0] + hipOff, p.hip[1]], p.feet[near], p.knees[near], club, toes[1]);
  torso(g, p.hip, p.neck, club, p.view, number);
  if (p.gear) {
    line(g, [[-13, p.neck[1] + 6], [12, p.hip[1] - 2]], 4, INK, false);
    line(g, [[13, p.neck[1] + 6], [-12, p.hip[1] - 2]], 4, INK, false);
  }
  if (p.view !== 'side' && !p.under) limbArm(far);
  if (BAT_IN_FRONT.includes(name)) bat(g, p.hands[1], p.bat);
  if (!p.under) limbArm(near);
  if (p.pad) {
    const elbow = joint(shoulder(1), p.hands[1], 16, 15, p.elbows[1]);
    shape(g, (c) => c.ellipse(elbow[0], elbow[1], 7.5, 9, 0.4, 0, 7), MUSTARD);
  }
}

const FACES = [
  { skin: '#D9A074', hair: '#5A2E1A', tash: 'handlebar' },
  { skin: '#8E5A3A', hair: '#231811', tash: 'chevron', chops: true },
  { skin: '#E6B58C', hair: '#C46A2B', beard: true },
  { skin: '#6E4329', hair: '#1D1512', tash: 'pencil', shades: true },
  { skin: '#C98B5F', hair: '#2C2019', tash: 'horseshoe', mullet: true },
  { skin: '#EBC29E', hair: '#8D8574', chops: true, gum: true },
];

// A head is its own cutout so nine players per club can look like nine people.
function drawHead(g, face, club, view, bare = false) {
  const f = FACES[face];
  const R = 13.5;
  if (f.mullet) shape(g, (c) => c.ellipse(view === 'side' ? -9 : 0, 7, view === 'side' ? 8 : 14, 10, 0, 0, 7), f.hair);
  shape(g, (c) => c.ellipse(0, 0, R, R * 1.05, 0, 0, 7), view === 'back' ? f.hair : f.skin);
  if (view === 'back') {
    shape(g, (c) => c.ellipse(-13, 2, 3, 4, 0, 0, 7), f.skin, 1.4);
    shape(g, (c) => c.ellipse(13, 2, 3, 4, 0, 0, 7), f.skin, 1.4);
  } else if (view === 'front') {
    if (f.beard) shape(g, (c) => { c.arc(0, 1, R - 0.4, 0.15, Math.PI - 0.15); c.quadraticCurveTo(0, 3, 12, 3); }, f.hair, 0);
    if (f.chops) for (const s of [-1, 1]) shape(g, (c) => c.ellipse(s * 10.8, 3, 2.6, 6, 0, 0, 7), f.hair, 0);
    if (f.shades) shape(g, (c) => { c.roundRect(-10, -4, 8.6, 6, 2); c.roundRect(1.4, -4, 8.6, 6, 2); c.rect(-3, -3, 6, 1.6); }, INK, 0);
    else for (const s of [-1, 1]) shape(g, (c) => c.ellipse(s * 5, -1, 1.7, 2.3, 0, 0, 7), INK, 0);
    shape(g, (c) => c.ellipse(0, 3, 2.9, 2.3, 0, 0, 7), shade(f.skin, -0.18), 0);
    if (f.beard) line(g, [[-3, 8], [3, 8]], 1.8, PAPER, false);
    if (f.gum) shape(g, (c) => c.arc(5, 8, 3.8, 0, 7), '#E59A8C', 1);
    moustache(g, f, 0, 6.4, 1);
  } else {
    if (f.chops) shape(g, (c) => c.ellipse(-1, 3, 3, 7, 0, 0, 7), f.hair, 0);
    if (f.beard) shape(g, (c) => { c.moveTo(-3, 3); c.quadraticCurveTo(6, 3, 13, 5); c.quadraticCurveTo(11, 17, 2, 14); c.quadraticCurveTo(-4, 11, -3, 3); }, f.hair, 0);
    shape(g, (c) => c.ellipse(13.5, 2.4, 3.6, 2.8, 0, 0, 7), shade(f.skin, -0.1), 1.2);
    if (f.shades) shape(g, (c) => { c.roundRect(4, -4, 8.5, 6, 2); c.rect(-6, -3, 11, 1.6); }, INK, 0);
    else shape(g, (c) => c.ellipse(7.5, -1, 1.6, 2.4, 0, 0, 7), INK, 0);
    shape(g, (c) => c.ellipse(-4.5, 2, 2.6, 3.8, 0, 0, 7), shade(f.skin, -0.14), 1);
    moustache(g, f, 9.5, 6.6, 0.62);
  }
  if (bare) { // the cap is on the ground somewhere
    shape(g, (c) => { c.moveTo(-R - 0.6, -1); c.quadraticCurveTo(-R - 2, -17, 0, -17); c.quadraticCurveTo(R + 2, -17, R + 0.6, -3); c.quadraticCurveTo(6, -10, 0, -6.5); c.quadraticCurveTo(-7, -10, -R - 0.6, -1); }, f.hair);
    for (const s of [-1, 0, 1]) line(g, [[s * 6 - 1, -15], [s * 9, -22]], 2.4, f.hair);
    return;
  }
  // The cap: crown, brim, and a paper front panel.
  shape(g, (c) => { c.moveTo(-R - 0.8, -3.5); c.quadraticCurveTo(-R, -19, 0, -19.5); c.quadraticCurveTo(R, -19, R + 0.8, -3.5); c.quadraticCurveTo(0, -8.5, -R - 0.8, -3.5); }, club);
  if (view === 'front') {
    shape(g, (c) => { c.moveTo(-6.5, -7.5); c.quadraticCurveTo(-6, -17.5, 0, -17.8); c.quadraticCurveTo(6, -17.5, 6.5, -7.5); c.closePath(); }, PAPER, 0);
    shape(g, (c) => { c.moveTo(-13, -5); c.quadraticCurveTo(0, -12, 13, -5); c.quadraticCurveTo(0, -3.4, -13, -5); }, shade(club, -0.25), 1.5);
  } else if (view === 'side') {
    shape(g, (c) => { c.moveTo(8, -6.8); c.quadraticCurveTo(20, -9, 25, -3.4); c.quadraticCurveTo(16, -3.6, 9, -3.6); c.closePath(); }, shade(club, -0.25), 1.5);
  }
  shape(g, (c) => c.arc(view === 'side' ? -1 : 0, -19.6, 1.9, 0, 7), PAPER, 1);
}

// Things a career club can buy. Each is drawn over a head or a neck, so any player can wear any of them.
function wear(g, what, view) {
  if (view === 'back') return;
  const x = view === 'side' ? 7 : 0;
  if (what === 'shades') {
    if (view === 'front') shape(g, (c) => { c.roundRect(-11.5, -5, 10, 7.4, 2.4); c.roundRect(1.5, -5, 10, 7.4, 2.4); c.rect(-3, -4, 6, 2); }, INK, 0.8);
    else shape(g, (c) => { c.roundRect(3, -5, 10, 7.4, 2.4); c.rect(-7, -4, 12, 2); }, INK, 0.8);
    for (const s of view === 'front' ? [-6.5, 6.5] : [8]) line(g, [[s - 2.6, -0.4], [s + 1, -3.6]], 1.5, '#8FC6CC', false);
  }
  if (what === 'eyeblack') for (const s of view === 'front' ? [-5, 5] : [8]) shape(g, (c) => c.roundRect(s - 3, 2, 6, 2.8, 1), INK, 0);
  if (what === 'chain') {
    line(g, [[x - 8, 13], [x - 5, 19], [x, 21.5], [x + 5, 19], [x + 8, 13]], 2.4, MUSTARD);
    shape(g, (c) => c.arc(x, 23, 3.4, 0, 7), MUSTARD, 1.4);
  }
}

function moustache(g, f, x, y, w) {
  if (!f.tash) return;
  g.save();
  g.translate(x, y);
  g.scale(w, 1);
  if (f.tash === 'handlebar') shape(g, (c) => { c.moveTo(0, -1.4); c.quadraticCurveTo(-6, -2.5, -11.5, -3); c.quadraticCurveTo(-8, 3.8, 0, 2); c.quadraticCurveTo(8, 3.8, 11.5, -3); c.quadraticCurveTo(6, -2.5, 0, -1.4); }, f.hair, 0);
  if (f.tash === 'chevron') shape(g, (c) => { c.moveTo(0, -2); c.lineTo(-8, 2.6); c.lineTo(0, 1.6); c.lineTo(8, 2.6); c.closePath(); }, f.hair, 0.6);
  if (f.tash === 'pencil') line(g, [[-5, 0.4], [0, -0.6], [5, 0.4]], 1.5, f.hair, false);
  if (f.tash === 'horseshoe') line(g, [[-6, 6], [-5.6, 0], [5.6, 0], [6, 6]], 3.2, f.hair, false);
  g.restore();
}
