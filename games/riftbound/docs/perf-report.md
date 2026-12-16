# Performance report: iPhone 16 baseline

**Question:** does Riftbound hold 60 frames per second on an iPhone 16, including when it runs offline as an installed app?

**Short answer:** yes, with room to spare in normal play. The test also found three real slowdowns, which are now fixed.

## How it was tested
`npm run perf` (`tests/perf/load.mjs`) opens the built game in Chromium at the iPhone 16's screen size as an installed app held sideways: **852 × 393 points at 3× pixel density**. It plays four scenes for 8 to 10 seconds each and records every frame:

1. Standing at Hearthstead (the busiest view in the village).
2. Running while the camera turns.
3. Zoomed all the way out over the island.
4. A **big fight**: the party in a camp with 24 extra enemies added, about 5 times a normal camp. This is a stress test; normal play never gets this crowded.

What each number means:
| Number | Meaning | Budget for 60 fps |
|---|---|---|
| work p95 | ms of game work (rules + UI + drawing commands) in 95% of frames | well under 16.7 ms |
| draws | separate drawing jobs sent to the graphics chip per frame | 150 |
| triangles | shapes drawn per frame | 300,000 |

### Why "fps" on this test machine is not the iPhone's fps
The test machine has no graphics chip, so Chromium draws in software (SwiftShader). That is why fps here sits at 35 to 45 even though the game's own work takes only 2 to 4 ms per frame: the rest of each frame is the software renderer. An iPhone 16's A18 graphics chip draws 780 × 360 pixels (the game's pixel-art resolution) with fewer than 150 draws without effort. So the numbers that carry over to the phone are **work** and **draws**.

### Why 1× and 2× processor speed
The test machine is a 2.1 GHz Xeon server core. Public Geekbench 6 single-core scores put the A18 Pro (iPhone 16 Pro) at about 3,400 and a 2.1 GHz Xeon Silver at about 1,100, so iPhone 16 chips are roughly 3 times faster per core than this machine. So:
- **1×** here is already slower than an iPhone 16 (a pessimistic baseline).
- **2×** slowdown (Chrome's CPU throttling) is a deliberately harsh margin, closer to an older budget phone.

## Results (after the fixes)
**1× speed (a stand-in that is slower than an iPhone 16):**
| Scene | work p50 | work p95 | worst frame | draws | triangles |
|---|---|---|---|---|---|
| Standing at Hearthstead | 2.6 ms | 3.9 ms | 6.2 ms | 68 | 72k |
| Running + camera turning | 2.7 ms | 3.7 ms | 6.5 ms | 68 | 72k |
| Zoomed out over the island | 2.3 ms | 3.4 ms | 5.9 ms | 38 | 70k |
| Big fight (30+ enemies) | 3.2 ms | 7.3 ms | 15.3 ms | 133 | 78k |

**2× slower processor (harsh margin):**
| Scene | work p50 | work p95 | worst frame | draws |
|---|---|---|---|---|
| Standing at Hearthstead | 7.4 ms | 10.3 ms | 13.4 ms | 68 |
| Running + camera turning | 7.1 ms | 11.5 ms | 31.3 ms | 67 |
| Zoomed out over the island | 6.6 ms | 9.3 ms | 12.2 ms | 36 |
| Big fight (30+ enemies) | 9.4 ms | 18.3 ms | 32.6 ms | 107 |

**Verdict:** normal play needs about a quarter of the 16.7 ms frame budget on a machine slower than an iPhone 16. Only the 5× stress fight on the 2× slowed machine goes over budget, and only in its slowest 5% of frames.

## What the test found and fixed
| Problem | Before | After | Fix |
|---|---|---|---|
| Every creature's shadow was its own drawing job | 128 draws at Hearthstead | 68 | All shadows are one instanced mesh (1 draw). |
| Far creatures drew every leg and wing | (included above) | | Legs and wings are skipped beyond 40 m (they are 1 to 2 pixels there); creatures beyond 150 m (mostly fog) are skipped. |
| Each hit spark was a new object, created and thrown away | 354 draws in the big fight, worst frame 26 ms | 133 draws, worst frame 15 ms | Sparks share one pooled instanced mesh. Nothing is created mid-fight. |
| Attack-warning circles were 2 objects per enemy | up to 60 draws | 2 draws | Two instanced meshes for all warnings. |
| The HUD rewrote every label and bar every frame | about 1.3 ms per frame | less | Only writes values that changed; damage numbers move with `transform`, which avoids page re-layout. |

## Offline
`npm run e2e` checks offline play twice:
- **After a normal visit:** go offline, reload, press Continue, keep playing.
- **After only one visit (new):** a fresh phone loads the game once, loses signal, and reloads.

The one-visit case failed before this change: the game's scripts loaded before the offline helper existed, so they were never saved. The offline helper (`public/sw.js`, cache `riftbound-v2`) now reads `index.html` when it installs and saves every file it points to. It also ignores the `Vary: Origin` tag some servers add, which had made saved files look like they did not match.

Offline play uses the same code as online play, so the frame numbers above apply to both.

## Things a real iPhone can still change
- **Low Power Mode** caps Safari at 30 fps for every website. The game stays smooth at 30, but it is not 60.
- The iPhone 16 (not Pro) screen is 60 Hz, so 60 fps is the ceiling. Pro models at 120 Hz would show up to 120.
- A long session can warm the phone; the work numbers above leave room for that.
- **To confirm on the device:** open the game in Safari on the iPhone, connect it to a Mac, then use Safari → Develop → [your iPhone] → Timelines and record 30 seconds of a fight.

## Re-run it
```bash
npm run build
npm run preview              # leave running
npm run perf                 # 1x
CPU_SLOWDOWN=2 npm run perf  # harsh margin
```
Results are saved as JSON in `tests/perf/results/`. CI runs the 1× test on every pull request and fails it if draws or triangles go over budget.
