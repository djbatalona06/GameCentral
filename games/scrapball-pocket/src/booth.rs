//! What the radio says. {who} is the player it happened to, {by} the one who did it.
const LINES: [(&str, &[&str]); 21] = [
    ("home_run", &["Out of the yard! {who} just paid for a new windscreen.", "The crane caught it. That still counts.", "{who} hit that into next Tuesday."]),
    ("single", &["{who} finds a gap and takes it.", "A clean one. Nobody dented."]),
    ("double", &["{who} takes two and asks for more.", "Off the hoardings! Two bags for {who}."]),
    ("triple", &["Three bags! {who} needs an oil change."]),
    ("catch", &["{by} plucks it out of the sunset.", "{by} waits. {by} yawns. {by} catches it.", "Straight into the bucket of {by}."]),
    ("force", &["{who} is out by a bumper.", "{by} makes it look like sweeping up."]),
    ("tag", &["{by} was standing there all along, {who}."]),
    ("double_play", &["Two outs for the price of one!", "Buy one, scrap one free."]),
    ("error", &["{by} had it. Then {by} had an idea.", "Butter on the glove of {by}. Real butter."]),
    ("strikeout", &["{who} swung at a ghost and missed.", "Three and gone. Sit down, {who}.", "{who} would like a word with the bat."]),
    ("walk", &["Four wide. {who} strolls."]),
    ("hbp", &["{who} took that one for the team. In the ribs."]),
    ("steal", &["Hands up who was watching {who}? Nobody."]),
    ("takeout", &["That was not a slide. That was a delivery."]),
    ("scrap", &["Somebody said something about somebody's truck."]),
    ("loaded", &["That ball is shinier than it was."]),
    ("wild_pitch", &["It slipped! Everybody run!"]),
    ("start", &["Evening, listeners. The sun is low and the hot pies are warm."]),
    ("break", &["Stretch your legs. Mind the scorpions."]),
    ("win", &["Put the kettle on. We won."]),
    ("lose", &["Same time tomorrow, and we never speak of this."]),
];
pub fn say(key: &str, who: &str, by: &str, turn: usize) -> String {
    let Some((_, l)) = LINES.iter().find(|l| l.0 == key) else { return String::new() };
    l[turn % l.len()].replace("{who}", if who.is_empty() { "The runner" } else { who }).replace("{by}", if by.is_empty() { "The glove" } else { by })
}
