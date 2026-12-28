// Guard route-finding: A* on a half-square grid, one grid per floor height.
// ponytail: a plain grid is quick enough up to the city's 146 squares, helped by giving up after LIMIT steps; swap in a navmesh for anything wider.
import type { World } from "./world";

type P = { x: number; y: number };
const C = 0.5, LIMIT = 9000;

export class Nav {
  private w: number; private h: number; private grids = new Map<number, Uint8Array>();
  constructor(private world: World) {
    this.w = Math.ceil(world.level.w / C);
    this.h = Math.ceil(world.level.h / C);
  }

  private grid(z: number) {
    let g = this.grids.get(z);
    if (!g) {
      g = new Uint8Array(this.w * this.h);
      for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) g[j * this.w + i] = this.world.canStand((i + 0.5) * C, (j + 0.5) * C, z, 0.26) ? 1 : 0;
      this.grids.set(z, g);
    }
    return g;
  }

  /** Closest walkable cell to a point, searching outwards. */
  private nearest(g: Uint8Array, p: P): number {
    const ci = Math.floor(p.x / C), cj = Math.floor(p.y / C);
    for (let r = 0; r < 14; r++) {
      let best = -1, bd = 1e9;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= this.w || j >= this.h || !g[j * this.w + i]) continue;
        const d = ((i + 0.5) * C - p.x) ** 2 + ((j + 0.5) * C - p.y) ** 2;
        if (d < bd) { bd = d; best = j * this.w + i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Points to walk through from a to b, or as near to b as the floor allows. */
  path(a: P, b: P, z: number): P[] {
    const g = this.grid(z), W = this.w;
    const s = this.nearest(g, a), t = this.nearest(g, b);
    if (s < 0 || t < 0) return [];
    const ti = t % W, tj = (t / W) | 0;
    const est = (n: number) => { const dx = Math.abs((n % W) - ti), dy = Math.abs(((n / W) | 0) - tj); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
    const cost = new Map<number, number>([[s, 0]]), from = new Map<number, number>(), done = new Set<number>();
    const heap: [number, number][] = [[est(s), s]];
    let near = s;
    while (heap.length) {
      const n = pop(heap);
      if (done.has(n)) continue;
      done.add(n);
      if (est(n) < est(near)) near = n;
      if (n === t || done.size > LIMIT) break;
      const i = n % W, j = (n / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ni = i + di, nj = j + dj, m = nj * W + ni;
        if ((!di && !dj) || ni < 0 || nj < 0 || ni >= W || nj >= this.h || !g[m] || done.has(m)) continue;
        if (di && dj && (!g[j * W + ni] || !g[nj * W + i])) continue; // no cutting corners
        const c = cost.get(n)! + (di && dj ? 1.41 : 1);
        if (c < (cost.get(m) ?? 1e9)) { cost.set(m, c); from.set(m, n); push(heap, [c + est(m), m]); }
      }
    }
    const out: P[] = [];
    for (let n: number | undefined = near; n !== undefined && n !== s; n = from.get(n)) out.push({ x: ((n % W) + 0.5) * C, y: (((n / W) | 0) + 0.5) * C });
    out.reverse();
    if (near === t && this.world.canStand(b.x, b.y, z, 0.26)) out.push({ x: b.x, y: b.y });
    return this.smooth(a, out, z);
  }

  private smooth(a: P, pts: P[], z: number): P[] {
    const out: P[] = [];
    let cur = a;
    for (let i = 0; i < pts.length;) {
      let k = Math.min(pts.length - 1, i + 16);
      while (k > i && !this.straight(cur, pts[k], z)) k--;
      out.push((cur = pts[k]));
      i = k + 1;
    }
    return out;
  }

  private straight(a: P, b: P, z: number) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2);
    for (let i = 1; i <= n; i++) if (!this.world.canStand(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, z, 0.24)) return false;
    return true;
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.length;
  h.push(v);
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= v[0]) break; h[i] = h[p]; i = p; }
  h[i] = v;
}
function pop(h: [number, number][]): number {
  const top = h[0][1], v = h.pop()!;
  if (h.length) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++;
      if (h[c][0] >= v[0]) break;
      h[i] = h[c]; i = c;
    }
    h[i] = v;
  }
  return top;
}
