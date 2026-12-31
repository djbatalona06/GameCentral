# Scrapball: the "big show" update

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Goal in one line:** make Scrapball play and look more like a TV ball game (the feel of MLB The Show) while staying our own game: our clubs, players, art and dirty tricks.

**Status: all built.** What each phase made and how it is checked is in [06](06-Implementation-Plan.md). Still open: frame rate on a real mid-range phone, and one cut that stays on purpose: from "behind the pitcher" to the play, because the camera has to turn round.

## Read this first: where we were starting from

This plan sits **on top of pull request #18**, which is not merged yet. Much of the wish list is already in it.

| You asked for | In the live game | In #18 | Still to build |
|---|---|---|---|
| Better pitching and hitting | Basic | Three-tap meter, aim oval, swing types, early/late card | Tune what still feels wrong (Phase 0) |
| TV camera angles | One view | Five views | **Camera that moves** |
| Switch fielders after a hit | Before and during the play | Also from a nine-button pad | **One SWITCH button** |
| Change hitters from the bench or on-deck circle | No | No | **All of it** |
| Smooth, less mechanical movement | Flip-book | Flip-book | **All of it** |

## 1. PRD: what and for whom

**Player:** someone holding a phone sideways who wants a short (3 inning) game that feels alive.

**Problems**
- Players move like paper cut-outs being swapped.
- The camera jumps between views and never follows the action.
- You cannot manage your team while you bat.

**Done when**
1. No joint on any player jumps more than 12 pixels between two frames at 60 fps, except on a camera cut.
2. From bat contact to the end of the play, the camera never cuts. It glides.
3. One tap on SWITCH takes the fielder who can reach the ball soonest; a second tap takes the next one.
4. On your at-bat you can send in a pinch hitter or pinch runner in two taps. A player who leaves cannot return.
5. Every existing test still passes, and the game still works offline and with Bush Connect.

**Not doing:** real teams or players, 9-inning seasons, photo-real 3D, new dirty tricks.

## 2. TRD: technology

**Stay on Godot 4.8.** Scrapball is a Godot game; Phaser is only used by Low Ceiling. Moving to Phaser would mean rewriting about 6,000 lines and would not make movement smoother by itself. Phaser's example pages are still useful as a catalogue of motion ideas (easing, follow-cameras, screen shake) to rebuild in Godot.

**Three changes carry this update.**

**A. Live jointed players.** `tools/people.js` already describes every pose as joint positions (hip, neck, hands, feet), then flattens each pose into a still picture. Instead:
- Export the `POSES` table to `src/data/poses.json`.
- A new `src/stage/rig.gd` draws limbs, torso and head every frame from those joints.
- Poses blend with easing instead of swapping. Arms and bat follow through slightly late (a spring), which is what reads as "fluid".
- Running comes from distance covered, so feet do not slide.

Start with one player on screen and compare before converting all thirteen. Check frame time on a real phone: thirteen live-drawn players cost more than thirteen pictures.

**B. A park drawn live, so the camera can move.** Today each view is its own painted picture, so a change can only be a cut. `src/stage/cam.gd` already projects the field from a handful of numbers (height, distance, focal length, horizon).
- Draw the field, fence and boards from those numbers in Godot (port `tools/ballpark.js`). Crowd and sky stay as pictures.
- Gliding is then just blending one set of numbers into another.
- "Behind the pitcher" looks the opposite way from the others. Keep a cut for it unless we add a rotation to `cam.gd`.

**C. Substitutions** in the rules (`src/core/`), with no graphics, so tests can cover them.

## 3. App flow

```
Your at-bat:   PITCH SCREEN -> [BENCH] -> pick player -> Pinch hit | Pinch run | Cancel -> PITCH SCREEN
Their at-bat:  WIND UP -> CONTACT -> camera follows ball -> [SWITCH] -> [1ST 2ND 3RD HOME] -> play ends -> camera eases back
```
BENCH is only available before the pitch. SWITCH is only available while the ball is live.

## 4. UI/UX

| Moment | Camera |
|---|---|
| Waiting for the pitch | Your chosen view |
| Contact | Short hit-stop, then pull back and lift, tracking the ball |
| Fly ball | Frames both the ball and the chosen fielder |
| Throw | Leans toward the target base |
| Home run | Follows it out, then the replay |
| New batter | Slow push toward the plate while they walk up from the on-deck circle |

- **On-deck circle:** the next hitter stands there taking practice swings. Tap them to open the bench.
- **SWITCH:** a large button under the right thumb. The next-best fielder shows a small arrow before you tap.
- **Reduce motion setting:** all glides become cuts and springs turn off.

## 5. Data

`src/data/clubs.json`: each club gets a `bench` of 3 batters, same fields as `lineup`. Ratings must not push a club past its 20 points.

`MatchState` goes from schema 2 to 3, with defaults so old saves still load:

| Field | Type | Meaning |
|---|---|---|
| `lineup` | two lists of 9 player numbers | Who is in each batting slot (0-8 starters, 9-11 bench) |
| `used` | two lists | Players already taken out |

`bases` and `bat_index` keep meaning *batting slot*, so base running does not change.

New phone-to-phone message: `{"m": "sub", "slot": 3, "with": 9, "as": "hit" | "run"}`. It is checked like every other message: your own side only, before the pitch, player not already used. Switching fielders reuses the existing `select` message.

## 6. Implementation plan

Each phase ships on its own and ends with a check.

| Phase | Build | Main files | Check |
|---|---|---|---|
| 0 | Merge #18. Play it on a phone. Write down each pitching or hitting moment that still feels wrong | `src/data/tuning.json` | Your list; `npm test` after each number change |
| 1 | SWITCH button and next-best arrow | `live_play.gd` (already has `_soonest`), `match_view.gd` | Test: SWITCH picks the soonest fielder |
| 2 | Bench, pinch hit, pinch run, on-deck circle | `match_state.gd`, `rules.gd`, `match_controller.gd`, `screens.gd` | Test: removed player cannot return; old save loads; linked phones agree |
| 3 | Jointed players: one first, then all | `tools/people.js`, new `rig.gd`, `actor.gd` | Joint-jump test; 60 fps on a mid-range phone |
| 4 | Live-drawn park and gliding camera | `cam.gd`, `stage.gd` | Screenshot each view before and after; no cuts during a live play |

## Open questions

1. Is "stay on Godot, borrow ideas from Phaser" right?
2. "Switching to the on-deck circle or bench" is read here as substituting players. Did you also want to *watch from* there?
3. What exactly feels broken when you pitch and hit? Phase 0 depends on it.

## Sources

- [MLB The Show 26 official manual](https://mlb26.manual.theshow.com/en/table-of-contents.html): hitting, pitching, fielding and base-running control styles.
- [MLB The Show 26 controls guide](https://theshowbase.com/controls): swing types and pinch-runner choices.
