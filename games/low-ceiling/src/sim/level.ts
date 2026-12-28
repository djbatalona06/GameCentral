// Turns a Tiled map (.tmj, JSON) into the simple shapes the rules use. No graphics in here.
// Object types and their properties are listed in docs/CONVENTIONS.md.
import { LEVEL, type Archetype } from "./tuning";

export interface Box {
  id: number; x0: number; y0: number; x1: number; y1: number;
  z0: number; z1: number; kind: string; skin: string; hide: boolean;
}
export interface Zone { kind: "light" | "puddle" | "crowd" | "water"; x: number; y: number; rx: number; ry: number; z: number; round: boolean }
export interface Climb { x: number; y: number; z0: number; z1: number; tx: number; ty: number }
export interface GuardSpawn { id: number; type: Archetype; path: { x: number; y: number }[]; z: number; wait: number; loop: boolean; face: number; name: string }
export interface Objective { id: string; kind: "take" | "tamper" | "target"; step: number; label: string; x: number; y: number; z: number; secs: number }
export interface Hint { x: number; y: number; r: number; z: number; text: string }
export interface Letter { id: string; x: number; y: number; z: number; text: string }
export interface Deco { kind: string; x: number; y: number; z: number }
export interface Level {
  id: string; w: number; h: number; boxes: Box[]; zones: Zone[]; climbs: Climb[]; guards: GuardSpawn[];
  objectives: Objective[]; hints: Hint[]; letters: Letter[]; deco: Deco[];
  spawn: { x: number; y: number; z: number }; exit: { x: number; y: number; z: number };
  dry: number; wet: number; firstRain: number; par: number;
}

interface TmjObject {
  id: number; name: string; type: string; x: number; y: number; width: number; height: number;
  ellipse?: boolean; polyline?: { x: number; y: number }[];
  properties?: { name: string; value: unknown }[];
}
export interface Tmj {
  width: number; height: number; tilewidth: number;
  layers: { name: string; type: string; objects?: TmjObject[] }[];
  properties?: { name: string; value: unknown }[];
}

const bag = (p?: { name: string; value: unknown }[]) => Object.fromEntries((p ?? []).map((q) => [q.name, q.value])) as Record<string, any>;

export function parseLevel(id: string, map: Tmj): Level {
  const u = map.tilewidth;
  const meta = bag(map.properties);
  const level: Level = {
    id, w: map.width, h: map.height, boxes: [], zones: [], climbs: [], guards: [], objectives: [], hints: [], letters: [], deco: [],
    spawn: { x: 1, y: 1, z: 0 }, exit: { x: 1, y: 1, z: 0 },
    dry: meta.dry ?? 40, wet: meta.wet ?? 20, firstRain: meta.firstRain ?? 30, par: meta.par ?? 240,
  };
  const later: { x: number; y: number }[] = [];
  for (const layer of map.layers) for (const o of layer.objects ?? []) {
    const p = bag(o.properties);
    const x = o.x / u, y = o.y / u, w = o.width / u, h = o.height / u;
    const z = (p.z ?? 0) * LEVEL;
    const at = { x, y, z };
    switch (o.type) {
      case "building":
      case "prop": {
        const z1 = o.type === "building" ? p.levels * LEVEL : z + p.tall;
        level.boxes.push({ id: o.id, x0: x, y0: y, x1: x + w, y1: y + h, z0: z, z1, kind: o.type === "building" ? "building" : o.name, skin: p.skin ?? "", hide: !!p.hide });
        break;
      }
      case "light": case "puddle": case "crowd": case "water":
        level.zones.push({ kind: o.type, x: x + w / 2, y: y + h / 2, rx: w / 2, ry: h / 2, z, round: !!o.ellipse });
        break;
      case "pipe": later.push({ x, y }); break;
      case "guard":
        level.guards.push({
          id: o.id, type: p.archetype, z, wait: p.wait ?? 1.5, loop: !!p.loop, face: ((p.face ?? 90) * Math.PI) / 180, name: o.name,
          path: (o.polyline ?? [{ x: 0, y: 0 }]).map((q) => ({ x: x + q.x / u, y: y + q.y / u })),
        });
        break;
      case "objective":
        level.objectives.push({ id: o.name, kind: p.kind, step: p.step ?? 1, label: p.label, secs: p.secs ?? 1, ...at });
        break;
      case "hint": level.hints.push({ ...at, r: p.r ?? 2, text: p.text }); break;
      case "letter": level.letters.push({ id: o.name, text: p.text, ...at }); break;
      case "spawn": level.spawn = at; break;
      case "exit": level.exit = at; break;
      case "tree": case "lamp": case "mast": level.deco.push({ kind: o.type, ...at }); break;
      case "road": case "sign": break; // paint only
      default: throw new Error(`${id}: unknown object type "${o.type}" (object ${o.id})`);
    }
  }
  // A pipe is placed just outside a wall. Work out which roof it leads to.
  for (const p of later) {
    let best: { d: number; c: Climb } | null = null;
    for (const b of level.boxes) {
      if (b.kind !== "building") continue;
      const cx = Math.max(b.x0, Math.min(b.x1, p.x)), cy = Math.max(b.y0, Math.min(b.y1, p.y));
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d > 0.9 || d === 0) continue;
      const c = { x: p.x, y: p.y, z0: 0, z1: b.z1, tx: cx + ((cx - p.x) / d) * 0.6, ty: cy + ((cy - p.y) / d) * 0.6 };
      if (!best || d < best.d) best = { d, c };
    }
    if (!best) throw new Error(`${id}: pipe at ${p.x},${p.y} is not next to a building`);
    for (const b of level.boxes) if (p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1 && b.z1 < best.c.z1) best.c.z0 = Math.max(best.c.z0, b.z1);
    level.climbs.push(best.c);
  }
  return level;
}
