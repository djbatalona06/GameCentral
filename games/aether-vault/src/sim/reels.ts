// Reel maths: what is showing, what it is worth, and the exact odds.
// A "stop" is the strip position on the middle row. The strip wraps round like a real drum.
import { JACKPOT_HEAL, LINE_BONUS, SYMBOLS, type Family, type Sym } from "./symbols";

export type Stops = [number, number, number];

/** Row on each reel (0 top, 2 bottom): three rows, then two diagonals. */
export const LINES: readonly (readonly [number, number, number])[] = [[0, 0, 0], [1, 1, 1], [2, 2, 2], [0, 1, 2], [2, 1, 0]];

export interface Outcome {
  damage: number; block: number; mana: number; hurt: number; gold: number; heal: number;
  lines: { line: number; family: Family }[];
}

const mod = (n: number, m: number) => ((n % m) + m) % m;
export const symAt = (strip: Sym[], stop: number, row: number): Sym => strip[mod(stop + row - 1, strip.length)];
export const wrap = (strip: Sym[], stop: number) => mod(stop, strip.length);

function lineFamily(syms: Sym[]): Family | null {
  const others = syms.map((s) => SYMBOLS[s].family).filter((f) => f !== "star");
  if (!others.length) return "star";
  if (others.some((f) => f !== others[0])) return null;
  return others[0] === "skull" && others.length < 3 ? null : others[0];
}

export function score(strips: Sym[][], stops: Stops): Outcome {
  const total: Record<Family, number> = { sword: 0, shield: 0, mana: 0, skull: 0, star: 0, coin: 0, heart: 0 };
  for (let reel = 0; reel < 3; reel++)
    for (let row = 0; row < 3; row++) {
      const s = SYMBOLS[symAt(strips[reel], stops[reel], row)];
      total[s.family] += s.value;
    }
  const lines: Outcome["lines"] = [];
  LINES.forEach((rows, line) => {
    const family = lineFamily(rows.map((row, reel) => symAt(strips[reel], stops[reel], row)));
    if (family) lines.push({ line, family });
  });
  // Skull lines never help: they neither get nor give the multiplier.
  const combo = lines.filter((l) => l.family !== "skull").length;
  let heal = 0;
  for (const { family } of lines) {
    total[family] += LINE_BONUS[family] * (family === "skull" ? 1 : combo);
    if (family === "star") heal += JACKPOT_HEAL;
  }
  return {
    damage: total.sword + total.star, block: total.shield, mana: total.mana, hurt: total.skull,
    gold: total.coin, heal: total.heart + heal, lines,
  };
}

/**
 * How exciting the last reel is, judged only from the two reels already showing.
 * The result was fixed before the animation began; this never changes it.
 */
export function tension(strips: Sym[][], stops: Stops, last: number): { level: 0 | 1 | 2; chance: number } {
  const others = [0, 1, 2].filter((r) => r !== last);
  const alive = LINES.map((rows) => {
    const [a, b] = others.map((r) => SYMBOLS[symAt(strips[r], stops[r], rows[r])].family);
    return a === "star" && b === "star" ? "star" : a === "skull" || b === "skull" ? null : a === b || a === "star" || b === "star" ? "line" : null;
  });
  if (!alive.includes("star")) return { level: alive.filter(Boolean).length >= 3 ? 1 : 0, chance: 0 };
  let hits = 0;
  strips[last].forEach((_, stop) => {
    const s = [...stops] as Stops;
    s[last] = stop;
    if (score(strips, s).lines.some((l) => l.family === "star")) hits++;
  });
  return { level: 2, chance: hits / strips[last].length };
}

/**
 * Exact average result with perfect use of holds and nudges, for any way of valuing a result.
 * Works backwards: with no charges left you keep what you see; with one more charge you
 * keep it, nudge a reel one step, or hold some reels and respin the rest, whichever averages best.
 */
export function solve(strips: Sym[][], value: (o: Outcome) => number, charges: number) {
  const [A, B, C] = strips.map((s) => s.length);
  const at = (a: number, b: number, c: number) => (a * B + b) * C + c;
  const keep = new Float64Array(A * B * C);
  for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) for (let c = 0; c < C; c++) keep[at(a, b, c)] = value(score(strips, [a, b, c]));

  /** respins[mask] = average when the reels in `mask` are held and the rest spin again. */
  const averages = (v: Float64Array) =>
    [0, 1, 2, 3, 4, 5, 6].map((mask) => {
      const sum = new Float64Array(v.length), n = v.length;
      const key = (a: number, b: number, c: number) => at(mask & 1 ? a : 0, mask & 2 ? b : 0, mask & 4 ? c : 0);
      const spins = n / ((mask & 1 ? A : 1) * (mask & 2 ? B : 1) * (mask & 4 ? C : 1));
      for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) for (let c = 0; c < C; c++) sum[key(a, b, c)] += v[at(a, b, c)] / spins;
      return (s: Stops) => sum[key(...s)];
    });

  type Move = { type: "keep" } | { type: "respin"; mask: number } | { type: "nudge"; reel: number; by: 1 | -1 };
  const values = [keep], avgs = [averages(keep)];
  const best = (stops: Stops, left: number): [number, Move] => {
    let top = keep[at(...stops)], move: Move = { type: "keep" };
    if (left > 0) {
      avgs[left - 1].forEach((avg, mask) => { const v = avg(stops); if (v > top + 1e-9) { top = v; move = { type: "respin", mask }; } });
      for (let reel = 0; reel < 3; reel++) for (const by of [1, -1] as const) {
        const s = [...stops] as Stops;
        s[reel] = wrap(strips[reel], s[reel] + by);
        const v = values[left - 1][at(...s)];
        if (v > top + 1e-9) { top = v; move = { type: "nudge", reel, by }; }
      }
    }
    return [top, move];
  };
  for (let k = 1; k <= charges; k++) {
    const next = new Float64Array(keep.length);
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) for (let c = 0; c < C; c++) next[at(a, b, c)] = best([a, b, c], k)[0];
    values.push(next);
    avgs.push(averages(next));
  }
  return { expected: avgs[charges][0]([0, 0, 0]), move: (stops: Stops, left: number) => best(stops, left)[1] };
}
