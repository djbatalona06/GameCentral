//! The ballpark: a diamond in a desert junkyard. Built once from simple shapes, then never touched again.
use crate::canvas::{Font, Size};
use crate::gfx::{hex, List, Shape, CROWD, GLOW};
use crate::rules::Rng;
use macroquad::math::{vec3, Quat, Vec3};

fn wall(a: f32) -> f32 { 300.0 + 50.0 * (2.0 * a).cos().max(0.0) }
/// Words built from flat squares in the world. `x` runs along the sign, and each font pixel is `k` feet.
pub fn sign(l: &mut List, font: &Font, text: &str, mid: Vec3, x: Vec3, size: Size, k: f32, color: Vec3) {
    let (w, n) = (font.width(text, size) as f32, x.cross(Vec3::Y));
    font.each(text, size, |i, j| l.put(Shape::Card, mid + x * (i as f32 + 0.5 - w * 0.5) * k - Vec3::Y * j as f32 * k, x * k * 0.52, Vec3::Y * k * 0.52, n, color, GLOW));
}
fn car(l: &mut List, r: &mut Rng, at: Vec3, turn: f32) {
    let c = hex(["b93232", "2f6c8c", "e7a522", "bdb9b6", "4a9aa8", "96543a", "7ba848", "e5533b"][r.pick(8)]) * r.between(0.75, 1.0) as f32;
    let q = Quat::from_rotation_y(turn); let dark = vec3(0.14, 0.11, 0.2);
    l.block(at + Vec3::Y * 2.1, vec3(7.6, 1.3, 3.0), turn, c, 0.0);
    l.block(at + q * vec3(-0.8, 0.0, 0.0) + Vec3::Y * 4.3, vec3(3.7, 1.1, 2.6), turn, c * 0.9, 0.0);
    l.block(at + q * vec3(-0.8, 0.0, 0.0) + Vec3::Y * 4.3, vec3(3.1, 0.75, 2.75), turn, dark, 0.0);
    for (x, z) in [(-4.6, 2.9), (4.6, 2.9), (-4.6, -2.9), (4.6, -2.9)] { l.ball(at + q * vec3(x, 0.0, z) + Vec3::Y * 1.2, 1.25, dark, 0.0); }
}

pub fn build(font: &Font) -> List {
    let (mut l, mut r) = (List::default(), Rng(1974));
    let wood = hex("6e3c31"); let tin = hex("8e8d99"); let ink = hex("241a35");
    // the fence, with one shop's sign after another
    let ads = [("HOT PIE 25", "b93232", "fff6dc"), ("DOTS DINER", "fdeaa8", "7d1f2e"), ("WE BUY CARS", "22456b", "ffd257"), ("USED TEETH", "e7a522", "241a35"), ("BAIT & TAXES", "2f6b47", "fdeaa8"), ("FREE ADVICE", "7d1f2e", "fbd07a"), ("LOUS MUFFLERS", "4a9aa8", "140f1f"), ("GRAVEL", "4b3a86", "ffd257"), ("NAPS 5 CENTS", "fff6dc", "22456b"), ("HIT ME", "e5533b", "fff6dc"), ("BOILER ICE", "2f6c8c", "fff6dc")];
    let steps = 63;
    for i in 0..steps {
        let (a0, a1) = (-0.785 + 1.57 * i as f32 / steps as f32, -0.785 + 1.57 * (i + 1) as f32 / steps as f32); 
        let p = |a: f32| vec3(a.sin() * wall(a), 0.0, -a.cos() * wall(a)); let (b, c) = (p(a0), p(a1)); let (mid, d) = ((b + c) * 0.5, c - b);
        let (turn, half) = ((-d.z).atan2(d.x), d.length() * 0.52); let (_, back, _) = ads[i / 9 % ads.len()];
        l.block(mid + Vec3::Y * 5.5, vec3(half, 5.5, 0.6), turn, hex(back), 0.0);
        l.block(mid + Vec3::Y * 11.2, vec3(half, 0.45, 0.9), turn, hex("ffd257"), 0.0);
        if i % 9 == 0 { l.cube(b + Vec3::Y * 7.0, vec3(0.8, 7.0, 0.8), wood, 0.0); }
        if i % 9 == 4 { let (t, _, front) = ads[i / 9 % ads.len()]; let inn = -vec3(((a0 + a1) * 0.5).sin(), 0.0, -((a0 + a1) * 0.5).cos()); let along = d.normalize(); sign(&mut l, font, t, mid + inn * 4.2 + Vec3::Y * 9.6, along, Size::S, 0.78, hex(front)); }
    }
    for s in [-1.0, 1.0] { let p = vec3(s * 212.0, 0.0, -212.0); l.can(p + Vec3::Y * 24.0, 0.8, 24.0, hex("ffd257"), 0.0); }
    // bases, rubber, plate and the mound
    let chalk = hex("fff6dc");
    for (x, y) in [(63.6, 63.6), (0.0, 127.3), (-63.6, 63.6)] { l.block(vec3(x, 0.25, -y), vec3(1.1, 0.3, 1.1), 0.785, chalk, 0.0); }
    l.block(vec3(0.0, 0.05, 0.6), vec3(0.85, 0.08, 0.6), 0.0, chalk, 0.0);
    l.put(Shape::Cone, vec3(0.0, 0.3, -60.5), Vec3::X * 9.0, Vec3::Y * 0.36, Vec3::Z * 9.0, hex("c87d4c"), 0.0);
    l.cube(vec3(0.0, 0.72, -60.5), vec3(1.0, 0.08, 0.25), chalk, 0.0);
    // the stands: benches in a horseshoe behind home, full of people
    let plank = [hex("96543a"), hex("7b4470")];
    for row in 0..11 {
        let rad = 66.0 + row as f32 * 6.0; let y = 2.4 + row as f32 * 3.0;
        for i in 0..40 {
            let a = (i as f32 + 0.5) / 40.0 * 4.1 - 2.05; let at = vec3(a.sin() * rad, 0.0, a.cos() * rad); let half = rad * 4.1 / 80.0 * 1.04;
            l.block(at + Vec3::Y * (y * 0.5), vec3(half, y * 0.5, 3.1), a, if row == 0 { hex("22456b") } else { plank[row % 2] * 0.62 }, 0.0);
            if row == 0 { l.block(at + Vec3::Y * (y + 0.2) - vec3(a.sin(), 0.0, a.cos()) * 2.8, vec3(half, 0.5, 0.5), a, hex("ffd257"), 0.0); continue; }
            for n in 0..((half * 2.0 / 3.1) as usize) {
                if r.chance(0.16) { continue; }
                let b = a + ((n as f32 + 0.5) * 3.1 - half + r.between(-0.5, 0.5) as f32) / rad; let q = vec3(b.sin() * rad, y, b.cos() * rad);
                let shirt = hex(["b93232", "4a9aa8", "ffd257", "fff6dc", "4b3a86", "e5533b", "7ba848", "f7ae62", "2f6c8c", "a2567a"][r.pick(10)]); let skin = hex(["f2c69c", "dba273", "b97a4e", "8a5436"][r.pick(4)]);
                l.block(q + Vec3::Y * 1.5, vec3(1.05, 1.5, 0.8), b, shirt, CROWD); l.block(q + Vec3::Y * 3.8, vec3(0.75, 0.8, 0.75), b, skin, CROWD);
                l.block(q + Vec3::Y * 4.6, vec3(0.85, 0.35, 0.85), b, if r.chance(0.55) { shirt * 0.7 } else { ink }, CROWD);
            }
        }
    }
    // a tin roof on posts, bunting and a press box
    for i in 0..26 {
        let a = (i as f32 + 0.5) / 26.0 * 3.4 - 1.7; let d = vec3(a.sin(), 0.0, a.cos());
        l.block(d * 124.0 + Vec3::Y * 61.0, vec3(8.6, 0.7, 20.0), a, if i % 2 == 0 { hex("a2567a") } else { hex("fbd07a") }, 0.0);
        l.rod(d * 134.0, d * 134.0 + Vec3::Y * 61.0, 0.7, ink, 0.0);
        for n in 0..3 { let b = a + (n as f32 - 1.0) * 0.044; l.ball(vec3(b.sin() * 104.0, 58.8, b.cos() * 104.0), 0.9, hex("fdeaa8"), GLOW); }
    }
    l.cube(vec3(0.0, 68.0, 128.0), vec3(34.0, 7.0, 9.0), hex("3a2749"), 0.0); l.cube(vec3(0.0, 68.0, 119.0), vec3(31.0, 3.4, 0.6), hex("ffd257"), GLOW);
    sign(&mut l, font, "SCRAPBALL", vec3(0.0, 90.0, 118.0), Vec3::NEG_X, Size::M, 1.1, hex("ffd257"));
    // dugouts
    for s in [-1.0f32, 1.0] { let t = s * 0.785; let at = vec3(s * 58.0, 0.0, -14.0); l.block(at + Vec3::Y * 6.4, vec3(3.6, 0.5, 17.0), t, hex("2f6b47"), 0.0); l.block(at + vec3(s * 2.4, 3.2, 2.4), vec3(0.5, 3.2, 16.0), t, wood, 0.0); }
    // the scoreboard: a drive-in screen on stilts (the words are added live)
    let at = vec3(44.0, 0.0, -392.0);
    l.cube(at + vec3(0.0, 52.0, -2.0), vec3(47.0, 27.0, 2.0), hex("241a35"), 0.0); l.cube(at + vec3(0.0, 52.0, 0.6), vec3(44.5, 24.5, 0.6), hex("16302f"), GLOW);
    for n in 0..24 { for y in [24.8, 79.2] { l.ball(at + vec3(-46.0 + n as f32 * 4.0, y, 1.6), 1.15, hex(if n % 2 == 0 { "ffd257" } else { "fff6dc" }), GLOW); } }
    for x in [-34.0, -12.0, 12.0, 34.0] { l.rod(at + vec3(x, 0.0, -3.0), at + vec3(x, 26.0, -3.0), 1.4, wood, 0.0); l.rod(at + vec3(x, 2.0, -16.0), at + vec3(x, 30.0, -3.0), 0.9, wood, 0.0); }
    // the junkyard: stacks of dead cars, tyres, a crane
    for _ in 0..64 {
        let a = r.between(-1.25, 1.25) as f32; let d = wall(a) + r.between(34.0, 250.0) as f32; let p = vec3(a.sin() * d, 0.0, -a.cos() * d);
        if (p.x - 44.0).abs() < 58.0 && d < 460.0 { continue; }
        let turn = r.between(0.0, 6.28) as f32;
        for n in 0..1 + r.pick(5) { let sway = vec3(r.between(-1.2, 1.2) as f32, n as f32 * 5.0, r.between(-1.0, 1.0) as f32); let t = turn + r.between(-0.2, 0.2) as f32; car(&mut l, &mut r, p + sway, t); }
    }
    let c = vec3(-118.0, 0.0, -405.0);
    l.cube(c + Vec3::Y * 48.0, vec3(3.6, 48.0, 3.6), hex("e7a522"), 0.0); for n in 0..12 { l.block(c + Vec3::Y * (4.0 + n as f32 * 8.0), vec3(3.9, 0.7, 3.9), 0.785, ink, 0.0); }
    l.cube(c + vec3(30.0, 98.0, 0.0), vec3(66.0, 2.2, 2.2), hex("e7a522"), 0.0); l.cube(c + vec3(-30.0, 96.0, 0.0), vec3(7.0, 6.0, 5.0), hex("5f5f72"), 0.0); l.cube(c + vec3(6.0, 90.0, 0.0), vec3(5.0, 5.0, 5.0), hex("4a9aa8"), 0.0);
    l.rod(c + vec3(0.0, 116.0, 0.0), c + vec3(90.0, 100.0, 0.0), 0.4, ink, 0.0); l.rod(c + vec3(0.0, 116.0, 0.0), c + vec3(0.0, 96.0, 0.0), 1.0, hex("e7a522"), 0.0);
    // water tower
    let t = vec3(196.0, 0.0, -420.0); for (x, z) in [(-9.0, -9.0), (9.0, -9.0), (-9.0, 9.0), (9.0, 9.0)] { l.rod(t + vec3(x * 1.3, 0.0, z * 1.3), t + vec3(x, 66.0, z), 1.1, wood, 0.0); }
    l.can(t + Vec3::Y * 80.0, 17.0, 14.0, hex("cc6b74"), 0.0); l.put(Shape::Cone, t + Vec3::Y * 100.0, Vec3::X * 19.0, Vec3::Y * 7.0, Vec3::Z * 19.0, hex("7b4470"), 0.0);
    // telephone poles marching off, with wires
    let mut last: Option<Vec3> = None;
    for n in 0..11 { let p = vec3(-330.0 + n as f32 * 74.0, 0.0, -560.0 - (n as f32 * 1.7).sin() * 30.0); let h = 52.0; l.rod(p, p + Vec3::Y * h, 1.3, wood * 0.7, 0.0); l.cube(p + Vec3::Y * (h - 5.0), vec3(9.0, 0.8, 0.8), wood * 0.7, 0.0);
        if let Some(q) = last { for x in [-8.0, 8.0] { let (a, b) = (q + vec3(x, h - 4.0, 0.0), p + vec3(x, h - 4.0, 0.0)); let m = (a + b) * 0.5 - Vec3::Y * 7.0; l.rod(a, m, 0.35, ink, 0.0); l.rod(m, b, 0.35, ink, 0.0); } } last = Some(p); }
    // cactus and flat-topped hills, far away
    for _ in 0..46 { let a = r.between(-1.3, 1.3) as f32; let d = r.between(480.0, 900.0) as f32; let p = vec3(a.sin() * d, 0.0, -a.cos() * d); let h = r.between(12.0, 26.0) as f32; let g = hex("1f4a3f"); l.tube(p, p + Vec3::Y * h, 2.2, g, 0.0); for s in [-1.0, 1.0] { let y = h * r.between(0.35, 0.6) as f32; l.tube(p + Vec3::Y * y, p + vec3(s * 6.0, y, 0.0), 1.5, g, 0.0); l.tube(p + vec3(s * 6.0, y, 0.0), p + vec3(s * 6.0, y + h * 0.3, 0.0), 1.5, g, 0.0); } }
    for (a, d, w, h) in [(-0.62f32, 1500.0f32, 230.0f32, 150.0f32), (-0.36, 1900.0, 150.0, 200.0), (-0.24, 1500.0, 120.0, 92.0), (0.26, 1750.0, 210.0, 170.0), (0.44, 1450.0, 130.0, 120.0), (0.7, 1700.0, 280.0, 190.0), (-0.95, 1500.0, 260.0, 130.0), (1.0, 1500.0, 240.0, 150.0), (0.1, 2100.0, 170.0, 80.0)] {
        let p = vec3(a.sin() * d, 0.0, -a.cos() * d);
        l.put(Shape::Cone, p + Vec3::Y * h * 0.25, Vec3::X * w * 1.5, Vec3::Y * h * 0.3, Vec3::Z * w, hex("7b4470"), 0.0);
        l.put(Shape::Can, p + Vec3::Y * h * 0.7, Vec3::X * w * 0.86, Vec3::Y * h * 0.32, Vec3::Z * w * 0.6, hex("a2567a"), 0.0);
        l.put(Shape::Can, p + vec3(w * 0.12, h * 1.08, 0.0), Vec3::X * w * 0.6, Vec3::Y * h * 0.1, Vec3::Z * w * 0.4, hex("cc6b74"), 0.0);
    }
    let _ = tin;
    l
}
/// The things that move by themselves.
pub fn live(l: &mut List, font: &Font, time: f32, lines: &[(String, f32, f32, Size, Vec3)]) {
    let sway = (time * 0.7).sin() * 5.0; let top = vec3(-44.0, 96.0, -405.0); let hook = vec3(-44.0 + sway, 62.0, -405.0);
    l.rod(top, hook, 0.35, hex("140f1f"), 0.0); l.can(hook, 6.0, 1.2, hex("5f5f72"), 0.0);
    car(l, &mut Rng(9), hook - Vec3::Y * 6.8, 0.4 + (time * 0.3).sin() * 0.5);
    for (text, x, y, size, color) in lines { sign(l, font, text, vec3(44.0 + *x, *y, -389.5), Vec3::X, *size, 1.0, *color); }
}
