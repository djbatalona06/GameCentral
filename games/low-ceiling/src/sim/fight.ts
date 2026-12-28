// Fighting. The aim is never to wear someone down: it is to knock them off balance, then finish it with one takedown.
// Read a blow, parry or dodge it, spend the opening. Nothing here holds the player still for more than 0.4 seconds.
import type { Guard } from "./guard";
import type { Input, Sim } from "./sim";
import { T } from "./tuning";
import type { MoveKind } from "./world";

const F = T.fight;
export type Blow = "jab" | "sweep" | "kick";
export const isBlow = (k?: MoveKind): k is Blow => k === "jab" || k === "sweep" || k === "kick";

// ---- the takedown bank ----
export type Tool = "hands" | "tube";
export type Mood = "calm" | "open" | "chain";
export type Side = "front" | "back" | "above" | "below";
export type TakedownId = "hold" | "tap" | "throw" | "spin" | "trip" | "stomp" | "pull";
/** Which finish fits: how the guard is doing, where the player is, and what is in the player's hands. */
export const BANK: Record<Mood, Record<Side, Record<Tool, TakedownId>>> = {
  calm: { front: { hands: "throw", tube: "spin" }, back: { hands: "hold", tube: "tap" }, above: { hands: "stomp", tube: "stomp" }, below: { hands: "pull", tube: "pull" } },
  open: { front: { hands: "throw", tube: "spin" }, back: { hands: "trip", tube: "tap" }, above: { hands: "stomp", tube: "stomp" }, below: { hands: "pull", tube: "pull" } },
  chain: { front: { hands: "trip", tube: "spin" }, back: { hands: "hold", tube: "tap" }, above: { hands: "stomp", tube: "stomp" }, below: { hands: "pull", tube: "pull" } },
};
export const TAKEDOWN_SECS: Record<TakedownId, number> = { hold: 0.32, tap: 0.26, throw: 0.38, spin: 0.34, trip: 0.32, stomp: 0.38, pull: 0.34 };

const angle = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
export function sideOf(sim: Sim, g: Guard): Side {
  const p = sim.player, up = p.z - g.z;
  if (up > 0.6) return "above";
  if (p.grip || up < -0.6) return "below";
  return angle(Math.atan2(p.y - g.y, p.x - g.x) - g.face) < 1.6 ? "front" : "back";
}

/** Someone who can be finished right now: off balance, or next in a chain. */
export function finishable(sim: Sim): { guard: Guard; mood: Mood } | null {
  const p = sim.player;
  if (p.hidden || (p.move && !isBlow(p.move.kind))) return null;
  let best: { guard: Guard; mood: Mood } | null = null, bd = 99;
  for (const guard of sim.guards) {
    if (guard.down || guard.flies || Math.abs(guard.z - p.z) > 0.4) continue;
    const d = Math.hypot(guard.x - p.x, guard.y - p.y), chain = p.chain > 0 && guard.state === "chase" && guard.type !== "auditor";
    if (guard.open > 0 ? d > F.sweep.reach + 0.5 : !chain || d > F.chainReach) continue;
    if (d > 1.6 && !sim.world.sees(p.x, p.y, p.z + 0.9, guard.x, guard.y, guard.z + 0.9)) continue;
    const score = d - (guard.open > 0 ? 9 : 0);
    if (score < bd) { bd = score; best = { guard, mood: guard.open > 0 && p.chain <= 0 ? "open" : "chain" }; }
  }
  return best;
}

export function takedown(sim: Sim, g: Guard, mood: Mood) {
  const p = sim.player, side = sideOf(sim, g), id = BANK[mood][side][p.tool];
  const a = Math.atan2(g.y - p.y, g.x - p.x), d = Math.hypot(g.x - p.x, g.y - p.y), secs = TAKEDOWN_SECS[id];
  p.face = a; p.finish = id; p.tool = p.tool === "hands" ? "tube" : "hands"; // never the same finish twice running
  p.chain = F.chain; p.parry = 9;
  if (side === "above") { p.sneaking = true; sim.begin({ kind: "drop", x: g.x, y: g.y, z: g.z, secs }); }
  else if (side === "below") { g.x = p.x; g.y = p.y; g.z = Math.max(0, sim.world.support(p.x, p.y, p.z)); g.gone = true; }
  else {
    const near = Math.max(0, d - 0.7), x = p.x + Math.cos(a) * near, y = p.y + Math.sin(a) * near;
    const ok = sim.world.canStand(x, y, p.z, 0.2);
    sim.begin({ kind: "takedown", x: ok ? x : p.x, y: ok ? y : p.y, z: p.z, secs });
  }
  sim.fell(g);
  sim.emit("takedown", g.x, g.y, g.z, 0, id);
  sim.noise(g.x, g.y, g.z, T.noise.takedown);
}

// ---- hitting ----
/** Who a blow would go for: the nearest guard, favouring the way you are pushing. */
function aimed(sim: Sim, reach: number, dir: number): Guard | null {
  const p = sim.player;
  let best: Guard | null = null, bd = 99;
  for (const g of sim.guards) {
    if (g.down || g.flies || Math.abs(g.z - p.z) > 0.6) continue;
    const d = Math.hypot(g.x - p.x, g.y - p.y), off = angle(Math.atan2(g.y - p.y, g.x - p.x) - dir);
    if (d > reach || (off > 1.9 && d > 1.2)) continue;
    if (d + off * 0.8 < bd) { bd = d + off * 0.8; best = g; }
  }
  return best;
}

export function strike(sim: Sim, kind: Blow, input: Input) {
  const p = sim.player, b = F[kind], dir = Math.hypot(input.x, input.y) > 0.3 ? Math.atan2(input.y, input.x) : p.face;
  const g = aimed(sim, b.reach + 1.1, dir), a = g ? Math.atan2(g.y - p.y, g.x - p.x) : dir;
  const go = g ? Math.max(0, Math.hypot(g.x - p.x, g.y - p.y) - 0.85) : 0.3, x = p.x + Math.cos(a) * go, y = p.y + Math.sin(a) * go;
  const ok = sim.world.canStand(x, y, p.z);
  p.face = a; p.struck = false; p.turtle = 0; p.crime = 3;
  sim.streak = sim.streak.kind === kind ? { kind, n: sim.streak.n + 1 } : { kind, n: 1 };
  sim.begin({ kind, x: ok ? x : p.x, y: ok ? y : p.y, z: p.z, secs: b.secs });
}

/** The moment a blow connects. */
export function connect(sim: Sim, kind: Blow) {
  const p = sim.player, b = F[kind];
  let any = false;
  for (const g of sim.guards) {
    if (g.down || g.flies || Math.abs(g.z - p.z) > 0.6 || Math.hypot(g.x - p.x, g.y - p.y) > b.reach) continue;
    if (angle(Math.atan2(g.y - p.y, g.x - p.x) - p.face) > (kind === "sweep" ? 1.5 : 0.8)) continue;
    any = true;
    hit(sim, g, kind);
    if (kind !== "sweep") break;
  }
  if (any) { p.counter = 0; sim.crowd.scare(p.x, p.y, p.z); }
}

function hit(sim: Sim, g: Guard, kind: Blow) {
  const p = sim.player, calm = g.state !== "chase", dazed = g.stun > 0 || g.open > 0;
  if (!calm && !dazed && sim.streak.n > F.seen[kind]) { // same trick again: they step back and answer
    g.shove(p.face, 0.7); g.aim = Math.max(g.aim, 0.35);
    sim.emit("read", g.x, g.y, g.z);
    return;
  }
  if (g.type === "auditor" && kind === "jab" && !calm && !dazed && g.aim === 0 && !p.counter) { sim.emit("block", g.x, g.y, g.z); return; } // behind their clipboard: sweep it aside
  const trap = kind === "kick" && (calm || dazed || g.balance <= F.balance[g.type] / 2) ? sim.world.hazard(g.x, g.y, g.z, Math.cos(p.face), Math.sin(p.face)) : null;
  if (trap) { shove(sim, g, trap); return; }
  const n = (F[kind].hit + (dazed ? 1 : 0)) * (p.counter > 0 || calm ? 2 : 1);
  g.off(n);
  sim.emit("hit", g.x, g.y, g.z, n, kind);
  sim.noise(g.x, g.y, g.z, T.noise.takedown);
  if (kind === "kick") g.shove(p.face, F.push);
  g.anger();
}

/** Someone the player could push into a wall, off an edge or into the water right now. */
export function shovable(sim: Sim): { guard: Guard; trap: NonNullable<ReturnType<Sim["world"]["hazard"]>> } | null {
  const p = sim.player;
  if (p.hidden || p.move || p.grip) return null;
  for (const guard of sim.guards) {
    const d = Math.hypot(guard.x - p.x, guard.y - p.y);
    if (guard.down || guard.flies || d > F.kick.reach || Math.abs(guard.z - p.z) > 0.4 || guard.state !== "chase") continue;
    if (guard.balance > F.balance[guard.type] / 2 && guard.stun <= 0) continue;
    const trap = sim.world.hazard(guard.x, guard.y, guard.z, (guard.x - p.x) / (d || 1), (guard.y - p.y) / (d || 1));
    if (trap) return { guard, trap };
  }
  return null;
}
export function shove(sim: Sim, g: Guard, trap: { kind: "wall" | "edge" | "water"; x: number; y: number; z: number }) {
  const p = sim.player;
  p.face = Math.atan2(g.y - p.y, g.x - p.x); p.chain = F.chain; p.crime = 3;
  if (!p.move) { p.struck = true; sim.begin({ kind: "kick", x: p.x, y: p.y, z: p.z, secs: F.kick.secs }); }
  g.x = trap.x; g.y = trap.y; g.z = Math.max(0, trap.z); g.gone = trap.kind !== "wall"; g.wet = trap.kind === "water";
  sim.fell(g);
  sim.emit(trap.kind === "water" ? "splash" : "slam", g.x, g.y, g.z, 0, trap.kind);
  sim.noise(g.x, g.y, g.z, T.noise.land + 1.2);
}

// ---- being hit ----
/** A blow or a bolt reaches the player. Returns true if it hurt. */
export function defend(sim: Sim, by: Guard, heavy: boolean, bolt: boolean): boolean {
  const p = sim.player, m = p.move;
  if (m?.kind === "dodge") {
    if (m.t * m.secs < F.perfectDodge) { p.counter = F.counter; sim.emit("perfect", p.x, p.y, p.z, 0, "dodge"); }
    return false;
  }
  if (m && !isBlow(m.kind)) return false; // too quick to grab mid-jump
  if (p.grip && !bolt) return false;
  const perfect = p.parry < F.perfect;
  if (!heavy && p.parry < F.parry && (perfect || !bolt)) {
    p.face = Math.atan2(by.y - p.y, by.x - p.x); p.parry = 9; p.safe = 0.35;
    sim.emit(perfect ? "perfect" : "parry", p.x, p.y, p.z, 0, bolt ? "bolt" : "parry");
    if (!bolt) { if (perfect) by.off(99); else { by.stun = F.stun; by.off(F.parryHit); } }
    return false;
  }
  p.move = null; // a blow that lands breaks off your own
  return true;
}

/** Turning turtle works until they notice: each block in a row makes an unblockable blow more likely. */
export const heavyChance = (type: string, turtle: number) => (type === "auditor" ? 0.35 : 0.15) + turtle * 0.2;
