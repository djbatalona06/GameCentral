// Things going on that nobody points out. You notice one by being near it, then deal with it your own way.
// In the city a job pays favours. In a mission it teaches you something, such as where the target walks.
import type { Job } from "./level";
import type { Sim } from "./sim";
import { DT } from "./sim";
import { T } from "./tuning";

export interface JobState { job: Job; found: boolean; part: number; x: number; y: number; face: number; leg: number; moving: boolean; clock: number; close: number }
const NOTICE = 5.5, LEASH = 10, WALK = 1.45;

export class Jobs {
  all: JobState[];
  done: string[] = [];
  constructor(private sim: Sim, done: string[] = []) {
    this.done = [...done];
    this.all = sim.level.jobs.map((job) => ({ job, found: done.includes(job.id), part: 0, x: job.x, y: job.y, face: Math.PI / 2, leg: 1, moving: false, clock: 0, close: 0 }));
  }

  get open() { return this.all.filter((s) => s.found && !this.done.includes(s.job.id)); }
  /** A paper or a parcel that can be picked up right now. */
  get read() { const p = this.sim.player; return this.open.find((s) => s.job.kind === "read" && Math.hypot(s.x - p.x, s.y - p.y) < 1.15 && Math.abs(s.job.z - p.z) < 0.5) ?? null; }

  finish(id: string) {
    if (this.done.includes(id)) return;
    const s = this.all.find((q) => q.job.id === id)!;
    s.found = true; this.done.push(id);
    this.sim.emit("jobdone", s.x, s.y, s.job.z, s.job.pay, id);
    this.sim.pending = true;
  }

  private lose(s: JobState) {
    Object.assign(s, { part: 0, x: s.job.x, y: s.job.y, leg: 1, moving: false, clock: 0, close: 0 });
    this.sim.emit("joblost", s.x, s.y, s.job.z, 0, s.job.id);
  }

  tick() {
    const { sim } = this, p = sim.player;
    for (const s of this.all) {
      const { job } = s;
      if (this.done.includes(job.id)) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y), level = Math.abs(job.z - p.z) < 0.6;
      if (!s.found) {
        const g = job.kind === "question" || job.kind === "brawl" ? sim.guards.find((q) => q.name === job.id) : null;
        const x = g?.x ?? s.x, y = g?.y ?? s.y;
        if (Math.hypot(x - p.x, y - p.y) < NOTICE && Math.abs(job.z - p.z) < 5) { s.found = true; sim.emit("jobfound", x, y, job.z, 0, job.id); }
        else if (!g || !g.down) continue;
      }
      switch (job.kind) {
        case "listen": // close enough to hear, but not so close that they stop talking
          if (level && d < job.r && d > 1 && !p.running && !p.move && !sim.chased) s.part += DT / job.secs;
          else s.part = Math.max(0, s.part - DT / 6);
          break;
        case "watch":
          if (level && d < 1.2 && p.speed === 0 && !p.move && !sim.chased) s.part += DT / job.secs;
          else s.part = Math.max(0, s.part - DT / 3);
          break;
        case "question": case "brawl": {
          const who = sim.guards.filter((g) => g.name === job.id);
          s.part = who.filter((g) => g.down).length / who.length;
          break;
        }
        case "follow": this.follow(s, d); break;
        case "dash": {
          const end = job.path.at(-1)!;
          if (s.clock > 0) {
            s.clock += DT; s.part = Math.min(0.99, s.clock / job.secs);
            if (Math.hypot(end.x - p.x, end.y - p.y) < 1.4) s.part = 1;
            else if (s.clock > job.secs) this.lose(s);
          } else if (d < 1.4 && level) { s.clock = DT; sim.emit("dash", s.x, s.y, job.z, job.secs, job.id); }
        }
      }
      if (s.part >= 1) this.finish(job.id);
    }
  }

  /** Someone walks off somewhere. Keep them in sight without making them nervous. */
  private follow(s: JobState, d: number) {
    const { sim } = this, p = sim.player, path = s.job.path, n = path[s.leg];
    s.moving = false;
    if (d > LEASH * 1.4 && s.leg > 1) { this.lose(s); return; }
    if (d > LEASH) return;
    s.close = d < 1.8 || (d < 4.5 && p.profile > T.profile.low + 0.1) ? s.close + DT : Math.max(0, s.close - DT);
    if (s.close > 1.4) { this.lose(s); return; }
    const dx = n.x - s.x, dy = n.y - s.y, left = Math.hypot(dx, dy), step = WALK * DT;
    s.face = Math.atan2(dy, dx); s.moving = true;
    if (left <= step) { s.x = n.x; s.y = n.y; if (++s.leg >= path.length) { s.part = 1; return; } }
    else { s.x += (dx / left) * step; s.y += (dy / left) * step; }
    s.part = Math.min(0.99, (s.leg - left / Math.hypot(n.x - path[s.leg - 1].x, n.y - path[s.leg - 1].y)) / (path.length - 1));
  }
}
