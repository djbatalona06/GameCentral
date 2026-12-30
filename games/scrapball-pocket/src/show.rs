//! The stage: one thumb in, one picture out. It owns the clock, the people, the camera and the words on screen.
use crate::{body::*, canvas::*, chip::Chip, gfx::*, host, live::P3, park, rules::Rng};
use macroquad::input::KeyCode;
use macroquad::math::{vec3, Vec3};
use macroquad::miniquad::RenderingBackend;
use nanoserde::{DeJson, SerJson};
use std::task::Poll;

/// Thrown when the player leaves in the middle of something. Every wait can end this way.
#[derive(Debug)] pub struct Quit;
pub type R<T = ()> = Result<T, Quit>;
/// Hands the frame back to the engine and carries on at the next one.
pub fn next() -> impl std::future::Future<Output = ()> { let mut done = false; std::future::poll_fn(move |_| if std::mem::replace(&mut done, true) { Poll::Ready(()) } else { Poll::Pending }) }

/// The scenes a test can ask to see: `pocket_until(Scene::Scrap as u32)`.
#[derive(Clone, Copy)] pub enum Scene { Parade = 1, Pitch, Bat, Field, Run, Homer, Scrap, Break, Result, CutIn }
#[derive(Default, Clone)] pub struct Input { pub down: bool, pub hit: bool, pub up: bool, pub x: f32, pub y: f32, pub sx: f32, pub sy: f32, pub dx: f32, pub dy: f32, pub keys: Vec<KeyCode>, pub steer: (f32, f32), pub held: f32 }
/// What a good player would do right now: press at a place (or not), then slide by this much. Only robots read it.
#[derive(Clone, Copy)] pub struct Hint { pub down: bool, pub x: f32, pub y: f32, pub dx: f32, pub dy: f32 }
#[derive(SerJson, DeJson, Clone)] #[nserde(default)] pub struct Saved { pub sfx: bool, pub music: bool, pub you: usize, pub them: usize, pub level: usize, pub full: bool, pub swing: usize, pub lessons: Vec<i32>, pub game: Option<crate::rules::Match>, pub wins: i32, pub losses: i32 }
impl Default for Saved { fn default() -> Self { Saved { sfx: true, music: true, you: 0, them: 1, level: 0, full: true, swing: 0, lessons: vec![0; 6], game: None, wins: 0, losses: 0 } } }

#[derive(Clone, Copy)] pub enum Bit { Spark, Dust, Grass, Confetti, Oil, Fire }
struct Piece { at: Vec3, v: Vec3, c: Vec3, size: f32, age: f32, life: f32, fall: f32, glow: bool }
#[derive(Clone)] pub enum Cue { Play(usize, &'static str, f32, &'static str), Sound(&'static str, f32), DropBat(usize) }

pub struct Show {
    pub gfx: Option<Gfx>, pub ui: Canvas, pub chip: Chip, pub input: Input, pub saved: Saved, pub monkey: Option<Rng>, pub hint: Option<Hint>, plan: bool, pub calm: bool,
    pub time: f32, pub real: f32, pub freeze: f32, pub rate: f32, pub people: Vec<Person>, pub cam: Camera, goal: Camera, pub cam_ease: f32, shake: f32,
    pub ball: Option<Vec3>, trail: Vec<Vec3>, pub trail_color: Vec3, bits: Vec<Piece>, rng: Rng, cues: Vec<(f32, Cue)>, pub cheer: f32, wipe: f32,
    pub call: Option<(String, String, Ink, f32)>, pub booth: Option<(String, f32)>, pub board: Vec<(String, f32, f32, Size, Vec3)>, pub top: i32, pub bottom: i32, pub crests: Vec<Sprite>, pub lines: f32, pub flash: f32, pub dusk: f32, pub frames: u64,
}
pub fn world(p: P3) -> Vec3 { vec3(p[0] as f32, p[2] as f32, -p[1] as f32) }
fn mix_v(a: Vec3, b: Vec3, k: f32) -> Vec3 { a + (b - a) * k }

impl Show {
    pub fn new(gfx: Option<Gfx>, ui: Canvas, crests: Vec<Sprite>, saved: Saved) -> Show {
        let cam = || Camera { at: vec3(0.0, 8.0, 26.0), look: vec3(0.0, 5.0, -30.0), fov: 40.0 };
        let mut chip = Chip::default(); (chip.sfx, chip.music) = (saved.sfx as i32 as f32, saved.music as i32 as f32);
        Show { gfx, ui, chip, input: Input::default(), saved, monkey: None, hint: None, plan: true, calm: host::calm(), time: 0.0, real: 0.0, freeze: 0.0, rate: 1.0, people: vec![], cam: cam(), goal: cam(), cam_ease: 0.0, shake: 0.0, ball: None, trail: vec![], trail_color: Vec3::ONE, bits: vec![], rng: Rng(5), cues: vec![], cheer: 0.0, wipe: 0.0, call: None, booth: None, board: vec![], top: 0, bottom: 0, crests, lines: 0.0, flash: 0.0, dusk: 0.0, frames: 0 }
    }
    pub fn w(&self) -> i32 { self.ui.w }
    pub fn h(&self) -> i32 { self.ui.h }

    // ---------------------------------------------------------------- the clock

    /// Shows what has been drawn, waits for the next frame and reads the thumb. Nothing in the world moves.
    pub async fn flip(&mut self) -> f32 {
        if !host::racing() { self.present(); next().await; }
        let dt = self.listen(); self.frames += 1; self.real += dt;
        self.chip.update(dt, self.input.hit || !self.input.keys.is_empty());
        let (w, h) = self.gfx.as_ref().map_or((270, 584), |g| (g.w, g.h)); self.ui.start(w.max(1), h.max(1));
        dt
    }
    /// One tick of the world: people, sparks, camera and cues.
    pub async fn tick(&mut self) -> f32 {
        let real = self.flip().await; let mut dt = real;
        if self.freeze > 0.0 { self.freeze -= dt; dt = 0.0; }
        dt *= self.rate; self.time += dt; self.lines = (self.lines - real * 1.8).max(0.0); self.flash = (self.flash - real * 5.0).max(0.0); self.wipe = (self.wipe - real * 3.6).max(0.0);
        self.cheer = (self.cheer - real * 0.35).max(0.0); self.shake = (self.shake - real * 2.6).max(0.0);
        let now = self.time; let due: Vec<Cue> = self.cues.iter().filter(|c| c.0 <= now).map(|c| c.1.clone()).collect(); self.cues.retain(|c| c.0 > now);
        for c in due { match c {
            Cue::Play(i, clip, rate, then) => if let Some(p) = self.people.get_mut(i) { if !(clip == "stride" && p.busy()) { p.play(clip, rate, then); } },
            Cue::Sound(n, v) => self.chip.play(n, v), Cue::DropBat(i) => if let Some(p) = self.people.get_mut(i) { p.bat = false; },
        } }
        if dt > 0.0 { for p in &mut self.people { p.update(dt, now); } }
        for b in &mut self.bits { b.age += dt; b.v.y -= b.fall * dt; b.v *= 1.0 - dt * if b.fall < 12.0 { 1.6 } else { 0.4 }; b.at += b.v * dt; if b.at.y < 0.1 { b.at.y = 0.1; b.v *= 0.4; } }
        self.bits.retain(|b| b.age < b.life);
        let k = if self.cam_ease <= 0.0 { 1.0 } else { 1.0 - (-dt * self.cam_ease).exp() };
        self.cam.at = mix_v(self.cam.at, self.goal.at, k); self.cam.look = mix_v(self.cam.look, self.goal.look, k); self.cam.fov += (self.goal.fov - self.cam.fov) * k;
        let cam = self.shaken(); if let Some(g) = &mut self.gfx { g.aim(&cam); }
        dt
    }
    pub fn later(&mut self, sec: f32, c: Cue) { self.cues.push((self.time + sec, c)); }
    pub fn clear_cues(&mut self) { self.cues.clear(); }

    // ---------------------------------------------------------------- the camera

    pub fn look(&mut self, at: Vec3, look: Vec3, fov: f32, ease: f32) { self.goal = Camera { at, look, fov }; self.cam_ease = ease; }
    pub fn cut(&mut self) { self.cam = Camera { at: self.goal.at, look: self.goal.look, fov: self.goal.fov }; if !self.calm { self.wipe = 1.0; } }
    pub fn bump(&mut self, k: f32) { if !self.calm { self.shake = self.shake.max(k); } }
    fn shaken(&self) -> Camera { let (t, k) = (self.real * 47.0, self.shake * self.shake * (self.cam.at - self.cam.look).length() * 0.006); let o = vec3((t * 1.3).sin(), (t * 1.7).cos(), 0.0) * k; Camera { at: self.cam.at + o, look: self.cam.look + o * 0.6, fov: self.cam.fov } }
    pub fn px(&self, p: Vec3) -> (f32, f32) { self.gfx.as_ref().map_or((135.0 + p.x * 9.0, 292.0 - p.y * 9.0), |g| g.pixel(p)) }

    // ---------------------------------------------------------------- sparks and shouts

    pub fn burst(&mut self, kind: Bit, at: Vec3, n: usize) {
        const PARTY: [&str; 6] = ["ffd257", "e5533b", "4a9aa8", "fff6dc", "7a5cc0", "aec658"];
        let r = &mut self.rng;
        for _ in 0..if self.calm { n / 3 } else { n } {
            if self.bits.len() > 500 { break; }
            let mut f = |a: f32, b: f32| r.between(a as f64, b as f64) as f32;
            let d = vec3(f(-1.0, 1.0), f(-0.2, 1.0), f(-1.0, 1.0)).normalize_or(Vec3::Y);
            let (v, size, life, fall, glow) = match kind { Bit::Spark => (d * f(12.0, 34.0), f(0.1, 0.24), f(0.15, 0.4), 30.0, true), Bit::Dust => (d * vec3(7.0, 4.0, 7.0) * f(0.4, 1.0), f(0.25, 0.6), f(0.3, 0.8), 4.0, false), Bit::Grass => (d * f(5.0, 13.0), f(0.12, 0.3), f(0.3, 0.7), 26.0, false), Bit::Confetti => (d * f(8.0, 26.0), f(0.18, 0.34), f(1.4, 3.2), 9.0, true), Bit::Oil => (d * f(1.0, 5.0), f(0.1, 0.22), f(0.2, 0.5), 20.0, false), Bit::Fire => (d * f(28.0, 46.0), f(0.8, 1.5), f(0.7, 1.5), 16.0, true) };
            let c = match kind { Bit::Spark => "ffd257", Bit::Dust => "dba273", Bit::Grass => "7ba848", Bit::Oil => "5a3326", _ => PARTY[(f(0.0, 5.99)) as usize] };
            self.bits.push(Piece { at, v, c: hex(c), size, age: 0.0, life, fall, glow });
        }
    }
    pub fn shout(&mut self, text: &str, small: &str, c: Ink) { self.call = Some((text.into(), small.into(), c, self.real)); }
    pub fn say(&mut self, line: String) { if !line.is_empty() { self.booth = Some((line, self.real)); } }
    pub fn save(&self) { host::save(&self.saved.serialize_json()); }

    // ---------------------------------------------------------------- the picture

    fn present(&mut self) {
        self.shouts();
        let cam = self.shaken();
        let Some(g) = &mut self.gfx else { return };
        let ctx: &mut dyn RenderingBackend = unsafe { macroquad::window::get_internal_gl().quad_context };
        let (w, h) = macroquad::miniquad::window::screen_size();
        g.resize(ctx, w, h); g.aim(&cam);
        if (self.ui.w, self.ui.h) != (g.w as i32, g.h as i32) { self.ui.start(g.w, g.h); }
        let l = &mut g.list; l.clear();
        // Nearest people get the top ink numbers, so their outline wins.
        let mut order: Vec<usize> = (0..self.people.len()).collect(); order.sort_by(|a, b| self.people[*b].at.distance_squared(cam.at).total_cmp(&self.people[*a].at.distance_squared(cam.at)));
        let sharp = g.h as f32 / (2.0 * (cam.fov.to_radians() * 0.5).tan());
        for (slot, i) in order.into_iter().enumerate() { let p = &mut self.people[i]; let fine = sharp / p.at.distance(cam.at).max(1.0) > 6.5; p.draw(l, slot + 2, fine); }
        if let Some(b) = self.ball {
            let r = 0.27f32.max(b.distance(cam.at) / sharp * 3.2);
            for (i, t) in self.trail.iter().enumerate() { let k = i as f32 / self.trail.len() as f32; l.ball(*t, r * (0.25 + 0.6 * k), self.trail_color, if i % 2 == 0 { GLOW + 0.5 } else { GLOW }); }
            l.ball(b, r, vec3(1.0, 0.98, 0.92), 248.0);
            l.ball(b, r * 0.86, vec3(1.0, 0.98, 0.92), GLOW);
            if self.freeze <= 0.0 { self.trail.push(b); if self.trail.len() > 9 { self.trail.remove(0); } }
        } else { self.trail.clear(); }
        for b in &self.bits { let s = b.size * (1.0 - b.age / b.life * 0.7); l.block(b.at, Vec3::splat(s) * vec3(1.0, if b.fall == 9.0 { (b.age * 9.0).sin().abs() } else { 1.0 }, 1.0), b.age * 7.0, b.c, if b.glow { GLOW } else { 0.0 }); }
        park::live(l, &self.ui.font, self.time, &self.board);
        g.time = self.time; g.dusk = self.dusk; g.cheer = self.cheer.min(1.0); g.flash = if self.calm { 0.0 } else { self.flash * 0.75 };
        g.draw(ctx, &cam, &self.ui, w, h);
    }
    fn shouts(&mut self) {
        let (w, h, real) = (self.w(), self.h(), self.real);
        if self.lines > 0.0 && !self.calm { // speed lines, straight out of a comic
            let (cx, cy) = (w as f32 * 0.5, h as f32 * 0.42);
            for i in 0..54 { let a = i as f32 * 0.1164 + ((real * 20.0) as i32 * 7 + i * 13) as f32 % 5.0 * 0.02; let r = (w as f32) * (0.52 + ((i * 37) % 11) as f32 * 0.03); let (s, c) = a.sin_cos(); for t in -1..=1 { self.ui.line((cx + c * r + t as f32, cy + s * r), (cx + c * 620.0 + t as f32 * 5.0, cy + s * 620.0), if i % 3 == 0 { GOLD } else { CREAM }); } }
        }
        if let Some((line, t0)) = self.booth.clone() {
            let t = real - t0;
            if t > 3.4 { self.booth = None; } else {
                let rows = self.wrap(&line, w - 46, Size::S); let bh = rows.len() as i32 * 14 + 9; let y = self.top + 5 - ((1.0 - t * 7.0).max(0.0) * 40.0) as i32;
                self.ui.plate(6, y, w - 12, bh, NIGHT);
                self.ui.rect(13, y + bh / 2 - 5, 5, 6, GOLD); for i in 0..7 { self.ui.rect(18 + i, y + bh / 2 - 5 - i / 2, 1, 6 + i, GOLD); } // a tiny megaphone
                let mut n = (t * 46.0) as usize;
                for (i, r) in rows.iter().enumerate() { let s: String = r.chars().take(n).collect(); self.ui.text(&s, 31, y + 7 + i as i32 * 14, Size::S, CREAM); n = n.saturating_sub(r.len()); }
            }
        }
        if let Some((text, small, c, t0)) = self.call.clone() {
            let t = real - t0; let long = 1.35;
            if t > long { self.call = None; } else {
                let k = if self.ui.font.width(&text, Size::L) * 2 < w - 10 { 2 } else { 1 }; let pop = if t < 0.07 { 26 } else if t < 0.13 { -5 } else { 0 }; let away = ((t - long + 0.16).max(0.0) * 1800.0) as i32;
                let (x, y) = (w / 2 + away, (h as f32 * 0.22) as i32 - pop - 12 * k); let edge = DARK;
                self.ui.rect(0, y - 9 + pop / 2, w - away.min(w), 25 * k + 18 - pop.max(0), c); self.ui.rect(0, y - 11 + pop / 2, w - away.min(w), 2, CREAM); self.ui.rect(0, y + 25 * k + 8 - pop / 2, w - away.min(w), 2, CREAM);
                self.ui.big(&text, x, y, Size::L, k, if c == GOLD { CREAM } else { GOLD }, edge);
                if !small.is_empty() && t > 0.1 { let sw = self.ui.font.width(&small, Size::S) + 16; self.ui.plate(x - sw / 2, y + 25 * k + 14, sw, 20, DARK); self.ui.mid(&small, x, y + 25 * k + 19, Size::S, CREAM); }
            }
        }
        if self.wipe > 0.0 { let k = 1.0 - self.wipe; let gone = (k * (w + 60) as f32) as i32; for y in 0..h { let x = gone + (y * 40 / h) - 40 + (y / 6 % 2) * 6; self.ui.rect(x, y, w, 1, DARK); self.ui.rect(x - 7, y, 5, 1, GOLD); } }
    }
    pub fn wrap(&self, text: &str, wide: i32, size: Size) -> Vec<String> {
        let mut rows = vec![String::new()];
        for word in text.split(' ') { let last = rows.last().unwrap().clone(); let next = if last.is_empty() { word.to_string() } else { format!("{last} {word}") }; if self.ui.font.width(&next, size) > wide && !last.is_empty() { rows.push(word.into()); } else { *rows.last_mut().unwrap() = next; } }
        rows
    }

    // ---------------------------------------------------------------- the thumb

    fn listen(&mut self) -> f32 {
        if self.monkey.is_none() { self.monkey = host::robot().map(Rng); }
        let old = std::mem::take(&mut self.input); let mut i = Input { sx: old.sx, sy: old.sy, ..Default::default() };
        let dt;
        if let Some(r) = &mut self.monkey {
            // Most of the time the robot takes the hint. Now and then it pokes wherever it likes, which is good at finding crashes.
            dt = 1.0 / 60.0; if !old.down && r.chance(0.02) { self.plan = r.chance(0.8); } let hint = self.hint.take().filter(|_| self.plan);
            i.down = hint.map_or_else(|| if old.down { !r.chance(0.022) } else { r.chance(0.05) }, |h| h.down) && old.held < 5.0; // nobody holds on for ever
            (i.x, i.y) = if let Some(h) = hint { if old.down { (old.x + h.dx.clamp(-7.0, 7.0), old.y + h.dy.clamp(-7.0, 7.0)) } else { (h.x, h.y) } } else if old.down { (old.x + r.between(-4.0, 4.0) as f32, old.y + r.between(-4.0, 4.0) as f32) } else { (r.between(0.0, 270.0) as f32, r.between(0.0, 584.0) as f32) };
        } else {
            use macroquad::input::*;
            dt = macroquad::time::get_frame_time().clamp(0.001, 0.05);
            let k = self.gfx.as_ref().map_or(1.0, |g| g.scale); let (mx, my) = mouse_position(); let dpi = macroquad::window::screen_dpi_scale();
            (i.x, i.y) = (mx * dpi / k, my * dpi / k);
            i.down = is_mouse_button_down(MouseButton::Left);
            if is_mouse_button_pressed(MouseButton::Left) && !i.down { i.down = !old.down; } // a tap shorter than a frame still counts
            i.keys = get_keys_pressed().into_iter().collect();
            let f = |a, b| is_key_down(a) as i32 as f32 - is_key_down(b) as i32 as f32; i.steer = (f(KeyCode::Right, KeyCode::Left), f(KeyCode::Up, KeyCode::Down));
            if is_key_down(KeyCode::Space) && !i.down { i.down = true; (i.x, i.y) = (self.w() as f32 * 0.5, self.h() as f32 * 0.62); }
        }
        i.hit = i.down && !old.down; i.up = old.down && !i.down;
        if i.hit { (i.sx, i.sy) = (i.x, i.y); } else if i.down { (i.dx, i.dy) = (i.x - old.x, i.y - old.y); } else if i.up { (i.x, i.y) = (old.x, old.y); }
        i.held = if i.down { old.held + dt } else if i.up { old.held } else { 0.0 };
        self.input = i; dt
    }
    pub fn over(&self, x: i32, y: i32, w: i32, h: i32, px: f32, py: f32) -> bool { px >= x as f32 && py >= y as f32 && px < (x + w) as f32 && py < (y + h) as f32 }
    pub fn key(&self, k: KeyCode) -> bool { self.input.keys.contains(&k) }
    /// Draws a button and says whether it was just pressed. The whole menu system is this function.
    pub fn button(&mut self, x: i32, y: i32, w: i32, h: i32, text: &str, c: Ink, key: KeyCode) -> bool {
        let i = &self.input; let on = i.down && self.over(x, y, w, h, i.sx, i.sy) && self.over(x - 6, y - 6, w + 12, h + 12, i.x, i.y);
        let done = (i.up && self.over(x, y, w, h, i.sx, i.sy) && self.over(x - 6, y - 6, w + 12, h + 12, i.x, i.y)) || self.key(key);
        let d = if on { 2 } else { 0 }; let size = if h >= 30 && self.ui.font.width(text, Size::M) < w - 8 { Size::M } else { Size::S }; let cap = if size == Size::M { 15 } else { 10 };
        self.ui.plate(x, y + d, w, h - d, if on { mix(c, CREAM, 0.2) } else { c }); let bright = (c & 255) * 3 + (c >> 8 & 255) * 6 + (c >> 16 & 255) > 1500;
        self.ui.mid(text, x + w / 2, y + (h - cap) / 2 - 1 + d, size, if bright { DARK } else { CREAM });
        if done { self.chip.play("tick", 0.7); host::buzz(8); }
        done
    }
    /// True while the thumb went down somewhere that is not a button.
    pub fn free(&self, taken: &[(i32, i32, i32, i32)]) -> bool { !taken.iter().any(|b| self.over(b.0, b.1, b.2, b.3, self.input.sx, self.input.sy)) }
}
