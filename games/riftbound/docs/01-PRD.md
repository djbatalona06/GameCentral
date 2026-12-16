# 01 · Product Requirements: Riftbound, Echoes of the Vale

## In one sentence
Riftbound is an original pixel-styled 3D adventure where you explore a broken valley, wake up companion creatures at shrines, fight alongside them, and build a home village that keeps working while you are away.

## Who it is for
- Players who like collecting a big cast of creatures but are tired of paying for random draws.
- Phone players who want real 3D exploration in short sessions, plus PC players with keyboard, mouse or a gamepad.
- People who enjoy idle games but want something to actually *do* when they open the app.

## The promise (what makes it different)
1. **No luck, no paid summons.** Every companion has a fixed recipe shown up front. You always know what you are working toward.
2. **A real world to walk around.** One connected island in four biomes, not a menu of stages.
3. **Fights you can slow down.** Tactical Pulse freezes the fight, shows what each enemy is about to do, and lets you queue skills.
4. **A home that pays you back.** Companions you station at Hearthstead keep gathering while you are offline, for up to 6 hours.
5. **Paid once.** The plan is a premium price with nothing to buy inside the game.

## Inspirations and the line we do not cross
Inspired by the *feel* of Arco (tactical pause, readable enemy intent) and Terraria (gathering, building, biomes). Riftbound uses none of their characters, story, names, art, music or levels. All 100 companions, the world and all text are written fresh for this game.

## Scope of this first slice (what is in the repo now)
| Area | In this slice |
|---|---|
| Companions | All 100 defined in data (30 Common, 24 Uncommon, 18 Rare, 14 Epic, 10 Legendary, 4 Mythic). 12 fully playable. 3 starters. The other 88 appear in the Companion Book as "still asleep". |
| World | One island, 4 biomes (Verdant Hollow, Glass Dunes, Mycelium Deep, Skyshard Peaks), 4 Resonance Shrines, 24 lore stones, 23 enemy camps, 160 gatherable nodes. |
| Combat | Real-time attacks, a roll, jump, one skill per character, 3 enemy kinds with telegraphed attacks, status effects (burn, slow, root, stun), Tactical Pulse. |
| Camera | Third person and first person, switch any time. Switch which character you control any time. |
| Idle | 5 stations at Hearthstead, 5 upgrade levels each, offline rewards capped at 6 hours. |
| Platform | Installable web app (PWA) that works offline, saves to the device, phone and desktop controls. |

## Out of scope for now
Cloud saves, accounts, multiplayer, building your own structures, the remaining 88 companion kits, story quests, voice, music tracks, store releases.

## How we know it works
- A new player finds their first shrine and summons a 4th companion inside 15 minutes.
- Phone players can do everything with touch only, with no overlapping buttons in landscape.
- 60 frames per second on a mid-range phone at the "Chunky" pixel setting.
- Coming back after a night away always shows an "away rewards" summary, and the numbers never exceed 6 hours' worth.
- The automated checks pass: `npm test` (24 rules tests) and `npm run e2e` (9 phone play checks).
