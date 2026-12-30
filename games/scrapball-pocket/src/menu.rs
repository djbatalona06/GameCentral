//! The front gate: title, club picker and the how-to cards.
use crate::{body::*, canvas::*, game::Game, gfx::*, rules::*, show::*};
use macroquad::input::KeyCode as Key;
use macroquad::math::vec3;

pub fn sound_buttons(v: &mut Show, x: i32, y: i32, w: i32) {
    let on = |b: bool| if b { "ON" } else { "OFF" }; let half = w / 2 - 3;
    if v.button(x, y, half, 34, &format!("SOUND {}", on(v.saved.sfx)), GREY, Key::M) { v.saved.sfx = !v.saved.sfx; v.chip.sfx = v.saved.sfx as i32 as f32; v.save(); }
    if v.button(x + half + 6, y, half, 34, &format!("MUSIC {}", on(v.saved.music)), GREY, Key::B) { v.saved.music = !v.saved.music; v.chip.music = v.saved.music as i32 as f32; v.save(); }
}
fn duel(v: &mut Show, you: usize, them: usize) {
    let c = |i: usize| vivid(&clubs()[i].color); let big = |i: usize| clubs()[i].lineup.iter().enumerate().max_by(|a, b| a.1.power.partial_cmp(&b.1.power).unwrap()).map(|(n, m)| (m, n as u32 * 11 + 3)).unwrap();
    let ((a, n), (b, m)) = (big(you), big(them)); let mut p = Person::new(&a.name, n, Some(kit(c(you), true)), Role::Bat, false, a.power.unwrap_or(0.5) as f32); let mut q = Person::new(&b.name, m, Some(kit(c(them), false)), Role::Field, false, b.power.unwrap_or(0.5) as f32);
    p.base = "waggle"; p.place(-2.1, 0.0); p.facing(0.4, -9.0); p.watch = Some(vec3(0.0, 5.0, 40.0)); q.base = "guard"; q.place(2.3, 0.8); q.facing(0.6, -9.0); q.watch = Some(vec3(-1.0, 5.0, 40.0)); p.snap(); q.snap(); v.people = vec![p, q];
    if let Some(g) = &mut v.gfx { g.dress(unsafe { macroquad::window::get_internal_gl().quad_context }, &[c(you), c(them)]); }
}
fn stage(v: &mut Show, high: f32) { v.look(vec3((v.time * 0.3).sin() * 0.9 + 0.3, 4.6, 22.5), vec3(0.2, high, -10.0), 44.0, if v.frames < 3 { 0.0 } else { 3.0 }); }

pub async fn title(mut v: Show) {
    let mut last = usize::MAX; v.ball = None; let mut fresh = true;
    loop {
        if last != v.saved.you * 8 + v.saved.them { last = v.saved.you * 8 + v.saved.them; duel(&mut v, last / 8, last % 8); }
        if fresh { fresh = false; v.chip.song(1.0); v.chip.crowd(0.25); v.dusk = 0.35; v.call = None; v.booth = None; v.board = vec![("TONIGHT".into(), 0.0, 38.0, Size::M, hex("ffd257"))]; stage(&mut v, 6.3); v.cut(); }
        v.tick().await; stage(&mut v, 6.3); let (w, h) = (v.w(), v.h()); let y = h / 11; let bob = ((v.real * 2.0).sin() * 2.0) as i32;
        for (i, l) in ["SCRAP", "BALL"].iter().enumerate() { let k = if v.ui.font.width(l, Size::L) * 3 < w - 14 { 3 } else { 2 }; let yy = y + i as i32 * 27 * k + bob; v.ui.big(l, w / 2 + 2, yy + 4, Size::L, k, DARK, DARK); v.ui.big(l, w / 2, yy, Size::L, k, if i == 0 { GOLD } else { rgb(0xe5533b) }, DARK); }
        let yy = y + 166 + bob; v.ui.plate(w / 2 - 47, yy, 94, 23, rgb(0x2f6c8c)); v.ui.mid("POCKET", w / 2, yy + 4, Size::M, CREAM);
        v.hint = Some(Hint { down: v.frames % 20 < 8, x: w as f32 * 0.5, y: h as f32 - 125.0, dx: 0.0, dy: 0.0 }); let mut low = h - 12; sound_buttons(&mut v, 20, low - 34, w - 40); low -= 42; let two = v.saved.game.is_some();
        if v.button(20, low - 38, w - 40, 36, "HOW TO PLAY", BLUE, Key::H) { help(&mut v).await; } low -= 44;
        if two { if v.button(20, low - 40, w - 40, 38, "NEW GAME", GREY, Key::N) { if let Some(m) = setup(&mut v).await { v = run(v, m, true).await; } fresh = true; last = usize::MAX; continue; } low -= 46; }
        if v.button(20, low - 54, w - 40, 52, if two { "CARRY ON" } else { "PLAY BALL" }, RED, Key::Enter) {
            if let Some(m) = v.saved.game.clone() { v = run(v, m, false).await; } else if let Some(m) = setup(&mut v).await { v = run(v, m, true).await; } fresh = true; last = usize::MAX;
        }
        if v.monkey.is_some() && v.saved.wins + v.saved.losses >= 1 { return; } // the robot goes home after one whole game
    }
}
/// Plays games until somebody has had enough.
async fn run(v: Show, m: Match, fresh: bool) -> Show {
    let mut g = Game::new(v, m); let mut fresh = fresh;
    while let Ok(true) = g.play(fresh).await { if g.v.monkey.is_some() { break; } let s = &g.s; g.s = Match::new(s.rng ^ g.v.frames as u32, s.clubs[0], s.clubs[1], [false, true], s.full_scrap, s.difficulty); fresh = true; }
    g.v.people.clear(); g.v.clear_cues(); g.v.freeze = 0.0; g.v.lines = 0.0; g.v
}

/// Pick your club, then who you are cross with.
async fn setup(v: &mut Show) -> Option<Match> {
    let mut last = usize::MAX; let mut from: Option<f32> = None;
    loop {
        let (you, them) = (v.saved.you, v.saved.them); if last != you * 8 + them { last = you * 8 + them; duel(v, you, them); }
        v.tick().await; stage(v, 2.4); let (w, h) = (v.w(), v.h()); let club = &clubs()[you]; let c = ink(vivid(&club.color)); v.ui.big("PICK YOUR CLUB", w / 2, 12, Size::M, 1, GOLD, DARK);
        // the club card: swipe it or use the arrows
        let y = 34; v.ui.plate(36, y, w - 72, 118, c); let s = &v.crests[you]; v.ui.sprite(s, 44, y + 8); for (i, r) in v.wrap(&club.name, w - 72 - 58, Size::S).iter().take(2).enumerate() { v.ui.text(r, 90, y + 11 + i as i32 * 13, Size::S, CREAM); } v.ui.text(&club.style, 90, y + 38, Size::S, GOLD);
        for (i, (n, k)) in [("BAT", club.stats.hit), ("ARM", club.stats.throw), ("GLOVE", club.stats.field), ("LEGS", club.stats.run)].into_iter().enumerate() { let (x, yy) = (44 + (i as i32 % 2) * ((w - 88) / 2), y + 56 + (i as i32 / 2) * 14); v.ui.text(n, x, yy, Size::S, CREAM); for j in 0..8 { v.ui.rect(x + 39 + j * 5, yy + 2, 4, 7, if (j as f64) < k { GOLD } else { DARK }); } }
        for (i, r) in v.wrap(&club.perk.text, w - 90, Size::S).iter().take(2).enumerate() { v.ui.text(r, 44, y + 86 + i as i32 * 12, Size::S, CREAM); }
        let swipe = { let i = &v.input; if i.hit && v.over(36, y, w - 72, 118, i.x, i.y) { from = Some(i.x); } let d = from.map_or(0.0, |x| i.x - x); if !i.down { from = None; } if d.abs() > 26.0 { from = None; d } else { 0.0 } };
        let turn = if v.button(4, y + 30, 28, 58, "<", GREY, Key::Left) || swipe > 0.0 { 7 } else if v.button(w - 32, y + 30, 28, 58, ">", GREY, Key::Right) || swipe < 0.0 { 1 } else { 0 };
        if turn > 0 { v.saved.you = (you + turn) % 8; let r = club_id(&clubs()[v.saved.you].rival); v.saved.them = r; v.chip.play("tick", 0.6); }
        let low = h - 10; v.hint = Some(Hint { down: v.frames % 20 < 8, x: w as f32 * 0.6, y: h as f32 - 30.0, dx: 0.0, dy: 0.0 });
        if v.button(8, low - 50, 62, 48, "BACK", GREY, Key::Escape) { return None; }
        if v.button(76, low - 50, w - 84, 48, "PLAY BALL", RED, Key::Enter) { v.save(); let seed = (v.real * 7919.0) as u32 ^ v.frames as u32 * 31; return Some(Match::new(seed, v.saved.them, v.saved.you, [false, true], v.saved.full, v.saved.level)); }
        let half = w / 2 - 11; if v.button(8, low - 90, half, 34, &tuning().difficulty[v.saved.level.min(2)].label.clone(), BLUE, Key::D) { v.saved.level = (v.saved.level + 1) % 3; }
        let full = v.saved.full; if v.button(w / 2 + 3, low - 90, half, 34, if full { "SCRAPS ON" } else { "SCRAPS OFF" }, if full { RED } else { GREEN }, Key::F) { v.saved.full = !full; }
        let rival = &clubs()[them]; if v.button(8, low - 130, w - 16, 34, &format!("AGAINST THE {}", rival.short), ink(vivid(&rival.color)), Key::R) { v.saved.them = (them + 1) % 8; if v.saved.them == v.saved.you { v.saved.them = (v.saved.them + 1) % 8; } }
    }
}

pub async fn help(v: &mut Show) {
    const CARDS: [(&str, [&str; 4]); 5] = [
        ("THROW", ["Hold anywhere to wind up.", "Slide to aim.", "Let go when the ring turns gold.", "Hold for more pulses to throw harder."]),
        ("HIT", ["Hold anywhere to load the bat.", "Slide the gold sight to the ring.", "Let go as the big ring closes.", "Bad pitch? Slide down to take it."]),
        ("FIELD", ["Your fielder chases the ball.", "Drag to run them yourself.", "Tap a base to throw there.", "Gold means you can get them out."]),
        ("RUN", ["GO sends every runner on.", "BACK stops them.", "STEAL before the pitch.", "TAKE OUT breaks up a double play."]),
        ("SCRAP", ["The red bar is bad blood.", "Fill it and the benches empty.", "Swipe the arrows in time.", "Win, and your bats are fired up."]),
    ];
    let mut n = 0;
    loop {
        v.flip().await; let (w, h) = (v.w(), v.h()); v.ui.mesh(0, 0, w, h, NIGHT); let y = h / 2 - 120; let (name, rows) = CARDS[n];
        v.ui.plate(14, y, w - 28, 186, CREAM); v.ui.rect(17, y + 3, w - 34, 38, RED); v.ui.big(name, w / 2, y + 9, Size::L, 1, GOLD, DARK);
        for (i, r) in rows.iter().enumerate() { let yy = y + 56 + i as i32 * 30; v.ui.disc(32.0, yy as f32 + 5.0, 8.0, RED); v.ui.mid(&(i + 1).to_string(), 33, yy, Size::S, CREAM); for (j, t) in v.wrap(r, w - 74, Size::S).iter().enumerate() { v.ui.text(t, 46, yy + j as i32 * 12, Size::S, DARK); } }
        for i in 0..CARDS.len() { v.ui.rect(w / 2 - 28 + i as i32 * 12, y + 192, 8, 5, if i == n { GOLD } else { GREY }); }
        if v.button(14, y + 206, 70, 40, "CLOSE", GREY, Key::Escape) { break; }
        if v.button(90, y + 206, w - 104, 40, if n + 1 < CARDS.len() { "NEXT" } else { "GOT IT" }, RED, Key::Enter) { n += 1; if n == CARDS.len() { break; } }
    }
    v.flip().await;
}
