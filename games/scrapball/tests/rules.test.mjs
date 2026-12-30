// The rulebook tests. `UPDATE=1 npm test` also rewrites tests/golden.json, which the Rust version must match pitch for pitch.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import * as R from '../src/rules.js';
import { LivePlay } from '../src/live.js';

const STRIKE = { type: 'heat', x: 0, y: 0, time: 0.8, breakX: 0, breakY: 0, loaded: false, wild: false };
const BALL = { ...STRIKE, x: 1.4 };
const take = (s, f) => { const r = R.plate(s, f, { do: 'take' }); R.afterPlay(s, r.events); return r; };

// Computer against computer until somebody wins.
function playGame(seed, away, home, log) {
  const s = R.newMatch({ seed, away, home, humans: [false, false] });
  const stats = { pitches: 0, scraps: 0, homers: 0, dirty: 0, longest: 0 };
  for (let guard = 0; s.phase !== R.OVER; guard++) {
    assert.ok(guard < 3000, 'the game ends');
    if (s.phase === R.BREAK) { R.leaveBreak(s); continue; }
    if (s.phase === R.SCRAP) { stats.scraps++; R.finishScrap(s, R.scrapScore([0, 0, 0], R.scrapCpu(s)).winner === 0 ? 0 : 1); continue; }
    const p = R.cpuPitch(s);
    if (p.load) R.loadUp(s);
    const from = R.cpuSteal(s), f = R.deliver(s, p.type, [p.x, p.y], p.error, p.power), out = R.plate(s, f, R.cpuBat(s, f), from);
    let events = out.events;
    if (out.call === 'in_play') {
      const live = new LivePlay(s, out.contact, from);
      while (!live.over) live.step();
      live.close();
      stats.longest = Math.max(stats.longest, live.time);
      events = R.finishLive(s, live);
    }
    stats.pitches++;
    stats.homers += events.some((e) => e.e === 'home_run');
    stats.dirty += events.some((e) => e.e === 'lean' || e.e === 'takeout');
    R.afterPlay(s, events);
    assert.ok(s.outs <= 3 && s.balls < 4 && s.strikes < 3, 'the count is legal');
    log?.push(`${s.rng} ${out.call} ${events.map((e) => e.e).join(',')} ${s.score.join('-')} ${s.bases.join(',')} ${s.outs}`);
  }
  for (const side of [0, 1]) assert.equal(s.line[side].reduce((a, b) => a + b, 0), s.score[side], 'the line score adds up');
  assert.notEqual(s.score[0], s.score[1], 'no ties');
  return { s, ...stats };
}

test('three strikes, four balls', () => {
  const s = R.newMatch({});
  take(s, STRIKE); take(s, STRIKE);
  assert.equal(take(s, STRIKE).events.at(-1).e, 'strikeout');
  assert.equal(s.outs, 1);
  for (let i = 0; i < 4; i++) take(s, BALL);
  assert.deepEqual(s.bases, [1, -1, -1]);
});
test('a walk with the bases full scores one', () => {
  const s = R.newMatch({});
  s.bases = [6, 7, 8]; s.balls = 3;
  take(s, BALL);
  assert.deepEqual([s.score[0], s.bases], [1, [0, 6, 7]]);
});
test('nine strikeouts turn the half over, and the lead ends the game early', () => {
  const s = R.newMatch({ fullScrap: false });
  for (let i = 0; i < 9; i++) take(s, STRIKE);
  assert.deepEqual([s.half, s.outs, s.phase], [1, 0, R.BREAK]);
  s.inning = 3; s.half = 0; s.score = [0, 1]; s.line = [[0, 0, 0], [1, 0]]; s.phase = R.PITCHING;
  for (let i = 0; i < 9; i++) take(s, STRIKE);
  assert.equal(s.phase, R.OVER);
});
test('a perfect swing is always in play', () => {
  for (let i = 0; i < 200; i++) {
    const r = R.plate(R.newMatch({ seed: i * 7919 + 1 }), STRIKE, { do: 'swing', t: 0.1, x: 0.05, y: 0 });
    assert.equal(r.call, 'in_play');
    assert.ok(r.contact.perfect);
  }
});
test('clean games never offer a dirty trick', () => {
  const s = R.newMatch({ fullScrap: false });
  assert.ok(!R.canLoad(s) && !R.canLean(s, { ...STRIKE, x: -1.4 }));
});
test('a scrap always has a winner', () => {
  assert.equal(R.scrapScore([0, 0, 0], [0, 2, 2]).winner, 0);
  assert.equal(R.scrapScore([0, 0], [0, 2]).winner, -1);
  assert.equal(R.scrapScore([0.5, 0.5, 0.5], [0.1, 0.1, 0.1]).winner, 1);
});
test('a game survives being saved half way', () => {
  const s = R.newMatch({ seed: 5 });
  take(s, BALL);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});
test('300 computer games feel like baseball', () => {
  const ids = Object.keys(R.clubs), n = 300;
  let runs = 0, homers = 0, pitches = 0, scraps = 0, hits = 0;
  for (let i = 0; i < n; i++) {
    const g = playGame(i * 7919 + 3, ids[i % 8], ids[(i * 3 + 1) % 8] === ids[i % 8] ? ids[(i + 1) % 8] : ids[(i * 3 + 1) % 8]);
    runs += g.s.score[0] + g.s.score[1]; homers += g.homers; pitches += g.pitches; scraps += g.scraps; hits += g.s.hits[0] + g.s.hits[1];
    assert.ok(g.longest <= 20.1);
  }
  const per = (v) => +(v / n).toFixed(2);
  console.log({ runs: per(runs), hits: per(hits), homers: per(homers), pitches: per(pitches), scraps: per(scraps) });
  assert.ok(per(runs) > 2 && per(runs) < 10 && per(pitches) > 50 && per(pitches) < 130);
});
test('the golden games have not changed', () => {
  const games = [[1, 'haymakers', 'grifters'], [77, 'banditos', 'owls'], [4242, 'jackrabbits', 'comets'], [90210, 'strays', 'snappers'], [31337, 'comets', 'banditos']]
    .map(([seed, away, home]) => { const log = []; playGame(seed, away, home, log); return { seed, away, home, log }; });
  const file = new URL('./golden.json', import.meta.url);
  if (process.env.UPDATE) writeFileSync(file, JSON.stringify(games, null, 1));
  assert.deepEqual(games, JSON.parse(readFileSync(file, 'utf8')));
});
