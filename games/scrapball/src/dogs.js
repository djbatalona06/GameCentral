// The bat dogs. Bowey fetches the bats, Dolly supervises. Each club dresses its own pair.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batShape } from './people.js';

const COATS = { bowey: { coat: '#b9773f', dark: '#6e4223', light: '#ebcfa0' }, dolly: { coat: '#efe3c8', dark: '#5b5a63', light: '#fff6df' } };
const ball = (r, x, y, z, color, sx = 1, sy = 1, sz = 1) => part(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z), color);
const rod = (r0, r1, h, x, y, z, color) => part(new THREE.CylinderGeometry(r1, r0, h, 9).translate(x, y - h / 2, z), color);
function part(geo, color) {
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const make = (...parts) => { const m = new THREE.Mesh(mergeGeometries(parts.flat()), skin); m.castShadow = true; return m; };

export class Dog {
  constructor(name) {
    this.name = name;
    this.root = new THREE.Group(); this.root.scale.setScalar(1.25);
    this.turn = this.face = 0; this.speed = 0; this.stride = 0; this.job = null; this.seat = [0, 0, 0];
    this.bat = new THREE.Mesh(batShape(), new THREE.MeshStandardMaterial({ color: '#d9a65a', roughness: 0.35 }));
    this.bat.rotation.z = Math.PI / 2; this.bat.position.set(1.2, -0.12, 0.72); this.bat.visible = false;
  }
  // Built once for each club colour.
  dress(club) {
    if (this.club === club.color) return;
    this.club = club.color;
    this.root.traverse((m) => { if (m.isMesh && m !== this.bat) m.geometry.dispose(); });
    this.root.clear();
    const { coat, dark, light } = COATS[this.name], bowey = this.name === 'bowey', vest = club.color, trim = '#f0b429';
    this.body = make(ball(0.62, 0, 0, 0, coat, 0.86, 0.9, 1.75), ball(0.5, 0, -0.16, 0.5, light, 0.8, 0.8, 0.9), ball(0.655, 0, 0.04, 0.12, vest, 0.9, 0.92, 1.12), part(new THREE.TorusGeometry(0.56, 0.05, 6, 20).translate(0, 0.02, 0.8), trim), part(new THREE.TorusGeometry(0.57, 0.05, 6, 20).translate(0, 0.02, -0.52), trim), bowey ? [ball(0.3, 0, 0.42, -0.72, dark, 1, 0.5, 1.1)] : [ball(0.2, 0.36, 0.2, -0.78, dark), ball(0.16, -0.36, 0.3, -0.6, dark)]);
    this.head = make(ball(0.5, 0, 0, 0, coat, 1, 0.95, 1), ball(0.27, 0, -0.14, 0.46, light, 1, 0.8, 1.15), ball(0.11, 0, -0.03, 0.76, '#17110d'), [-1, 1].flatMap((s) => [ball(0.09, s * 0.2, 0.12, 0.42, '#17110d'), ball(0.03, s * 0.18, 0.16, 0.5, '#fff'), ball(0.2, s * 0.46, -0.04, -0.06, dark, 0.5, 1.7, 1)]), part(new THREE.SphereGeometry(0.12, 8, 6).scale(0.8, 0.35, 1.3).translate(0, -0.33, 0.6), '#d9566a'),
      bowey ? [part(new THREE.SphereGeometry(0.5, 16, 8, 0, 7, 0, 1.4).translate(0, 0.14, -0.04), vest), part(new THREE.CylinderGeometry(0.42, 0.45, 0.05, 14, 1, false, -1.2, 2.4).translate(0, 0.24, 0.26), trim)] : [ball(0.16, 0.18, 0.5, 0, '#c8362e', 1.2, 0.8, 0.6), ball(0.16, -0.18, 0.5, 0, '#c8362e', 1.2, 0.8, 0.6), ball(0.09, 0, 0.5, 0.04, '#8e201b')]);
    this.head.add(this.bat);
    this.tail = make(rod(0.05, 0.13, 0.8, 0, 0.8, 0, dark)); // it grows upwards from where it joins on
    this.legs = [[-0.32, 0.62], [0.32, 0.62], [-0.34, -0.66], [0.34, -0.66]].map(([x, z]) => { const l = make(rod(0.13, 0.17, 0.95, 0, 0, 0, coat), ball(0.17, 0, -0.95, 0.05, light, 1, 0.7, 1.3)); l.position.set(x, 1.12, z); return l; });
    this.root.add(this.body, this.head, this.tail, ...this.legs);
  }
  sit(x, y, towards) { this.seat = [x, y, towards]; this.root.position.set(x, 0, -y); this.turn = this.face = towards; this.job = null; this.bat.visible = false; }
  // Off to the bat, and home again with it.
  fetch(x, y, then) { this.job = { to: [x, y], wait: 0.45, then, back: false }; }

  update(dt, t, joy) {
    const { root, job } = this;
    if (job && (job.wait -= dt) <= 0) {
      const [x, y] = job.back ? this.seat : job.to, dx = x - root.position.x, dz = -y - root.position.z, d = Math.hypot(dx, dz), go = Math.min(d, dt * (job.back ? 30 : 46));
      if (d > 0.4) { root.position.x += (dx / d) * go; root.position.z += (dz / d) * go; this.face = Math.atan2(dx, dz); this.speed = go / Math.max(dt, 1e-3); this.stride += go; }
      else if (job.back) { this.job = null; this.bat.visible = false; this.face = this.seat[2]; } else { job.back = true; this.bat.visible = true; job.then?.(); }
    } else this.speed *= Math.exp(-dt * 8);
    const turn = Math.atan2(Math.sin(this.face - this.turn), Math.cos(this.face - this.turn));
    root.rotation.y = this.turn += turn * Math.min(1, dt * 10);
    const run = Math.min(1, this.speed / 8), sit = 1 - run, f = this.stride * 0.9, off = this.name === 'dolly' ? 1.7 : 0;
    this.body.position.set(0, 1.35 - sit * 0.26 + Math.abs(Math.sin(f)) * 0.2 * run, 0); this.body.rotation.x = -0.62 * sit + Math.sin(f) * 0.1 * run;
    this.head.position.set(0, 2.15 + sit * 0.22 + Math.abs(Math.sin(f)) * 0.2 * run, 1.02 - sit * 0.42); this.head.rotation.set(Math.sin(t * 2.3 + off) * 0.05, Math.sin(t * 0.7 + off) * 0.4 * sit, Math.sin(t * 1.1 + off) * 0.12 * sit);
    this.tail.position.set(0, 1.45 - sit * 0.85, -0.98); this.tail.rotation.set(-0.9 - sit * 0.3, 0, Math.sin(t * (joy > 0.4 ? 21 : 11) + off) * (0.35 + joy * 0.3));
    this.legs.forEach((l, i) => { const back = i > 1; l.rotation.x = Math.sin(f + (i % 3 ? Math.PI : 0)) * 0.85 * run + (back ? -1.25 * sit : 0); l.position.y = 1.12 - (back ? 0.75 * sit : 0); l.position.z = (back ? -0.66 + 0.1 * sit : 0.62 - 0.12 * sit); });
  }
}
