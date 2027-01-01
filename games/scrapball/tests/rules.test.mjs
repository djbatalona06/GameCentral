// The rulebook tests. `UPDATE=1 npm test` also rewrites tests/golden.json, a record of five whole games: if a change moves them, the game plays differently.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import * as R from '../src/rules.js';
import { LivePlay } from '../src/live.js';
import { playGame } from './cpu.js';

const STRIKE = { type: 'heat', x: 0, y: 0, time: 0.8, breakX: 0, breakY: 0, loaded: false, wild: false };
const BALL = { ...STRIKE, x: 1.4 };
const take = (s, f) => { const r = R.plate(s, f, { do: 'take' }); R.afterPlay(s, r.events); return r; };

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
  const s = R.newMatch({}), who = R.player('haymakers', 0);
  assert.ok(!R.finishDrill(s, 1, 0, 3), 'only the batting side is in the dugout');
  assert.ok(R.finishDrill(s, 0, 0, 3) && !R.finishDrill(s, 0, 0, 3));
  assert.ok(R.rating(s, 0, who, 'power') > who.power + 0.2);
  for (let i = 0; i < 9; i++) take(s, STRIKE);
  assert.ok(s.phase === R.BREAK && s.half === 1 && R.rating(s, 0, who, 'power') === who.power);
  assert.ok(R.finishDrill(s, 1, 2, 2), 'open again at the break, for the other side');
});
test('calling up a hitter changes the order and nothing else', () => {
  const s = R.newMatch({}), team = s.lineup[0].slice();
  assert.ok(!R.callUp(s, 0, 0) && !R.callUp(s, 1, 4) && !R.callUp(s, 0, 9), 'not whoever is up, not the fielding side');
  assert.ok(R.callUp(s, 0, 4));
  assert.deepEqual(R.upcoming(s, 0), [4, 0, 1, 2, 3, 5, 6, 7, 8]);
  assert.equal(R.batter(s).name, R.clubs.haymakers.lineup[4].name);
  assert.deepEqual([s.lineup[0], s.used[0]], [team, []]);
  take(s, STRIKE); assert.ok(!R.canCallUp(s, 0, 7), 'not in the middle of a count');
  take(s, STRIKE); take(s, STRIKE);
  assert.deepEqual([s.batIndex[0], s.outs], [0, 1]);
  assert.ok(!R.canCallUp(s, 0, 4), 'nobody bats twice in a half that way');
  for (let i = 0; i < 4; i++) take(s, BALL);
  assert.ok(s.bases[0] === 0 && !R.canCallUp(s, 0, 0) && R.canCallUp(s, 0, 8) && R.legal(s), 'not while they are on base');
  while (s.phase !== R.BREAK) take(s, STRIKE);
  R.leaveBreak(s); if (s.phase === R.SIGNS) R.leaveSigns(s, []); while (s.phase !== R.BREAK) take(s, STRIKE);
  assert.ok(R.canCallUp(s, 0, 4) || s.batIndex[0] === 4, 'a new half, a clean slate');
});
test('a chosen starter, shop players and what each player learned all reach the field', () => {
  const skills = Array.from({ length: 15 }, () => [0, 0, 0, 0, 0]); skills[2][0] = 3; skills[13][4] = 5;
  const s = R.newMatch({ starter: 1, nine: [12, 1, 2, 3, 4, 5, 6, 7, 8], skills }), c = R.clubs.grifters;
  assert.equal(R.pitcher(s).name, c.staff[1].name);
  assert.ok(R.rating(s, 1, R.pitcher(s), 'control') > c.staff[1].control + 0.1);
  assert.equal(R.batterAt(s, 1, 0).name, R.shop.players[0].name);
  assert.ok(R.rating(s, 1, R.batterAt(s, 1, 2), 'power') > c.lineup[2].power && R.rating(s, 1, R.batterAt(s, 1, 3), 'power') === c.lineup[3].power);
  assert.equal(R.rating(s, 0, R.batterAt(s, 0, 2), 'power'), R.player('haymakers', 2).power, 'the other side learns nothing');
  assert.ok(R.legal(s) && R.legal(JSON.parse(JSON.stringify(s))));
  const bad = structuredClone(s); bad.order[1] = [0, 0, 1, 2, 3, 4, 5, 6, 7]; assert.ok(!R.legal(bad));
});
test('a match saved by the version before still opens', () => {
  const s = R.newMatch({ seed: 9 }), old = structuredClone(s);
  for (const k of ['skills', 'order', 'batted', 'staff']) delete old[k];
  Object.assign(old, { benched: [false, false], slugs: s.slugs.map((r) => r.slice(0, 9)) });
  assert.ok(!R.legal(old)); assert.deepEqual(R.fill(old), s); assert.ok(R.legal(R.fill(old)));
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
