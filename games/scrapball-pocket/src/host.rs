//! What the phone or browser does for us: saving, buzzing, the notch, and motion settings.
#[cfg(target_arch = "wasm32")]
mod there {
    extern "C" { fn pocket_save(at: *const u8, n: usize); fn pocket_saved(at: *mut u8, room: usize) -> usize; fn pocket_buzz(ms: u32); fn pocket_calm() -> u32; fn pocket_inset(side: u32) -> f32; fn pocket_ready(); }
    #[no_mangle] pub extern "C" fn pocket_crate_version() -> u32 { 2 }
    static ROBOT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
    /// The page's ?robot=7 address turns this on, so tests can watch a whole game being played.
    #[no_mangle] pub extern "C" fn pocket_robot(seed: u32) { ROBOT.store(seed, std::sync::atomic::Ordering::Relaxed); }
    pub fn robot() -> Option<u32> { Some(ROBOT.load(std::sync::atomic::Ordering::Relaxed)).filter(|n| *n > 0) }
    static WANT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
    /// Tests call this to race ahead, without drawing, until the game reaches a scene (the numbers are in show.rs).
    #[no_mangle] pub extern "C" fn pocket_until(scene: u32) { WANT.store(scene, std::sync::atomic::Ordering::Relaxed); }
    pub fn racing() -> bool { WANT.load(std::sync::atomic::Ordering::Relaxed) > 0 }
    pub fn arrived(scene: u32) { if WANT.load(std::sync::atomic::Ordering::Relaxed) == scene { pocket_until(0); } }
    pub fn save(s: &str) { unsafe { pocket_save(s.as_ptr(), s.len()) } }
    pub fn load() -> String { let mut b = vec![0u8; 1 << 16]; let n = unsafe { pocket_saved(b.as_mut_ptr(), b.len()) }; b.truncate(n); String::from_utf8(b).unwrap_or_default() }
    pub fn buzz(ms: u32) { unsafe { pocket_buzz(ms) } }
    pub fn calm() -> bool { unsafe { pocket_calm() != 0 } }
    pub fn inset(bottom: bool) -> f32 { unsafe { pocket_inset(bottom as u32) } }
    pub fn ready() { unsafe { pocket_ready() } }
}
#[cfg(not(target_arch = "wasm32"))]
mod there {
    // ponytail: saves beside the game. A store build should use the phone's own app folder.
    pub fn save(s: &str) { let _ = std::fs::write("pocket.save", s); }
    pub fn load() -> String { std::fs::read_to_string("pocket.save").unwrap_or_default() }
    pub fn robot() -> Option<u32> { None }
    pub fn racing() -> bool { false }
    pub fn arrived(_: u32) {}
    pub fn buzz(_: u32) {}
    pub fn calm() -> bool { false }
    pub fn inset(_: bool) -> f32 { 0.0 }
    pub fn ready() {}
}
pub use there::*;
