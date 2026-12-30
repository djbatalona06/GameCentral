//! Draws the 3D scene into a tiny picture, inks the edges, squeezes it into a palette and blows it up with square pixels.
//! Everything solid is one of a few shapes, stretched and coloured. The graphics chip draws thousands of copies at once.
use crate::canvas::Canvas;
use macroquad::math::{vec3, vec4, Mat4, Vec3, Vec4};
use macroquad::miniquad::*;

#[derive(Clone, Copy, PartialEq)] pub enum Shape { Cube, Ball, Tube, Can, Cone, Card }
const SHAPES: usize = 6;
/// One copy of a shape. `tag` in at.w: 0 scenery, 1 to 240 inked edges (bigger numbers go on top), +0.5 see-through.
#[repr(C)] #[derive(Clone, Copy)] pub struct Copy1 { at: Vec4, x: Vec4, y: Vec4, z: Vec4 }
pub const CROWD: f32 = 300.0; // jumps when the crowd cheers
pub const GLOW: f32 = 400.0; // ignores the sun

pub fn hex(c: &str) -> Vec3 { let n = u32::from_str_radix(c.trim_start_matches('#'), 16).unwrap_or(0xff00ff); vec3((n >> 16 & 255) as f32, (n >> 8 & 255) as f32, (n & 255) as f32) / 255.0 }

#[derive(Default)] pub struct List { sets: [Vec<Copy1>; SHAPES] }
impl List {
    pub fn clear(&mut self) { self.sets.iter_mut().for_each(|s| s.clear()); }
    pub fn put(&mut self, shape: Shape, at: Vec3, x: Vec3, y: Vec3, z: Vec3, color: Vec3, tag: f32) {
        self.sets[shape as usize].push(Copy1 { at: at.extend(tag), x: x.extend(color.x), y: y.extend(color.y), z: z.extend(color.z) });
    }
    pub fn ball(&mut self, at: Vec3, r: f32, color: Vec3, tag: f32) { self.put(Shape::Ball, at, Vec3::X * r, Vec3::Y * r, Vec3::Z * r, color, tag); }
    /// Half sizes, square to the world.
    pub fn cube(&mut self, at: Vec3, half: Vec3, color: Vec3, tag: f32) { self.put(Shape::Cube, at, Vec3::X * half.x, Vec3::Y * half.y, Vec3::Z * half.z, color, tag); }
    /// A box turned around its upright.
    pub fn block(&mut self, at: Vec3, half: Vec3, turn: f32, color: Vec3, tag: f32) { let (s, c) = turn.sin_cos(); self.put(Shape::Cube, at, vec3(c, 0.0, -s) * half.x, Vec3::Y * half.y, vec3(s, 0.0, c) * half.z, color, tag); }
    pub fn can(&mut self, at: Vec3, r: f32, half: f32, color: Vec3, tag: f32) { self.put(Shape::Can, at, Vec3::X * r, Vec3::Y * half, Vec3::Z * r, color, tag); }
    /// A sausage from a to b. `flat` squashes it along z.
    pub fn tube(&mut self, a: Vec3, b: Vec3, r: f32, color: Vec3, tag: f32) { let (x, z) = across(b - a); self.put(Shape::Tube, (a + b) * 0.5, x * r, (b - a) * 0.5, z * r, color, tag); }
    pub fn rod(&mut self, a: Vec3, b: Vec3, r: f32, color: Vec3, tag: f32) { let (x, z) = across(b - a); self.put(Shape::Can, (a + b) * 0.5, x * r, (b - a) * 0.5, z * r, color, tag); }
}
fn across(d: Vec3) -> (Vec3, Vec3) { let y = d.normalize_or(Vec3::Y); let x = if y.y.abs() > 0.95 { y.cross(Vec3::Z) } else { y.cross(Vec3::Y) }.normalize(); (x, x.cross(y)) }

#[repr(C)] #[derive(Clone, Copy)]
struct Shared { vp: Mat4, eye: Vec4, sun: Vec4, misc: Vec4, light: Vec4, shade: Vec4, fog: Vec4, high: Vec4, right: Vec4, up: Vec4, ahead: Vec4 }

const SHARED: &str = "
uniform mat4 vp; uniform vec4 eye; uniform vec4 sun; uniform vec4 misc; uniform vec4 light; uniform vec4 shade; uniform vec4 fog; uniform vec4 high; uniform vec4 right; uniform vec4 up; uniform vec4 ahead;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 haze(vec3 c, vec3 p) { float d = length(p - eye.xyz); return mix(c, fog.rgb, clamp((d - 330.0) * fog.w, 0.0, 0.86)); }
";
const SOLID_VS: &str = "
in vec4 pos; in vec3 nrm; in vec4 i0; in vec4 i1; in vec4 i2; in vec4 i3;
out vec3 wp; out vec3 wn; flat out vec4 col;
void main() {
  // Sausages keep their round ends however far they stretch: pos.w says which end this corner belongs to.
  float len = length(i2.xyz);
  vec3 ay = pos.w != 0.0 ? i2.xyz / max(len, 1e-4) * length(i1.xyz) : i2.xyz;
  vec3 p = i0.xyz + i1.xyz * pos.x + ay * pos.y + i3.xyz * pos.z + i2.xyz * pos.w;
  if (i0.w >= 299.0 && i0.w < 350.0) p.y += max(0.0, sin(eye.w * 9.0 + hash(i0.xz) * 40.0)) * misc.x * 1.3;
  wn = i1.xyz * nrm.x / max(dot(i1.xyz, i1.xyz), 1e-8) + ay * nrm.y / max(dot(ay, ay), 1e-8) + i3.xyz * nrm.z / max(dot(i3.xyz, i3.xyz), 1e-8);
  col = vec4(i1.w, i2.w, i3.w, i0.w); wp = p;
#ifdef SHADOW
  p -= sun.xyz * (max(p.y, 0.0) / sun.y); p.y = 0.0;
  if (i0.w >= 299.0 || wp.z < -330.0 || (i0.w == 0.0 && i0.y > 7.0)) // the junkyard and tall poles keep their shadows to themselves, so the field stays easy to read
    p = vec3(0.0, -9999.0, 0.0);
#endif
  gl_Position = vp * vec4(p, 1.0);
}";
const SOLID_FS: &str = "
in vec3 wp; in vec3 wn; flat in vec4 col; out vec4 frag; uniform sampler2D tex;
void main() {
  float ghost = fract(col.w);
  if (ghost > 0.25 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;
  if (ghost > 0.7 && mod(floor(gl_FragCoord.x), 2.0) < 1.0) discard;
  vec3 n = normalize(wn), v = normalize(eye.xyz - wp); vec3 c = col.rgb;
  if (col.w < 350.0) {
    float lit = smoothstep(-0.05, 0.08, dot(n, sun.xyz)); float hi = smoothstep(0.72, 0.8, dot(n, sun.xyz));
    if (wp.y < 1.0 && n.y > 0.6) lit *= texture(tex, gl_FragCoord.xy / misc.yz).r;
    if (col.w >= 1.0) lit = max(lit, 0.62 * smoothstep(0.25, 0.4, dot(n, normalize(v + vec3(0.35, 0.7, 0.0))))); // people get a little light from the camera's side
    float rim = step(0.55, 1.0 - max(dot(n, v), 0.0)) * step(0.0, dot(n, normalize(vec3(sun.x, 0.35, sun.z))));
    c = c * mix(shade.rgb, light.rgb, lit) + hi * 0.07 + rim * light.rgb * 0.26;
  }
  frag = vec4(col.w > 299.0 && col.w < 350.0 ? haze(c, wp) : col.w < 1.0 ? haze(c, wp) : c, col.w < 299.0 ? floor(col.w) / 255.0 : 0.0);
}";
const FULL_VS: &str = "in vec4 pos; out vec2 uv; void main() { uv = pos.xy * 0.5 + 0.5; gl_Position = vec4(pos.xy, 1.0, 1.0); }";
// The ballpark floor: every line, patch and stripe is worked out from where the pixel is on the field.
const GROUND_FS: &str = "
in vec3 wp; in vec3 wn; flat in vec4 col; out vec4 frag; uniform sampler2D tex;
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float frame(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return abs(max(d.x, d.y)); }
void main() {
  vec2 p = vec2(wp.x, -wp.z); float far = length(p), px = length(fwidth(p)) * 0.5;
  vec2 cell = floor(p * 1.6) / 1.6; float n = noise(cell * 0.35), fine = hash(cell);
  float wall = mix(300.0, 350.0, max(0.0, cos(2.0 * atan(p.x, p.y)))); if (p.y < abs(p.x) * 0.2) wall = 1000.0;
  // grass, mown in squares
  vec2 mow = floor(vec2(p.x + p.y, p.x - p.y) / 31.0); float stripe = mod(mow.x + mow.y, 2.0);
  vec3 grass = mix(vec3(0.27, 0.47, 0.27), vec3(0.36, 0.57, 0.29), stripe); grass *= 0.93 + 0.14 * n; if (fine > 0.93 && px < 0.3) grass *= 1.16;
  vec3 dirt = vec3(0.77, 0.48, 0.30) * (0.93 + 0.13 * n); if (fine > 0.95 && px < 0.2) dirt *= 0.84;
  float wob = (noise(p * 0.8) - 0.5) * 1.4, d1 = p.x + p.y, d2 = p.y - p.x;
  bool diamond = max(abs(p.x), abs(p.y - 63.6)) >= 0.0 && abs(p.x) + abs(p.y - 63.6) < 60.5 + wob;
  bool skin = length(p - vec2(0, 60.5)) < 95.0 + wob && d1 > -9.0 && d2 > -9.0;
  bool isDirt = (skin && !diamond) || length(p) < 14.5 + wob || length(p - vec2(0, 60.5)) < 10.0 + wob * 0.6 || far > wall - 13.0 + wob;
  if (p.y < abs(p.x) - 9.0 && far > 48.0 + wob) isDirt = true;
  vec3 c = isDirt ? dirt : grass;
  float w = max(0.17, px * 0.75), line = 1e3;
  if (p.y > 0.0) line = min(line, abs(abs(p.x) - p.y) * 0.707 + (max(abs(p.x), p.y) < 5.2 ? 9.0 : 0.0) + (far > wall ? 9.0 : 0.0));
  line = min(line, frame(vec2(abs(p.x), p.y), vec2(3.7, 0.0), vec2(2.0, 3.2))); line = min(line, p.y < -3.0 ? frame(p, vec2(0.0, -5.6), vec2(1.7, 2.7)) : 1e3);
  if (line < w) c = mix(c, vec3(0.99, 0.95, 0.86), 0.92);
  if (far > wall) { c = mix(vec3(0.66, 0.40, 0.33), vec3(0.80, 0.53, 0.37), noise(p * 0.03) * 0.7 + n * 0.3); }
  float lit = texture(tex, gl_FragCoord.xy / misc.yz).r;
  c *= mix(shade.rgb * 0.96, light.rgb, lit);
  frag = vec4(haze(c, wp), 0.0);
}";
const SKY_FS: &str = "
in vec2 uv; out vec4 frag;
void main() {
  vec2 q = uv * 2.0 - 1.0; vec3 d = normalize(ahead.xyz + right.xyz * q.x + up.xyz * q.y);
  float h = max(d.y, 0.0), dusk = sun.w;
  vec3 low = mix(vec3(1.0, 0.80, 0.42), vec3(0.98, 0.52, 0.36), dusk), mid = mix(vec3(0.97, 0.50, 0.40), vec3(0.67, 0.29, 0.46), dusk), top = high.rgb;
  vec3 c = mix(low, mid, smoothstep(0.0, 0.17, h)); c = mix(c, top, smoothstep(0.12, 0.52, h));
  vec3 s = normalize(vec3(sun.x, 0.0, sun.z)); s = normalize(s + vec3(0.0, mix(0.118, 0.035, dusk), 0.0));
  float a = acos(clamp(dot(d, s), -1.0, 1.0)), size = 0.062;
  c += vec3(0.5, 0.26, 0.08) * exp(-a * 7.0);
  float band = (s.y + size - d.y) / (2.0 * size); // slots cut across the bottom half, like an old postcard
  if (a < size && !(band > 0.52 && fract(band * 9.0) < (band - 0.45) * 0.75)) c = mix(vec3(1.0, 0.95, 0.70), vec3(1.0, 0.62, 0.32), band);
  float yaw = atan(d.x, -d.z); vec2 k = vec2(yaw * 5.0 + eye.w * 0.004, d.y * 34.0); k = floor(k * vec2(26.0, 5.0)) / vec2(26.0, 5.0);
  float cloud = noise(k) * 0.62 + noise(k * vec2(2.3, 2.0) + 7.0) * 0.38, belt = smoothstep(0.03, 0.10, h) * (1.0 - smoothstep(0.30, 0.6, h));
  if (cloud * belt > 0.53) c = mix(c, cloud * belt > 0.60 ? mix(vec3(1.0, 0.72, 0.50), vec3(0.80, 0.42, 0.5), dusk) : mix(vec3(0.83, 0.42, 0.44), vec3(0.45, 0.24, 0.45), dusk), 0.85);
  vec2 g = vec2(yaw * 60.0, d.y * 60.0); if (hash(floor(g)) > 0.985 && h > 0.25 + 0.2 * (1.0 - dusk) && length(fract(g) - 0.5) < 0.22) c += dusk * 0.7;
  if (d.y < 0.0) c = fog.rgb;
  frag = vec4(c, 0.0);
}";
// Ink the edges, add a woven dither, then pick the closest colour in the palette.
const INK_FS: &str = "
in vec2 uv; out vec4 frag; uniform sampler2D tex; uniform sampler2D lut;
float tag(vec2 o) { return texture(tex, uv + o / misc.yz).a * 255.0; }
void main() {
  vec4 s = texture(tex, uv); vec3 c = s.rgb; float me = s.a * 255.0;
  if (me > 0.5) {
    float low = min(min(tag(vec2(1, 0)), tag(vec2(-1, 0))), min(tag(vec2(0, 1)), tag(vec2(0, -1))));
    if (floor(low / 8.0) < floor(me / 8.0)) c = c * 0.18 + vec3(0.05, 0.02, 0.09); else if (low < me - 0.5) c *= 0.66;
  }
  c = mix(c, vec3(1.0, 0.97, 0.88), high.w);
  ivec2 b = ivec2(gl_FragCoord.xy) & 3; int m = b.x ^ b.y; float d = float(((m & 1) << 3) | ((b.y & 1) << 2) | ((m & 2)) | ((b.y & 2) >> 1)) / 16.0 - 0.47;
  c = clamp(c + d * (me > 0.5 ? 0.025 : 0.085), 0.0, 1.0);
  vec3 k = floor(c * 31.0 + 0.5); frag = vec4(texture(lut, (vec2(k.r + k.b * 32.0, k.g) + 0.5) / vec2(1024.0, 32.0)).rgb, 1.0);
}";
// The finished picture with the words on top, and a hint of the gaps between pixels.
const GLASS_FS: &str = "
in vec2 uv; out vec4 frag; uniform sampler2D tex; uniform sampler2D lut;
void main() {
  vec2 at = uv * misc.yz * misc.x / misc.x; vec4 ink = texture(lut, vec2(uv.x, 1.0 - uv.y)); vec3 c = mix(texture(tex, uv).rgb, ink.rgb, ink.a);
  vec2 f = fract(at); if (sun.w > 3.5) c *= 1.0 - 0.055 * step(f.x, 1.0 / sun.w) - 0.055 * step(f.y, 1.0 / sun.w);
  frag = vec4(c, 1.0);
}";

struct Mesh { corners: BufferId, index: BufferId, count: i32, fixed: BufferId, fixed_n: i32, live: BufferId }
const LIVE_MAX: usize = 4096;

pub struct Camera { pub at: Vec3, pub look: Vec3, pub fov: f32 }
pub struct Gfx {
    meshes: Vec<Mesh>, ground: (BufferId, BufferId, BufferId), full: (BufferId, BufferId), solid: Pipeline, shadow: Pipeline, floor: Pipeline, sky: Pipeline, ink: Pipeline, glass: Pipeline,
    passes: Option<[RenderPass; 3]>, pictures: [TextureId; 5], lut: TextureId, pub w: usize, pub h: usize, pub scale: f32,
    pub list: List, pub vp: Mat4, pub time: f32, pub dusk: f32, pub cheer: f32, pub flash: f32,
}

fn shape(kind: Shape) -> (Vec<f32>, Vec<u16>) {
    let (mut v, mut i): (Vec<f32>, Vec<u16>) = (vec![], vec![]);
    let push = |v: &mut Vec<f32>, p: [f32; 4], n: [f32; 3]| v.extend_from_slice(&[p[0], p[1], p[2], p[3], n[0], n[1], n[2]]);
    match kind {
        Shape::Cube => for face in 0..6 {
            let (axis, s) = (face / 2, if face % 2 == 0 { 1.0 } else { -1.0 });
            let k = (v.len() / 7) as u16;
            for (a, b) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
                let (mut p, mut n) = ([0.0; 4], [0.0; 3]);
                p[axis] = s; n[axis] = s; p[(axis + 1) % 3] = a * s; p[(axis + 2) % 3] = b;
                push(&mut v, p, n);
            }
            i.extend_from_slice(&[k, k + 1, k + 2, k, k + 2, k + 3]);
        },
        Shape::Ball | Shape::Tube => {
            let (rings, sides) = (8, 12);
            for r in 0..=rings {
                // A sausage has two copies of its middle ring, one for each end.
                for copy in 0..if kind == Shape::Tube && r == rings / 2 { 2 } else { 1 } {
                    let a = r as f32 / rings as f32 * std::f32::consts::PI;
                    let end = if kind == Shape::Ball { 0.0 } else if r < rings / 2 || (r == rings / 2 && copy == 0) { 1.0 } else { -1.0 };
                    for s in 0..=sides { let b = s as f32 / sides as f32 * std::f32::consts::TAU; let n = [a.sin() * b.cos(), a.cos(), a.sin() * b.sin()]; push(&mut v, [n[0], n[1], n[2], end], n); }
                }
            }
            let rows = v.len() / 7 / (sides + 1);
            for r in 0..rows - 1 { for s in 0..sides { let (a, b) = ((r * (sides + 1) + s) as u16, ((r + 1) * (sides + 1) + s) as u16); i.extend_from_slice(&[a, a + 1, b, a + 1, b + 1, b]); } }
        }
        Shape::Can | Shape::Cone => {
            let sides = 12u16;
            for s in 0..=sides { let (z, x) = (s as f32 / sides as f32 * std::f32::consts::TAU).sin_cos(); let t = if kind == Shape::Cone { 0.62 } else { 1.0 }; push(&mut v, [x * t, 1.0, z * t, 0.0], [x, 1.0 - t, z]); push(&mut v, [x, -1.0, z, 0.0], [x, 1.0 - t, z]); }
            for s in 0..sides { let a = s * 2; i.extend_from_slice(&[a, a + 2, a + 1, a + 2, a + 3, a + 1]); }
            for y in [1.0, -1.0f32] {
                let (k, t) = ((v.len() / 7) as u16, if kind == Shape::Cone && y > 0.0 { 0.62 } else { 1.0 });
                for s in 0..sides { let (z, x) = (s as f32 / sides as f32 * std::f32::consts::TAU).sin_cos(); push(&mut v, [x * t, y, z * t, 0.0], [0.0, y, 0.0]); }
                for s in 1..sides - 1 { i.extend_from_slice(&if y > 0.0 { [k, k + s + 1, k + s] } else { [k, k + s, k + s + 1] }); }
            }
        }
        Shape::Card => { for (x, y) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] { push(&mut v, [x, y, 0.0, 0.0], [0.0, 0.0, 1.0]); } i.extend_from_slice(&[0, 1, 2, 0, 2, 3]); }
    }
    (v, i)
}

fn oklab(c: Vec3) -> Vec3 {
    let f = |v: f32| if v > 0.04045 { ((v + 0.055) / 1.055).powf(2.4) } else { v / 12.92 };
    let (r, g, b) = (f(c.x), f(c.y), f(c.z));
    let l = (0.4122 * r + 0.5363 * g + 0.0515 * b).cbrt(); let m = (0.2119 * r + 0.6807 * g + 0.1074 * b).cbrt(); let s = (0.0883 * r + 0.2817 * g + 0.63 * b).cbrt();
    vec3(0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s)
}
const PALETTE: &str = "140f1f 241a35 3a2749 573660 7b4470 a2567a cc6b74 ea8a66 f7ae62 fbd07a fdeaa8 fff6dc 16302f 1f4a3f 2f6b47 4c8a47 7ba848 aec658 d9dd7c 4a2a2b 6e3c31 96543a bd7548 dc9a5e efbf85 172b45 22456b 2f6c8c 4a9aa8 86c6c0 c5e6d8 3b3a4d 5f5f72 8e8d99 bdb9b6 e5dccd 5a3326 8a5436 b97a4e dba273 f2c69c 7d1f2e b93232 e5533b e7a522 ffd257 4b3a86 7a5cc0";

impl Gfx {
    pub fn new(ctx: &mut dyn RenderingBackend, scenery: &List) -> Gfx {
        let head = if cfg!(any(target_arch = "wasm32", target_os = "android", target_os = "ios")) { "#version 300 es\nprecision highp float;\n" } else { "#version 330\n" };
        let block = || UniformBlockLayout { uniforms: std::iter::once(UniformDesc::new("vp", UniformType::Mat4)).chain(["eye", "sun", "misc", "light", "shade", "fog", "high", "right", "up", "ahead"].iter().map(|n| UniformDesc::new(n, UniformType::Float4))).collect() };
        let mut program = |define: &str, vs: &str, fs: &str, images: &[&str]| {
            ctx.new_shader(ShaderSource::Glsl { vertex: &format!("{head}{define}{SHARED}{vs}"), fragment: &format!("{head}{SHARED}{fs}") }, ShaderMeta { images: images.iter().map(|s| s.to_string()).collect(), uniforms: block() }).unwrap_or_else(|e| panic!("shader: {e}"))
        };
        let solid = program("", SOLID_VS, SOLID_FS, &["tex"]);
        let shadow = program("#define SHADOW\n", SOLID_VS, "in vec3 wp; in vec3 wn; flat in vec4 col; out vec4 frag; void main() { frag = vec4(0.0, 0.0, 0.0, 1.0); }", &[]);
        let floor = program("", SOLID_VS, GROUND_FS, &["tex"]);
        let sky = program("", FULL_VS, SKY_FS, &[]);
        let ink = program("", FULL_VS, INK_FS, &["tex", "lut"]);
        let glass = program("", FULL_VS, GLASS_FS, &["tex", "lut"]);
        const STRIDE: i32 = 28;
        let solid_layout = [BufferLayout { stride: STRIDE, ..Default::default() }, BufferLayout { stride: 64, step_func: VertexStep::PerInstance, step_rate: 1 }];
        let solid_attr = [VertexAttribute::with_buffer("pos", VertexFormat::Float4, 0), VertexAttribute::with_buffer("nrm", VertexFormat::Float3, 0), VertexAttribute::with_buffer("i0", VertexFormat::Float4, 1), VertexAttribute::with_buffer("i1", VertexFormat::Float4, 1), VertexAttribute::with_buffer("i2", VertexFormat::Float4, 1), VertexAttribute::with_buffer("i3", VertexFormat::Float4, 1)];
        let deep = PipelineParams { depth_test: Comparison::LessOrEqual, depth_write: true, ..Default::default() };
        let mut pipe = |s, p| ctx.new_pipeline(&solid_layout, &solid_attr, s, p);
        let (solid, shadow, floor) = (pipe(solid, deep), pipe(shadow, PipelineParams::default()), pipe(floor, deep));
        let full_layout = [BufferLayout { stride: 16, ..Default::default() }];
        let full_attr = [VertexAttribute::new("pos", VertexFormat::Float4)];
        let mut pipe = |s, p| ctx.new_pipeline(&full_layout, &full_attr, s, p);
        let (sky, ink, glass) = (pipe(sky, deep), pipe(ink, PipelineParams::default()), pipe(glass, PipelineParams::default()));
        let meshes = [Shape::Cube, Shape::Ball, Shape::Tube, Shape::Can, Shape::Cone, Shape::Card].into_iter().map(|k| {
            let ((v, i), set) = (shape(k), &scenery.sets[k as usize]);
            Mesh {
                corners: ctx.new_buffer(BufferType::VertexBuffer, BufferUsage::Immutable, BufferSource::slice(&v)), index: ctx.new_buffer(BufferType::IndexBuffer, BufferUsage::Immutable, BufferSource::slice(&i)), count: i.len() as i32,
                fixed: if set.is_empty() { ctx.new_buffer(BufferType::VertexBuffer, BufferUsage::Immutable, BufferSource::empty::<Copy1>(1)) } else { ctx.new_buffer(BufferType::VertexBuffer, BufferUsage::Immutable, BufferSource::slice(set)) }, fixed_n: set.len() as i32,
                live: ctx.new_buffer(BufferType::VertexBuffer, BufferUsage::Stream, BufferSource::empty::<Copy1>(LIVE_MAX)),
            }
        }).collect();
        // The floor is a grid, so far-away numbers stay precise.
        let (mut v, mut i): (Vec<f32>, Vec<u16>) = (vec![], vec![]);
        for z in 0..=20 { for x in 0..=20 { v.extend_from_slice(&[(x as f32 - 10.0) * 160.0, 0.0, (z as f32 - 14.0) * 160.0, 0.0, 0.0, 1.0, 0.0]); } }
        for z in 0..20u16 { for x in 0..20u16 { let a = z * 21 + x; i.extend_from_slice(&[a, a + 21, a + 1, a + 1, a + 21, a + 22]); } }
        let one = [Copy1 { at: Vec4::ZERO, x: vec4(1.0, 0.0, 0.0, 1.0), y: vec4(0.0, 1.0, 0.0, 1.0), z: vec4(0.0, 0.0, 1.0, 1.0) }];
        let mut buffer = |t, s: BufferSource| ctx.new_buffer(t, BufferUsage::Immutable, s);
        let ground = (buffer(BufferType::VertexBuffer, BufferSource::slice(&v)), buffer(BufferType::VertexBuffer, BufferSource::slice(&one)), buffer(BufferType::IndexBuffer, BufferSource::slice(&i)));
        let full = (buffer(BufferType::VertexBuffer, BufferSource::slice(&[-1.0f32, -1.0, 0.0, 1.0, 3.0, -1.0, 0.0, 1.0, -1.0, 3.0, 0.0, 1.0])), buffer(BufferType::IndexBuffer, BufferSource::slice(&[0u16, 1, 2])));
        let lut = ctx.new_texture_from_rgba8(1024, 32, &vec![255; 1024 * 32 * 4]);
        ctx.texture_set_filter(lut, FilterMode::Nearest, MipmapFilterMode::None);
        let mut g = Gfx { meshes, ground, full, solid, shadow, floor, sky, ink, glass, passes: None, pictures: [lut; 5], lut, w: 0, h: 0, scale: 1.0, list: List::default(), vp: Mat4::IDENTITY, time: 0.0, dusk: 0.0, cheer: 0.0, flash: 0.0 };
        g.dress(ctx, &[]);
        g
    }

    /// Works out the closest palette colour for every colour there is. Club colours get their own shades.
    pub fn dress(&mut self, ctx: &mut dyn RenderingBackend, clubs: &[Vec3]) {
        let mut colors: Vec<Vec3> = PALETTE.split(' ').map(hex).collect();
        for c in clubs { for k in [0.45, 0.7, 1.0] { colors.push(*c * k); } colors.push(c.lerp(vec3(1.0, 0.92, 0.75), 0.3)); }
        let labs: Vec<Vec3> = colors.iter().map(|c| oklab(*c)).collect();
        let mut out = vec![255u8; 1024 * 32 * 4];
        for b in 0..32 { for g in 0..32 { for r in 0..32 {
            let want = oklab(vec3(r as f32, g as f32, b as f32) / 31.0);
            let near = (0..labs.len()).min_by(|i, j| labs[*i].distance_squared(want).total_cmp(&labs[*j].distance_squared(want))).unwrap_or(0);
            let at = (g * 1024 + b * 32 + r) * 4;
            out[at..at + 3].copy_from_slice(&[(colors[near].x * 255.0) as u8, (colors[near].y * 255.0) as u8, (colors[near].z * 255.0) as u8]);
        } } }
        ctx.texture_update(self.lut, &out);
    }

    /// About 270 pixels across, whatever the screen, and every one of them a perfect square.
    pub fn resize(&mut self, ctx: &mut dyn RenderingBackend, wide: f32, high: f32) {
        let scale = (wide / 270.0).round().max(1.0);
        let (w, h) = ((wide / scale).ceil() as usize, (high / scale).ceil() as usize);
        if (w, h) == (self.w, self.h) && self.passes.is_some() { self.scale = scale; return; }
        if let Some(old) = self.passes.take() { for p in old { ctx.delete_render_pass(p); } for t in self.pictures { ctx.delete_texture(t); } }
        let mut make = |format, access: bool| {
            let params = TextureParams { width: w as u32, height: h as u32, format, min_filter: FilterMode::Nearest, mag_filter: FilterMode::Nearest, ..Default::default() };
            if access { ctx.new_render_texture(params) } else { ctx.new_texture(TextureAccess::Static, TextureSource::Empty, params) }
        };
        self.pictures = [make(TextureFormat::RGBA8, true), make(TextureFormat::RGBA8, true), make(TextureFormat::RGBA8, true), make(TextureFormat::Depth, true), make(TextureFormat::RGBA8, false)];
        let [shadow, scene, done, depth, _] = self.pictures;
        self.passes = Some([ctx.new_render_pass(shadow, None), ctx.new_render_pass(scene, Some(depth)), ctx.new_render_pass(done, None)]);
        (self.w, self.h, self.scale) = (w, h, scale);
    }

    pub fn aim(&mut self, cam: &Camera) -> [Vec4; 3] {
        let (aspect, half) = (self.w as f32 / self.h.max(1) as f32, (cam.fov.to_radians() * 0.5).tan());
        let ahead = (cam.look - cam.at).normalize(); let right = ahead.cross(Vec3::Y).normalize(); let up = right.cross(ahead);
        self.vp = Mat4::perspective_rh_gl(cam.fov.to_radians(), aspect, 0.8, 2600.0) * Mat4::look_at_rh(cam.at, cam.look, Vec3::Y);
        [(right * half * aspect).extend(0.0), (up * half).extend(0.0), ahead.extend(0.0)]
    }
    /// Where a place in the world lands on the small picture.
    pub fn pixel(&self, p: Vec3) -> (f32, f32) { let q = self.vp * p.extend(1.0); let k = 1.0 / q.w.max(0.01); ((q.x * k * 0.5 + 0.5) * self.w as f32, (0.5 - q.y * k * 0.5) * self.h as f32) }

    pub fn draw(&mut self, ctx: &mut dyn RenderingBackend, cam: &Camera, ui: &Canvas, wide: f32, high: f32) {
        let [right, up, ahead] = self.aim(cam);
        let Some([p_shadow, p_scene, p_done]) = self.passes else { return };
        let k = self.dusk;
        // A low sun for the picture, a slightly higher one for the light, so shadows are long but not endless.
        let sun = vec3(-0.15, 0.27 - 0.05 * k, -1.0).normalize();
        let mix = |a: Vec3, b: Vec3| a.lerp(b, k);
        let mut u = Shared {
            vp: self.vp, eye: cam.at.extend(self.time), sun: sun.extend(k), misc: vec4(self.cheer, self.w as f32, self.h as f32, 0.0),
            light: mix(vec3(1.10, 1.0, 0.84), vec3(1.05, 0.82, 0.72)).extend(0.0), shade: mix(vec3(0.66, 0.58, 0.70), vec3(0.54, 0.46, 0.68)).extend(0.0),
            fog: mix(vec3(0.95, 0.62, 0.46), vec3(0.70, 0.36, 0.44)).extend(0.0011), high: mix(vec3(0.36, 0.31, 0.56), vec3(0.15, 0.13, 0.32)).extend(self.flash), right, up, ahead,
        };
        let mut live = [0i32; SHAPES];
        for (n, (mesh, set)) in self.meshes.iter().zip(&self.list.sets).enumerate() { live[n] = set.len().min(LIVE_MAX) as i32; if live[n] > 0 { ctx.buffer_update(mesh.live, BufferSource::slice(&set[..live[n] as usize])); } }
        let [shadow, scene, done, _, words] = self.pictures;
        ctx.texture_update(words, ui.bytes());
        let solids = |ctx: &mut dyn RenderingBackend, images: Vec<TextureId>, u: &Shared| for (n, m) in self.meshes.iter().enumerate() {
            for (buffer, count) in [(m.fixed, m.fixed_n), (m.live, live[n])] { if count > 0 { ctx.apply_bindings(&Bindings { vertex_buffers: vec![m.corners, buffer], index_buffer: m.index, images: images.clone() }); ctx.apply_uniforms(UniformsSource::table(u)); ctx.draw(0, m.count, count); } }
        };
        let full = |ctx: &mut dyn RenderingBackend, pipe: &Pipeline, images: Vec<TextureId>, u: &Shared| { ctx.apply_pipeline(pipe); ctx.apply_bindings(&Bindings { vertex_buffers: vec![self.full.0], index_buffer: self.full.1, images }); ctx.apply_uniforms(UniformsSource::table(u)); ctx.draw(0, 3, 1); };

        ctx.begin_pass(Some(p_shadow), PassAction::clear_color(1.0, 1.0, 1.0, 1.0));
        ctx.apply_pipeline(&self.shadow);
        solids(ctx, vec![], &u);
        ctx.end_render_pass();

        ctx.begin_pass(Some(p_scene), PassAction::clear_color(0.0, 0.0, 0.0, 0.0));
        ctx.apply_pipeline(&self.solid);
        solids(ctx, vec![shadow], &u);
        ctx.apply_pipeline(&self.floor);
        ctx.apply_bindings(&Bindings { vertex_buffers: vec![self.ground.0, self.ground.1], index_buffer: self.ground.2, images: vec![shadow] });
        ctx.apply_uniforms(UniformsSource::table(&u));
        ctx.draw(0, 20 * 20 * 6, 1);
        full(ctx, &self.sky, vec![], &u);
        ctx.end_render_pass();

        ctx.begin_pass(Some(p_done), PassAction::Nothing);
        full(ctx, &self.ink, vec![scene, self.lut], &u);
        ctx.end_render_pass();

        ctx.begin_default_pass(PassAction::Nothing);
        // Whole pixels only: the small picture may hang a little over the right and bottom edges.
        ctx.apply_viewport(0, high as i32 - (self.h as f32 * self.scale) as i32, (self.w as f32 * self.scale) as i32, (self.h as f32 * self.scale) as i32);
        u.sun.w = self.scale; u.misc.x = 1.0;
        full(ctx, &self.glass, vec![done, words], &u);
        ctx.end_render_pass();
        let _ = wide;
    }
}
