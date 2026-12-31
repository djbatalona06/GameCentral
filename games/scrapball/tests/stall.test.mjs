// When our own phone freezes for a moment, that is not the other phone going quiet: the link must stay up.
import assert from 'node:assert/strict';
import test from 'node:test';

const thing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'hidden' ? false : thing), apply: () => thing, set: () => true }); // stands in for the web page
let peer, now = 0, beat;
Object.assign(globalThis, {
  document: thing, location: { search: '?join=ABCD', pathname: '/' }, history: { replaceState() {} },
  fetch: async () => ({ ok: true, json: async () => ({ offer: 'x' }) }),
  RTCPeerConnection: class { constructor() { peer = this; } close() {} },
});
performance.now = () => now;
globalThis.setInterval = (fn) => { beat = fn; return 0; };
const { bush } = await import('../src/bush.js');

test('a frozen phone does not blame the other one, but real silence still ends the link', async () => {
  let lost = 0; const channel = { readyState: 'open', send() {} };
  bush.onclose = () => lost++;
  bush.show(); while (!peer) await new Promise((ok) => setImmediate(ok));
  peer.ondatachannel({ channel }); channel.onopen();
  const wait = (ms) => { now += ms; beat(); };
  wait(1000); channel.onmessage({ data: '~' });
  wait(9000); assert.equal(lost, 0, 'we froze for nine seconds'); // the other phone's messages are still in the queue behind this
  channel.onmessage({ data: '~' });
  for (let i = 0; i < 6; i++) wait(1000);
  assert.equal(lost, 0); wait(1000); wait(1000);
  assert.equal(lost, 1, 'eight quiet seconds while we were awake');
});
