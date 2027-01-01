// Quests turn over by the clock on the wall and pay once; the shop takes coins once; and it all survives being closed.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from '../src/account.js';
import * as C from '../src/season.js';
import * as R from '../src/rules.js';

const DAY = 864e5, MONDAY = Date.UTC(2026, 11, 28), noon = MONDAY + DAY / 2, only = (id) => { const a = A.fresh(); a.quests = [{ id, got: 0, done: false }]; return a; };
test('three quests a day and two a week, the same for a whole day and gone when it ends', () => {
  const a = A.fresh(); assert.ok(A.refresh(a, noon, 0));
  assert.deepEqual(['day', 'week'].map((e) => a.quests.filter((q) => A.quest(q.id).every === e).length), [3, 2]);
  assert.equal(new Set(a.quests.map((q) => q.id)).size, 5);
  const was = structuredClone(a); assert.ok(!A.refresh(a, MONDAY + DAY - 1, 0)); assert.deepEqual(a, was);
  a.quests[0].got = 0; a.quests[4].got = 1;
  assert.ok(A.refresh(a, MONDAY + DAY, 0)); assert.equal(a.quests[4].got, 1, 'the week goes on');
  assert.ok(a.quests.slice(0, 3).every((q) => !q.got && !q.done));
  assert.ok(A.refresh(a, MONDAY + 7 * DAY, 0) && a.quests[4].got === 0 && a.coins === 0, 'and nothing is paid for a missed one');
  assert.equal(A.thisWeek(A.today(MONDAY, 0)) - A.thisWeek(A.today(MONDAY - 1, 0)), 1, 'weeks start on Monday');
  assert.equal(A.today(MONDAY, 600), A.today(MONDAY, 0) - 1, 'by local time');
  assert.deepEqual(A.left(noon, 0), [7, DAY / 2]);
});
test('every quest can come up and can be finished', () => {
  const seen = new Set(); for (let d = 0; d < 400; d++) { const a = A.fresh(); A.refresh(a, noon + d * DAY, 0); for (const q of a.quests) seen.add(q.id); assert.ok(A.legal(a)); }
  assert.equal(seen.size, A.QUESTS.length);
  for (const q of A.QUESTS) {
    const a = only(q.id), at = { mode: q.modes?.[0] ?? 'quick', full: true, game: q.goal };
    for (let i = 0; i < q.goal && !a.quests[0].done; i++) A.count(a, q.what, 1, at);
    assert.deepEqual([a.quests[0].done, a.coins, a.xp], [true, q.coins, q.xp], q.id);
    A.count(a, q.what, 9, at); assert.equal(a.coins, q.coins, 'paid once'); assert.ok(A.legal(a));
  }
});
test('a quest only listens to the right games', () => {
  const a = only('w-career'); A.count(a, 'win', 1, { mode: 'quick', full: true }); assert.equal(a.quests[0].got, 0);
  const b = only('d-full'); A.count(b, 'win', 1, { mode: 'quick', full: false }); assert.equal(b.quests[0].got, 0);
  const c = only('d-ks'); for (const game of [1, 2, 1, 2]) A.count(c, 'strikeout', 1, { mode: 'quick', full: true, game }); assert.equal(c.quests[0].got, 2, 'three in one game, not three in two');
});
test('coins buy a thing once, clothes go on and off, and players belong to one career', () => {
  const a = A.fresh(), c = C.start({ seed: 1, club: 'owls', full: true, level: 1 });
  assert.ok(!A.buy(a, 'brick') && !A.signUp(a, c, 0) && !A.put(a, 'brick')); a.coins = 1000;
  assert.ok(A.buy(a, 'brick') && !A.buy(a, 'brick') && !A.buy(a, 'cape')); assert.deepEqual([a.coins, A.value(a, 'color')], [920, '#a8442e']);
  assert.ok(A.put(a, 'brick') && A.value(a, 'color') === '' && A.buy(a, 'shades') && A.buy(a, 'chain') && A.put(a, 'shades')); assert.deepEqual(a.look.wear, ['chain']);
  assert.ok(A.signUp(a, c, 3) && !A.signUp(a, c, 3) && !A.signUp(a, c, 99)); assert.deepEqual([a.coins, c.signed], [300, [3]]);
  assert.ok(A.legal(a) && C.legal(c) && A.legal(JSON.parse(JSON.stringify(a))));
  for (const change of [(d) => { d.coins = -1; }, (d) => { d.owned.push('cape'); }, (d) => { d.look.bat = 'cherry'; }, (d) => { d.quests = [{ id: 'd-runs', got: 0, done: true }]; }, (d) => { delete d.look; }]) { const d = structuredClone(a); change(d); assert.equal(A.legal(d), false, change.toString()); }
});
test('XP from quests goes to the career, and a level pays coins', () => {
  const a = A.fresh(), c = C.start({ seed: 1, club: 'owls', full: true, level: 1 }); a.xp = 260;
  assert.equal(A.bankXp(a, c), 1); assert.deepEqual([a.xp, a.coins, C.bank(c)], [0, R.shop.level_coins, 260]);
});
test('clothes from an old career become yours for good', () => {
  const a = A.fresh(), c = { ...C.start({ seed: 1, club: 'owls', full: true, level: 1 }), progress: 800, color: 2, wear: ['shades'] };
  A.inherit(a, c);
  assert.ok(a.owned.includes('brick') && a.owned.includes('eyeblack') && !a.owned.includes('chain') && !('color' in c) && A.legal(a) && C.legal(c));
  assert.deepEqual([a.look.color, a.look.wear], ['brick', ['shades']]);
});
