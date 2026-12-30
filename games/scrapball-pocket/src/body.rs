//! The people: chunky toys built from sausages, balls and boxes, posed every frame.
//! A pose says where the hips, hands and feet go. The elbows and knees work themselves out.
use crate::gfx::{hex, List, Shape};
use crate::poses::*;
use macroquad::math::{vec3, Quat, Vec3};

pub const TALL: f32 = 1.12;
const HIP: usize = 0; const HIPS: usize = 3; const CHEST: usize = 6; const HEAD: usize = 9; const RH: usize = 12; const LH: usize = 15; const RF: usize = 18; const LF: usize = 21; const RT: usize = 24; const LT: usize = 26; const GRIP: usize = 28; const BAT: usize = 31;
const ARM: f32 = 0.98;
const LEG: f32 = 1.32;

#[derive(Clone, Copy, PartialEq)] pub enum Role { Field, Catch, Bat, Ump }
#[derive(Clone, Copy)] pub struct Kit { pub main: Vec3, pub shirt: Vec3, pub pants: Vec3, pub sleeve: Vec3, pub sock: Vec3, pub dark: Vec3, pub mark: Vec3 }
/// Home wears cream with club colours, the visitors wear their colour.
pub fn kit(color: Vec3, home: bool) -> Kit {
    let (dark, cream) = (color * 0.5, vec3(1.0, 0.95, 0.83));
    if home { Kit { main: color, shirt: cream, pants: cream * 0.96, sleeve: color, sock: color, dark, mark: color } } else { Kit { main: color, shirt: color, pants: vec3(0.76, 0.74, 0.74), sleeve: cream, sock: dark, dark, mark: cream } }
}
/// The club colours, turned up for a sunset.
pub fn vivid(c: &str) -> Vec3 { let v = hex(c); let mid = (v.x + v.y + v.z) / 3.0; ((v - mid) * 1.45 + mid * 1.18).clamp(Vec3::splat(0.08), Vec3::splat(0.96)) }
const UMP: Kit = Kit { main: Vec3::new(0.14, 0.12, 0.2), shirt: Vec3::new(0.2, 0.22, 0.32), pants: Vec3::new(0.34, 0.34, 0.42), sleeve: Vec3::new(0.2, 0.22, 0.32), sock: Vec3::new(0.12, 0.1, 0.16), dark: Vec3::new(0.12, 0.1, 0.16), mark: Vec3::new(0.7, 0.7, 0.7) };

#[derive(Clone)] pub struct Look { skin: Vec3, hair: Vec3, beard: bool, stache: bool, long: bool, wide: f32, brow: f32, leather: Vec3, wood: Vec3 }
#[derive(Clone)] pub struct Person {
    pub name: String, pub number: u32, pub kit: Kit, pub role: Role, pub left: bool, look: Look, pub at: Vec3, pub turn: f32, pub face: f32, pub pose: Pose, pub base: &'static str,
    clip: Option<(usize, f32, f32)>, from: Pose, pub stride: f32, pub speed: f32, pub lift: f32, pub size: f32, seed: f32, pub watch: Option<Vec3>, head: Quat, pub bat: bool, pub ghost: f32, pub hand_r: Vec3, pub hand_l: Vec3,
}
fn index(name: &str) -> usize { NAMES.iter().position(|n| *n == name).unwrap_or(0) }
fn v(q: &Pose, i: usize) -> Vec3 { vec3(q[i], q[i + 1], q[i + 2]) }
fn spin(a: Vec3) -> Quat { Quat::from_rotation_y(a.y) * Quat::from_rotation_x(a.x) * Quat::from_rotation_z(a.z) }
pub fn wrap(a: f32) -> f32 { a.sin().atan2(a.cos()) }
/// Two-part arms and legs: where the middle joint goes, and how far the end can really reach.
fn joint(a: Vec3, to: Vec3, len: f32, bend: Vec3) -> (Vec3, Vec3) {
    let d = to - a; let reach = d.length().min(len * 1.996).max(0.05); let d = d.normalize_or(Vec3::NEG_Y);
    let out = (bend - d * bend.dot(d)).normalize_or(Vec3::Z);
    (a + d * reach * 0.5 + out * (len * len - reach * reach * 0.25).max(0.0).sqrt(), a + d * reach)
}

impl Person {
    pub fn new(name: &str, number: u32, kit: Option<Kit>, role: Role, left: bool, power: f32) -> Person {
        let h = name.bytes().fold(2166136261u32, |h, b| (h ^ b as u32).wrapping_mul(16777619)); let h = h ^ h >> 13;
        let pick = |list: &str, n: u32| hex(list.split(' ').nth((h >> n) as usize % list.split(' ').count()).unwrap());
        let look = Look {
            skin: pick("f2c69c dba273 b97a4e 8a5436 6e4028", 2), hair: pick("241a35 3a2030 6e3c31 bd7548 8e8d99 e7a522", 7), beard: (h >> 11) % 3 == 0, stache: (h >> 13) % 3 == 0, long: (h >> 17) % 3 == 0,
            wide: 0.9 + 0.32 * power, brow: ((h >> 19) % 5) as f32 * 0.07 - 0.05, leather: pick("8a4b22 a2622c 6d3517", 5), wood: pick("dc9a5e bd7548 3a2749 efbf85", 9),
        };
        let mut p = Person { name: name.into(), number, kit: kit.unwrap_or(UMP), role, left, look, at: Vec3::ZERO, turn: 0.0, face: 0.0, pose: [0.0; SIZE], base: "idle", clip: None, from: [0.0; SIZE], stride: 0.0, speed: 0.0, lift: 0.0, size: 1.0, seed: (h % 1000) as f32 / 100.0, watch: None, head: Quat::IDENTITY, bat: role == Role::Bat, ghost: 0.0, hand_r: Vec3::ZERO, hand_l: Vec3::ZERO };
        p.snap();
        p
    }
    fn poses(&self) -> &'static [Pose; NAMES.len()] { if self.left { &LEFT } else { &RIGHT } }
    // Field feet in, world out: y on the field is -z in the world.
    pub fn place(&mut self, x: f32, y: f32) { self.at = vec3(x, self.at.y, -y); }
    pub fn facing(&mut self, x: f32, y: f32) { self.face = (x - self.at.x).atan2(-y - self.at.z); }
    pub fn snap(&mut self) { self.turn = self.face; self.pose = self.poses()[index(self.base)]; self.clip = None; self.speed = 0.0; self.lift = 0.0; }
    pub fn play(&mut self, name: &str, rate: f32, then: &'static str) { self.clip = CLIPS.iter().position(|c| c.0 == name).map(|i| (i, 0.0, rate)); self.from = self.pose; if !then.is_empty() { self.base = then; } }
    /// Starts a move part of the way through, for when the body is already there.
    pub fn play_from(&mut self, name: &str, at: f32, rate: f32, then: &'static str) { self.play(name, rate, then); if let Some(c) = &mut self.clip { c.1 = at; } }
    pub fn busy(&self) -> bool { self.clip.is_some() }
    pub fn stop(&mut self) { self.clip = None; }
    /// Runs to a place on the field. Steps come from distance covered, so feet do not skate.
    pub fn run(&mut self, x: f32, y: f32, dt: f32) {
        let d = vec3(x - self.at.x, 0.0, -y - self.at.z); let far = d.length();
        self.at.x = x; self.at.z = -y;
        self.speed += ((far / dt.max(1e-3)).min(32.0) - self.speed) * (dt * 12.0).min(1.0);
        self.stride += far / (TALL * 1.75);
        if far > 0.02 { self.face = d.x.atan2(d.z); }
    }
    pub fn update(&mut self, dt: f32, time: f32) {
        let poses = self.poses();
        self.turn += wrap(self.face - self.turn) * (dt * 11.0).min(1.0);
        if let Some((n, t, rate)) = self.clip {
            let (keys, t) = (CLIPS[n].1, t + dt * rate);
            match keys.iter().position(|k| k.0 > t) {
                None => self.clip = None,
                Some(i) => {
                    let (a, t0) = if i == 0 { (&self.from, 0.0) } else { (&poses[keys[i - 1].1], keys[i - 1].0) };
                    let (b, k) = (&poses[keys[i].1], (t - t0) / (keys[i].0 - t0)); let e = if i == 0 { k * k * (3.0 - 2.0 * k) } else { k };
                    let mut now = [0.0; SIZE]; for n in 0..SIZE { now[n] = a[n] + (b[n] - a[n]) * e; }
                    self.pose = now;
                    self.clip = Some((n, t, rate));
                }
            }
        }
        if self.clip.is_none() {
            let mut goal = poses[index(self.base)];
            if self.speed > 1.2 && self.base != "slide" { self.run_pose(&mut goal); } else {
                // Nobody stands perfectly still.
                let (b, sway) = ((time * 2.1 + self.seed).sin(), (time * 0.8 + self.seed * 3.0).sin());
                goal[HIP + 1] += b * 0.05; goal[HIP] += sway * 0.07; goal[RH + 1] += b * 0.07; goal[LH + 1] += b * 0.07;
                if self.base == "stance" { let w = ((time * 5.0 + self.seed).sin() + 1.0) * 0.4; let q = &poses[index("waggle")]; for n in 0..SIZE { goal[n] += (q[n] - goal[n]) * w; } }
                if self.base == "cheer" { let hop = (time * 7.0 + self.seed).sin().max(0.0); self.lift = hop * 0.7; } else { self.lift = 0.0; }
            }
            let k = 1.0 - (-dt * 11.0).exp();
            for n in 0..SIZE { self.pose[n] += (goal[n] - self.pose[n]) * k; }
        }
        self.speed *= (-dt * 6.0).exp();
        let q = &self.pose;
        let mut want = Quat::from_rotation_y(q[HEAD + 1]) * Quat::from_rotation_x(q[HEAD]);
        if let Some(w) = self.watch {
            let d = (w - self.at) / TALL - vec3(0.0, 5.0, 0.0); let mid = q[CHEST + 1];
            let yaw = mid + wrap(d.x.atan2(d.z) - self.turn - mid).clamp(-1.35, 1.35);
            want = Quat::from_rotation_y(yaw) * Quat::from_rotation_x((-d.y.atan2(d.x.hypot(d.z))).clamp(-0.6, 0.5));
        }
        self.head = self.head.slerp(want, 0.35);
    }
    fn run_pose(&self, q: &mut Pose) {
        let (f, k) = (self.stride, (self.speed / 9.0).min(1.0)); let big = 0.75 + 0.6 * k;
        let leg = |a: f32| (a.cos().max(0.0) * 1.2 * big, a.sin() * 1.4 * big);
        let ((ry, rz), (ly, lz)) = (leg(f), leg(f + std::f32::consts::PI));
        let mut set = |i: usize, p: [f32; 3]| q[i..i + 3].copy_from_slice(&p);
        set(HIP, [0.0, 2.42 + f.cos().abs() * 0.22, 0.0]); set(HIPS, [0.2 * k, f.sin() * -0.22, 0.0]); set(CHEST, [0.16 + 0.26 * k, f.sin() * 0.32, 0.0]); set(HEAD, [0.0; 3]);
        set(RF, [-0.26, ry, rz]); set(LF, [0.26, ly, lz]);
        set(RH, [-0.8, 3.35 - f.sin() * 0.55, 0.45 - f.sin() * 0.95]); set(LH, [0.8, 3.35 + f.sin() * 0.55, 0.45 + f.sin() * 0.95]);
        q[RT + 1] = (-f.sin()).max(0.0) * 0.9; q[LT + 1] = f.sin().max(0.0) * 0.9;
    }

    /// Adds this person to the picture. `slot` orders the inked edges: nearer people get bigger numbers. `fine` adds faces and numbers.
    pub fn draw(&mut self, l: &mut List, slot: usize, fine: bool) { let tall = TALL * self.size;
        let (q, k, look, w) = (&self.pose, &self.kit, &self.look, self.look.wide);
        let (root, base) = (Quat::from_rotation_y(self.turn), self.at);
        let out = |p: Vec3| base + root * p * tall; let dir = |p: Vec3| root * p * tall;
        let tag = |part: usize| ((slot * 8 + part) as f32).min(247.0) + self.ghost;
        let lift = vec3(0.0, self.lift, 0.0);
        let (hip, hips, chest) = (v(q, HIP) + lift, spin(v(q, HIPS)), spin(v(q, CHEST)));
        let neck = hip + chest * vec3(0.0, 1.62, 0.0);
        let sausage = |l: &mut List, a: Vec3, b: Vec3, r: f32, c: Vec3, part: usize| l.tube(out(a), out(b), r * tall, c, tag(part));
        let slab = |l: &mut List, shape: Shape, at: Vec3, turn: Quat, half: Vec3, c: Vec3, part: usize| l.put(shape, out(at), dir(turn * Vec3::X) * half.x, dir(turn * Vec3::Y) * half.y, dir(turn * Vec3::Z) * half.z, c, tag(part));

        // legs
        let mut feet = [Vec3::ZERO; 2];
        for (i, side) in [-1.0f32, 1.0].into_iter().enumerate() {
            let (foot, toe) = if i == 0 { (RF, RT) } else { (LF, LT) };
            let (knee, ankle) = joint(hip + hips * vec3(side * 0.36 * w, 0.0, 0.0), v(q, foot) + lift + vec3(0.0, 0.32, 0.0), LEG * 0.98, hips * vec3(side * 0.3, 0.1, 1.0));
            sausage(l, hip + hips * vec3(side * 0.34 * w, -0.05, 0.0), knee, 0.36 * w, k.pants, 1);
            sausage(l, knee, ankle.lerp(knee, 0.25), 0.29, k.sock, 1);
            let t = Quat::from_rotation_y(q[toe]) * Quat::from_rotation_x(q[toe + 1]);
            sausage(l, ankle + t * vec3(0.0, -0.12, -0.12), ankle + t * vec3(0.0, -0.14, 0.42), 0.24, vec3(0.13, 0.1, 0.17), 1);
            if fine { slab(l, Shape::Cube, ankle + t * vec3(0.0, -0.34, 0.16), t, vec3(0.2, 0.05, 0.48), vec3(0.97, 0.93, 0.85), 1); }
            feet[i] = ankle;
        }
        // body: hips, shirt, belt
        slab(l, Shape::Ball, hip + hips * vec3(0.0, 0.04, 0.0), hips, vec3(0.74 * w, 0.5, 0.58 * w), k.pants, 2);
        let mid = hip + chest * vec3(0.0, 0.92, 0.0);
        slab(l, Shape::Ball, mid, chest, vec3(0.88 * w, 1.02, 0.68 * w), k.shirt, 2);
        slab(l, Shape::Ball, hip + chest * vec3(0.0, 1.34, 0.0), chest, vec3(0.9 * w.min(1.08), 0.46, 0.54), k.shirt, 2);
        slab(l, Shape::Can, hip + hips.slerp(chest, 0.5) * vec3(0.0, 0.24, 0.0), hips.slerp(chest, 0.5), vec3(0.8 * w, 0.09, 0.63 * w), k.dark, 2);
        if fine {
            let front = |y: f32, x: f32| { let e = ((y - 0.92) / 1.02f32).powi(2) + (x / (0.88 * w)).powi(2); 0.68 * w * (1.0 - e).max(0.02).sqrt() + 0.02 };
            // buttons, a stripe, and a number made of little squares
            for n in 0..5 { let y = 0.4 + n as f32 * 0.24; slab(l, Shape::Cube, hip + chest * vec3(0.0, y, front(y, 0.0)), chest, vec3(0.05, 0.05, 0.02), k.dark, 2); }
            if self.role != Role::Catch { for n in -3i32..=3 { if n != 0 { let x = n as f32 * 0.17; let y = 1.0; slab(l, Shape::Cube, hip + chest * vec3(x, y + (n as f32).abs() * 0.01, front(y, x)), chest, vec3(0.07, 0.09 + (n.abs() % 2) as f32 * 0.05, 0.03), k.mark, 2); } } }
            const DIGITS: [u16; 10] = [0o75557, 0o26227, 0o71747, 0o71717, 0o55711, 0o74717, 0o74757, 0o71122, 0o75757, 0o75717];
            let digits: Vec<u32> = if self.number > 9 { vec![self.number / 10, self.number % 10] } else { vec![self.number] };
            for (d, digit) in digits.iter().enumerate() { for row in 0..5 { for col in 0..3 {
                if DIGITS[*digit as usize] >> (12 - row * 3) >> (2 - col) & 1 == 0 { continue; }
                let x = ((digits.len() as f32 - 1.0) * 0.25 - d as f32 * 0.5) + 0.13 - col as f32 * 0.13; let y = 1.3 - row as f32 * 0.14;
                slab(l, Shape::Cube, hip + chest * vec3(x, y, -front(y, x) - 0.01), chest, vec3(0.068, 0.072, 0.03), k.mark, 2);
            } } }
        }
        if self.role == Role::Catch || self.role == Role::Ump { slab(l, Shape::Ball, mid + chest * vec3(0.0, 0.02, 0.18), chest, vec3(0.8 * w, 0.88, 0.62 * w), k.dark, 2); for s in feet { sausage(l, s + vec3(0.0, 0.2, 0.18), s + vec3(0.0, 0.85, 0.2), 0.26, k.dark, 1); } }

        // arms
        let (grip, aim) = (v(q, GRIP) + lift, v(q, BAT).normalize_or(Vec3::Y));
        for (i, side) in [-1.0f32, 1.0].into_iter().enumerate() {
            let shoulder = hip + chest * vec3(side * 0.82 * w.min(1.1), 1.36, 0.0);
            let mut to = v(q, if i == 0 { RH } else { LH }) + lift;
            if self.bat { to = grip + if (i == 0) != self.left { aim * 0.4 } else { Vec3::ZERO }; }
            let (elbow, hand) = joint(shoulder, to, ARM * 1.02, chest * vec3(side * 0.75, -0.75, -0.55));
            let part = if side > 0.0 { 3 } else { 4 };
            sausage(l, shoulder, elbow.lerp(shoulder, 0.15), 0.3, k.sleeve, part);
            sausage(l, elbow, hand, 0.2, look.skin, part);
            let gloved = !self.bat && self.role != Role::Bat && self.role != Role::Ump && (i == 1) != self.left;
            if gloved {
                let t = chest; slab(l, Shape::Ball, hand + vec3(0.0, 0.1, 0.05), t, vec3(0.42, 0.5, 0.26), look.leather, 7);
                if fine { for f in -1..=1 { sausage(l, hand + t * vec3(f as f32 * 0.24, 0.3, 0.05), hand + t * vec3(f as f32 * 0.3, 0.66, 0.02), 0.14, look.leather, 7); } }
            } else { let c = if self.role == Role::Bat { vec3(0.95, 0.9, 0.82) } else { look.skin }; l.ball(out(hand), 0.26 * tall, c, tag(part)); }
            let world = out(hand); if i == 0 { self.hand_r = world; } else { self.hand_l = world; }
        }
        if self.bat {
            let at = |d: f32| grip + aim * d;
            sausage(l, at(-0.3), at(-0.26), 0.13, look.wood * 0.7, 6);
            sausage(l, at(-0.25), at(1.0), 0.075, look.wood, 6); sausage(l, at(1.0), at(1.7), 0.13, look.wood, 6); sausage(l, at(1.6), at(2.7), 0.19, look.wood, 6);
        }

        // head: big, because this is a small screen
        let h = self.head; let c = neck + h * vec3(0.0, 0.72, 0.04); let r = 0.9;
        slab(l, Shape::Ball, c, h, vec3(r * 0.94, r, r * 0.92), look.skin, 5);
        slab(l, Shape::Ball, c + h * vec3(0.0, -0.05, -0.16), h, vec3(r * 0.93, r * 0.95, r * 0.86), look.hair, 5);
        if look.long { slab(l, Shape::Ball, c + h * vec3(0.0, -0.5, -0.4), h, vec3(0.62, 0.62, 0.42), look.hair, 5); }
        if look.beard { slab(l, Shape::Ball, c + h * vec3(0.0, -0.36, 0.13), h, vec3(r * 0.86, 0.58, r * 0.88), look.hair, 5); }
        for side in [-1.0, 1.0] { slab(l, Shape::Ball, c + h * vec3(side * 0.88, -0.1, 0.0), h, vec3(0.16, 0.22, 0.16), look.skin * 0.92, 5); }
        if fine && self.role != Role::Catch && self.role != Role::Ump {
            for side in [-1.0f32, 1.0] {
                slab(l, Shape::Ball, c + h * vec3(side * 0.33, 0.04, 0.78), h, vec3(0.2, 0.24, 0.13), vec3(1.0, 0.98, 0.93), 5);
                slab(l, Shape::Ball, c + h * vec3(side * 0.3, 0.02, 0.89), h, vec3(0.1, 0.16, 0.06), vec3(0.08, 0.05, 0.12), 5);
                slab(l, Shape::Cube, c + h * vec3(side * 0.34, 0.27, 0.84), h * Quat::from_rotation_z(side * (0.28 + look.brow)), vec3(0.24, 0.065, 0.07), look.hair * 0.7, 5);
                slab(l, Shape::Cube, c + h * vec3(side * 0.4, -0.22, 0.79), h * Quat::from_rotation_y(side * 0.4), vec3(0.17, 0.05, 0.03), vec3(0.1, 0.07, 0.13), 5);
            }
            slab(l, Shape::Ball, c + h * vec3(0.0, -0.14, 0.93), h, vec3(0.17, 0.15, 0.17), look.skin * vec3(1.0, 0.86, 0.84), 5);
            if look.stache { slab(l, Shape::Ball, c + h * vec3(0.0, -0.33, 0.86), h, vec3(0.38, 0.1, 0.14), look.hair * 0.85, 5); }
            slab(l, Shape::Cube, c + h * vec3(0.05, -0.5, if look.beard { 0.92 } else { 0.76 }), h, vec3(0.2, 0.045, 0.06), vec3(0.3, 0.1, 0.12), 5);
        } else if fine {
            for n in -2..=2 { let x = n as f32 * 0.24; sausage(l, c + h * vec3(x, 0.4, 0.86 - x.abs() * 0.3), c + h * vec3(x * 0.8, -0.62, 0.84 - x.abs() * 0.3), 0.05, vec3(0.2, 0.17, 0.26), 6); }
            for y in [0.3, -0.05, -0.4] { sausage(l, c + h * vec3(-0.6, y, 0.72), c + h * vec3(0.6, y, 0.72), 0.05, vec3(0.2, 0.17, 0.26), 6); }
        }
        // cap or helmet
        let hard = self.role == Role::Bat; let cap = if self.role == Role::Ump { k.dark } else { k.main };
        slab(l, Shape::Ball, c + h * vec3(0.0, 0.2, -0.05), h, vec3(r * 1.03, r * 0.88, r * 1.02), cap, 6);
        let bill = h * Quat::from_rotation_x(0.12);
        slab(l, Shape::Can, c + h * vec3(0.0, 0.33, 0.72), bill, vec3(0.68, 0.055, 0.6), if self.role == Role::Ump { k.dark } else { k.dark.lerp(k.main, 0.35) }, 6);
        if hard { for side in [-1.0, 1.0] { slab(l, Shape::Ball, c + h * vec3(side * 0.78, -0.06, -0.06), h, vec3(0.22, 0.42, 0.42), cap, 6); } }
        else { l.ball(out(c + h * vec3(0.0, 1.08, -0.05)), 0.1 * tall, k.dark, tag(6)); if fine { slab(l, Shape::Ball, c + h * vec3(0.0, 0.62, 0.72), h, vec3(0.24, 0.22, 0.1), vec3(1.0, 0.85, 0.4), 6); } }
    }
}
