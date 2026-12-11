# Movement and terrain

How Ines moves through the world, and how the hills around each level are stored and drawn. Two
open-source projects inspired this, and both are MIT-licensed:

- **[Jolt Physics](https://github.com/jrouwe/JoltPhysics)**: its `CharacterVirtual`
  (`Jolt/Physics/Character/CharacterVirtual.cpp`) is the model for our character motor.
- **[Terrain3D](https://github.com/TokisanGames/Terrain3D)**: its height-map storage
  (`src/terrain_3d_data.cpp`) and its shaders (`src/shaders/`) are the models for our heightfield and
  terrain look.

Neither runs in the game as-is (Jolt is C++, Terrain3D is a Godot add-on). We rewrote the ideas in
TypeScript: no WebAssembly, nothing extra to download, and every piece has unit tests.

## 1. The character motor (`src/sim/physics/CharacterMotor.ts`)

**In plain words.** Before, Ines was a box that moved one direction at a time (first sideways, then
forwards, then up and down). That made walls feel sticky when you ran into them at an angle, made
her hop down ramps, and threw her off moving platforms when she jumped. Now she is a rounded capsule
that looks at everything touching her at once, works out the best way to slide, and holds onto the
floor the way characters do in big 3D games.

**How it works** (Jolt's names in brackets):

1. **Contacts** (`GetContactsAtPosition`). Find every wall, floor and ramp within a few centimetres
   of her body. She is kept `padding = 0.02 m` away from everything, and things up to
   `predictive = 0.1 m` away are already counted, so fast movement doesn't punch through.
2. **Constraints** (`DetermineConstraints`). Each contact becomes a flat plane she may not cross. A
   slope steeper than `maxSlope` (50°) is treated as a straight wall, so she can't run up it.
3. **Solve** (`SolveConstraints`). Move until the first plane is hit, slide along it with what's
   left of the step, and repeat (up to 15 times). Where two planes meet in a crease, she slides along
   the crease (the cross product of the two plane normals). Things she's already slightly inside push
   her out gently (`penetrationRecovery`) instead of popping her.
4. **Check** (`MoveShape`). Sweep the capsule along the solved path, in case something thin was
   missed. Box edges are swept exactly round, using "conservative advancement": step forward by the
   exact gap to the box until touching. Without this she could stand on thin air up to one radius
   past a box's edge.
5. **Ground** (`UpdateSupportingContact`). Decide whether she stands on ground, on a too-steep
   slope, or in the air, plus the ground's slope and speed (for moving platforms).
6. **Stick to floor** (`StickToFloor`). If she walked off a step or over the top of a ramp and isn't
   moving up, look up to `stepHeight` (0.4 m) down for floor and put her on it. This is what stops
   the hopping. Like Jolt, it checks the speed she *asked* for, not the distance she moved, and right
   after snapping it ignores whether she is "moving away" from the floor (running downhill always is).
7. **Stairs** (`WalkStairs`). When she pushes into something too steep, try: lift by up to 0.4 m,
   step forward, come back down. If she lands on walkable ground, keep it. That climbs a 0.35 m
   kerb but not a 0.5 m block.

`PlayerController.moveAndCollide` still has the same signature, so walking, swimming, sliding,
rolling and wind all use the motor without other changes. It still fills in `grounded` and
`lastWall`, and the wall normal now comes from the real contact, so wall jumps work on angled walls.

**Feel tuning** (`TUNING.player` in `src/config/tuning.ts`):

| Setting | Value | What it does |
|---|---|---|
| `groundAccel` | 40 m/s² | Speeding up |
| `groundDecel` | 52 m/s² | Stopping when you let go: a little crisper than speeding up |
| `groundTurnAccel` | 64 m/s² | Reversing: turning around doesn't feel like steering a boat |
| `airAccel` | 14 m/s² | Steering in the air |
| `maxSlopeDeg` | 50° | Steepest walkable slope (the steepest ramp in any chapter is 23°) |
| `stepHeight` | 0.4 m | Highest step she walks up, and how far she reaches down to stay on the floor |

Speeding up works on the whole velocity, not x and z separately, so diagonal movement feels the same
as straight movement.

**Moving platforms.** `GameSim.updateMovers` records each platform's speed
(`world.groupVelocity`, `player.groundVelocity`). Jumping off keeps that speed (`airCarry`), as in
Jolt, and landing clears it.

**Not changed this round.** Enemies still move on their navigation grid. The "jump cut" (letting go
of jump early for a shorter hop) was left out: touch players often tap jump quickly, and a shorter
hop could make them miss gaps the levels were designed around.

## 2. The heightfield (`src/sim/world/Heightfield.ts`)

**In plain words.** The hills around each level are a 3D model made in Blender. Asking a model "how
high is the ground here?" means searching thousands of triangles. Terrain3D's trick is to also keep
the ground as a grid of heights, like a map with a number written in every square, so the answer is
one quick lookup.

- `height(x, z)`: blends the four nearest grid heights (bilinear). Holes are `NaN`.
- `normal(x, z)`: the slope there, from the neighbouring heights (central differences).
- `raycast(origin, dir, maxT)`: steps along a ray half a cell at a time, then narrows down the hit
  by halving (bisection).
- File format `MHF1`: a 32-byte header, then one 16-bit number per cell (0 = hole). About 1 cm
  precision.

**Baking.** `npm run heightfields` (`scripts/bake-heightfields.mjs`) reads each
`public/assets/terrain/chNN.glb`, finds the grid points inside every triangle (seen from above),
and writes `chNN.height.bin`. The grid covers the playable area plus 60 m, at 2 m per cell, which
is 26–123 KB per chapter. Run it again whenever the terrain is re-made (`npm run terrain`).

**What uses it.** `World.raycast(..., { terrain: true })`:

- the **camera** (`src/sim/player/CameraRig.ts`) pulls in instead of going inside a hill;
- **grenades and bottles** (`src/sim/combat/ballistics.ts`, `GameSim`) bounce off hills, and the
  throw preview uses the same test, so it always matches.

Shots, sight and sound don't ask for it. Inside the level the terrain sits just under the floors, so
it would never change them. The motor can collide with terrain too, but only where a level sets
`terrainCollision: true`. It is off for the current chapters, because the terrain would fill in
designed pits.

## 3. The terrain look (`src/render/materials/TerrainMaterialPlugin.ts`)

A Babylon material plugin adds four Terrain3D shader ideas to the terrain's material. Our terrain
has no textures, only Blender vertex colours, so the maths shapes that colour and a tiny noise
function stands in for Terrain3D's textures:

| Terrain3D shader | In Meridian |
|---|---|
| `auto_shader.glsl` | Steep ground turns to rock: `blend = clamp(2·autoSlope·(n.y − 1) + 1 − 0.001·heightReduction·y, 0, 1)` |
| `macro_variation.glsl` | Two huge, soft noise patterns tint the hills, so they aren't one flat colour |
| `dual_scaling.glsl` | Fine surface detail close up, 0.3× coarser far away, blended between 25 m and 90 m |
| `projection.glsl` | On faces steeper than 45°, the detail follows the cliff instead of stretching |

The low quality tier turns off the last two (the costly part). Tweak the look in
`DEFAULT_TERRAIN_LOOK`.

## Tests

- `tests/unit/characterMotor.test.ts`: slides along a wall at an angle, walks up 30° but not 60°,
  steps 0.35 m but not 0.5 m, stays on a ramp running down (no airborne frames), eases out of a
  wall, keeps a platform's speed after jumping.
- `tests/unit/heightfield.test.ts`: bilinear heights, holes, normals, raycasts, file round trip,
  and that only raycasts that ask see the terrain.
- The existing player, chapter and game tests all still pass, so every level is still beatable.
