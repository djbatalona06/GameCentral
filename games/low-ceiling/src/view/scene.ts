// Draws the mission. Reads the simulation and never changes it.
import * as Phaser from "phaser";
import type { Audio } from "../audio";
import type { Settings } from "../save";
import type { Guard } from "../sim/guard";
import type { Folk } from "../sim/crowd";
import type { TakedownId } from "../sim/fight";
import type { JobState } from "../sim/jobs";
import { DT, type GameEvent, type Input, type Sim } from "../sim/sim";
import { LEVEL, T, type Archetype } from "../sim/tuning";
import { CHUNK, facing, HEAD, Layers, PX, SY, SZ, toX, toY } from "./project";

export interface Play { sim: Sim; settings: Settings; audio: Audio; read(): Input; onEvent(e: GameEvent): void; onFrame(sim: Sim): void; onReady(): void; onFail(): void; door(): string | null }

const TOP = 1e6;
const CALM = 0x7fe9e0, UNSURE = 0xffb02e, ANGRY = 0xff3d6e, GOAL = 0xffc21a, EXIT = 0x4dffc9;
const FOOT = 0.7; // feet sit 70% down each sprite frame
// First frame of each pose in the sheets made by tools/people.py.
const W = {
  idle: 0, walk: 2, run: 10, sneak: 18, crouch: 26, air: 27, climb: 29, use: 35, down: 36,
  jab: 37, sweep: 39, kick: 41, parry: 43, roll: 44, throw: 47, spin: 49, trip: 51, hold: 52, stomp: 53, hang: 54, zip: 56, swing: 57, wallrun: 59,
};
const G = { idle: 0, walk: 2, run: 10, aim: 18, down: 19, look: 20, blow: 22, heavy: 24, reel: 25, open: 26, shield: 27, fall: 28 };
const S = { idle: 0, walk: 0, run: 0, aim: 2, down: 3, look: 4, blow: 2, heavy: 2, reel: 6, open: 7, shield: 0, fall: 8 };
/** Two frames for each takedown: the reach and the finish. */
const FINISH: Record<TakedownId, [number, number]> = { hold: [W.hold, W.hold], tap: [W.sweep, W.sweep + 1], throw: [W.throw, W.throw + 1], spin: [W.spin, W.spin + 1], trip: [W.trip, W.trip], stomp: [W.air, W.stomp], pull: [W.hang, W.throw] };
const SHEET: Record<Archetype, string> = { walker: "walker", spotter: "spotter", auditor: "auditor", target: "vane", drone: "drone" };

export class MissionScene extends Phaser.Scene {
  private play!: Play;
  private layers!: Layers;
  private hero!: Phaser.GameObjects.Sprite; private ghost!: Phaser.GameObjects.Sprite; private shade!: Phaser.GameObjects.Ellipse;
  private cast: { g: Guard; body: Phaser.GameObjects.Sprite; ghost: Phaser.GameObjects.Sprite; shade: Phaser.GameObjects.Ellipse; cone: Phaser.GameObjects.Graphics; mark: Phaser.GameObjects.Text; walked: number; down: number; aim: number; swung: number }[] = [];
  private folk: { s: Phaser.GameObjects.Sprite; f: Folk; walked: number }[] = [];
  private pals: { s: Phaser.GameObjects.Sprite; i: number; away: number }[] = [];
  private jobs: { s: Phaser.GameObjects.Sprite[]; j: JobState; walked: number }[] = [];
  private tiles = new Map<string, Phaser.GameObjects.Image[]>(); private busy = new Set<string>();
  private over!: Phaser.GameObjects.Graphics; private marks!: Phaser.GameObjects.Graphics; private rings!: Phaser.GameObjects.Graphics;
  private rain: Phaser.GameObjects.TileSprite[] = []; private clouds: Phaser.GameObjects.Image[] = [];
  private trees: { s: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  private letters: { s: Phaser.GameObjects.Image; id: string; y: number }[] = [];
  private waves: { x: number; y: number; z: number; r: number; t: number; c: number }[] = [];
  private bolts: { g: Guard; t: number }[] = [];
  private splashes: { x: number; y: number; t: number }[] = [];
  private sparks: { x: number; y: number; t: number; c: number; a: number }[] = [];
  private walked = 0; private bank = 0; private wet = 0; private lookX = 0; private lookY = 0; private last = { x: 0, y: 0 };
  private failed = false;
  frozen = false;

  constructor() { super("mission"); }
  init(play: Play) { this.play = play; }

  preload() {
    const id = this.play.sim.level.id;
    let bad = false; this.load.once("loaderror", () => { bad = true; }); this.load.once("complete", () => { if (bad) this.failed = true; });
    for (const old of this.textures.getTextureKeys()) if (/^m\d$|^city-/.test(old) && old.split("-")[0] !== id) this.textures.remove(old); // one map in memory at a time
    if (this.play.sim.level.open) { const p = this.play.sim.player; for (const t of this.around(toX(p.x), toY(p.y, p.z), 900, 700)) if (!this.textures.exists(t.key)) this.load.image(t.key, `art/${t.key}.webp`); }
    else if (!this.textures.exists(id)) this.load.image(id, `art/${id}.webp`);
    for (const k of ["wren", "walker", "spotter", "auditor", "vane", "folk0", "folk1", "folk2", "busker", "dockhand", "runner"]) if (!this.textures.exists(k)) this.load.spritesheet(k, `art/${k}.webp`, { frameWidth: 180, frameHeight: 180 });
    if (!this.textures.exists("drone")) this.load.spritesheet("drone", "art/drone.webp", { frameWidth: 180, frameHeight: 180 });
    if (!this.textures.exists("trees")) this.load.spritesheet("trees", "art/trees.webp", { frameWidth: 300, frameHeight: 520 });
  }

  create() {
    if (this.failed) { this.failed = false; this.frozen = true; this.scene.stop(); this.play.onFail(); return; }
    const { sim } = this.play, { level } = sim;
    this.cast = []; this.folk = []; this.pals = []; this.jobs = []; this.tiles.clear(); this.busy.clear(); this.rain = []; this.clouds = []; this.trees = []; this.letters = []; this.waves = []; this.bolts = []; this.splashes = [];
    this.walked = this.bank = this.wet = 0; this.frozen = false;
    this.layers = new Layers(level);
    this.makeTextures();
    this.cameras.main.setBackgroundColor(0x141d24);
    if (level.open) { for (const t of this.around(toX(sim.player.x), toY(sim.player.y, sim.player.z), 900, 700)) this.lay(t.key, t.x, t.y); }
    else this.lay(level.id, 0, 0);
    this.wires();

    this.shade = this.add.ellipse(0, 0, 44, 30, 0x05090c, 0.5);
    this.hero = this.add.sprite(0, 0, "wren").setOrigin(0.5, FOOT);
    this.ghost = this.add.sprite(0, 0, "wren").setOrigin(0.5, FOOT).setDepth(TOP).setAlpha(0.45);
    this.over = this.add.graphics().setDepth(TOP - 5);
    this.rings = this.add.graphics().setDepth(TOP - 4);
    this.marks = this.add.graphics().setDepth(TOP + 5);
    for (const g of sim.guards) {
      const key = SHEET[g.type];
      this.cast.push({
        g, walked: 0, down: g.down ? 9 : 0, aim: 0, swung: 0,
        shade: this.add.ellipse(0, 0, g.flies ? 60 : 46, g.flies ? 40 : 31, 0x05090c, g.flies ? 0.35 : 0.5),
        body: this.add.sprite(0, 0, key).setOrigin(0.5, g.flies ? 0.5 : FOOT).setScale(g.flies ? 0.8 : 0.84),
        ghost: this.add.sprite(0, 0, key).setOrigin(0.5, g.flies ? 0.5 : FOOT).setScale(g.flies ? 0.8 : 0.84).setDepth(TOP - 1).setAlpha(0.4),
        cone: this.add.graphics(),
        mark: this.add.text(0, 0, "", { fontFamily: "Krona One", fontSize: "30px", color: "#ffffff", stroke: "#10171c", strokeThickness: 7 }).setOrigin(0.5).setDepth(TOP + 6),
      });
    }
    const someone = (key: string, scale = 0.8) => this.add.sprite(0, 0, key).setOrigin(0.5, FOOT).setScale(scale);
    this.folk = sim.crowd.folk.map((f) => ({ s: someone(`folk${f.look % 3}`), f, walked: f.look }));
    this.pals = sim.helpers.map((h, i) => ({ s: someone(h.kind, 0.84), i, away: 0 }));
    this.jobs = sim.jobs.all.map((j) => ({ j, walked: 0, s: j.job.kind === "listen" ? [someone("folk2"), someone("folk0")] : j.job.kind === "follow" ? [someone("folk1", 0.84)] : j.job.kind === "dash" ? [someone("runner")] : j.job.kind === "read" ? [someone("letter", 0.8).setOrigin(0.5, 0.9)] : [] }));
    for (const [i, d] of level.deco.entries()) {
      if (d.kind === "mast") {
        const m = this.add.graphics().setDepth(this.layers.at(d.x, d.y, d.z * 1) + 1e-4), x = toX(d.x), y = toY(d.y, d.z);
        m.lineStyle(7, 0x9fb4bd).lineBetween(x - 34, y, x, y - 250).lineBetween(x + 34, y, x, y - 250).lineStyle(4, 0x9fb4bd);
        for (let k = 0; k < 6; k++) m.lineBetween(x - 34 + k * 5.4, y - k * 40, x + 34 - (k + 1) * 5.4, y - (k + 1) * 40);
        m.fillStyle(ANGRY).fillCircle(x, y - 254, 9);
        continue;
      }
      const s = this.add.image(toX(d.x), toY(d.y, d.z), "trees", d.kind === "lamp" ? 3 : i % 3).setOrigin(0.5, 0.84).setScale(0.8).setDepth(d.y);
      if (d.kind === "tree") this.trees.push({ s, x: d.x, y: d.y });
    }
    for (const l of level.letters) if (!sim.letters.includes(l.id)) this.letters.push({ id: l.id, y: toY(l.y, l.z) - 22, s: this.add.image(toX(l.x), toY(l.y, l.z) - 22, "letter").setDepth(this.layers.at(l.x, l.y, l.z) + 1e-5) });
    for (const b of level.boxes) if (b.kind === "building" && b.z1 >= LEVEL * 3 - 0.1) {
      for (let i = 0; i < (b.x1 - b.x0) * 0.9; i++) this.clouds.push(this.add.image(toX(b.x0 + Math.random() * (b.x1 - b.x0)), toY(b.y0 + Math.random() * (b.y1 - b.y0), b.z1 + 0.5), "cloud").setScale(1.5 + Math.random()).setAlpha(0).setDepth(TOP - 8));
    }
    if (!this.play.settings.lessRain) for (const [i, sc] of [0.8, 1.3].entries()) this.rain.push(this.add.tileSprite(0, 0, 64, 64, "rain").setOrigin(0).setScrollFactor(0).setDepth(TOP + 2 + i).setTileScale(sc).setAlpha(0.3));

    this.last = { x: sim.player.x, y: sim.player.y };
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.fit, this));
    this.look(1);
    this.draw(0);
    this.play.onReady();
  }

  /**
   * Lays down one painted picture: a whole mission, or one tile of the city.
   * Buildings and props are then cut from it and laid back on top, so people can walk behind them.
   */
  private lay(key: string, ox: number, oy: number) {
    const tex = this.textures.get(key), src = tex.source[0], out = [this.add.image(ox, oy, key).setOrigin(0).setDepth(-10)];
    for (const b of this.play.sim.level.boxes) {
      const x = Math.max(ox, Math.round(toX(b.x0) - 3)), y = Math.max(oy, Math.round(toY(b.y0, b.z1 + 0.1)));
      const w = Math.min(ox + src.width, Math.round(toX(b.x1) + 3)) - x, h = Math.min(oy + src.height, Math.round(toY(b.y1, b.z0))) - y;
      if (w <= 0 || h <= 0) continue;
      const f = `b${b.id}`;
      if (!tex.has(f)) tex.add(f, 0, x - ox, y - oy, w, h);
      out.push(this.add.image(x, y, key, f).setOrigin(0).setDepth(this.layers.box(b)));
    }
    this.tiles.set(key, out);
  }

  /** City tiles within reach of a point. */
  private around(x: number, y: number, rx: number, ry: number) {
    const { level } = this.play.sim, out: { key: string; x: number; y: number }[] = [], at = (v: number, max: number) => Math.max(0, Math.min(Math.ceil(max / CHUNK) - 1, Math.floor(v / CHUNK)));
    const W_ = level.w * PX, H_ = (level.h * SY + HEAD) * PX;
    for (let j = at(y - ry, H_); j <= at(y + ry, H_); j++) for (let i = at(x - rx, W_); i <= at(x + rx, W_); i++) out.push({ key: `city-${i}-${j}`, x: i * CHUNK, y: j * CHUNK });
    return out;
  }

  /** Fetches city tiles just before they come into view, and forgets the ones left well behind. */
  private stream() {
    const v = this.cameras.main.worldView, x = v.centerX, y = v.centerY, w = v.width / 2, h = v.height / 2;
    for (const t of this.around(x, y, w + 700, h + 500)) {
      if (this.tiles.has(t.key) || this.busy.has(t.key)) continue;
      if (this.textures.exists(t.key)) { this.lay(t.key, t.x, t.y); continue; }
      this.busy.add(t.key);
      this.load.once(`filecomplete-image-${t.key}`, () => { this.busy.delete(t.key); if (!this.tiles.has(t.key)) this.lay(t.key, t.x, t.y); });
      this.load.image(t.key, `art/${t.key}.webp`);
    }
    if (this.busy.size && !this.load.isLoading()) this.load.start();
    const keep = new Set(this.around(x, y, w + 1300, h + 1100).map((t) => t.key));
    for (const [key, images] of this.tiles) if (!keep.has(key)) { for (const i of images) i.destroy(); this.tiles.delete(key); this.textures.remove(key); }
  }

  /** Swing bars and zip lines are drawn here rather than painted, so moving one needs no new picture. */
  private wires() {
    const { level, world } = this.play.sim, g = this.add.graphics().setDepth(TOP - 9), pt = (x: number, y: number, z: number) => new Phaser.Math.Vector2(toX(x), toY(y, z));
    for (const b of level.bars) {
      const high = (dx: number, dy: number) => Math.min(world.support(b.x + dx, b.y + dy, 9), world.support(b.x - dx, b.y - dy, 9)), flat = high(2.6, 0) > high(0, 2.6);
      const end = (k: number) => (flat ? pt(b.x + k, b.y, b.z) : pt(b.x, b.y + k, b.z)), rod = (k: number) => (flat ? pt(b.x, b.y + k, b.z) : pt(b.x + k, b.y, b.z));
      const a = end(-3), c = end(3), l = rod(-0.75), r = rod(0.75);
      g.lineStyle(4, 0x10171c, 0.9).lineBetween(a.x, a.y, c.x, c.y).lineStyle(2, 0x9fb4bd).lineBetween(a.x, a.y, c.x, c.y);
      g.lineStyle(13, 0x10171c, 0.9).lineBetween(l.x, l.y, r.x, r.y).lineStyle(8, GOAL).lineBetween(l.x, l.y, r.x, r.y);
    }
    for (const q of level.zips) {
      const a = pt(q.x0, q.y0, q.z0 + 1.9), c = pt(q.x1, q.y1, q.z1 + 1.9), n = 14, line = Array.from({ length: n + 1 }, (_, i) => new Phaser.Math.Vector2(a.x + ((c.x - a.x) * i) / n, a.y + ((c.y - a.y) * i) / n + Math.sin((i / n) * Math.PI) * 22));
      for (const [p, z, x, y] of [[a, q.z0, q.x0, q.y0], [c, q.z1, q.x1, q.y1]] as const) { const f = pt(x, y, z); g.lineStyle(9, 0x10171c, 0.9).lineBetween(f.x, f.y, p.x, p.y).lineStyle(5, GOAL).lineBetween(f.x, f.y, p.x, p.y); }
      g.lineStyle(5, 0x10171c, 0.8).strokePoints(line).lineStyle(2.5, 0xffe3a0).strokePoints(line);
      g.fillStyle(0x10171c).fillCircle(a.x, a.y, 12).fillStyle(GOAL).fillTriangle(a.x - 5, a.y - 6, a.x - 5, a.y + 6, a.x + 7, a.y); // an arrow shows which end to start from
    }
  }

  private makeTextures() {
    if (this.textures.exists("rain")) return;
    const paint = (key: string, w: number, h: number, fn: (c: CanvasRenderingContext2D) => void) => { const t = this.textures.createCanvas(key, w, h)!; fn(t.context); t.refresh(); };
    paint("rain", 256, 256, (c) => {
      c.lineCap = "round";
      for (let i = 0; i < 46; i++) { const x = Math.random() * 256, y = Math.random() * 256, l = 18 + Math.random() * 34; c.strokeStyle = `rgba(205,232,240,${0.25 + Math.random() * 0.5})`; c.lineWidth = 1 + Math.random(); for (const oy of [0, -256]) for (const ox of [0, 256]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox - l * 0.16, y + oy + l); c.stroke(); } }
    });
    paint("cloud", 200, 130, (c) => { for (let i = 0; i < 9; i++) { const x = 45 + Math.random() * 110, y = 40 + Math.random() * 50, g = c.createRadialGradient(x, y, 0, x, y, 44); g.addColorStop(0, "rgba(196,214,220,.5)"); g.addColorStop(1, "rgba(196,214,220,0)"); c.fillStyle = g; c.fillRect(0, 0, 200, 130); } });
    paint("letter", 44, 32, (c) => { c.fillStyle = "#fff3d6"; c.fillRect(3, 3, 38, 26); c.strokeStyle = "#d1447a"; c.lineWidth = 3; c.strokeRect(3, 3, 38, 26); c.beginPath(); c.moveTo(4, 5); c.lineTo(22, 19); c.lineTo(40, 5); c.stroke(); });
  }

  private fit() {
    const cam = this.cameras.main, { level } = this.play.sim, w = this.scale.width, h = this.scale.height;
    cam.setSize(w, h);
    // Show about 18 squares across on any screen, and never past the edge of the map.
    cam.setZoom(Math.max(w / (18 * PX), h / (13.5 * PX * SY), w / (level.w * PX), h / ((level.h * SY + HEAD) * PX)));
    cam.setBounds(0, 0, level.w * PX, (level.h * SY + HEAD) * PX);
    // The rain layer ignores the camera's zoom, so cover the screen in the camera's own units.
    for (const r of this.rain) r.setPosition((w - w / cam.zoom) / 2, (h - h / cam.zoom) / 2).setSize(w / cam.zoom, h / cam.zoom);
  }

  private look(k: number) {
    const p = this.play.sim.player, ahead = p.move ? 1.2 : Math.min(2, p.speed * 0.5);
    this.lookX += (Math.cos(p.face) * ahead - this.lookX) * (k === 1 ? 1 : 0.03);
    this.lookY += (Math.sin(p.face) * ahead - this.lookY) * (k === 1 ? 1 : 0.03);
    const cam = this.cameras.main, x = toX(p.x + this.lookX), y = toY(p.y + this.lookY, p.z + 0.5);
    cam.centerOn(cam.midPoint.x + (x - cam.midPoint.x) * k, cam.midPoint.y + (y - cam.midPoint.y) * k);
    if (k === 1) cam.centerOn(x, y);
  }

  override update(_t: number, ms: number) {
    const { sim } = this.play;
    if (!this.frozen) {
      this.bank = Math.min(this.bank + ms / 1000, DT * 6); // after a hiccup, slow down rather than jump ahead
      while (this.bank >= DT) {
        sim.tick(this.play.read());
        this.bank -= DT;
        for (const e of sim.events.splice(0)) { this.react(e); this.play.onEvent(e); if (this.play.sim !== sim) return; } // stepping through a door ends this city visit
      }
      this.look(1 - Math.pow(0.002, ms / 1000));
      if (sim.level.open) this.stream();
    }
    this.draw(this.frozen ? 0 : ms / 1000);
    this.play.onFrame(sim);
  }

  private react(e: GameEvent) {
    const wave = (r: number, c = 0xffffff) => this.waves.push({ x: e.x, y: e.y, z: e.z, r, t: 0, c });
    if (e.kind === "noise") wave(e.size);
    if (e.kind === "chirp") wave(T.lureRadius, UNSURE);
    if (e.kind === "objective" || e.kind === "checkpoint") wave(3, GOAL);
    const shake = (ms: number, k: number) => { if (!this.play.settings.lessRain) this.cameras.main.shake(ms, k); };
    switch (e.kind) {
      case "hurt": shake(180, 0.008); break;
      case "hit": this.bank -= 0.05; this.spark(e, 0xffffff); break; // a tiny pause sells the blow
      case "parry": this.bank -= 0.04; this.spark(e, CALM); this.pop(e, "Blocked", "#7fe9e0"); break;
      case "perfect": this.bank -= 0.09; this.spark(e, GOAL); this.pop(e, e.id === "dodge" ? "Perfect dodge" : "Perfect", "#ffc21a"); break;
      case "block": this.spark(e, 0x9fb4bd); this.pop(e, "Shielded", "#dbe6e8"); break;
      case "read": this.pop(e, "Saw it coming", "#dbe6e8"); break;
      case "slam": shake(140, 0.007); this.spark(e, UNSURE); wave(1.6, UNSURE); break;
      case "splash": wave(1.8, 0x9fd3ea); wave(1, 0x9fd3ea); break;
      case "wanted": this.pop(e, "Wanted", "#ff6b8f"); break;
      case "jobfound": wave(2.2, CALM); break;
      case "jobdone": wave(3, GOAL); break;
      case "ask": { const p = this.play.sim.player, i = this.play.sim.helpers.findIndex((h) => h.x === e.x && h.y === e.y); if (this.pals[i]) this.pals[i].away = Math.atan2(e.y - p.y, e.x - p.x); wave(3, CALM); break; }
    }
    if (e.kind === "shot") { const g = this.play.sim.guards.find((q) => q.x === e.x && q.y === e.y); if (g) this.bolts.push({ g, t: 0 }); }
    if (e.kind === "letter") { const i = this.letters.findIndex((l) => l.id === e.id); if (i >= 0) this.letters.splice(i, 1)[0].s.destroy(); }
  }

  private spark(e: GameEvent, c: number) { this.sparks.push({ x: toX(e.x), y: toY(e.y, e.z + 0.9), t: 0, c, a: Math.random() * 6 }); }
  /** A word that floats up and fades. */
  private pop(e: GameEvent, text: string, color: string) {
    const t = this.add.text(toX(e.x), toY(e.y, e.z + 1.9), text, { fontFamily: "Krona One", fontSize: "22px", color, stroke: "#10171c", strokeThickness: 6 }).setOrigin(0.5).setDepth(TOP + 7);
    this.tweens.add({ targets: t, y: t.y - 46, alpha: { from: 1, to: 0 }, duration: 850, ease: "Cubic.easeIn", onComplete: () => t.destroy() });
  }

  private draw(dt: number) {
    const { sim } = this.play, now = this.time.now / 1000, p = sim.player;
    this.wet += ((sim.downpour ? 1 : 0) - this.wet) * Math.min(1, dt * 0.8);
    this.over.clear(); this.rings.clear(); this.marks.clear();
    this.drawHero(now);
    for (const c of this.cast) this.drawGuard(c, dt, now);
    for (const f of this.folk) this.drawFolk(f, dt);
    this.drawPals(now);
    this.drawJobs(now, dt);
    this.sparks = this.sparks.filter((s) => (s.t += dt * 4.5) < 1);
    for (const s of this.sparks) for (let i = 0; i < 6; i++) { const a = s.a + i * 1.047, r = 12 + 34 * s.t; this.marks.lineStyle(5 * (1 - s.t), s.c).lineBetween(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, s.x + Math.cos(a) * (r + 16), s.y + Math.sin(a) * (r + 16)); }
    this.drawGoals(now);
    this.drawWeather(dt, now);
    for (const t of this.trees) t.s.setAlpha(p.y < t.y && p.y > t.y - 5 && Math.abs(p.x - t.x) < 1.3 && p.z < 3 ? 0.45 : 1);
    for (const l of this.letters) l.s.y = l.y + Math.sin(now * 3 + l.y) * 4;
    this.waves = this.waves.filter((w) => (w.t += dt * 1.9) < 1);
    for (const w of this.waves) { const r = w.r * (0.25 + 0.75 * w.t) * PX; this.rings.lineStyle(4, w.c, 0.55 * (1 - w.t)).strokeEllipse(toX(w.x), toY(w.y, w.z), r * 2, r * 2 * SY); }
    if (sim.flying) { const f = sim.flying, x = f.x0 + (f.x - f.x0) * f.t, y = f.y0 + (f.y - f.y0) * f.t, z = f.z0 + (f.z - f.z0) * f.t + Math.sin(f.t * Math.PI) * 1.2; this.marks.fillStyle(UNSURE).fillCircle(toX(x), toY(y, z), 8); }
    this.bolts = this.bolts.filter((b) => (b.t += dt * 5) < 1);
    for (const b of this.bolts) this.marks.lineStyle(7 * (1 - b.t), 0xffffff, 1 - b.t).lineBetween(toX(b.g.x), toY(b.g.y, b.g.flies ? this.hover(b.g) : b.g.z + 1.1), toX(p.x), toY(p.y, p.z + 0.8));
  }

  /** Close enough to the camera to bother drawing. */
  private near(x: number, y: number, z: number, pad = 160) { const v = this.cameras.main.worldView, sx = toX(x), sy = toY(y, z); return sx > v.x - pad && sx < v.right + pad && sy > v.y - pad && sy < v.bottom + pad + 60; }

  private hidden(x: number, y: number, z: number, depth: number) {
    const sx = toX(x), sy = toY(y, z + 0.7);
    return this.play.sim.level.boxes.some((b) => this.layers.box(b) > depth && sx > toX(b.x0) && sx < toX(b.x1) && sy > toY(b.y0, b.z1) && sy < toY(b.y1, b.z0));
  }

  private drawHero(now: number) {
    const { sim } = this.play, p = sim.player, m = p.move;
    this.walked += Math.hypot(p.x - this.last.x, p.y - this.last.y); this.last = { x: p.x, y: p.y };
    let pose = W.idle + (Math.floor(now * 1.6) % 2), face = p.face;
    if (sim.status === "caught") pose = W.down;
    else if (m) {
      if (m.kind === "climb" || m.kind === "climbDown") { pose = W.climb + (Math.floor(p.z * 5) % 4); face = m.kind === "climb" ? Math.atan2(m.y - m.y0, m.x - m.x0) : Math.atan2(m.y0 - m.y, m.x0 - m.x); }
      else if (m.kind === "takedown" || (m.kind === "drop" && p.chain > 0 && p.finish === "stomp")) pose = FINISH[p.finish!][m.t > 0.4 ? 1 : 0];
      else if (m.kind === "jab" || m.kind === "sweep" || m.kind === "kick") pose = W[m.kind] + (m.t > 0.35 ? 1 : 0);
      else if (m.kind === "dodge") { pose = W.roll + Math.min(2, Math.floor(m.t * 3)); face = Math.atan2(m.y - m.y0, m.x - m.x0); }
      else if (m.kind === "zip") pose = W.zip;
      else if (m.kind === "swing") pose = m.t < 0.2 || m.t > 0.85 ? W.air : W.swing + (m.t > 0.5 ? 1 : 0);
      else if (m.kind === "wallrun") pose = m.t > 0.85 ? W.air + 1 : W.wallrun + (Math.floor(this.walked * 1.6) % 2);
      else pose = p.rolled && m.t > 0.6 ? W.roll + (m.t > 0.85 ? 1 : 0) : m.kind === "mantle" ? W.climb + (m.t < 0.6 ? 1 : 0) : W.air + (m.t > 0.55 ? 1 : 0);
    } else if (p.grip) pose = W.hang + (p.speed > 0 ? Math.floor(this.walked * 4) % 2 : 0);
    else if (p.parry < T.fight.parry) pose = W.parry;
    else if (sim.hold > 0) pose = W.use;
    else if (p.speed > 0.2) pose = p.running ? W.run + (Math.floor(this.walked * 3.2) % 8) : p.sneaking ? W.sneak + (Math.floor(this.walked * 6) % 8) : W.walk + (Math.floor(this.walked * 5) % 8);
    else if (p.sneaking) pose = W.crouch;
    const f = facing(face), x = toX(p.x), y = toY(p.y, p.z);
    let depth = this.layers.at(p.x, p.y, p.z);
    if (m) {
      const a = this.layers.at(m.x0, m.y0, m.z0), b = this.layers.at(m.x, m.y, m.z);
      depth = (m.kind === "climb" && m.t < 0.88) ? a : (m.kind === "climbDown" && m.t > 0.12) ? b : Math.max(a, b);
    }
    this.hero.setPosition(x, y).setFrame(pose * 5 + f.dir).setFlipX(f.flip).setDepth(depth).setScale(0.84);
    this.hero.setAlpha(p.hidden ? 0 : p.safe > 0 && Math.floor(now * 12) % 2 ? 0.4 : 1).setTint(p.blending ? 0xb8fff2 : 0xffffff);
    const ground = Math.max(0, sim.world.support(p.x, p.y, p.z));
    if (p.counter > 0) this.rings.lineStyle(4, GOAL, 0.8).strokeEllipse(x, y, 54 + 30 * p.counter, (54 + 30 * p.counter) * SY); // your next blow counts double
    this.shade.setPosition(x, toY(p.y, ground)).setDepth(Math.max(this.layers.at(p.x, p.y, ground), m ? depth - 1e-7 : -1) - 1e-7).setVisible(!p.hidden && !(m && m.kind.startsWith("climb")));
    const cover = !p.hidden && this.hidden(p.x, p.y, p.z, depth);
    this.ghost.setVisible(cover || (this.wet > 0.4 && p.z > 4.2)).setPosition(x, y).setFrame(pose * 5 + f.dir).setFlipX(f.flip).setScale(0.84).setTint(0xffd27a);
    if (p.hidden) { this.marks.lineStyle(3, EXIT, 0.7 + 0.3 * Math.sin(now * 4)).strokeEllipse(x, toY(p.y, p.z + 0.5), 96, 62); }
    if (p.blending && !p.hidden) this.rings.lineStyle(3, EXIT, 0.55).strokeEllipse(x, y, 62, 62 * SY);
  }

  private hover(g: Guard) { return Math.max(0, this.play.sim.world.support(g.x, g.y, 9)) + 2.3 + Math.sin(this.time.now / 400 + g.id) * 0.08; }

  private drawGuard(c: MissionScene["cast"][number], dt: number, now: number) {
    const { g } = c, { sim } = this.play, x = toX(g.x), color = g.state === "chase" ? ANGRY : g.state === "patrol" || g.state === "return" ? CALM : UNSURE;
    c.cone.clear(); c.mark.setText("");
    c.down = g.down ? c.down + dt : 0; c.swung = c.aim > 0.8 && g.aim === 0 ? 0.22 : Math.max(0, c.swung - dt); c.aim = g.aim;
    const show = this.near(g.x, g.y, g.z, g.flies ? 400 : 160) && !g.wet;
    c.shade.setVisible(show); c.body.setVisible(show);
    if (!show) { c.ghost.setVisible(false); if (!g.down && !g.wet && this.near(g.x, g.y, g.z, g.range * PX)) this.cone(c, color); return; }
    if (g.flies && g.down) { const y = toY(g.y, g.z + 0.25); c.shade.setPosition(x, toY(g.y, g.z)).setDepth(this.layers.at(g.x, g.y, g.z) - 1e-8); c.body.setPosition(x, y).setFrame(0).setDepth(this.layers.at(g.x, g.y, g.z)).setAngle(24); c.ghost.setVisible(false); return; }
    if (g.flies) {
      const floor = Math.max(0, sim.world.support(g.x, g.y, 9)), z = this.hover(g), y = toY(g.y, z), r = g.range * PX;
      c.shade.setPosition(x, toY(g.y, floor)).setDepth(TOP - 7);
      c.body.setPosition(x, y).setFrame(Math.floor(now * 24) % 4).setDepth(TOP + 1);
      c.ghost.setVisible(false);
      c.cone.setDepth(TOP - 6).fillStyle(color, 0.2).fillEllipse(x, toY(g.y, floor), r * 2, r * 2 * SY).lineStyle(3, color, 0.75).strokeEllipse(x, toY(g.y, floor), r * 2, r * 2 * SY).fillStyle(color, 0.1).fillTriangle(x, y, x - r, toY(g.y, floor), x + r, toY(g.y, floor));
      this.meter(c, x, y - 50, color);
      return;
    }
    const y = toY(g.y, g.z), set = g.type === "spotter" ? S : G, depth = this.layers.at(g.x, g.y, g.z);
    c.walked += g.moving ? dt * (g.state === "chase" ? T.speed.chase : g.state === "investigate" || g.state === "search" ? T.speed.investigate : T.speed.patrol) : 0;
    let pose = set.idle + (Math.floor(now * 1.4 + g.id) % 2);
    if (g.down) pose = c.down < 0.2 ? set.fall : set.down;
    else if (g.open > 0) pose = set.open;
    else if (g.stun > 0) pose = set.reel;
    else if (c.swung > 0) pose = g.type === "spotter" ? set.aim : set.blow + 1;
    else if (g.aim > 0) pose = g.type === "spotter" ? set.aim : g.heavy ? set.heavy : set.blow;
    else if (g.type === "auditor" && g.state === "chase" && !g.moving) pose = set.shield;
    else if (g.moving) pose = g.state === "chase" ? set.run + (Math.floor(c.walked * 3.2) % 8) : set.walk + (Math.floor(c.walked * 5) % 8);
    else if (g.state === "suspicious" || g.state === "search") pose = set.look + (Math.floor(now * 1.2) % 2);
    if (g.type === "spotter" && g.moving) pose = 0;
    const f = facing(g.face);
    c.shade.setPosition(x, y).setDepth(depth - 1e-8);
    c.body.setPosition(x, y).setFrame(pose * 5 + f.dir).setFlipX(f.flip).setDepth(depth);
    c.ghost.setVisible(this.hidden(g.x, g.y, g.z, depth)).setPosition(x, y).setFrame(pose * 5 + f.dir).setFlipX(f.flip).setTint(g.down ? 0x8899a0 : color);
    if (g.down) { for (let i = 0; i < 3; i++) this.marks.fillStyle(CALM, 0.8).fillCircle(x + Math.cos(now * 3 + i * 2.1) * 20, y - 34 + Math.sin(now * 3 + i * 2.1) * 8, 3.5); return; }
    this.cone(c, color);
    if (g.aim > 0 && g.type === "spotter") { const p = sim.player; this.marks.lineStyle(2 + 3 * g.aim, ANGRY, 0.35 + 0.6 * g.aim).lineBetween(x, toY(g.y, g.z + 1.1), toX(p.x), toY(p.y, p.z + 0.8)); }
    const top = toY(g.y, g.z + 1.6) - 26;
    if (g.aim > 0 && g.type !== "spotter") this.warn(c, x, top, now);
    else if (g.open > 0) { const b = Math.sin(now * 9) * 5; this.marks.fillStyle(0x10171c).fillTriangle(x - 21, top - 20 + b, x + 21, top - 20 + b, x, top + 12 + b).fillStyle(GOAL).fillTriangle(x - 13, top - 15 + b, x + 13, top - 15 + b, x, top + 4 + b); this.rings.lineStyle(4, GOAL, 0.9).strokeEllipse(x, y, 60, 60 * SY); }
    else this.meter(c, x, top, color);
    if (g.state === "chase" && g.open <= 0) { const n = Math.ceil(T.fight.balance[g.type]); for (let i = 0; i < n; i++) this.marks.fillStyle(0x10171c, 0.9).fillRect(x - n * 6 + i * 12, top + 27, 11, 8).fillStyle(i < g.balance ? 0xffffff : 0x46565f).fillRect(x - n * 6 + i * 12 + 2, top + 29, 7, 4); }
    if (sim.trap?.guard === g) { const t = sim.trap.trap, a = Math.atan2(toY(t.y, g.z) - y, toX(t.x) - x), r = 58 + Math.sin(now * 8) * 5, ax = x + Math.cos(a) * r, ay = y - 20 + Math.sin(a) * r; for (const [k, col] of [[19, 0x10171c], [12, GOAL]] as const) this.marks.fillStyle(col).fillTriangle(ax + Math.cos(a) * k, ay + Math.sin(a) * k, ax + Math.cos(a + 2.3) * k, ay + Math.sin(a + 2.3) * k, ax + Math.cos(a - 2.3) * k, ay + Math.sin(a - 2.3) * k); }
  }

  /** A blow on its way. A closing circle can be blocked. A closing spiky star cannot: get out of the way. Shape and size say it, not just colour. */
  private warn(c: MissionScene["cast"][number], x: number, y: number, now: number) {
    const { g } = c, p = this.play.sim.player, k = 1 - g.aim, px = toX(p.x), py = toY(p.y, p.z + 0.6);
    if (g.heavy) {
      const star = (r: number) => Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8 + now * 1.5, q = i % 2 ? r : r * 0.68; return new Phaser.Math.Vector2(px + Math.cos(a) * q, py + Math.sin(a) * q); });
      this.marks.lineStyle(9, 0x10171c, 0.7).strokePoints(star(46 + 74 * k), true, true).lineStyle(5, ANGRY).strokePoints(star(46 + 74 * k), true, true);
    } else this.marks.lineStyle(8, 0x10171c, 0.6).strokeCircle(px, py, 40 + 66 * k).lineStyle(4, k < 0.45 ? GOAL : 0xffffff).strokeCircle(px, py, 40 + 66 * k);
    this.marks.fillStyle(g.heavy ? ANGRY : 0x10171c, 0.95).fillCircle(x, y, 23 + (g.heavy ? 5 : 0)).lineStyle(5, 0xffffff).strokeCircle(x, y, 20 + (g.heavy ? 5 : 0));
    c.mark.setPosition(x, y).setText(g.heavy ? "!!" : "!").setColor("#ffffff").setFontSize(22);
  }

  private cone(c: MissionScene["cast"][number], color: number) {
    const { g } = c, { sim } = this.play, depth = this.layers.at(g.x, g.y, g.z);
    if (g.flies || g.aim > 0 || g.open > 0 || g.stun > 0) return; // mid-fight, the rings say more
    // Sight: a short wide view and a long narrow one, both stopped by walls. Drawn on the floor the guard is standing on,
    // and very faintly over the top so a cone behind a building can still be read.
    const s = T.sight[g.type], wide = this.fan(g, g.near, s.nearArc, 14), long = this.fan(g, g.range, s.farArc, 12);
    c.cone.setDepth(g.z > 0.2 ? depth - 2e-4 : -1);
    const minds = sim.standout > 0 || g.state !== "patrol", strong = g.seeing && minds ? 0.42 : minds ? 0.24 : 0.09; // faint while they have no reason to care about you
    for (const pts of [wide, long]) { c.cone.fillStyle(color, strong).fillPoints(pts, true).lineStyle(2, color, minds ? 0.55 : 0.25).strokePoints(pts, true); if (minds) this.over.fillStyle(color, 0.05).fillPoints(pts, true); }
  }

  /** Ring that fills as a guard becomes sure, plus a ? or ! so colour is never the only clue. */
  private meter(c: MissionScene["cast"][number], x: number, y: number, color: number) {
    const { g } = c, calm = g.state === "patrol" || g.state === "return";
    if (calm && g.meter < 0.02) return;
    this.marks.fillStyle(0x10171c, 0.82).fillCircle(x, y, 23).lineStyle(6, 0x37464f).strokeCircle(x, y, 20);
    this.marks.lineStyle(6, color).beginPath().arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.03, g.state === "chase" ? 1 : g.meter)).strokePath();
    c.mark.setPosition(x, y).setText(g.state === "chase" ? "!" : "?").setColor(g.state === "chase" ? "#ff6b8f" : calm ? "#7fe9e0" : "#ffb02e").setFontSize(22);
  }

  private fan(g: Guard, range: number, arc: number, n: number) {
    const pts = [new Phaser.Math.Vector2(toX(g.x), toY(g.y, g.z))];
    const walls = this.play.sim.level.boxes.filter((b) => b.z1 > g.z + 1 && b.z0 < g.z + 1 && b.x0 < g.x + range && b.x1 > g.x - range && b.y0 < g.y + range && b.y1 > g.y - range);
    for (let i = 0; i <= n; i++) {
      const a = g.face - arc + (2 * arc * i) / n, dx = Math.cos(a), dy = Math.sin(a);
      let r = range;
      for (const b of walls) {
        const tx0 = (b.x0 - g.x) / dx, tx1 = (b.x1 - g.x) / dx, ty0 = (b.y0 - g.y) / dy, ty1 = (b.y1 - g.y) / dy;
        const t0 = Math.max(Math.min(tx0, tx1), Math.min(ty0, ty1)), t1 = Math.min(Math.max(tx0, tx1), Math.max(ty0, ty1));
        if (t0 < t1 && t0 > 0 && t0 < r) r = t0;
      }
      pts.push(new Phaser.Math.Vector2(toX(g.x + dx * r), toY(g.y + dy * r, g.z)));
    }
    return pts;
  }

  private drawFolk(o: MissionScene["folk"][number], dt: number) {
    const { f, s } = o, show = this.near(f.x, f.y, f.z);
    s.setVisible(show); if (!show) return;
    const v = facing(f.face), flee = f.mode === "flee";
    if (f.moving) o.walked += dt * (flee ? 3.4 : f.mode === "gather" ? 1.7 : 0.8);
    const pose = !f.moving ? 0 : flee ? 10 + (Math.floor(o.walked * 3.2) % 8) : 2 + (Math.floor(o.walked * 5) % 8);
    s.setPosition(toX(f.x), toY(f.y, f.z)).setDepth(this.layers.at(f.x, f.y, f.z)).setFrame(pose * 5 + v.dir).setFlipX(v.flip);
  }

  /** Friends. A ring at their feet means they can help right now. */
  private drawPals(now: number) {
    for (const o of this.pals) {
      const h = this.play.sim.helpers[o.i], used = 40 - h.rest, busy = h.rest > 0;
      let { x, y } = h, pose = Math.floor(now * 1.5 + o.i) % 2, face = Math.PI / 2, show = true;
      if (h.kind === "busker") pose = 2 + (Math.floor(now * (busy && used < 18 ? 5 : 1.6)) % 2);
      if (h.kind === "dockhand" && busy && used < 0.8) { pose = 2 + (used > 0.25 ? 1 : 0); face = o.away; }
      if (h.kind === "runner" && busy) { // off they go, and back in a while
        show = used < 2.4 || h.rest < 0.6;
        if (used < 2.4) { x += Math.cos(o.away) * used * 5; y += Math.sin(o.away) * used * 5; pose = 2 + (Math.floor(used * 16) % 8); face = o.away; }
      }
      show &&= this.near(x, y, h.z); o.s.setVisible(show); if (!show) continue;
      const v = facing(face), sx = toX(x), sy = toY(y, h.z);
      o.s.setPosition(sx, sy).setDepth(this.layers.at(x, y, h.z)).setFrame(pose * 5 + v.dir).setFlipX(v.flip);
      if (!busy) this.rings.lineStyle(4, CALM, 0.55 + 0.25 * Math.sin(now * 3)).strokeEllipse(sx, sy, 66, 66 * SY);
    }
  }

  /** Things going on. Nothing points at them from off screen: you notice them by being there. */
  private drawJobs(now: number, dt: number) {
    const { sim } = this.play;
    for (const o of this.jobs) {
      const { j } = o, { job } = j, done = sim.jobs.done.includes(job.id), show = this.near(j.x, j.y, job.z, 260) && !(done && job.kind !== "dash" && job.kind !== "listen");
      for (const s of o.s) s.setVisible(show);
      if (!show) continue;
      const x = toX(j.x), y = toY(j.y, job.z), depth = this.layers.at(j.x, j.y, job.z);
      if (job.kind === "listen") o.s.forEach((s, i) => { const v = facing(i ? Math.PI : 0), k = i ? 0.45 : -0.45; s.setPosition(x + k * PX, y).setDepth(depth).setFrame((Math.floor(now * 1.3 + i) % 2) * 5 + v.dir).setFlipX(v.flip); });
      if (job.kind === "follow") { if (j.moving) o.walked += dt * 1.45; const v = facing(j.face); o.s[0].setPosition(x, y).setDepth(depth).setFrame((j.moving ? 2 + (Math.floor(o.walked * 5) % 8) : 0) * 5 + v.dir).setFlipX(v.flip); }
      if (job.kind === "dash") o.s[0].setPosition(x + 40, y - 30).setDepth(depth - 1e-6).setFrame((Math.floor(now * 1.5) % 2) * 5);
      if (job.kind === "read") o.s[0].setPosition(x, y + Math.sin(now * 3) * 3).setDepth(depth + 1e-5);
      if (job.kind === "watch") this.marks.lineStyle(8, 0x10171c).lineBetween(x, y, x, y - 44).lineStyle(4, 0x9fb4bd).lineBetween(x, y, x, y - 44).lineStyle(18, 0x10171c).lineBetween(x - 20, y - 40, x + 22, y - 58).lineStyle(11, GOAL).lineBetween(x - 17, y - 41, x + 19, y - 57);
      if (done) continue;
      const guard = job.kind === "question" || job.kind === "brawl" ? sim.guards.find((g) => g.name === job.id && !g.down) : null, hx = guard ? toX(guard.x) : x, hy = (guard ? toY(guard.y, guard.z) : y) - (job.kind === "read" ? 60 : 150);
      if (!j.found) { this.marks.fillStyle(0x10171c, 0.8).fillRoundedRect(hx - 27, hy - 14, 54, 27, 12); for (let i = 0; i < 3; i++) this.marks.fillStyle(0xffffff, 0.45 + 0.5 * Math.max(0, Math.sin(now * 5 - i))).fillCircle(hx - 13 + i * 13, hy, 4); continue; }
      if (job.kind === "listen" || job.kind === "follow") { // stand between the two rings
        const inner = job.kind === "listen" ? 1 : 1.8, outer = job.kind === "listen" ? job.r : 10;
        if (job.kind === "listen") this.rings.lineStyle(3, CALM, 0.7).strokeEllipse(x, y, outer * 2 * PX, outer * 2 * PX * SY);
        this.rings.lineStyle(3, ANGRY, j.close > 0 ? 0.95 : 0.45).strokeEllipse(x, y, inner * 2 * PX, inner * 2 * PX * SY);
      }
      if (job.kind === "dash" && !j.clock) this.rings.lineStyle(4, GOAL, 0.8).strokeEllipse(x, y, 100, 100 * SY);
      this.marks.fillStyle(0x10171c, 0.9).fillCircle(hx, hy, 20).lineStyle(5, 0x37464f).strokeCircle(hx, hy, 17);
      if (j.part > 0) this.marks.lineStyle(5, GOAL).beginPath().arc(hx, hy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * j.part).strokePath();
      this.marks.fillStyle(CALM).fillPoints(diamond(hx, hy, 9), true);
    }
  }

  private drawGoals(now: number) {
    const { sim } = this.play, view = this.cameras.main.worldView, z = 1 / this.cameras.main.zoom, world = (p: { x: number; y: number }) => Math.max(0, sim.world.support(p.x, p.y, 9)) + 0.9;
    const race = sim.jobs.open.find((j) => j.clock > 0)?.job, city = sim.level.open;
    const goals = race ? [{ ...race.path.at(-1)!, z: world(race.path.at(-1)!), c: GOAL }] : sim.open.filter((o) => o.kind !== "target" || sim.knows).map((o) => { const t = o.kind === "target" ? sim.guards.find((g) => g.name === o.id) : null; return t ? { x: t.x, y: t.y, z: t.z + 1.9, c: GOAL } : { x: o.x, y: o.y, z: o.z + 0.9, c: GOAL }; });
    if (city) {
      const next = this.play.door();
      for (const d of sim.level.doors) {
        if (this.near(d.x, d.y, d.z, 0)) this.rings.lineStyle(5, GOAL, 0.6 + 0.3 * Math.sin(now * 3)).strokeEllipse(toX(d.x), toY(d.y, d.z), 120, 120 * SY);
        if (d.id === next && !race && !sim.chased) goals.push({ x: d.x, y: d.y, z: d.z + 0.9, c: GOAL });
      }
    } else if (!sim.open.length) goals.push({ ...sim.level.exit, z: sim.level.exit.z + 0.9, c: EXIT });
    for (const g of goals) {
      const x = toX(g.x), y = toY(g.y, g.z) - 14 - Math.sin(now * 3.4) * 6;
      if (g.c === EXIT) this.rings.lineStyle(5, EXIT, 0.9).strokeEllipse(x, toY(g.y, g.z - 0.9), 176, 176 * SY);
      if (view.contains(x, y)) { this.marks.fillStyle(0x10171c).fillPoints(diamond(x, y, 19), true).fillStyle(g.c).fillPoints(diamond(x, y, 13), true); continue; }
      const cx = view.centerX, cy = view.centerY, a = Math.atan2(y - cy, x - cx);
      const k = 1 / Math.hypot(Math.cos(a) / (view.width * 0.26), Math.sin(a) / (view.height * 0.34)); // an oval, clear of the thumb buttons
      const ax = cx + Math.cos(a) * k, ay = cy + Math.sin(a) * k, r = 20 * z;
      this.marks.fillStyle(0x10171c, 0.85).fillCircle(ax, ay, r * 1.35).fillStyle(g.c).fillTriangle(ax + Math.cos(a) * r, ay + Math.sin(a) * r, ax + Math.cos(a + 2.4) * r, ay + Math.sin(a + 2.4) * r, ax + Math.cos(a - 2.4) * r, ay + Math.sin(a - 2.4) * r);
    }
    if (sim.hold > 0) { const p = sim.player, x = toX(p.x), y = toY(p.y, p.z + 1.7) - 20; this.marks.lineStyle(9, 0x10171c, 0.9).strokeCircle(x, y, 20).lineStyle(6, GOAL).beginPath().arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sim.hold).strokePath(); }
  }

  private drawWeather(dt: number, now: number) {
    for (const [i, r] of this.rain.entries()) { r.tilePositionY -= dt * (900 + i * 500) * (0.8 + this.wet * 0.5); r.tilePositionX += dt * (150 + i * 80); r.setAlpha(0.14 + this.wet * 0.5); }
    for (const [i, c] of this.clouds.entries()) { c.setAlpha(this.wet * 0.75); c.x += Math.sin(now * 0.3 + i) * dt * 12; }
    if (this.play.settings.lessRain) return;
    const v = this.cameras.main.worldView, want = 10 + this.wet * 50;
    while (this.splashes.length < want) this.splashes.push({ x: v.x + Math.random() * v.width, y: v.y + Math.random() * v.height, t: Math.random() });
    this.splashes = this.splashes.filter((s) => (s.t += dt * 3.2) < 1);
    for (const s of this.splashes) this.rings.lineStyle(1.6, 0xcfe8ee, 0.4 * (1 - s.t)).strokeEllipse(s.x, s.y, 5 + 17 * s.t, (5 + 17 * s.t) * SZ);
  }
}

const diamond = (x: number, y: number, r: number) => [new Phaser.Math.Vector2(x, y - r), new Phaser.Math.Vector2(x + r * 0.8, y), new Phaser.Math.Vector2(x, y + r), new Phaser.Math.Vector2(x - r * 0.8, y)];
