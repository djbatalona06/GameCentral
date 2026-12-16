# 02 · Technical Requirements

## Stack
| Piece | Choice | Why |
|---|---|---|
| 3D engine | three.js r187 | Small, already used across this repo, full control over a pixel look. The original plan named Babylon.js; three.js was chosen to match GameCentral and the three.js repo used for reference. |
| Language | TypeScript 7, strict | Catches mistakes before the game runs. |
| Build | Vite 8 | Fast dev server, small production bundle, `?raw` imports for HTML templates. |
| Tests | Vitest 5 (rules), Playwright (play test) | Rules are tested without a browser; the e2e test plays on a phone-sized screen. |
| Storage | IndexedDB (tiny wrapper in `src/storage/db.ts`) | Survives reloads, works offline, falls back to memory if blocked. |
| Offline | Hand-written service worker `public/sw.js` | Pages: network first. Hashed assets: cache first. |
| Audio | Web Audio, synthesised sounds | No audio files to license or download. |

No other runtime dependencies. `three` is the only package shipped to players.

## Architecture: three layers that never mix
```
src/sim/     pure TypeScript game rules. No three.js, no DOM. Runs at a fixed 60 steps per second.
src/render/  three.js. Reads the sim every frame, never changes it.
src/ui/      HTML templates (.html files with only HTML) + CSS + a UI class that reads the sim
             and sends player choices back through a few sim methods.
src/main.ts  glue: loads the save, runs the loop, routes input, autosaves.
```
Because the rules do not touch the screen, the same code runs in tests, and offline rewards use the exact function the live game uses.

### The game loop
1. Read input (keyboard, mouse, touch stick, gamepad) into one `InputFrame`.
2. Step the sim in fixed 1/60 s chunks (`GameSim.step`). Tactical Pulse slows this by changing `timeScale`.
3. The sim emits `SimEvent`s (hit, heal, levelup, shrine found...). The view turns them into effects, the UI turns them into toasts, numbers and sounds.
4. Render one frame.

## Camera architecture (`src/render/CameraRig.ts`)
- One camera that blends between third person and first person with a `blend` value from 0 to 1 over 0.35 s, so switching never "pops".
- Third person: orbit at a chosen distance behind the active character. The camera checks the ground height along its ray and moves in so it never goes underground.
- First person: sits at the active character's eye height; that character's model is hidden.
- Zoom (wheel or pinch) all the way in switches to first person; zooming back out leaves it.
- Optional auto-follow slowly swings the camera behind you while you run.
- Movement is always relative to the camera (`rig.basis()` gives forward and right).

## System contracts (the promises each part keeps)
| System | Input | Output | Rule it must keep |
|---|---|---|---|
| `summoning.canSummon` | companion id, save | ok or a list of reasons | Never random. Same save always gives the same answer. |
| `idle.produce` | stations, seconds, open biomes | items + xp | Producing 3600 one-second chunks equals one 3600-second chunk. |
| `idle.offlineSeconds` | last seen, now | seconds | Capped at 6 hours. A clock that went backwards gives 0. |
| `save.migrate` | anything | a valid `SaveData` | Never throws. Clamps numbers, drops unknown companions, removes duplicate assignments. |
| `GameSim.resolvePulse` | queued skills | skill events | Queued skills fire 0.22 s apart and ignore cooldowns once; enemy wind-ups get +0.5 s. |
| Biome gates | owned companion count | can or cannot walk in | Dunes needs 4 companions, Mycelium 6, Skyshard 8. |

## Pixel look
`renderer.setPixelRatio(pixelHeight / innerHeight)` renders at a low height (270, 360 or 540 rows) and CSS `image-rendering: pixelated` scales it up with crisp edges. Models are merged, flat-shaded, vertex-coloured low-poly meshes (one draw call per model; props use `InstancedMesh`).

Colour lightness changes go through `shiftHSL` in `src/render/geo.ts`, which works in sRGB. three.js's own `offsetHSL` works in linear space, where dark colours sit near zero and turn black when darkened.

## Performance budget
- Draw calls under 150 in a busy scene.
- Sim step under 1 ms with 40 actors.
- First load under 200 KB gzipped (currently about 175 KB JS + 4 KB CSS).

## Testing
- `npm test`: data shape (100 companions, rarity split, 12 kits), idle maths, world layout, combat, pulse, summoning, saving, repair of broken saves.
- `npm run e2e` (needs `npm run build` and `npm run preview` running): title, start, stick movement, character switch, camera switch, Companion Book, save and Continue, no page errors. Screenshots go to `tests/e2e/screenshots/`.
- `npm run perf`: iPhone 16 sized load test with four stress scenes; budgets of 150 draw calls and 300,000 triangles. Results and method: `docs/perf-report.md`.
- The `?test` address flag exposes a read-only `window.__riftbound` (and per-frame work timings) for the automated tests only.
- All three run on every pull request through `.github/workflows/riftbound-ci.yml`.

## Hosting
- **Cloudflare Workers** (static assets, no server code): `wrangler.jsonc`. `public/_headers` makes `sw.js` always re-checked and fingerprinted `assets/*` cached forever.
- **GitHub Pages**: a copy under `/GameCentral/riftbound/`.
- Both serve the same `dist/`; the game uses relative paths (`base: "./"`), so it works at any address.
