# Scrapball: Pocket

A mockup of [Scrapball](../scrapball) as a tiny pixel game you play with one thumb, holding the phone upright. It runs in a web browser and can be built as a normal program too.

**Made with:** Rust and [macroquad](https://macroquad.rs). No Godot, no Phaser, no picture or sound files for the ballpark. The game builds a real 3D world, then shrinks it down to fat pixels with ink outlines.

## How to play

| | What your thumb does |
|---|---|
| **Pitch** | Hold, slide to aim, let go when the ring turns gold |
| **Bat** | Hold, slide the gold sight to the ball, let go as the ring closes |
| **Field** | Tap a base to throw there. Gold means you can get them out |
| **Run** | GO or BACK |
| **Scrap** | Swipe the way the arrow points |

A mouse or keyboard works too: arrows to aim, Space to hold, 1 2 3 4 to choose.

## How to run it

You need [Rust](https://rustup.rs) and [Node](https://nodejs.org).

```bash
rustup target add wasm32-unknown-unknown
```

```bash
./build.sh
```

```bash
python3 -m http.server -d dist 4191
```

Then open http://localhost:4191. To run it as a normal program instead, use `cargo run --release`. On Linux that needs `libasound2-dev` for sound.

## How it is put together

| File | Job |
|---|---|
| `src/rules.rs` | The rulebook. Uses the club and tuning files from the original game |
| `src/live.rs` | One ball in play: who runs, who catches, who is out |
| `src/game.rs` | The match, written in the order it happens |
| `src/menu.rs` | Title, club picker and how-to cards |
| `src/show.rs` | The stage: camera, sparks, big words, your thumb |
| `src/gfx.rs` | Draws the 3D world and turns it into pixel art |
| `src/park.rs`, `src/body.rs`, `src/poses.rs` | The ballpark, the players and how they move |
| `src/canvas.rs` | Letters, boxes and rings, one pixel at a time |
| `src/chip.rs` | Makes every sound from maths |
| `src/booth.rs` | What the radio says |

## Checks

```bash
cargo test
```

This does three things. It replays 5 games pitch by pitch and checks they match the [JavaScript version](../scrapball-nightshift). It plays 400 fast games to be sure each one ends. Then robots with clumsy thumbs play 12 whole games, menus and all.

With the game running at the address above, this plays one more in a real browser and saves pictures to `shots/`:

```bash
npm install --no-save playwright
```

```bash
node tools/play.mjs
```

## Turning it into a phone app

The whole game is under 1 MB and works with no internet after the first visit. It can be added to a home screen today. For the app stores, wrap the `dist` folder with [Capacitor](https://capacitorjs.com), or build it for Android with [cargo-quad-apk](https://macroquad.rs/articles/android/).

## Left out of this mockup

Career, Bush Connect, pinch hitters, Sign Lift and the dugout games are still only in the original.
