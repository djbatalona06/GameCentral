//! Opens the box: fonts, badges, sounds, saved game. Then hands over to the front gate.
use crate::{canvas::*, gfx::Gfx, host, menu, park, show::*};
use macroquad::prelude::{Image, ImageFormat};
use nanoserde::DeJson;

fn picture(b: &[u8]) -> Image { Image::from_file_with_format(b, Some(ImageFormat::Png)).expect("a picture packed inside the game") }
pub fn font() -> Font { let i = picture(include_bytes!("../assets/font.png")); Font::new(&i.bytes, i.width as usize) }
pub fn crests() -> Vec<Sprite> { let i = picture(include_bytes!("../assets/crests.png")); (0..8).map(|n| Sprite::cut(&i.bytes, i.width as usize, n * 40, 40, 40)).collect() }

pub async fn run() {
    let ui = Canvas::new(font()); let ctx = unsafe { macroquad::window::get_internal_gl().quad_context }; let g = Gfx::new(ctx, &park::build(&ui.font));
    // A save from an older version, or a broken one, just starts fresh.
    let saved = Saved::deserialize_json(&host::load()).unwrap_or_default();
    let mut v = Show::new(Some(g), ui, crests(), saved); v.chip.load().await; host::ready();
    menu::title(v).await
}
