// Draws the reels and the sparks. It is told where the reels will stop and only performs the
// journey there: nothing in this file can change a result.
import { symArt } from "./art";
import { play } from "./feel";
import { LINES, symAt, wrap, type Stops } from "./sim/reels";
import type { Sym } from "./sim/symbols";

const NEON = ["#ff5c8a", "#6ff2d0", "#ffd45e"];
interface Spark { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string }
interface Trip { from: number; dist: number; start: number; ms: number; slow: number; heat: boolean; tick: number; done: boolean }

export class Machine {
  strips: Sym[][] = [[], [], []];
  held = [false, false, false];
  lines: number[] = [];
  calm = false;
  private pos = [0, 0, 0];
  private bounce = [0, 0, 0];
  private trips: (Trip | null)[] = [null, null, null];
  private finish: (() => void) | null = null;
  private sparks: Spark[] = [];
  private sprites = new Map<Sym, HTMLCanvasElement>();
  private images = new Map<Sym, HTMLImageElement>();
  private g: CanvasRenderingContext2D;
  private f: CanvasRenderingContext2D;
  private frame = 0;
  private last = 0;
  private w = 0;
  private h = 0;
  private shake = 0;

  constructor(private reels: HTMLCanvasElement, private fx: HTMLCanvasElement, private cabinet: HTMLElement) {
    this.g = reels.getContext("2d", { alpha: false })!;
    this.f = fx.getContext("2d")!;
    new ResizeObserver(() => this.resize()).observe(reels);
    new ResizeObserver(() => this.resize()).observe(fx);
  }

  async load() {
    await Promise.all(Object.entries(symArt).map(async ([sym, url]) => {
      const img = new Image(128, 128);
      img.src = url;
      await img.decode();
      this.images.set(sym as Sym, img);
    }));
    this.resize();
  }

  private resize() {
    const dpr = Math.min(devicePixelRatio, 2); // sharper than this costs battery and looks the same
    this.w = this.reels.clientWidth; this.h = this.reels.clientHeight;
    for (const [c, g] of [[this.reels, this.g], [this.fx, this.f]] as const) {
      c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    // Paint each drawing once at its final size; copying a small picture is far cheaper than redrawing it.
    const size = Math.round((this.h / 3) * 0.84 * dpr);
    if (size > 0) for (const [sym, img] of this.images) {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d")!.drawImage(img, 0, 0, size, size);
      this.sprites.set(sym, c);
    }
    this.wake();
  }

  show(strips: Sym[][], stops: Stops) {
    this.strips = strips;
    this.pos = [...stops];
    this.wake();
  }

  /** Rolls the moving reels to `stops`. Close calls (`level`) make the last one take longer. */
  spin(stops: Stops, moving: boolean[], level: 0 | 1 | 2): Promise<void> {
    this.lines = [];
    const now = performance.now();
    const last = moving.lastIndexOf(true);
    let order = 0;
    moving.forEach((go, r) => {
      if (!go) return;
      const len = this.strips[r].length;
      const hot = r === last && level > 0 && !this.calm;
      const ms = this.calm ? 260 + order * 60 : 620 + order * 230 + (hot ? [0, 450, 1900][level] : 0);
      const turns = this.calm ? 0 : Math.max(1, Math.round((ms / 1000) * 14 / len));
      const from = this.pos[r];
      this.trips[r] = { from, dist: wrap(this.strips[r], from - stops[r]) + turns * len, start: now, ms, slow: hot && level === 2 ? 0.8 : 0.45, heat: hot && level === 2, tick: 0, done: false };
      order++;
    });
    this.wake();
    return new Promise((resolve) => (this.finish = resolve));
  }

  /** One step, for a nudge. */
  step(reel: number, stop: number, by: number): Promise<void> {
    this.lines = [];
    this.trips[reel] = { from: this.pos[reel], dist: -by, start: performance.now(), ms: 170, slow: 1, heat: false, tick: 0, done: false };
    this.wake();
    return new Promise((resolve) => (this.finish = () => { this.pos[reel] = stop; resolve(); }));
  }

  /** Impatient tap: land everything now. */
  skip() {
    for (const t of this.trips) if (t) t.ms = Math.min(t.ms, performance.now() - t.start + 90);
  }

  jolt(amount: number) {
    if (!this.calm) this.shake = Math.max(this.shake, amount);
    this.wake();
  }

  burst(el: Element, count: number, colors = NEON, at: [number, number] = [0.5, 0.5]) {
    if (this.calm) return;
    const a = el.getBoundingClientRect(), b = this.fx.getBoundingClientRect();
    const x = a.left - b.left + a.width * at[0], y = a.top - b.top + a.height * at[1];
    for (let i = 0; i < count && this.sparks.length < 320; i++) {
      const dir = Math.random() * Math.PI * 2, v = 80 + Math.random() * 380;
      this.sparks.push({ x, y, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v - 160, life: 0.5 + Math.random() * 0.6, size: 2 + Math.random() * 4, color: colors[i % colors.length] });
    }
    this.wake();
  }

  /** Sparks from all three cells of each winning line. */
  celebrate(lines: number[], perCell: number) {
    this.lines = lines;
    for (const l of lines) LINES[l].forEach((row, reel) => this.burst(this.reels, perCell, NEON, [(reel + 0.5) / 3, (row + 0.5) / 3]));
    this.wake();
  }

  wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    let busy = false;
    let speeding = [0, 0, 0];

    this.trips.forEach((t, r) => {
      if (!t) return;
      const u = Math.min(1, Math.max(0, (now - t.start) / t.ms));
      // Full speed, then a steady brake over the last `slow` share of the time.
      const d = t.slow, v = 1 / (1 - d / 2), x = Math.max(0, u - (1 - d));
      const p = v * (Math.min(u, 1 - d) + x - (x * x) / (2 * d));
      this.pos[r] = t.from - t.dist * p;
      speeding[r] = x ? Math.max(0, 1 - x / d) : 1;
      const step = Math.floor(Math.abs(t.dist) * p);
      if (step !== t.tick) { t.tick = step; play.tick(t.heat ? u * u : 0); if (t.heat) this.shake = Math.max(this.shake, 1 + u * 3); }
      if (u === 1) {
        this.pos[r] = wrap(this.strips[r], Math.round(this.pos[r]));
        this.trips[r] = null;
        this.bounce[r] = 1;
        play.stop(r);
        this.shake = this.calm ? 0 : Math.max(this.shake, 3);
      } else busy = true;
    });
    this.bounce = this.bounce.map((b) => (b > 0.02 ? ((busy = true), b * Math.exp(-14 * dt)) : 0));
    if (this.finish && !this.trips.some(Boolean)) { const f = this.finish; this.finish = null; f(); }

    this.drawReels(now, speeding);
    if (this.shake > 0.2) {
      this.cabinet.style.transform = `translate(${(Math.random() - 0.5) * this.shake * 2}px, ${(Math.random() - 0.5) * this.shake * 2}px)`;
      this.shake *= Math.exp(-9 * dt);
      busy = true;
    } else if (this.shake) { this.shake = 0; this.cabinet.style.transform = ""; }
    if (this.sparks.length) { this.drawSparks(dt); busy = true; }
    if (this.lines.length && !this.calm) busy = true;
    // Nothing moving: stop drawing completely so an idle game uses no battery.
    this.frame = busy || this.finish ? requestAnimationFrame(this.tick) : 0;
  };

  private drawReels(now: number, speed: number[]) {
    const { g, w, h } = this;
    if (!w || !this.strips[0].length) return;
    const col = w / 3, cell = h / 3, size = cell * 0.84;
    for (let r = 0; r < 3; r++) {
      const x = r * col;
      g.fillStyle = this.held[r] ? "#e6c57f" : "#f4e8cb";
      g.fillRect(x, 0, col, h);
      const p = this.pos[r] - Math.sin(this.bounce[r] * Math.PI) * 0.09;
      const base = Math.floor(p), off = p - base;
      const blur = speed[r] > 0.35 && !this.calm;
      for (let i = -1; i <= 3; i++) {
        const sprite = this.sprites.get(symAt(this.strips[r], base, i));
        if (!sprite) continue;
        const y = (i - off) * cell + (cell - size) / 2, sx = x + (col - size) / 2;
        if (blur) {
          g.globalAlpha = 0.3;
          for (const k of [-0.3, -0.15, 0.15, 0.3]) g.drawImage(sprite, sx, y + k * cell * speed[r], size, size);
          g.globalAlpha = 0.55;
        }
        g.drawImage(sprite, sx, y, size, size);
        g.globalAlpha = 1;
      }
    }
    // Rounded-drum shading, then the gaps between reels.
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "rgba(29,26,22,.62)"); shade.addColorStop(0.2, "rgba(29,26,22,0)");
    shade.addColorStop(0.8, "rgba(29,26,22,0)"); shade.addColorStop(1, "rgba(29,26,22,.62)");
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
    g.fillStyle = "#1d1a16";
    g.fillRect(col - 2, 0, 4, h); g.fillRect(col * 2 - 2, 0, 4, h);

    g.lineCap = g.lineJoin = "round";
    this.lines.forEach((l, i) => {
      const glow = this.calm ? 1 : 0.7 + 0.3 * Math.sin(now / 110 + i);
      g.beginPath();
      LINES[l].forEach((row, r) => g.lineTo((r + 0.5) * col + (r - 1) * col * 0.36, (row + 0.5 + (l > 2 ? (r - 1) * (l === 3 ? 0.36 : -0.36) : 0)) * cell));
      g.strokeStyle = NEON[i % 3];
      for (const [width, alpha] of [[16, 0.22], [9, 0.4], [4, 1]]) { g.lineWidth = width; g.globalAlpha = alpha * glow; g.stroke(); }
      g.globalAlpha = 1; g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke();
    });
  }

  private drawSparks(dt: number) {
    const f = this.f;
    f.clearRect(0, 0, this.fx.clientWidth, this.fx.clientHeight);
    f.globalCompositeOperation = "lighter";
    for (const s of this.sparks) {
      s.life -= dt; s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      f.globalAlpha = Math.max(0, Math.min(1, s.life * 2.2));
      f.fillStyle = s.color;
      f.fillRect(s.x, s.y, s.size, s.size * 1.8);
    }
    f.globalAlpha = 1;
    f.globalCompositeOperation = "source-over";
    this.sparks = this.sparks.filter((s) => s.life > 0);
    if (!this.sparks.length) f.clearRect(0, 0, this.fx.clientWidth, this.fx.clientHeight);
  }
}
