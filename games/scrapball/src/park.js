// Scrap Park after dark: a ballpark somebody built inside a junkyard. Everything here is made by code.
// The field shape comes from the same numbers the rules use, so what you see is what the ball hits.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyline } from './skyline.js';
import { field } from './rules.js';
import { fence } from './live.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), tau = Math.PI * 2;
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffffff) / 0xffffff; };
const tint = (geo, color) => { const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo.index ? geo.toNonIndexed() : geo; };
const box = (w, h, d, x, y, z, color, ry = 0, rz = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateZ(rz).rotateY(ry).translate(x, y, z), color);
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

const NOISE = `
  float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return vnoise(p)*0.55 + vnoise(p*2.7+7.1)*0.28 + vnoise(p*7.3+3.7)*0.17; }`;

// ---------------------------------------------------------------- the ground

function ground() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vField;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvField = vec2(position.x, -position.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vField; float gDirt; float gWet; ${NOISE}
      float line(float d, float w){ float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
      float boxLine(vec2 p, vec2 h, float w){ vec2 d = abs(p) - h; float k = max(d.x, d.y); return line(k, w); }`)
      .replace('#include <color_fragment>', `
      vec2 p = vField; float r = length(p), side = abs(p.x);
      float n = fbm(p * 0.23), fine = fbm(p * 2.1), px = fwidth(p.x) + fwidth(p.y);
      float ragged = (n - 0.5) * 2.4 + (vnoise(p * 3.0) - 0.5) * 0.5;
      // Grass, mown in a checker.
      vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.7071;
      float stripe = smoothstep(-0.12, 0.12, sin(q.x * 0.2)) * 0.5 + smoothstep(-0.12, 0.12, sin(q.y * 0.2)) * 0.5;
      vec3 grass = mix(vec3(0.046, 0.098, 0.024), vec3(0.098, 0.180, 0.038), stripe * 0.8 + n * 0.35);
      grass *= 0.78 + 0.5 * mix(vnoise(p * vec2(5.0, 9.0)), 0.5, smoothstep(0.1, 0.8, px));
      grass = mix(grass, vec3(0.20, 0.19, 0.075), smoothstep(0.62, 0.85, fbm(p * 0.06 + 4.0)) * 0.55);
      // Dirt.
      vec3 dirt = mix(vec3(0.27, 0.118, 0.055), vec3(0.42, 0.205, 0.105), fine * 0.8 + n * 0.3);
      dirt *= 0.86 + 0.28 * mix(vnoise(p * 11.0), 0.5, smoothstep(0.05, 0.5, px));
      float inGrass = max(side + abs(p.y - 63.6) - 63.6 + 4.6, 0.0) ; // the infield square, cut in from the paths
      float skin = 1.0 - smoothstep(-0.4, 0.4, length(p - vec2(0.0, 60.5)) - 95.0 + ragged);
      skin *= smoothstep(-1.2, 0.6, p.y - side + 5.0 + ragged * 0.4);
      float square = 1.0 - smoothstep(-0.3, 0.3, side + abs(p.y - 63.6) - 63.6 + 5.0 + ragged * 0.35);
      float d = skin * (1.0 - square);
      d = max(d, 1.0 - smoothstep(-0.3, 0.3, r - 14.0 + ragged * 0.5));
      d = max(d, 1.0 - smoothstep(-0.3, 0.3, length(p - vec2(0.0, 60.5)) - 9.5 + ragged * 0.4));
      float ang = atan(p.x, p.y), wall = mix(${field.fence.corner.toFixed(1)}, ${field.fence.center.toFixed(1)}, max(0.0, cos(2.0 * ang)));
      d = max(d, smoothstep(-0.5, 0.5, r - wall + 16.0 + ragged));
      float foul = side - p.y; // past the lines
      d = max(d, smoothstep(-0.5, 0.5, foul * 0.7071 - 33.0 + ragged));
      d = max(d, smoothstep(-0.5, 0.5, -p.y - 40.0 + ragged));
      float scuff = smoothstep(0.60, 0.72, fbm(p * 0.9 + 9.0)) * (1.0 - smoothstep(20.0, 60.0, min(r, length(p - vec2(0., 60.5)))));
      d = max(d, scuff * 0.45);
      vec3 col = mix(grass, dirt, d);
      // Rain earlier: shallow puddles that catch the lights.
      gWet = smoothstep(0.60, 0.70, fbm(p * 0.07 + 21.0)) * d * smoothstep(-34.0, -46.0, p.y + min(0.0, 60.0 - side));
      gWet = max(gWet, smoothstep(0.63, 0.70, fbm(p * 0.05 + 2.0)) * smoothstep(-2.0, 4.0, r - wall + 12.0));
      col = mix(col, col * 0.35, gWet);
      // Chalk.
      float worn = 0.62 + 0.38 * smoothstep(0.25, 0.6, fbm(p * 1.7));
      float chalk = line(foul * 0.7071, 0.19) * step(6.5, p.y) * step(r, wall - 1.0);
      vec2 b = vec2(side - 3.1 - 1.7, p.y);
      chalk = max(chalk, boxLine(b, vec2(1.9, 3.4), 0.15));
      chalk = max(chalk, line(length(p) - 9.0, 0.0) * 0.0);
      chalk = max(chalk, boxLine(p - vec2(0.0, -6.8), vec2(2.4, 3.2), 0.12) * step(p.y, -3.6));
      col = mix(col, vec3(0.86, 0.83, 0.75), chalk * worn);
      float yard = max(smoothstep(4.0, 40.0, r - wall), max(smoothstep(-58.0, -80.0, p.y), smoothstep(0.0, 40.0, foul * 0.7071 - 78.0)));
      col *= 1.0 - 0.86 * yard; gDirt = d; gWet *= 1.0 - yard;
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.92, 0.98, gDirt), 0.26, gWet);')
      .replace('#include <normal_fragment_maps>', `
        float bump = mix(0.35, 0.22, gDirt) * (1.0 - gWet) * (1.0 - smoothstep(0.05, 0.6, fwidth(vField.x) + fwidth(vField.y)));
        vec2 e = vec2(0.09, 0.0); float h0 = fbm(vField * 4.0);
        vec3 tilt = vec3(h0 - fbm((vField + e.xy) * 4.0), 0.0, -(h0 - fbm((vField + e.yx) * 4.0))) * bump * 4.0;
        normal = normalize(normal + (viewMatrix * vec4(tilt, 0.0)).xyz);`);
  };
  const g = new THREE.PlaneGeometry(1500, 1500, 1, 1).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

// Blades you only see up close, round the plate and the front of the infield.
function tufts(most = 15000) {
  const leaf = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  leaf.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  const rnd = dice(77), blade = new THREE.BufferGeometry(), v = [];
  for (let i = 0; i < 4; i++) { const a = i * 1.7, c = Math.cos(a) * 0.05, s = Math.sin(a) * 0.05, l = (i - 1.5) * 0.045; v.push(-c + l, 0, -s, c + l, 0, s, l * 3.2 + 0.03, 0.2 + (i % 2) * 0.1, s); }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mesh = new THREE.InstancedMesh(blade, leaf, most), m = new THREE.Matrix4(), c = new THREE.Color();
  let n = 0;
  while (n < most) {
    const x = (rnd() - 0.5) * 76, y = rnd() * 78 - 34, r = Math.hypot(x, y), inside = Math.abs(x) + Math.abs(y - 63.6) < 57, foul = y > -38 && Math.abs(x) - y > 7 && (Math.abs(x) - y) * 0.7 < 32;
    if (r < 14.6 || Math.hypot(x, y - 60.5) < 10 || !(inside || foul)) continue;
    m.makeRotationY(rnd() * tau).scale(V(1, 0.5 + rnd() * 0.75, 1)).setPosition(x, 0, -y);
    mesh.setMatrixAt(n, m); mesh.setColorAt(n, c.setRGB(0.07 + rnd() * 0.05, 0.14 + rnd() * 0.07, 0.03)); n++;
  }
  mesh.receiveShadow = true;
  return mesh;
}

function bases() {
  const g = [];
  for (let i = 1; i < 4; i++) { const [x, y] = field.bases[i]; g.push(tint(new THREE.CylinderGeometry(1.05, 1.2, 0.35, 4).rotateY(0).translate(x, 0.17, -y), '#f6eedc')); }
  const home = new THREE.Shape([[-0.85, 0.85], [0.85, 0.85], [0.85, 0], [0, -0.85], [-0.85, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  g.push(tint(new THREE.ShapeGeometry(home).rotateX(-Math.PI / 2).translate(0, 0.06, 0), '#f6eedc'));
  g.push(box(2.1, 0.12, 0.55, 0, 0.72, -60.5, '#f6eedc'));
  const mound = tint(new THREE.SphereGeometry(16, 28, 6, 0, tau, 0, 0.56).translate(0, -13.45, -60.5), '#9c6f50');
  const m = new THREE.Mesh(mergeGeometries([...g, mound].map((x) => (x.deleteAttribute('uv'), x))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  m.receiveShadow = m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- the outfield wall

const SIGNS = [["LOU'S MUFFLERS", '#b43c22', '#f5e6c4'], ['HOT PIE 25¢', '#f0b429', '#2a1c14'], ['BAIT & TAXES', '#24505c', '#f5e6c4'], ['HIT ME, WIN SOUP', '#efe2c8', '#b43c22'], ["DOT'S DINER", '#7a3550', '#f5e6c4'], ['WE BUY CARS', '#d9d2bf', '#1b211c'], ['GRAVEL: ASK DALE', '#3a4f36', '#f0b429'], ['FREE ADVICE', '#efe2c8', '#24505c'], ['USED TEETH', '#2b2b33', '#f0b429'], ['BOILER BAY ICE', '#a9c7c4', '#24505c'], ['NIGHT SHIFT RADIO 1510', '#1f2a44', '#f5e6c4'], ['TOWING? CALL MOM', '#b55a36', '#f5e6c4']];
function wall() {
  const rnd = dice(5), W = 4096, H = 192, H3 = field.fence.height;
  const map = canvas(W, H, (g) => {
    g.fillStyle = '#39463d'; g.fillRect(0, 0, W, H);
    SIGNS.forEach(([text, bg, ink], i) => {
      const x = (i * W) / 12, w = W / 12;
      g.fillStyle = bg; g.fillRect(x + 3, 12, w - 6, H - 20);
      g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(x + 14, 22, w - 28, H - 40);
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '66px "Bowlby One"';
      const k = Math.min(1, (w - 50) / g.measureText(text).width);
      g.save(); g.translate(x + w / 2, H / 2 + 2); g.scale(k, Math.min(1.25, 0.8 + k * 0.45)); g.fillText(text, 0, 0); g.restore();
    });
    // Rust runs down from the bolts.
    for (let i = 0; i < 900; i++) { const x = rnd() * W, y = rnd() * H * 0.6, l = 10 + rnd() * 90; const s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, `rgba(96,44,18,${0.12 + rnd() * 0.35})`); s.addColorStop(1, 'rgba(96,44,18,0)'); g.fillStyle = s; g.fillRect(x, y, 2 + rnd() * 9, l); }
    g.fillStyle = '#f0b429'; g.fillRect(0, 0, W, 10);
  });
  const ribs = canvas(64, 4, (g) => { const s = g.createLinearGradient(0, 0, 64, 0); for (let i = 0; i <= 8; i++) s.addColorStop(i / 8, i % 2 ? '#fff' : '#000'); g.fillStyle = s; g.fillRect(0, 0, 64, 4); });
  ribs.wrapS = THREE.RepeatWrapping; ribs.repeat.set(1, 1);
  const pos = [], uv = [], idx = [], seg = 96;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg - 0.5) * Math.PI / 2 * 1.02, r = fence(Math.sin(a), Math.cos(a)) + 0.5, x = Math.sin(a) * r, z = -Math.cos(a) * r;
    pos.push(x, 0, z, x, H3, z); uv.push(i / seg, 0, i / seg, 1);
    if (i < seg) { const n = i * 2; idx.push(n, n + 2, n + 1, n + 2, n + 3, n + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'float rib = cos(vMapUv.x * 1500.0) * (1.0 - smoothstep(0.0006, 0.0022, fwidth(vMapUv.x))); normal = normalize(normal + vec3(rib * 0.45, 0.0, 0.0));'); };
  return new THREE.Mesh(g, m);
}

// ---------------------------------------------------------------- stands and crowd

// The front rail of the stands, right field corner to left field corner, in field feet.
const RAIL = [[214, 206], [180, 142], [128, 84], [90, 42], [58, -4], [34, -38], [0, -52], [-34, -38], [-58, -4], [-90, 42], [-128, 84], [-180, 142], [-214, 206]];
const railCurve = new THREE.CatmullRomCurve3(RAIL.map(([x, y]) => V(x, 0, -y)), false, 'centripetal');
const ROWS = 9, ROW_DEEP = 3.3, ROW_UP = 1.9, BASE = 4.2;

function stands() {
  const seg = 90, pos = [], col = [], idx = [], pts = railCurve.getSpacedPoints(seg), profile = [[0, 0, '#2f4a45'], [0, BASE, '#2f4a45'], [0.4, BASE, '#e0a92c'], [0.4, BASE - 0.4, '#3b332b']];
  for (let r = 0; r < ROWS; r++) { const d = 1 + r * ROW_DEEP, y = BASE - 0.4 + r * ROW_UP; profile.push([d, y, '#4a4035'], [d + ROW_DEEP, y, '#5a4c3c'], [d + ROW_DEEP, y + ROW_UP, '#2d2620']); }
  const back = 1 + ROWS * ROW_DEEP, top = BASE - 0.4 + ROWS * ROW_UP;
  profile.push([back, top + 5, '#34423f'], [back + 0.6, top + 5, '#34423f'], [back + 0.6, 0, '#1d2524']);
  const out = pts.map((p, i) => { const t = pts[Math.min(seg, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); return V(-t.z, 0, t.x).multiplyScalar(-1); });
  const c = new THREE.Color();
  // Two rows of points per step, so each step keeps its hard edge.
  for (let k = 0; k + 1 < profile.length; k++) {
    const start = pos.length / 3;
    for (let i = 0; i <= seg; i++) for (const e of [k, k + 1]) { const [d, y] = profile[e]; pos.push(pts[i].x + out[i].x * d, y, pts[i].z + out[i].z * d); c.set(profile[k + 1][2]); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < seg; i++) { const n = start + i * 2; idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  const seats = [];
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < seg; i++) for (const g of [0, 0.25, 0.5, 0.75]) {
    const f = (g + r * 0.37 + ((i * 7 + r * 13) % 5) * 0.02) % 1;
    const a = pts[i], b = pts[i + 1], d = 1 + r * ROW_DEEP + 1.9, o = out[i];
    seats.push([a.x + (b.x - a.x) * f + o.x * d, BASE - 0.4 + r * ROW_UP, a.z + (b.z - a.z) * f + o.z * d, Math.atan2(-o.x, -o.z), i / seg]);
  }
  return { mesh, seats, pts, out, back, top };
}

function crowd(seats, colors, most) {
  const rnd = dice(99), parts = [];
  const put = (g, lift, shirt) => { const n = g.attributes.position.count; g.deleteAttribute('uv'); g.setAttribute('kind', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? shirt : lift)), 2)); parts.push(g.index ? g.toNonIndexed() : g); };
  put(new THREE.CylinderGeometry(0.52, 0.7, 1.9, 6).translate(0, 1.25, 0), 0, 1);
  put(new THREE.SphereGeometry(0.5, 7, 5).translate(0, 2.65, 0), 0, 0);
  put(new THREE.SphereGeometry(0.54, 7, 3, 0, tau, 0, 1.45).translate(0, 2.76, -0.03), 0, 2);
  for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.13, 0.17, 1.5, 4, 1, true).translate(0, 0.75, 0).rotateZ(-s * 0.35).translate(s * 0.55, 1.7, 0.1), s, 1);
  const picked = seats.filter(() => rnd() < Math.min(0.86, most / seats.length));
  const mesh = new THREE.InstancedMesh(mergeGeometries(parts), null, picked.length), m = new THREE.Matrix4(), c = new THREE.Color();
  const look = new Float32Array(picked.length * 4), cap = new Float32Array(picked.length * 3);
  const skins = ['#e8b88f', '#c98e62', '#8f5a38', '#5e3a26'];
  const looks = new THREE.InstancedBufferAttribute(look, 4), caps = new THREE.InstancedBufferAttribute(cap, 3);
  picked.forEach(([x, y, z, turn], i) => mesh.setMatrixAt(i, m.makeRotationY(turn + (rnd() - 0.5) * 0.5).scale(V(1, 0.88 + rnd() * 0.26, 1)).setPosition(x + rnd() * 0.7, y, z)));
  // The crowd wears whoever is playing tonight.
  const dress = (colors) => {
    const rnd = dice(41), shirts = [...colors, ...colors, '#d8c9a4', '#8c3a2a', '#35606b', '#c98a2b', '#4c5a44', '#7d7468', '#b9b1a0'];
    picked.forEach((_, i) => {
      mesh.setColorAt(i, c.set(shirts[Math.floor(rnd() * shirts.length)]));
      c.set(skins[Math.floor(rnd() * 4)]); look.set([c.r, c.g, c.b, rnd()], i * 4);
      c.set(rnd() < 0.5 ? colors[Math.floor(rnd() * colors.length)] : skins[0]).multiplyScalar(rnd() < 0.3 ? 0.15 : 0.9); cap.set([c.r, c.g, c.b], i * 3);
    });
    mesh.instanceColor.needsUpdate = looks.needsUpdate = caps.needsUpdate = true;
  };
  dress(colors);
  mesh.geometry.setAttribute('look', looks); mesh.geometry.setAttribute('cap', caps);
  const uniforms = { uTime: { value: 0 }, uJoy: { value: 0 } };
  mesh.material = new THREE.MeshLambertMaterial();
  mesh.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 look; attribute vec3 cap; attribute vec2 kind; uniform float uTime, uJoy;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (kind.y < 0.5) vColor.rgb = look.rgb; else if (kind.y > 1.5) vColor.rgb = cap;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float joy = saturate(uJoy * 1.5 - look.w * 0.5), beat = uTime * (7.0 + look.w * 5.0) + look.w * 40.0;
        // Arms stay tucked in until there is something to shout about.
        if (abs(kind.x) > 0.5) { float up = joy * (0.8 + 0.2 * sin(beat)); transformed.y = mix(3.05 - transformed.y * 0.9, transformed.y + 0.35, up); transformed.x = mix(kind.x * 0.62 + (transformed.x - kind.x * 0.8) * 0.3, transformed.x, up); transformed.z += (1.0 - up) * 0.25; }
        transformed.y += max(0.0, sin(beat)) * joy * 0.9;
        transformed.x += sin(uTime * (0.6 + look.w) + look.w * 30.0) * 0.06 * (transformed.y - 0.5);`);
  };
  mesh.frustumCulled = false;
  return { mesh, uniforms, dress };
}

// ---------------------------------------------------------------- the junkyard

const PAINT = ['#8f3b22', '#6c7f7c', '#b98a34', '#40606a', '#8a8375', '#6b2f38', '#a7a08d', '#4d5b3f', '#2f3f52', '#c46a34'];
function carShape(flatness) {
  const h = 1.5 * flatness, g = [
    box(6.2, 1.9, 15, 0, 1.7, 0, '#ffffff'), box(5.4, h, 7.6, 0, 2.6 + h / 2, -0.6, '#cfd6d6'), box(5.0, h * 0.62, 7.9, 0, 2.65 + h / 2, -0.6, '#20282c'), box(5.6, h * 0.6, 6.0, 0, 2.65 + h / 2, -0.6, '#20282c'),
    box(6.4, 0.6, 0.5, 0, 1.3, 7.6, '#8f9694'), box(6.4, 0.6, 0.5, 0, 1.3, -7.6, '#8f9694'), box(5.2, 0.7, 0.2, 0, 2.0, 7.55, '#3a3f40'),
  ];
  for (const s of [-1, 1]) for (const z of [-4.6, 4.6]) g.push(tint(new THREE.CylinderGeometry(1.25, 1.25, 0.9, 12).rotateZ(Math.PI / 2).translate(s * 2.9, 1.2, z), '#15161a'));
  for (const s of [-1, 1]) g.push(tint(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 10).rotateX(Math.PI / 2).translate(s * 2.2, 2.0, 7.6), '#e8e2cc'));
  return mergeGeometries(g.map((x) => (x.deleteAttribute('uv'), x)));
}
function junk() {
  const rnd = dice(31), group = new THREE.Group(), shapes = [carShape(1), carShape(0.55), carShape(0.25)], lists = [[], [], []], c = new THREE.Color();
  // Piles behind the wall, taller towards the corners so the skyline shows in the middle.
  for (let i = 0; i < 34; i++) {
    const a = (i / 33 - 0.5) * 1.74, far = Math.hypot(Math.sin(a), Math.cos(a)) * (fence(Math.sin(a), Math.cos(a)) + 16 + rnd() * 6);
    const tall = Math.abs(a) < 0.24 ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 3 + Math.abs(a) * 2.6);
    for (let k = 0, y = 0; k < tall; k++) { const f = k === tall - 1 ? 0 : 1 + Math.floor(rnd() * 2); lists[f].push([Math.sin(a) * far + (rnd() - 0.5) * 3, y, -Math.cos(a) * far + (rnd() - 0.5) * 3, -a + Math.PI / 2 + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.09]); y += [4.6, 3.6, 3.05][f]; }
  }
  for (let i = 0; i < 40; i++) { const a = (rnd() - 0.5) * 2.1, r = 415 + rnd() * 90; for (let k = 0, y = 0; k < 2 + rnd() * 5; k++) { lists[1].push([Math.sin(a) * r, y, -Math.cos(a) * r, rnd() * 3, 0]); y += 3.6; } }
  const m = new THREE.Matrix4(), e = new THREE.Euler();
  lists.forEach((list, f) => {
    const mesh = new THREE.InstancedMesh(shapes[f], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.1 }), list.length);
    list.forEach(([x, y, z, ry, rz], i) => { m.makeRotationFromEuler(e.set(0, ry, rz)).setPosition(x, y, z); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(PAINT[Math.floor(rnd() * PAINT.length)]).offsetHSL(0, 0, (rnd() - 0.5) * 0.08)); });
    group.add(mesh);
  });

  // The crane that never stops, with somebody's hatchback on the magnet.
  const crane = new THREE.Group(), steel = '#c98a1e', g = [];
  for (const x of [-4, 4]) for (const z of [-4, 4]) g.push(box(0.8, 70, 0.8, x, 35, z, steel));
  for (let y = 4; y < 70; y += 8) for (const [w, d, x, z] of [[8, 0.5, 0, 4], [8, 0.5, 0, -4], [0.5, 8, 4, 0], [0.5, 8, -4, 0]]) { g.push(box(w, 0.5, d, x, y, z, steel)); if (w > 1) g.push(box(11, 0.4, 0.4, 0, y + 4, z, steel, 0, 0.78)); }
  g.push(box(11, 9, 11, 0, 74, 0, '#6d4a18'), box(8, 4.4, 0.4, 0, 75, 5.6, '#ffd98a'));
  crane.add(new THREE.Mesh(mergeGeometries(g.map((x) => (x.deleteAttribute('uv'), x))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 })));
  const boom = new THREE.Group(), bg = [];
  for (const y of [0, 5]) for (const z of [-2, 2]) bg.push(box(110, 0.7, 0.7, 40, 80 + y, z, steel));
  for (let x = -12; x < 94; x += 7) bg.push(box(0.5, 5, 4, x, 82.5, 0, steel), box(8.6, 0.4, 0.4, x + 3.5, 82.5, 2, steel, 0, 0.62));
  bg.push(box(12, 8, 7, -13, 80, 0, '#54534e'));
  boom.add(new THREE.Mesh(mergeGeometries(bg.map((x) => (x.deleteAttribute('uv'), x))), crane.children[0].material));
  const load = new THREE.Group();
  load.position.set(78, 80, 0);
  load.add(new THREE.Mesh(mergeGeometries([box(0.35, 34, 0.35, 0, -17, 0, '#222'), tint(new THREE.CylinderGeometry(4.6, 5, 2.4, 20).translate(0, -35, 0), '#3a3f40')].map((x) => (x.deleteAttribute('uv'), x))), crane.children[0].material));
  const hung = new THREE.Mesh(shapes[0], new THREE.MeshStandardMaterial({ vertexColors: true, color: '#c4452c', roughness: 0.4, metalness: 0.3 }));
  hung.position.y = -40.6; load.add(hung); boom.add(load); crane.add(boom);
  crane.position.set(-205, 0, -395);
  group.add(crane);
  return { group, boom, load };
}

// ---------------------------------------------------------------- lights, sky, city

const glow = () => canvas(128, 128, (g) => { const s = g.createRadialGradient(64, 64, 0, 64, 64, 64); s.addColorStop(0, 'rgba(255,255,255,1)'); s.addColorStop(0.18, 'rgba(255,255,255,.55)'); s.addColorStop(0.5, 'rgba(255,255,255,.12)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); });

export const TOWERS = [[-118, 330, 104], [118, 330, 104], [-262, 176, 96], [262, 176, 96], [-128, -46, 92], [128, -46, 92]];
function towers(tex) {
  const group = new THREE.Group(), steel = [], lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(1.75, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 4.9, 4.2), side: THREE.DoubleSide }), TOWERS.length * 24), o = new THREE.Object3D();
  const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float vK; varying vec3 vN, vV; void main(){ vK = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vK; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * 0.026 * e * pow(vK, 2.2), 1.0); }' });
  let n = 0;
  for (const [x, y, h] of TOWERS) {
    const turn = Math.atan2(-x, (y - 80)), c = V(x, h, -y);
    for (const dx of [-2.4, 2.4]) steel.push(box(0.9, h, 0.9, x + dx, h / 2, -y, '#4c5654'));
    for (let k = 6; k < h; k += 9) steel.push(box(6.4, 0.4, 0.4, x, k, -y, '#4c5654', 0, 0.7), box(4.8, 0.4, 0.4, x, k + 4, -y, '#4c5654'));
    const target = V(0, 0, -80);
    o.position.copy(c); o.lookAt(target); o.updateMatrix();
    const frame = box(25, 17.5, 0.8, 0, 0, -0.9, '#2f3836').applyMatrix4(o.matrix); steel.push(frame);
    const base = o.matrix.clone();
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) { const m = new THREE.Matrix4().makeTranslation((k - 2.5) * 4, (r - 1.5) * 4.1, 0.1).premultiply(base); lamps.setMatrixAt(n++, m); }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ffeccb', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.32, fog: false })); halo.scale.setScalar(92); halo.position.copy(c); group.add(halo);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(11, 62, 190, 22, 1, true).translate(0, -95, 0).rotateX(-Math.PI / 2), beam); cone.position.copy(c); cone.lookAt(target); group.add(cone);
  }
  group.add(lamps, new THREE.Mesh(mergeGeometries(steel.map((x) => (x.deleteAttribute('uv'), x))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.4 })));
  return group;
}

function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE}
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec3 c = mix(vec3(0.215, 0.105, 0.062), vec3(0.030, 0.064, 0.078), smoothstep(0.0, 0.20, h)); c = mix(c, vec3(0.006, 0.014, 0.024), smoothstep(0.16, 0.75, h));
        vec2 q = d.xz / (h + 0.14); float cl = smoothstep(0.42, 0.82, fbm(q * 0.9 + uTime * 0.006)); c = mix(c, vec3(0.135, 0.088, 0.072) * (1.1 - h), cl * 0.72 * smoothstep(0.02, 0.2, h));
        vec2 s = floor(d.xz / (h + 0.3) * 330.0); float st = step(0.9982, hash21(s)); c += st * (1.0 - cl) * 0.75 * smoothstep(0.12, 0.4, h) * (0.6 + 0.4 * sin(uTime * 2.0 + hash21(s + 3.0) * 40.0));
        vec3 md = normalize(vec3(0.42, 0.34, -0.84)); float mo = dot(d, md), disc = smoothstep(0.99905, 0.99925, mo);
        c += vec3(1.5, 1.32, 0.98) * disc * (0.72 + 0.4 * vnoise(d.xy * 46.0)) + vec3(0.42, 0.3, 0.17) * pow(max(mo, 0.0), 260.0);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 20), m);
  mesh.renderOrder = -10;
  return mesh;
}

function city() {
  const rnd = dice(12), list = [];
  for (let i = 0; i < 120; i++) { const a = (rnd() - 0.5) * 2.9, r = 980 + rnd() * 520, mid = Math.exp(-((a / 0.5) ** 2)); list.push([Math.sin(a) * r, -Math.cos(a) * r, 34 + rnd() * 50, 40 + rnd() * rnd() * 130 + mid * (30 + rnd() * rnd() * 300), rnd()]); }
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mesh = new THREE.InstancedMesh(g, null, list.length), m = new THREE.Matrix4();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((b) => [b[2], b[3], b[4]])), 3));
  list.forEach(([x, z, w, h, k], i) => { m.makeRotationY(k * 0.6 - 0.3).scale(V(w, h, w * 0.8)).setPosition(x, -4, z); mesh.setMatrixAt(i, m); });
  mesh.material = new THREE.ShaderMaterial({
    fog: false, uniforms: { uTime: { value: 0 } },
    vertexShader: 'attribute vec3 seed; varying vec2 vW; varying vec3 vS; varying float vSide, vUp; void main(){ vS = seed; vSide = abs(normal.x); vUp = normal.y; vW = vec2(mix(position.x, position.z * 0.8, vSide) * seed.x, position.y * seed.y); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vW; varying vec3 vS; varying float vSide, vUp; uniform float uTime; ${NOISE}
      void main(){ vec2 g = vec2(vW.x / 4.4, vW.y / 6.2), id = floor(g), f = fract(g); float on = step(0.80, hash21(id + vS.z * 71.0)) * step(0.22, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.72);
        float haze = exp(-vW.y / 70.0); vec3 c = mix(vec3(0.016, 0.026, 0.034), vec3(0.028, 0.036, 0.042), vSide) + vec3(0.13, 0.065, 0.04) * haze * 0.75;
        vec3 lamp = mix(vec3(1.0, 0.62, 0.26), vec3(0.75, 0.88, 0.86), step(0.78, hash21(id * 1.7 + vS.z)));
        float a = 1.0 - smoothstep(0.35, 1.1, fwidth(g.y)); c += lamp * mix(0.05, on * 0.5, a) * (1.0 - haze * 0.45) * step(vUp, 0.5);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  mesh.frustumCulled = false;
  return mesh;
}

// The old drive-in screen is the scoreboard.
function scoreboard() {
  const group = new THREE.Group(), c = document.createElement('canvas');
  c.width = 1024; c.height = 448;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(104, 45.5), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.5, 1.45, 1.35) }));
  screen.position.z = 0.8;
  const g = [box(110, 51, 1.6, 0, 0, -0.4, '#2a2f2c')];
  for (const x of [-40, -14, 14, 40]) g.push(box(2, 60, 2, x, -30, -2, '#3a3f3a'));
  for (let x = -48; x < 50; x += 9) g.push(box(1, 13, 1, x, -31, -2, '#3a3f3a', 0, 0.7));
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial(), 74), m = new THREE.Matrix4();
  for (let i = 0; i < 74; i++) { const t = i / 74 * 4, e = t % 1, [x, y] = t < 1 ? [-54 + e * 108, 24.5] : t < 2 ? [54, 24.5 - e * 49] : t < 3 ? [54 - e * 108, -24.5] : [-54, -24.5 + e * 49]; bulbs.setMatrixAt(i, m.makeTranslation(x, y, 1)); bulbs.setColorAt(i, new THREE.Color(1, 1, 1)); }
  group.add(screen, new THREE.Mesh(mergeGeometries(g.map((x) => (x.deleteAttribute('uv'), x))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })), bulbs);
  group.position.set(0, 55, -408);
  const say = (d) => {
    const x = c.getContext('2d');
    x.fillStyle = '#12201d'; x.fillRect(0, 0, 1024, 448);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const t = (s, px, py, size, fill, wide = 999, font = 'Bowlby One') => { x.font = `${size}px "${font}"`; const k = Math.min(1, wide / x.measureText(s).width); x.save(); x.translate(px, py); x.scale(k, 1); x.fillStyle = fill; x.fillText(s, 0, 0); x.restore(); };
    if (d.shout) { x.fillStyle = d.color ?? '#b43c22'; x.fillRect(0, 0, 1024, 448); t(d.shout, 512, 236, 190, '#ffe9b8', 940); }
    else {
      t(d.title ?? 'SCRAPBALL', 512, 48, 50, '#f0b429');
      d.rows.forEach((r, i) => { const y = 164 + i * 116; x.fillStyle = r.color; x.fillRect(24, y - 50, 976, 100); t(r.name, 230, y + 4, 60, '#fff3d6', 370); r.line.forEach((n, k) => { x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(440 + k * 92, y - 40, 80, 80); t(n, 480 + k * 92, y + 3, 56, k === r.line.length - 1 ? '#ffd257' : '#fff3d6', 76); }); });
      t(d.foot ?? 'BUSH-LEAGUE BASEBALL. MAJOR-LEAGUE GRUDGES.', 512, 406, 34, '#a9c7c4', 960);
    }
    // Bulb dots and scan lines.
    x.fillStyle = 'rgba(0,0,0,.20)'; for (let y = 0; y < 448; y += 4) x.fillRect(0, y, 1024, 1.6);
    for (let k = 0; k < 1024; k += 4) x.fillRect(k, 0, 1.2, 448);
    tex.needsUpdate = true;
  };
  return { group, say, bulbs };
}

function extras(tex, st) {
  const group = new THREE.Group(), pts = [], cols = [], sizes = [], c = new THREE.Color();
  const lamp = (x, y, z, color, size) => { pts.push(x, y, z); c.set(color); cols.push(c.r, c.g, c.b); sizes.push(size); };
  // Strings of bulbs along the back of the stands.
  for (let i = 0; i < st.pts.length; i++) for (const f of [0, 0.5]) { const p = st.pts[i], q = st.pts[Math.min(i + 1, st.pts.length - 1)], o = st.out[i], x = p.x + (q.x - p.x) * f + o.x * (st.back + 0.3), z = p.z + (q.z - p.z) * f + o.z * (st.back + 0.3); lamp(x, st.top + 5.6 - Math.abs(Math.sin(i * 1.05 + f)) * 1.1, z, i % 3 ? '#ffb347' : '#ff7a4a', 4.2); }
  for (const [x, y] of [[-46, 360], [66, 372], [180, 330], [-190, 330]]) { lamp(x, 7, -y, '#a8480f', 30); lamp(x, 8, -y, '#c87a24', 13); }
  lamp(-205, 87, -395, '#ff2a1a', 9); lamp(0, 81, -408, '#ff2a1a', 7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: tex }, uTime: { value: 0 }, uScale: { value: 800 } }, vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float uTime, uScale; void main(){ vC = color * (size > 12.0 ? 0.75 + 0.25 * sin(uTime * 11.0 + position.x) * sin(uTime * 7.3) : 1.3); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(map, gl_PointCoord).a * 2.2, 1.0); }' });
  group.add(new THREE.Points(g, m));
  // Press box, water tower, dugouts and barrels.
  const b = [box(64, 13, 14, 0, 34, 92, '#7c3f26'), box(58, 6, 0.6, 0, 35, 84.8, '#ffdf9a'), box(66, 1.2, 17, 0, 41, 91, '#2f3836')];
  for (let x = -30; x < 31; x += 3) b.push(box(0.5, 12.6, 0.5, x, 34, 84.6, '#5b2d1b'));
  for (const s of [-1, 1]) { const at = (u, v) => [s * (62 + u * 0.72 - v * 0.72), -(6 + u * 0.72 + v * 0.72)]; const [x, z] = at(0, -8); b.push(box(30, 0.6, 9, x, 7, z, '#24413c', s * 0.78), box(30, 6.4, 0.6, x + s * 2.6, 3.6, z + 2.9, '#1b2a27', s * 0.78), box(27, 1, 1.6, x + s * 1.4, 1.6, z + 1.6, '#8a5a2c', s * 0.78)); for (const e of [-14, 0, 14]) b.push(box(0.5, 7, 0.5, x - s * 2.8 + e * 0.71, 3.5, z - 2.9 - e * 0.71 * s, '#e0a92c')); }
  const tower = [tint(new THREE.CylinderGeometry(17, 17, 22, 20).translate(250, 86, -470), '#8d8a7c'), tint(new THREE.ConeGeometry(18.5, 10, 20).translate(250, 102, -470), '#8f3b22'), tint(new THREE.SphereGeometry(17, 18, 8, 0, tau, 1.57, 1.57).scale(1, 0.5, 1).translate(250, 75, -470), '#7a7768')];
  for (const dx of [-12, 12]) for (const dz of [-12, 12]) tower.push(box(1.6, 74, 1.6, 250 + dx, 37, -470 + dz, '#54534e'));
  for (const [x, y] of [[-46, 360], [66, 372], [180, 330], [-190, 330]]) b.push(tint(new THREE.CylinderGeometry(2, 2, 5.4, 12).translate(x, 2.7, -y), '#5a2c18'));
  const mesh = new THREE.Mesh(mergeGeometries([...b, ...tower].map((x) => (x.deleteAttribute('uv'), x))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  group.add(mesh);
  const windows = new THREE.Mesh(new THREE.PlaneGeometry(57, 5.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.6, 0.26), side: THREE.DoubleSide })); windows.position.set(0, 35, 84.3); group.add(windows);
  return { group, points: m };
}

// Moths, because every light at a night game has them.
function moths() {
  const rnd = dice(8), n = 260, pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const [x, y, h] = TOWERS[i % 6]; pos.set([x, h, -y], i * 3); seed.set([rnd(), rnd(), rnd()], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uScale: { value: 800 } }, vertexShader: 'attribute vec3 seed; uniform float uTime, uScale; void main(){ float t = uTime * (0.7 + seed.x); vec3 p = position + vec3(sin(t * 2.1 + seed.y * 50.0), sin(t * 2.9 + seed.z * 50.0) * 0.8, cos(t * 1.7 + seed.x * 50.0)) * (5.0 + seed.y * 15.0); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = max(1.5, 0.8 * uScale / -v.z); gl_Position = projectionMatrix * v; }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0, 0.95, 0.8, 0.75); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

export function buildPark(colors, people, blades) {
  const group = new THREE.Group(), tex = glow(), st = stands(), fans = crowd(st.seats, colors, people), j = junk(), s = sky(), c = city(), board = scoreboard(), ex = extras(tex, st), mo = moths(), sky2 = skyline();
  group.add(s, c, ground(), tufts(blades), bases(), wall(), st.mesh, fans.mesh, j.group, towers(tex), board.group, ex.group, mo, sky2);
  let joy = 0;
  const white = new THREE.Color();
  return {
    group, board, dress: fans.dress, visit: sky2.userData.visit,
    cheer(n) { joy = Math.max(joy, n); },
    update(dt, t, scale) {
      joy = Math.max(0.05, joy - dt * 0.3);
      fans.uniforms.uTime.value = t; fans.uniforms.uJoy.value += (joy - fans.uniforms.uJoy.value) * Math.min(1, dt * 6);
      s.material.uniforms.uTime.value = t; c.material.uniforms.uTime.value = t;
      for (const m of [ex.points, mo.material]) { m.uniforms.uTime.value = t; m.uniforms.uScale.value = scale; }
      j.boom.rotation.y = -0.5 + Math.sin(t * 0.07) * 0.5; j.load.rotation.x = Math.sin(t * 0.9) * 0.06; j.load.rotation.z = Math.cos(t * 0.7) * 0.05; j.load.rotation.y = t * 0.15;
      for (let i = 0; i < 74; i++) { const on = (i + Math.floor(t * 6)) % 3 === 0 ? 3.2 : 0.5; board.bulbs.setColorAt(i, white.setRGB(on, on * 0.7, on * 0.25)); }
      board.bulbs.instanceColor.needsUpdate = true;
    },
  };
}
