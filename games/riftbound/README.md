# Riftbound: Echoes of the Vale

An original pixel-styled 3D adventure. Explore a broken valley with a party of companion creatures, wake new ones at Resonance Shrines (no luck, no paid draws), fight with a Tactical Pulse that freezes time, and grow a home village that keeps working while you are away.

Built with three.js and TypeScript. Works on phones (landscape, touch) and computers (keyboard, mouse, gamepad). Installs as an app and plays offline.

## Run it
```bash
npm install
npm run dev        # play at the address it prints
npm test           # 24 rules tests
npm run build      # production build in dist/
npm run preview    # serve the build on port 4174
npm run e2e        # phone play test incl. offline (needs preview running)
npm run perf       # iPhone 16 load test (needs preview running), see docs/perf-report.md
npm run deploy     # build and upload to Cloudflare Workers (needs a Cloudflare login)
```

## Checks on every pull request
`.github/workflows/riftbound-ci.yml` runs three separate checks whenever a pull request touches `games/riftbound/`:
1. **Rules, types and build:** unit tests, TypeScript, production build, Cloudflare dry run.
2. **Phone play test (incl. offline):** the e2e test, with screenshots saved as an artifact.
3. **Load test (iPhone 16 size):** fails if draw calls or triangles go over budget; the results table is on the check's summary page.

## Where it is published
- **Cloudflare Workers:** `wrangler.jsonc` serves `dist/` as static files. `riftbound-deploy.yml` deploys on every push to main once the repository has a `CLOUDFLARE_API_TOKEN` secret (add `CLOUDFLARE_ACCOUNT_ID` only if the token reaches several accounts). It can also be started by hand from the Actions tab.
- **GitHub Pages:** `/GameCentral/riftbound/`, built by the website workflow next to Meridian.

## Controls
| | Desktop | Phone |
|---|---|---|
| Move | WASD | Left thumb stick (appears where you touch) |
| Look / zoom | Drag mouse / wheel | Drag right side / pinch |
| Attack, skill | F or click, Q | Attack, skill buttons |
| Roll, jump, use | Shift, Space, E | Buttons |
| Tactical Pulse | R | Pulse button (when the meter is full) |
| Switch character | 1 to 4 | Tap a party card |
| Camera, menu | V, M | 3rd/1st, Menu |

## Where things are
```
src/sim/      game rules (no graphics) · tested in tests/unit
src/data/     the 100 companions, biomes, enemies, stations
src/render/   three.js world, models, camera
src/ui/       HTML screens (screens/*.html) and the UI code
src/styles/   one CSS file with all design tokens
docs/         01 PRD · 02 TRD · 03 App Flow · 04 UI/UX · 05 Data Schema · 06 Plan
```

## Original work
Inspired by the feel of tactical-pause action games and sandbox crafting games, but every character, name, creature, story line and piece of art here is new.
