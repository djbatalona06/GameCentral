# 02 · Technical Requirements

| Part | Choice | Why |
|---|---|---|
| Game drawing | Phaser 4 | Fast 2D with lights and particles, works on phones |
| Language | TypeScript, strict | Mistakes show up before you run it |
| Build | Vite | Starts in a second |
| Maps | Tiled `.tmj` files | Free visual editor; the game and the art tool read the same file |
| Art | Blender, driven by Python in `tools/` | One change to a map redraws that map |
| Sound | Web Audio, made live in `src/audio.ts` | No audio files to download or license |
| Offline and install | `vite-plugin-pwa` | Writes the service worker for us |
| Saves | IndexedDB | Bigger and safer than localStorage |
| Tests | Vitest for rules, Playwright for the real browser | |

**One rule holds it together:** `src/sim/` has the rules and knows nothing about graphics. It moves in fixed steps of 1/60 second with a seeded random number, so the same buttons always give the same result and tests can play whole missions in under a second. `src/view/` reads the rules and draws them. Nothing flows back.

**Depth without 3D:** the camera looks down at 55 degrees with no perspective. A point lands on screen at `x` across and `y·sin 55 − z·cos 55` down (`src/view/project.ts`). Blender uses the same sum, so the painted map and the invisible walls line up. Each building is cut out of the painted map again and drawn at its own depth, so Wren can walk behind it.

**Who does what in `src/sim/`:** `world.ts` works out where a push can take you (vault, ledge, swing, wall run, wire). `sim.ts` turns buttons into one move at a time, and any move can be broken off. `fight.ts` has blows, blocks and the takedown table. `guard.ts` is what one guard notices and does. `crowd.ts` is people in the street. `jobs.ts` is trouble you stumble on.

**Being noticed** is how much you stand out × how well you can be seen × how close you are. Running, climbing and fighting make you stand out; walking and crowds calm it. People standing in the way block the view.

**A big city on a small phone:** the city picture is 11,680 pixels wide, too big for one image, so it is cut into 1,040-pixel tiles. `src/view/scene.ts` fetches the ones just off screen and forgets the ones far behind. `CHUNK` must match in `tools/art.py` and `src/view/project.ts`.

**iPhone limits handled:** sound needs a tap first, screens can't be locked to sideways (we ask you to turn), no vibration, no install button (we show the steps), and storage may be cleared (we ask to keep it, and save codes are the backup).

**Safety:** `public/_headers` lets the page load only its own files. Save codes are checked field by field before use, because anyone can paste anything.

**Speed:** picture density is capped at 2x. Not yet measured on a real phone.
