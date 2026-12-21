// One trip into the vault. Plain data plus functions that change it, so the whole thing can be
// saved after every tap and tested without a screen. Each function returns false if not allowed.
import { score, solve, wrap, type Outcome, type Stops } from "./reels";
import { DRAFTABLE, START_STRIPS, SYMBOLS, type Sym } from "./symbols";

export type Intent = { kind: "attack" | "guard" | "curse"; amount: number };
export type EnemyId = "tick" | "lantern" | "locksmith" | "ambusher" | "warden" | "choir" | "heart";

interface EnemyDef { name: string; hp: number; pattern: Intent[] }
const atk = (amount: number): Intent => ({ kind: "attack", amount });
const guard = (amount: number): Intent => ({ kind: "guard", amount });
const curse: Intent = { kind: "curse", amount: 1 };

/** Enemies repeat their pattern in order. Numbers are for floor 1 and grow with depth. */
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  tick: { name: "Clockwork Tick", hp: 46, pattern: [atk(8), atk(8), atk(13)] },
  lantern: { name: "Gloom Lantern", hp: 52, pattern: [atk(7), curse, atk(12)] },
  locksmith: { name: "Hollow Locksmith", hp: 48, pattern: [guard(8), atk(12), atk(9)] },
  ambusher: { name: "Vault Stalker", hp: 0, pattern: [] },
  warden: { name: "The Brass Warden", hp: 88, pattern: [atk(10), guard(10), atk(17)] },
  choir: { name: "The Glass Choir", hp: 90, pattern: [curse, atk(12), atk(12), atk(16)] },
  heart: { name: "The Vault Heart", hp: 100, pattern: [atk(12), curse, guard(13), atk(20)] },
};
const GRUNTS: EnemyId[] = ["tick", "lantern", "locksmith"];
const BOSSES: EnemyId[] = ["warden", "choir", "heart"];

export const MAX_HP = 60;
export const CHARGES = 2;
export const FIGHTS = 3;
export const LAST_FLOOR = 3;
export const MANA_FULL = 10;
export const BOLT = 15;
export const MAX_DOUBLES = 3;
export const FLOOR_HEAL = 15;
export const PRICE = { purge: 40, heal: 25 };
export const HEAL_AMOUNT = 15;
export const MIN_STRIP = 6;

export type Phase = "ready" | "spun" | "reward" | "workshop" | "won" | "dead";

export interface Run {
  version: 1;
  rng: number;
  phase: Phase;
  floor: number;
  fight: number;
  hp: number;
  mana: number;
  gold: number;
  /** Prize for the last win. Not yours until banked. */
  pot: number;
  doubles: number;
  /** Damage needed in the one ambush spin, or 0 in a normal fight. */
  ambush: number;
  enemy: { id: EnemyId; hp: number; maxHp: number; block: number; step: number };
  strips: Sym[][];
  stops: Stops;
  held: [boolean, boolean, boolean];
  charges: number;
  picks: number;
  offer: Sym[];
}

/** mulberry32, with its state kept in the save so closing the game cannot change your luck. */
function random(run: Run): number {
  run.rng = (run.rng + 0x6d2b79f5) >>> 0;
  let t = run.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (run: Run, n: number) => Math.floor(random(run) * n);

const hpScale = (floor: number) => 1 + 0.6 * (floor - 1);
const hitScale = (floor: number) => 1 + 0.35 * (floor - 1);
export const ambushDamage = (run: Run) => 6 + 2 * run.floor;
export const ambushTarget = (run: Run) => 18 + 6 * run.floor + 8 * run.doubles;

export function newRun(seed: number): Run {
  const run: Run = {
    version: 1, rng: seed >>> 0, phase: "ready", floor: 1, fight: 0, hp: MAX_HP, mana: 0, gold: 0, pot: 0, doubles: 0, ambush: 0,
    enemy: { id: "tick", hp: 0, maxHp: 0, block: 0, step: 0 },
    strips: START_STRIPS.map((s) => [...s]), stops: [0, 1, 1], held: [false, false, false], charges: CHARGES, picks: 0, offer: [],
  };
  startFight(run);
  return run;
}

function startFight(run: Run) {
  const id = run.fight === FIGHTS - 1 ? BOSSES[(run.floor - 1) % BOSSES.length] : GRUNTS[(run.floor - 1 + run.fight) % GRUNTS.length];
  const hp = Math.round(ENEMIES[id].hp * hpScale(run.floor));
  run.enemy = { id, hp, maxHp: hp, block: 0, step: 0 };
  startTurn(run);
}

function startTurn(run: Run) {
  run.phase = "ready";
  run.held = [false, false, false];
  run.charges = CHARGES;
}

export function intent(run: Run): Intent {
  const { pattern } = ENEMIES[run.enemy.id];
  const next = pattern[run.enemy.step % pattern.length];
  return next.kind === "curse" ? next : { ...next, amount: Math.round(next.amount * hitScale(run.floor)) };
}

export const preview = (run: Run): Outcome => score(run.strips, run.stops);

/** Spins every reel that is not held. The result is final here, before any animation. */
export function spin(run: Run): boolean {
  if (run.phase === "spun") {
    if (run.charges < 1 || run.held.every(Boolean)) return false;
    run.charges--;
  } else if (run.phase !== "ready") return false;
  run.strips.forEach((strip, r) => { if (!run.held[r]) run.stops[r] = pick(run, strip.length); });
  run.phase = "spun";
  return true;
}

export function toggleHold(run: Run, reel: number): boolean {
  if (run.phase !== "spun" || run.charges < 1) return false;
  run.held[reel] = !run.held[reel];
  return true;
}

export function nudge(run: Run, reel: number, by: 1 | -1): boolean {
  if (run.phase !== "spun" || run.charges < 1) return false;
  run.charges--;
  run.stops[reel] = wrap(run.strips[reel], run.stops[reel] + by);
  return true;
}

export interface StrikeResult { outcome: Outcome; dealt: number; enemy: Intent | null; taken: number; ambush: "won" | "lost" | null }

export function strike(run: Run): StrikeResult | false {
  if (run.phase !== "spun") return false;
  const outcome = preview(run);
  if (run.ambush) return strikeAmbush(run, outcome);

  run.hp = Math.min(MAX_HP, run.hp + outcome.heal);
  run.mana = Math.min(MANA_FULL, run.mana + outcome.mana);
  run.pot += outcome.gold;
  const dealt = hitEnemy(run, outcome.damage);
  if (run.enemy.hp === 0) {
    // Winning blow: your own Skulls can hurt but never steal the win.
    const taken = Math.min(outcome.hurt, run.hp - 1);
    run.hp -= taken;
    winFight(run);
    return { outcome, dealt, enemy: null, taken, ambush: null };
  }
  const move = intent(run);
  run.enemy.block = 0;
  let taken = outcome.hurt;
  if (move.kind === "attack") taken += Math.max(0, move.amount - outcome.block);
  if (move.kind === "guard") run.enemy.block = move.amount;
  if (move.kind === "curse") run.strips[pick(run, 3)].push("hex");
  run.enemy.step++;
  hurt(run, taken);
  if (run.hp > 0) startTurn(run);
  return { outcome, dealt, enemy: move, taken, ambush: null };
}

function strikeAmbush(run: Run, outcome: Outcome): StrikeResult {
  const won = outcome.damage >= run.ambush;
  run.ambush = 0;
  if (won) {
    run.pot *= 2;
    run.doubles++;
    run.phase = "reward";
    return { outcome, dealt: outcome.damage, enemy: null, taken: 0, ambush: "won" };
  }
  const taken = ambushDamage(run);
  run.pot = 0;
  hurt(run, taken);
  if (run.hp > 0) moveOn(run);
  return { outcome, dealt: outcome.damage, enemy: null, taken, ambush: "lost" };
}

function hurt(run: Run, amount: number) {
  run.hp = Math.max(0, run.hp - amount);
  if (run.hp === 0) run.phase = "dead";
}

function hitEnemy(run: Run, damage: number): number {
  const blocked = Math.min(run.enemy.block, damage);
  run.enemy.block -= blocked;
  const dealt = Math.min(run.enemy.hp, damage - blocked);
  run.enemy.hp -= dealt;
  return dealt;
}

/** Full mana can be let go at any point in your turn. */
export function castBolt(run: Run): number | false {
  if (run.mana < MANA_FULL || run.ambush || (run.phase !== "ready" && run.phase !== "spun")) return false;
  run.mana = 0;
  const dealt = hitEnemy(run, BOLT);
  if (run.enemy.hp === 0) winFight(run);
  return dealt;
}

function winFight(run: Run) {
  // Hexes leave with the enemy that cast them.
  run.strips = run.strips.map((s) => s.filter((x) => x !== "hex"));
  run.stops = run.stops.map((s, r) => wrap(run.strips[r], s)) as Stops;
  run.pot += (run.fight === FIGHTS - 1 ? 25 : 12) + 4 * run.floor;
  run.doubles = 0;
  run.phase = "reward";
}

export function bank(run: Run): boolean {
  if (run.phase !== "reward") return false;
  run.gold += run.pot;
  run.pot = 0;
  moveOn(run);
  return true;
}

export function doubleDown(run: Run): boolean {
  if (run.phase !== "reward" || run.doubles >= MAX_DOUBLES) return false;
  run.ambush = ambushTarget(run);
  run.enemy = { id: "ambusher", hp: run.ambush, maxHp: run.ambush, block: 0, step: 0 };
  startTurn(run);
  return true;
}

/** The true chance to win the next ambush with your current reels and perfect play. */
export const ambushOdds = (run: Run) => solve(run.strips, (o) => (o.damage >= ambushTarget(run) ? 1 : 0), CHARGES).expected;

function moveOn(run: Run) {
  run.pot = 0;
  if (run.fight < FIGHTS - 1) {
    run.fight++;
    startFight(run);
  } else if (run.floor === LAST_FLOOR) run.phase = "won";
  else openWorkshop(run);
}

/** After opening the vault you can keep going for as long as you last. */
export function goDeeper(run: Run): boolean {
  if (run.phase !== "won") return false;
  openWorkshop(run);
  return true;
}

function openWorkshop(run: Run) {
  run.phase = "workshop";
  run.hp = Math.min(MAX_HP, run.hp + FLOOR_HEAL);
  run.picks = 2;
  dealOffer(run);
}

function dealOffer(run: Run) {
  const pool = [...DRAFTABLE];
  run.offer = [0, 1, 2].map(() => pool.splice(pick(run, pool.length), 1)[0]);
}

export function draft(run: Run, sym: Sym, reel: number): boolean {
  if (run.phase !== "workshop" || run.picks < 1 || !run.offer.includes(sym) || !run.strips[reel]) return false;
  run.strips[reel].splice(pick(run, run.strips[reel].length + 1), 0, sym);
  run.offer = [];
  if (--run.picks) dealOffer(run);
  return true;
}

/** Pay to take one symbol off a reel for good. */
export function purge(run: Run, reel: number, sym: Sym): boolean {
  const strip = run.strips[reel];
  const i = strip?.indexOf(sym) ?? -1;
  if (run.phase !== "workshop" || run.gold < PRICE.purge || i < 0 || strip.length <= MIN_STRIP) return false;
  run.gold -= PRICE.purge;
  strip.splice(i, 1);
  run.stops[reel] = wrap(strip, run.stops[reel]);
  return true;
}

export function buyHeal(run: Run): boolean {
  if (run.phase !== "workshop" || run.gold < PRICE.heal || run.hp >= MAX_HP) return false;
  run.gold -= PRICE.heal;
  run.hp = Math.min(MAX_HP, run.hp + HEAL_AMOUNT);
  return true;
}

export function nextFloor(run: Run): boolean {
  if (run.phase !== "workshop") return false;
  run.floor++;
  run.fight = 0;
  startFight(run);
  return true;
}

/** A save could be damaged or from an old version. Anything odd is ignored rather than crashing. */
export function isRun(x: unknown): x is Run {
  const r = x as Run;
  return !!r && r.version === 1 && typeof r.hp === "number" && !!ENEMIES[r.enemy?.id] && Array.isArray(r.strips) && r.strips.length === 3 &&
    r.strips.every((s, i) => Array.isArray(s) && s.length >= 3 && s.every((y) => y in SYMBOLS) && r.stops?.[i] >= 0 && r.stops[i] < s.length);
}
