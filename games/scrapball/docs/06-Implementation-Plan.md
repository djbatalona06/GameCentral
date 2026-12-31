# 06 · Implementation Plan

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Status:** version 1 (phases 1 to 7) and version 2 (phases 9 to 14) are done. Phase 8, real phones, is open.

Each phase ends with a check that has to pass before the next one starts.

| # | Phase | What it makes | How it is checked |
|---|---|---|---|
| 1 | Rules | Match state, dice, count, outs, runs, Grudge (`src/core/`) | `rules_test`: 149 checks |
| 2 | Live play | Ball flight, fielders, runners, throws, double plays | `live_test`: 364 checks |
| 3 | Balance | Numbers in `src/data/tuning.json` | `season_test`: hundreds of computer games; runs, double plays and scraps per game stay in range |
| 4 | The match | Turns, saving, CPU players, two seats (`src/app/`) | `app_test`: whole games by robot, alone and linked, with a player leaving at five different moments |
| 5 | Pictures and sound | Everything drawn and played by code in `tools/` | Looked at by eye |
| 6 | Screens and controls | `src/stage/`, `src/ui/` | `npm run test:e2e`: real touches in a phone-sized browser |
| 7 | Web, offline, Bush Connect | `web/`, `api/`, `scripts/` | Offline launch, update, and three ways of linking, each played in two browsers |
| 8 | Real phones | Nothing new; fixes only | The list below |

## Version 2

| # | Phase | What it makes | How it is checked |
|---|---|---|---|
| 9 | Foundations | Save layout 2, one rating function | Old saves still load; upgrades change every rule |
| 10 | Pitching and hitting | Meter, landing mark, swing types, difficulty, bullpen | `rules_test`, `app_test`; run totals stay in range on each difficulty |
| 11 | Cameras | Five views and the home run replay | `app_test` checks the zone sits over the plate; `every camera` and `home run replay` in the browser |
| 12 | Dugout and practice | Any fielder, sit out, four mini games | `the dugout` and `practice` play every game with real touches |
| 13 | Clubs | Eight clubs, one picture sheet | Every club is complete and within 6% of the others |
| 14 | Career | Season, playoffs, upgrades, trophies, spare copies | `career_test` plays 90 seasons; `career` plays one in the browser, then restores it from a file |

## Version 3: the show update

All of the show plan (`07-The-Show-Update.md`), plus the dogs, cities, tantrums and contact meter.

| # | Phase | What it makes | How it is checked |
|---|---|---|---|
| 15 | SWITCH, bench, spectate | Save layout 3, `Data.batter` and `Data.fielder` read the lineup | Old saves load; nobody returns; `the bench`, `spectating at bat` and `switch to the nearest fielder` in the browser |
| 16 | Perfect swings | `Rules.quality`, `LivePlay.safe` | 960 perfect hits with nobody out, then the same balls with greedy runners |
| 17 | The show | `tantrum.gd`, `dog.gd`, `tools/dogs.js`, `tools/cities.js` | `taking strike three badly` plays all ten |
| 18 | Jointed players | `rig.gd`, `poses.json` | `app_test`: 400 random moves, no joint jumps 12 pixels in a frame (batter in the wide view) |
| 19 | Live park, gliding camera | `park.gd`, `cam.gd`, two shaders | `app_test`: the glide never leaps and lands exactly; in the browser, the camera is read on every frame of a live play |

## Phase 8: the phone checklist

- [ ] iPhone (Safari) and Android (Chrome): add to Home Screen, turn on airplane mode, open, continue a game.
- [ ] A long fly ball stays smooth on a mid-range phone (aim for 60 frames a second). The park is now drawn live, so this matters more than before.
- [ ] Sound starts after the first tap and stops when the phone locks.
- [ ] Nothing hides behind the notch or the bottom bar.
- [ ] Two phones on home Wi-Fi link from the nearby list.
- [ ] Two phones on one phone's hotspot, no mobile data, link by camera.
- [ ] A full game stays smooth and the phone does not get hot.
- [ ] The three-tap meter and all five cameras feel right with real thumbs.
- [ ] SAVE A COPY and RESTORE work from the home screen on an iPhone.
- [ ] Someone who has never seen it turns a double play within ten minutes.

## Ideas for later, not promised

Nine innings, more parks, more dirty tricks, a season for two phones.
