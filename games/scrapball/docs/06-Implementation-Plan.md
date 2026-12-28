# 06 · Implementation Plan

**Status:** phases 1 to 7 done, phase 8 open.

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

## Phase 8: the phone checklist

- [ ] iPhone (Safari) and Android (Chrome): add to Home Screen, turn on airplane mode, open, continue a game.
- [ ] Sound starts after the first tap and stops when the phone locks.
- [ ] Nothing hides behind the notch or the bottom bar.
- [ ] Two phones on home Wi-Fi link from the nearby list.
- [ ] Two phones on one phone's hotspot, no mobile data, link by camera.
- [ ] A full game stays smooth and the phone does not get hot.
- [ ] Someone who has never seen it turns a double play within ten minutes.

## Ideas for later, not promised

Nine innings, a season, more clubs and parks, more dirty tricks, other dugout games.
