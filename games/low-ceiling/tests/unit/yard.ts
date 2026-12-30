// A bare practice yard for testing one rule at a time.
import { parseLevel } from "../../src/sim/level";
import { finishable } from "../../src/sim/fight";
import { DT, idle, Sim, type Input } from "../../src/sim/sim";
import { T, type Upgrades } from "../../src/sim/tuning";

export type Obj = { type: string; x: number; y: number; w?: number; h?: number; name?: string; p?: Record<string, unknown>; line?: [number, number][] };
/** A 30 by 20 empty yard with one guard at (10, 10) facing right, plus whatever a test adds. */
export function yard(objects: Obj[] = [], o: { guard?: string | null; at?: [number, number, number]; wet?: boolean; up?: Upgrades; difficulty?: number; city?: boolean } = {}) {
  const list: Obj[] = [{ type: "spawn", x: o.at?.[0] ?? 14, y: o.at?.[1] ?? 10, p: { z: o.at?.[2] ?? 0 } }, { type: "exit", x: 29, y: 19 }, { type: "objective", name: "far", x: 1, y: 1, p: { kind: "take", label: "x" } }, ...objects];
  if (o.guard !== null) list.push({ type: "guard", x: 10, y: 10, name: "g", p: { archetype: o.guard ?? "walker", face: 0 }, line: [[0, 0], [0.4, 0]] });
  const bag = (p: Record<string, unknown> = {}) => Object.entries(p).map(([name, value]) => ({ name, value }));
  const level = parseLevel("test", {
    width: 30, height: 20, tilewidth: 32, properties: bag({ firstRain: o.wet ? 0 : 9999, wet: 9999, open: !!o.city }),
    layers: [{ name: "all", type: "objectgroup", objects: list.map((q, id) => ({ id, name: q.name ?? "", type: q.type, x: q.x * 32, y: q.y * 32, width: (q.w ?? 0) * 32, height: (q.h ?? 0) * 32, properties: bag(q.p), polyline: q.line?.map(([x, y]) => ({ x: x * 32, y: y * 32 })) })) }],
  });
  return new Sim(level, o.up, o.difficulty ?? 1);
}
export function run(sim: Sim, secs: number, input: Partial<Input> = {}) {
  const kinds: string[] = [];
  for (let t = 0; t < secs; t += DT) { sim.tick({ ...idle(), ...input }); kinds.push(...sim.events.splice(0).map((e) => e.kind)); input = { ...input, usePressed: false, lurePressed: false, hitPressed: false, guardPressed: false }; }
  return kinds;
}

/** Plays a fight. `clever` reads the warnings and finishes openings; the other just hammers Hit. */
export function play(s: Sim, clever: boolean, secs = 60, won = () => s.guards.every((g) => g.down)) {
  let rest = 0;
  for (let t = 0; t < secs && s.status === "play" && !won(); t += DT) {
    const p = s.player, i: Input = idle();
    const near = s.guards.filter((g) => !g.down).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const threat = near.find((g) => g.aim > 0 && Math.hypot(g.x - p.x, g.y - p.y) < 1.7), left = threat ? (1 - threat.aim) * (threat.heavy ? T.fight.heavy : T.fight.windup) : 9;
    rest -= DT;
    if (!clever) i.hitPressed = Math.floor(t / DT) % 9 === 0;
    else if (threat?.heavy && left < 0.2) { const a = Math.atan2(threat.y - p.y, threat.x - p.x) + 1.6; i.x = Math.cos(a); i.y = Math.sin(a); i.guardPressed = true; }
    else if (threat && !threat.heavy && left < 0.22 && p.parry > 0.5) i.guardPressed = true;
    else if (finishable(s) && !p.move) i.hitPressed = true;
    else if (near[0] && left > 0.5 && rest <= 0) {
      const g = near[0], d = Math.hypot(g.x - p.x, g.y - p.y);
      if (d < 1.9) { i.hitPressed = i.hit = true; rest = 0.75; } else { i.x = (g.x - p.x) / d; i.y = (g.y - p.y) / d; }
    } else if (rest > 0.3) i.hit = true;
    s.tick(i);
  }
  return s;
}
