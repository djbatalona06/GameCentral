// One ball in play, from the crack of the bat until everyone stops running.
// Runs at a fixed 60 steps a second in field feet: home plate is 0,0 and y points to centre field.
// Two linked phones each run this from the same start with the same taps, so it must give the same answer on both.
import { Rng, tuning, field, clamp, lerp, rating, fielder, batterAt, club, person } from './rules.js';

export const DT = 1 / 60;
const GRAVITY = 32.2, DRAG = 0.0017, PATH_TICKS = 600, REPLAN = 12;
export const LOOSE = 0, HELD = 1, THROWN = 2;
const F = tuning.field;

export const base = (i) => field.bases[i];
export const fence = (x, y) => lerp(field.fence.corner, field.fence.center, Math.max(0, same(Math.cos(2 * same(Math.atan2(x, y))))));
export function runnerAt(p) {
  const i = clamp(Math.floor(p), 0, 3), a = base(i), b = base(i + 1);
  return [lerp(a[0], b[0], p - i), lerp(a[1], b[1], p - i)];
}
// Phones may disagree on the last digit of a sine or a logarithm, so those are rounded before anyone uses them.
const same = (v) => Math.round(v * 1e9) / 1e9;
const len = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
const dist = (a, b) => len(a[0] - b[0], a[1] - b[1]);
const towards = (a, b, step) => { const d = dist(a, b); return d <= step || d < 1e-9 ? [b[0], b[1]] : [a[0] + ((b[0] - a[0]) / d) * step, a[1] + ((b[1] - a[1]) / d) * step]; };
const active = (r) => !r.out && !r.done;

export class LivePlay {
  constructor(s, contact, stealFrom = 0) {
    Object.assign(this, {
      rng: new Rng(s.rng), events: [], dirty: [], outs: 0, errors: 0, over: false, time: 0,
      ball: [0, 0, 3], mode: LOOSE, holder: -1, heldFor: 0, fielders: [], runners: [], selected: -1, steer: [0, 0],
      slideDue: -1, slideTried: false, queued: 0,
      path: [], stepNo: 0, pathFrom: 0, landed: 0, rest: 0, best: [], chaser: -1, cover: {}, safe: !!contact.perfect,
      hard: clamp((contact.speed - 60) / 50, 0, 1), outsBefore: s.outs, runsToWin: 99,
      humanField: person(s, 1 - s.half), humanBat: person(s, s.half), autoPick: false, sureHands: club(s, 1 - s.half).perk.errors ?? 1,
      fullScrap: s.fullScrap, hitBases: 0, caught: false, noHit: false, forceEnded: false, homer: false,
      throwFrom: [0, 0], throwBase: 0, throwTime: 0, throwTotal: 1, carry: 0, relayAt: -1, brokenUp: false, still: 0,
    });
    if (s.half === 1 && s.inning >= tuning.innings) this.runsToWin = s.score[0] - s.score[1] + 1;
    for (let i = 0; i < 9; i++) {
      const who = fielder(s, 1 - s.half, i), rate = (stat) => rating(s, 1 - s.half, who, stat);
      this.fielders.push({ at: field.spots[i].at.slice(), speed: F.speed + F.speed_rating * rate('speed'), glove: rate('glove'), arm: rate('arm'), stun: 0, name: who.name });
    }
    this.addRunner(s, s.batIndex[s.half], 0);
    for (let i = 0; i < 3; i++) {
      if (s.bases[i] < 0) continue;
      const r = this.addRunner(s, s.bases[i], i + 1);
      if (stealFrom === i + 1) { r.p += F.steal_lead ?? 0; r.goal = i + 2; }
    }
    const up = (contact.launch * Math.PI) / 180, side = (contact.spray * Math.PI) / 180, v = contact.speed * 1.467, flat = same(Math.cos(up)) * v;
    this.fly([0, 0, 3], [same(Math.sin(side)) * flat, same(Math.cos(side)) * flat, same(Math.sin(up)) * v]);
    this.plan();
    this.selected = s.selected;
    if (this.humanField && this.selected < 0) { this.autoPick = true; this.selected = this.nearest(); }
  }

  addRunner(s, slot, from) {
    const who = batterAt(s, s.half, slot);
    const r = { slot, name: who.name, from, p: from, goal: Math.max(from, 1), speed: (F.runner_speed + F.runner_rating * rating(s, s.half, who, 'speed')) / 90, hold: false, pushed: false, greedy: false, out: false, done: false };
    this.runners.push(r);
    return r;
  }

  // ---------------------------------------------------------------- the ball

  // Works out the whole path of a loose ball ahead of time; fielders read it to run to the right place.
  fly(from, velocity) {
    this.path = [];
    this.pathFrom = this.stepNo;
    this.rest = PATH_TICKS;
    this.landed = -1;
    this.mode = LOOSE;
    this.holder = -1;
    this.homer = false;
    let [x, y, z] = from, [vx, vy, vz] = velocity;
    for (let i = 0; i < PATH_TICKS; i++) {
      if (z > 0 || vz > 0) {
        const k = 1 - len(vx, vy, vz) * DRAG * DT;
        vx *= k; vy *= k; vz = vz * k - GRAVITY * DT;
      } else {
        const slow = Math.max(0, 1 - (17 * DT) / Math.max(0.01, len(vx, vy)));
        vx *= slow; vy *= slow; vz = 0;
        if (vx * vx + vy * vy < 0.01) { this.rest = i; this.path[i] = [x, y, z]; break; }
      }
      x += vx * DT; y += vy * DT; z += vz * DT;
      if (z <= 0) {
        z = 0;
        if (this.landed < 0) this.landed = this.stepNo + i;
        if (vz < 0) { vx *= 0.78; vy *= 0.78; vz = vz < -7 ? -vz * 0.42 : 0; }
      }
      const far = len(x, y), wall = fence(x, y);
      if (!this.homer && far >= wall) {
        if (z > field.fence.height && this.landed < 0) this.homer = true;
        else {
          const nx = x / far, ny = y / far, dot = vx * nx + vy * ny;
          vx = (vx - 2 * dot * nx) * 0.35; vy = (vy - 2 * dot * ny) * 0.35; vz *= 0.5;
          x = nx * (wall - 1); y = ny * (wall - 1);
          if (this.landed < 0) this.landed = this.stepNo + i;
        }
      }
      this.path[i] = [x, y, z];
    }
    this.rest = Math.min(this.rest, PATH_TICKS - 1);
    this.ball = from.slice();
  }
  onPath(step) { return this.path[clamp(step - this.pathFrom, 0, this.rest)]; }

  // ---------------------------------------------------------------- fielders

  get steered() { return len(...this.steer) > 0.1; }

  // Decides who chases the ball and who covers each base.
  plan() {
    this.best = this.fielders.map((f) => this.soonest(f));
    const { steered, best } = this;
    if (this.autoPick && this.mode === LOOSE && !steered) {
      const n = this.nearest();
      if (best[n][0] + REPLAN < best[this.selected][0]) this.selected = n; // clearly closer, so the name tag does not flicker
    }
    this.chaser = -1;
    if (this.mode === LOOSE) for (let i = 0; i < 9; i++) {
      if (i === this.selected && steered) continue;
      // When the player is running the best fielder at the ball, only outfielders back them up.
      if (steered && this.selected >= 0 && i < 6 && best[this.selected][0] <= best[i][0]) continue;
      if (this.chaser < 0 || best[i][0] < best[this.chaser][0]) this.chaser = i;
    }
    const busy = [this.chaser, this.holder];
    if (steered) busy.push(this.selected);
    this.cover = {};
    for (const [b, who] of [[1, [2, 0, 3]], [2, this.ball[0] > 0 ? [5, 3, 0] : [3, 5, 0]], [3, [4, 5, 0]], [4, [1, 0]]]) {
      const pick = who.find((i) => !busy.includes(i) && !Object.values(this.cover).includes(i));
      if (pick !== undefined) this.cover[b] = pick;
    }
  }
  // [steps, place]: the soonest this fielder can meet the ball.
  soonest(f) {
    if (this.mode !== LOOSE) return [9999, [this.ball[0], this.ball[1]]];
    const wait = Math.ceil(f.stun / DT), perStep = f.speed * DT;
    for (let i = Math.max(1, this.stepNo + 1 - this.pathFrom); i < this.rest; i += 4) {
      const at = this.path[i];
      if (at[2] > 8) continue;
      const ticks = i + this.pathFrom - this.stepNo;
      if (dist(f.at, at) - 3 <= perStep * Math.max(0, ticks - wait)) return [ticks, [at[0], at[1]]];
    }
    const last = this.path[this.rest];
    return [Math.max(this.rest + this.pathFrom - this.stepNo, wait + Math.ceil(dist(f.at, last) / perStep)), [last[0], last[1]]];
  }
  nearest() { let n = 0; this.best.forEach((b, i) => { if (b[0] < this.best[n][0]) n = i; }); return n; }
  // Somebody got up from the dugout, or sat down in it, while the ball was rolling.
  handOver(toPerson) {
    Object.assign(this, { humanField: toPerson, autoPick: toPerson, queued: 0, steer: [0, 0] });
    this.selected = !toPerson ? -1 : this.mode === LOOSE ? this.nearest() : Math.max(this.holder, 0);
  }
  // Who SWITCH jumps to: the soonest fielder, or the next one if you already are them.
  nextBest() {
    if (this.mode !== LOOSE) return -1;
    let n = -1;
    this.best.forEach((b, i) => { if (i !== this.selected && (n < 0 || b[0] < this.best[n][0])) n = i; });
    return n;
  }
  takeOver(i) {
    if (i < 0 || i > 8 || i === this.selected) return;
    this.autoPick = false;
    this.selected = i;
    this.steer = [0, 0];
    this.plan();
  }

  moveFielders() {
    const pull = len(...this.steer);
    this.fielders.forEach((f, i) => {
      if (f.stun > 0) { f.stun -= DT; return; }
      let target = f.at, speed = f.speed;
      const pushed = [f.at[0] + this.steer[0] * 20, f.at[1] + this.steer[1] * 20], mine = i === this.selected && pull > 0.1;
      if (i === this.holder) target = this.carry > 0 ? base(this.carry) : mine ? pushed : f.at;
      else if (mine) { target = pushed; speed *= F.manual_bonus * Math.min(1, pull); }
      else if (i === this.chaser) target = this.best[i][1];
      else for (const b in this.cover) if (this.cover[b] === i) target = base(+b);
      f.at = towards(f.at, target, speed * DT);
      const far = len(...f.at), max = fence(...f.at) - 3;
      if (far > max) f.at = [(f.at[0] / far) * max, (f.at[1] / far) * max];
    });
  }

  tryPickup() {
    const [bx, by, bz] = this.ball, inAir = this.landed < 0 || this.stepNo < this.landed;
    if (bz > 8 || this.time < 0.2 || (this.safe && inAir)) return;
    const a = this.onPath(this.stepNo), b = this.onPath(this.stepNo + 1);
    const pace = len(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / DT, reach = pace > 85 ? F.liner_reach : F.reach;
    for (let i = 0; i < 9; i++) {
      const f = this.fielders[i];
      if (f.stun > 0 || dist(f.at, this.ball) > reach * (i === this.selected ? 1.3 : 1)) continue;
      if (this.rng.chance((F.error_base + F.error_hard * this.hard * Math.max(0, 1 - f.glove)) * this.sureHands)) {
        const angle = this.rng.unit() * 2 * Math.PI, kick = this.rng.between(10, 22);
        this.error(f, [bx, by, 0.5], [same(Math.cos(angle)) * kick, same(Math.sin(angle)) * kick], 0.8);
        return;
      }
      if (inAir) {
        this.caught = true;
        this.runners[0].out = true;
        this.outs++;
        this.events.push({ e: 'catch', by: f.name, who: this.runners[0].name });
        this.hold(i);
        this.over = true;
        return;
      }
      this.hold(i);
      return;
    }
  }
  error(f, from, kick, stun) {
    this.errors++;
    this.noHit = true;
    f.stun = stun;
    this.events.push({ e: 'error', by: f.name });
    this.fly(from, [kick[0], kick[1], 4]);
    this.plan();
  }
  hold(i) {
    this.mode = HELD;
    this.holder = i;
    this.heldFor = 0;
    this.carry = 0;
    if (this.humanField && i !== this.selected) { this.selected = i; this.steer = [0, 0]; }
    this.plan();
  }

  // Sends the ball to a base. A fielder already beside it just steps over and touches it.
  throwTo(b) {
    if (b < 1 || b > 4) return;
    if (this.mode !== HELD) { this.queued = this.humanField ? b : 0; return; }
    this.queued = 0;
    if (this.carry === b) return;
    const f = this.fielders[this.holder], target = base(b), far = dist(f.at, target);
    if (far < 14) { this.carry = b; if (b === 2) this.offerSlide(far / f.speed); return; }
    Object.assign(this, { carry: 0, throwFrom: f.at.slice(), throwBase: b, throwTime: 0, throwTotal: Math.max(0.25, far / (F.throw_speed + F.throw_rating * f.arm)), mode: THROWN, holder: -1 });
    if (this.rng.chance(F.wild_throw * (1.6 - f.arm))) {
      const k = this.rng.between(22, 40) / far;
      this.error(f, [target[0], target[1], 3], [(target[0] - f.at[0]) * k, (target[1] - f.at[1]) * k], 0);
      return;
    }
    this.plan();
    if (b === 2) this.offerSlide(this.throwTotal);
  }
  offerSlide(arrivesIn) {
    const b = this.runners[0];
    if (this.safe || !this.fullScrap || this.slideTried || this.outs + this.outsBefore >= 2 || !active(b) || b.p >= 1) return;
    if (this.runners.some((r) => r.from === 1 && active(r) && r.p < 2 && this.forced(r))) this.slideDue = this.time + Math.max(F.slide_warning, arrivesIn + 0.15);
  }
  flyThrow() {
    this.throwTime += DT;
    const k = Math.min(1, this.throwTime / this.throwTotal), to = base(this.throwBase), from = this.throwFrom;
    this.ball = [lerp(from[0], to[0], k), lerp(from[1], to[1], k), 4 + Math.sin(k * Math.PI) * dist(from, to) * 0.06];
    if (k >= 1) { const i = this.fielders.findIndex((f) => dist(f.at, to) < 6); if (i >= 0) this.hold(i); }
  }
  // Which base to throw to. Leads the way for the computer and lights up the best button for a player.
  bestThrow() {
    if (this.mode !== HELD) return 0;
    let best = 0;
    for (const r of this.runners) {
      if (!active(r) || r.p >= r.goal) continue;
      if (dist(this.fielders[this.holder].at, base(r.goal)) / F.throw_speed + 0.1 < (r.goal - r.p) / r.speed) best = Math.max(best, r.goal);
    }
    return best;
  }

  // ---------------------------------------------------------------- runners

  // A runner is forced when the bases behind them are filled all the way back to the batter.
  forced(r) {
    if (this.caught || !active(r) || r.p >= r.from + 1) return false;
    if (r.from === 0) return true;
    const behind = this.runners.find((o) => o.from === r.from - 1);
    return !!behind && active(behind) && (this.forced(behind) || (behind.from === 0 && behind.p >= 1));
  }
  open(r, next) {
    let lead = null;
    for (const o of this.runners) if (o !== r && active(o) && o.from > r.from && (!lead || o.from < lead.from)) lead = o;
    return !lead || lead.goal > next || (lead.goal === 4 && next < 4);
  }
  catchable() {
    if (this.safe || this.mode !== LOOSE || this.homer || (this.stepNo >= this.landed && this.landed >= 0)) return false;
    return this.best.some((b) => this.stepNo + b[0] < this.landed);
  }
  // Would this runner beat the ball to the next base?
  shouldGo(r, b) {
    const spot = base(b), speed = F.throw_speed + 14;
    let ballIn;
    if (this.mode === LOOSE) { const s = this.best[this.nearest()]; ballIn = s[0] * DT + F.release + 0.15 + dist(s[1], spot) / speed; }
    else if (this.mode === HELD) ballIn = 0.35 + dist(this.fielders[this.holder].at, spot) / speed;
    else ballIn = this.throwTotal - this.throwTime + 0.45 + dist(base(this.throwBase), spot) / speed;
    return (b - r.p) / r.speed + F.go_margin < ballIn;
  }
  chooseGoals() {
    const upForGrabs = this.catchable() && this.outsBefore + this.outs < 2;
    for (const r of this.runners.slice().sort((a, b) => b.from - a.from)) {
      if (!active(r)) continue;
      const here = Math.floor(r.p + 0.001), moving = r.goal > r.p + 0.001;
      if (r.from === 0 && r.p < 1) r.goal = Math.max(r.goal, 1);
      else if (r.hold && !this.forced(r)) { r.goal = here; continue; }
      else if (r.pushed) { if (r.p >= r.goal) r.pushed = false; else continue; }
      else if (upForGrabs && r.p < r.from + 1) { r.goal = r.from; continue; }
      else if (this.forced(r)) r.goal = Math.max(r.goal, r.from + 1);
      // Look one base further just before touching the bag, or when standing on it.
      if (r.goal - r.p < 0.22 && r.goal < 4 && !r.hold) {
        if (this.open(r, r.goal + 1) && this.shouldGo(r, r.goal + 1)) r.goal++;
      } else if (moving && r.goal - 1 >= 1 && r.p - (r.goal - 1) < 0.3 && r.p > r.goal - 1 && !this.forced(r) && r.from !== 0) {
        if (!this.shouldGo(r, r.goal)) r.goal--;
      }
    }
  }
  // GO and BACK.
  command(slot, go) {
    for (const r of this.runners) {
      if (r.slot !== slot || !active(r)) continue;
      r.hold = !go;
      r.pushed = false;
      const next = Math.floor(r.p + 0.001) + 1;
      if (go && r.goal < 4 && r.goal - r.p < 1 && this.open(r, next)) { r.goal = next; r.pushed = true; r.greedy = !this.forced(r); }
    }
  }
  moveRunners() {
    for (const r of this.runners) {
      if (!active(r) || (r.from === 0 && this.time < F.batter_start)) continue;
      const was = r.p, step = r.speed * DT;
      r.p = Math.abs(r.goal - r.p) <= step ? r.goal : r.p + Math.sign(r.goal - r.p) * step;
      const bag = Math.round(r.p), holder = this.fielders[this.holder];
      if (r.p === bag && was !== r.p && bag >= 1) {
        const beaten = this.mode === HELD && this.heldFor > 0.04 && dist(holder.at, base(bag)) < 4;
        if (beaten && !(r.from === 0 && bag === 1) && this.canBeOut(r)) this.putOut(r, 'tag', bag);
        r.greedy = false; // made it, or got back: safe again
        if (!r.out) {
          if (bag === 4) { r.done = true; if (this.runs() >= this.runsToWin) this.over = true; }
          else if (r.from === 0) this.hitBases = Math.max(this.hitBases, bag);
        }
      } else if (r.from === 0) this.hitBases = Math.max(this.hitBases, Math.floor(r.p));
      if (active(r) && this.canBeOut(r) && this.mode === HELD && r.p !== Math.round(r.p) && !(r.from === 0 && r.p < 1) && dist(holder.at, runnerAt(r.p)) < 3.5) this.putOut(r, 'tag', clamp(r.goal, 1, 4));
    }
  }
  checkForces() {
    if (this.mode !== HELD) return;
    const at = this.fielders[this.holder].at;
    for (const r of this.runners) {
      if (!this.forced(r) || !this.canBeOut(r) || dist(at, base(r.from + 1)) >= 4) continue;
      const b = r.from + 1, ends = this.outsBefore + this.outs === 2;
      this.putOut(r, 'force', b);
      this.forceEnded = ends;
      if (b === 2 && !this.over && active(this.runners[0]) && this.runners[0].p < 1) this.relayAt = this.time + F.pivot;
      return;
    }
  }
  canBeOut(r) { return r.greedy || !this.safe; }
  putOut(r, kind, b) {
    r.out = true;
    this.outs++;
    if (r.from === 0) this.forceEnded = this.forceEnded || r.p < 1; else this.noHit = this.noHit || kind === 'force';
    this.events.push({ e: kind, who: r.name, base: b, by: this.fielders[this.holder].name });
    if (this.outs === 2) this.events.push({ e: 'double_play' });
    if (this.outsBefore + this.outs >= 3) this.over = true;
  }

  // ---------------------------------------------------------------- dirty play

  // error: 0 is perfect, 1 is the edge of the window.
  slide(error) {
    if (this.slideDue < 0 || this.slideTried) return;
    this.slideTried = true;
    this.slideDue = -1;
    this.brokenUp = Math.abs(error) <= F.slide_good;
    this.dirty.push(this.brokenUp);
    this.events.push({ e: 'takeout', ok: this.brokenUp });
  }
  cpuSlide() {
    if (this.slideDue < 0 || this.time < this.slideDue || this.slideTried) return;
    if (!this.humanBat && this.rng.chance(tuning.cpu.slide_chance)) this.slide(this.rng.chance(tuning.cpu.slide_success) ? 0 : 1);
    else if (this.time >= this.slideDue + F.slide_window) this.slideDue = -1;
  }

  // ---------------------------------------------------------------- the step

  step() {
    if (this.over) return;
    this.stepNo++;
    this.time += DT;
    if (this.mode === LOOSE) {
      this.ball = this.onPath(this.stepNo).slice();
      if (this.homer && len(this.ball[0], this.ball[1]) >= fence(this.ball[0], this.ball[1])) return this.clearTheFence();
      this.tryPickup();
    } else if (this.mode === THROWN) this.flyThrow();
    else { this.heldFor += DT; this.ball = [...this.fielders[this.holder].at, 4]; }
    if (this.over) return;
    if (this.stepNo % REPLAN === 0) this.plan();
    this.cpuSlide();
    this.moveFielders();
    this.chooseGoals();
    this.moveRunners();
    if (!this.over) this.checkForces();
    if (!this.over) { this.think(); this.maybeFinish(); }
  }
  think() {
    if (this.mode !== HELD) return;
    if (this.queued > 0) {
      if (this.heldFor >= F.release * 0.5) { this.relayAt = -1; this.throwTo(this.queued); }
    } else if (this.relayAt >= 0) {
      // A slide still coming in can beat the pivot, so the turn waits for it.
      if (this.time >= Math.max(this.relayAt, this.slideDue >= 0 ? this.slideDue + F.slide_window * 0.5 : 0)) {
        this.relayAt = -1;
        if (!this.brokenUp && active(this.runners[0]) && this.runners[0].p < 1) this.throwTo(1);
      }
    } else if (!this.humanField && this.carry === 0 && this.heldFor >= F.release) {
      const b = this.bestThrow();
      if (b > 0) this.throwTo(b);
    }
  }
  clearTheFence() {
    for (const r of this.runners) if (active(r)) { r.done = true; r.p = 4; }
    this.hitBases = 4;
    this.events.push({ e: 'home_run', who: this.runners[0].name });
    this.over = true;
  }
  maybeFinish() {
    const settled = this.mode === HELD && this.relayAt < 0 && this.runners.every((r) => !active(r) || r.p === r.goal);
    this.still = settled ? this.still + DT : 0;
    if (this.still >= 0.45 || this.runners.every((r) => !active(r))) this.over = true;
    else if (this.time >= F.max_seconds) {
      // Safety net so no play can last for ever: everyone goes back to the last base they touched.
      for (const r of this.runners) if (active(r)) r.p = Math.max(r.from === 0 ? 1 : r.from, Math.floor(r.p));
      this.over = true;
    }
  }

  // ---------------------------------------------------------------- the result

  runs() {
    if (this.forceEnded) return 0;
    const n = this.runners.filter((r) => r.done).length;
    return this.homer && this.hitBases === 4 ? n : Math.min(n, this.runsToWin);
  }
  isHit() { return !(this.noHit || this.caught || this.hitBases === 0); }
  // Call once when over: names the hit, if it was one.
  close() {
    if (this.isHit() && this.hitBases < 4) this.events.unshift({ e: ['single', 'double', 'triple'][clamp(this.hitBases, 1, 3) - 1], who: this.runners[0].name });
  }
  finalBases() {
    const out = [-1, -1, -1];
    for (const r of this.runners) {
      if (!active(r)) continue;
      let b = clamp(Math.floor(r.p + 0.001), 1, 3);
      while (b < 3 && out[b - 1] >= 0) b++;
      out[b - 1] = r.slot;
    }
    return out;
  }
}
