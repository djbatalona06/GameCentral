// Bush Connect without a browser: the squeezed note survives the trip, and the noticeboard keeps its rules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GET, POST } from '../api/bush.js';
import { pack, unpack } from '../src/note.js';

const PRINT = Array.from({ length: 32 }, (_, i) => (i * 7 % 256).toString(16).padStart(2, '0').toUpperCase()).join(':');
const sdp = (setup) => `v=0\r\na=ice-ufrag:aB3+\r\na=ice-pwd:abcdefghijklmnopqrstuv12\r\na=fingerprint:sha-256 ${PRINT}\r\na=setup:${setup}\r\n`
  + 'a=candidate:1 1 udp 2113937151 192.168.1.20 50000 typ host generation 0\r\n'
  + 'a=candidate:2 1 udp 2113937150 0b1c2d3e-1111-2222-3333-444455556666.local 50001 typ host\r\n'
  + 'a=candidate:3 1 udp 2113937149 fd00::12 50002 typ host\r\na=candidate:4 1 tcp 1518280447 192.168.1.20 9 typ host\r\n';
const offer = pack({ type: 'offer', sdp: sdp('actpass') });
const answer = pack({ type: 'answer', sdp: sdp('active') });

test('a note is small and comes back whole', () => {
  assert.ok(offer.length < 260, `${offer.length} letters`);
  const back = unpack(offer, 'offer').sdp;
  for (const part of [PRINT, 'aB3+', '192.168.1.20 50000', '.local 50001', 'fd00::12 50002', 'actpass']) assert.ok(back.includes(part), part);
  assert.equal(pack(unpack(offer, 'offer')), offer);
});

test('bad notes are refused', () => {
  for (const bad of ['', 'https://example.com', offer.slice(0, 40), offer.replace(/~[^~]*$/, '~')]) {
    assert.throws(() => unpack(bad, 'offer'));
  }
  assert.throws(() => unpack(answer, 'offer'));
  assert.ok(!unpack(offer.replace('192.168.1.20', 'evil\r\na=x'), 'offer').sdp.includes('evil'), 'a made-up address is dropped');
});

const call = async (body, ip = '203.0.113.5') => {
  const r = await POST(new Request('http://x/api/bush', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'x-real-ip': ip } }));
  return { status: r.status, ...(await r.json()) };
};
const near = async (ip) => (await (await GET(new Request('http://x/api/bush', { headers: { 'x-real-ip': ip } }))).json()).games;

test('host, find, join once, hear back', async () => {
  const room = await call({ do: 'host', offer });
  assert.match(room.code, /^[B-Z]{4}$/);
  assert.deepEqual(await near('203.0.113.5'), [room.code]);
  assert.deepEqual(await near('198.51.100.9'), [], 'another house must not see it');
  assert.equal((await call({ do: 'look', code: room.code }, '198.51.100.9')).offer, offer);
  assert.equal((await call({ do: 'wait', code: room.code, key: 'guess' })).status, 403);
  assert.equal((await call({ do: 'wait', code: room.code, key: room.key })).answer, '');
  assert.equal((await call({ do: 'join', code: room.code, answer })).status, 200);
  assert.equal((await call({ do: 'join', code: room.code, answer })).status, 409, 'only one friend');
  assert.equal((await call({ do: 'wait', code: room.code, key: room.key })).answer, answer);
  assert.deepEqual(await near('203.0.113.5'), []);
  const again = await call({ do: 'host', offer, code: room.code, key: room.key });
  assert.equal(again.code, room.code, 'a host can reopen their own code');
  assert.notEqual((await call({ do: 'host', offer, code: room.code, key: 'guess' })).code, room.code);
  assert.equal((await call({ do: 'close', code: room.code, key: room.key })).status, 200);
  assert.equal((await call({ do: 'look', code: room.code })).status, 404);
});

test('junk is turned away', async () => {
  for (const junk of ['{', 'null', '"x"', { do: 'host', offer: '<script>' }, { do: 'host', offer: { a: 1 } }]) assert.equal((await call(junk)).status, 400);
  assert.equal((await call('x'.repeat(3000))).status, 413);
  assert.equal((await call({ do: 'look', code: '../x' })).status, 404);
  assert.equal((await call({ do: 'look', code: ['BBBB'] })).status, 404);
});

test('one house cannot flood the board', async () => {
  for (let i = 0; i < 12; i++) assert.equal((await call({ do: 'host', offer }, '192.0.2.77')).status, 200);
  assert.equal((await call({ do: 'host', offer }, '192.0.2.77')).status, 429);
});
