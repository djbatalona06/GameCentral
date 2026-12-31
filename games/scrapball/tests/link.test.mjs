// A slow phone and a quick phone play the same ball. However far behind the slow one is, both must see the same ending.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as R from '../src/rules.js';
import { LivePlay } from '../src/live.js';

const thing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : thing), apply: () => thing, set: () => true }); // stands in for the web page
globalThis.document = thing;
const { Link } = await import('../src/link.js'), { bush } = await import('../src/bush.js');

test('a slow phone sees every play through to the end', () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = R.newMatch({ seed: seed * 991, humans: [true, true] }), c = { speed: 70 + (seed % 40), launch: seed % 35, spray: (seed * 7) % 80 - 40, hard: false }, twin = (o) => JSON.parse(JSON.stringify(o));
    const obey = (L, side, [what, a, b]) => { if (what === 'steer') L.steer = [a, b]; };
    const side = (host) => { const st = twin(s), game = { me: host ? 0 : 1, s: st, L: new LivePlay(st, twin(c)), obey }; game.link = new Link(game, host); return game; };
    const quick = side(true), slow = side(false);
    bush.send = (text) => slow.link.hear(text);
    while (!quick.L.over) {
      if (quick.L.stepNo % 40 === 7) quick.link.tap('steer', 0.5, -0.25);
      quick.L.step(); quick.link.after(quick.L);
      if (quick.L.stepNo % 3 === 0 && slow.link.ready(slow.L)) { slow.link.before(slow.L); slow.L.step(); }
    }
    assert.ok(!slow.L.over, 'the slow phone is still watching');
    slow.link.catchUp(slow.L);
    for (const g of [quick, slow]) { g.L.close(); R.finishLive(g.s, g.L); }
    assert.deepEqual(slow.s, quick.s);
  }
});
