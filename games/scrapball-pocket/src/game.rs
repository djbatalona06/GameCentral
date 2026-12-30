//! A game from first pitch to last, written in the order it happens. Each step waits for the clock or for your thumb.
use crate::{body::*, booth, canvas::*, gfx::*, host, live::*, rules::*, show::*};
use macroquad::input::KeyCode as Key;
use macroquad::math::{vec3, Vec3};

const ZW: f32 = 1.15; const ZH: f32 = 1.35; const ZY: f32 = 3.35; // the strike zone, in feet
const MOUND: f32 = 0.7;
const GOLD_AT: f32 = 0.7; // where in each pulse the ring turns gold
const CONTACT_AT: f32 = 0.11; // a swing meets the ball this long after your thumb lifts
const RELEASE_AT: f32 = 0.98;
const NUMBERS: [u32; 9] = [7, 23, 44, 99, 12, 21, 8, 5, 17];
const ARMS: [u32; 3] = [31, 42, 55];
const BAT: usize = 9; const UMP: usize = 10;
fn zone(x: f64, y: f64, z: f32) -> Vec3 { vec3(x as f32 * ZW, ZY + y as f32 * ZH, z) }
fn find<'a>(ev: &'a [Event], e: &str) -> Option<&'a Event> { ev.iter().find(|x| x.e == e) }
const PIT: [(Type, u32); 3] = [(Type::Heat, 0xb93232), (Type::Hook, 0x2f6c8c), (Type::Change, 0x4b3a86)];
const SWINGS: [(&str, usize, u32); 3] = [("SLAP", 1, 0x2f6c8c), ("SWING", 0, 0xb93232), ("HACK", 2, 0x4b3a86)];
struct Pitch { f: Flight, from: Vec3, t0: f32 }

pub struct Game { pub v: Show, pub s: Match, runners: Vec<(usize, usize)>, pitch: Option<Pitch>, loose: Option<Vec3>, aim: [f64; 2], pick: Type, steal: usize, turn: usize, shot: u8, verdict: &'static str, card: bool }

impl Game {
    pub fn new(v: Show, s: Match) -> Game { Game { v, s, runners: vec![], pitch: None, loose: None, aim: [0.0; 2], pick: Type::Heat, steal: 0, turn: 0, shot: 0, verdict: "", card: false } }
    fn color(&self, side: usize) -> Vec3 { vivid(&self.s.club(side).color) }
    fn mine(&self) -> bool { self.s.humans[self.s.half] }
    fn say(&mut self, key: &str, e: Option<&Event>) { self.turn += 1; let (who, by) = e.map_or(("", ""), |e| (e.who, e.by)); let l = booth::say(key, who, by, self.turn); self.v.say(l); }
    fn person(&self, side: usize, man: &Man, number: u32, role: Role) -> Person { Person::new(&man.name, number, Some(kit(self.color(side), side == 1)), role, role == Role::Bat && !man.right(), man.power.unwrap_or(0.4) as f32) }
    fn fielder(&self, side: usize, spot: usize) -> Person {
        let who = self.s.fielder(side, spot); let n = self.s.club(side).lineup.iter().position(|p| p.name == who.name);
        self.person(side, who, n.map_or(ARMS[self.s.pitcher_index[side]], |i| NUMBERS[i]), if spot == 1 { Role::Catch } else { Role::Field })
    }
    fn lesson(&mut self, n: usize) -> bool { self.v.saved.lessons.get(n).map_or(false, |c| *c < 4) }
    fn learned(&mut self, n: usize) { if let Some(c) = self.v.saved.lessons.get_mut(n) { *c += 1; } }

    // ---------------------------------------------------------------- one frame of play

    async fn tick(&mut self) -> R<f32> {
        let dt = self.v.tick().await;
        if let Some(p) = &self.pitch { let u = (self.v.time - p.t0) / p.f.time as f32; let at = self.pitch_at(u); let oily = p.f.loaded; self.v.ball = Some(at); if oily && self.v.frames % 2 == 0 { self.v.burst(Bit::Oil, at, 1); } }
        if let (Some(v), Some(b)) = (&mut self.loose, &mut self.v.ball) { v.y -= 32.0 * dt; *b += *v * dt; }
        self.v.top = self.inset(false) + 3; self.v.bottom = self.v.h() - self.inset(true) - 5;
        self.hud();
        let (x, y) = (self.v.w() - 27, self.v.top);
        if self.v.button(x, y, 23, 24, "", GREY, Key::Escape) { self.pause().await?; }
        self.v.ui.rect(x + 8, y + 7, 2, 8, CREAM); self.v.ui.rect(x + 13, y + 7, 2, 8, CREAM);
        self.v.top += if self.s.full_scrap { 40 } else { 28 };
        if self.card { self.cards(); }
        Ok(dt)
    }
    pub fn inset(&self, bottom: bool) -> i32 { let k = self.v.gfx.as_ref().map_or(1.0, |g| g.scale); (host::inset(bottom) * if self.v.gfx.is_some() { macroquad::window::screen_dpi_scale() } else { 1.0 } / k) as i32 }
    async fn wait(&mut self, sec: f32) -> R { let end = self.v.time + sec; while self.v.time < end { self.tick().await?; } Ok(()) }
    /// A pause you can tap through.
    async fn beat(&mut self, sec: f32) -> R { let (start, end) = (self.v.time, self.v.time + sec); while self.v.time < end { self.tick().await?; if self.v.input.up && self.v.time > start + 0.35 { break; } } Ok(()) }
    async fn pause(&mut self) -> R {
        self.v.chip.song(0.4);
        loop {
            self.v.flip().await;
            let (w, h) = (self.v.w(), self.v.h()); self.v.ui.mesh(0, 0, w, h, NIGHT);
            let (x, y) = (w / 2 - 80, h / 2 - 110); self.v.ui.plate(x - 12, y - 14, 184, 236, NIGHT); self.v.ui.big("TIME OUT", w / 2, y, Size::L, 1, GOLD, DARK);
            if self.v.button(x, y + 44, 160, 40, "PLAY ON", RED, Key::Enter) || self.v.key(Key::Escape) { break; }
            self.sound_buttons(x, y + 92);
            if self.v.button(x, y + 134, 160, 36, "HOW TO PLAY", BLUE, Key::H) { crate::menu::help(&mut self.v).await; }
            if self.v.button(x, y + 178, 160, 36, "SAVE AND LEAVE", GREY, Key::Q) { return Err(Quit); }
        }
        self.v.chip.song(0.0); self.v.flip().await; Ok(())
    }
    fn sound_buttons(&mut self, x: i32, y: i32) { crate::menu::sound_buttons(&mut self.v, x, y, 160); }

    // ---------------------------------------------------------------- the glass

    fn hud(&mut self) {
        let (s, y, w) = (&self.s, self.v.top, self.v.w()); let cols = [ink(self.color(0)), ink(self.color(1))]; let ui = &mut self.v.ui;
        let team = ((w - 27 - 4 - 78) / 2).min(72);
        for side in 0..2 {
            let x = 4 + side as i32 * (team + 2); ui.plate(x, y, team, 24, cols[side]);
            ui.text(&s.club(side).abbr, x + 6, y + 4, Size::M, CREAM); ui.end(&s.score[side].to_string(), x + team - 4, y + 4, Size::M, GOLD);
            if side == s.half { ui.rect(x + 5, y + 21, team - 10, 2, GOLD); }
        }
        let x = 4 + (team + 2) * 2; ui.plate(x, y, w - 27 - x - 2, 24, NIGHT);
        for (b, dx, dy) in [(1, 0, -5), (2, -6, 1), (0, 6, 1)] { let on = s.bases[b] >= 0; for j in -5i32..=5 { let n = 5 - j.abs(); ui.rect(x + 14 + dx - n, y + 12 + dy + j, n * 2 + 1, 1, if on { GOLD } else { GREY }); } }
        // the inning, with an arrow for top or bottom
        for i in 0..4 { let n = if s.half == 0 { i } else { 3 - i }; ui.rect(x + 32 - n, y + 6 + i, n * 2 + 1, 1, PALE); } ui.text(&s.inning.to_string(), x + 29, y + 11, Size::S, CREAM);
        ui.text(&format!("{}-{}", s.balls, s.strikes), x + 42, y + 3, Size::S, CREAM);
        for i in 0..2 { ui.rect(x + 43 + i * 9, y + 15, 6, 5, if i < s.outs { RED } else { GREY }); }
        if s.full_scrap { // bad blood: fills up until somebody throws a punch
            let (y, long) = (y + 26, w - 8); let k = (s.grudge / tuning().grudge.max).clamp(0.0, 1.0) as f32; let hot = k >= 0.75;
            ui.rect(4, y, long, 8, DARK); ui.rect(5, y + 1, ((long - 2) as f32 * k) as i32, 6, if hot && (self.v.real * 6.0) as i32 % 2 == 0 { GOLD } else { RED });
            for i in 1..4 { ui.rect(4 + long * i / 4, y + 1, 1, 6, DARK); }
        }
        if s.fired_up() { ui.mid("FIRED UP!", w / 2, y + 36, Size::S, GOLD); }
    }
    /// Who is up and who is throwing.
    fn cards(&mut self) {
        let (s, w, y) = (&self.s, self.v.w(), self.v.top); if self.v.booth.is_some() { return; }
        let (who, p, gas) = (s.batter(), s.pitcher(), (s.stamina[1 - s.half] / 100.0) as f32); let cols = [ink(self.color(s.half)), ink(self.color(1 - s.half))]; let ui = &mut self.v.ui;
        let half = w / 2 - 6; ui.plate(4, y, half, 34, NIGHT); ui.rect(6, y + 2, 3, 28, cols[0]); ui.text(&who.name, 13, y + 4, Size::S, CREAM);
        for (i, v) in [who.power, who.contact, who.speed].into_iter().enumerate() { let x = 13 + i as i32 * 37; ui.text(["P", "C", "S"][i], x, y + 18, Size::S, PALE); ui.rect(x + 8, y + 20, 24, 5, DARK); ui.rect(x + 8, y + 20, (v.unwrap_or(0.5).min(1.0) * 24.0) as i32, 5, GOLD); }
        let x = w / 2 + 2; ui.plate(x, y, half, 34, NIGHT); ui.rect(x + 2, y + 2, 3, 28, cols[1]); ui.text(&p.name, x + 9, y + 4, Size::S, CREAM);
        ui.text("GAS", x + 9, y + 18, Size::S, PALE); ui.rect(x + 32, y + 20, half - 40, 5, DARK); ui.rect(x + 32, y + 20, ((half - 40) as f32 * gas) as i32, 5, if gas < 0.4 { RED } else { GREEN });
    }
    fn tip(&mut self, text: &str, y: i32) { let rows = self.v.wrap(text, self.v.w() - 40, Size::S); let wide = rows.iter().map(|r| self.v.ui.font.width(r, Size::S)).max().unwrap_or(0) + 18; let (x, h) = (self.v.w() / 2, rows.len() as i32 * 14 + 8); self.v.ui.plate(x - wide / 2, y - h, wide, h, CREAM); for (i, r) in rows.iter().enumerate() { self.v.ui.mid(r, x, y - h + 6 + i as i32 * 14, Size::S, DARK); } }
    fn draw_zone(&mut self, mark: Option<&Flight>) {
        let q = [[-1.0, 1.0], [1.0, 1.0], [1.0, -1.0], [-1.0, -1.0]].map(|p| self.v.px(zone(p[0], p[1], 0.0)));
        for (c, d) in [(DARK, 1.0), (CREAM, 0.0)] { for i in 0..4 { let (a, b) = (q[i], q[(i + 1) % 4]); self.v.ui.line((a.0 + d, a.1 + d), (b.0 + d, b.1 + d), c); if d == 0.0 { self.v.ui.line((a.0 + 1.0, a.1), (b.0 + 1.0, b.1), c); } } }
        if let Some(f) = mark { let (x, y) = self.v.px(zone(f.x, f.y, 0.0)); self.v.ui.disc(x, y, 5.5, DARK); self.v.ui.disc(x, y, 4.0, if is_strike(f) { GOLD } else { rgb(0x86c6c0) }); }
    }
    /// How many pixels one zone-width is, both ways.
    fn unit(&self) -> (f32, f32) { let (o, a, b) = (self.v.px(zone(0.0, 0.0, 0.0)), self.v.px(zone(1.0, 0.0, 0.0)), self.v.px(zone(0.0, 1.0, 0.0))); (a.0 - o.0, b.1 - o.1) }
    fn nudge(&mut self, max: f64) {
        let ((ux, uy), i) = (self.unit(), &self.v.input); let k = (34.0 / ux.abs()).max(1.0); let (kx, ky) = (i.steer.0 * 2.2, -i.steer.1 * 2.2);
        self.aim[0] = (self.aim[0] + ((i.dx + kx) / (ux * k) * 1.2) as f64).clamp(-max, max); self.aim[1] = (self.aim[1] + ((i.dy + ky) / (uy * k) * 1.2) as f64).clamp(-max, max);
    }

    // ---------------------------------------------------------------- places, everyone

    fn set_field(&mut self) {
        let s = &self.s; let (side, sign) = (1 - s.half, s.side_sign() as f32); let mut all: Vec<Person> = (0..9).map(|i| self.fielder(side, i)).collect(); let up = Some(vec3(0.0, 6.0, -58.0));
        for (i, p) in all.iter_mut().enumerate() { let at = if i == 1 { [0.0, -8.0] } else { field().spots[i].at }; p.base = ["set", "squat"].get(i).copied().unwrap_or("ready"); p.place(at[0] as f32, at[1] as f32); p.facing(0.0, if i == 1 { 60.0 } else { 0.0 }); p.watch = Some(zone(0.0, 0.0, 0.0)); }
        all[0].at.y = MOUND;
        let mut b = self.person(s.half, s.batter(), NUMBERS[s.bat_index[s.half]], Role::Bat); b.base = "stance"; b.place(-3.7 * sign, -0.4); b.facing(5.0 * sign, -0.4); b.watch = up; all.push(b);
        let mut u = Person::new("UMP", 0, None, Role::Ump, false, 0.7); u.base = "umpire"; u.place(1.5 * -sign, -13.0); u.facing(0.0, 60.0); all.push(u);
        self.runners = vec![(s.bat_index[s.half], BAT)];
        for i in 0..3 { if s.bases[i] >= 0 { let slot = s.bases[i] as usize; let mut p = self.person(s.half, s.batter_at(s.half, slot), NUMBERS[slot], Role::Bat); let at = runner_at(i as f64 + 1.09); p.bat = false; p.base = "ready"; p.place(at[0] as f32, at[1] as f32); let to = base(i as i32 + 2); p.facing(to[0] as f32, to[1] as f32); p.watch = up; self.runners.push((slot, all.len())); all.push(p); } }
        for p in &mut all { p.snap(); }
        self.v.people = all; self.v.ball = None; self.v.clear_cues();
    }
    fn board(&mut self) {
        let s = &self.s; let row = |side: usize| format!("{} {}", s.club(side).abbr, s.score[side]);
        self.v.board = vec![(format!("INNING {}", s.inning), 0.0, 73.0, Size::S, hex("86c6c0")), (row(0), 0.0, 61.0, Size::M, self.color(0) * 0.5 + Vec3::splat(0.5)), (row(1), 0.0, 43.0, Size::M, self.color(1) * 0.5 + Vec3::splat(0.5))];
    }
    fn sign(&mut self, text: &str) { self.v.board = vec![(text.into(), 0.0, 60.0, if self.v.ui.font.width(text, Size::L) < 88 { Size::L } else if self.v.ui.font.width(text, Size::M) < 88 { Size::M } else { Size::S }, hex("ffd257"))]; }
    /// A comic-book panel: the picture stops on a face, with lines flying past it.
    async fn cut_in(&mut self, who: usize, text: &str, small: &str, c: Ink, sec: f32) -> R { host::arrived(Scene::CutIn as u32);
        let p = &self.v.people[who]; let ahead = p.watch.map_or(vec3(p.turn.sin(), 0.0, p.turn.cos()), |w| { let d = w - p.at; vec3(d.x, 0.0, d.z).normalize_or(Vec3::Z) }); let face = p.at + vec3(0.0, 5.7 + p.lift, 0.0); let side = vec3(ahead.z, 0.0, -ahead.x);
        self.v.look(face + ahead * 10.6 + side * 2.6 - Vec3::Y * 0.8, face - Vec3::Y * 0.5, 36.0, 0.0); self.v.cut(); self.v.lines = sec * 1.8; self.v.shout(text, small, c); self.card = false; host::buzz(30);
        self.v.freeze = if self.v.calm { sec * 0.5 } else { sec }; while self.v.freeze > 0.0 { self.tick().await?; } self.v.lines = 0.0; Ok(())
    }

    // ---------------------------------------------------------------- the evening

    pub async fn play(&mut self, fresh: bool) -> R<bool> {
        let cols = [self.color(0), self.color(1)];
        if let Some(g) = &mut self.v.gfx { g.dress(unsafe { macroquad::window::get_internal_gl().quad_context }, &cols); }
        self.v.chip.song(0.0); self.v.chip.crowd(0.6);
        if fresh { self.parade().await?; }
        loop {
            self.board(); self.v.dusk = ((self.s.half_key() as f32 + self.s.outs as f32 / 3.0) / 6.0).min(1.0);
            if self.s.phase == Phase::Over { return self.result().await; }
            self.v.saved.game = Some(self.s.clone()); self.v.save();
            match self.s.phase { Phase::Break => self.interval().await?, Phase::Scrap => self.scrap().await?, _ => self.one_pitch().await? }
        }
    }
    async fn parade(&mut self) -> R { host::arrived(Scene::Parade as u32);
        self.v.people = (0..9).map(|i| self.fielder(1, i)).collect(); self.sign("TONIGHT");
        for (i, p) in self.v.people.iter_mut().enumerate() { let k = i as f32 - 4.0; p.base = if i % 3 == 0 { "cheer" } else { "idle" }; p.place(k * 3.6, 22.0 + k.abs() * 1.2); p.facing(k, -30.0); p.snap(); }
        self.v.look(vec3(-17.0, 4.0, -8.0), vec3(-13.0, 5.0, -24.0), 42.0, 0.0); self.v.cut(); self.v.look(vec3(17.0, 6.0, -5.0), vec3(12.0, 5.0, -24.0), 42.0, 0.75);
        let (a, b) = (self.s.club(1), self.s.club(0)); self.v.shout(&a.short, &format!("the {} are in town", b.name), ink(self.color(1))); self.say("start", None); self.v.chip.play("cheer", 0.8); self.v.cheer = 1.0;
        self.beat(3.4).await
    }
    async fn one_pitch(&mut self) -> R {
        let pitching = self.s.phase == Phase::Pitching; self.steal = 0; self.set_field(); self.card = true; self.v.chip.crowd(0.5);
        let sign = self.s.side_sign() as f32;
        if pitching { self.v.look(vec3(-4.4, 14.0, -140.0), vec3(0.1, 1.9, 0.0), 10.6, 0.0); } else { self.v.look(vec3(-1.5 * sign, 8.4, 28.0), vec3(-1.5 * sign, 5.4, -30.0), 38.0, 0.0); self.v.people[1].size = 0.01; self.v.people[UMP].ghost = 0.0; self.v.people[UMP].place(0.0, -70.0); }
        let shot = 1 + pitching as u8; if self.shot != shot { self.v.cut(); self.shot = shot; }
        let (f, a, from) = if pitching { self.throw_it().await? } else { self.face_it().await? };
        self.settle(f, a, from).await
    }

    // ---------------------------------------------------------------- you pitch

    async fn throw_it(&mut self) -> R<(Flight, Action, usize)> { host::arrived(Scene::Pitch as u32);
        let life = 0.85 / tuning().difficulty[self.s.difficulty].meter as f32 * 1.1; let (mut held, mut holding, mut pulse) = (0.0f32, false, 0); let error; let power;
        self.aim = [0.0; 2];
        loop {
            let dt = self.tick().await?; let (w, low) = (self.v.w(), self.v.bottom);
            // chips along the bottom, in reach of a thumb
            let cw = (w - 16) / 3; let mut taken = vec![(0, low - 38, w, 60), (w - 27, 0, 27, 40)];
            if !holding {
                for (i, (kind, c)) in PIT.into_iter().enumerate() {
                    let (x, y) = (5 + i as i32 * (cw + 3), low - 36); if self.v.button(x, y, cw, 36, &kind.kind().label, rgb(c), [Key::Key1, Key::Key2, Key::Key3][i]) { self.pick = kind; }
                    if self.pick == kind { self.v.ui.rect(x + 6, y - 4, cw - 12, 3, GOLD); }
                }
                let y = low - 76;
                if self.s.full_scrap { let text = if self.s.loaded > 0 { format!("LOADED x{}", self.s.loaded) } else { "LOAD UP".into() }; taken.push((5, y, 84, 28)); if self.v.button(5, y, 84, 28, &text, rgb(0x5a3326), Key::L) && self.s.can_load() { self.s.load_up(); self.v.chip.play("jar", 1.0); let h = self.v.people[0].hand_r; self.v.burst(Bit::Oil, h, 20); self.say("loaded", None); } }
                if self.s.can_change_pitcher() { taken.push((w - 79, y, 74, 28)); if self.v.button(w - 79, y, 74, 28, "NEW ARM", GREY, Key::N) { self.s.change_pitcher(); self.set_field(); let n = self.s.pitcher().name.clone(); self.v.shout(&n, "now pitching", BLUE); self.v.chip.play("rally", 0.6); } }
            }
            let i = self.v.input.clone(); if self.v.input.steer != (0.0, 0.0) || (i.down && holding) { self.nudge(1.6); }
            if i.down && !holding && self.v.free(&taken) { holding = true; held = 0.0; pulse = 0; self.v.people[0].base = "kick"; self.v.chip.play("tick", 0.4); }
            if holding { held += dt; }
            let p = (held / life).fract(); let n = (held / life) as i32; if n > pulse { pulse = n; self.v.chip.play("tick", 0.6); host::buzz(6); }
            let now = (0.25 + 0.375 * pulse as f32).min(1.0); let band = self.s.sweet_band(now as f64) as f32;
            let (hx, hy) = (w as f32 * 0.5, low as f32 * 0.62); let steady = pulse as u32 >= self.s.rng % 2 && (p - GOLD_AT).abs() < band * 0.4 + 0.01; let ((ux, uy), n) = (self.unit(), self.s.rng >> 5); let to = [(n % 7) as f64 / 3.0 - 1.0, (n / 7 % 5) as f64 / 2.0 - 1.0];
            self.v.hint = Some(Hint { down: !(holding && steady), x: hx, y: hy, dx: (to[0] * 0.9 - self.aim[0]) as f32 * ux * 0.2, dy: (to[1] * 0.9 - self.aim[1]) as f32 * uy * 0.2 });
            // the target, the pulsing ring and the gold it has to land on
            self.draw_zone(None); let (x, y) = self.v.px(zone(self.aim[0], self.aim[1], 0.0)); let r = 12.0; let size = |p: f32| r * if p < GOLD_AT { 1.0 + (GOLD_AT - p) * 4.4 } else { 1.0 - (p - GOLD_AT) * 2.6 };
            let k = self.pick.kind(); let (bx, by) = self.v.px(zone(self.aim[0] + k.break_x, self.aim[1] + k.break_y, 0.0));
            for j in 0..12 { let t = j as f32 / 11.0; if j % 2 == 0 { let q = (bx + (x - bx) * t, y + (by - y) * (1.0 - t * t)); self.v.ui.rect(q.0 as i32, q.1 as i32, 2, 2, CREAM); } }
            if holding {
                self.v.ui.ring(x, y, r, r, (size(GOLD_AT - band * 0.5) - size(GOLD_AT + band * 0.5)).max(3.0) + 2.0, DARK); self.v.ui.ring(x, y, r, r, (size(GOLD_AT - band * 0.5) - size(GOLD_AT + band * 0.5)).max(3.0), GOLD);
                self.v.ui.ring(x, y, size(p), size(p), 3.5, DARK); self.v.ui.ring(x, y, size(p), size(p), 2.0, CREAM);
                for j in 0..3 { let (px, on) = (x as i32 - 13 + j * 10, j <= pulse); self.v.ui.rect(px - 1, y as i32 + 43, 8, 8, DARK); self.v.ui.rect(px, y as i32 + 44, 6, 6, if on { [GOLD, rgb(0xf7ae62), rgb(0xe5533b)][j as usize] } else { GREY }); }
            } else { self.v.ui.ring(x, y, r, r, 4.0, DARK); self.v.ui.ring(x, y, r, r, 2.0, if self.s.loaded > 0 { rgb(0xdc9a5e) } else { CREAM }); }
            self.v.ui.rect(x as i32 - 1, y as i32 - 1, 3, 3, CREAM);
            if self.lesson(0) { self.tip(if holding { "Slide to aim. Let go when the ring turns gold. Extra pulses throw harder" } else { "Hold anywhere to wind up" }, low - 78); }
            if holding && (!i.down || pulse >= 3) {
                if held > 0.12 { (error, power) = if pulse >= 3 { (1.0, 1.0) } else { (((p - GOLD_AT) / 0.5).clamp(-1.0, 1.0), now) }; break; }
                holding = false; self.v.people[0].base = "set"; // only a tap: not a throw
            }
        }
        self.learned(0);
        let good = error.abs() <= self.s.sweet_band(power as f64) as f32; self.v.chip.play(if good { "good" } else { "off" }, 0.7); host::buzz(if good { 20 } else { 8 });
        let (x, y) = self.v.px(zone(self.aim[0], self.aim[1], 0.0)); self.v.people[0].play_from("windup", 0.5, 1.2, "land"); let go = self.v.time + (RELEASE_AT - 0.5) / 1.2;
        while self.v.time < go { self.tick().await?; self.draw_zone(None); self.v.ui.mid(if good { "GOLD!" } else if error < 0.0 { "EARLY" } else { "LATE" }, x as i32, y as i32 - 34, Size::M, if good { GOLD } else { PALE }); }
        let from = self.s.cpu_steal(); let f = self.s.deliver(self.pick, self.aim, error as f64, power as f64); let a = self.s.cpu_bat(&f); self.let_go(f);
        let time = f.time as f32; let at = time + (a.t * self.s.swing_window()) as f32; let mut end = time;
        if a.what == Do::Swing { self.v.later(at - CONTACT_AT, Cue::Play(BAT, "swing", 1.0, "")); self.v.later(at - CONTACT_AT, Cue::Sound("whoosh", 0.6)); if a.t.abs() < 1.0 { end = at.max(0.1); } }
        if a.what == Do::Lean { self.v.later(time - 0.14, Cue::Play(BAT, "leanIn", 1.0, "")); }
        let end = self.v.time + end; while self.v.time < end { self.tick().await?; self.draw_zone(None); }
        Ok((f, a, from))
    }

    // ---------------------------------------------------------------- you bat

    async fn face_it(&mut self) -> R<(Flight, Action, usize)> { host::arrived(Scene::Bat as u32);
        let level = &tuning().difficulty[self.s.difficulty]; let arm = self.s.pitcher().name.clone(); let plan = self.s.cpu_pitch(); if plan.load { self.s.load_up(); self.say("loaded", None); }
        if self.s.pitcher().name != arm { self.v.people[0] = { let mut p = self.fielder(0, 0); p.base = "set"; p.place(0.0, 60.5); p.at.y = MOUND; p.facing(0.0, 0.0); p.snap(); p }; let n = self.s.pitcher().name.clone(); self.v.shout(&n, "now pitching", BLUE); }
        self.aim = [0.0; 2]; let start = self.v.time; let wind = start + 1.1; let mut wound = false; let mut fly: Option<(Flight, f32)> = None; let mut did: Option<(Do, f32)> = None; let mut holding = false; let (win, b) = (self.s.swing_window() as f32, &tuning().batting);
        loop {
            self.tick().await?; let (w, low) = (self.v.w(), self.v.bottom); let i = self.v.input.clone(); let now = self.v.time;
            if !wound && now > start + 0.7 { self.v.people[0].base = "peek"; }
            if !wound && now >= wind { wound = true; self.v.people[0].play("windup", 1.0, "land"); }
            if fly.is_none() && now >= wind + RELEASE_AT { let f = self.s.deliver(plan.kind, [plan.x, plan.y], plan.error, plan.power); self.let_go(f); fly = Some((f, now)); }
            let y = low - 36; let cw = (w - 16) / 3; let mut taken = vec![(0, y - 2, w, 60), (w - 27, 0, 27, 40)]; let live = fly.is_some() && holding && did.is_none();
            let (lean, leans) = ((w - 75, y - 36, 70, 30), self.s.full_scrap);
            if live { // while the ball is on its way, the bottom row becomes the place to change your mind
                let on = i.y > y as f32; self.v.ui.plate(5, y, w - 10, 36, if on { GREEN } else { NIGHT }); self.v.ui.mid(if on { "LET GO TO TAKE IT" } else { "SLIDE HERE TO TAKE IT" }, w / 2, y + 12, Size::S, CREAM);
                if leans { let on = self.v.over(lean.0, lean.1, lean.2, lean.3, i.x, i.y); self.v.ui.plate(lean.0, lean.1, lean.2, lean.3, if on { RED } else { rgb(0x5a3326) }); self.v.ui.mid("LEAN IN", lean.0 + 35, lean.1 + 9, Size::S, CREAM); }
            } else if did.is_none() {
                for (n, (label, kind, c)) in SWINGS.into_iter().enumerate() { let x = 5 + n as i32 * (cw + 3); if self.v.button(x, y, cw, 36, label, rgb(c), [Key::Key1, Key::Key2, Key::Key3][n]) { self.v.saved.swing = kind; } if self.v.saved.swing == kind { self.v.ui.rect(x + 6, y - 4, cw - 12, 3, GOLD); } }
                if fly.is_none() { if let Some(from) = [2, 1].into_iter().find(|b| self.s.can_steal(*b)) { taken.push((5, y - 36, 92, 30)); if self.v.button(5, y - 36, 92, 30, if self.steal > 0 { "STEALING!" } else if from == 1 { "STEAL 2ND" } else { "STEAL 3RD" }, if self.steal > 0 { GREEN } else { GREY }, Key::S) { self.steal = if self.steal > 0 { 0 } else { from }; } } }
            }
            if i.down && !holding && did.is_none() && self.v.free(&taken) { holding = true; self.v.people[BAT].base = "load"; }
            if did.is_none() && (i.down && holding || i.steer != (0.0, 0.0)) { self.nudge(1.5); }
            let kind = self.v.saved.swing.min(2);
            if holding && !i.down {
                holding = false; self.v.people[BAT].base = "stance";
                if let (Some((_, t0)), None) = (&fly, did) { if i.y > y as f32 {} else if leans && self.v.over(lean.0, lean.1, lean.2, lean.3, i.x, i.y) { did = Some((Do::Lean, now - t0)); self.v.people[BAT].play("leanIn", 1.0, ""); } else { did = Some((Do::Swing, now - t0)); self.v.people[BAT].play("swing", 1.0, ""); self.v.chip.play("whoosh", 0.7); host::buzz(12); } }
            }
            let robot = fly.as_ref().map(|(f, t0)| { let (ux, uy) = self.unit(); let wobble = ((self.s.rng >> 8) % 100) as f32 / 100.0 - 0.5; (now - t0 >= f.time as f32 - CONTACT_AT + wobble * win * 1.1 && (is_strike(f) || wobble > 0.3), (f.x - self.aim[0]) as f32 * ux * 0.2, (f.y - self.aim[1]) as f32 * uy * 0.2) });
            self.v.hint = Some(Hint { down: !robot.map_or(false, |r| r.0), x: w as f32 * 0.5, y: low as f32 * 0.6, dx: robot.map_or(0.0, |r| r.1), dy: robot.map_or(0.0, |r| r.2) });
            // your sight, and the ring that closes on the ball
            self.draw_zone(None); let ((ux, uy), reach) = (self.unit(), self.s.reach(kind) as f32); let (x, yy) = self.v.px(zone(self.aim[0], self.aim[1], 0.0)); let (rx, ry) = (ux.abs() * reach * b.oval as f32, uy.abs() * reach / b.oval as f32);
            self.v.ui.ring(x, yy, rx, ry, 4.0, DARK); self.v.ui.ring(x, yy, rx, ry, 2.0, GOLD); self.v.ui.rect(x as i32 - 1, yy as i32 - 1, 3, 3, GOLD);
            if let Some((f, t0)) = &fly {
                let (t, time) = (now - t0, f.time as f32); let u = t / time; let seen = ((u - level.marker as f32) / b.marker_settle as f32).clamp(0.0, 1.0);
                if seen > 0.0 && t < time + 0.05 { let (bx, by) = self.v.px(zone(f.x, f.y, 0.0)); let c = if (time - CONTACT_AT - t).abs() < win * 0.5 { GOLD } else { CREAM }; let r = 7.0 + (1.0 - u).max(0.0) * 62.0; self.v.ui.ring(bx, by, 7.0, 7.0, 4.0, DARK); self.v.ui.ring(bx, by, 7.0, 7.0, 2.0, c); if seen > 0.5 || self.v.frames % 2 == 0 { self.v.ui.ring(bx, by, r, r, 3.5, DARK); self.v.ui.ring(bx, by, r, r, 2.0, c); } }
                let late = win * 1.25; let done = match did { Some((Do::Swing, at)) => t >= (at + CONTACT_AT).max(time - late), Some(_) => t >= time, None => t >= time + if holding { late - CONTACT_AT } else { 0.0 } };
                if done {
                    self.learned(1); let mut a = TAKE;
                    if let Some((what, at)) = did {
                        a.what = what;
                        if what == Do::Swing { a.t = ((at + CONTACT_AT - time) / win) as f64; (a.x, a.y, a.kind) = (self.aim[0], self.aim[1], kind); let off = a.t.abs() / b.swings[kind].window; self.verdict = if off < b.perfect { "Right on time" } else if off < 1.0 { if a.t < 0.0 { "A touch early" } else { "A touch late" } } else if a.t < 0.0 { "Too early" } else { "Too late" }; }
                        else { a.t = (at + 0.1 - time) as f64 / b.lean_window; }
                    }
                    return Ok((*f, a, self.steal));
                }
            }
            if self.lesson(1) { self.tip(if fly.is_some() && did.is_none() && holding { "Slide the gold sight onto the ring. Let go as the big ring closes" } else if holding { "Good. Wait for the pitch" } else { "Hold anywhere to load the bat" }, y - 40); }
        }
    }

    // ---------------------------------------------------------------- the ball

    fn let_go(&mut self, f: Flight) {
        self.pitch = Some(Pitch { f, from: self.v.people[0].hand_r, t0: self.v.time }); self.v.trail_color = hex(if f.loaded { "96543a" } else { match f.kind { Type::Heat => "e5533b", Type::Hook => "86c6c0", Type::Change => "ffd257" } });
        self.v.chip.play("throw", 0.8); self.v.later(f.time as f32 - 0.42, Cue::Play(BAT, "stride", 1.0, "load"));
    }
    fn pitch_at(&self, u: f32) -> Vec3 {
        let Some(Pitch { f, from, .. }) = &self.pitch else { return Vec3::ZERO }; let end = zone(f.x, f.y, 0.0); if u > 1.0 { return vec3(end.x * 1.1, end.y - (u - 1.0) * 2.0, (u - 1.0) * 60.0); }
        let bend = u.powf(2.2); let to = zone(f.x - f.break_x, f.y - f.break_y, 0.0); from.lerp(to, u) + vec3(f.break_x as f32 * ZW, f.break_y as f32 * ZH, 0.0) * bend
    }
    /// One pitch gets its answer: a call, a foul or a ball in play.
    async fn settle(&mut self, f: Flight, a: Action, from: usize) -> R {
        let mine = self.mine(); let out = self.s.plate(&f, &a, from); let mut events = out.events.clone();
        if matches!(out.call, Call::InPlay | Call::Foul) {
            let at = self.v.ball.unwrap_or(zone(f.x, f.y, 0.0)); let speed = out.contact.map_or(60.0, |c| c.speed); let big = ((speed - 60.0) / 45.0).clamp(0.0, 1.0) as f32; self.pitch = None; self.v.ball = Some(at);
            self.v.freeze = 0.09 * (0.6 + big); self.v.bump(0.3 + big * 0.8); self.v.flash = big; self.v.burst(Bit::Spark, at, 10 + (big * 24.0) as usize); self.v.chip.play(if out.call == Call::Foul { "tink" } else { "crack" }, 0.7 + big * 0.3); host::buzz(20 + (big * 30.0) as u32);
            if out.call == Call::Foul { let r = (self.s.rng % 100) as f32 / 100.0; self.loose = Some(vec3((r - 0.5) * 70.0, 48.0, 40.0 + r * 30.0)); if mine { let l = format!("{}. Fouled off.", self.verdict); self.v.say(l); } self.v.shout("FOUL", "", BLUE); self.beat(1.0).await?; self.loose = None; self.v.ball = None; }
            else { events = self.in_play(&out, from).await?; }
        } else {
            let end = self.v.time + 0.5; while self.v.time < end && self.v.ball.map_or(false, |b| b.z < 6.0) { self.tick().await?; self.draw_zone(Some(&f)); }
            self.v.chip.play("pop", 0.9); self.pitch = None; self.v.ball = None; self.v.people[1].play("glove", 1.0, ""); self.v.burst(Bit::Dust, vec3(f.x as f32, 3.2, 7.0), 5); self.announce(&out, &f, mine).await?;
        }
        self.s.after_play(&events); Ok(())
    }
    async fn announce(&mut self, out: &Plate, f: &Flight, mine: bool) -> R {
        let ev = &out.events; let nice = |yes: bool| if yes == mine { GREEN } else { RED }; let mut hold = 0.8; self.v.chip.play("stamp", 0.7);
        if let Some(k) = find(ev, "strikeout") {
            self.say("strikeout", Some(k)); self.v.chip.play(if mine { "groan" } else { "cheer" }, 0.8); if !mine { self.v.cheer = 0.9; }
            if mine { self.v.people[BAT].play(if self.s.grudge > 45.0 { "slam" } else { "slump" }, 1.0, "slump"); self.v.shout("STRUCK OUT", self.verdict, RED); hold = 1.6; } else { self.v.people[0].base = "cheer"; self.wait(0.25).await?; self.cut_in(0, "STRUCK OUT", k.who, GREEN, 0.9).await?; self.shot = 0; hold = 0.1; }
        } else if let Some(h) = find(ev, "hbp") { self.v.chip.play("ouch", 1.0); self.v.bump(0.6); self.v.people[BAT].play("leanIn", 1.0, ""); self.v.shout(if ev[0].ok { "WORE ONE" } else { "HIT!" }, &format!("{} takes first", h.who), nice(true)); self.say("hbp", Some(h)); hold = 1.4; }
        else if let Some(k) = find(ev, "walk") { self.v.shout("BALL FOUR", &format!("{} walks", k.who), nice(true)); self.say("walk", Some(k)); hold = 1.2; }
        else if find(ev, "ball").is_some() { let (x, y) = (f.x.abs(), f.y.abs()); let way = if y > x { if f.y > 0.0 { "high" } else { "low" } } else if f.x * self.s.side_sign() < 0.0 { "inside" } else { "outside" }; self.v.shout("BALL", way, BLUE); }
        else { let miss = out.call == Call::Whiff; self.v.shout(if miss { "WHIFF" } else { "STRIKE" }, if mine && miss { self.verdict } else { "" }, nice(false)); if !mine { self.v.cheer = self.v.cheer.max(0.4); } if ev.first().map_or(false, |e| e.e == "lean") { self.v.say("Leaned too late. The umpire saw that.".into()); } }
        if let Some(k) = find(ev, "steal") { self.beat(0.5).await?; self.v.shout(if k.ok { "STOLEN" } else { "CAUGHT" }, k.who, nice(k.ok)); self.say("steal", Some(k)); self.v.chip.play("skid", 0.8); if k.ok == mine { self.v.cheer = 0.8; } hold = 1.2; }
        if find(ev, "wild_pitch").is_some() { self.beat(0.4).await?; self.v.shout("WILD PITCH", "everybody moves up", nice(true)); self.say("wild_pitch", None); hold = 1.2; }
        let end = self.v.time + hold; while self.v.time < end { self.tick().await?; if self.shot > 0 { self.draw_zone(Some(f)); } } Ok(())
    }

    // ---------------------------------------------------------------- the ball is in play

    async fn in_play(&mut self, out: &Plate, from: usize) -> R<Vec<Event>> {
        let c = out.contact.expect("a ball in play was hit"); let mine = self.mine(); host::arrived(if mine { Scene::Run } else { Scene::Field } as u32); let mut l = Live::new(&self.s, &c, from); self.card = false; self.shot = 0;
        while self.v.freeze > 0.0 { self.tick().await?; }
        if c.perfect { self.cut_in(BAT, "PERFECT", &format!("{} mph", c.speed.round()), GOLD, 0.7).await?; } else if mine { let t = format!("{}. {} mph off the bat.", self.verdict, c.speed.round()); self.v.say(t); }
        if c.hard { self.v.cheer = 0.8; self.v.chip.play("cheer", 0.4); }
        self.v.later(0.34, Cue::DropBat(BAT)); self.v.trail_color = hex("fff6dc");
        for (i, p) in self.v.people.iter_mut().enumerate() { p.ghost = 0.0; p.size = 1.5; if i < 9 { p.base = "ready"; p.watch = None; } if i > BAT || i == BAT { p.watch = None; } } self.v.people[UMP].place(6.0, -10.0); self.v.people[UMP].base = "idle";
        let start = self.v.time; let (mut acc, mut was, mut last, mut last_mode, mut bounced, mut told, mut greeted) = (0.0f64, l.ball, -1, Mode::Loose, false, false, false); let mut stick: Option<(f32, f32)> = None;
        self.follow(&l, world(l.ball), 0.0); self.v.cut();
        while !l.over {
            let dt = self.tick().await?; let t = self.v.time - start; acc += dt as f64;
            while acc >= DT && !l.over { was = l.ball; l.step(); acc -= DT; }
            let k = (acc / DT).clamp(0.0, 1.0); let ball = world([lerp(was[0], l.ball[0], k), lerp(was[1], l.ball[1], k), lerp(was[2], l.ball[2], k).max(0.24)]); self.v.ball = Some(ball);
            // everybody goes where the rules say they are
            for (i, f) in l.fielders.iter().enumerate() {
                let held = l.holder == i as i32; let p = &mut self.v.people[i]; p.at.y = if i == 0 { (MOUND * (1.0 - (f.at[0].hypot(f.at[1] - 60.5) / 9.0) as f32)).max(0.0) } else { 0.0 };
                p.run(f.at[0] as f32, f.at[1] as f32, dt.max(1e-3)); if p.speed < 1.0 && !held { p.facing(ball.x, -ball.z); } if f.stun > 0.6 && !p.busy() { p.play("scoop", 1.0, ""); }
            }
            if l.holder != last && l.holder >= 0 { let p = &mut self.v.people[l.holder as usize]; p.play(if was[2] > 6.0 { "reachUp" } else if was[2] < 2.2 { "scoop" } else { "glove" }, 1.0, ""); self.v.chip.play("pop", 0.8); host::buzz(10); if was[2] < 2.2 { self.v.burst(Bit::Dust, ball, 6); } }
            if l.mode == Mode::Thrown && last_mode == Mode::Held && last >= 0 { let to = base(l.throw_base); let p = &mut self.v.people[last as usize]; p.facing(to[0] as f32, to[1] as f32); p.play("toss", 2.0, ""); self.v.chip.play("throw", 0.9); }
            if l.mode == Mode::Held && l.holder >= 0 { self.v.ball = Some(self.v.people[l.holder as usize].hand_l); }
            if l.landed > 0 && !bounced && l.step_no >= l.landed && l.mode == Mode::Loose && !l.homer { bounced = true; self.v.chip.play("thump", 0.5); self.v.burst(if l.ball[0].hypot(l.ball[1]) > 150.0 { Bit::Grass } else { Bit::Dust }, ball, 12); }
            if l.holder >= 0 { last = l.holder; } else if l.mode == Mode::Loose { last = -1; } last_mode = l.mode;
            for r in &l.runners {
                let Some(i) = self.runners.iter().find(|x| x.0 == r.slot).map(|x| x.1) else { continue }; let p = &mut self.v.people[i];
                if r.out || r.done { p.base = if r.out { "slump" } else { "cheer" }; continue; } let (at, left) = (runner_at(r.p), r.goal as f64 - r.p);
                if left > 0.0 && left < 0.13 && r.goal > 1 && l.mode != Mode::Loose && p.base != "slide" { p.base = "slide"; p.stop(); self.v.chip.play("skid", 0.6); self.v.burst(Bit::Dust, world([at[0], at[1], 0.4]), 14); continue; }
                if left <= 0.0 && p.base == "slide" { p.base = "idle"; } if r.from == 0 && t < 0.3 { continue; } if r.from == 0 && p.base == "stance" || p.base == "load" { p.base = "idle"; } p.run(at[0] as f32, at[1] as f32, dt.max(1e-3));
            }
            if let Some(e) = l.events.iter().find(|e| e.e == "takeout") { if !told { told = true; let ok = e.ok; self.v.shout(if ok { "TAKEN OUT" } else { "TOO SOON" }, if ok { "no throw to first" } else { "" }, RED); self.say("takeout", None); self.v.chip.play("punch", 1.0); self.v.bump(0.8); self.v.burst(Bit::Dust, vec3(0.0, 1.0, -127.0), 24); } }
            if l.homer && !greeted && t > 0.9 { greeted = true; self.v.say("Up it goes. That one is not coming back...".into()); }
            self.follow(&l, ball, t); self.live_controls(&mut l, &mut stick, ball);
        }
        l.close(); let events = self.s.finish_live(&l); self.v.bottom = self.v.h() - 5;
        if l.homer { self.home_run(&l, &events, mine).await?; } else { self.report(&events, mine).await?; }
        self.v.ball = None; Ok(events)
    }
    /// High behind home, wide enough for the ball and the runner who matters.
    fn follow(&mut self, l: &Live, ball: Vec3, t: f32) {
        if l.homer && t > 0.7 { self.chase(ball, if t < 0.8 { 0.0 } else { 7.0 }); if t < 0.8 { self.v.cut(); } return; }
        let lead = l.runners.iter().filter(|r| r.active() && r.p < r.goal as f64).max_by(|a, b| a.p.total_cmp(&b.p)).map(|r| runner_at(r.goal.min(4) as f64)); let b = vec3(ball.x, 0.0, ball.z); let r = lead.map_or(b, |r| world([r[0], r[1], 0.0]));
        let loose = l.mode == Mode::Loose; let mid = b.lerp(r, if loose { 0.14 } else { 0.42 }); let gap = (b - r) * if loose { 0.35 } else { 1.0 }; let far = (64.0 + gap.x.abs() * 2.1 + gap.z.abs() * 0.7 + ball.y.min(90.0) * 0.6).clamp(70.0, 215.0);
        self.v.look(mid + vec3(-mid.x * 0.12, far * 0.66, far * 0.75), mid + vec3(0.0, ball.y.min(80.0) * 0.3, 6.0), 44.0, if t < 0.05 { 0.0 } else if t < 0.7 { 4.5 } else { 5.0 });
    }
    /// Rides along behind a home run, over the fence and into the junkyard.
    fn chase(&mut self, ball: Vec3, ease: f32) { let d = vec3(ball.x, 0.0, ball.z).normalize_or(Vec3::NEG_Z); let far = vec3(ball.x, 0.0, ball.z).length(); let at = d * (far - 32.0).min(370.0); self.v.look(vec3(at.x, (ball.y * 0.8 + 9.0).max(17.0), at.z), ball + d * 14.0, 46.0, ease); }
    fn live_controls(&mut self, l: &mut Live, stick: &mut Option<(f32, f32)>, _ball: Vec3) {
        let (w, low, i) = (self.v.w(), self.v.bottom, self.v.input.clone()); let cx = w / 2;
        // a shrinking ring where a fly ball will drop
        if l.mode == Mode::Loose && l.landed > l.step_no && !l.homer { let d = l.on_path(l.landed); let ((x, y), (x2, _)) = (self.v.px(world([d[0], d[1], 0.0])), self.v.px(world([d[0] + 3.0 + (l.landed - l.step_no) as f64 * 0.06, d[1], 0.0]))); let r = (x2 - x).abs().clamp(3.0, 90.0); self.v.ui.ring(x, y, r, r * 0.66, 3.5, DARK); self.v.ui.ring(x, y, r, r * 0.66, 2.0, CREAM); }
        if l.human_field {
            if l.selected >= 0 { let p = self.v.people[l.selected as usize].at; let (x, y) = self.v.px(p); self.v.ui.ring(x, y, 11.0, 6.0, 4.0, DARK); self.v.ui.ring(x, y, 11.0, 6.0, 2.0, GOLD); let (_, hy) = self.v.px(p + Vec3::Y * 9.5); for j in 0..5 { self.v.ui.rect(x as i32 - 4 + j, hy as i32 - 6 + j, 9 - j * 2, 1, GOLD); } }
            // the bases, laid out like the real ones: tap where the ball should go
            let best = l.best_throw(); let (bw, bh) = (62, 38); let y0 = low - 122; let mut taken = vec![(w - 27, 0, 27, 40)];
            for (b, x, y, name, key) in [(1, cx + 34, y0 + 42, "1ST", Key::Key1), (2, cx - 31, y0, "2ND", Key::Key2), (3, cx - 96, y0 + 42, "3RD", Key::Key3), (4, cx - 31, y0 + 84, "HOME", Key::Key4)] {
                taken.push((x, y, bw, bh)); if best == b { self.v.hint = Some(Hint { down: self.v.frames % 12 < 6, x: x as f32 + 30.0, y: y as f32 + 20.0, dx: 0.0, dy: 0.0 }); } if self.v.button(x, y, bw, bh, name, if best == b { rgb(0xe7a522) } else if l.queued == b { GREEN } else { BLUE }, key) { l.throw_to(b); }
            }
            if i.hit { *stick = if self.v.free(&taken) { Some((i.x, i.y)) } else { None }; } if !i.down { *stick = None; }
            l.steer = [i.steer.0 as f64, i.steer.1 as f64]; if let Some((sx, sy)) = stick { let (dx, dy) = (i.x - *sx, i.y - *sy); let d = dx.hypot(dy); if d > 5.0 { let k = 1.0 / d.max(22.0); l.steer = [(dx * k) as f64, (-dy * k) as f64]; self.v.ui.ring(*sx, *sy, 20.0, 20.0, 2.0, CREAM); self.v.ui.disc(sx.clone() + dx * 20.0 * k, sy.clone() + dy * 20.0 * k, 8.0, GOLD); } }
            if self.v.key(Key::Space) { let b = l.best_throw(); if b > 0 { l.throw_to(b); } }
            if self.lesson(2) { self.tip("Your fielder runs by themselves. Tap a base to throw. Gold is best", y0 - 6); if l.over { self.learned(2); } }
        } else if l.human_bat && !l.homer {
            if l.slide_due >= 0.0 {
                let (t, half) = (l.slide_due - l.time, tuning().field.slide_window); let i2 = self.runners.iter().find(|r| l.runners.iter().any(|x| x.from == 1 && x.slot == r.0)).map(|r| r.1); if let Some(p) = i2 { let (x, y) = self.v.px(self.v.people[p].at + Vec3::Y * 4.0); let r = 12.0 + (t.max(0.0) * 70.0) as f32; self.v.ui.ring(x, y, 12.0, 12.0, 3.0, GOLD); self.v.ui.ring(x, y, r, r, 2.0, CREAM); }
                if self.v.button(cx - 90, low - 60, 180, 56, "TAKE OUT!", RED, Key::Space) { l.slide(-t / half); }
            } else {
                if self.v.button(5, low - 54, cx - 8, 50, "GO!", GREEN, Key::Up) { l.command(true); } if self.v.button(cx + 3, low - 54, cx - 8, 50, "BACK", BLUE, Key::Down) { l.command(false); }
                if self.lesson(3) { self.tip("GO sends your runners. BACK stops them", low - 60); }
            }
        }
    }
    async fn report(&mut self, ev: &[Event], mine: bool) -> R {
        self.learned(if mine { 3 } else { 2 });
        let best = [("double_play", "DOUBLE PLAY"), ("triple", "TRIPLE"), ("double", "DOUBLE"), ("single", "BASE HIT"), ("catch", "CAUGHT"), ("tag", "TAGGED OUT"), ("force", "OUT"), ("error", "ERROR")].into_iter().find_map(|(e, n)| find(ev, e).map(|x| (x, n)));
        if let Some((e, name)) = best {
            let bat = ["triple", "double", "single", "error"].contains(&e.e); let nice = bat == mine; let runs = find(ev, "runs"); let small = runs.map_or(if e.who.is_empty() { e.by } else { e.who }.to_string(), |r| if r.n > 1 { format!("{} runs come home", r.n) } else { "a run comes home".into() });
            self.v.shout(name, &small, if nice { GREEN } else { RED }); self.say(e.e, Some(e)); self.v.chip.play("stamp", 0.8); self.v.chip.play(if nice { "cheer" } else { "groan" }, if nice { 0.9 } else { 0.5 }); self.v.cheer = if nice { 1.0 } else { 0.2 };
            if e.e == "double_play" && nice { let who = (0..9).find(|i| self.v.people[*i].name == e.by).unwrap_or(4); self.wait(0.6).await?; self.v.people[who].base = "cheer"; for p in &mut self.v.people { p.size = 1.0; } self.cut_in(who, name, "two for one", GREEN, 0.9).await?; }
        }
        self.beat(1.5).await
    }
    async fn home_run(&mut self, l: &Live, ev: &[Event], mine: bool) -> R { host::arrived(Scene::Homer as u32);
        let n = find(ev, "runs").map_or(1, |r| r.n); let who = l.runners[0].name; let mut at = (l.step_no - l.path_from) as f64; self.sign("GONE!"); self.v.shout("HOME RUN", &if n > 1 { format!("{who} brings in {n}") } else { who.to_string() }, if mine { GREEN } else { RED });
        let e = Event { who, ..event("home_run") }; self.say("home_run", Some(&e)); self.v.chip.play(if mine { "cheer" } else { "groan" }, 1.0); if mine { self.v.chip.play("rally", 0.9); } self.v.cheer = if mine { 1.0 } else { 0.3 }; host::buzz(60); let end = self.v.time + 1.8; let mut next = self.v.time;
        while self.v.time < end { let dt = self.tick().await?; at += dt as f64 * 60.0; let p = l.path[(at as usize).min(l.path.len() - 1)]; let p = world(p); self.v.ball = Some(p); self.chase(p, 7.0); if self.v.time > next { next += if mine { 0.16 } else { 0.6 }; let r = self.v.frames as f32; self.v.burst(Bit::Fire, p * vec3(1.35, 0.0, 1.35) + vec3((r * 1.7).sin() * 46.0, 62.0 + (r * 2.3).sin() * 24.0, 0.0), 26); self.v.chip.play("thump", 0.6); } }
        self.v.ball = None; let p = &mut self.v.people[BAT]; p.size = 1.0; p.watch = None; p.bat = false; p.base = "cheer"; p.place(26.0, 26.0); p.facing(63.0, 63.0); p.snap(); let end = self.v.time + 2.0; let mut cut = false;
        while self.v.time < end { let dt = self.tick().await?; let p = &mut self.v.people[BAT]; let (x, y) = (p.at.x + 10.5 * dt, -p.at.z + 10.5 * dt); p.run(x, y, dt.max(1e-3)); let at = p.at; self.v.look(at + vec3(8.0, 4.4, -13.0), at + vec3(0.8, 5.0, 0.0), 44.0, 0.0); if !cut { cut = true; self.v.cut(); let a = at + vec3(4.0, 16.0, 2.0); if mine { self.v.burst(Bit::Confetti, a, 90); } } if self.v.input.up && self.v.time > end - 1.4 { break; } }
        Ok(())
    }

    // ---------------------------------------------------------------- between halves, fights and the end

    async fn interval(&mut self) -> R { host::arrived(Scene::Break as u32);
        self.v.chip.song(0.8); self.v.people.clear(); self.v.ball = None; self.card = false; self.shot = 0; self.v.look(vec3(-30.0, 26.0, 40.0), vec3(6.0, 34.0, -300.0), 44.0, 0.0); self.v.cut(); self.v.look(vec3(34.0, 34.0, 20.0), vec3(-6.0, 38.0, -300.0), 44.0, 0.06); self.say("break", None);
        loop {
            self.tick().await?; let (w, h, low) = (self.v.w(), self.v.h(), self.v.bottom); let y = h / 2 - 40; let mine = self.mine();
            self.v.ui.plate(8, y, w - 16, 150, NIGHT); self.v.ui.big(&format!("{} OF THE {}", if self.s.half == 0 { "TOP" } else { "BOTTOM" }, ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH", "9TH"][(self.s.inning as usize - 1).min(8)]), w / 2, y + 12, Size::M, 1, GOLD, DARK);
            self.table(y + 38); let last = self.s.highlights.last().cloned().unwrap_or("Nobody has done anything yet".into()); for (i, r) in self.v.wrap(&last, w - 40, Size::S).iter().take(2).enumerate() { self.v.ui.mid(r, w / 2, y + 114 + i as i32 * 14, Size::S, PALE); }
            if self.v.button(20, low - 60, w - 40, 52, if mine { "GRAB A BAT" } else { "GRAB A GLOVE" }, RED, Key::Enter) { break; }
        }
        self.v.chip.song(0.0); self.s.leave_break(); Ok(())
    }
    /// The line score.
    fn table(&mut self, y: i32) {
        let (s, w) = (&self.s, self.v.w()); let cols = [ink(self.color(0)), ink(self.color(1))]; let ui = &mut self.v.ui; let n = s.line[0].len().max(3); let first = n - n.min(4); let x0 = 74; let step = (w - 20 - x0 - 58) / (n - first) as i32;
        for i in first..n { ui.mid(&(i + 1).to_string(), x0 + (i - first) as i32 * step + step / 2, y, Size::S, PALE); } ui.mid("R", w - 58, y, Size::S, GOLD); ui.mid("H", w - 30, y, Size::S, PALE);
        for side in 0..2 { let yy = y + 14 + side as i32 * 27; ui.plate(14, yy, 50, 24, cols[side]); ui.mid(&s.club(side).abbr, 39, yy + 4, Size::M, CREAM); for i in first..n { let t = s.line[side].get(i).map_or("-".into(), |r| r.to_string()); ui.mid(&t, x0 + (i - first) as i32 * step + step / 2, yy + 5, Size::M, CREAM); } ui.mid(&s.score[side].to_string(), w - 58, yy + 5, Size::M, GOLD); ui.mid(&s.hits[side].to_string(), w - 30, yy + 5, Size::M, PALE); }
    }

    /// Arrows come up, a ring closes, and you swipe that way as it lands. Best of five.
    async fn scrap(&mut self) -> R { host::arrived(Scene::Scrap as u32);
        let cpu = self.s.scrap_cpu(); let mut rows = [vec![], vec![]]; self.card = false; self.shot = 0; let mut all = vec![];
        for side in 0..2 { let mut p = self.fielder(side, 2); p.base = "guard"; p.place(if side == 0 { 2.1 } else { -2.1 }, 34.0); p.facing(if side == 0 { -5.0 } else { 5.0 }, 34.0); all.push(p); }
        for i in 0..12 { let side = i % 2; let mut p = self.fielder(side, 3 + i / 2); let a = 0.05 + i as f32 / 11.0 * 3.04; let r = 8.0 + (i % 3) as f32 * 2.2; p.base = if i % 4 < 2 { "cheer" } else { "guard" }; p.place(a.cos() * r, 34.0 + a.sin() * r); p.facing(0.0, 34.0); all.push(p); }
        for p in &mut all { p.snap(); } self.v.people = all; self.v.ball = None; self.sign("SCRAP!"); let orbit = |t: f32| (vec3((t * 0.5).sin() * 8.0, 7.6, -16.0), vec3(0.0, 2.9, -34.0)); let (a, b) = orbit(self.v.time); self.v.look(a, b, 44.0, 0.0); self.v.cut();
        self.v.chip.play("bell", 1.0); self.v.chip.crowd(1.0); self.v.cheer = 1.0; self.v.shout("SCRAP!", "swipe the way the arrow points", RED); self.say("scrap", None); let end = self.v.time + 1.7; while self.v.time < end { self.tick().await?; let (a, b) = orbit(self.v.time); self.v.look(a, b, 44.0, 3.0); }
        let t = &tuning().scrap; let mut r = Rng(self.s.scrap_seed ^ 0x55); let winner = loop {
            let n = rows[1].len(); let life = (t.ring_time - t.ring_faster * n as f64) as f32 * 1.12; let from = self.v.time + r.between(0.25, 0.7) as f32; let way = r.pick(4); let mut hit: Option<f32> = None; let mut down: Option<(f32, f32)> = None; let good = 0.15f32;
            while hit.is_none() && self.v.time < from + life + good * 2.0 {
                self.tick().await?; let (a, b) = orbit(self.v.time); self.v.look(a, b, 44.0, 3.0); let i = self.v.input.clone(); let now = self.v.time; if i.hit { down = Some((i.x, i.y)); }
                let swipe = if let (Some((x, y)), true) = (down, i.down) { let (dx, dy) = (i.x - x, i.y - y); if dx.hypot(dy) > 16.0 { down = None; Some(if dx.abs() > dy.abs() { if dx > 0.0 { 1 } else { 3 } } else if dy > 0.0 { 2 } else { 0 }) } else { None } } else { None }.or([Key::Up, Key::Right, Key::Down, Key::Left].iter().position(|k| self.v.key(*k)));
                let (hx, hy) = [(0.0, -1.0), (1.0, 0.0), (0.0, 1.0), (-1.0, 0.0)][way]; let k = if now > from + life - 0.04 { 7.0 } else { 0.0 }; self.v.hint = Some(Hint { down: now > from, x: 135.0, y: 300.0, dx: hx * k, dy: hy * k });
                if let Some(s) = swipe { if now > from - 0.1 { hit = Some(if s == way { (now - from - life) / good } else { 3.0 }); } }
                let (x, y) = (self.v.w() as f32 * 0.5, self.v.bottom as f32 - 88.0); self.pips(&rows);
                if now > from { let k = ((from + life - now) / life).max(0.0); self.v.ui.disc(x, y, 33.0, DARK); self.v.ui.disc(x, y, 31.0, if (now - from - life).abs() < good { RED } else { NIGHT }); self.v.ui.ring(x, y, 34.0, 34.0, 5.0, GOLD); self.v.ui.ring(x, y, 34.0 + k * 90.0, 34.0 + k * 90.0, 3.0, CREAM); self.arrow(x as i32, y as i32, way); }
            }
            let mine = hit.unwrap_or(3.0) as f64; rows[1].push(mine); rows[0].push(cpu[n]); let (a, b) = (mine.abs() <= 1.0, cpu[n].abs() <= 1.0); let jab = if n % 2 == 0 { "jab" } else { "jabLeft" };
            for (on, p, q, wait) in [(a, 1, 0, 0.0), (b, 0, 1, if a { 0.18 } else { 0.0 })] { if on { self.wait(wait).await?; self.v.people[p].play(jab, 1.0, "guard"); self.v.people[q].play("reel", 1.0, "guard"); let at = self.v.people[q].at + Vec3::Y * 5.2; self.v.burst(Bit::Spark, at, 18); self.v.freeze = 0.08; self.v.bump(0.9); self.v.flash = 0.5; self.v.chip.play("punch", 1.0); self.v.cheer = 1.0; host::buzz(35); } } if !a && !b { self.v.chip.play("whoosh", 0.8); }
            self.v.shout(match (a, b) { (true, true) => "BOTH LAND", (true, false) => "YOU LAND ONE", (false, true) => "OOF", _ => "TWO MISSES" }, "", if a { GREEN } else { RED });
            let end = self.v.time + 0.85; while self.v.time < end { self.tick().await?; self.pips(&rows); } if let Some(w) = scrap_score(&rows[0], &rows[1]).1 { break w; }
        };
        let won = self.s.humans[winner]; self.v.people[1 - winner].play("reel", 1.0, "slump"); for (i, p) in self.v.people.iter_mut().enumerate().skip(2) { p.base = if i % 2 == winner { "cheer" } else { "slump" }; } self.v.people[winner].base = "cheer"; self.v.chip.play("bell", 1.0); self.v.chip.play(if won { "cheer" } else { "groan" }, 1.0); if won { self.v.burst(Bit::Confetti, vec3(0.0, 13.0, -34.0), 90); }
        self.s.finish_scrap(winner); self.wait(0.3).await?; self.cut_in(winner, if won { "YOU WIN IT" } else { "THEY WIN IT" }, if won { "your bats are fired up" } else { "their bats are fired up" }, if won { GREEN } else { RED }, 1.2).await?; self.beat(0.6).await
    }
    fn pips(&mut self, rows: &[Vec<f64>; 2]) { let (w, y) = (self.v.w(), self.v.bottom - 172); for side in 0..2 { for n in 0..5 { let x = if side == 0 { w / 2 + 22 + n * 18 } else { w / 2 - 34 - n * 18 }; let e = rows[side].get(n as usize); self.v.ui.rect(x - 1, y - 1, 14, 14, DARK); self.v.ui.rect(x, y, 12, 12, match e { Some(e) if e.abs() <= 1.0 => GOLD, Some(_) => RED, None => GREY }); } } self.v.ui.mid("YOU", w / 2 - 70, y - 16, Size::S, CREAM); self.v.ui.mid("THEM", w / 2 + 64, y - 16, Size::S, CREAM); }
    fn arrow(&mut self, x: i32, y: i32, way: usize) { for a in -18i32..18 { let n = if a < 0 { (a + 18).min(17) } else { 6 }; for b in -n..=n { let (dx, dy) = match way { 0 => (b, a), 1 => (-a, b), 2 => (b, -a), _ => (a, b) }; self.v.ui.dot(x + dx, y + dy, CREAM); } } }

    /// True means "same again".
    async fn result(&mut self) -> R<bool> { host::arrived(Scene::Result as u32);
        let won = self.s.score[1] > self.s.score[0]; let side = won as usize; self.v.saved.game = None; if won { self.v.saved.wins += 1; } else { self.v.saved.losses += 1; } self.v.save(); self.card = false; self.v.ball = None; self.v.people = (0..9).map(|i| self.fielder(side, i)).collect();
        for (i, p) in self.v.people.iter_mut().enumerate() { let a = i as f32 / 9.0 * 6.283; p.base = if i % 4 == 3 { "idle" } else { "cheer" }; p.place(a.cos() * 4.8, 46.0 + a.sin() * 3.8); p.facing(0.0, 0.0); p.snap(); } self.sign(if won { "WINNERS" } else { "FINAL" });
        self.v.look(vec3(-6.0, 4.6, -20.0), vec3(0.0, 9.0, -52.0), 44.0, 0.0); self.v.cut(); self.v.look(vec3(7.0, 5.4, -22.0), vec3(0.0, 9.0, -52.0), 44.0, 0.15); self.v.chip.play(if won { "win" } else { "lose" }, 1.0); self.v.chip.song(0.7); self.v.shout(if won { "YOU WIN" } else { "YOU LOSE" }, &format!("{} to {}", self.s.score[1], self.s.score[0]), if won { GREEN } else { RED }); self.say(if won { "win" } else { "lose" }, None);
        let start = self.v.time; let mut next = start;
        loop {
            self.tick().await?; let (w, low, t) = (self.v.w(), self.v.bottom, self.v.time - start); self.v.cheer = 1.0; if t < 14.0 && self.v.time > next { next += if won { 0.3 } else { 1.4 }; let r = self.v.frames as f32; self.v.burst(Bit::Fire, vec3((r * 1.7).sin() * 90.0, 120.0 + (r * 2.3).sin() * 30.0, -390.0), 24); if won { self.v.burst(Bit::Confetti, vec3((r * 0.7).sin() * 6.0, 15.0, -44.0), 8); } }
            if t < 1.6 { continue; } let hs = self.s.highlights.clone(); let high = 112 + hs.len() as i32 * 14; let y = low - 104 - high; self.v.ui.plate(8, y, w - 16, high, NIGHT); self.table(y + 12); for (i, l) in hs.iter().enumerate() { self.v.ui.mid(l, w / 2, y + 90 + i as i32 * 14, Size::S, PALE); }
            if self.v.button(16, low - 96, w - 32, 46, "PLAY AGAIN", RED, Key::Enter) { return Ok(true); } if self.v.button(16, low - 42, w - 32, 34, "CHANGE CLUBS", BLUE, Key::Escape) { return Ok(false); }
        }
    }
}
