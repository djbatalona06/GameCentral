# 06 · Implementation Plan

| Phase | What | State |
|---|---|---|
| 1 | Rules with no graphics: walking, climbing, sight, sound, guards | Done |
| 2 | Maps in Tiled, and a robot that proves every goal can be reached | Done |
| 3 | Drawing, camera, touch, keyboard and controller | Done |
| 4 | Art tool: characters, city, title picture, icon | Done |
| 5 | Story, five missions, upgrades, extra goals | Done |
| 6 | Saves, save codes, offline, install tips, settings | Done |
| 7 | Sound and music | Done |
| 8 | Tests in a real browser, and proof every mission can be done unseen | Done |
| 8a | Running: ledges, wall runs, swinging, wires, jumping off at any moment, and a test that no patch of city is empty | Done |
| 8b | Blending in: standing out, people who gather, flee and block the view, three kinds of friend | Done |
| 8c | Fighting: blows, blocks, dodges, openings, a table of takedowns, shoves into walls, water and off roofs | Done |
| 8d | The last mission as a black box: four ways to find Vane, three tested ways to win | Done |
| 8e | The open city: six districts, jobs you find for yourself, story doors, a map | Done |
| 9 | Play on a real iPhone and a real Android phone | **To do** |
| 10 | Watch five new people play the tutorial without helping them | **To do** |

**Left out on purpose:** hands and feet that reach for the exact brick (the characters are painted frames, not live 3D models), a fight-back ally who follows you around, cloud saves, recorded voices, languages other than English.

**What to look for in phases 9 and 10**
- Does it stay smooth in heavy rain with six guards on screen? If not, lower the density cap in `src/main.ts` first.
- Is the time to block (`fight.parry` in `src/sim/tuning.ts`) fair with a thumb on glass? It was only tuned with a robot player.
- Do people find Run-to-climb without being told twice?
- Does the difficulty feel fair? Sight and hearing numbers are all in `src/sim/tuning.ts`.
