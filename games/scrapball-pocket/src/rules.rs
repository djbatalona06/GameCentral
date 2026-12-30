//! The rulebook. Same rules, same numbers and same dice as the original Scrapball (games/scrapball/src/core/rules.gd).
//! No drawing, no clocks, no input: the same state and the same input always give the same answer.
//! tests/rules.rs checks it against the JavaScript version pitch for pitch.
use nanoserde::{DeJson, SerJson};
use std::sync::OnceLock;

#[derive(DeJson)] pub struct Kind { pub label: String, pub time: f64, pub break_x: f64, pub break_y: f64 }
#[derive(DeJson)] pub struct Kinds { pub heat: Kind, pub hook: Kind, pub change: Kind }
#[derive(DeJson)] pub struct Pitching {
    pub sweet_band: f64, pub sweet_scatter: f64, pub miss_scatter: f64, pub loaded_pitches: i32, pub loaded_band: f64, pub loaded_scatter: f64,
    pub loaded_break: f64, pub wild_error: f64, pub wild_chance: f64, pub zone: f64, pub hit_batter: f64, pub easy_band: f64, pub hard_band: f64,
    pub soft_time: f64, pub hard_time: f64,
}
#[derive(DeJson)] pub struct Stamina { pub per_pitch: f64, pub relief: f64, pub tired: f64, pub slow: f64, pub scatter: f64, pub band: f64, pub cpu_change: f64 }
#[derive(DeJson)] pub struct Level { pub label: String, pub window: f64, pub band: f64, pub meter: f64, pub marker: f64, pub cpu: f64 }
#[derive(DeJson)] pub struct Ratings { pub top: f64 }
#[derive(DeJson)] pub struct Swing { pub label: String, pub reach: f64, pub window: f64, pub exit: f64 }
#[derive(DeJson)] pub struct Batting {
    pub swing_window: f64, pub reach: f64, pub reach_contact: f64, pub foul_quality: f64, pub foul_timing: f64, pub foul_chance: f64,
    pub exit_base: f64, pub exit_quality: f64, pub exit_power: f64, pub exit_noise: f64, pub launch_base: f64, pub launch_aim: f64, pub launch_noise: f64,
    pub spray_timing: f64, pub spray_noise: f64, pub hard_hit: f64, pub lean_window: f64, pub lean_inside: f64, pub fired_up: f64, pub oval: f64,
    pub perfect: f64, pub perfect_exit: f64, pub marker_settle: f64, pub swings: Vec<Swing>,
}
#[derive(DeJson)] pub struct Cpu {
    pub timing_sd: f64, pub aim_sd: f64, pub corner_penalty: f64, pub break_penalty: f64, pub speed_penalty: f64, pub swing_zone: f64, pub swing_edge: f64,
    pub swing_far: f64, pub release_sd: f64, pub load_chance: f64, pub lean_chance: f64, pub lean_success: f64, pub slide_chance: f64,
    pub slide_success: f64, pub steal_chance: f64, pub scrap_success: f64,
}
#[derive(DeJson)] pub struct Steal { pub base: f64, pub speed: f64, pub arm: f64, pub heat: f64, pub slow: f64, pub third: f64 }
#[derive(DeJson)] pub struct Play {
    pub speed: f64, pub speed_rating: f64, pub manual_bonus: f64, pub reach: f64, pub liner_reach: f64, pub throw_speed: f64, pub throw_rating: f64,
    pub release: f64, pub pivot: f64, pub error_base: f64, pub error_hard: f64, pub wild_throw: f64, pub runner_speed: f64, pub runner_rating: f64,
    pub batter_start: f64, pub steal_lead: f64, pub go_margin: f64, pub slide_warning: f64, pub slide_window: f64, pub slide_good: f64, pub max_seconds: f64,
}
#[derive(DeJson)] pub struct Grudge { pub max: f64, pub hard_hit: f64, pub attempt: f64, pub success: f64, pub hit_batter: f64 }
#[derive(DeJson)] pub struct Scrap { pub wins: i32, pub exchanges: usize, pub ring_time: f64, pub ring_faster: f64, pub tough_max: i32 }
#[derive(DeJson)] pub struct Tuning {
    pub innings: i32, pub stat_point: f64, pub pitches: Kinds, pub pitching: Pitching, pub stamina: Stamina, pub difficulty: Vec<Level>, pub ratings: Ratings,
    pub batting: Batting, pub cpu: Cpu, pub steal: Steal, pub field: Play, pub grudge: Grudge, pub scrap: Scrap,
}
#[derive(DeJson)] pub struct Fence { pub corner: f64, pub center: f64, pub height: f64 }
#[derive(DeJson)] pub struct Spot { pub pos: String, pub at: [f64; 2] }
#[derive(DeJson)] pub struct Field { pub bases: Vec<[f64; 2]>, pub fence: Fence, pub spots: Vec<Spot> }

#[derive(DeJson, Clone)] #[nserde(default)]
pub struct Man {
    pub name: String, pub pos: String, pub bats: String, pub power: Option<f64>, pub contact: Option<f64>, pub speed: Option<f64>,
    pub glove: Option<f64>, pub arm: Option<f64>, pub control: Option<f64>, pub stuff: Option<f64>,
}
impl Default for Man { fn default() -> Self { Man { name: String::new(), pos: String::new(), bats: "R".into(), power: None, contact: None, speed: None, glove: None, arm: None, control: None, stuff: None } } }
impl Man { pub fn right(&self) -> bool { self.bats == "R" } }
#[derive(DeJson)] pub struct Stats { pub hit: f64, pub throw: f64, pub field: f64, pub run: f64 }
#[derive(DeJson, Default)] #[nserde(default)]
pub struct Perk {
    pub text: String, pub loaded_pitches: i32, pub exit: f64, pub grudge_start: f64, pub steal: f64,
    pub errors: Option<f64>, pub heat: Option<f64>, pub reach: Option<f64>, pub rally: Option<f64>,
}
#[derive(DeJson)] pub struct Club {
    pub name: String, pub short: String, pub abbr: String, pub color: String, pub style: String, pub stats: Stats, pub perk: Perk, pub rival: String,
    pub pitcher: Man, pub bullpen: Vec<Man>, pub lineup: Vec<Man>,
}
impl Club { pub fn staff(&self, i: usize) -> &Man { if i == 0 { &self.pitcher } else { &self.bullpen[i - 1] } } }

pub fn tuning() -> &'static Tuning { static T: OnceLock<Tuning> = OnceLock::new(); T.get_or_init(|| DeJson::deserialize_json(include_str!("../../scrapball/src/data/tuning.json")).expect("tuning.json")) }
pub fn field() -> &'static Field { static T: OnceLock<Field> = OnceLock::new(); T.get_or_init(|| DeJson::deserialize_json(include_str!("../../scrapball/src/data/field.json")).expect("field.json")) }
pub const IDS: [&str; 8] = ["grifters", "haymakers", "banditos", "jackrabbits", "snappers", "comets", "owls", "strays"];
pub fn club_id(name: &str) -> usize { IDS.iter().position(|n| *n == name).expect("a club") }

/// Club stats run 1 to 10 and 5 is ordinary. Each point either side moves every player on the club.
pub fn clubs() -> &'static Vec<Club> {
    static T: OnceLock<Vec<Club>> = OnceLock::new();
    T.get_or_init(|| {
        let mut all: std::collections::HashMap<String, Club> = DeJson::deserialize_json(include_str!("../../scrapball/src/data/clubs.json")).expect("clubs.json");
        IDS.iter().map(|id| {
            let mut c = all.remove(*id).expect("a club");
            let points = |stat: f64| (stat - 5.0) * tuning().stat_point;
            let (hit, throw, glove, run) = (points(c.stats.hit), points(c.stats.throw), points(c.stats.field), points(c.stats.run));
            for man in std::iter::once(&mut c.pitcher).chain(c.bullpen.iter_mut()).chain(c.lineup.iter_mut()) {
                for (stat, by) in [(&mut man.power, hit), (&mut man.contact, hit), (&mut man.control, throw), (&mut man.stuff, throw), (&mut man.arm, throw), (&mut man.glove, glove), (&mut man.speed, run)] {
                    if let Some(n) = stat { if by != 0.0 { *n = (*n + by).clamp(0.05, 1.2); } }
                }
            }
            c
        }).collect()
    })
}

pub fn lerp(a: f64, b: f64, t: f64) -> f64 { a + (b - a) * t }

/// Small seeded dice (mulberry32). The whole state is one number, so it fits in a save.
#[derive(Clone)] pub struct Rng(pub u32);
impl Rng {
    pub fn next(&mut self) -> u32 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        t ^ (t >> 14)
    }
    pub fn unit(&mut self) -> f64 { self.next() as f64 / 4294967296.0 }
    pub fn between(&mut self, a: f64, b: f64) -> f64 { a + (b - a) * self.unit() }
    pub fn chance(&mut self, p: f64) -> bool { self.unit() < p }
    pub fn pick(&mut self, n: usize) -> usize { (self.unit() * n as f64) as usize }
    pub fn bell(&mut self) -> f64 { let a = (-2.0 * self.unit().max(1e-9).ln()).sqrt(); a * (std::f64::consts::TAU * self.unit()).cos() }
}

#[derive(Clone, Copy, PartialEq, Debug, SerJson, DeJson)] pub enum Phase { Pitching, Batting, Break, Scrap, Over }
#[derive(Clone, Copy, PartialEq, Debug)] pub enum Type { Heat, Hook, Change }
pub const TYPES: [Type; 3] = [Type::Heat, Type::Hook, Type::Change];
impl Type { pub fn kind(self) -> &'static Kind { let p = &tuning().pitches; match self { Type::Heat => &p.heat, Type::Hook => &p.hook, Type::Change => &p.change } } }
#[derive(Clone, Copy, PartialEq)] pub enum Stat { Power, Contact, Control, Stuff, Arm, Glove, Speed }

/// Something that happened, for the scoreboard, the sounds and the big words.
#[derive(Clone, Debug, Default, PartialEq)] pub struct Event { pub e: &'static str, pub who: &'static str, pub by: &'static str, pub n: i32, pub ok: bool }
pub fn event(e: &'static str) -> Event { Event { e, ..Default::default() } }

#[derive(Clone, Debug, PartialEq, SerJson, DeJson)]
pub struct Match {
    pub v: i32, pub phase: Phase, pub rng: u32, pub full_scrap: bool, pub clubs: [usize; 2], pub humans: [bool; 2], pub difficulty: usize,
    pub inning: i32, pub half: usize, pub outs: i32, pub balls: i32, pub strikes: i32, pub score: [i32; 2], pub line: Vec<Vec<i32>>, pub hits: [i32; 2], pub errors: [i32; 2],
    pub bat_index: [usize; 2], pub bases: [i32; 3], pub grudge: f64, pub loaded: i32, pub fired_side: i32, pub fired_until: i32, pub tough: [i32; 2],
    pub after_scrap: bool, pub scrap_seed: u32, pub pitcher_index: [usize; 2], pub stamina: [f64; 2], pub highlights: Vec<String>,
}
#[derive(Clone, Copy, Debug)] pub struct Flight { pub kind: Type, pub x: f64, pub y: f64, pub time: f64, pub loaded: bool, pub wild: bool, pub break_x: f64, pub break_y: f64 }
#[derive(Clone, Copy, PartialEq, Debug)] pub enum Do { Take, Swing, Lean }
#[derive(Clone, Copy, Debug)] pub struct Action { pub what: Do, pub t: f64, pub x: f64, pub y: f64, pub kind: usize }
pub const TAKE: Action = Action { what: Do::Take, t: 0.0, x: 0.0, y: 0.0, kind: 0 };
#[derive(Clone, Copy, PartialEq, Debug)] pub enum Call { Ball, Strike, Whiff, Foul, InPlay, HitByPitch }
impl Call { pub fn name(self) -> &'static str { match self { Call::Ball => "ball", Call::Strike => "strike", Call::Whiff => "whiff", Call::Foul => "foul", Call::InPlay => "in_play", Call::HitByPitch => "hit_by_pitch" } } }
#[derive(Clone, Copy, Debug)] pub struct Contact { pub speed: f64, pub hard: bool, pub launch: f64, pub spray: f64, pub perfect: bool }
pub struct Plate { pub call: Call, pub events: Vec<Event>, pub met: f64, pub contact: Option<Contact> }
pub struct Plan { pub kind: Type, pub x: f64, pub y: f64, pub error: f64, pub power: f64, pub load: bool }

pub fn quality(t: f64, d: f64) -> f64 { if t < 1.0 && d < 1.0 { (1.0 - t.powf(1.6)) * (1.0 - d.powf(1.6)) } else { 0.0 } }
pub fn is_strike(f: &Flight) -> bool { let z = tuning().pitching.zone; f.x.abs() <= z && f.y.abs() <= z }

impl Match {
    pub fn new(seed: u32, away: usize, home: usize, humans: [bool; 2], full_scrap: bool, difficulty: usize) -> Match {
        let start = |c: usize| clubs()[c].perk.grudge_start;
        Match {
            v: 1, phase: Phase::Pitching, rng: seed, full_scrap, clubs: [away, home], humans, difficulty,
            inning: 1, half: 0, outs: 0, balls: 0, strikes: 0, score: [0, 0], line: vec![vec![0], vec![]], hits: [0, 0], errors: [0, 0],
            bat_index: [0, 0], bases: [-1; 3], grudge: if full_scrap { start(home).max(start(away)) } else { 0.0 },
            loaded: 0, fired_side: -1, fired_until: -1, tough: [0, 0], after_scrap: false, scrap_seed: 0, pitcher_index: [0, 0], stamina: [100.0; 2], highlights: vec![],
        }
    }
    // Runs f with the match dice and puts them back afterwards.
    fn roll<T>(&mut self, f: impl FnOnce(&mut Match, &mut Rng) -> T) -> T { let mut r = Rng(self.rng); let out = f(self, &mut r); self.rng = r.0; out }

    pub fn club(&self, side: usize) -> &'static Club { &clubs()[self.clubs[side]] }
    pub fn batter_at(&self, side: usize, slot: usize) -> &'static Man { &self.club(side).lineup[slot] }
    pub fn batter(&self) -> &'static Man { self.batter_at(self.half, self.bat_index[self.half]) }
    pub fn pitcher(&self) -> &'static Man { self.club(1 - self.half).staff(self.pitcher_index[1 - self.half]) }
    pub fn half_key(&self) -> i32 { (self.inning - 1) * 2 + self.half as i32 }
    pub fn fired_up(&self) -> bool { self.fired_side == self.half as i32 && self.half_key() <= self.fired_until }
    pub fn side_sign(&self) -> f64 { if self.batter().right() { 1.0 } else { -1.0 } }
    pub fn human_bats(&self) -> bool { self.humans[self.half] }
    pub fn fielder(&self, side: usize, spot: usize) -> &'static Man {
        let c = self.club(side);
        if spot == 0 { c.staff(self.pitcher_index[side]) } else { c.lineup.iter().find(|p| p.pos == field().spots[spot].pos).expect("a fielder") }
    }
    fn level(&self) -> &'static Level { &tuning().difficulty[self.difficulty] }
    fn cpu_skill(&self) -> f64 { if self.humans[0] || self.humans[1] { self.level().cpu } else { 1.0 } }
    pub fn rating(&self, side: usize, who: &Man, stat: Stat) -> f64 {
        // Pitchers have no speed, glove or arm of their own in the club file, so they get ordinary ones.
        let mut n = match stat { Stat::Power => who.power, Stat::Contact => who.contact, Stat::Control => who.control, Stat::Stuff => who.stuff, Stat::Arm => who.arm.or(Some(0.7)), Stat::Glove => who.glove.or(Some(0.5)), Stat::Speed => who.speed.or(Some(0.4)) }.unwrap_or(0.5);
        if !matches!(stat, Stat::Glove | Stat::Speed) { n += tuning().stat_point * self.tough[side] as f64; }
        n.clamp(0.0, tuning().ratings.top)
    }

    // ------------------------------------------------------------ pitching

    pub fn freshness(&self) -> f64 { (self.stamina[1 - self.half] / tuning().stamina.tired).clamp(0.0, 1.0) }
    pub fn can_change_pitcher(&self) -> bool { self.balls == 0 && self.strikes == 0 && self.pitcher_index[1 - self.half] < 2 }
    pub fn change_pitcher(&mut self) {
        if !self.can_change_pitcher() { return; }
        self.pitcher_index[1 - self.half] += 1;
        self.stamina[1 - self.half] = 100.0;
        self.loaded = 0;
    }
    pub fn can_load(&self) -> bool { self.full_scrap && self.loaded == 0 }
    pub fn load_up(&mut self) {
        if !self.can_load() { return; }
        self.loaded = tuning().pitching.loaded_pitches + self.club(1 - self.half).perk.loaded_pitches;
        self.add_grudge(tuning().grudge.attempt);
    }
    /// Half-width of the release sweet spot, as a share of the whole meter. Harder throws and tired arms leave less room.
    pub fn sweet_band(&self, power: f64) -> f64 {
        let t = &tuning().pitching;
        let mut band = t.sweet_band * if self.loaded > 0 { t.loaded_band } else { 1.0 } * lerp(t.easy_band, t.hard_band, power);
        if self.humans[1 - self.half] { band *= self.level().band; }
        band * lerp(tuning().stamina.band, 1.0, self.freshness())
    }
    /// A chosen pitch, target and release error (-1 early .. 1 late) become a ball in flight.
    /// The strike zone runs from -1 to 1 both ways and y is up.
    pub fn deliver(&mut self, kind: Type, target: [f64; 2], error: f64, power: f64) -> Flight {
        let (t, st, k, side, loaded, fresh) = (&tuning().pitching, &tuning().stamina, kind.kind(), 1 - self.half, self.loaded > 0, self.freshness());
        self.roll(|s, rng| {
            let band = s.sweet_band(power);
            let miss = ((error.abs() - band) / (1.0 - band)).clamp(0.0, 1.0);
            let mut scatter = (t.sweet_scatter + t.miss_scatter * miss) * (1.3 - 0.5 * s.rating(side, s.pitcher(), Stat::Control)) * lerp(st.scatter, 1.0, fresh);
            if loaded { scatter *= t.loaded_scatter; }
            let angle = rng.unit() * 2.0 * std::f64::consts::PI;
            let spread = scatter * rng.unit().sqrt();
            let far = target[0].hypot(target[1]);
            let pull = if far > 2.2 { 2.2 / far } else { 1.0 };
            let (mut x, mut y) = (target[0] * pull + angle.cos() * spread, target[1] * pull + angle.sin() * spread);
            let wild = loaded && error.abs() >= t.wild_error && rng.chance(t.wild_chance);
            if wild { x = 1.7 * s.side_sign(); y = -1.7; }
            let bend = (0.85 + 0.3 * s.rating(side, s.pitcher(), Stat::Stuff)) * if loaded { t.loaded_break } else { 1.0 };
            let mut time = k.time * lerp(t.soft_time, t.hard_time, power) * lerp(st.slow, 1.0, fresh);
            if kind == Type::Heat { time *= s.club(side).perk.heat.unwrap_or(1.0); }
            let tiring = st.per_pitch * lerp(0.7, 1.3, power) * if s.pitcher_index[side] == 0 { 1.0 } else { st.relief };
            s.stamina[side] = (s.stamina[side] - (tiring + 0.5).floor()).max(0.0);
            Flight { kind, x, y, time, loaded, wild, break_x: -k.break_x * bend, break_y: k.break_y * bend }
        })
    }
    fn inside(&self, f: &Flight) -> f64 { -f.x * self.side_sign() }
    pub fn can_lean(&self, f: &Flight) -> bool { self.full_scrap && !f.wild && self.inside(f) >= tuning().batting.lean_inside }

    // ------------------------------------------------------------ at the plate

    pub fn swing_window(&self) -> f64 {
        let easy = if self.humans[self.half] { self.level().window } else { 1.0 };
        let rally = if self.score[self.half] < self.score[1 - self.half] { self.club(self.half).perk.rally.unwrap_or(1.0) } else { 1.0 };
        tuning().batting.swing_window * easy * rally * if self.fired_up() { tuning().batting.fired_up } else { 1.0 }
    }
    pub fn reach(&self, kind: usize) -> f64 {
        let b = &tuning().batting;
        b.reach * b.swings[kind].reach * self.club(self.half).perk.reach.unwrap_or(1.0) * (1.0 + b.reach_contact * (self.rating(self.half, self.batter(), Stat::Contact) - 0.55))
    }
    /// Settles one pitch.
    pub fn plate(&mut self, f: &Flight, a: &Action, steal_from: usize) -> Plate {
        let b = &tuning().batting;
        let mut out = Plate { call: Call::Ball, events: vec![], met: 0.0, contact: None };
        if self.loaded > 0 { self.loaded -= 1; }
        self.roll(|s, rng| {
            if a.what == Do::Swing {
                out.call = Call::Whiff;
                let under = (f.y - a.y) * b.oval;
                let t = a.t.abs() / b.swings[a.kind].window;
                let d = ((f.x - a.x) / b.oval).hypot(under) / s.reach(a.kind);
                if t < 1.0 && d < 1.0 {
                    let (met, best) = (quality(t, d), t < b.perfect && d < b.perfect);
                    out.met = met;
                    if met < b.foul_quality || t > b.foul_timing || (rng.chance(b.foul_chance) && !best) { out.call = Call::Foul; } else {
                        out.call = Call::InPlay;
                        out.contact = Some(s.contact(rng, a.t, under, met, b.swings[a.kind].exit + if best { b.perfect_exit } else { 0.0 }, best));
                    }
                }
            } else if a.what == Do::Lean {
                let ok = s.can_lean(f) && a.t.abs() <= 1.0;
                out.call = if ok { Call::HitByPitch } else { Call::Strike };
                out.events.push(Event { ok, ..event("lean") });
                s.add_grudge(tuning().grudge.attempt + if ok { tuning().grudge.success } else { 0.0 });
            } else if is_strike(f) { out.call = Call::Strike; }
            else if s.inside(f) >= tuning().pitching.hit_batter && f.y.abs() < 1.4 {
                out.call = Call::HitByPitch;
                s.add_grudge(tuning().grudge.hit_batter);
            }
            if out.call != Call::InPlay { s.settle_count(rng, &mut out, f, steal_from); }
        });
        out
    }
    fn contact(&mut self, rng: &mut Rng, t: f64, under: f64, met: f64, extra: f64, perfect: bool) -> Contact {
        let b = &tuning().batting;
        let mut speed = b.exit_base + b.exit_quality * met + b.exit_power * (self.rating(self.half, self.batter(), Stat::Power) - 0.5) + extra + b.exit_noise * rng.bell();
        speed = (speed + self.club(self.half).perk.exit).clamp(38.0, 114.0);
        let hard = speed >= b.hard_hit;
        if hard { self.add_grudge(tuning().grudge.hard_hit); }
        let launch = (b.launch_base + b.launch_aim * under + b.launch_noise * rng.bell()).clamp(-14.0, 68.0);
        Contact { speed, hard, launch, spray: (self.side_sign() * b.spray_timing * t + b.spray_noise * rng.bell()).clamp(-43.0, 43.0), perfect }
    }
    fn settle_count(&mut self, rng: &mut Rng, out: &mut Plate, f: &Flight, steal_from: usize) {
        let who = self.batter().name.as_str();
        let swinging = out.call == Call::Whiff;
        match out.call {
            Call::Ball => {
                self.balls += 1;
                out.events.push(event("ball"));
                if self.balls == 4 { out.events.push(Event { who, ..event("walk") }); self.take_first(&mut out.events); return; }
            }
            Call::HitByPitch => { out.events.push(Event { who, ..event("hbp") }); self.take_first(&mut out.events); return; }
            Call::Foul => { self.strikes = (self.strikes + 1).min(2); out.events.push(event("foul")); return; }
            _ => { self.strikes += 1; out.events.push(Event { ok: swinging, ..event("strike") }); }
        }
        if self.strikes == 3 {
            out.events.push(Event { who, ok: swinging, ..event("strikeout") });
            self.outs += 1;
            self.next_batter();
        }
        if self.outs == 3 { return; }
        if f.wild {
            out.events.push(event("wild_pitch"));
            for i in [2, 1, 0] {
                if self.bases[i] < 0 { continue; }
                if i == 2 { self.score_runs(1, &mut out.events); } else { self.bases[i + 1] = self.bases[i]; }
                self.bases[i] = -1;
            }
        } else if self.can_steal(steal_from) { self.steal(rng, steal_from, f, &mut out.events); }
    }
    /// A runner can steal when the next base is open. 1 = steal second, 2 = steal third.
    pub fn can_steal(&self, from: usize) -> bool { (from == 1 || from == 2) && self.bases[from - 1] >= 0 && self.bases[from] < 0 }
    fn steal(&mut self, rng: &mut Rng, from: usize, f: &Flight, events: &mut Vec<Event>) {
        let (t, runner) = (&tuning().steal, self.batter_at(self.half, self.bases[from - 1] as usize));
        let mut p = t.base + t.speed * (self.rating(self.half, runner, Stat::Speed) - 0.5) - t.arm * (self.rating(1 - self.half, self.fielder(1 - self.half, 1), Stat::Arm) - 0.5);
        p += self.club(self.half).perk.steal + if f.kind == Type::Heat { t.heat } else { t.slow } + if from == 2 { t.third } else { 0.0 };
        let ok = rng.chance(p);
        events.push(Event { ok, n: from as i32, who: &runner.name, ..event("steal") });
        if ok { self.bases[from] = self.bases[from - 1]; } else { self.outs += 1; }
        self.bases[from - 1] = -1;
    }
    // Walk or hit batter: only runners with nowhere to go are pushed along.
    fn take_first(&mut self, events: &mut Vec<Event>) {
        let mut carry = self.bat_index[self.half] as i32;
        for i in 0..3 {
            std::mem::swap(&mut self.bases[i], &mut carry);
            if carry < 0 { break; }
        }
        self.next_batter();
        if carry >= 0 { self.score_runs(1, events); }
    }
    fn next_batter(&mut self) { self.bat_index[self.half] = (self.bat_index[self.half] + 1) % 9; self.balls = 0; self.strikes = 0; }
    fn score_runs(&mut self, n: i32, events: &mut Vec<Event>) {
        if n <= 0 { return; }
        self.score[self.half] += n;
        *self.line[self.half].last_mut().expect("an inning") += n;
        events.push(Event { n, ..event("runs") });
    }
    fn add_grudge(&mut self, n: f64) { if self.full_scrap { self.grudge = (self.grudge + n).min(tuning().grudge.max); } }

    // ------------------------------------------------------------ after a ball in play

    pub fn finish_live(&mut self, live: &crate::live::Live) -> Vec<Event> {
        let (mut events, side) = (live.events.clone(), self.half);
        self.outs = (self.outs + live.outs).min(3);
        self.errors[1 - side] += live.errors;
        if live.is_hit() { self.hits[side] += 1; }
        self.bases = live.final_bases();
        for ok in &live.dirty { self.add_grudge(tuning().grudge.attempt + if *ok { tuning().grudge.success } else { 0.0 }); }
        self.next_batter();
        self.score_runs(live.runs(), &mut events);
        self.rng = live.rng.0;
        events
    }
    /// Picks the next phase. Order matters: game over, then third out, then a scrap.
    pub fn after_play(&mut self, events: &[Event]) {
        let last = self.inning >= tuning().innings;
        if self.half == 1 && last && self.score[1] > self.score[0] { self.phase = Phase::Over; return; }
        let third = self.outs >= 3;
        if third {
            if last && (if self.half == 0 { self.score[1] > self.score[0] } else { self.score[0] != self.score[1] }) { self.phase = Phase::Over; return; }
            self.close_half();
        }
        if self.full_scrap && self.grudge >= tuning().grudge.max {
            self.phase = Phase::Scrap;
            self.after_scrap = third;
            self.roll(|s, rng| s.scrap_seed = rng.next());
        } else { self.phase = if third { Phase::Break } else { self.pre_pitch() }; }
        for e in events {
            let what = match e.e {
                "home_run" => format!("{} goes deep", e.who),
                "takeout" if e.ok => "Take-out slide breaks up two".into(),
                "lean" if e.ok => "Leaned in and wore one".into(),
                _ => continue,
            };
            self.note(format!("{what}, inning {}", self.inning));
        }
    }
    fn note(&mut self, what: String) { self.highlights.push(what); if self.highlights.len() > 3 { self.highlights.remove(0); } }
    pub fn pre_pitch(&self) -> Phase { if self.half == 0 { Phase::Pitching } else { Phase::Batting } }
    fn close_half(&mut self) {
        if self.fired_side >= 0 && self.half_key() >= self.fired_until { self.fired_side = -1; self.fired_until = -1; }
        self.inning += self.half as i32;
        self.half = 1 - self.half;
        self.line[self.half].push(0);
        self.outs = 0; self.balls = 0; self.strikes = 0; self.loaded = 0;
        self.bases = [-1; 3];
    }
    pub fn leave_break(&mut self) { self.phase = self.pre_pitch(); }

    // ------------------------------------------------------------ the scrap

    /// How the computer does in each exchange: a timing error per round (1 = edge of the sweet spot).
    pub fn scrap_cpu(&self) -> Vec<f64> {
        let mut rng = Rng(self.scrap_seed);
        (0..tuning().scrap.exchanges).map(|_| if rng.chance(tuning().cpu.scrap_success) { rng.between(0.0, 0.9) } else { rng.between(1.1, 3.0) }).collect()
    }
    pub fn finish_scrap(&mut self, winner: usize) {
        self.grudge = 0.0;
        self.fired_side = winner as i32;
        self.fired_until = self.half_key() + if winner == self.half { 0 } else { 1 };
        if self.humans[winner] && !self.humans[1 - winner] { self.tough[winner] = (self.tough[winner] + 1).min(tuning().scrap.tough_max); }
        self.note(format!("{} won the scrap", self.club(winner).short));
        self.phase = if self.after_scrap { Phase::Break } else { self.pre_pitch() };
        self.after_scrap = false;
    }

    // ------------------------------------------------------------ the computer player

    pub fn cpu_pitch(&mut self) -> Plan {
        if self.stamina[1 - self.half] < tuning().stamina.cpu_change { self.change_pitcher(); }
        self.roll(|s, rng| {
            let behind = s.balls - s.strikes;
            let kind = if rng.chance(0.4 + 0.1 * behind as f64) { Type::Heat } else { TYPES[1 + rng.pick(2)] };
            let size = if behind > 0 { 1.28 } else if s.strikes == 2 { 1.55 } else { 1.42 };
            let (x, y) = (rng.between(-size, size), rng.between(-size, size));
            let error = (rng.bell() * tuning().cpu.release_sd / s.cpu_skill()).clamp(-1.0, 1.0);
            let power = rng.between(0.3, 0.7);
            Plan { kind, x, y, error, power, load: s.can_load() && rng.chance(tuning().cpu.load_chance) }
        })
    }
    pub fn cpu_bat(&mut self, f: &Flight) -> Action {
        let c = &tuning().cpu;
        self.roll(|s, rng| {
            let mut out = TAKE;
            let (far, bend) = (f.x.abs().max(f.y.abs()), f.break_x.hypot(f.break_y));
            let mut at = if far <= 1.0 { c.swing_zone } else { lerp(c.swing_edge, c.swing_far, ((far - 1.0) / 0.6).clamp(0.0, 1.0)) };
            at += if s.strikes == 2 { 0.12 } else if s.balls == 3 { -0.15 } else { 0.0 };
            if s.can_lean(f) && !is_strike(f) && rng.chance(c.lean_chance) {
                out.what = Do::Lean;
                out.t = if rng.chance(c.lean_success) { 0.0 } else { 2.0 };
            } else if !f.wild && rng.chance(at) {
                let mut hard = c.corner_penalty * far + c.break_penalty * bend - 0.35 * (s.rating(s.half, s.batter(), Stat::Contact) - 0.5);
                hard += c.speed_penalty * (f.kind.kind().time / f.time - 1.0);
                let ease = s.swing_window() / tuning().batting.swing_window * s.cpu_skill();
                out.what = Do::Swing;
                out.t = rng.bell() * (c.timing_sd + hard) / ease;
                out.x = f.x + rng.bell() * (c.aim_sd + hard * 0.5) * 0.7 / s.cpu_skill();
                out.y = f.y + rng.bell() * (c.aim_sd + hard * 0.5) * 0.7 / s.cpu_skill();
            }
            out
        })
    }
    pub fn cpu_steal(&mut self) -> usize {
        self.roll(|s, rng| {
            for from in [2, 1] {
                if s.can_steal(from) && s.outs < 2 && s.rating(s.half, s.batter_at(s.half, s.bases[from - 1] as usize), Stat::Speed) > 0.6 && rng.chance(tuning().cpu.steal_chance) { return from; }
            }
            0
        })
    }
}

/// Returns the pips each side has won, and the winner once there is one.
pub fn scrap_score(away: &[f64], home: &[f64]) -> ([i32; 2], Option<usize>) {
    let (mut pips, mut total) = ([0, 0], [0.0, 0.0]);
    for i in 0..away.len().min(home.len()) {
        for (side, e) in [away[i].abs(), home[i].abs()].into_iter().enumerate() { total[side] += e; pips[side] += (e <= 1.0) as i32; }
        if pips[0].max(pips[1]) >= tuning().scrap.wins || i + 1 >= tuning().scrap.exchanges {
            // Level on pips: the steadier hand takes it, so a scrap always has a winner.
            return (pips, Some(if pips[0] > pips[1] || (pips[0] == pips[1] && total[0] < total[1]) { 0 } else { 1 }));
        }
    }
    (pips, None)
}
