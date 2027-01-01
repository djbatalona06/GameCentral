// A career: one club, season after season. Only rules and numbers here; career.js draws it.
// Everything that can be worked out (the schedule, the level, the XP left) is worked out, not saved.
// A backup from an older Scrapball still opens: adopt() brings it up to date.
import career from './data/career.json' with { type: 'json' };
import { OVER, Rng, SIGNED, WHO, clubs, newMatch, player } from './rules.js';

export { career };
export const WON = 0, LOST = 1, RUNS = 2, AGAINST = 3, HOMERS = 4, POINTS = 5; // the columns of a table row
const IDS = Object.keys(clubs), GAMES = career.games, sum = (list) => list.reduce((a, b) => a + b, 0), most = (list) => list.indexOf(Math.max(...list));
export const rowOf = (id) => IDS.indexOf(id);
export const isRival = (c, id) => clubs[c.club].rival === id;

const cleanYear = () => ({ played: 0, bracket: [], results: [], slugs: Array(WHO).fill(0), ks: Array(3).fill(0), table: IDS.map(() => [0, 0, 0, 0, 0, 0]) });
export const start = ({ seed, club, full, level }) => ({ schema: 2, seed_value: seed >>> 0, club, year: 1, full_scrap: full, difficulty: level, progress: 0, ...cleanTeam(), trophies: [], ...cleanYear() });
// skills: fifteen people (nine starters, three on the bench, three pitchers) by five skills. signed: shop players. nine: who plays in each slot. form: each club's last five games.
const cleanTeam = () => ({ skills: Array.from({ length: 15 }, () => [0, 0, 0, 0, 0]), signed: [], nine: [0, 1, 2, 3, 4, 5, 6, 7, 8], starter: 0, form: IDS.map(() => '') });
// Careers used to upgrade the whole club. Those points were always XP, so all of it goes back in the bank to spend on people.
export function adopt(c) {
  if (c?.schema !== 1) return c;
  const { upgrades, ...rest } = c;
  return { ...rest, schema: 2, ...cleanTeam(), slugs: [...c.slugs, ...Array(WHO - 9).fill(0)] };
}

// ---------------------------------------------------------------- the calendar

function shuffled(from, dice) {
  const all = from.slice();
  for (let i = all.length - 1; i > 0; i--) { const j = dice.pick(i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  return all;
}
// Four games for every round. All eight clubs meet each other twice, in an order that changes each year.
export function rounds(c) {
  const dice = new Rng(c.seed_value + c.year * 7919), ring = shuffled(IDS, dice), once = [];
  for (let r = 0; r < 7; r++) { // the first club stays put and the rest walk round the table
    once.push([0, 1, 2, 3].map((i) => [ring[i], ring[7 - i]]));
    ring.splice(1, 0, ring.pop());
  }
  return [...shuffled(once, dice), ...shuffled(once, dice)];
}
export const schedule = (c) => rounds(c).map((games) => { const g = games.find((x) => x.includes(c.club)); return g[0] === c.club ? g[1] : g[0]; });
export const over = (c) => c.bracket.length === 7;
export const stage = (c) => (over(c) ? 'over' : c.played < GAMES ? 'season' : c.bracket.length === 4 ? 'semi' : 'final');
export function opponent(c) {
  const at = stage(c);
  if (at === 'season') return schedule(c)[c.played];
  if (at === 'semi') return c.bracket[3 - c.bracket.indexOf(c.club)];
  return at === 'final' ? c.bracket[c.bracket[4] === c.club ? 5 : 4] : '';
}
// Each game has its own number, so one finished game can never be counted twice.
export const gameId = (c) => (c.year - 1) * 16 + c.played;
// The next match, ready to play. We are always the home side, and the league gets better every year.
export function nextMatch(c, seed) {
  const away = opponent(c), s = newMatch({ seed, fullScrap: c.full_scrap, home: c.club, away, difficulty: c.difficulty, starter: c.starter, nine: c.nine, skills: structuredClone(c.skills) }), rise = Math.min(c.year - 1 + (c.played >= GAMES), career.upgrade_max);
  s.career = gameId(c);
  s.mods[0] = Array(5).fill(rise);
  if (c.full_scrap && isRival(c, away)) s.grudge = Math.max(s.grudge, career.rival_grudge);
  return s;
}

// ---------------------------------------------------------------- after a game

export const points = (won, runs, homers) => (won ? career.win : career.loss) + Math.min(runs, career.max_runs) * career.run + homers * career.homer;

// Counts a finished match. Returns what it earned, or null when this is not the game we were waiting for.
export function record(c, s) {
  const foe = opponent(c);
  if (over(c) || s.phase !== OVER || s.career !== gameId(c) || s.clubs[0] !== foe || s.clubs[1] !== c.club) return null;
  const homers = s.slugs.map(sum), won = s.score[1] > s.score[0], before = level(c), rival = won && isRival(c, foe) ? career.rival_win : 0, gained = points(won, s.score[1], homers[1]) + rival;
  const dice = new Rng(c.seed_value * 31 + gameId(c) * 2654435), at = stage(c);
  c.progress += gained;
  if (at !== 'season') form(c, foe, !won); // league games are noted in tally
  if (at !== 'season') form(c, c.club, won);
  c.results.push([foe, s.score[1], s.score[0], homers[1]]);
  c.slugs = c.slugs.map((n, i) => n + s.slugs[1][i]);
  s.ks[1].forEach((n, i) => { c.ks[s.staff[1][i]] += n; });
  if (at === 'season') {
    tally(c, c.club, s.score[1], s.score[0], homers[1]);
    tally(c, foe, s.score[0], s.score[1], homers[0]);
    for (const g of rounds(c)[c.played]) if (!g.includes(c.club)) { const r = guess(g[0], g[1], dice); tally(c, g[0], r[0], r[1], r[2]); tally(c, g[1], r[1], r[0], r[3]); }
    if (++c.played === GAMES) { c.bracket = ranking(c).slice(0, 4); if (!c.bracket.includes(c.club)) finishBracket(c, dice); }
  } else if (at === 'semi') {
    const b = c.bracket, other = [b[0], b[3]].includes(c.club) ? [b[1], b[2]] : [b[0], b[3]];
    b.push(won ? c.club : foe, winner(...other, dice));
    c.played++;
    if (!won) finishBracket(c, dice);
  } else { c.bracket.push(won ? c.club : foe); c.played++; }
  if (over(c)) { const row = c.table[rowOf(c.club)]; c.trophies.push({ year: c.year, won: row[WON], lost: row[LOST], place: ranking(c).indexOf(c.club) + 1, champion: c.bracket[6], awards: awards(c) }); }
  return { won, gained, rival, base: won ? career.win : career.loss, runs: Math.min(s.score[1], career.max_runs) * career.run, homers: homers[1] * career.homer, levels: level(c) - before, over: over(c) };
}
function form(c, id, won) { const i = rowOf(id); c.form[i] = (c.form[i] + (won ? 'W' : 'L')).slice(-5); }
function tally(c, id, us, them, homers) {
  form(c, id, us > them);
  const row = c.table[rowOf(id)];
  row[us > them ? WON : LOST]++;
  row[RUNS] += us; row[AGAINST] += them; row[HOMERS] += homers; row[POINTS] += points(us > them, us, homers);
}
function finishBracket(c, dice) {
  const b = c.bracket;
  if (b.length === 4) { const first = winner(b[0], b[3], dice); b.push(first, winner(b[1], b[2], dice)); }
  b.push(winner(b[4], b[5], dice));
}
const winner = (a, b, dice) => { const r = guess(a, b, dice); return r[0] > r[1] ? a : b; };
export const mean = (id, stats) => sum(clubs[id].lineup.flatMap((p) => stats.map((k) => p[k]))) / 9 / stats.length;
// A quick made-up score for a game nobody is watching: [runs a, runs b, homers a, homers b]
function guess(a, b, dice) {
  const out = [[a, b], [b, a]].map(([bat, field]) => {
    const expected = career.sim_runs * (1 + 1.5 * (mean(bat, ['power', 'contact', 'speed']) - mean(field, ['glove', 'arm']) + 0.06)), roll = dice.unit();
    let runs = 0, chance = Math.exp(-expected), soFar = chance;
    while (roll > soFar && runs < 15) { runs++; chance *= expected / runs; soFar += chance; }
    return runs;
  });
  if (out[0] === out[1]) out[dice.pick(2)]++;
  for (const runs of out.slice()) { let n = 0; for (let i = 0; i < runs; i++) n += dice.chance(0.3); out.push(n); }
  return out;
}

// ---------------------------------------------------------------- standings, levels and prizes

// Clubs from best to worst: most wins, then most points.
export const ranking = (c) => IDS.toSorted((a, b) => { const x = c.table[rowOf(a)], y = c.table[rowOf(b)]; return y[WON] - x[WON] || y[POINTS] - x[POINTS] || rowOf(a) - rowOf(b); });
export const level = (c) => Math.floor(c.progress / career.level);
// Which skills a person can work on: pitchers pitch, the designated hitter hits, everybody else hits, runs and fields.
export const tracks = (c, who) => (who >= 12 ? [4] : clubs[c.club].lineup[who]?.pos === 'DH' ? [0, 1] : [0, 1, 2, 3]);
export const cost = (step) => career.skill_cost + career.skill_more * step;
const spent = (n) => career.skill_cost * n + (career.skill_more * n * (n - 1)) / 2;
export const bank = (c) => c.progress - sum(c.skills.flat().map(spent)); // XP earned, less what was already spent on people
export function train(c, who, stat) {
  const now = c.skills[who]?.[stat];
  if (now === undefined || !tracks(c, who).includes(stat) || now >= career.upgrade_max || bank(c) < cost(now)) return false;
  c.skills[who][stat]++;
  return true;
}
// Puts a player from the shop in a slot, or gives the slot back to whoever started there.
export function place(c, slot, who) {
  if (!(slot in c.nine) || !(who === slot || c.signed.includes(who - SIGNED)) || c.nine.some((n, i) => n === who && i !== slot)) return false;
  c.nine[slot] = who;
  return true;
}
export function awards(c) {
  const got = [], mine = c.table[rowOf(c.club)], tops = (column) => c.table.every((row) => row[column] <= mine[column]), slugger = most(c.slugs), ace = most(c.ks);
  if (over(c) && c.bracket[6] === c.club) got.push('CHAMPIONS');
  if (ranking(c)[0] === c.club) got.push('BEST RECORD');
  if (tops(RUNS)) got.push('MOST RUNS');
  if (tops(HOMERS)) got.push('HOME RUN KINGS');
  if (c.slugs[slugger] >= career.slugger) got.push(`SLUGGER: ${player(c.club, slugger).name}, ${c.slugs[slugger]} HR`);
  if (c.ks[ace] >= career.ace) got.push(`ACE: ${clubs[c.club].staff[ace].name}, ${c.ks[ace]} K`);
  if (c.results.slice(0, GAMES).filter((r) => isRival(c, r[0]) && r[1] > r[2]).length === 2) got.push('RIVAL BEATERS');
  return got;
}
export function nextYear(c) { if (over(c)) Object.assign(c, { year: c.year + 1 }, cleanYear()); }

// ---------------------------------------------------------------- saving, and checking what comes back

// Backups come from files, so nothing is taken on trust.
export function legal(c) {
  try {
    const known = (id) => typeof id === 'string' && Object.hasOwn(clubs, id), whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b, row = (r, size, top = 9999) => Array.isArray(r) && r.length === size && r.every((n) => whole(n, 0, top));
    return c.schema === 2 && whole(c.seed_value, 0, 2 ** 32) && known(c.club) && whole(c.year, 1, 999) && whole(c.difficulty, 0, 2) && whole(c.progress, 0, 9999999) && typeof c.full_scrap === 'boolean'
      && whole(c.played, 0, 16) && c.results.length === c.played && [0, 4, 6, 7].includes(c.bracket.length) && c.bracket.every(known)
      && (c.played < GAMES) === (c.bracket.length === 0) && !(c.played === 15 && c.bracket.length === 4) && !(c.played === 16 && c.bracket.length !== 7)
      && (over(c) || !c.bracket.length || c.bracket.slice(c.bracket.length === 4 ? 0 : 4).includes(c.club))
      && c.table.length === IDS.length && c.table.every((r) => row(r, 6) && r[WON] + r[LOST] === Math.min(c.played, GAMES))
      && c.skills.length === 15 && c.skills.every((r, who) => row(r, 5, career.upgrade_max) && r.every((n, k) => !n || tracks(c, who).includes(k))) && bank(c) >= 0 && row(c.slugs, WHO) && row(c.ks, 3)
      && Array.isArray(c.signed) && c.signed.every((n, i) => whole(n, 0, WHO - SIGNED - 1) && c.signed.indexOf(n) === i) && whole(c.starter, 0, 2)
      && row(c.nine, 9) && c.nine.every((n, i) => (n === i || c.signed.includes(n - SIGNED)) && c.nine.indexOf(n) === i)
      && c.form.length === IDS.length && c.form.every((f) => /^[WL]{0,5}$/.test(f))
      && c.results.every((r) => r.length === 4 && known(r[0]) && row(r.slice(1), 3))
      && c.trophies.length === c.year - 1 + over(c)
      && c.trophies.every((t) => Object.keys(t).length === 6 && known(t.champion) && ['year', 'won', 'lost', 'place'].every((k) => whole(t[k], 0, 999)) && t.awards.length <= 9 && t.awards.every((a) => typeof a === 'string' && a.length < 40 && !/[<>&]/.test(a)));
  } catch { return false; }
}
const sha = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
// A career as one piece of text for a backup file. The checksum spots a file that got damaged.
export async function toText(c) { const state = JSON.stringify(c); return JSON.stringify({ game: 'scrapball career', checksum: await sha(state), state }); }
export async function fromText(text) {
  try {
    const d = JSON.parse(text.length < 200000 ? text : ''), c = adopt(JSON.parse(d.state));
    return (await sha(d.state)) === d.checksum && legal(c) ? c : null;
  } catch { return null; }
}
