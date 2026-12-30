//! The Rust rulebook must agree with the JavaScript one on every pitch of five whole games.
use nanoserde::{DeJson, SerJson};
use scrapball_pocket::{live::Live, rules::*};

#[derive(DeJson)] struct Golden { seed: u32, away: String, home: String, log: Vec<String> }

fn play(seed: u32, away: usize, home: usize) -> (Match, Vec<String>) {
    let (mut s, mut log) = (Match::new(seed, away, home, [false, false], true, 1), vec![]);
    for guard in 0.. {
        assert!(guard < 3000, "the game ends");
        match s.phase {
            Phase::Over => break,
            Phase::Break => { s.leave_break(); continue; }
            Phase::Scrap => { let w = scrap_score(&[0.0; 3], &s.scrap_cpu()).1.unwrap_or(1); s.finish_scrap(w); continue; }
            _ => {}
        }
        let p = s.cpu_pitch();
        if p.load { s.load_up(); }
        let from = s.cpu_steal();
        let f = s.deliver(p.kind, [p.x, p.y], p.error, p.power);
        let a = s.cpu_bat(&f);
        let out = s.plate(&f, &a, from);
        let mut events = out.events;
        if let Some(c) = out.contact {
            let mut live = Live::new(&s, &c, from);
            while !live.over { live.step(); }
            live.close();
            events = s.finish_live(&live);
        }
        s.after_play(&events);
        let names: Vec<_> = events.iter().map(|e| e.e).collect();
        let bases: Vec<_> = s.bases.iter().map(|b| b.to_string()).collect();
        log.push(format!("{} {} {} {}-{} {} {}", s.rng, out.call.name(), names.join(","), s.score[0], s.score[1], bases.join(","), s.outs));
    }
    (s, log)
}

#[test]
fn matches_the_javascript_version() {
    let games: Vec<Golden> = DeJson::deserialize_json(include_str!("../../scrapball-nightshift/tests/golden.json")).unwrap();
    for g in games {
        let (_, log) = play(g.seed, club_id(&g.away), club_id(&g.home));
        for (i, (a, b)) in log.iter().zip(&g.log).enumerate() { assert_eq!(a, b, "game {} pitch {i}", g.seed); }
        assert_eq!(log.len(), g.log.len());
    }
}
#[test]
fn every_game_ends_with_a_winner() {
    for i in 0..400u32 { let (s, _) = play(i * 7919 + 3, i as usize % 8, (i as usize + 1 + i as usize / 8 % 7) % 8); assert_ne!(s.score[0], s.score[1]); }
}
#[test]
fn a_game_survives_being_saved() {
    let mut s = Match::new(5, 0, 1, [false, true], true, 1);
    for _ in 0..9 { let f = s.deliver(Type::Heat, [0.0; 2], 0.0, 0.5); let e = s.plate(&f, &TAKE, 0).events; s.after_play(&e); }
    let back: Match = DeJson::deserialize_json(&s.serialize_json()).unwrap();
    assert_eq!(s, back);
}
