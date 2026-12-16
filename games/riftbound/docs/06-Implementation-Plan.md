# 06 · Implementation Plan

Built in phases. Each phase ends with something you can play and a check that proves it.

## Phase 0: Foundations ✅
- [x] Vite + TypeScript + three.js project in `games/riftbound/`, same layout as Meridian.
- [x] Fixed-step loop, sim / render / ui split, IndexedDB store, service worker, manifest and icons.
- **Check:** `npm run build` passes, the app installs and opens offline.

## Phase 1: The world ✅
- [x] Height-map island with 4 biomes by angle and distance, water, fog that blends between biomes.
- [x] Seeded placement of props, resource nodes, enemy camps, shrines and lore stones.
- [x] Hearthstead village with 5 station huts and a campfire.
- [x] Rift barriers that open as you own more companions.
- **Check:** world tests (same seed = same island; every biome has a shrine, camps, nodes, lore).

## Phase 2: Moving and seeing ✅
- [x] Keyboard, mouse, touch stick, look-drag, pinch, gamepad.
- [x] Third and first person camera with smooth blending and ground collision.
- [x] Switch which party member you control.
- **Check:** e2e moves with the stick, switches character and camera.

## Phase 3: Fighting ✅
- [x] Basic attacks (melee and ranged), roll, jump, one active skill per character.
- [x] Effects: damage shapes, heal, shield, taunt, dash, buff, reveal; statuses burn, slow, root, stun.
- [x] Three enemy kinds with idle, chase, wind-up, recover and return states, and visible attack circles.
- [x] Follower AI with optional auto-skills; downed allies revive after a fight.
- [x] Tactical Pulse: freeze, read intents, queue skills, resume.
- **Check:** sim tests for movement, defeating an enemy, pulse freeze and resolve.

## Phase 4: Companions and summoning ✅
- [x] 100 companions in data, 12 with full kits, 3 starters.
- [x] Shrines list companions with exact recipes; no randomness.
- [x] Level, bond and mastery growth.
- [x] Companion Book with portraits and silhouettes.
- **Check:** data tests (counts, kits, no dashes) and summon rules tests.

## Phase 5: Hearthstead idle loop ✅
- [x] 5 stations, assignment, role bonuses, 5 upgrade levels.
- [x] Online ticking and offline rewards through the same function, capped at 6 hours.
- [x] Away rewards screen.
- **Check:** idle tests (cap, clock going back, 1 h = 3600 × 1 s, no double pay).

## Phase 6: Polish and proof ✅
- [x] HUD, menu, shrine, pulse, away screens built from HTML-only templates.
- [x] Settings incl. accessibility; export, import, reset.
- [x] Synthesised sound effects.
- [x] Phone landscape layout check, e2e smoke test with screenshots.

## Phase 7: Next content (not started)
1. **More kits:** write kits for the next 12 companions (Uncommon and Rare first). Each is a data change plus a test.
2. **Music:** one calm loop per biome, crossfaded by the fog weights.
3. **Quests:** a light quest log ("Find the Dunes shrine", "Upgrade the Grove Camp to Lv 2").
4. **Building:** let players place simple decorations at Hearthstead using gathered materials.
5. **Boss per biome:** a large telegraphed enemy that guards each shrine's Epic companion.
6. **Cloud save:** the tables in doc 05, behind an optional sign-in.
7. **Store builds:** wrap the PWA for iOS and Android the way Meridian plans to.

## Task hierarchy for adding one playable companion (the most common future task)
1. `src/data/companions.ts`: add a `KITS` entry (personality, passive, active effects, idle bonus, cost, requires, lines).
2. Run `npm test`. The data test now expects one more playable companion; update that number.
3. `npm run dev`, summon it at its shrine, try its skill on a camp.
4. Tune numbers until it feels right; keep its role clear.
5. Commit with a plain message such as "Wake up Sunflick (Uncommon Light Support)".
