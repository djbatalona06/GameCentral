//! A robot with no plan pokes at the whole game, menus and all, until it has finished a match. No window needed.
use scrapball_pocket::{app, canvas::Canvas, menu, rules::Rng, show::*};
use std::{future::Future, pin::pin, task::{Context, Poll, Waker}};

fn play(seed: u32, full: bool) -> u32 {
    let saved = Saved { full, ..Default::default() };
    let mut v = Show::new(None, Canvas::new(app::font()), app::crests(), saved); v.monkey = Some(Rng(seed));
    let mut night = pin!(menu::title(v)); let mut cx = Context::from_waker(Waker::noop());
    for frame in 0..60 * 60 * 90 { if let Poll::Ready(()) = night.as_mut().poll(&mut cx) { return frame; } }
    panic!("robot {seed} was still playing after ninety minutes");
}
#[test] fn robots_finish_whole_games() {
    let crews: Vec<_> = (1..=4).map(|n| std::thread::spawn(move || (0..3).map(|i| play(n * 1000 + i, i != 1)).max().unwrap())).collect();
    for c in crews { println!("longest game: {} minutes", c.join().expect("a robot crashed the game") / 3600); }
}
