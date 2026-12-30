# 03 · App Flow

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Status:** built as version 2.0. Where [Version 2](#version-2) and older text differ, Version 2 is right.  
**Product rules:** [PRD](01-PRD.md) · **Implementation:** [TRD](02-TRD.md) · **Visual design:** [UI/UX brief](04-UI-UX-Brief.md) · **Direction:** [Concept brief](00-concept-brief.md)

The player is always one tap from knowing where they are: title, setup, a live match, a break, or the final line score. Everything below works with no network connection after the game has loaded once online.

## 1. Screens

| ID | Screen | Job | Leaves to |
|---|---|---|---|
| **S-01** | Title | Continue an active save, start a new game, open How to Play or Settings | S-02, S-03, S-04/S-05/S-06/S-07 via Continue, S-09, S-10 |
| **S-02** | Setup | Choose a club and Full Scrap or Clean; start the match | S-03, S-01 |
| **S-03** | Match field | Pitch, bat, run, field and use dirty actions | S-04, S-05, S-06, S-07, S-08 |
| **S-04** | Half-inning break | Show the updated line score and set up the next half | S-03, S-05, S-08 |
| **S-05** | Sign Lift | Optional pattern-recall dugout game | S-03, S-08 |
| **S-06** | Scrap | Short timing contest after a full Grudge meter | S-03, S-04, S-08 |
| **S-07** | Result | Final score, line score, simple highlights, rematch or title | S-03, S-01 |
| **S-08** | Pause | Freeze play; resume, read How to Play, open Settings or quit to title | Previous screen, S-01, S-09, S-10 |
| **S-09** | How to Play | Teach every control and the rulesets in short cards | Previous screen |
| **S-10** | Settings | Music, effects, reduce motion, vibration, credits | Previous screen |
| **S-11** | Rotate overlay | Pause and ask for landscape | S-08 |
| **S-12** | Offline page | Browser-level fallback when the cached game is unavailable | The game, after reconnecting and loading it once |

S-04 to S-07 are phases of a single match, not separate pages in a browser. The game never reloads the page to move between them.

## 2. Launch and top-level flow

```
                  ┌──────────────────────────────┐
                  │ First or later online launch │
                  └──────────────┬───────────────┘
                                 v
                         S-01  Title
      ┌──────────────────┬───────┴────────┬────────────────────┐
      │                  │                │                    │
  Play Ball       Continue (valid save)  How to Play       Settings
      │                  │                │                    │
      v                  │                v                    v
[replace-save?]          │             S-09  ───────────────> S-10
      │                  │                │                    │
      v                  │                └──── back ──────────┘
S-02  Setup              │
      │                  │
      └── Start Game ────┴──> restore saved phase ──> S-03 … S-07
```

- On launch, settings load with safe defaults. Both save slots are validated; Continue appears only when at least one is valid. This takes no visible wait on a normal device.
- **Continue** opens the screen for the phase stored in the save: pitch/bat field, break, Sign Lift, Scrap or Result. Its title-screen card shows the two clubs, score and last saved half-inning.
- **Play Ball** opens Setup. If a valid saved game exists, a small confirmation first asks: “Start fresh? Your saved game will be replaced.” Cancel returns to Title; confirm opens Setup. Starting the new match is the point that replaces the save.
- How to Play and Settings remember where they were opened from. Back returns there: Title or Pause.
- There is no sign-in, loading spinner waiting on a server, install wall or mandatory tutorial. Audio is unlocked by the first tap on Title; a muted device still shows every call in text.

## 3. Starting a game

1. On **S-02 Setup**, two slots sit at the top, YOU and CPU, over one row of eight crests. Tap a slot, then a crest, to fill it. A card shows that club's stats and special trick. The player is always the home team.
2. The **Scrap rules** control has two states:
   - **Full Scrap** — dirty actions are on. Selected on a first run.
   - **Clean** — dirty actions, Sign Lift, Grudge and scraps are off.
   
   The chosen ruleset is remembered for the next new game. A one-line description beside the control says what the current choice means.
3. **Start Game** creates a new match with a fresh random seed and saves it at `PRE_PITCH_PITCHING`, Top of the 1st, 0–0, no outs.
4. The field opens on Top 1 with the player's defence on screen: the CPU batter, the player's pitcher and the eight non-pitcher name tags. The game is live as soon as the field appears. No extra “Press Start” step blocks play.

Back on Setup returns to Title without changing a saved game. Starting a new game from Setup after confirming has already replaced the previous one.

## 4. The match loop

```
                         ┌────────────────────────────┐
                         │ S-03  PRE_PITCH_PITCHING    │  CPU batting
                         │ player pitches and fields  │
                         └──────────────┬─────────────┘
                                        │ play resolves
                                        v
                        ┌───────────────────────────────┐
                        │ Game over?                    ├── yes ──> S-07 Result
                        └──────────────┬────────────────┘
                                       │ no
                        ┌──────────────v────────────────┐
                        │ Grudge full in Full Scrap?    ├── yes ──> S-06 Scrap
                        └──────────────┬────────────────┘              │
                                       │ no                            │ after Scrap
                        ┌──────────────v────────────────┐              │
                        │ Third out?                    ├── yes ──> S-04 Half-inning break
                        └──────────────┬────────────────┘              │
                                       │ no                            │
                                       v                               │
                        ┌───────────────────────────────┐              │
                        │ S-03  next pre-pitch state    │ <────────────┘
                        └───────────────────────────────┘
```

The same loop runs with `PRE_PITCH_BATTING` when the player is batting. If a scrap triggers on the third out, S-06 plays first and then goes to S-04; if the game has ended, S-07 takes priority over both.

### Entering a half-inning

- After the third out, the scorebook updates and the next half is set. **S-04** appears with the line score, the next half and one **CONTINUE** button.
- Continuing goes to **S-05 Sign Lift** only when all three are true: the ruleset is Full Scrap, the player is due to bat, and this is the start of the player's batting half. Because the player is home, that is after the CPU's half. In every other case, CONTINUE opens the next pre-pitch state directly.
- Clean skips Sign Lift. So does every half in which the player is about to pitch.

## 5. S-03 — the field in each state

The field has four visible states. Only the controls that apply to the current state are shown.

### 5.1 Pre-pitch on defence — `PRE_PITCH_PITCHING`

The CPU batter is in the box and the player is pitching.

1. All eight non-pitcher name tags hover over their fielders: C, 1B, 2B, 3B, SS, LF, CF and RF. The pitcher has no selectable tag.
2. The player may tap a tag. That fielder's nameplate grows, becomes the active nameplate for the play and stays highlighted. If the player does not choose one at the start of a half-inning, the default is the fielder nearest the projected play. The choice persists through the half-inning until another tag is tapped or the half ends; it locks as soon as the ball is live.
3. The player chooses one of three pitch cards, drags the target with the left thumb and taps **WIND UP**. A second tap sets the power and a third, on the line, sets the accuracy. The target stays on screen the whole time.
4. In Full Scrap, **LOAD IT UP** is a stamp-styled control beside the pitch cards. Tapping it before delivery arms the next three pitches (or the rest of the half) and shows the count. It is disabled while armed. Clean does not show it.
5. After the third tap, the ball is in flight. No further input can change that pitch. The play resolves into the common outcome below.

### 5.2 Pre-pitch at bat — `PRE_PITCH_BATTING`

The player's batter is in the box and the CPU is pitching.

1. The swing reticle sits inside the strike zone. Drag it with the left thumb. If a Sign Lift reward is pending, an unobtrusive chip says **FIRST PITCH: [TYPE]** once the CPU has chosen that pitch. It disappears after that pitch is resolved.
2. Before the delivery, tap a runner chip and **STEAL** to send that runner. With no runners, no steal control appears.
3. When the CPU delivers, the batter may:
   - drag the reticle, then tap **SWING** to time the swing;
   - in Full Scrap, tap **LEAN IN** in its prompt when the pitch is inside;
   - do nothing and take the pitch for a ball or called strike.
4. When the pitch is hit, the field moves to the live-play state. A swing and miss, a foul with fewer than two strikes, or a taken pitch resolves as a normal plate result.

### 5.3 Ball in flight and live play — `BALL_IN_FLIGHT`, `IN_PLAY`

These are transient states. There is no save inside them. The field keeps the last committed score and count on the scorebug until the play is settled.

**While the player is on defence**

- A hit ball goes to a field zone in the diorama. The player drags the left-thumb zone to move the selected fielder. The active nameplate follows that fielder the whole time; no other tag becomes selectable.
- The ball is picked up or caught when the selected fielder reaches it at the correct moment. Until then the other fielders and CPU runners act automatically.
- Once the ball is secured, base buttons appear on the right. Tap a base to throw there. A routine force or double-play turn resolves automatically from the throw choice and timing; no extra manual tag button is needed in v1.
- A misplay can become an error. When the play is over, all runners have stopped or scored and every out is recorded, the play is resolved.

**While the player is batting**

- Runners move automatically by default. When there is a live play, each runner has a base chip. Tap a runner, then **GO** or **BACK**, to override that runner's destination.
- If the player's runner is approaching a force at second on a double-play turn, a **TAKE-OUT SLIDE** prompt appears briefly in Full Scrap. Tap inside the ring window. A good input can break up the turn; a miss leaves the routine outcome. The prompt is hidden in Clean and when there is no double-play opportunity.
- The play ends the same way: runners settled, outs and runs recorded, then the outcome is committed and animated.

### 5.4 Resolving a play

1. Core has already decided the complete result by the time the live play ends. The controller writes the next checkpoint before the result animation begins.
2. The field shows the outcome: a hit marker, **OUT!**, **SAFE**, the run counting, a dirty-action stamp, or a runner crossing home. These are visual and audio consequences; they never choose a new result.
3. The next persistent phase is selected by the order in Section 4:
   - game over → S-07;
   - resolved play made Grudge full → S-06;
   - third out → S-04;
   - otherwise → the next pre-pitch state in the same half.
4. If the app closes during this result animation, the committed next state is what Continue restores. A short “Last play” line on the resumed screen shows what happened.

## 6. Half-inning break and Sign Lift

### S-04 — Half-inning break

The updated line score is the main object: both clubs, runs by inning and the next half in the inning arrow. **CONTINUE** is the only primary action; Pause remains available. The break is already saved, so closing here and reopening returns to it.

### S-05 — Sign Lift

This screen is reached only from S-04 when the player is due to bat next and Full Scrap is active.

1. The card introduces the game in one line: **SIGN LIFT — Read the signs. Name the first pitch.** The primary button is **READ THE SIGNS**; **SKIP** is always present.
2. The sequence plays on a comic “bench spy” panel: three, four or five symbols from a four-symbol set, shown one at a time. The player repeats the sequence on four large symbol pads.
3. **Success:** a short confirmation, then the game returns to S-03 batting and stores the reward. The first CPU pitch of that at-bat is labelled in the HUD. It is consumed on that pitch whether it is hit, missed, fouled or taken.
4. **Failure or timeout:** return to S-03 batting with no reward. There is no second attempt in this break.
5. **SKIP:** return immediately to S-03 batting with no reward.
6. The result is saved when the screen is entered and when it leaves. If the app closes mid-attempt, Continue opens S-05 again at the start of the attempt; no partial success is kept. A pending reward already won and saved is not lost by closing on the at-bat before the first pitch.

## 7. Grudge and the Scrap

### When one starts

The Grudge meter is visible only in Full Scrap. It fills from hard-hit contact and from dirty attempts. When it is full and a play has just settled without ending the game, the next state is S-06. This can happen in the middle of an inning or on the third out. If the play ended the game, S-07 happens instead.

### S-06 — Scrap

1. A comic-panel takeover opens with **BENCHES CLEAR!**. The field remains visible behind it; no player is hurt and no one is ejected.
2. The contest uses one climbing timing ring. Tap when the closing ring meets the sweet spot. A clean connection fills one of the player's three pips; the CPU fills its pips from the seeded timing model. The first side to three pips wins, with at most five exchanges. There is no skip and no extra input to mash.
3. On the result stamp, the winner is named and **FIRED UP** appears beside their club: that team's batting timing window is wider for the rest of their current batting half if they are batting, otherwise for their next batting half. It expires at the end of that half.
4. Grudge returns to zero. If the scrap came after the third out, the next screen is S-04 with the next half already set. Otherwise the next screen is S-03 in the same half.
5. Scrap start and result are saved. If the app closes mid-contest, Continue restarts S-06 from its stored sub-seed with the Grudge still full; no partial points carry over.

## 8. Finishing, pause and leaving

### S-07 — Result

A completed game opens the result card: final score, a line score by inning, and up to three short highlights from the saved match summary (for example the final scoring play, a successful dirty act and the scrap winner). The winner is stated in words as well as colour.

- **PLAY AGAIN** starts a fresh three-inning match with the same clubs and ruleset, a new seed and a new save.
- **TITLE** returns to S-01. The result remains the active save, so Continue reopens S-07. Choosing Play Ball then asks before replacing it.
- No game-over screen depends on the network, an interstitial or a score upload.

### S-08 — Pause

Pause is available from the match, break and minigame screens through the same top-right button.

- Opening Pause freezes the current play, timing ring, animations and audio streams. Resume returns to exactly where the player was in memory.
- Pause shows the active clubs, score, ruleset and inning. Its actions are **RESUME**, **HOW TO PLAY**, **SETTINGS** and **QUIT TO TITLE**. How to Play and Settings return to Pause.
- Quit to Title returns to S-01. If an unresolved pitch, live play or timing exchange was in progress, a confirmation says that this play will restart from the last saved checkpoint. Sign Lift and Scrap were saved when they began, so Continue restarts those from the beginning.
- Losing focus or hiding the tab opens Pause automatically. A real phone may kill a backgrounded game: reopening then loads the last committed checkpoint. No rule depends on the time spent away.

### S-11 — Rotate overlay

If the viewport becomes portrait during a match, play pauses and a full-screen overlay shows a simple phone-turn illustration and “Turn the phone sideways. The game waits.” It does not replace or delete the save. After the phone returns to landscape the player lands on Pause and chooses Resume.

## 9. How Continue maps a saved phase

| Saved `phase` | Continue opens | First thing shown |
|---|---|---|
| `PRE_PITCH_PITCHING` | S-03 | Next CPU at-bat, player pitching, selected nameplate and any Load It Up count restored |
| `PRE_PITCH_BATTING` | S-03 | Next player at-bat, CPU pitching, any Sign Lift reveal restored |
| `HALF_INNING_BREAK` | S-04 | Updated line score and next half |
| `SIGN_LIFT` | S-05 | Start of the Sign Lift attempt, with no result yet |
| `SCRAP` | S-06 | Start of the scrap, Grudge still full |
| `GAME_OVER` | S-07 | Final score, line score and highlights |

A saved pre-pitch state includes score, inning, half, count, outs, runners, batting index, current pitcher, selected fielder, ruleset and the active effect states. It does not include an in-flight ball, a mid-swing frame or partial minigame points.

## 10. Offline and install flow

1. First visit, online: the page loads, the Godot PWA service worker installs, the game and its offline page are cached. How to Play tells the player to add Scrapball to their home screen for the most reliable offline launch.
2. Later launch from the home-screen icon, network off: title appears from the cache and Continue works. No offline banner blocks play; being offline is normal.
3. Network drops mid-game: nothing changes. There is no connection-dependent screen, save or mode.
4. The cache has been evicted and the game is opened offline: the browser's saved offline page reads “Connect once to load Scrapball, then it can play offline.” Reconnecting and loading the game once restores the cache. Local saves are a separate store and may also be gone if the player cleared site data.
5. A newer build may be found while online. It is picked up between launches; the running match is not reloaded under the player and the save schema is migrated on the next launch. A partial release never goes live.

## 11. Edge cases

| Situation | What happens |
|---|---|
| No readable save | Title hides Continue. Play Ball opens Setup normally. |
| Both save slots unreadable | Title shows a small “Saved game couldn't be loaded” note, keeps the files, hides Continue. |
| Browser blocks or fails local storage | A persistent warning says progress cannot be saved on this device. The session remains playable; Continue is unavailable after reload. |
| A tap arrives while the play is resolving | Ignored unless the current state accepts that intent. No queued extra swings, throws or dirty actions. |
| Start Game with a saved match | A confirmation replaces the old active save only after the player confirms. |
| Game tied after three innings | Continue extra innings, with a normal break after every half. Walk-off ends the game at once. |
| Grudge fills on the third out | Scrap plays, then the half-inning break. |
| Grudge fills on a game-ending play | Result wins; no scrap starts. |
| Clean ruleset | No dirty controls, no nameplate state changes, no Grudge, no Sign Lift, no scrap. The game plays to a normal result. |
| Returning from Pause mid-pitch | In-memory play continues only after Resume. Quit to Title restores the pre-pitch checkpoint. |

## 12. Acceptance walkthroughs

**A new Full Scrap game**

1. Title → Play Ball → Setup → choose a club; Full Scrap is selected → Start Game.
2. Top 1 opens on defence. Select a non-pitcher: their nameplate grows and remains above them. The pitcher has no tag.
3. Pitch a full half-inning; choose Load It Up once and see its count. The CPU's half ends.
4. Half-inning break → Sign Lift → read and repeat a sequence, or SKIP → bottom 1 with the reward or no reward.
5. In the batting half, Swing, take a pitch and try Lean In on an inside pitch. Reach base and attempt a steal.
6. Reach a double-play turn and use Take-Out Slide; its success or failure appears in the result.
7. Fill Grudge; the next eligible play opens the Scrap. Win or lose it; Fired Up is shown for the winner.
8. Finish three innings; extra innings if tied. Result shows the final score and line score. Play Again starts a fresh game.

**Continue offline**

1. Online, play to a 1–1 count with one out and a runner on first. Close the app.
2. From the installed home-screen icon, with the network off, open Scrapball.
3. Continue restores the same teams, score, inning, half, count, outs, runner and ruleset. The next pitch works.
4. Reload during a ball in flight: Continue restores the pre-pitch checkpoint for that play. Reload after a play settles but during its animation: the result is kept and the next state opens with a “Last play” line.

## Version 2

```
Title ─┬─ PLAY BALL ── Setup (two clubs, rules, difficulty) ── Match
       ├─ PRACTICE ─┬─ Pitching / Hitting ── Pause ── Title
       │            ├─ Dugout games ── DONE ── Practice
       │            └─ Sign Lift ── Practice
       ├─ CAREER ── no career yet: Pick your club ── START CAREER ─┐
       │            └─ RESTORE A COPY ── choose a file ── yes/no ──┤
       │                                                           ▼
       │     Career home: TEAM · SCHEDULE · RANKINGS · TROPHIES
       │        │ PLAY NEXT GAME / CONTINUE GAME
       │        ▼
       │     Match ── Result with PROGRESS +points ── CAREER (back to home)
       │        season over: START YEAR 2
       └─ BUSH CONNECT, HOW TO PLAY, SETTINGS as before
```

- **In a match:** CAMERA goes to the next view. SPECTATE, at bat or in the field, opens the wooden bench wall with the game in a window; TAKE THE FIELD or GRAB A BAT goes back. BENCH, before a pitch, holds the game while you pick who comes out and who goes in. SWITCH, while the ball is live, takes the fielder under the arrow. Pausing works in all of them.
- **Pitching:** WIND UP, SET POWER, then the line. Not tapping throws at full power, and late.
- **Any position button** can be tapped before the pitch or while the ball is live.
- **A half ends during a dugout game:** the game finishes first, then the break card opens.
- **After a home run:** the replay runs once. Tap to skip. With two phones, both must finish or skip.
- **Leaving a career match** keeps it. CAREER then offers CONTINUE GAME. Friendly games have their own save and are never touched by a career.
- **NEW CAREER** and **RESTORE** always ask first.

## Bush Connect flow

```
Title ─ BUSH CONNECT ─┬─ Host a game ── code + square ───────────────┐
                      ├─ Join a game ── nearby list / code / Scan ───┤
                      └─ Link by camera (no internet)                │
                           host: show square 1 ─ read square 2 ──────┤
                           friend: read square 1 ─ show square 2 ────┤
                                                                     ▼
              host: Setup (S-02) ── START GAME ──► both phones: top of the 1st
              friend: "The host is picking clubs…"
```

- **Scanning the host's square with the phone's normal camera** opens Scrapball and joins by itself.
- **Pause:** either player can pause both phones. Only the one who paused can resume.
- **A phone goes missing:** the match freezes. The host sees LEAVE, LET CPU PLAY and RECONNECT; the friend sees LEAVE and RECONNECT. Reconnecting starts again from the last pitch.
- **A phone is only in the background** (a call, a message): the link waits for it.
- **A friend leaves on purpose:** the host is told and can finish against the CPU.
