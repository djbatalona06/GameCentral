//! One ball in play, from the crack of the bat until everyone stops running.
//! Runs at a fixed 60 steps a second in field feet: home plate is 0,0 and y points to centre field.
//! A port of the original's src/core/live_play.gd.
use crate::rules::*;

pub const DT: f64 = 1.0 / 60.0;
const GRAVITY: f64 = 32.2;
const DRAG: f64 = 0.0017;
const PATH_TICKS: i32 = 600;
const REPLAN: i32 = 12;
#[derive(Clone, Copy, PartialEq, Debug)] pub enum Mode { Loose, Held, Thrown }
pub type P2 = [f64; 2];
pub type P3 = [f64; 3];

#[derive(Clone)] pub struct Fielder { pub at: P2, pub speed: f64, pub glove: f64, pub arm: f64, pub stun: f64, pub name: &'static str }
#[derive(Clone)] pub struct Runner { pub slot: usize, pub name: &'static str, pub from: i32, pub p: f64, pub goal: i32, pub speed: f64, pub hold: bool, pub pushed: bool, pub greedy: bool, pub out: bool, pub done: bool }
impl Runner { pub fn active(&self) -> bool { !self.out && !self.done } }

pub struct Live {
    pub rng: Rng, pub events: Vec<Event>, pub dirty: Vec<bool>, pub outs: i32, pub errors: i32, pub over: bool, pub time: f64,
    pub ball: P3, pub mode: Mode, pub holder: i32, pub held_for: f64, pub fielders: Vec<Fielder>, pub runners: Vec<Runner>, pub selected: i32, pub steer: P2,
    pub slide_due: f64, slide_tried: bool, pub queued: i32,
    pub path: Vec<P3>, pub step_no: i32, pub path_from: i32, pub landed: i32, pub rest: i32, pub best: Vec<(i32, P2)>, pub chaser: i32, cover: [i32; 5], pub safe: bool,
    hard: f64, outs_before: i32, runs_to_win: i32, pub human_field: bool, pub human_bat: bool, auto_pick: bool, sure_hands: f64, full_scrap: bool,
    pub hit_bases: i32, pub caught: bool, no_hit: bool, force_ended: bool, pub homer: bool,
    throw_from: P2, pub throw_base: i32, throw_time: f64, throw_total: f64, pub carry: i32, relay_at: f64, broken_up: bool, still: f64,
}

pub fn base(i: i32) -> P2 { field().bases[i as usize] }
pub fn fence(x: f64, y: f64) -> f64 { let f = &field().fence; lerp(f.corner, f.center, (2.0 * x.atan2(y)).cos().max(0.0)) }
pub fn runner_at(p: f64) -> P2 { let i = (p.floor() as i32).clamp(0, 3); let (a, b, t) = (base(i), base(i + 1), p - i as f64); [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] }
pub fn dist(a: P2, b: P2) -> f64 { (a[0] - b[0]).hypot(a[1] - b[1]) }
fn flat(p: P3) -> P2 { [p[0], p[1]] }
fn towards(a: P2, b: P2, step: f64) -> P2 { let d = dist(a, b); if d <= step || d < 1e-9 { b } else { [a[0] + (b[0] - a[0]) / d * step, a[1] + (b[1] - a[1]) / d * step] } }

impl Live {
    pub fn new(s: &Match, c: &Contact, steal_from: usize) -> Live {
        let f = &tuning().field;
        let mut l = Live {
            rng: Rng(s.rng), events: vec![], dirty: vec![], outs: 0, errors: 0, over: false, time: 0.0, ball: [0.0, 0.0, 3.0], mode: Mode::Loose, holder: -1, held_for: 0.0,
            fielders: vec![], runners: vec![], selected: -1, steer: [0.0; 2], slide_due: -1.0, slide_tried: false, queued: 0, path: vec![], step_no: 0, path_from: 0, landed: 0, rest: 0,
            best: vec![], chaser: -1, cover: [-1; 5], safe: c.perfect, hard: ((c.speed - 60.0) / 50.0).clamp(0.0, 1.0), outs_before: s.outs, runs_to_win: 99,
            human_field: s.humans[1 - s.half], human_bat: s.humans[s.half], auto_pick: false, sure_hands: s.club(1 - s.half).perk.errors.unwrap_or(1.0), full_scrap: s.full_scrap,
            hit_bases: 0, caught: false, no_hit: false, force_ended: false, homer: false, throw_from: [0.0; 2], throw_base: 0, throw_time: 0.0, throw_total: 1.0, carry: 0,
            relay_at: -1.0, broken_up: false, still: 0.0,
        };
        if s.half == 1 && s.inning >= tuning().innings { l.runs_to_win = s.score[0] - s.score[1] + 1; }
        for i in 0..9 {
            let who = s.fielder(1 - s.half, i);
            let rate = |stat| s.rating(1 - s.half, who, stat);
            l.fielders.push(Fielder { at: field().spots[i].at, speed: f.speed + f.speed_rating * rate(Stat::Speed), glove: rate(Stat::Glove), arm: rate(Stat::Arm), stun: 0.0, name: &who.name });
        }
        l.add_runner(s, s.bat_index[s.half], 0);
        for i in 0..3 {
            if s.bases[i] < 0 { continue; }
            l.add_runner(s, s.bases[i] as usize, i as i32 + 1);
            if steal_from == i + 1 { let r = l.runners.last_mut().unwrap(); r.p += f.steal_lead; r.goal = i as i32 + 2; }
        }
        let (up, side, v) = (c.launch * std::f64::consts::PI / 180.0, c.spray * std::f64::consts::PI / 180.0, c.speed * 1.467);
        let along = up.cos() * v;
        l.fly([0.0, 0.0, 3.0], [side.sin() * along, side.cos() * along, up.sin() * v]);
        l.plan();
        if l.human_field { l.auto_pick = true; l.selected = l.nearest() as i32; }
        l
    }
    fn add_runner(&mut self, s: &Match, slot: usize, from: i32) {
        let (who, f) = (s.batter_at(s.half, slot), &tuning().field);
        self.runners.push(Runner { slot, name: &who.name, from, p: from as f64, goal: from.max(1), speed: (f.runner_speed + f.runner_rating * s.rating(s.half, who, Stat::Speed)) / 90.0, hold: false, pushed: false, greedy: false, out: false, done: false });
    }

    // ------------------------------------------------------------ the ball

    // Works out the whole path of a loose ball ahead of time; fielders read it to run to the right place.
    fn fly(&mut self, from: P3, velocity: P3) {
        self.path.clear();
        self.path_from = self.step_no;
        self.rest = PATH_TICKS;
        self.landed = -1;
        self.mode = Mode::Loose;
        self.holder = -1;
        self.homer = false;
        let ([mut x, mut y, mut z], [mut vx, mut vy, mut vz]) = (from, velocity);
        for i in 0..PATH_TICKS {
            if z > 0.0 || vz > 0.0 {
                let k = 1.0 - (vx * vx + vy * vy + vz * vz).sqrt() * DRAG * DT;
                vx *= k; vy *= k; vz = vz * k - GRAVITY * DT;
            } else {
                let slow = (1.0 - 17.0 * DT / vx.hypot(vy).max(0.01)).max(0.0);
                vx *= slow; vy *= slow; vz = 0.0;
                if vx * vx + vy * vy < 0.01 { self.rest = i; self.path.push([x, y, z]); break; }
            }
            x += vx * DT; y += vy * DT; z += vz * DT;
            if z <= 0.0 {
                z = 0.0;
                if self.landed < 0 { self.landed = self.step_no + i; }
                if vz < 0.0 { vx *= 0.78; vy *= 0.78; vz = if vz < -7.0 { -vz * 0.42 } else { 0.0 }; }
            }
            let (far, wall) = (x.hypot(y), fence(x, y));
            if !self.homer && far >= wall {
                if z > field().fence.height && self.landed < 0 { self.homer = true; } else {
                    let (nx, ny) = (x / far, y / far);
                    let dot = vx * nx + vy * ny;
                    vx = (vx - 2.0 * dot * nx) * 0.35; vy = (vy - 2.0 * dot * ny) * 0.35; vz *= 0.5;
                    x = nx * (wall - 1.0); y = ny * (wall - 1.0);
                    if self.landed < 0 { self.landed = self.step_no + i; }
                }
            }
            self.path.push([x, y, z]);
        }
        self.rest = self.rest.min(PATH_TICKS - 1);
        self.ball = from;
    }
    pub fn on_path(&self, step: i32) -> P3 { self.path[(step - self.path_from).clamp(0, self.rest) as usize] }

    // ------------------------------------------------------------ fielders

    fn steered(&self) -> bool { self.steer[0].hypot(self.steer[1]) > 0.1 }
    // Decides who chases the ball and who covers each base.
    fn plan(&mut self) {
        self.best = (0..9).map(|i| self.soonest(i)).collect();
        let steered = self.steered();
        if self.auto_pick && self.mode == Mode::Loose && !steered {
            let n = self.nearest();
            if self.best[n].0 + REPLAN < self.best[self.selected as usize].0 { self.selected = n as i32; } // clearly closer, so the name tag does not flicker
        }
        self.chaser = -1;
        if self.mode == Mode::Loose {
            for i in 0..9 {
                if i == self.selected && steered { continue; }
                // When the player is running the best fielder at the ball, only outfielders back them up.
                if steered && self.selected >= 0 && i < 6 && self.best[self.selected as usize].0 <= self.best[i as usize].0 { continue; }
                if self.chaser < 0 || self.best[i as usize].0 < self.best[self.chaser as usize].0 { self.chaser = i; }
            }
        }
        let busy = [self.chaser, self.holder, if steered { self.selected } else { -1 }];
        self.cover = [-1; 5];
        let second = if self.ball[0] > 0.0 { [5, 3, 0] } else { [3, 5, 0] };
        for (b, who) in [(1, &[2, 0, 3][..]), (2, &second[..]), (3, &[4, 5, 0][..]), (4, &[1, 0][..])] {
            if let Some(i) = who.iter().find(|i| !busy.contains(i) && !self.cover.contains(i)) { self.cover[b] = *i; }
        }
    }
    // The soonest this fielder can meet the ball, in steps, and where.
    fn soonest(&self, i: usize) -> (i32, P2) {
        if self.mode != Mode::Loose { return (9999, flat(self.ball)); }
        let f = &self.fielders[i];
        let (wait, per_step) = ((f.stun / DT).ceil() as i32, f.speed * DT);
        let mut i = (self.step_no + 1 - self.path_from).max(1);
        while i < self.rest {
            let at = self.path[i as usize];
            if at[2] <= 8.0 {
                let ticks = i + self.path_from - self.step_no;
                if dist(f.at, flat(at)) - 3.0 <= per_step * (ticks - wait).max(0) as f64 { return (ticks, flat(at)); }
            }
            i += 4;
        }
        let last = flat(self.path[self.rest as usize]);
        ((self.rest + self.path_from - self.step_no).max(wait + (dist(f.at, last) / per_step).ceil() as i32), last)
    }
    fn nearest(&self) -> usize { let mut n = 0; for i in 0..9 { if self.best[i].0 < self.best[n].0 { n = i; } } n }

    fn move_fielders(&mut self) {
        let pull = self.steer[0].hypot(self.steer[1]);
        for i in 0..9i32 {
            let f = &self.fielders[i as usize];
            if f.stun > 0.0 { self.fielders[i as usize].stun -= DT; continue; }
            let (mut target, mut speed) = (f.at, f.speed);
            let (pushed, mine) = ([f.at[0] + self.steer[0] * 20.0, f.at[1] + self.steer[1] * 20.0], i == self.selected && pull > 0.1);
            if i == self.holder { target = if self.carry > 0 { base(self.carry) } else if mine { pushed } else { f.at }; }
            else if mine { target = pushed; speed *= tuning().field.manual_bonus * pull.min(1.0); }
            else if i == self.chaser { target = self.best[i as usize].1; }
            else if let Some(b) = self.cover.iter().position(|c| *c == i) { target = base(b as i32); }
            let mut at = towards(f.at, target, speed * DT);
            let (far, max) = (at[0].hypot(at[1]), fence(at[0], at[1]) - 3.0);
            if far > max { at = [at[0] / far * max, at[1] / far * max]; }
            self.fielders[i as usize].at = at;
        }
    }
    fn try_pickup(&mut self) {
        let [bx, by, bz] = self.ball;
        let (t, in_air) = (&tuning().field, self.landed < 0 || self.step_no < self.landed);
        if bz > 8.0 || self.time < 0.2 || (self.safe && in_air) { return; }
        let (a, b) = (self.on_path(self.step_no), self.on_path(self.step_no + 1));
        let pace = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2) + (b[2] - a[2]).powi(2)).sqrt() / DT;
        let reach = if pace > 85.0 { t.liner_reach } else { t.reach };
        for i in 0..9 {
            let f = self.fielders[i].clone();
            if f.stun > 0.0 || dist(f.at, [bx, by]) > reach * if i as i32 == self.selected { 1.3 } else { 1.0 } { continue; }
            if self.rng.chance((t.error_base + t.error_hard * self.hard * (1.0 - f.glove).max(0.0)) * self.sure_hands) {
                let angle = self.rng.unit() * 2.0 * std::f64::consts::PI;
                let kick = self.rng.between(10.0, 22.0);
                self.error(i, [bx, by, 0.5], [angle.cos() * kick, angle.sin() * kick], 0.8);
                return;
            }
            if in_air {
                self.caught = true;
                self.runners[0].out = true;
                self.outs += 1;
                self.events.push(Event { by: f.name, who: self.runners[0].name, ..event("catch") });
                self.hold(i as i32);
                self.over = true;
                return;
            }
            self.hold(i as i32);
            return;
        }
    }
    fn error(&mut self, i: usize, from: P3, kick: P2, stun: f64) {
        self.errors += 1;
        self.no_hit = true;
        self.fielders[i].stun = stun;
        self.events.push(Event { by: self.fielders[i].name, ..event("error") });
        self.fly(from, [kick[0], kick[1], 4.0]);
        self.plan();
    }
    fn hold(&mut self, i: i32) {
        self.mode = Mode::Held;
        self.holder = i;
        self.held_for = 0.0;
        self.carry = 0;
        if self.human_field && i != self.selected { self.selected = i; self.steer = [0.0; 2]; }
        self.plan();
    }
    /// Sends the ball to a base. A fielder already beside it just steps over and touches it.
    pub fn throw_to(&mut self, b: i32) {
        if !(1..=4).contains(&b) { return; }
        if self.mode != Mode::Held { self.queued = if self.human_field { b } else { 0 }; return; }
        self.queued = 0;
        if self.carry == b { return; }
        let (h, target, t) = (self.holder as usize, base(b), &tuning().field);
        let f = self.fielders[h].clone();
        let far = dist(f.at, target);
        if far < 14.0 { self.carry = b; if b == 2 { self.offer_slide(far / f.speed); } return; }
        self.carry = 0; self.throw_from = f.at; self.throw_base = b; self.throw_time = 0.0; self.mode = Mode::Thrown; self.holder = -1;
        self.throw_total = (far / (t.throw_speed + t.throw_rating * f.arm)).max(0.25);
        if self.rng.chance(t.wild_throw * (1.6 - f.arm)) {
            let k = self.rng.between(22.0, 40.0) / far;
            self.error(h, [target[0], target[1], 3.0], [(target[0] - f.at[0]) * k, (target[1] - f.at[1]) * k], 0.0);
            return;
        }
        self.plan();
        if b == 2 { self.offer_slide(self.throw_total); }
    }
    fn offer_slide(&mut self, arrives_in: f64) {
        let b = &self.runners[0];
        if self.safe || !self.full_scrap || self.slide_tried || self.outs + self.outs_before >= 2 || !b.active() || b.p >= 1.0 { return; }
        if (0..self.runners.len()).any(|i| { let r = &self.runners[i]; r.from == 1 && r.active() && r.p < 2.0 && self.forced(i) }) { self.slide_due = self.time + tuning().field.slide_warning.max(arrives_in + 0.15); }
    }
    fn fly_throw(&mut self) {
        self.throw_time += DT;
        let (k, to, from) = ((self.throw_time / self.throw_total).min(1.0), base(self.throw_base), self.throw_from);
        self.ball = [lerp(from[0], to[0], k), lerp(from[1], to[1], k), 4.0 + (k * std::f64::consts::PI).sin() * dist(from, to) * 0.06];
        if k >= 1.0 { if let Some(i) = self.fielders.iter().position(|f| dist(f.at, to) < 6.0) { self.hold(i as i32); } }
    }
    /// Which base to throw to. Leads the way for the computer and lights up the best base for a player.
    pub fn best_throw(&self) -> i32 {
        if self.mode != Mode::Held { return 0; }
        let mut best = 0;
        for r in self.runners.iter().filter(|r| r.active() && r.p < r.goal as f64) {
            if dist(self.fielders[self.holder as usize].at, base(r.goal)) / tuning().field.throw_speed + 0.1 < (r.goal as f64 - r.p) / r.speed { best = best.max(r.goal); }
        }
        best
    }

    // ------------------------------------------------------------ runners

    // A runner is forced when the bases behind them are filled all the way back to the batter.
    fn forced(&self, i: usize) -> bool {
        let r = &self.runners[i];
        if self.caught || !r.active() || r.p >= r.from as f64 + 1.0 { return false; }
        if r.from == 0 { return true; }
        match self.runners.iter().position(|o| o.from == r.from - 1) {
            Some(b) => { let o = &self.runners[b]; o.active() && (self.forced(b) || (o.from == 0 && o.p >= 1.0)) }
            None => false,
        }
    }
    fn open(&self, i: usize, next: i32) -> bool {
        let lead = self.runners.iter().filter(|o| o.active() && o.from > self.runners[i].from).min_by_key(|o| o.from);
        lead.map_or(true, |l| l.goal > next || (l.goal == 4 && next < 4))
    }
    fn catchable(&self) -> bool {
        if self.safe || self.mode != Mode::Loose || self.homer || (self.step_no >= self.landed && self.landed >= 0) { return false; }
        self.best.iter().any(|b| self.step_no + b.0 < self.landed)
    }
    // Would this runner beat the ball to the next base?
    fn should_go(&self, i: usize, b: i32) -> bool {
        let (r, spot, t) = (&self.runners[i], base(b), &tuning().field);
        let speed = t.throw_speed + 14.0;
        let ball_in = match self.mode {
            Mode::Loose => { let s = self.best[self.nearest()]; s.0 as f64 * DT + t.release + 0.15 + dist(s.1, spot) / speed }
            Mode::Held => 0.35 + dist(self.fielders[self.holder as usize].at, spot) / speed,
            Mode::Thrown => self.throw_total - self.throw_time + 0.45 + dist(base(self.throw_base), spot) / speed,
        };
        (b as f64 - r.p) / r.speed + t.go_margin < ball_in
    }
    fn choose_goals(&mut self) {
        let up_for_grabs = self.catchable() && self.outs_before + self.outs < 2;
        let mut order: Vec<usize> = (0..self.runners.len()).collect();
        order.sort_by_key(|i| -self.runners[*i].from);
        for i in order {
            let r = self.runners[i].clone();
            if !r.active() { continue; }
            let (here, moving, forced, mut goal) = ((r.p + 0.001).floor() as i32, r.goal as f64 > r.p + 0.001, self.forced(i), r.goal);
            if r.from == 0 && r.p < 1.0 { goal = goal.max(1); }
            else if r.hold && !forced { self.runners[i].goal = here; continue; }
            else if r.pushed { if r.p >= r.goal as f64 { self.runners[i].pushed = false; } else { continue; } }
            else if up_for_grabs && r.p < r.from as f64 + 1.0 { self.runners[i].goal = r.from; continue; }
            else if forced { goal = goal.max(r.from + 1); }
            self.runners[i].goal = goal;
            // Look one base further just before touching the bag, or when standing on it.
            if goal as f64 - r.p < 0.22 && goal < 4 && !r.hold {
                if self.open(i, goal + 1) && self.should_go(i, goal + 1) { self.runners[i].goal += 1; }
            } else if moving && goal >= 2 && r.p - (goal as f64 - 1.0) < 0.3 && r.p > goal as f64 - 1.0 && !forced && r.from != 0 && !self.should_go(i, goal) { self.runners[i].goal -= 1; }
        }
    }
    /// GO and BACK, for everybody on the bases.
    pub fn command(&mut self, go: bool) {
        for i in 0..self.runners.len() {
            if !self.runners[i].active() { continue; }
            let next = (self.runners[i].p + 0.001).floor() as i32 + 1;
            let ok = go && self.runners[i].goal < 4 && self.runners[i].goal as f64 - self.runners[i].p < 1.0 && self.open(i, next);
            let greedy = ok && !self.forced(i);
            let r = &mut self.runners[i];
            r.hold = !go;
            r.pushed = ok;
            if ok { r.goal = next; r.greedy = greedy; }
        }
    }
    fn move_runners(&mut self) {
        for i in 0..self.runners.len() {
            let r = self.runners[i].clone();
            if !r.active() || (r.from == 0 && self.time < tuning().field.batter_start) { continue; }
            let (goal, step) = (r.goal as f64, r.speed * DT);
            let p = if (goal - r.p).abs() <= step { goal } else { r.p + (goal - r.p).signum() * step };
            self.runners[i].p = p;
            let bag = p.round() as i32;
            let held = if self.mode == Mode::Held { Some(self.fielders[self.holder as usize].at) } else { None };
            if p == bag as f64 && r.p != p && bag >= 1 {
                let beaten = self.held_for > 0.04 && held.map_or(false, |at| dist(at, base(bag)) < 4.0);
                if beaten && !(r.from == 0 && bag == 1) && self.can_be_out(i) { self.put_out(i, "tag", bag); }
                self.runners[i].greedy = false; // made it, or got back: safe again
                if !self.runners[i].out {
                    if bag == 4 { self.runners[i].done = true; if self.runs() >= self.runs_to_win { self.over = true; } }
                    else if r.from == 0 { self.hit_bases = self.hit_bases.max(bag); }
                }
            } else if r.from == 0 { self.hit_bases = self.hit_bases.max(p.floor() as i32); }
            if self.runners[i].active() && self.can_be_out(i) && p != p.round() && !(r.from == 0 && p < 1.0) && held.map_or(false, |at| dist(at, runner_at(p)) < 3.5) { self.put_out(i, "tag", r.goal.clamp(1, 4)); }
        }
    }
    fn check_forces(&mut self) {
        if self.mode != Mode::Held { return; }
        let at = self.fielders[self.holder as usize].at;
        for i in 0..self.runners.len() {
            let b = self.runners[i].from + 1;
            if !self.forced(i) || !self.can_be_out(i) || dist(at, base(b)) >= 4.0 { continue; }
            let ends = self.outs_before + self.outs == 2;
            self.put_out(i, "force", b);
            self.force_ended = ends;
            if b == 2 && !self.over && self.runners[0].active() && self.runners[0].p < 1.0 { self.relay_at = self.time + tuning().field.pivot; }
            return;
        }
    }
    fn can_be_out(&self, i: usize) -> bool { self.runners[i].greedy || !self.safe }
    fn put_out(&mut self, i: usize, kind: &'static str, b: i32) {
        self.runners[i].out = true;
        self.outs += 1;
        if self.runners[i].from == 0 { self.force_ended = self.force_ended || self.runners[i].p < 1.0; } else { self.no_hit = self.no_hit || kind == "force"; }
        self.events.push(Event { who: self.runners[i].name, n: b, by: self.fielders[self.holder as usize].name, ..event(kind) });
        if self.outs == 2 { self.events.push(event("double_play")); }
        if self.outs_before + self.outs >= 3 { self.over = true; }
    }

    // ------------------------------------------------------------ dirty play

    /// error: 0 is perfect, 1 is the edge of the window.
    pub fn slide(&mut self, error: f64) {
        if self.slide_due < 0.0 || self.slide_tried { return; }
        self.slide_tried = true;
        self.slide_due = -1.0;
        self.broken_up = error.abs() <= tuning().field.slide_good;
        self.dirty.push(self.broken_up);
        self.events.push(Event { ok: self.broken_up, ..event("takeout") });
    }
    fn cpu_slide(&mut self) {
        if self.slide_due < 0.0 || self.time < self.slide_due || self.slide_tried { return; }
        if !self.human_bat && self.rng.chance(tuning().cpu.slide_chance) { let ok = self.rng.chance(tuning().cpu.slide_success); self.slide(if ok { 0.0 } else { 1.0 }); }
        else if self.time >= self.slide_due + tuning().field.slide_window { self.slide_due = -1.0; }
    }

    // ------------------------------------------------------------ the step

    pub fn step(&mut self) {
        if self.over { return; }
        self.step_no += 1;
        self.time += DT;
        match self.mode {
            Mode::Loose => {
                self.ball = self.on_path(self.step_no);
                if self.homer && self.ball[0].hypot(self.ball[1]) >= fence(self.ball[0], self.ball[1]) { return self.clear_the_fence(); }
                self.try_pickup();
            }
            Mode::Thrown => self.fly_throw(),
            Mode::Held => { self.held_for += DT; let at = self.fielders[self.holder as usize].at; self.ball = [at[0], at[1], 4.0]; }
        }
        if self.over { return; }
        if self.step_no % REPLAN == 0 { self.plan(); }
        self.cpu_slide();
        self.move_fielders();
        self.choose_goals();
        self.move_runners();
        if !self.over { self.check_forces(); }
        if !self.over { self.think(); self.maybe_finish(); }
    }
    fn think(&mut self) {
        if self.mode != Mode::Held { return; }
        let t = &tuning().field;
        if self.queued > 0 {
            if self.held_for >= t.release * 0.5 { self.relay_at = -1.0; self.throw_to(self.queued); }
        } else if self.relay_at >= 0.0 {
            // A slide still coming in can beat the pivot, so the turn waits for it.
            if self.time >= self.relay_at.max(if self.slide_due >= 0.0 { self.slide_due + t.slide_window * 0.5 } else { 0.0 }) {
                self.relay_at = -1.0;
                if !self.broken_up && self.runners[0].active() && self.runners[0].p < 1.0 { self.throw_to(1); }
            }
        } else if !self.human_field && self.carry == 0 && self.held_for >= t.release {
            let b = self.best_throw();
            if b > 0 { self.throw_to(b); }
        }
    }
    fn clear_the_fence(&mut self) {
        for r in self.runners.iter_mut().filter(|r| r.active()) { r.done = true; r.p = 4.0; }
        self.hit_bases = 4;
        self.events.push(Event { who: self.runners[0].name, ..event("home_run") });
        self.over = true;
    }
    fn maybe_finish(&mut self) {
        let settled = self.mode == Mode::Held && self.relay_at < 0.0 && self.runners.iter().all(|r| !r.active() || r.p == r.goal as f64);
        self.still = if settled { self.still + DT } else { 0.0 };
        if self.still >= 0.45 || self.runners.iter().all(|r| !r.active()) { self.over = true; }
        else if self.time >= tuning().field.max_seconds {
            // Safety net so no play can last for ever: everyone goes back to the last base they touched.
            for r in self.runners.iter_mut().filter(|r| r.active()) { r.p = (if r.from == 0 { 1.0 } else { r.from as f64 }).max(r.p.floor()); }
            self.over = true;
        }
    }

    // ------------------------------------------------------------ the result

    pub fn runs(&self) -> i32 {
        if self.force_ended { return 0; }
        let n = self.runners.iter().filter(|r| r.done).count() as i32;
        if self.homer && self.hit_bases == 4 { n } else { n.min(self.runs_to_win) }
    }
    pub fn is_hit(&self) -> bool { !(self.no_hit || self.caught || self.hit_bases == 0) }
    /// Call once when over: names the hit, if it was one.
    pub fn close(&mut self) {
        if self.is_hit() && self.hit_bases < 4 { self.events.insert(0, Event { who: self.runners[0].name, ..event(["single", "double", "triple"][self.hit_bases.clamp(1, 3) as usize - 1]) }); }
    }
    pub fn final_bases(&self) -> [i32; 3] {
        let mut out = [-1; 3];
        for r in self.runners.iter().filter(|r| r.active()) {
            let mut b = ((r.p + 0.001).floor() as i32).clamp(1, 3) as usize;
            while b < 3 && out[b - 1] >= 0 { b += 1; }
            out[b - 1] = r.slot as i32;
        }
        out
    }
}
