//! Every sound, made from sums when the game starts. There are no audio files at all.
use crate::rules::Rng;
use macroquad::audio::{load_sound_from_bytes, play_sound, set_sound_volume, PlaySoundParams, Sound};
use std::f32::consts::TAU;

const RATE: f32 = 22050.0;
const NAMES: [&str; 22] = ["tick", "good", "off", "whoosh", "throw", "pop", "crack", "tink", "stamp", "cheer", "groan", "bell", "punch", "skid", "jar", "ouch", "win", "lose", "rally", "thump", "crowd", "song"];
struct Tape { s: Vec<f32>, r: Rng }
#[derive(Clone, Copy)] enum Wave { Square(f32), Triangle, Noise, Sine }

fn note(n: f32) -> f32 { 440.0 * ((n - 69.0) / 12.0).exp2() }
impl Tape {
    fn new(sec: f32) -> Tape { Tape { s: vec![0.0; (sec * RATE) as usize], r: Rng(77) } }
    /// One beep: starts at `at` seconds, slides from f0 to f1, and fades.
    fn beep(&mut self, wave: Wave, at: f32, len: f32, f0: f32, f1: f32, loud: f32, fade: f32) {
        let (from, n) = ((at * RATE) as usize, (len * RATE) as usize); let (mut phase, mut hold, mut last) = (0.0f32, 0.0f32, 0u32);
        for i in 0..n {
            let t = i as f32 / n as f32; phase += f0 * (f1 / f0).powf(t) / RATE;
            let v = match wave {
                Wave::Square(duty) => if phase.fract() < duty { 0.7 } else { -0.7 },
                Wave::Triangle => ((phase.fract() * 4.0 - 2.0).abs() - 1.0) * 1.3,
                Wave::Sine => (phase * TAU).sin(),
                Wave::Noise => { let k = phase as u32; if k != last || i == 0 { last = k; hold = self.r.between(-1.0, 1.0) as f32; } hold }
            };
            let env = (i as f32 / (0.003 * RATE)).min(1.0) * (-fade * t).exp() * ((1.0 - t) * 12.0).min(1.0);
            let at = from + i; if at < self.s.len() { self.s[at] += v * env * loud; }
        }
    }
    /// A crowd: soft noise with a slow swell and lots of tiny voices.
    fn crowd(&mut self, loud: f32, shape: impl Fn(f32) -> f32) {
        let (mut a, mut b) = (0.0f32, 0.0f32); let n = self.s.len();
        for i in 0..n {
            let (t, x) = (i as f32 / n as f32, self.r.between(-1.0, 1.0) as f32);
            a += (x - a) * 0.16; b += (a - b) * 0.05;
            let wave = 1.0 + 0.25 * (t * TAU * 3.0).sin() + 0.15 * (t * TAU * 7.0).sin();
            self.s[i] += (a - b) * loud * shape(t) * wave;
        }
    }
    fn wav(&self, loops: bool) -> Vec<u8> {
        let top = self.s.iter().fold(0.01f32, |m, v| m.max(v.abs())).max(1.0); let n = self.s.len() as u32 * 2;
        let mut w = Vec::with_capacity(n as usize + 44);
        w.extend_from_slice(b"RIFF"); w.extend((n + 36).to_le_bytes()); w.extend_from_slice(b"WAVEfmt "); w.extend(16u32.to_le_bytes());
        for v in [1u16, 1] { w.extend(v.to_le_bytes()); } w.extend((RATE as u32).to_le_bytes()); w.extend((RATE as u32 * 2).to_le_bytes()); for v in [2u16, 16] { w.extend(v.to_le_bytes()); }
        w.extend_from_slice(b"data"); w.extend(n.to_le_bytes());
        let end = if loops { 0 } else { 200 };
        for (i, v) in self.s.iter().enumerate() { let out = ((self.s.len() - i) as f32 / end as f32).min(1.0); w.extend(((v / top * out * 0.9).clamp(-1.0, 1.0) * 32767.0).to_le_bytes_i16()); }
        w
    }
}
trait ToI16 { fn to_le_bytes_i16(self) -> [u8; 2]; }
impl ToI16 for f32 { fn to_le_bytes_i16(self) -> [u8; 2] { (self as i16).to_le_bytes() } }

fn make(name: &str) -> Tape {
    use Wave::*;
    let mut t = Tape::new(match name { "cheer" => 1.9, "groan" => 1.3, "win" => 2.2, "lose" => 1.8, "rally" => 1.0, "bell" => 1.1, "crowd" => 4.0, "song" => 0.0, _ => 0.5 });
    match name {
        "tick" => t.beep(Square(0.5), 0.0, 0.05, 880.0, 1175.0, 0.35, 2.0),
        "good" => { t.beep(Square(0.25), 0.0, 0.07, note(76.0), note(76.0), 0.4, 1.0); t.beep(Square(0.25), 0.07, 0.2, note(83.0), note(83.0), 0.4, 3.0); }
        "off" => { t.beep(Square(0.5), 0.0, 0.1, note(58.0), note(57.0), 0.35, 1.0); t.beep(Square(0.5), 0.1, 0.2, note(52.0), note(50.0), 0.35, 3.0); }
        "whoosh" => t.beep(Noise, 0.0, 0.22, 2600.0, 9000.0, 0.5, 2.5),
        "throw" => { t.beep(Noise, 0.0, 0.18, 9000.0, 3000.0, 0.45, 3.0); t.beep(Square(0.125), 0.0, 0.14, 700.0, 260.0, 0.14, 2.0); }
        "pop" => { t.beep(Noise, 0.0, 0.1, 5000.0, 1200.0, 0.9, 5.0); t.beep(Triangle, 0.0, 0.12, 240.0, 80.0, 0.9, 3.0); }
        "crack" => { t.beep(Noise, 0.0, 0.05, 11000.0, 6000.0, 1.0, 2.0); t.beep(Square(0.5), 0.0, 0.12, 1500.0, 240.0, 0.6, 4.0); t.beep(Triangle, 0.0, 0.3, 320.0, 60.0, 1.0, 4.0); t.beep(Noise, 0.04, 0.4, 3000.0, 700.0, 0.35, 5.0); }
        "tink" => { t.beep(Square(0.125), 0.0, 0.25, 2100.0, 1900.0, 0.4, 5.0); t.beep(Noise, 0.0, 0.04, 9000.0, 9000.0, 0.6, 2.0); }
        "stamp" => { t.beep(Triangle, 0.0, 0.25, 180.0, 50.0, 1.0, 3.0); t.beep(Noise, 0.0, 0.12, 2500.0, 600.0, 0.6, 4.0); }
        "cheer" => { t.crowd(3.2, |t| (t * 9.0).min(1.0) * (1.0 - t).powf(1.2)); for i in 0..14 { let f = t.r.between(500.0, 1100.0) as f32; t.beep(Sine, 0.05 + i as f32 * 0.09, 0.3, f, f * 1.5, 0.05, 2.0); } }
        "groan" => { t.crowd(2.0, |t| (t * 5.0).min(1.0) * (1.0 - t)); for i in 0..6 { let f = 230.0 - i as f32 * 14.0; t.beep(Triangle, i as f32 * 0.03, 0.9, f, f * 0.6, 0.07, 1.5); } }
        "bell" => for k in 0..3 { t.beep(Square(0.5), k as f32 * 0.14, 0.7, note(88.0), note(88.0), 0.22, 5.0); t.beep(Sine, k as f32 * 0.14, 0.7, note(95.3), note(95.3), 0.3, 4.0); },
        "punch" => { t.beep(Noise, 0.0, 0.14, 3500.0, 400.0, 1.0, 4.0); t.beep(Triangle, 0.0, 0.22, 200.0, 45.0, 1.2, 3.0); }
        "skid" => t.beep(Noise, 0.0, 0.42, 4200.0, 1500.0, 0.5, 2.0),
        "jar" => for k in 0..4 { t.beep(Triangle, k as f32 * 0.07, 0.1, 160.0 + k as f32 * 60.0, 300.0 + k as f32 * 90.0, 0.7, 2.0); },
        "ouch" => { t.beep(Square(0.25), 0.0, 0.12, 900.0, 500.0, 0.4, 1.0); t.beep(Square(0.25), 0.12, 0.25, 520.0, 220.0, 0.4, 2.0); }
        "win" => for (k, n) in [67.0, 72.0, 76.0, 79.0, 76.0, 79.0, 84.0].into_iter().enumerate() { let at = k as f32 * 0.16; let l = if k == 6 { 1.1 } else { 0.18 }; t.beep(Square(0.25), at, l, note(n), note(n), 0.32, 1.5); t.beep(Square(0.5), at, l, note(n - 8.0), note(n - 8.0), 0.16, 1.5); t.beep(Triangle, at, l, note(n - 24.0), note(n - 24.0), 0.6, 1.0); },
        "lose" => for (k, n) in [67.0, 66.0, 65.0, 60.0].into_iter().enumerate() { let at = k as f32 * 0.3; let l = if k == 3 { 0.9 } else { 0.28 }; t.beep(Square(0.5), at, l, note(n), note(n - 0.4), 0.28, 1.5); t.beep(Triangle, at, l, note(n - 24.0), note(n - 24.0), 0.6, 1.0); },
        "rally" => for (k, n) in [60.0, 64.0, 67.0, 72.0, 67.0, 72.0].into_iter().enumerate() { let at = [0.0, 0.11, 0.22, 0.33, 0.52, 0.62][k]; t.beep(Square(0.25), at, if k == 5 { 0.36 } else { 0.12 }, note(n), note(n), 0.34, 1.0); t.beep(Square(0.5), at, 0.12, note(n + 0.08), note(n), 0.14, 1.0); },
        "thump" => { t.beep(Triangle, 0.0, 0.16, 130.0, 50.0, 1.0, 3.0); t.beep(Noise, 0.0, 0.1, 1500.0, 500.0, 0.4, 3.0); }
        "crowd" => t.crowd(0.9, |_| 1.0),
        _ => song(&mut t),
    }
    t
}

/// Sixteen bars of desert surf: twangy lead, off-beat chops, walking bass and a snare that never sits down.
fn song(t: &mut Tape) {
    use Wave::*;
    let step = 60.0 / 148.0 / 2.0; let bars = 16;
    *t = Tape::new(step * 8.0 * bars as f32);
    let chords: [(f32, [f32; 3]); 8] = [(45.0, [60.0, 64.0, 69.0]), (45.0, [60.0, 64.0, 69.0]), (43.0, [59.0, 62.0, 67.0]), (43.0, [59.0, 62.0, 67.0]), (41.0, [57.0, 60.0, 65.0]), (48.0, [60.0, 64.0, 67.0]), (40.0, [59.0, 64.0, 68.0]), (45.0, [60.0, 64.0, 69.0])];
    #[rustfmt::skip]
    let lead: [[i32; 8]; 16] = [
        [69,0,72,71,69,0,76,0],[74,72,71,72,69,0,0,0],[67,0,71,69,67,0,74,0],[72,71,69,71,67,0,0,0],[65,0,69,67,65,0,72,0],[71,72,74,72,76,0,72,0],[71,0,68,0,71,74,76,0],[69,0,0,64,69,0,0,0],
        [81,0,79,81,0,76,0,0],[81,0,83,84,81,0,76,0],[79,0,78,79,0,74,0,0],[79,0,81,83,79,0,74,0],[77,0,76,77,0,72,0,0],[76,0,77,79,76,0,72,0],[74,76,74,71,68,71,74,76],[81,0,76,0,69,0,0,0],
    ];
    for bar in 0..bars {
        let ((root, chord), at) = (chords[bar % 8], bar as f32 * 8.0);
        for (k, n) in [0.0, 0.0, 7.0, 0.0, 12.0, 7.0, 10.0, 7.0].into_iter().enumerate() { t.beep(Triangle, (at + k as f32) * step, step * 0.9, note(root - 12.0 + n), note(root - 12.0 + n), 0.42, 1.2); }
        for k in [2.0, 3.0, 6.0] { for n in chord { t.beep(Square(0.125), (at + k) * step, step * 0.45, note(n), note(n), 0.055, 2.0); } }
        for (k, n) in lead[bar].into_iter().enumerate() {
            if n == 0 { continue; }
            let long = (k + 1..8).take_while(|j| lead[bar][*j] == 0).count() as f32 + 1.0; let (n, on) = (n as f32, (at + k as f32) * step);
            t.beep(Square(0.25), on, step * long.min(3.0) * 0.95, note(n - 0.3), note(n), 0.15, 1.6);
            t.beep(Square(0.5), on + step * 0.75, step * long.min(2.0) * 0.6, note(n), note(n), 0.035, 2.0); // a little echo
        }
        for k in 0..8 {
            t.beep(Noise, (at + k as f32) * step, 0.03, 14000.0, 14000.0, if k % 2 == 0 { 0.09 } else { 0.05 }, 3.0);
            if k % 4 == 0 || (k == 3 && bar % 2 == 1) { t.beep(Triangle, (at + k as f32) * step, 0.13, 150.0, 45.0, 0.6, 2.0); }
            if k % 4 == 2 || (bar % 4 == 3 && k > 4) { t.beep(Noise, (at + k as f32) * step, 0.12, 6500.0, 2500.0, 0.2, 4.0); }
        }
    }
}

#[derive(Default)] pub struct Chip { clips: Vec<Sound>, loops: [(f32, f32); 2], pub sfx: f32, pub music: f32, awake: bool }
impl Chip {
    /// Makes one sound per frame, so the page never freezes while they cook.
    pub async fn load(&mut self) { for n in NAMES { if let Ok(s) = load_sound_from_bytes(&make(n).wav(n == "crowd" || n == "song")).await { self.clips.push(s); } } }
    pub fn play(&self, name: &str, loud: f32) { if self.sfx > 0.0 { if let Some(s) = NAMES.iter().position(|n| *n == name).and_then(|i| self.clips.get(i)) { play_sound(s, PlaySoundParams { looped: false, volume: loud.min(1.0) * self.sfx }); } } }
    pub fn crowd(&mut self, loud: f32) { self.loops[0].1 = loud; }
    pub fn song(&mut self, loud: f32) { self.loops[1].1 = loud; }
    /// The two loops start on the first touch (browsers insist) and slide to their volume.
    pub fn update(&mut self, dt: f32, touched: bool) {
        if self.clips.len() < NAMES.len() { return; }
        if touched && !self.awake { self.awake = true; for s in &self.clips[20..] { play_sound(s, PlaySoundParams { looped: true, volume: 0.0 }); } }
        if !self.awake { return; }
        for i in 0..2 {
            let want = self.loops[i].1 * if i == 0 { self.sfx * 0.5 } else { self.music * 0.6 };
            if (want - self.loops[i].0).abs() < 0.004 { continue; }
            self.loops[i].0 += (want - self.loops[i].0) * (dt * 4.0).min(1.0); set_sound_volume(&self.clips[20 + i], self.loops[i].0);
        }
    }
}
#[test] fn every_sound_is_loud_enough_and_not_broken() {
    for n in NAMES { let t = make(n); let top = t.s.iter().fold(0.0f32, |m, v| m.max(v.abs())); assert!(top > 0.05 && top < 4.0, "{n} peaks at {top}"); assert_eq!(t.wav(false).len(), t.s.len() * 2 + 44); }
}
