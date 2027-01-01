// What belongs to the player and not to one career: coins, quests, and the clothes they own.
// Only rules and numbers here, and the time always comes from outside, so every answer can be checked.
import file from './data/quests.json' with { type: 'json' };
import { Rng, shop } from './rules.js';
import { level } from './season.js';

export const QUESTS = file.quests, looks = shop.looks;
export const quest = (id) => QUESTS.find((q) => q.id === id), look = (id) => looks.find((l) => l.id === id), DAY = 864e5;
const plain = () => ({ color: '', bat: '', glove: '', frame: '', wear: [] });
// xp: earned by quests before there was a career to spend it in.
export const fresh = () => ({ coins: 0, xp: 0, day: -1, week: -1, quests: [], owned: [], look: plain() });

// ---------------------------------------------------------------- quests

// Days and weeks (from Monday) since 1970, by the clock on the wall.
export const today = (now, zone = new Date(now).getTimezoneOffset()) => Math.floor((now - zone * 60000) / DAY);
export const thisWeek = (day) => Math.floor((day + 3) / 7);
// How long until the quests change: [days until Monday, milliseconds until midnight].
export const left = (now, zone = new Date(now).getTimezoneOffset()) => { const d = today(now, zone); return [7 - ((d + 3) % 7), (d + 1) * DAY - (now - zone * 60000)]; };

function draw(every, n, dice) {
  const bag = QUESTS.filter((q) => q.every === every);
  return Array.from({ length: n }, () => ({ id: bag.splice(dice.pick(bag.length), 1)[0].id, got: 0, done: false }));
}
// Hands out new quests when the day or the week has turned. Old ones are gone: no credit afterwards.
export function refresh(a, now, zone) {
  const day = today(now, zone), week = thisWeek(day), of = (every) => a.quests.filter((q) => quest(q.id).every === every);
  if (a.day === day && a.week === week) return false;
  const days = a.day === day ? of('day') : draw('day', file.daily, new Rng(day * 7919 + 5)), weeks = a.week === week ? of('week') : draw('week', file.weekly, new Rng(week * 104729 + 11));
  Object.assign(a, { day, week, quests: [...days, ...weeks] });
  return true;
}
// Something happened in a game. Pays out the quests that finishes, and says which they were.
// at: { mode: career, quick, link or practice; full: Full Scrap rules; game: that many so far in this game }
export function count(a, what, n, at) {
  const won = [];
  for (const mine of a.quests) {
    const q = quest(mine.id);
    if (mine.done || q.what !== what || !fits(q.id, at.mode, at.full)) continue;
    mine.got = Math.min(q.goal, q.one_game ? Math.max(mine.got, at.game ?? n) : mine.got + n);
    if (mine.got < q.goal) continue;
    mine.done = true; a.coins += q.coins; a.xp += q.xp;
    won.push(q);
  }
  return won;
}
// Could this quest move in a game like that?
export const fits = (id, mode, full) => { const q = quest(id); return (!q.modes || q.modes.includes(mode)) && (!q.rules || (q.rules === 'full') === full); };
// XP waits here until there is a career to put it in. A level pays coins, however it was reached.
export function bankXp(a, c, before = level(c)) {
  c.progress += a.xp; a.xp = 0;
  const up = level(c) - before; a.coins += up * shop.level_coins;
  return up;
}

// ---------------------------------------------------------------- the shop

export function buy(a, id) {
  const l = look(id);
  if (!l || a.owned.includes(id) || a.coins < l.price) return false;
  a.coins -= l.price; a.owned.push(id);
  put(a, id);
  return true;
}
// Puts something on, or takes it off again.
export function put(a, id) {
  const l = look(id);
  if (!l || !a.owned.includes(id)) return false;
  if (l.kind === 'wear') a.look.wear = a.look.wear.includes(id) ? a.look.wear.filter((w) => w !== id) : [...a.look.wear, id];
  else a.look[l.kind] = a.look[l.kind] === id ? '' : id;
  return true;
}
// Shop players belong to a career, so a new career has to sign them again.
export function signUp(a, c, n) {
  const p = shop.players[n];
  if (!p || c.signed.includes(n) || a.coins < p.price) return false;
  a.coins -= p.price; c.signed.push(n);
  return true;
}
export const value = (a, kind) => look(a.look[kind])?.value ?? '';

// Clothes used to be unlocked by a career's level and kept inside it. They move here, once, for good.
export function inherit(a, c) {
  if (!('color' in c) && !('wear' in c)) return;
  const colors = looks.filter((l) => l.kind === 'color'), had = looks.filter((l) => l.level && l.level <= level(c)).map((l) => l.id);
  a.owned = [...new Set([...a.owned, ...had])];
  if (a.owned.includes(colors[c.color - 1]?.id)) a.look.color = colors[c.color - 1].id;
  if (Array.isArray(c.wear)) a.look.wear = [...new Set([...a.look.wear, ...c.wear.filter((w) => had.includes(w))])];
  delete c.color; delete c.wear;
}

export function legal(a) {
  try {
    const whole = (n, low = 0) => Number.isInteger(n) && n >= low && n < 1e9, unique = (r, ok) => Array.isArray(r) && new Set(r).size === r.length && r.every(ok), mine = (id, kind) => a.owned.includes(id) && look(id).kind === kind;
    return whole(a.coins) && whole(a.xp) && whole(a.day, -1) && whole(a.week, -1) && unique(a.owned, (id) => !!look(id)) && unique(a.look.wear, (id) => mine(id, 'wear'))
      && ['color', 'bat', 'glove', 'frame'].every((k) => a.look[k] === '' || mine(a.look[k], k))
      && unique(a.quests.map((q) => q.id), (id) => !!quest(id)) && a.quests.every((q) => whole(q.got) && q.got <= quest(q.id).goal && q.done === (q.got === quest(q.id).goal));
  } catch { return false; }
}
