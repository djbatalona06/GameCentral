use macroquad::prelude::*;

fn conf() -> Conf {
    let platform = miniquad::conf::Platform { webgl_version: miniquad::conf::WebGLVersion::WebGL2, ..Default::default() };
    Conf { window_title: "Scrapball: Pocket".into(), window_width: 414, window_height: 896, high_dpi: true, platform, ..Default::default() }
}
#[macroquad::main(conf)]
async fn main() { scrapball_pocket::app::run().await }
