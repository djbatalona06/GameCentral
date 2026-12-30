// Map squares to pixels. The camera tilt matches the Blender camera in tools/people.py and tools/city.py,
// so the painted city and the moving people line up exactly.
import type { Box, Level } from "../sim/level";

export const PX = 80;
export const HEAD = 3.8;
/** The city is cut into square tiles this many pixels wide. Must match CHUNK in tools/art.py. */
export const CHUNK = 1040;
const PITCH = (55 * Math.PI) / 180;
export const SY = Math.sin(PITCH), SZ = Math.cos(PITCH);

export const toX = (x: number) => x * PX;
export const toY = (y: number, z: number) => (y * SY - z * SZ + HEAD) * PX;

/** Which sprite column to use for a facing angle, and whether to mirror it. */
export function facing(a: number): { dir: number; flip: boolean } {
  const o = ((Math.round((Math.PI / 2 - a) / (Math.PI / 4)) % 8) + 8) % 8;
  return o <= 4 ? { dir: o, flip: false } : { dir: 8 - o, flip: true };
}

/**
 * Drawing order. Things further down the screen go in front; things standing on a roof go just in
 * front of that roof. Each step up shrinks the step size, so a crate on a roof still sits "inside" it.
 */
export class Layers {
  private keys = new Map<number, { key: number; eps: number }>();
  constructor(private level: Level) {
    for (const b of [...level.boxes].sort((a, c) => a.z0 - c.z0)) {
      const on = level.boxes.find((o) => o !== b && o.kind === "building" && b.z0 > 0.5 && Math.abs(o.z1 - b.z0) < 0.05 && b.x0 >= o.x0 - 0.1 && b.x1 <= o.x1 + 0.1 && b.y0 >= o.y0 - 0.1 && b.y1 <= o.y1 + 0.1);
      const p = on && this.keys.get(on.id);
      this.keys.set(b.id, p ? { key: p.key + p.eps * (b.y1 - on.y0), eps: p.eps * 1e-3 } : { key: b.y1, eps: 1e-3 });
    }
  }
  box(b: Box) { return this.keys.get(b.id)!.key; }
  at(x: number, y: number, z: number) {
    if (z < 0.2) return y;
    let on: Box | null = null;
    for (const b of this.level.boxes) if (Math.abs(b.z1 - z) < 0.25 && x >= b.x0 - 0.05 && x <= b.x1 + 0.05 && y >= b.y0 - 0.05 && y <= b.y1 + 0.05 && (!on || b.z1 > on.z1)) on = b;
    if (!on) return y;
    const k = this.keys.get(on.id)!;
    return k.key + k.eps * (y - on.y0 + 0.02);
  }
}
