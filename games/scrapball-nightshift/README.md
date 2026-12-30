# Scrapball: Night Shift

A mockup of [Scrapball](../scrapball) as a big, bright, night-time TV broadcast. It runs in a web browser.

**Made with:** JavaScript and [Three.js](https://threejs.org). No Godot, no Phaser, no 3D model files. The stadium, the players and the crowd are all built by code when the game opens.

## What you can do

- Pick any of the 8 clubs, a rival, a difficulty, and Full Scrap or Clean rules.
- Play a real three-inning game: pitch, bat, field, run and steal.
- Cheat: load up the ball, lean in to a pitch, or take out the fielder at second.
- Fill the Bad Blood bar and the benches empty.
- Watch your home runs again in slow motion.
- Close the game half way. It remembers.

## How to run it

```bash
npm install
npm run dev
```

Then open the address it prints. On a phone, turn it sideways.

## How it is put together

| File | Job |
|---|---|
| `src/rules.js` | The rulebook. Only maths, no pictures. Uses the club and tuning files from the original game |
| `src/live.js` | One ball in play: who runs, who catches, who is out |
| `src/poses.js` | How people stand and move |
| `src/people.js` | Builds each player and bends their elbows and knees |
| `src/park.js` | The stadium, junkyard, crowd, sky and scoreboard |
| `src/view.js` | Camera, lights and lens effects |
| `src/fx.js` | The ball, dust, sparks and fireworks |
| `src/hud.js`, `src/style.css` | Score, buttons and menus |
| `src/controls.js` | Touch, mouse and keyboard |
| `src/game.js` | Runs the show from first pitch to last |

## Checks

```bash
npm test
```

This plays 300 games, computer against computer, to make sure they still feel like baseball. It also replays 5 saved games and checks every pitch comes out the same.

```bash
npm run build && npm run preview
```

```bash
npm run test:play
```

Run that last one in a second window. A robot plays one whole game in a real browser and saves pictures to `shots/`.

## Turning it into a phone app

The finished game is about 1.6 MB and works with no internet after the first visit. It can be added to a home screen today. For the app stores, wrap the `dist` folder with [Capacitor](https://capacitorjs.com).

If a phone is slow, the game lowers its own picture quality until it is smooth.

## Left out of this mockup

Career, Bush Connect, pinch hitters, Sign Lift and the dugout games are still only in the original.
