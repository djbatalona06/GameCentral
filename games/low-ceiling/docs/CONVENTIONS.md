# Map conventions

Maps are `src/levels/m0.tmj` to `m5.tmj`, and the open city in `city.tmj`. Open them in [Tiled](https://www.mapeditor.org) (free). One grid square is one unit, about 1.2 metres. One storey is 1.5 units.

`z` is always counted in storeys: 0 is the street, 2 is the roof of a two-storey building.

| Type | Shape | Properties |
|---|---|---|
| `building` | box | `levels` 1–3 · `skin` brick, concrete, cedar, metal, glass · `sign` · `signColor` teal, amber, magenta |
| `prop` | box, named by kind (crate, wall, van, planter, dumpster, rock, log, boat, bough …) | `tall` in units · `z` · `hide` true if Wren can get inside · `skin` |
| `water` | box | Nobody can stand here. Pools must not overlap |
| `light` | ellipse | `z` · seen faster inside |
| `puddle` | ellipse | `z` · louder steps |
| `crowd` | box | `z` · walk here to blend in |
| `guard` | line of patrol points | `archetype` walker, spotter, drone, auditor, target · `z` · `wait` seconds at each point · `loop` · `face` degrees, 90 is toward the camera |
| `objective` | point, named by id | `kind` take, tamper, target · `step` order, same number means any order · `label` · `secs` · `z` |
| `hint` | point | `text` with `{RUN}` style button names · `r` size · `z` |
| `letter` | point, named a, b, c | `text` · `z` |
| `spawn`, `exit` | point | `z` |
| `pipe` | point just outside a wall | Leads to that building's roof |
| `zip` | line, start to end | `z` at the start, `to` at the end. The end must be lower |
| `bar` | point over a gap | `z` · Wren swings on it |
| `helper` | point, named busker, dockhand or runner | `z` · busker gathers a crowd, dockhand fights, runner leads guards away |
| `job` | point, or a line for `follow` and `dash`, named by id | `kind` listen, watch, read, question, brawl, follow, dash · `clue` said when found · `end` said when done · `pay` · `secs` · `r` · `z`. For question and brawl, give the guards the job's name |
| `door` | point, named by mission id | City only. Starts that mission |
| `private` | box | City only. Guards mind you being here |
| `district` | box, named | City only. Shown on the map |
| `quiet` | box, named | City only. Meant to be empty, so the density test skips it |
| `lamp`, `tree`, `mast`, `road` | scenery | |

Map properties: `dry` and `wet` (seconds of drizzle and downpour), `firstRain`, `par` (the Quick time), `open` (true for the city).

If a mission has any `job`, its target is not marked until one is done or the target is in plain sight.

**After changing a map**
1. `npm test`. It proves every goal can be reached, nobody can get stuck, guards can walk their patrol, and the mission can be finished unseen.
2. If you moved a building, prop or water, redraw it: `.art/bin/python tools/art.py m3`. Moving guards, goals, jobs, friends, bars or wires needs no redraw. The city takes about half an hour: `.art/bin/python tools/art.py city`.

**Code:** rules go in `src/sim/`, drawing in `src/view/`. Numbers that change how the game feels go in `src/sim/tuning.ts`. Words go in `src/story.ts`.
