// The rulebook: every rule and every number of the game.
// No drawing, no clocks, no input: the same state and the same input always give the same answer.
import tuning from './data/tuning.json' with { type: 'json' };
import clubFile from './data/clubs.json' with { type: 'json' };
import field from './data/field.json' with { type: 'json' };
import shop from './data/shop.json' with { type: 'json' };

export { tuning, field, shop };
export const PITCHES = ['heat', 'hook', 'change'];
export const PITCHING = 'pitching', BATTING = 'batting', BREAK = 'break', SIGNS = 'signs', SCRAP = 'scrap', OVER = 'over';
// Which skill (power, contact, speed, fielding, pitching) and which dugout star lifts each stat.
const MOD = { power: 0, contact: 1, speed: 2, glove: 3, arm: 3, control: 4, stuff: 4 }, BUFF = { power: 0, contact: 1, speed: 3 };
export const DRILLS = [['TEE TOSS', 'POWER'], ['PINE TAR', 'CONTACT'], ['SEED SPIT', 'VISION'], ['CAP SHUFFLE', 'SPEED']];
const RAISES = { hit: ['power', 'contact'], throw: ['control', 'stuff', 'arm'], field: ['glove'], run: ['speed'] };

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Club stats run 1 to 10 and 5 is ordinary. Each point either side moves every player on the club.
// Everybody at a club has a number: 0 to 8 start, 9 to 11 are the bench, 12 up came from the shop. The three pitchers count 0 to 2 on their own.
export const BENCH = 9, SIGNED = 12, WHO = SIGNED + shop.players.length;
const forSale = shop.players.map((p) => ({ ...p, pos: 'PH', ...Object.fromEntries(Object.entries(shop.regular).map(([k, v]) => [k, v + shop.point * (p.gives[k] ?? 0)])) }));
export const clubs = Object.fromEntries(Object.entries(clubFile).map(([id, club]) => {
  const coach = (who, skill) => {
    const out = { ...who, skill };
    for (const [stat, names] of Object.entries(RAISES)) {
      const points = club.stats[stat] - 5;
      for (const n of names) if (points && n in out) out[n] = clamp(out[n] + points * tuning.stat_point, 0.05, 1.2);
    }
    return out;
  };
  return [id, { ...club, id, staff: [club.pitcher, ...club.bullpen].map((p, i) => coach(p, SIGNED + i)), lineup: club.lineup.map((p, i) => coach(p, i)), bench: club.bench.map((p, i) => coach(p, BENCH + i)), signed: forSale.map((p) => coach(p, -1)) }];
}));
// A career can repaint a club's shirts. Call with nothing to put every colour back.
export function repaint(id, color) { for (const c in clubs) clubs[c].color = clubFile[c].color; if (id && color) clubs[id].color = color; }
const perk = (club, key, usual) => clubs[club].perk[key] ?? usual;

// Small seeded dice (mulberry32). The whole state is one number, so it fits in a save.
export class Rng {
  constructor(state = 1) { this.state = state >>> 0; }
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }
  unit() { return this.next() / 4294967296; }
  between(a, b) { return a + (b - a) * this.unit(); }
  chance(p) { return this.unit() < p; }
  pick(n) { return Math.floor(this.unit() * n); }
  bell() { const a = Math.sqrt(-2 * Math.log(Math.max(this.unit(), 1e-9))); return a * Math.cos(2 * Math.PI * this.unit()); }
}
// Runs fn with the match dice and puts them back afterwards.
// Phones may disagree on the last digit of a sine, so those are rounded before anyone uses them.
export const same = (v) => Math.round(v * 1e9) / 1e9;
const roll = (s, fn) => { const r = new Rng(s.rng); const out = fn(r); s.rng = r.state; return out; };

// starter, nine and skills are the home side's: which pitcher begins, who plays in each slot, and what a career has taught them.
export function newMatch({ seed = 1, fullScrap = true, home = 'grifters', away = 'haymakers', humans = [false, true], difficulty = 1, starter = 0, nine = [0, 1, 2, 3, 4, 5, 6, 7, 8], skills = [] }) {
  return {
    v: 2, phase: PITCHING, rng: seed >>> 0, fullScrap, clubs: [away, home], humans, difficulty,
    inning: 1, half: 0, outs: 0, balls: 0, strikes: 0, score: [0, 0], line: [[0], []], hits: [0, 0], errors: [0, 0],
    batIndex: [0, 0], bases: [-1, -1, -1], selected: -1,
    grudge: fullScrap ? Math.max(perk(home, 'grudge_start', 0), perk(away, 'grudge_start', 0)) : 0,
    loaded: 0, firedSide: -1, firedUntil: -1, tough: [0, 0], afterScrap: false, scrapSeed: 0,
    pitcherIndex: [0, 0], stamina: [100, 100], highlights: [], signReward: false, lastPlay: '',
    mods: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], skills: [[], skills], // steps of power, contact, speed, fielding, pitching: for a whole side, and for each of its own fifteen
    buffs: [[0, 0, 0, 0], [0, 0, 0, 0]], drills: [[0, 0, 0, 0], [0, 0, 0, 0]], // dugout stars won, and dugout games already played
    order: [[0, 1, 2, 3, 4, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8]], batted: [], // the batting order as slots, and which slots have batted this half
    lineup: [[0, 1, 2, 3, 4, 5, 6, 7, 8], nine.slice()], used: [[], []], // who is in each slot; used players cannot come back
    staff: [[0, 1, 2], [starter, ...[0, 1, 2].filter((n) => n !== starter)]], // the order the pitchers come in
    slugs: [Array(WHO).fill(0), Array(WHO).fill(0)], ks: [[0, 0, 0], [0, 0, 0]], career: -1, practice: false,
  };
}

// A match saved by an older Scrapball gets the parts it never knew about.
export function fill(s) {
  const { benched, ...old } = s;
  return { ...newMatch({}), ...old, slugs: old.slugs.map((r) => [...r, ...Array(Math.max(0, WHO - r.length)).fill(0)]) };
}
// Nobody has to trust a save or the other phone: anything that is not a possible game is turned away.
export function legal(s) {
  try {
    const like = newMatch({}), whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b, row = (r, size, a, b) => Array.isArray(r) && r.length === size && r.every((n) => whole(n, a, b));
    const pair = (p, test) => Array.isArray(p) && p.length === 2 && p.every(test);
    if (Object.keys(like).some((k) => typeof s[k] !== typeof like[k] || Array.isArray(s[k]) !== Array.isArray(like[k]))) return false;
    return s.v === 2 && [PITCHING, BATTING, BREAK, SIGNS, SCRAP, OVER].includes(s.phase) && whole(s.rng, 0, 2 ** 32) && whole(s.scrapSeed, 0, 2 ** 32) && whole(s.inning, 1, 999) && whole(s.half, 0, 1)
      && whole(s.outs, 0, 3) && whole(s.balls, 0, 3) && whole(s.strikes, 0, 2) && whole(s.selected, -1, 8) && whole(s.grudge, 0, tuning.grudge.max) && whole(s.loaded, 0, 9) && whole(s.difficulty, 0, 2) && whole(s.career, -1, 1e6)
      && whole(s.firedSide, -1, 1) && whole(s.firedUntil, -1, 9999) && row(s.bases, 3, -1, 8) && pair(s.clubs, (c) => Object.hasOwn(clubs, c)) && s.clubs[0] !== s.clubs[1] && pair(s.humans, (b) => typeof b === 'boolean')
      && row(s.score, 2, 0, 999) && row(s.hits, 2, 0, 999) && row(s.errors, 2, 0, 999) && row(s.batIndex, 2, 0, 8) && row(s.tough, 2, 0, 3) && row(s.pitcherIndex, 2, 0, 2) && row(s.stamina, 2, 0, 100)
      && pair(s.mods, (r) => row(r, 5, 0, 5)) && pair(s.buffs, (r) => row(r, 4, 0, 3)) && pair(s.drills, (r) => row(r, 4, 0, 1)) && pair(s.slugs, (r) => row(r, WHO, 0, 99)) && pair(s.ks, (r) => row(r, 3, 0, 99))
      && pair(s.order, (r) => row(r, 9, 0, 8) && new Set(r).size === 9) && pair(s.staff, (r) => row(r, 3, 0, 2) && new Set(r).size === 3)
      && Array.isArray(s.batted) && s.batted.length < 9 && s.batted.every((n, i) => whole(n, 0, 8) && s.batted.indexOf(n) === i)
      && pair(s.skills, (r) => Array.isArray(r) && (!r.length || r.length === 15) && r.every((k) => row(k, 5, 0, 5)))
      && pair(s.line, (r) => Array.isArray(r) && r.every((n) => whole(n, 0, 99))) && [0, 1].every((i) => s.line[i].reduce((a, b) => a + b, 0) === s.score[i])
      && [0, 1].every((i) => { const all = [...s.lineup[i], ...s.used[i]]; return s.lineup[i].length === 9 && all.every((n, k) => whole(n, 0, WHO - 1) && all.indexOf(n) === k && (k > 8 || n > 8 || n === k)); })
      && s.highlights.length <= 3 && [...s.highlights, s.lastPlay].every((h) => typeof h === 'string' && h.length < 120 && !/[<>&]/.test(h));
  } catch { return false; }
}

export const player = (id, n) => { const c = clubs[id]; return n < BENCH ? c.lineup[n] : n < SIGNED ? c.bench[n - BENCH] : c.signed[n - SIGNED]; };
export const person = (s, side) => s.humans[side];
export const batterAt = (s, side, slot) => player(s.clubs[side], s.lineup[side][slot]);
export const batter = (s) => batterAt(s, s.half, s.batIndex[s.half]);
export const onMound = (s, side) => s.staff[side][s.pitcherIndex[side]];
export const pitcher = (s) => clubs[s.clubs[1 - s.half]].staff[onMound(s, 1 - s.half)];
export const halfKey = (s) => (s.inning - 1) * 2 + s.half;
export const firedUp = (s) => s.firedSide === s.half && halfKey(s) <= s.firedUntil;
export const sideSign = (s) => (batter(s).bats === 'R' ? 1 : -1);
export const club = (s, side) => clubs[s.clubs[side]];
export const slotAt = (s, side, spot) => clubs[s.clubs[side]].lineup.findIndex((p) => p.pos === field.spots[spot].pos);
export function fielder(s, side, spot) {
  const c = clubs[s.clubs[side]];
  if (spot === 0) { const p = c.staff[onMound(s, side)]; return { speed: 0.4, glove: 0.5, arm: 0.7, ...p }; }
  return batterAt(s, side, slotAt(s, side, spot));
}
const level = (s) => tuning.difficulty[s.difficulty];
const cpuSkill = (s) => (s.humans[0] || s.humans[1] ? level(s).cpu : 1);

export function rating(s, side, who, stat) {
  let n = who[stat] + tuning.ratings.upgrade * (s.mods[side][MOD[stat]] + (s.skills[side][who.skill]?.[MOD[stat]] ?? 0));
  if (RAISES.hit.includes(stat) || RAISES.throw.includes(stat)) n += tuning.stat_point * s.tough[side];
  if (side === s.half && stat in BUFF) n += tuning.ratings.star * s.buffs[side][BUFF[stat]];
  return clamp(n, 0, tuning.ratings.top);
}

// ---------------------------------------------------------------- the bench and the dugout

// While batting, the batter or a runner can come out. In the field, anyone but the designated hitter.
export function canSub(s, side, slot, who) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 8 || ![9, 10, 11].includes(who) || s.lineup[side].includes(who) || s.used[side].includes(who)) return false;
  return side === s.half ? slot === s.batIndex[side] || s.bases.includes(slot) : clubs[s.clubs[side]].lineup[slot].pos !== 'DH';
}
export function sub(s, side, slot, who) {
  if (!canSub(s, side, slot, who)) return false;
  s.used[side].push(s.lineup[side][slot]);
  s.lineup[side][slot] = who;
  if (side !== s.half) s.selected = field.spots.findIndex((x) => x.pos === clubs[s.clubs[side]].lineup[slot].pos); // you play as whoever you sent in
  return true;
}
// The next nine to bat, starting with whoever is up.
export const upcoming = (s, side) => { const o = s.order[side], at = o.indexOf(s.batIndex[side]); return [...o.slice(at), ...o.slice(0, at)]; };
// Calling a hitter up changes the order, not the team: they bat now and whoever was due waits on deck.
// Nobody bats twice in a half until everybody has, or one slugger would hit all night.
export const canCallUp = (s, side, slot) => side === s.half && [PITCHING, BATTING, BREAK, SIGNS].includes(s.phase) && !s.balls && !s.strikes && [0, 1, 2, 3, 4, 5, 6, 7, 8].includes(slot) && slot !== s.batIndex[side] && !s.bases.includes(slot) && !s.batted.includes(slot);
export function callUp(s, side, slot) {
  if (!canCallUp(s, side, slot)) return false;
  const o = s.order[side].filter((n) => n !== slot);
  o.splice(o.indexOf(s.batIndex[side]), 0, slot);
  s.order[side] = o; s.batIndex[side] = slot;
  return true;
}
// The dugout is only open to the side that is batting.
export const canDrill = (s, side, which) => [0, 1, 2, 3].includes(which) && !s.drills[side][which] && side === s.half && s.phase !== OVER && s.phase !== SCRAP;
export function finishDrill(s, side, which, stars) {
  if (!canDrill(s, side, which)) return false;
  s.drills[side][which] = 1;
  s.buffs[side][which] = clamp(Math.floor(stars) || 0, 0, 3);
  return true;
}
// A practice half never ends: after every play the runs, outs, runners and tired arm are wiped away.
export function practice(from, half) {
  const s = newMatch({ seed: from.rng, fullScrap: false, home: from.clubs[1], away: from.clubs[0], humans: from.humans, difficulty: from.difficulty });
  for (const k of ['lineup', 'order', 'staff', 'skills']) s[k] = from[k];
  Object.assign(s, { half, line: half ? [[0], [0]] : [[0], []], phase: half ? BATTING : PITCHING, selected: from.selected, batIndex: from.batIndex, practice: true });
  if (from.half === half && from.practice) Object.assign(s, { balls: from.balls, strikes: from.strikes });
  return s;
}

// ---------------------------------------------------------------- pitching

export const freshness = (s) => clamp(s.stamina[1 - s.half] / tuning.stamina.tired, 0, 1);
export const canChangePitcher = (s) => s.balls === 0 && s.strikes === 0 && s.pitcherIndex[1 - s.half] < 2;
export function changePitcher(s) {
  if (!canChangePitcher(s)) return;
  s.pitcherIndex[1 - s.half]++;
  s.stamina[1 - s.half] = 100;
  s.loaded = 0;
}
export const canLoad = (s) => s.fullScrap && s.loaded === 0;
export function loadUp(s) {
  if (!canLoad(s)) return;
  s.loaded = tuning.pitching.loaded_pitches + perk(s.clubs[1 - s.half], 'loaded_pitches', 0);
  addGrudge(s, tuning.grudge.attempt);
}

// Half-width of the release sweet spot, as a share of the whole meter. Harder throws and tired arms leave less room.
export function sweetBand(s, power = 0.5) {
  const t = tuning.pitching;
  let band = t.sweet_band * (s.loaded > 0 ? t.loaded_band : 1) * lerp(t.easy_band, t.hard_band, power);
  if (person(s, 1 - s.half)) band *= level(s).band;
  return band * lerp(tuning.stamina.band, 1, freshness(s));
}

// A chosen pitch, target and release error (-1 early .. 1 late) become a ball in flight.
// The strike zone runs from -1 to 1 both ways and y is up.
export function deliver(s, type, target, error, power = 0.5) {
  const t = tuning.pitching, kind = tuning.pitches[type], side = 1 - s.half, loaded = s.loaded > 0, fresh = freshness(s);
  return roll(s, (rng) => {
    const band = sweetBand(s, power);
    const miss = clamp((Math.abs(error) - band) / (1 - band), 0, 1);
    let scatter = (t.sweet_scatter + t.miss_scatter * miss) * (1.3 - 0.5 * rating(s, side, pitcher(s), 'control')) * lerp(tuning.stamina.scatter, 1, fresh);
    if (loaded) scatter *= t.loaded_scatter;
    const angle = rng.unit() * 2 * Math.PI, spread = scatter * Math.sqrt(rng.unit());
    const far = Math.hypot(...target), k = far > 2.2 ? 2.2 / far : 1;
    let x = target[0] * k + same(Math.cos(angle)) * spread, y = target[1] * k + same(Math.sin(angle)) * spread;
    const wild = loaded && Math.abs(error) >= t.wild_error && rng.chance(t.wild_chance);
    if (wild) { x = 1.7 * sideSign(s); y = -1.7; }
    const bend = (0.85 + 0.3 * rating(s, side, pitcher(s), 'stuff')) * (loaded ? t.loaded_break : 1);
    let time = kind.time * lerp(t.soft_time, t.hard_time, power) * lerp(tuning.stamina.slow, 1, fresh);
    if (type === 'heat') time *= perk(s.clubs[side], 'heat', 1);
    const tiring = tuning.stamina.per_pitch * lerp(0.7, 1.3, power) * (onMound(s, side) === 0 ? 1 : tuning.stamina.relief);
    s.stamina[side] = Math.max(0, s.stamina[side] - Math.round(tiring));
    return { type, x, y, time, loaded, wild, breakX: -kind.break_x * bend, breakY: kind.break_y * bend };
  });
}
export const isStrike = (f) => Math.abs(f.x) <= tuning.pitching.zone && Math.abs(f.y) <= tuning.pitching.zone;
const inside = (s, f) => -f.x * sideSign(s);
export const canLean = (s, f) => s.fullScrap && !f.wild && inside(s, f) >= tuning.batting.lean_inside;

// ---------------------------------------------------------------- at the plate

export function swingWindow(s) {
  const easy = s.humans[s.half] ? level(s).window : 1;
  const rally = s.score[s.half] < s.score[1 - s.half] ? perk(s.clubs[s.half], 'rally', 1) : 1;
  return tuning.batting.swing_window * easy * rally * (firedUp(s) ? tuning.batting.fired_up : 1);
}
export function reach(s, kind = 0) {
  const b = tuning.batting;
  return b.reach * b.swings[kind].reach * perk(s.clubs[s.half], 'reach', 1) * (1 + b.reach_contact * (rating(s, s.half, batter(s), 'contact') - 0.55));
}
export const quality = (t, d) => (t < 1 && d < 1 ? same((1 - t ** 1.6) * (1 - d ** 1.6)) : 0);

// Settles one pitch. action: {do: 'take' | 'swing' | 'lean', t, x, y, kind}
export function plate(s, flight, action, stealFrom = 0) {
  const b = tuning.batting, out = { call: 'ball', events: [], met: 0 };
  s.signReward = false;
  if (s.loaded > 0) s.loaded--;
  roll(s, (rng) => {
    if (action.do === 'swing') {
      out.call = 'whiff';
      const kind = action.kind ?? 0, under = (flight.y - action.y) * b.oval;
      const t = Math.abs(action.t) / b.swings[kind].window;
      const d = Math.hypot((flight.x - action.x) / b.oval, under) / reach(s, kind);
      if (t < 1 && d < 1) {
        const met = quality(t, d), best = t < b.perfect && d < b.perfect;
        out.met = met;
        if (met < b.foul_quality || t > b.foul_timing || (rng.chance(b.foul_chance) && !best)) out.call = 'foul';
        else {
          out.call = 'in_play';
          out.contact = contact(s, rng, action.t, under, met, b.swings[kind].exit + (best ? b.perfect_exit : 0));
          out.contact.perfect = best;
        }
      }
    } else if (action.do === 'lean') {
      const ok = canLean(s, flight) && Math.abs(action.t) <= 1;
      out.call = ok ? 'hit_by_pitch' : 'strike';
      out.events.push({ e: 'lean', ok });
      addGrudge(s, tuning.grudge.attempt + (ok ? tuning.grudge.success : 0));
    } else if (isStrike(flight)) out.call = 'strike';
    else if (inside(s, flight) >= tuning.pitching.hit_batter && Math.abs(flight.y) < 1.4) {
      out.call = 'hit_by_pitch';
      addGrudge(s, tuning.grudge.hit_batter);
    }
    if (out.call !== 'in_play') settleCount(s, rng, out, flight, stealFrom);
  });
  return out;
}

function contact(s, rng, t, under, met, extra) {
  const b = tuning.batting;
  let speed = b.exit_base + b.exit_quality * met + b.exit_power * (rating(s, s.half, batter(s), 'power') - 0.5) + extra + b.exit_noise * rng.bell();
  speed = clamp(speed + perk(s.clubs[s.half], 'exit', 0), 38, 114);
  const hard = speed >= b.hard_hit;
  if (hard) addGrudge(s, tuning.grudge.hard_hit);
  return {
    speed, hard,
    launch: clamp(b.launch_base + b.launch_aim * under + b.launch_noise * rng.bell(), -14, 68),
    spray: clamp(sideSign(s) * b.spray_timing * t + b.spray_noise * rng.bell(), -43, 43),
  };
}

function settleCount(s, rng, out, flight, stealFrom) {
  const events = out.events, name = batter(s).name;
  if (out.call === 'ball') {
    s.balls++;
    events.push({ e: 'ball' });
    if (s.balls === 4) { events.push({ e: 'walk', who: name }); takeFirst(s, events); return; }
  } else if (out.call === 'hit_by_pitch') {
    events.push({ e: 'hbp', who: name });
    takeFirst(s, events);
    return;
  } else if (out.call === 'foul') {
    s.strikes = Math.min(s.strikes + 1, 2);
    events.push({ e: 'foul' });
    return;
  } else {
    s.strikes++;
    events.push({ e: 'strike', swinging: out.call === 'whiff' });
  }
  if (s.strikes === 3) {
    events.push({ e: 'strikeout', who: name, swinging: out.call === 'whiff', rage: out.call === 'whiff' ? rng.state % 10 : -1 });
    s.ks[1 - s.half][s.pitcherIndex[1 - s.half]]++;
    s.outs++;
    nextBatter(s);
  }
  if (s.outs === 3) return;
  if (flight.wild) {
    events.push({ e: 'wild_pitch' });
    for (const i of [2, 1, 0]) {
      if (s.bases[i] < 0) continue;
      if (i === 2) scoreRuns(s, 1, events); else s.bases[i + 1] = s.bases[i];
      s.bases[i] = -1;
    }
  } else if (canSteal(s, stealFrom)) steal(s, rng, stealFrom, flight, events);
}

// A runner can steal when the next base is open. 1 = steal second, 2 = steal third.
export const canSteal = (s, from) => (from === 1 || from === 2) && s.bases[from - 1] >= 0 && s.bases[from] < 0;
function steal(s, rng, from, flight, events) {
  const t = tuning.steal, runner = batterAt(s, s.half, s.bases[from - 1]);
  let p = t.base + t.speed * (rating(s, s.half, runner, 'speed') - 0.5) - t.arm * (rating(s, 1 - s.half, fielder(s, 1 - s.half, 1), 'arm') - 0.5);
  p += perk(s.clubs[s.half], 'steal', 0) + (flight.type === 'heat' ? t.heat : t.slow) + (from === 2 ? t.third : 0);
  const ok = rng.chance(p);
  events.push({ e: 'steal', ok, from, who: runner.name });
  if (ok) s.bases[from] = s.bases[from - 1]; else s.outs++;
  s.bases[from - 1] = -1;
}

// Walk or hit batter: only runners with nowhere to go are pushed along.
function takeFirst(s, events) {
  let carry = s.batIndex[s.half];
  for (let i = 0; i < 3; i++) {
    [s.bases[i], carry] = [carry, s.bases[i]];
    if (carry < 0) break;
  }
  nextBatter(s);
  if (carry >= 0) scoreRuns(s, 1, events);
}
function nextBatter(s) {
  const o = s.order[s.half], was = s.batIndex[s.half];
  if (!s.batted.includes(was)) s.batted.push(was);
  if (s.batted.length === 9) s.batted = [];
  s.batIndex[s.half] = o[(o.indexOf(was) + 1) % 9]; s.balls = 0; s.strikes = 0;
}
function scoreRuns(s, n, events) {
  if (n <= 0) return;
  s.score[s.half] += n;
  s.line[s.half][s.line[s.half].length - 1] += n;
  events.push({ e: 'runs', n, side: s.half });
}
function addGrudge(s, n) { if (s.fullScrap) s.grudge = Math.min(s.grudge + n, tuning.grudge.max); }

// ---------------------------------------------------------------- after a ball in play

export function finishLive(s, live) {
  const events = live.events.slice(), side = s.half;
  s.outs = Math.min(s.outs + live.outs, 3);
  s.errors[1 - side] += live.errors;
  if (live.isHit()) s.hits[side]++;
  if (events.some((e) => e.e === 'home_run')) s.slugs[side][s.lineup[side][s.batIndex[side]]]++;
  s.bases = live.finalBases();
  for (const ok of live.dirty) addGrudge(s, tuning.grudge.attempt + (ok ? tuning.grudge.success : 0));
  nextBatter(s);
  scoreRuns(s, live.runs(), events);
  s.rng = live.rng.state;
  return events;
}

// Picks the next phase. Order matters: game over, then third out, then a scrap.
export function afterPlay(s, events) {
  const last = s.inning >= tuning.innings;
  s.lastPlay = sentence(events) || s.lastPlay;
  if (s.half === 1 && last && s.score[1] > s.score[0]) { s.phase = OVER; return; }
  const third = s.outs >= 3;
  if (third) {
    if (last && (s.half === 0 ? s.score[1] > s.score[0] : s.score[0] !== s.score[1])) { s.phase = OVER; return; }
    closeHalf(s);
  }
  if (s.fullScrap && s.grudge >= tuning.grudge.max) {
    s.phase = SCRAP;
    s.afterScrap = third;
    roll(s, (rng) => { s.scrapSeed = rng.next(); });
  } else s.phase = third ? BREAK : prePitch(s);
  for (const e of events) if (e.e === 'home_run' || (e.e === 'takeout' && e.ok) || (e.e === 'lean' && e.ok)) {
    const what = { home_run: `${e.who} goes deep`, takeout: 'Take-out slide breaks up two', lean: 'Leaned in and wore one' }[e.e];
    s.highlights = [...s.highlights, `${what}, inning ${s.inning}`].slice(-3);
  }
}
const TOLD = {
  home_run: (e) => `${e.who} hits a home run`, triple: (e) => `${e.who} triples`, double: (e) => `${e.who} doubles`, single: (e) => `${e.who} singles`, double_play: () => 'Double play', catch: (e) => `${e.by} catches it`,
  tag: (e) => `${e.who} is tagged out`, force: (e) => `${e.who} is out`, error: (e) => `${e.by} drops it`, strikeout: (e) => `${e.who} strikes out`, walk: (e) => `${e.who} walks`, hbp: (e) => `${e.who} is hit by the pitch`,
  steal: (e) => `${e.who} ${e.ok ? 'steals a base' : 'is caught stealing'}`, wild_pitch: () => 'Wild pitch', foul: () => 'Foul ball', strike: () => 'Strike', ball: () => 'Ball',
};
// The one thing worth saying about a play.
const sentence = (events) => { for (const k in TOLD) { const e = events.find((x) => x.e === k); if (e) return TOLD[k](e); } return ''; };
export const prePitch = (s) => (s.half === 0 ? PITCHING : BATTING);
function closeHalf(s) {
  if (s.firedSide >= 0 && halfKey(s) >= s.firedUntil) { s.firedSide = -1; s.firedUntil = -1; }
  s.buffs[s.half] = [0, 0, 0, 0]; s.drills[s.half] = [0, 0, 0, 0];
  s.batted = [];
  s.inning += s.half;
  s.half = 1 - s.half;
  s.line[s.half].push(0);
  s.outs = s.balls = s.strikes = s.loaded = 0;
  s.bases = [-1, -1, -1];
  s.selected = -1;
}
export function leaveBreak(s) { s.phase = s.fullScrap && s.humans[s.half] ? SIGNS : prePitch(s); }

// Sign Lift: the catcher flashes three to five signs. Repeat them and you know the first pitch.
export function signSequence(s) {
  const rng = new Rng(s.rng), t = tuning.sign_lift;
  return Array.from({ length: t.length_min + rng.pick(t.length_max - t.length_min + 1) }, () => rng.pick(4));
}
export function leaveSigns(s, taps) {
  s.signReward = Array.isArray(taps) && taps.join() === signSequence(s).join();
  s.phase = prePitch(s);
}

// ---------------------------------------------------------------- the scrap

// How the computer does in each exchange: a timing error per round (1 = edge of the sweet spot).
export function scrapCpu(s) {
  const rng = new Rng(s.scrapSeed);
  return Array.from({ length: tuning.scrap.exchanges }, () => (rng.chance(tuning.cpu.scrap_success) ? rng.between(0, 0.9) : rng.between(1.1, 3)));
}
export function scrapScore(away, home) {
  const pips = [0, 0], total = [0, 0];
  for (let i = 0; i < Math.min(away.length, home.length); i++) {
    [away, home].forEach((row, side) => { const e = Math.abs(row[i]); total[side] += e; pips[side] += e <= 1; });
    if (Math.max(...pips) >= tuning.scrap.wins || i + 1 >= tuning.scrap.exchanges) {
      // Level on pips: the steadier hand takes it, so a scrap always has a winner.
      return { pips, winner: pips[0] > pips[1] || (pips[0] === pips[1] && total[0] < total[1]) ? 0 : 1 };
    }
  }
  return { pips, winner: -1 };
}
export function finishScrap(s, winner) {
  s.grudge = 0;
  s.firedSide = winner;
  s.firedUntil = halfKey(s) + (winner === s.half ? 0 : 1);
  if (s.humans[winner] && !s.humans[1 - winner]) s.tough[winner] = Math.min(s.tough[winner] + 1, tuning.scrap.tough_max);
  s.highlights = [...s.highlights, `${club(s, winner).short} won the scrap`].slice(-3);
  s.phase = s.afterScrap ? BREAK : prePitch(s);
  s.afterScrap = false;
}

// ---------------------------------------------------------------- the computer player

export function cpuPitch(s) {
  if (s.stamina[1 - s.half] < tuning.stamina.cpu_change) changePitcher(s);
  return roll(s, (rng) => {
    const behind = s.balls - s.strikes;
    const type = rng.chance(0.4 + 0.1 * behind) ? PITCHES[0] : PITCHES[1 + rng.pick(2)];
    const size = behind > 0 ? 1.28 : s.strikes === 2 ? 1.55 : 1.42;
    const x = rng.between(-size, size), y = rng.between(-size, size);
    const error = clamp((rng.bell() * tuning.cpu.release_sd) / cpuSkill(s), -1, 1), power = rng.between(0.3, 0.7);
    return { type, x, y, error, power, load: canLoad(s) && rng.chance(tuning.cpu.load_chance) };
  });
}
export function cpuBat(s, flight) {
  const c = tuning.cpu, out = { do: 'take', t: 0, x: 0, y: 0 };
  return roll(s, (rng) => {
    const far = Math.max(Math.abs(flight.x), Math.abs(flight.y)), bend = Math.hypot(flight.breakX, flight.breakY);
    let at = far <= 1 ? c.swing_zone : lerp(c.swing_edge, c.swing_far, clamp((far - 1) / 0.6, 0, 1));
    at += s.strikes === 2 ? 0.12 : s.balls === 3 ? -0.15 : 0;
    if (canLean(s, flight) && !isStrike(flight) && rng.chance(c.lean_chance)) {
      out.do = 'lean';
      out.t = rng.chance(c.lean_success) ? 0 : 2;
    } else if (!flight.wild && rng.chance(at)) {
      let hard = c.corner_penalty * far + c.break_penalty * bend - 0.35 * (rating(s, s.half, batter(s), 'contact') - 0.5);
      hard += c.speed_penalty * (tuning.pitches[flight.type].time / flight.time - 1);
      const ease = (swingWindow(s) / tuning.batting.swing_window) * cpuSkill(s);
      out.do = 'swing';
      out.t = (rng.bell() * (c.timing_sd + hard)) / ease;
      out.x = flight.x + (rng.bell() * (c.aim_sd + hard * 0.5) * 0.7) / cpuSkill(s);
      out.y = flight.y + (rng.bell() * (c.aim_sd + hard * 0.5) * 0.7) / cpuSkill(s);
    }
    return out;
  });
}
export const cpuSteal = (s) => roll(s, (rng) => {
  for (const from of [2, 1]) {
    if (canSteal(s, from) && s.outs < 2 && rating(s, s.half, batterAt(s, s.half, s.bases[from - 1]), 'speed') > 0.6 && rng.chance(tuning.cpu.steal_chance)) return from;
  }
  return 0;
});
