// Careers: the calendar is fair, each game counts once, and damaged backups are turned away.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as C from '../src/season.js';
import * as R from '../src/rules.js';

const begin = (seed, club, full = true, level = 1) => C.start({ seed, club, full, level });
// A finished match with this score, as if it had been played.
function result(c, us, them, homers = 0) {
  const m = C.nextMatch(c, 5);
  Object.assign(m, { phase: R.OVER, score: [them, us], line: [[them], [us]] });
  m.slugs[1][3] = homers; m.ks[1][0] = 2;
  return m;
}
const playYear = (c, dice, luck = 0.6) => { while (!C.over(c)) { const won = dice.chance(luck); assert.ok(C.record(c, result(c, won ? 5 : 1, won ? 2 : 4, 1))); } };

test('every club meets every other club twice, and each year has its own order', () => {
  for (const id in R.clubs) { const games = C.schedule(begin(id.length * 77, id)); assert.equal(games.length, 14); for (const foe in R.clubs) assert.equal(games.filter((g) => g === foe).length, foe === id ? 0 : 2); }
  const c = begin(1, 'strays'), first = C.schedule(c);
  for (const r of C.rounds(c)) assert.deepEqual(r.flat().sort(), Object.keys(R.clubs).sort());
  c.year = 2;
  assert.notDeepEqual(first, C.schedule(c));
});
test('points go in the meter, and a game never counts twice', () => {
  assert.deepEqual([C.points(true, 4, 2), C.points(false, 0, 0), C.points(true, 30, 0)], [190, 25, 200]);
  const c = begin(4, 'banditos'), m = result(c, 6, 2, 3), got = C.record(c, m);
  assert.equal(c.progress, got.gained);
  assert.equal(C.record(c, m), null);
  const wrong = result(c, 3, 1); wrong.career++;
  assert.equal(C.record(c, wrong), null);
  assert.equal(c.played, 1);
  assert.equal(c.table.reduce((n, row) => n + row[C.WON], 0), 4);
});
test('XP is spent on one person at a time, on what they do, and shows up in the next game', () => {
  const c = begin(4, 'jackrabbits'), dh = R.clubs.jackrabbits.lineup.findIndex((p) => p.pos === 'DH');
  assert.ok(!C.train(c, 6, 0), 'no XP yet');
  c.progress = 1000;
  assert.deepEqual([C.tracks(c, 12), C.tracks(c, dh), C.tracks(c, dh ? 0 : 1)], [[4], [0, 1], [0, 1, 2, 3]]);
  assert.ok(!C.train(c, 12, 0) && !C.train(c, dh, 3) && !C.train(c, 0, 4) && !C.train(c, 15, 0) && !C.train(c, 'x', 0));
  for (const price of [20, 30, 40, 50, 60]) { const was = C.bank(c); assert.ok(C.train(c, 6, 0)); assert.equal(was - C.bank(c), price); }
  assert.ok(!C.train(c, 6, 0) && C.bank(c) === 800 && C.train(c, 12, 4));
  const m = C.nextMatch(c, 9), who = R.player('jackrabbits', 6), other = R.player('jackrabbits', 5);
  assert.ok(R.rating(m, 1, who, 'power') > who.power + 0.15 && R.rating(m, 1, other, 'power') === other.power && C.legal(c) && R.legal(m));
  C.train(c, 5, 1); assert.equal(m.skills[1][5][1], 0, 'a game under way keeps what it started with');
});
test('signed players take a spot in the team, and give it back', () => {
  const c = begin(4, 'owls');
  assert.ok(!C.place(c, 2, 14)); c.signed = [2];
  assert.ok(C.place(c, 2, 14) && !C.place(c, 3, 14) && C.legal(c));
  assert.equal(R.batterAt(C.nextMatch(c, 1), 1, 2).name, R.shop.players[2].name);
  assert.ok(C.place(c, 2, 2)); c.signed = []; assert.ok(C.legal(c));
});
test('a career from the version before opens with its XP back in the bank', async () => {
  const c = begin(4, 'owls'); playYear(c, new R.Rng(3));
  const { skills, signed, nine, starter, form, ...rest } = c, old = { ...rest, schema: 1, upgrades: [1, 0, 0, 0, 0], color: 2, wear: ['eyeblack'], slugs: c.slugs.slice(0, 9) };
  assert.ok(!C.legal(old));
  const now = await C.fromText(await C.toText(old));
  assert.ok(C.legal(now) && C.bank(now) === c.progress && now.year === c.year && !('upgrades' in now));
});
test('rivals start angry, and beating them is worth more', () => {
  const c = begin(4, 'strays');
  while (C.opponent(c) !== 'banditos') { C.nextMatch(c, 1); C.record(c, result(c, 3, 1)); }
  assert.equal(C.nextMatch(c, 1).grudge, 50);
  assert.equal(C.record(c, result(c, 3, 1)).gained, 180);
  const clean = begin(4, 'strays', false);
  while (C.opponent(clean) !== 'banditos') C.record(clean, result(clean, 3, 1));
  assert.equal(C.nextMatch(clean, 1).grudge, 0);
});
test('thirty careers of three years: titles are won, playoffs are missed, backups come back the same', async () => {
  let champions = 0, missed = 0;
  for (let n = 0; n < 30; n++) {
    const id = Object.keys(R.clubs)[n % 8], c = begin(n * 991 + 1, id, true, n % 3), dice = new R.Rng(n + 50);
    for (const [y, luck] of [0.45, 0.6, 0.95].entries()) {
      playYear(c, dice, luck);
      assert.equal(c.trophies.length, y + 1);
      assert.ok(c.table.every((row) => row[C.WON] + row[C.LOST] === 14));
      champions += c.bracket[6] === id; missed += !c.bracket.includes(id);
      assert.deepEqual(await C.fromText(await C.toText(c)), c);
      C.nextYear(c);
      assert.ok(C.legal(c));
    }
  }
  assert.ok(champions > 25 && missed > 5, `${champions} titles, ${missed} missed`);
});
test('a perfect year wins the lot', () => {
  const c = begin(8, 'owls');
  while (!C.over(c)) C.record(c, result(c, 9, 0, 3));
  for (const want of ['CHAMPIONS', 'BEST RECORD', 'MOST RUNS', 'HOME RUN KINGS', 'RIVAL BEATERS']) assert.ok(c.trophies[0].awards.includes(want), want);
  assert.ok(c.trophies[0].awards.some((a) => a.startsWith('SLUGGER: DUSK')));
});
test('bad backups are turned away', async () => {
  const c = begin(3, 'snappers');
  playYear(c, new R.Rng(2));
  const text = await C.toText(c);
  for (const bad of ['', 'hello', '[]', '{}', text.slice(0, 200), text.replaceAll('snappers', 'yankees')]) assert.equal(await C.fromText(bad), null);
  for (const change of [(d) => { d.skills[0] = [5, 5, 5, 5, 5]; }, (d) => { d.progress = 0; d.skills[0][0] = 1; }, (d) => { d.nine[0] = 13; }, (d) => { d.form[0] = '<b>'; }, (d) => { d.table[0][0] = 99; }, (d) => { d.club = 7; }, (d) => { d.trophies = [3]; }, (d) => { delete d.year; }, (d) => { d.bracket = ['strays']; }]) {
    const d = structuredClone(c); change(d); assert.equal(C.legal(d), false, change.toString());
  }
});
