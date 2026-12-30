//! A sheet of see-through pixels for words, rings and panels. It sits on top of the 3D picture, pixel for pixel.
use macroquad::math::Vec3;

pub type Ink = u32;
pub const CLEAR: Ink = 0;
pub const fn rgb(c: u32) -> Ink { 0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >> 16 }
pub fn ink(c: Vec3) -> Ink { let f = |v: f32| (v.clamp(0.0, 1.0) * 255.0) as u32; rgb(f(c.x) << 16 | f(c.y) << 8 | f(c.z)) }
pub const DARK: Ink = rgb(0x140f1f);
pub const NIGHT: Ink = rgb(0x241a35);
pub const CREAM: Ink = rgb(0xfff6dc);
pub const GOLD: Ink = rgb(0xffd257);
pub const RED: Ink = rgb(0xb93232);
pub const GREEN: Ink = rgb(0x4c8a47);
pub const BLUE: Ink = rgb(0x22456b);
pub const GREY: Ink = rgb(0x5f5f72);
pub const PALE: Ink = rgb(0xbdb9b6);

#[derive(Clone, Copy)] pub struct Letter { x: usize, y: usize, wide: i32 }
pub struct Font { sheet: Vec<bool>, across: usize, letters: Vec<[Option<Letter>; 3]> }
#[derive(Clone, Copy, PartialEq)] pub enum Size { S, M, L }
impl Size { fn cap(self) -> i32 { [10, 15, 25][self as usize] } fn high(self) -> i32 { [15, 22, 37][self as usize] } fn drop(self) -> i32 { let c = self.cap(); c + c / 5 } }
impl Font {
    pub fn new(rgba: &[u8], across: usize) -> Font {
        let mut letters = vec![[None; 3]; 0x100];
        for line in include_str!("../assets/font.txt").lines() {
            let n: Vec<usize> = line.split(' ').map(|v| v.parse().unwrap_or(0)).collect();
            if n[1] < 0x100 { letters[n[1]][match n[0] { 10 => 0, 15 => 1, _ => 2 }] = Some(Letter { x: n[2], y: n[3], wide: n[4] as i32 }); }
        }
        Font { sheet: rgba.chunks(4).map(|p| p[0] > 127).collect(), across, letters }
    }
    pub fn width(&self, text: &str, size: Size) -> i32 { text.chars().map(|c| self.get(c, size).map_or(0, |l| l.wide)).sum() }
    fn get(&self, c: char, size: Size) -> Option<Letter> { self.letters.get(c as usize).and_then(|l| l[size as usize]) }
    /// Calls f with every solid pixel of the words. x starts at 0 and y at the top of the capitals.
    pub fn each(&self, text: &str, size: Size, mut f: impl FnMut(i32, i32)) {
        let mut x0 = 0;
        for c in text.chars() {
            let Some(l) = self.get(c, size) else { continue };
            if c != ' ' { for y in 0..size.high() { for x in 0..l.wide { if self.sheet[(l.y + y as usize) * self.across + l.x + x as usize] { f(x0 + x, y - size.drop() + size.cap()); } } } }
            x0 += l.wide;
        }
    }
}

pub struct Canvas { pub w: i32, pub h: i32, px: Vec<Ink>, pub font: Font }
impl Canvas {
    pub fn new(font: Font) -> Canvas { Canvas { w: 0, h: 0, px: vec![], font } }
    pub fn start(&mut self, w: usize, h: usize) { (self.w, self.h) = (w as i32, h as i32); self.px.clear(); self.px.resize(w * h, CLEAR); }
    // Plain numbers, read as the red, green, blue and see-through bytes the graphics chip wants.
    pub fn bytes(&self) -> &[u8] { unsafe { std::slice::from_raw_parts(self.px.as_ptr() as *const u8, self.px.len() * 4) } }
    pub fn dot(&mut self, x: i32, y: i32, c: Ink) { if x >= 0 && y >= 0 && x < self.w && y < self.h { self.px[(y * self.w + x) as usize] = c; } }
    pub fn rect(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink) { for j in y.max(0)..(y + h).min(self.h) { for i in x.max(0)..(x + w).min(self.w) { self.px[(j * self.w + i) as usize] = c; } } }
    /// Every other pixel, so the picture shows through.
    pub fn mesh(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink) { for j in y.max(0)..(y + h).min(self.h) { for i in x.max(0)..(x + w).min(self.w) { if (i + j) % 2 == 0 { self.px[(j * self.w + i) as usize] = c; } } } }
    /// A see-through tint. `a` is 0 to 255.
    pub fn tint(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink, a: u32) { self.rect(x, y, w, h, c & 0xffffff | a << 24); }
    pub fn line(&mut self, a: (f32, f32), b: (f32, f32), c: Ink) { let n = (b.0 - a.0).abs().max((b.1 - a.1).abs()).ceil().clamp(1.0, 900.0); for i in 0..=n as i32 { let t = i as f32 / n; self.dot((a.0 + (b.0 - a.0) * t).round() as i32, (a.1 + (b.1 - a.1) * t).round() as i32, c); } }
    pub fn ring(&mut self, x: f32, y: f32, rx: f32, ry: f32, thick: f32, c: Ink) {
        let (ox, oy) = (rx + thick * 0.5, ry + thick * 0.5); let (ix, iy) = ((rx - thick * 0.5).max(0.0), (ry - thick * 0.5).max(0.0));
        for j in ((y - oy) as i32 - 1).max(0)..=((y + oy) as i32 + 1).min(self.h - 1) { for i in ((x - ox) as i32 - 1).max(0)..=((x + ox) as i32 + 1).min(self.w - 1) {
            let (dx, dy) = (i as f32 + 0.5 - x, j as f32 + 0.5 - y);
            if (dx / ox).powi(2) + (dy / oy).powi(2) <= 1.0 && (ix <= 0.0 || iy <= 0.0 || (dx / ix).powi(2) + (dy / iy).powi(2) >= 1.0) { self.dot(i, j, c); }
        } }
    }
    pub fn disc(&mut self, x: f32, y: f32, r: f32, c: Ink) { self.ring(x, y, r * 0.5, r * 0.5, r, c); }
    pub fn text(&mut self, text: &str, x: i32, y: i32, size: Size, c: Ink) { let mut spots = vec![]; self.font.each(text, size, |i, j| spots.push((i, j))); for (i, j) in spots { self.dot(x + i, y + j, c); } }
    /// Words with an outline, blown up `k` times. x is the middle.
    pub fn big(&mut self, text: &str, x: i32, y: i32, size: Size, k: i32, c: Ink, edge: Ink) {
        let left = x - self.font.width(text, size) * k / 2; let mut spots = vec![];
        self.font.each(text, size, |i, j| spots.push((i, j)));
        for (i, j) in &spots { self.rect(left + i * k - k, y + j * k - k, k * 3, k * 3 + k, edge); }
        for (i, j) in &spots { self.rect(left + i * k, y + j * k, k, k, c); }
    }
    pub fn mid(&mut self, text: &str, x: i32, y: i32, size: Size, c: Ink) { let w = self.font.width(text, size); self.text(text, x - w / 2, y, size, c); }
    pub fn end(&mut self, text: &str, x: i32, y: i32, size: Size, c: Ink) { let w = self.font.width(text, size); self.text(text, x - w, y, size, c); }
    /// A chunky box with a light top edge and a dark lip.
    pub fn plate(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink) {
        self.rect(x + 1, y, w - 2, h, DARK); self.rect(x, y + 1, w, h - 2, DARK);
        self.rect(x + 1, y + 1, w - 2, h - 4, c);
        self.tint(x + 1, y + 1, w - 2, 1, CREAM, 110);
        let lip = mix(c, DARK, 0.45); self.rect(x + 1, y + h - 4, w - 2, 3, lip); let hi = mix(c, CREAM, 0.35); self.rect(x + 2, y + 1, w - 4, 1, hi);
    }
    pub fn sprite(&mut self, s: &Sprite, x: i32, y: i32) { for j in 0..s.h { for i in 0..s.w { let c = s.px[(j * s.w + i) as usize]; if c >> 24 > 127 { self.dot(x + i, y + j, c | 0xff000000); } } } }
}
pub fn mix(a: Ink, b: Ink, t: f32) -> Ink { let f = |s: u32| { let (x, y) = ((a >> s & 255) as f32, (b >> s & 255) as f32); ((x + (y - x) * t) as u32) << s }; 0xff000000 | f(0) | f(8) | f(16) }
pub struct Sprite { pub w: i32, pub h: i32, px: Vec<Ink> }
impl Sprite {
    pub fn cut(rgba: &[u8], across: usize, x: usize, w: usize, h: usize) -> Sprite { Sprite { w: w as i32, h: h as i32, px: (0..h).flat_map(|j| (0..w).map(move |i| (j * across + x + i) * 4)).map(|k| u32::from_le_bytes([rgba[k], rgba[k + 1], rgba[k + 2], rgba[k + 3]])).collect() } }
}
