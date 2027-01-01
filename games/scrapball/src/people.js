// The people. Each one is a single skinned mesh made from code (no model files), so a whole team costs very little to draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AT, CLIPS, FLAT, SIZE } from './poses.js';

export const TALL = 1.28; // people are drawn a bit bigger than life so you can read them on a phone
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HIPS = 0, CHEST = 1, HEAD = 2, UAR = 3, FAR = 4, UAL = 5, FAL = 6, ULR = 7, LLR = 8, FTR = 9, ULL = 10, LLL = 11, FTL = 12;
const ARM = 0.98, LEG = 1.32, SHOULDER = V(0.74, 1.5, 0), HIP_W = 0.36, NECK = 1.78;
const BIND = [V(0, 2.7, 0), V(0, 2.7, 0), V(0, 2.7 + NECK, 0)];
for (const side of [-1, 1]) BIND.push(V(side * SHOULDER.x, 4.2, 0), V(side * SHOULDER.x, 4.2 - ARM, 0));
for (const side of [-1, 1]) BIND.push(V(side * HIP_W, 2.7, 0), V(side * HIP_W, 2.7 - LEG, 0), V(side * HIP_W, 0.06, 0));

// ---------------------------------------------------------------- building a body

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Colours a shape and pins it to a bone (or blends it between two bones around a joint).
function pin(geo, color, bone, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], joint = null, wrap = null } = {}) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.scale(...scale);
  if (rot.some(Boolean)) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  geo.translate(...at);
  const n = geo.attributes.position.count, pos = geo.attributes.position, c = new THREE.Color(color);
  const col = new Float32Array(n * 3), idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  const origin = BIND[bone];
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    col.set([c.r, c.g, c.b], i * 3);
    if (joint) { const k = smooth(joint.y + 0.2, joint.y - 0.2, y); idx.set([bone, joint.bone, 0, 0], i * 4); wt.set([1 - k, k, 0, 0], i * 4); }
    else { idx[i * 4] = bone; wt[i * 4] = 1; }
    uv.set(wrap ? wrap(x, y, z) : [0.004, 0.996], i * 2);
    pos.setXYZ(i, x + origin.x, y + origin.y, z + origin.z);
  }
  // Wrapped pictures: the triangle that crosses the seam must not run backwards over the whole picture.
  if (wrap) for (let i = 0; i < n; i += 3) {
    const us = [0, 1, 2].map((k) => uv[(i + k) * 2]);
    if (Math.max(...us) - Math.min(...us) <= 0.5) continue;
    const left = us.some((u) => u > 0.01 && u < 0.5);
    us.forEach((u, k) => { if (left ? u > 0.5 : u < 0.5) uv[(i + k) * 2] = left ? 0 : 1; });
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
const ball = (r, w = 14, h = 10, ...rest) => new THREE.SphereGeometry(r, w, h, ...rest);
// Points must climb, or the surface faces inwards.
const lathe = (points, seg = 14) => new THREE.LatheGeometry((points[0][1] > points.at(-1)[1] ? points.toReversed() : points).map(([r, y]) => new THREE.Vector2(r, y)), seg);

const SKIN = ['#f0c19a', '#d99e73', '#b87a4e', '#8a5534', '#5f3a25', '#e8b088'], HAIR = ['#2a1c14', '#5a3218', '#a8551e', '#16130f', '#8c8478', '#d2a14a'];
const hash = (text) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

// Everything the camera reads up close is painted once per person: the face, and the shirt with its name and number.
function paint(who, kit, look, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), u = size / 512;
  g.scale(u, u);
  const oval = (x, y, rx, ry, fill, turn = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fill(); };
  // The head, unrolled: the nose is in the middle at x = 256.
  g.fillStyle = look.skin; g.fillRect(0, 0, 512, 256);
  g.fillStyle = look.hair;
  g.fillRect(0, 0, 512, 92); g.fillRect(0, 0, 128, look.long ? 214 : 158); g.fillRect(384, 0, 128, look.long ? 214 : 158);
  if (look.beard) {
    g.beginPath(); g.moveTo(140, 128); g.quadraticCurveTo(160, 176, 206, 164); g.quadraticCurveTo(256, 148, 306, 164); g.quadraticCurveTo(352, 176, 372, 128); g.lineTo(384, 256); g.lineTo(128, 256); g.fill();
  } else { g.fillStyle = 'rgba(60,20,10,.10)'; g.fillRect(190, 176, 132, 60); }
  oval(256, 190, 24, look.beard ? 9 : 7, '#7a2f28'); oval(256, 186, 20, 4, '#fbf1e2');
  if (look.stache) { oval(236, 172, 26, 9, look.hair, 0.22); oval(276, 172, 26, 9, look.hair, -0.22); }
  for (const s of [-1, 1]) {
    oval(256 + s * 40, 128, 21, 20, '#fffaf0'); oval(256 + s * 37, 130, 11, 13, '#20140e'); oval(256 + s * 33, 125, 4, 4, '#fff');
    g.strokeStyle = look.hair; g.lineWidth = 11; g.lineCap = 'round';
    g.beginPath(); g.moveTo(256 + s * 18, 107 + look.brow); g.quadraticCurveTo(256 + s * 42, 95, 256 + s * 64, 106); g.stroke();
    if (look.black) { g.fillStyle = '#1c1512'; g.fillRect(256 + s * 40 - 20, 154, 40, 9); }
    oval(256 + s * 66, 170, 18, 12, 'rgba(210,80,50,.20)');
  }
  // The shirt, unrolled: buttons at x = 256, number across the seam at the back.
  const y0 = 256;
  g.fillStyle = kit.shirt; g.fillRect(0, y0, 512, 256);
  if (kit.pin) { g.fillStyle = kit.pin; for (let x = 6; x < 512; x += 20) g.fillRect(x, y0, 3, 256); }
  g.fillStyle = kit.trim; g.fillRect(250, y0, 12, 256);
  for (let y = y0 + 40; y < 512; y += 44) oval(256, y, 5, 5, kit.ink);
  g.fillStyle = '#1b1512'; g.fillRect(0, 494, 512, 18); g.fillStyle = '#d8b25a'; g.fillRect(242, 492, 28, 20);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const text = (t, x, y, px, width, slant = 0) => {
    g.save(); g.translate(x, y); g.rotate(slant); g.font = `${px}px "Bowlby One", sans-serif`;
    const k = Math.min(1, width / g.measureText(t).width); g.scale(k, 1);
    g.strokeStyle = kit.ink; g.lineWidth = px * 0.16; g.strokeText(t, 0, 0); g.fillStyle = kit.letters; g.fillText(t, 0, 0); g.restore();
  };
  if (kit.word) text(kit.word, 256, y0 + 92, 46, 210, -0.08);
  if (who.number !== undefined) for (const x of [0, 512]) { text(who.number, x, y0 + 138, 108, 150); text(who.name, x, y0 + 56, 32, 170); }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); // a white corner for every part that is not a picture
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// role: field, bat, catch, ump. Batters wear a helmet, catchers wear everything.
function buildBody(who, kit, look, role) {
  const g = [], w = look.wide, belly = look.belly, shirt = kit.shirt;
  const add = (...a) => g.push(pin(...a));
  // Around the body: the middle of the picture faces forward.
  const around = (top, high, y0, y1) => (x, y, z) => [0.5 + Math.atan2(x, z) / (2 * Math.PI), 1 - (top + high * (1 - Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))))];
  add(lathe([[0.02, -0.32], [0.42 * w, -0.28], [0.56 * w, -0.05], [0.56 * w + belly * 0.5, 0.1]], 18), kit.pants, HIPS, { scale: [1, 1, 0.84] });
  add(lathe([[0.55 * w + belly * 0.5, 0.02], [0.58 * w + belly, 0.32], [0.62 * w + belly * 0.7, 0.7], [0.7 * w, 1.15], [0.68 * w, 1.42], [0.46, 1.62], [0.24, 1.74], [0.2, 1.8]], 22), '#fff', CHEST, { scale: [1, 1, 0.78], wrap: around(0.5, 0.5, 0, 1.75) });
  for (const [s, ua, fa] of [[-1, UAR, FAR], [1, UAL, FAL]]) {
    add(ball(0.33, 12, 8), kit.sleeve, ua, { scale: [1, 1.05, 1] });
    add(lathe([[0.3, 0.05], [0.29, -0.3], [0.27, -0.62]]), kit.sleeve, ua, { joint: { y: -ARM, bone: fa } });
    add(lathe([[0.28, -0.56], [0.285, -0.62], [0.28, -0.66]]), kit.trim, ua);
    add(lathe([[0.21, -0.6], [0.2, -0.85], [0.19, -1.05], [0.2, -1.35], [0.15, -1.75], [0.13, -1.86]]), look.skin, ua, { joint: { y: -ARM, bone: fa } });
    if (s === 1 && role !== 'bat' && role !== 'ump') {
      const leather = kit.leather || (role === 'catch' ? '#6b3a1c' : look.leather);
      add(ball(0.42, 14, 10), leather, fa, { at: [0, -1.18, 0.05], scale: [1, 1.12, 0.55] });
      for (let i = 0; i < 4; i++) add(ball(0.13, 8, 6), leather, fa, { at: [-0.27 + i * 0.18, -1.56 + Math.abs(i - 1.5) * 0.06, 0.05], scale: [1, 1.5, 0.9] });
      add(ball(0.14, 8, 6), leather, fa, { at: [0.42, -1.08, 0.12], scale: [1, 1.5, 0.9] });
      add(ball(0.26, 10, 6), '#3d2010', fa, { at: [0, -1.16, 0.25], scale: [1, 1, 0.25] });
    } else {
      add(ball(0.19, 10, 8), role === 'bat' ? kit.glove : look.skin, fa, { at: [0, -0.98, 0.03], scale: [0.85, 1.1, 1] });
      add(ball(0.07, 6, 5), role === 'bat' ? kit.glove : look.skin, fa, { at: [s * -0.12, -0.95, 0.14] });
    }
  }
  for (const [ul, ll, ft] of [[ULR, LLR, FTR], [ULL, LLL, FTL]]) {
    add(lathe([[0.33 * w, 0.14], [0.36 * w, -0.15], [0.33 * w, -0.6], [0.28, -1.15], [0.27, -1.35], [0.27, -1.75], [0.25, -1.86]], 14), kit.pants, ul, { joint: { y: -LEG, bone: ll } });
    add(lathe([[0.24, -0.5], [0.235, -0.75], [0.19, -1.05], [0.17, -1.2]]), kit.sock, ll);
    add(lathe([[0.245, -0.6], [0.243, -0.7]]), kit.trim, ll); add(lathe([[0.225, -0.8], [0.215, -0.88]]), kit.trim, ll);
    add(ball(0.25, 12, 8), '#17130f', ft, { at: [0, 0.14, 0.16], scale: [0.82, 0.72, 1.65] });
    add(new THREE.BoxGeometry(0.36, 0.07, 0.8), '#d9d0c0', ft, { at: [0, 0.0, 0.16] });
    if (role === 'catch') { add(lathe([[0.36, 0.1], [0.4, -0.1], [0.32, -0.6], [0.26, -1.05]], 10), kit.gear, ll, { at: [0, 0, 0.06], scale: [1, 1, 0.9] }); add(ball(0.32, 10, 8), kit.gear, ll, { at: [0, 0.05, 0.14] }); }
  }
  // The head
  const R = 0.62;
  add(lathe([[0.2, -0.18], [0.2, 0.2]]), look.skin, HEAD);
  add(ball(R, 28, 20), '#fff', HEAD, { at: [0, 0.56, 0], scale: [0.94, 1.04, 0.98], wrap: around(0, 0.5, -0.08, 1.2) });
  add(ball(0.12, 10, 8), look.nose, HEAD, { at: [0, 0.52, R * 0.98], scale: [1, 1, 1.2] });
  for (const s of [-1, 1]) add(ball(0.14, 10, 8), look.skin, HEAD, { at: [s * 0.58, 0.52, -0.02], scale: [0.55, 1.1, 0.9] });
  if (look.beard) add(ball(0.5, 14, 10), look.hair, HEAD, { at: [0, 0.2, 0.16], scale: [0.98, 0.72, 0.95] });
  if (role === 'bat') {
    add(ball(0.69, 22, 12, 0, 7, 0, 1.68), kit.cap, HEAD, { at: [0, 0.62, -0.03], scale: [1, 1, 1.05] });
    add(ball(0.3, 12, 8), kit.cap, HEAD, { at: [0.56, 0.46, 0.02], scale: [0.4, 1, 1] });
    add(new THREE.CylinderGeometry(0.56, 0.6, 0.07, 18, 1, false, -1.25, 2.5), kit.brim, HEAD, { at: [0, 0.74, 0.28], rot: [0.14, 0, 0], scale: [1, 1, 1.15] });
  } else if (role === 'catch' || role === 'ump') {
    add(ball(0.68, 18, 10, 0, 7, 0, 1.6), kit.cap, HEAD, { at: [0, 0.62, -0.05] });
    for (let i = -2; i <= 2; i++) add(new THREE.TorusGeometry(0.62, 0.035, 5, 14, Math.PI), kit.gear, HEAD, { at: [0, 0.5 + i * 0.17, 0.12], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.05 - Math.abs(i) * 0.09] });
    for (const x of [-0.22, 0.22]) add(new THREE.TorusGeometry(0.5, 0.035, 5, 12, Math.PI), kit.gear, HEAD, { at: [x, 0.5, 0.28], rot: [0, -Math.PI / 2, -Math.PI / 2] });
    if (role === 'catch') add(lathe([[0.5, 0.1], [0.72 + belly, 0.35], [0.8, 0.95], [0.66, 1.4], [0.4, 1.55]], 16), kit.gear, CHEST, { at: [0, 0, 0.1], scale: [1, 1, 0.82] });
  } else {
    add(ball(0.67, 22, 12, 0, 7, 0, 1.5), kit.cap, HEAD, { at: [0, 0.66, -0.02], scale: [1, 0.98, 1.02] });
    add(new THREE.CylinderGeometry(0.58, 0.63, 0.06, 18, 1, false, -1.2, 2.4), kit.brim, HEAD, { at: [0, 0.76, 0.32], rot: [0.12, 0, 0], scale: [1, 1, 1.25] });
    add(ball(0.06, 6, 5), kit.brim, HEAD, { at: [0, 1.33, -0.02] });
    add(new THREE.CircleGeometry(0.2, 12), kit.trim, HEAD, { at: [0, 0.98, 0.625], rot: [-0.5, 0, 0] });
  }
  if (kit.wear.includes('shades')) for (const s of [-1, 1]) {
    add(ball(0.17, 12, 8), '#0c0c10', HEAD, { at: [s * 0.24, 0.62, R * 0.86], scale: [1.15, 0.8, 0.4], rot: [0, s * 0.35, 0] });
    add(new THREE.BoxGeometry(0.05, 0.06, 0.62), '#0c0c10', HEAD, { at: [s * 0.57, 0.64, 0.26] });
  }
  if (kit.wear.includes('chain')) { add(new THREE.TorusGeometry(0.36, 0.045, 6, 22), '#ffc93c', CHEST, { at: [0, 1.44, 0.16], rot: [1.05, 0, 0], scale: [1, 1, 1.25] }); add(ball(0.12, 10, 8), '#ffc93c', CHEST, { at: [0, 1.12, 0.52], scale: [1, 1, 0.5] }); }
  return mergeGeometries(g);
}

// Home wears cream with club colours, the visitors wear their colour.
export function kitFor(club, home, { wear = [], bat = '', glove = '' } = {}) {
  const c = new THREE.Color(club.color), hsl = c.getHSL({});
  const vivid = `#${new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.18 + 0.03), Math.max(0.3, hsl.l * 1.04)).getHexString()}`;
  const dark = `#${new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l * 0.5).getHexString()}`;
  const common = { cap: vivid, brim: dark, glove: glove || '#f0e4cc', leather: glove, bat, gear: dark, word: club.short, vivid, wear };
  return home
    ? { ...common, shirt: '#f3e7cf', pin: `${vivid}55`, pants: '#efe2c8', sleeve: vivid, sock: vivid, trim: '#f0b429', ink: dark, letters: vivid }
    : { ...common, shirt: vivid, pants: '#b9b4a8', sleeve: '#efe2c8', sock: dark, trim: '#efe2c8', ink: dark, letters: '#fdf0d5' };
}
const UMP = { shirt: '#23303a', pants: '#54534e', sleeve: '#23303a', sock: '#17130f', trim: '#9aa6a8', cap: '#17130f', brim: '#17130f', gear: '#2b2b2b', ink: '#111', letters: '#fff', glove: '#222', wear: [] };

const material = (map, ghost) => {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.72, metalness: 0 });
  // A thin rim of floodlight round every edge, so people never melt into the night.
  m.onBeforeCompile = (s) => {
    s.uniforms.ghost = ghost;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float ghost;').replace('#include <clipping_planes_fragment>', `
      // Fades a body into a fine mesh of holes, so it never hides the pitch.
      if (ghost > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < ghost) discard;`)
    .replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
      outgoingLight += diffuseColor.rgb * (0.05 + rim * vec3(0.95, 1.1, 1.25) * (0.2 + 0.9 * saturate(normal.y + 0.2)));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'person';
  return m;
};

// ---------------------------------------------------------------- moving a body

const DOWN = V(0, -1, 0), tmpA = V(), tmpB = V(), tmpC = V(), pole = V(), grip = V(), aim = V(), quat = new THREE.Quaternion(), euler = new THREE.Euler();
const cur = new Float32Array(SIZE);

let batGeo;
export const batShape = () => (batGeo ??= lathe([[0.001, -0.3], [0.1, -0.28], [0.1, -0.22], [0.055, -0.18], [0.06, 0.6], [0.09, 1.3], [0.145, 1.95], [0.155, 2.5], [0.13, 2.68], [0.001, 2.72]], 12));

export class Person {
  constructor(who, kit, { role = 'field', left = false, size = 256 } = {}) {
    const h = hash(who.name), pick = (list, n) => list[(h >>> n) % list.length], power = who.power ?? 0.5, speed = who.speed ?? 0.5;
    const wear = (kit ?? UMP).wear, look = this.look = {
      skin: pick(SKIN, 2), hair: pick(HAIR, 7), beard: (h >>> 11) % 3 === 0, stache: (h >>> 13) % 3 === 0, long: (h >>> 17) % 3 === 0, brow: (h >>> 19) % 9 - 2, black: (h >>> 21) % 4 === 0 || wear.includes('eyeblack'),
      wide: 0.92 + 0.26 * power - 0.08 * speed, belly: Math.max(0, (power - speed) * 0.3), leather: pick(['#8a4b22', '#a2622c', '#6d3517'], 5),
    };
    look.nose = `#${new THREE.Color(look.skin).multiplyScalar(0.9).getHexString()}`;
    this.kit = kit ?? UMP;
    this.hand = left ? 'L' : 'R';
    this.root = new THREE.Group();
    this.root.scale.setScalar(TALL);
    const bones = BIND.map((at) => { const b = new THREE.Bone(); b.position.copy(at); return b; });
    this.mesh = new THREE.SkinnedMesh(buildBody(who, this.kit, look, role), material(paint(who, this.kit, look, size), this.ghost = { value: 0 }));
    this.mesh.add(...bones);
    this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    this.bones = bones;
    if (role === 'bat') {
      this.bat = new THREE.Mesh(batShape(), new THREE.MeshStandardMaterial({ color: this.kit.bat || pick(['#d9a65a', '#b9793a', '#2a2320', '#c98d49'], 9), roughness: 0.35 }));
      this.bat.castShadow = true;
      this.root.add(this.bat);
    }
    this.pose = Float32Array.from(FLAT[this.hand].idle);
    this.base = 'idle';
    this.clip = null;
    this.from = new Float32Array(SIZE);
    this.stride = 0; this.speed = 0; this.turn = 0; this.face = 0; this.lift = 0;
    this.seed = (h % 1000) / 100;
    this.look3 = null; // something to watch
    this.grab = {}; // places in the world for the hands to be: r, l
    this.hands = { r: V(), l: V() };
  }
  get at() { return this.root.position; }
  // Field feet in, three.js out: y in the field is -z on screen.
  place(x, y) { this.root.position.set(x, this.root.position.y, -y); return this; }
  facing(x, y) { this.face = Math.atan2(x - this.at.x, -y - this.at.z); return this; }
  snap() { this.turn = this.face; this.root.rotation.y = this.turn; this.pose.set(FLAT[this.hand][this.base]); this.clip = null; return this; }
  play(name, { rate = 1, then } = {}) { this.clip = { keys: CLIPS[name], name, t: 0, rate }; this.from.set(this.pose); if (then) this.base = then; return this; }
  stop() { this.clip = null; return this; }

  // Runs towards a place on the field. Steps come from distance covered, so feet do not skate.
  run(x, y, dt) {
    const dx = x - this.at.x, dz = -y - this.at.z, d = Math.hypot(dx, dz);
    this.at.x = x; this.at.z = -y;
    this.speed += (Math.min(32, d / Math.max(dt, 1e-3)) - this.speed) * Math.min(1, dt * 12);
    this.stride += d / (TALL * 1.75);
    if (d > 0.02) this.face = Math.atan2(dx, dz);
  }

  update(dt, time) {
    const poses = FLAT[this.hand];
    let turn = this.face - this.turn;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.turn += turn * Math.min(1, dt * 11);
    this.root.rotation.y = this.turn;

    if (this.clip) {
      const c = this.clip;
      c.t += dt * c.rate;
      let i = c.keys.findIndex(([t]) => t > c.t);
      if (i < 0) this.clip = null;
      else {
        const [t1, name] = c.keys[i], t0 = i ? c.keys[i - 1][0] : 0, a = i ? poses[c.keys[i - 1][1]] : this.from, b = poses[name];
        const k = (c.t - t0) / (t1 - t0), e = i === 0 ? k * k * (3 - 2 * k) : k;
        for (let n = 0; n < SIZE; n++) this.pose[n] = a[n] + (b[n] - a[n]) * e;
      }
    }
    if (!this.clip) {
      const run = Math.min(1, this.speed / 9), goal = poses[this.base], k = 1 - Math.exp(-dt * 11);
      cur.set(goal);
      if (this.speed > 1.2 && this.base !== 'slide') this.runPose(cur, run);
      else {
        // Nobody stands perfectly still.
        const b = Math.sin(time * 2.1 + this.seed), sway = Math.sin(time * 0.8 + this.seed * 3);
        cur[AT.hip + 1] += b * 0.025; cur[AT.hip] += sway * 0.05; cur[AT.chest] += b * 0.02; cur[AT.rh + 1] += b * 0.04; cur[AT.lh + 1] += b * 0.04;
        if (this.base === 'stance') { const w = (Math.sin(time * 5 + this.seed) + 1) * 0.35, q = poses.waggle; for (let n = 0; n < SIZE; n++) cur[n] += (q[n] - cur[n]) * w; }
      }
      for (let n = 0; n < SIZE; n++) this.pose[n] += (cur[n] - this.pose[n]) * k;
    }
    this.speed *= Math.exp(-dt * 6);
    this.solve();
  }

  runPose(q, k) {
    const f = this.stride, big = 0.75 + 0.6 * k, set = (key, x, y, z) => { q[AT[key]] = x; q[AT[key] + 1] = y; q[AT[key] + 2] = z; };
    const leg = (a) => [Math.max(0, Math.cos(a)) * 1.15 * big, Math.sin(a) * 1.35 * big];
    const [ry, rz] = leg(f), [ly, lz] = leg(f + Math.PI);
    set('hip', 0, 2.42 + Math.abs(Math.cos(f)) * 0.16, 0);
    set('hips', 0.2 * k, Math.sin(f) * -0.22, 0); set('chest', 0.16 + 0.26 * k, Math.sin(f) * 0.32, 0); set('head', 0, 0, 0);
    set('rf', -0.26, ry, rz); set('lf', 0.26, ly, lz);
    q[AT.rt] = q[AT.lt] = 0; q[AT.rt + 1] = Math.max(0, -Math.sin(f)) * 0.9; q[AT.lt + 1] = Math.max(0, Math.sin(f)) * 0.9;
    set('rh', -0.72, 3.35 - Math.sin(f) * 0.55, 0.45 - Math.sin(f) * 0.95); set('lh', 0.72, 3.35 + Math.sin(f) * 0.55, 0.45 + Math.sin(f) * 0.95);
  }

  // Turns the pose into bones: two-part arms and legs bend at whatever angle reaches the target.
  solve() {
    const q = this.pose, b = this.bones, get = (k, v) => v.set(q[AT[k]], q[AT[k] + 1], q[AT[k] + 2]);
    get('hip', b[HIPS].position); b[HIPS].position.y += this.lift;
    b[HIPS].quaternion.setFromEuler(euler.set(q[AT.hips], q[AT.hips + 1], q[AT.hips + 2], 'YXZ'));
    b[CHEST].position.copy(b[HIPS].position);
    b[CHEST].quaternion.setFromEuler(euler.set(q[AT.chest], q[AT.chest + 1], q[AT.chest + 2], 'YXZ'));
    b[HEAD].position.set(0, NECK, 0).applyQuaternion(b[CHEST].quaternion).add(b[CHEST].position);
    let pitch = q[AT.head], yaw = q[AT.head + 1];
    if (this.look3) {
      tmpA.copy(this.look3).sub(this.at).divideScalar(TALL).sub(b[HEAD].position);
      let want = Math.atan2(tmpA.x, tmpA.z) - this.turn;
      want = Math.atan2(Math.sin(want), Math.cos(want));
      const mid = q[AT.chest + 1];
      yaw = mid + Math.max(-1.35, Math.min(1.35, Math.atan2(Math.sin(want - mid), Math.cos(want - mid))));
      pitch = Math.max(-0.7, Math.min(0.6, -Math.atan2(tmpA.y, Math.hypot(tmpA.x, tmpA.z))));
    }
    b[HEAD].quaternion.slerp(quat.setFromEuler(euler.set(pitch, yaw, q[AT.head + 2], 'YXZ')), 0.35);
    const holding = this.bat?.visible;
    if (holding) {
      get('grip', grip); get('bat', aim).normalize(); grip.y += this.lift;
      this.bat.position.copy(grip); this.bat.quaternion.setFromUnitVectors(tmpA.set(0, 1, 0), aim);
    }
    for (const side of [-1, 1]) {
      const right = side < 0, [ua, fa, ul, ll, ft] = right ? [UAR, FAR, ULR, LLR, FTR] : [UAL, FAL, ULL, LLL, FTL];
      tmpA.set(side * SHOULDER.x, SHOULDER.y, 0).applyQuaternion(b[CHEST].quaternion).add(b[CHEST].position);
      if (holding) { tmpB.copy(grip); if (right === (this.hand === 'R')) tmpB.addScaledVector(aim, 0.34); } else { get(right ? 'rh' : 'lh', tmpB); tmpB.y += this.lift; }
      const grab = this.grab[right ? 'r' : 'l'];
      if (grab) tmpB.copy(grab).sub(this.at).divideScalar(TALL).applyAxisAngle(DOWN, this.turn);
      pole.set(side * 0.75, -0.75, -0.55).applyQuaternion(b[CHEST].quaternion);
      this.limb(b[ua], b[fa], tmpA, tmpB, ARM, ARM * 0.97, pole);
      this.hands[right ? 'r' : 'l'].copy(tmpB);
      tmpA.set(side * HIP_W, 0, 0).applyQuaternion(b[HIPS].quaternion).add(b[HIPS].position);
      get(right ? 'rf' : 'lf', tmpB); tmpB.y += 0.1 + this.lift;
      pole.set(side * 0.3, 0.1, 1).applyQuaternion(b[HIPS].quaternion);
      this.limb(b[ul], b[ll], tmpA, tmpB, LEG, LEG, pole);
      b[ft].position.copy(tmpB); b[ft].position.y -= 0.04;
      const k = right ? AT.rt : AT.lt;
      b[ft].quaternion.setFromEuler(euler.set(q[k + 1], q[k] , 0, 'YXZ'));
    }
  }
  limb(upper, lower, a, target, l1, l2, bend) {
    tmpC.copy(target).sub(a);
    const reach = Math.min(tmpC.length(), (l1 + l2) * 0.998);
    tmpC.normalize();
    target.copy(a).addScaledVector(tmpC, reach);
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    bend.addScaledVector(tmpC, -bend.dot(tmpC)).normalize();
    upper.position.copy(a);
    lower.position.copy(a).addScaledVector(tmpC, along).addScaledVector(bend, out);
    upper.quaternion.setFromUnitVectors(DOWN, tmpC.copy(lower.position).sub(a).normalize());
    lower.quaternion.setFromUnitVectors(DOWN, tmpC.copy(target).sub(lower.position).normalize());
  }
  // Where the throwing hand (or glove) is in the world.
  handAt(which, out) { return out.copy(this.hands[which]).multiplyScalar(TALL).applyAxisAngle(tmpA.set(0, 1, 0), this.turn).add(this.at); }
  dispose() { this.root.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.map.dispose(); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); }
}
