// The famous shapes behind the fence. Every club comes from a real city, so the view changes with the home team.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CITIES = { home: 'HOME CLUB', scrap: 'SCRAP YARD', new_york: 'NEW YORK', chicago: 'CHICAGO', san_francisco: 'SAN FRANCISCO', tokyo: 'TOKYO', london: 'LONDON' };
const STONE = '#6f6a5c', DARK = '#2a3238', GOLD = '#c98f2e', LAMP = '#ffd27a';

// Every part says its colour and how much of it is covered in lit windows.
function part(geo, color, lit = 0) {
  geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv');
  const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, lit], i * 4);
  geo.setAttribute('paint', new THREE.BufferAttribute(a, 4));
  return geo;
}
const box = (w, h, d, x, y, color, lit = 0, turn = 0) => part(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y + (turn ? 0 : h / 2), 0), color, lit);
const cone = (r0, r1, h, x, y, color, lit = 0, sides = 4) => part(new THREE.CylinderGeometry(r1, r0, h, sides).rotateY(Math.PI / 4).translate(x, y + h / 2, 0), color, lit);
const hoop = (r, tube, x, y, color) => part(new THREE.TorusGeometry(r, tube, 5, 48).translate(x, y, 0), color);
const stick = (x0, y0, x1, y1, w, color, z = 0) => part(new THREE.BoxGeometry(w, Math.hypot(x1 - x0, y1 - y0), w).rotateZ(-Math.atan2(x1 - x0, y1 - y0)).translate((x0 + x1) / 2, (y0 + y1) / 2, z), color);
const wheel = (r, y, color) => [hoop(r, 2.4, 0, y, color), hoop(r * 0.93, 1.2, 0, y, color), ...Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; return [stick(0, y, x, y + z, 0.8, color), part(new THREE.SphereGeometry(4.5, 8, 6).translate(x * 1.05, y + z * 1.05, 0), LAMP)]; }).flat(), stick(0, y, -r * 0.5, 0, 4, color, 6), stick(0, y, r * 0.5, 0, 4, color, 6)];

// Each landmark: where it stands (angle from dead centre, distance) and what it is made of.
const PLACES = {
  new_york: () => [
    [-0.34, 880, [box(84, 90, 60, 0, 0, STONE, 1), box(64, 90, 50, 0, 90, STONE, 1), box(46, 130, 40, 0, 180, STONE, 1), box(30, 34, 28, 0, 310, '#8a7f66', 1), cone(14, 5, 26, 0, 344, '#a8c6d8'), box(2.5, 52, 2.5, 0, 370, LAMP)]],
    [0.3, 900, [box(60, 210, 50, 0, 0, '#5c6066', 1), box(40, 50, 36, 0, 210, '#7f8890', 1), cone(27, 18, 22, 0, 260, '#b8c2c8'), cone(19, 11, 22, 0, 282, '#c4cdd2'), cone(12, 5, 22, 0, 304, '#d0d8dc'), box(2, 58, 2, 0, 326, '#e6edf0')]],
    [0.62, 760, [box(70, 34, 60, 0, 0, STONE), cone(36, 24, 46, 0, 34, '#7d7663'), cone(21, 11, 92, 0, 80, '#4f9a86', 0, 10), part(new THREE.SphereGeometry(9, 12, 8).translate(0, 180, 0), '#5fae98'), ...[-3, -2, -1, 0, 1, 2, 3].map((i) => stick(i * 2, 184, i * 5.4, 201 - Math.abs(i) * 1.6, 1.8, '#5fae98')), stick(8, 158, 25, 208, 6, '#4f9a86'), part(new THREE.SphereGeometry(6, 10, 8).scale(1, 1.6, 1).translate(26, 216, 0), LAMP), box(16, 24, 8, -14, 124, '#4f9a86')]],
  ],
  chicago: () => [
    [-0.3, 890, [box(84, 170, 60, 0, 0, '#23292e', 1), box(84 * 0.67, 90, 52, -14, 170, '#23292e', 1), box(84 * 0.34, 90, 44, 0, 260, '#23292e', 1), box(3, 70, 3, -8, 350, '#e8eef0'), box(3, 70, 3, 8, 350, '#e8eef0')]],
    [0.32, 900, [cone(58, 34, 300, 0, 0, '#1f2529', 1), ...[0, 1, 2, 3].flatMap((i) => { const w = (k) => (58 - (24 * k) / 4) * 0.72; return [stick(-w(i), i * 75, w(i + 1), (i + 1) * 75, 3, '#4c565c', 36), stick(w(i), i * 75, -w(i + 1), (i + 1) * 75, 3, '#4c565c', 36)]; }), box(3, 76, 3, -9, 300, '#ff6a4a'), box(3, 76, 3, 9, 300, '#ff6a4a')]],
    [0.66, 720, wheel(62, 74, '#7fb2c4')],
  ],
  london: () => [
    [-0.36, 760, [box(30, 176, 30, 0, 0, '#a8843e', 1), box(36, 40, 36, 0, 176, '#c39a48'), part(new THREE.CircleGeometry(14, 28).translate(0, 197, 18.6), '#fff3cf'), stick(0, 197, 0, 208, 1.6, '#201810', 19), stick(0, 197, 7, 192, 1.8, '#201810', 19), cone(27, 5, 56, 0, 216, '#3b4a45'), box(1.6, 22, 1.6, 0, 270, GOLD), box(150, 58, 30, 96, 0, '#8d7136', 1)]],
    [0.28, 820, wheel(94, 106, '#a9c4e6')],
    [0.66, 740, [...[-62, 62].flatMap((x) => [box(30, 118, 30, x, 0, '#8d8672', 1), cone(21, 2, 40, x, 118, '#5d7f92'), ...[-13, 13].map((d) => cone(4, 0.5, 26, x + d, 118, '#5d7f92'))]), box(124, 5, 10, 0, 98, '#7fb0c9'), box(124, 5, 10, 0, 88, '#7fb0c9'), box(300, 7, 20, 0, 30, '#5b7f92'), ...[-1, 1].flatMap((s) => [0, 1, 2, 3, 4].map((i) => stick(s * (62 + i * 17), 108 - Math.sqrt(i) * 34, s * (79 + i * 17), 108 - Math.sqrt(i + 1) * 34, 3, '#7fb0c9')))]],
  ],
  san_francisco: () => [
    [-0.36, 900, [...[-130, 130].flatMap((x) => [box(9, 230, 12, x - 12, 0, '#c4492c'), box(9, 230, 12, x + 12, 0, '#c4492c'), ...[60, 120, 176, 220].map((y) => box(32, 9, 10, x, y, '#c4492c'))]), box(620, 9, 24, 0, 56, '#a63c24'), ...Array.from({ length: 32 }, (_, i) => { const y = (x) => (Math.abs(x) < 130 ? 70 + (x / 130) ** 2 * 156 : 226 - ((Math.abs(x) - 130) / 180) * 160), a = -310 + i * 19.4, b = a + 19.4; return [stick(a, y(a), b, y(b), 3.4, '#d5563a'), stick(a, 60, a, y(a), 0.9, '#d5563a')]; }).flat()]],
    [0.3, 880, [cone(48, 1.5, 330, 0, 0, '#aeb3ac', 1), box(5, 70, 5, -13, 210, '#c2c6bf'), box(5, 70, 5, 13, 210, '#c2c6bf'), box(2, 14, 2, 0, 328, LAMP)]],
  ],
  tokyo: () => [
    [-0.3, 860, [...[[-1, 1], [1, 1]].flatMap(([s]) => [0, 1, 2, 3, 4, 5].map((i) => { const w = (k) => 52 * (1 - k / 6.4) ** 1.7 + 3; return stick(s * w(i), i * 46, s * w(i + 1), (i + 1) * 46, 6, i % 2 ? '#fff0e2' : '#e2562f'); })), ...[1, 2, 3, 4].flatMap((i) => { const w = (k) => 52 * (1 - k / 6.4) ** 1.7 + 3; return [stick(-w(i), i * 46, w(i + 0.6), (i + 0.6) * 46, 2.4, '#e2562f'), stick(w(i), i * 46, -w(i + 0.6), (i + 0.6) * 46, 2.4, '#e2562f')]; }), box(58, 18, 34, 0, 116, '#fff0e2', 1), box(22, 12, 18, 0, 208, '#fff0e2', 1), box(4, 66, 4, 0, 276, '#e2562f')]],
    [0.3, 700, [0, 1, 2, 3, 4].flatMap((i) => { const w = 46 - i * 6, y = i * 31; return [box(w, 24, w, 0, y, '#7c2f22', 1), cone(w * 1.12, w * 0.52, 9, 0, y + 22, '#2e3a3a')]; }).concat(box(3, 44, 3, 0, 152, GOLD))],
    [0.02, 1450, [cone(560, 120, 300, 0, 0, '#1a2632', 0, 28), cone(120, 52, 74, 0, 300, '#8fa3b2', 0, 28)]],
  ],
  scrap: () => [
    [-0.36, 820, [-46, 0, 46].flatMap((x, i) => [cone(15, 10, 220 + i * 24, x, 0, '#5a3a2c', 0, 12), cone(11.5, 11.5, 12, x, 196 + i * 24, '#b8452c', 0, 12), box(3, 3, 3, x, 222 + i * 24, '#ff5a3a')]).concat(box(190, 60, 60, 0, 0, '#3a2a22', 1))],
    [0.36, 800, [cone(150, 26, 96, 0, 0, '#33261f', 0, 9), cone(110, 14, 70, 150, 0, '#2b211c', 0, 8), stick(-90, 0, -90, 170, 9, '#c98f2e'), stick(-120, 166, 60, 178, 7, '#c98f2e'), stick(44, 176, 44, 116, 1.6, DARK), box(24, 20, 20, 44, 98, '#7d2c19')]],
  ],
};

export function skyline() {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    fog: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 paint; varying vec4 vC; varying vec3 vP, vN; void main(){ vC = paint; vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec4 vC; varying vec3 vP, vN; float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ float up = clamp(vP.y / 330.0, 0.0, 1.0), haze = exp(-vP.y / 60.0);
        vec3 c = vC.rgb * (0.34 + 0.26 * abs(vN.z) + 0.2 * (1.0 - up)) + vec3(0.13, 0.065, 0.04) * haze * 0.6;
        vec2 g = vec2((vP.x + vP.z) / 5.0, vP.y / 7.0), id = floor(g), f = fract(g);
        float on = vC.a * step(0.62, hash(id)) * step(0.22, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75) * step(abs(vN.y), 0.5), near = 1.0 - smoothstep(0.35, 1.1, fwidth(g.y));
        c += vec3(1.0, 0.7, 0.36) * mix(0.07 * vC.a, on * 0.62, near);
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  mesh.frustumCulled = false;
  let now = '';
  mesh.userData.visit = (city) => {
    if (city === now || !PLACES[city]) return;
    now = city; mesh.geometry.dispose();
    mesh.geometry = mergeGeometries(PLACES[city]().flatMap(([a, r, parts]) => { const m = new THREE.Matrix4().makeRotationY(-a).setPosition(Math.sin(a) * r, -4, -Math.cos(a) * r); return parts.map((g) => g.applyMatrix4(m)); }));
  };
  return mesh;
}
