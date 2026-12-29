# Low Ceiling: the open-world update

**Goal in one line:** a huge flooded region you cross however you like, seen from behind Wren's shoulder, where missions are things you *may* visit.

Low Ceiling stays an original game. It borrows the *kind* of play found in Assassin's Creed and GTA, never their names, characters, art or maps.

## Read this first: where we are starting from

This plan sits **on top of pull request #21**, which is not merged yet.

| You asked for | In #21 | Still to build |
|---|---|---|
| Parkour | Hang, wall run, swing bars, zip wires | Keep |
| Assassin abilities | Blend into crowds, block and dodge, takedowns from above, below, behind and from hiding | **A scouting sense, leap into water, masts that reveal the map** |
| Camera behind the head | Top-down | **All of it** |
| Weapons, inventory, shops | A few upgrades bought with favours | **All of it** |
| Large world that loads as you move | City of about 175 x 89 metres; pictures load in pieces | **A much bigger world** |
| Transportation | On foot | **All of it** |
| Free roam first, missions optional | City with 11 small jobs | **Activities across the region** |

## 1. PRD: what and for whom

**Player:** someone who likes wandering: seeing what is over the next roof, taking a boat to a town, doing a job only if it looks fun.

**Pillars**
1. **Movement is the game.** Getting somewhere should be fun with no mission at all.
2. **The world is open from the start.** No invisible walls, no required order.
3. **Assassin tools reward patience:** height, crowds, hiding places.

**Done when**
1. The camera sits above and behind Wren and can be swung by thumb, mouse or right stick.
2. The region is at least 2 x 2 km with 4 towns, and you can cross it without a loading screen.
3. Memory use stays flat on a 10 minute drive across the map, on a mid-range phone, at 30 fps or better.
4. You can buy a weapon in a shop, see it in your inventory, equip it and use it.
5. You can walk, drive, sail and take a ferry.
6. An hour of play is possible without starting a mission.

**Not doing (yet):** multiplayer, interiors for every building, traffic laws, a wanted-star system beyond today's guard alert.

**First person** is a later switch (the same 3D world, camera moved to the eyes). Over-the-shoulder comes first because you need to see ledges to climb them.

## 2. TRD: technology

**The big decision: move the picture from painted 2D to live 3D with Babylon.js.**

Why the current method cannot do this:
- Every building is painted from one fixed overhead angle, so the camera cannot turn.
- Today's city is about 2 MB of pictures and takes half an hour to paint. A 2 x 2 km world is about 250 times the area: hundreds of megabytes and days of painting.

Why this is less work than it sounds:
- The map is already simple boxes (`src/levels/city.tmj`: 63 buildings with a number of storeys, plus props). 3D shapes can be built from that data on the phone.
- The rules (`src/sim/`) never draw anything, so they mostly stay.
- **Meridian, in this same repo, already uses Babylon.js.** Reuse its third-person camera, jointed characters (`render/Figure.ts`), character movement, weapons (`sim/combat/weapons.ts`), touch controls and frame-rate governor. Its vehicle runs on a fixed track, so free driving is new work.

Phaser is removed at the end of the change, not before.

**Loading the world as you move**
- Cut the world into cells of 64 x 64 squares (about 77 m). Each cell is one small file.
- Keep the 3 x 3 cells around Wren fully alive. Draw the next ring as plain low-detail blocks. Throw away everything farther.
- Guards, crowds and vehicles only think in live cells (the city already freezes guards more than 26 squares away).
- Build at most one cell per frame so there is no stutter.
- At 2 km the normal coordinates are precise enough. Babylon's "floating origin" is only needed for much larger worlds.

## 3. App flow

```
Title -> Continue -> THE WORLD (no menu in between)
THE WORLD -> Map (waypoint, ferry) | Inventory (equip) | Pause
          -> walk into a shop  -> Buy / Sell -> THE WORLD
          -> walk up to a vehicle -> Drive / Sail -> get out -> THE WORLD
          -> walk to a door or job -> optional mission -> back where you were
```

## 4. UI/UX

- **Camera:** over the right shoulder; pulls back when running, driving or climbing; never passes through walls. Camera-relative movement: pushing up means "away from the camera".
- **Screen:** left thumb moves, right thumb swipes to look. Buttons only appear when usable. Small compass strip instead of a permanent mini-map.
- **Weapon wheel:** hold to open, time slows.
- **Scouting sense:** hold to tint guards, targets and climbable ledges through walls.
- **Comfort:** sensitivity, invert look, field of view, motion reduction. 3D cameras can cause motion sickness, so these are required, not extras.

**Assassin abilities**

Already in #21: drop takedown from above, ledge pull from below, pulling a guard into a hiding spot, shoving into water or over an edge, blending into crowds. A closer camera should make these much easier to notice.

| New ability | How it works |
|---|---|
| Scouting sense | Hold to tint guards, targets and ledges |
| Leap into water | A safe dive from any height into the flood |
| Masts | Climb one to put its district on the map (the city already has a mast) |

**Weapons** (all knock out, keeping today's "nobody dies" story): hook-blade, baton, smoke pellet, chirper (already in the game), sleep darts, grapple line.

**Getting around**
| Ride | Where |
|---|---|
| Feet, ledges, zip wires | Everywhere |
| Bike | Streets and bridges |
| Van | Roads between towns |
| Skiff | Flooded streets and channels |
| Ferry | Fast travel between docks you have visited |

**Things to do:** courier runs, boat races, passenger fares, crowd jobs, hidden letters, masts, and the story missions behind their doors.

## 5. Data

Everything stays on the device. There is no server and no account.

**World files**
| File | Holds |
|---|---|
| `world/index.json` | Cell size, districts, towns, docks, shops |
| `world/c_<x>_<y>.json` | That cell's buildings, props, water, guards, crowds, jobs |

**Game tables** (in code, like `UPGRADES` today)
| Table | Fields |
|---|---|
| `ITEMS` | id, name, kind (weapon, tool, supply), price, max carried |
| `VEHICLES` | id, name, land or water, top speed, seats, price |
| `SHOPS` | id, cell, position, item ids sold |

**Save game, version 2 to 3** (old saves move forward automatically, like 1 to 2 did)
| New field | Meaning |
|---|---|
| `inventory` | item id to how many |
| `equipped` | up to 4 item ids |
| `vehicles` | owned vehicles and where each was left |
| `docks`, `masts` | found so far |

`progression.currency` (favours) stays the money. Loaded saves are checked field by field, as they are today.

## 6. Implementation plan

| Phase | Build | Check before moving on |
|---|---|---|
| 0 | Merge #21. **Spike:** today's city as 3D boxes with the Meridian camera, Wren walking | 30 fps on a real phone. If not, stop and rethink |
| 1 | All of today's movement, takedowns and guards in 3D | Existing rules tests pass; all six levels finish |
| 2 | Split the world into cells and stream them | Scripted 10 minute crossing: memory stays flat |
| 3 | Items, inventory, shops | Test: buy, equip, use, save, reload |
| 4 | Bike, van, skiff, ferry | Test: each can be driven and cannot enter the wrong ground |
| 5 | New towns and countryside, one district at a time | Map checker: everything reachable, nobody can get stuck |
| 6 | New abilities, activities, remove Phaser and painted tiles | Hour of free play with no mission |

Phase 0 is small on purpose: it proves the riskiest idea before any rewrite.

## Open questions

1. Is losing the painted look acceptable to get a camera behind Wren?
2. Should weapons knock out (keeps the story) or be lethal (closer to Assassin's Creed)? This plan assumes knock out.
3. Is 2 x 2 km the right first size?

## Sources

- [Babylon.js large world rendering](https://github.com/BabylonJS/Documentation/blob/master/content/features/featuresDeepDive/scene/large_world.md): the floating origin note in section 2.
