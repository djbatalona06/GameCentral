// Ten ways to take strike three badly. The rules pick which one, so two linked phones see the same.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batShape } from './people.js';

export const TANTRUMS = ['Snaps it over the knee', 'Beats the plate with it', 'What goes up…', 'Punches the cooler', 'Boots the bat rack', 'Kicks the bucket', 'Stomps the helmet', 'Has a meltdown', 'Tells the ump', 'Kicks dirt at the ump'];

const paint = (geo, color) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
const tube = (r0, r1, h, y, color, sides = 18) => paint(new THREE.CylinderGeometry(r1, r0, h, sides).translate(0, y + h / 2, 0), color);
const bar = (w, h, d, x, y, z, color) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const WOOD = '#d9a65a';
const SHAPES = {
  bat: () => [paint(batShape().clone().translate(0, -1.2, 0), WOOD)],
  handle: () => [tube(0.1, 0.055, 0.12, -0.7, WOOD), tube(0.055, 0.075, 1.2, -0.6, WOOD), tube(0.07, 0.01, 0.35, 0.6, '#f3d9a4', 5)],
  barrel: () => [tube(0.01, 0.09, 0.3, -0.9, '#f3d9a4', 5), tube(0.09, 0.155, 1.3, -0.6, WOOD), tube(0.155, 0.1, 0.18, 0.7, WOOD)],
  ball: () => [paint(new THREE.SphereGeometry(0.2, 12, 8), '#fffaf0')],
  helmet: () => [paint(new THREE.SphereGeometry(0.85, 18, 9, 0, 7, 0, 1.6), '#fff'), paint(new THREE.CylinderGeometry(0.72, 0.78, 0.08, 16, 1, false, -1.2, 2.4).translate(0, 0.1, 0.36), '#ddd')],
  bucket: () => [tube(0.75, 0.95, 1.7, 0, '#9fb0b3'), tube(0.97, 0.97, 0.12, 1.62, '#5d6b6e'), paint(new THREE.SphereGeometry(0.86, 14, 6, 0, 7, 0, 1.4).scale(1, 0.4, 1).translate(0, 1.6, 0), '#fffaf0')],
  cooler: () => [tube(1.05, 1.15, 2.9, 1.4, '#e8702a'), tube(1.2, 1.1, 0.4, 4.3, '#f7ead0'), bar(0.3, 0.25, 0.5, 0, 1.9, 1.2, '#f7ead0'), bar(2.8, 0.25, 2.2, 0, 1.3, 0, '#5b4630'), ...[[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]].map(([x, z]) => bar(0.2, 1.3, 0.2, x, 0.65, z, '#5b4630'))],
  rack: () => [bar(4.6, 0.3, 1.3, 0, 0.15, 0, '#24413c'), bar(4.6, 0.25, 0.4, 0, 2.4, 0, '#24413c'), bar(0.3, 3.2, 0.5, -2.2, 1.6, 0, '#24413c'), bar(0.3, 3.2, 0.5, 2.2, 1.6, 0, '#24413c'), ...[-1.6, -0.8, 0, 0.8, 1.6].map((x) => paint(batShape().clone().translate(x, 0.65, 0.1), x % 1.6 ? '#8a5a2c' : WOOD))],
};

// Loose things: thrown, kicked, dropped, and left where they land.
export class Props {
  constructor(scene) { this.group = new THREE.Group(); this.list = []; this.made = {}; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }); scene.add(this.group); }
  add(kind, x, y, z, color) {
    const m = new THREE.Mesh(this.made[kind] ??= mergeGeometries(SHAPES[kind]()), color ? new THREE.MeshStandardMaterial({ vertexColors: true, color, roughness: 0.4 }) : this.mat);
    m.position.set(x, y, z); m.castShadow = true; this.group.add(m); this.list.push(m);
    return m;
  }
  fling(m, vx, vy, vz, spin = 9) { m.v = new THREE.Vector3(vx, vy, vz); m.spin = spin; return m; }
  topple(m, way = 1) { m.tip = way; }
  update(dt) {
    for (const m of this.list) {
      if (m.tip) m.rotation.z += (-1.5 * m.tip - m.rotation.z) * Math.min(1, dt * 7);
      if (!m.v) continue;
      m.v.y -= 32 * dt; m.position.addScaledVector(m.v, dt); m.rotation.z += m.spin * dt; m.rotation.x += m.spin * 0.3 * dt;
      if (m.position.y < 0.2 && m.v.y < 0) { m.position.y = 0.2; if (m.v.y > -9) { m.v = null; m.rotation.z = Math.PI / 2; } else { m.v.multiplyScalar(0.45); m.v.y *= -0.8; m.spin *= 0.5; } }
    }
  }
  clear() { this.group.clear(); this.list = []; }
}

export async function tantrum(game, which, p, side) {
  const { sound, fx, props, view, ump, hud } = game, calm = game.settings.calm, inside = which > 2 && which < 6, s = side ? 1 : -1;
  let hurry = false;
  const nap = async (sec) => { if (hurry || calm) return; const end = game.time + sec, from = game.time; game.skip = false; await game.until(() => game.time >= end || (game.skip && game.time > from + 0.15)); hurry = game.skip; };
  const pose = (name, sec) => { p.stop(); p.base = name; return nap(sec); };
  const noise = (...a) => { if (!calm && !hurry) sound.play(...a); };
  const front = (d) => [p.at.x + Math.sin(p.turn) * d, p.at.z + Math.cos(p.turn) * d];
  const puff = (d, size = 0.7) => { const [x, z] = front(d); fx.burst('dust', x, 0.4, z, { scale: size * 0.4 }); };
  const rnd = (n) => (Math.random() - 0.5) * n;
  const snap = () => { noise('crack', 1, 1.2); const [x, z] = front(1.2); p.bat.visible = false; fx.burst('spark', x, 3.4, z, { scale: 0.8, color: '#f3d9a4' }); props.fling(props.add('handle', x, 3.4, z), rnd(8) - 6, 13, rnd(8), 13); props.fling(props.add('barrel', x, 3.4, z), rnd(8) + 7, 16, rnd(8), 11); };
  const stamp = async (n) => { for (let i = 0; i < n; i++) { await pose('rageStomp', 0.15); p.base = 'rageSulk'; noise('thump', 0.7); puff(0.8, 0.5); await nap(0.15); } };
  const shout = () => { game.words = { p, till: game.time + 0.9 }; noise('off', 0.7, 0.8); };
  const tossed = async () => { ump.stop(); ump.base = 'eject'; noise('stamp'); hud.call('You’re gone', '', '#b43c22'); await pose('rageStomp', 0.7); await pose('rageSulk', 0.3); };

  await game.cut(() => {
    if (inside) {
      game.show([p]);
      p.at.set(s * 49, 0, -11); p.facing(s * 61, 5); p.snap(); // running at the dugout
    } else {
      game.show([p, ump]);
      p.facing(p.at.x + (which > 7 ? -p.at.x * 2 : 3), which > 7 ? 1 : 12); p.snap();
      ump.base = 'idle'; ump.place(-Math.sign(p.at.x) * (which > 7 ? 1.2 : 4.6), which > 7 ? 0 : -7); ump.facing(p.at.x, 0); ump.snap();
    }
    const [x, z] = inside ? [s * 57, -1] : which > 7 ? [0, 0] : [p.at.x, p.at.z], from = inside ? [x - s * 21, 6.5, z - 15] : [x + 8, 6.4, z - 19];
    p.bat.visible = !inside; hud.hideCard(); hud.tools(false);
    game.camera = () => view.go(from, [x, inside ? 3.4 : 4.6, z], inside ? 34 : 32, game.camAge < 0.05 ? 0 : 3);
    view.light(x, z, 26);
  });
  game.shot = 'tantrum'; game.settled = false;
  hud.booth(`${TANTRUMS[which]}.`);
  await nap(0.3);

  const charge = async (x, y) => { const [a, b] = [p.at.x, -p.at.z], from = game.time; game.free = (dt) => { const k = Math.min(1, (game.time - from) / 0.7); p.run(a + (x - a) * k, b + (y - b) * k, dt); }; await nap(0.72); game.free = null; p.speed = 0; };
  const act = [
    async () => { await pose('rageLift', 0.5); await pose('rageKnee', 0.28); snap(); await pose('rageYell', 0.6); await stamp(3); },
    async () => { for (let i = 0; i < 3; i++) { await pose('rageLift', 0.24); await pose('slammed', 0.1); noise('thump', 1, 0.8); puff(2.2); view.shake(0.3); await nap(0.16); } snap(); await pose('rageYell', 0.5); await stamp(2); },
    async () => {
      await pose('rageLift', 0.4); p.bat.visible = false; const b = props.fling(props.add('bat', p.at.x, 7, p.at.z), 0, 26, 0, 17); noise('whoosh');
      await pose('cheer', 0.7); await pose('rageSulk', 0.5);
      if (!calm) await game.until(() => b.position.y < 8.4 || hurry || !b.v);
      noise('crack', 1, 0.7); fx.burst('spark', p.at.x, 8, p.at.z, { scale: 1 }); props.fling(b, 7, 6, 3, 12); await pose('rageDownA', 0.15); noise('thump'); puff(0.5, 1); view.shake(0.6); await nap(0.9);
    },
    async () => {
      const c = props.add('cooler', s * 60, 0, 0); await charge(s * 57.4, 0); p.facing(s * 60, 0);
      const wet = (n) => { for (let i = 0; i < n; i++) fx.burst('sweat', s * 59, 3 + Math.random(), 0, { scale: 0.8 }); };
      for (let i = 0; i < 4; i++) { p.play(i % 2 ? 'jabLeft' : 'jab', { then: 'guard' }); await nap(0.1); noise('punch'); wet(1); c.rotation.z = -s * 0.12; await nap(0.17); c.rotation.z = 0; }
      await pose('rageKick', 0.12); noise('punch', 1, 0.8); props.topple(c, s); wet(4); view.shake(0.5); await nap(0.3); await stamp(2);
    },
    async () => {
      const r = props.add('rack', s * 60.5, 0, 0); r.rotation.y = Math.PI / 2; await charge(s * 57.6, 0); p.facing(s * 60, 0);
      for (let i = 0; i < 2; i++) { await pose('rageKick', 0.12); noise('thump'); view.shake(0.2); await nap(0.12); await pose('rageYell', 0.28); }
      await pose('rageKick', 0.1); noise('crack'); r.visible = false; for (let i = 0; i < 6; i++) props.fling(props.add('bat', s * 60, 2, (i - 3) * 0.6), s * (3 + i * 2), 9 + rnd(8), rnd(16), 6 + i); fx.burst('dust', s * 60, 1, 0, { scale: 1.2 }); view.shake(0.6);
      await nap(0.5); await pose('rageSulk', 0.7);
    },
    async () => {
      const b = props.add('bucket', s * 60, 0, 0); await charge(s * 57.8, 0); p.facing(s * 60, 0);
      await pose('rageKick', 0.1); noise('punch'); props.fling(b, s * 20, 15, -6, -8 * s); for (let i = 0; i < 12; i++) props.fling(props.add('ball', s * 60, 1.5, 0), s * (rnd(22) - 2), 10 + Math.random() * 14, rnd(24), 4);
      await pose('rageYell', 0.6); p.base = 'slide'; noise('skid'); await nap(0.35); noise('ouch'); puff(0.5, 1.2); await pose('rageDownA', 1);
    },
    async () => {
      const [x, z] = front(2.2), hat = props.add('helmet', x, 0.1, z, p.kit.cap); p.bat.visible = false;
      await pose('slammed', 0.3); noise('thump'); await pose('rageYell', 0.4); const [a, b] = front(1.5); p.at.x = a; p.at.z = b;
      for (let i = 0; i < 5; i++) { await pose('rageStomp', 0.16); p.base = 'rageSulk'; noise('thump'); hat.scale.y = Math.max(0.12, 0.85 - i * 0.18); puff(0.8, 0.5); view.shake(0.15); await nap(0.14); }
    },
    async () => { p.bat.visible = false; await pose('rageDownA', 0.3); noise('thump'); puff(0.4, 1); shout(); for (let i = 0; i < 9; i++) { await pose(i % 2 ? 'rageDownA' : 'rageDownB', 0.22); puff(1.6, 0.35); if (i % 3 === 0) noise('thump', 0.7); if (i === 5) shout(); } },
    async () => { p.bat.visible = false; for (let i = 0; i < 5; i++) { if (i % 2 === 0) shout(); if (i === 2) { ump.base = 'rageSulk'; } await pose(i % 2 ? 'rageYell' : 'ragePoint', 0.36); } await tossed(); },
    async () => { p.bat.visible = false; for (let i = 0; i < 3; i++) { await pose('rageKick', 0.1); noise('skid', 0.7); for (const d of [2, 3, 4]) puff(d, 0.7); ump.base = i % 2 ? 'rageStomp' : 'rageSulk'; await nap(0.2); await pose('rageYell', 0.28); } shout(); await tossed(); },
  ][which];
  await act();
  if (calm) await game.beat(1.4); else await nap(0.45);
  game.words = null; game.free = null;
}
