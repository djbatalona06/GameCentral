// The rulebook tests. `UPDATE=1 npm test` also rewrites tests/golden.json, a record of five whole games: if a change moves them, the game plays differently.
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
test('the bench: anyone who comes out stays out', () => {
  const s = R.newMatch({});
  assert.ok(!R.sub(s, 0, 4, 9), 'only the batter or a runner');
  assert.ok(R.sub(s, 0, 0, 9) && R.batter(s).name === R.clubs.haymakers.bench[0].name);
  assert.ok(!R.sub(s, 0, 0, 9) && !R.canSub(s, 0, 0, 0) && R.legal(s));
  const ss = R.slotAt(s, 1, 5);
  assert.ok(R.sub(s, 1, ss, 11) && R.fielder(s, 1, 5).name === R.clubs.grifters.bench[2].name && s.selected === 5);
});
test('dugout stars lift the bats once, until that side has batted', () => {
  const s = R.newMatch({}), who = R.player('grifters', 0);
  assert.ok(!R.finishDrill(s, 1, 0, 3), 'not while playing');
  s.benched[1] = true;
  assert.ok(R.finishDrill(s, 1, 0, 3) && !R.finishDrill(s, 1, 0, 3));
  assert.equal(R.rating(s, 1, who, 'power'), who.power, 'not while fielding');
  for (let i = 0; i < 9; i++) take(s, STRIKE);
  assert.ok(R.rating(s, 1, who, 'power') > who.power + 0.2 && !s.benched[1]);
});
test('sign lift: the right signs give away the first pitch', () => {
  const s = R.newMatch({}); s.phase = R.BREAK; s.half = 1;
  R.leaveBreak(s);
  assert.equal(s.phase, R.SIGNS);
  const signs = R.signSequence(s);
  assert.ok(signs.length >= 3 && signs.length <= 5);
  const wrong = structuredClone(s); R.leaveSigns(wrong, signs.slice(1)); assert.equal(wrong.signReward, false);
  R.leaveSigns(s, signs);
  assert.ok(s.signReward && s.phase === R.BATTING);
  take(s, BALL); assert.equal(s.signReward, false);
});
test('practice never ends', () => {
  let s = R.practice(R.newMatch({}), 0);
  for (let i = 0; i < 40; i++) { take(s, STRIKE); s = R.practice(s, 0); assert.ok(s.phase === R.PITCHING && s.outs === 0 && R.legal(s)); }
});
test('made-up games from a file or another phone are refused', () => {
  const s = R.newMatch({});
  assert.ok(R.legal(s) && R.legal(JSON.parse(JSON.stringify(s))));
  for (const bad of [null, {}, { ...s, v: 1 }, { ...s, clubs: ['owls', '__proto__'] }, { ...s, score: [3, 0] }, { ...s, bases: [9, -1, -1] }, { ...s, highlights: ['<img>'] }, { ...s, outs: 0.5 }, { ...s, lineup: [[1, 1, 2, 3, 4, 5, 6, 7, 8], s.lineup[1]] }, { ...s, batIndex: [0, 12] }]) assert.equal(R.legal(bad), false);
});
test('two phones playing one ball agree to the last inch', () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = R.newMatch({ seed: seed * 991, humans: [true, true] }), c = { speed: 70 + (seed % 40), launch: seed % 35, spray: (seed * 7) % 80 - 40, hard: false };
    const a = new LivePlay(s, c), b = new LivePlay(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(c))), log = [];
    while (!a.over) { if (a.stepNo % 40 === 7) { a.steer = [0.5, -0.25]; log.push([a.stepNo, [0.5, -0.25]]); } a.step(); }
    while (!b.over) { if (log[0]?.[0] === b.stepNo) b.steer = log.shift()[1]; b.step(); }
    assert.deepEqual([a.ball, a.outs, a.finalBases(), a.rng.state], [b.ball, b.outs, b.finalBases(), b.rng.state]);
  }
});
