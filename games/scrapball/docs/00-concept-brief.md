# Scrapball — Game Brief

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Working title:** Scrapball  
**Tagline:** Bush-league baseball. Major-league grudges.  
**Status:** built as version 1.0. The one addition since this brief is [Bush Connect](05-Backend-Schema.md#3-bush-connect), a way to link two nearby phones.  
**First target:** Offline-first PWA for phones in landscape, built in Godot 4.

## The bet

Scrapball is an original baseball game in which real baseball is played properly, and every dirty trick is on the main controls. Pitch, hit, run, field and score with ordinary baseball rules — then decide whether a loaded ball, a leaning elbow or a take-out slide gives you the edge.

The pleasure comes from two things at once: a clean double-play turn that works, and a grubby little trick that changes the inning. This is not a baseball parody with a cheat menu. Dirty play is a first-class part of the sport.

## Decisions locked for v1

- **Ruleset — Full Scrap by default.** Dirty actions are always available on the main controls. Officials do not warn or eject players for them. A **Clean** toggle turns dirty play off. A future **Bush League** ruleset can add umpire suspicion, warnings and ejections; it is not required for the vertical slice.
- **View — landscape 2.5D.** A fixed, elevated broadcast-style camera looks down on a layered, illustrated ballpark. Characters are chunky animated cutouts with squash, stretch and strong hit reactions. No free camera, photoreal assets or full 3D simulation. Controls are two-thumb touch: steer or aim with the left side, confirm the contextual action with the right, using large buttons.
- **Milestone — a complete three-inning vertical slice** against the CPU, including every headline feature below and tested offline play.

## Reference DNA

| Reference | What Scrapball borrows | What it leaves behind |
|---|---|---|
| **MLB The Show** | Real baseball situations and the defensive nameplate idea: the fielder you control is identified by a name floating above them | Real teams, players, licences and sim-level settings |
| **Assassin's Creed** | Opportunistic misdirection and a fighter who uses every advantage within reach | Historic settings, parkour and open-world scale |
| **God of War** | Weighty contact, punchy feedback and short, theatrical brawl moments | Gore, existing characters and cinematic production scale |

All teams, players, names, art, writing and audio are original.

## How it plays

**The nameplate rule.** On defence, every non-pitcher has a small name tag floating above them. Before a pitch, tap a tag to select that fielder. The chosen player's nameplate grows and hangs over them while you control them. The pitcher is never in the selection set: pitching has its own controls. After contact, move and throw with your selected fielder. If you make no choice, the game selects the fielder nearest the projected play.

**Pitching.** Choose a pitch and location, then meet the accuracy prompt. **Load It Up** gives sharper break for a few pitches, but widens the accuracy ring and raises the chance of a wild pitch.

**Batting.** Read the pitch, aim and time the swing. **Lean In** tries to wear an inside pitch and take first base; mistime it and it is simply a strike.

**Baserunning.** Advance, retreat and steal with contextual prompts. **Take-Out Slide** makes a double play harder to turn; mistime it and your runner is out anyway.

**The dugout — Sign Lift.** At a half-inning break, an optional five-to-ten-second pattern-recall game lets you read and repeat the catcher's signs. Success reveals the next pitch type to your next batter; failure or skipping just gives no bonus. The reward expires after that at-bat.

**Grudge and the scrap.** Hard contact and dirty play fill a Grudge meter. When it is full, the next flashpoint clears the benches. The scrap is a short timing-and-tapping contest that swings momentum and fires up the dugout. In Full Scrap nobody is ejected for it; it is slapstick, with no injuries or gore. v1 includes one brawl type — the mound charge.

**Balance without officials.** Dirty moves are not automatically better. Each trades a baseball advantage for an execution risk or a worse position. Clean play stays viable, and the Clean toggle removes the temptation entirely. Umpire detection is deliberately absent from v1.

## Vertical-slice checklist

- Two original teams, one ballpark, one three-inning game against the CPU, with extra innings if tied.
- Balls, strikes, fouls, walks, strikeouts, hits, outs, scoring and basic base-running.
- Defensive nameplate selection, movement and throwing.
- Three dirty actions — Load It Up, Lean In and Take-Out Slide — each on the main controls.
- Sign Lift, Grudge, and one bench-clearing scrap.
- A Clean toggle, pause and minimal audio/settings controls.
- Local autosave at every pitch boundary, with a working Continue.

**Not in this slice:** full nine-inning games, a season or franchise, roster management, extra ballparks, more dirty actions, extra dugout games or brawl types, online multiplayer, online leaderboards, licensed content, controller remapping or a free 3D camera.

## Offline and build guardrails

- Godot 4 Web export with PWA support; all game data and assets bundled. No account, backend or online service is needed to play.
- The 2.5D look comes from a fixed camera and layered illustrated art with animated cutouts, not a 3D physics simulation. Validate the PWA shell and phone landscape layout before producing much content.
- Save the full game state — inning, half, score, count, outs, runners, lineups, Grudge and pending play — so closing the app mid-at-bat resumes the same state. Keep saves compatible across game updates.
- Offline play begins after one complete online load and install. Test a cold launch in airplane mode and a mid-at-bat resume with the network off.
- A three-inning game must be finishable with touch only and without a soft-lock.

## Still open

Final title and trademark check, team and player names, exact touch bindings, visual style details, audio direction, and whether a Bush League enforcement mode is added after the slice.
