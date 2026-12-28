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
| 9 | Play on a real iPhone and a real Android phone | **To do** |
| 10 | Watch five new people play the tutorial without helping them | **To do** |

**Cut from version 1:** cloud saves, recorded voices, languages other than English.

**What to look for in phases 9 and 10**
- Does it stay smooth in heavy rain with six guards on screen? If not, lower the density cap in `src/main.ts` first.
- Do people find Run-to-climb without being told twice?
- Does the difficulty feel fair? Sight and hearing numbers are all in `src/sim/tuning.ts`.
