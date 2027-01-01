// Every seat must show the strike zone big enough to aim at, clear of the thumbs, with the pitcher's hand in the picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CAMS, aim, seat, seats } from '../src/cameras.js';

const SCREENS = [[844, 390], [667, 375], [1280, 720], [1024, 768]], ZONE = [[-1.15, 2.15], [1.15, 2.15], [1.15, 4.95], [-1.15, 4.95]];
test('the zone and the pitch can be read from every camera', () => {
  const rows = [];
  for (const job of ['bat', 'pitch']) for (const id of seats(job)) for (const [w, h] of SCREENS) for (const side of [-1, 1]) {
    const [at, look, fov] = aim(CAMS[id], side, h < 500), cam = new THREE.PerspectiveCamera(2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.6 / (w / h))) * 180 / Math.PI, w / h, 0.5, 4000);
    cam.position.set(...at); cam.lookAt(...look); cam.updateMatrixWorld();
    const px = (x, y, z) => { const p = new THREE.Vector3(x, y, z).project(cam); return [(p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h, p.z]; };
    const q = ZONE.map(([x, y]) => px(x, y, 0)), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), wide = Math.max(...xs) - Math.min(...xs), tall = Math.max(...ys) - Math.min(...ys), say = `${job} ${id} ${w}x${h} side ${side}: zone ${wide | 0}x${tall | 0} at ${Math.min(...xs) | 0},${Math.min(...ys) | 0}`;
    rows.push(say);
    assert.ok(wide >= 38 && tall >= 38, `${say} is too small`);
    assert.ok(Math.min(...xs) > w * 0.2 && Math.max(...xs) < w * 0.72 && Math.min(...ys) > 20 && Math.max(...ys) < h - 38, `${say} is out of place`);
    const [x, y, z] = px(-1.2, 7.4, -55.5);
    assert.ok(x > 0 && x < w && y > 0 && y < h && z < 1, `${say}: the pitcher's hand is out of the picture (${x | 0},${y | 0})`);
  }
  if (process.env.SHOW) console.log(rows.join('\n'));
});
test('five base cameras for both jobs, two extra for each, and a wrong name still gives a camera', () => {
  assert.equal(seats('bat').length, 7); assert.equal(seats('pitch').length, 7);
  assert.equal(seat('center', 'bat'), CAMS.zone); assert.equal(seat('nonsense', 'pitch'), CAMS.behind);
});
