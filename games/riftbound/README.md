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
npm run e2e        # phone play test (needs preview running)
```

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
