# 01 · Product Requirements: Scrapball

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Status:** built as version 2.0. Where [Version 2](#version-2) and older text differ, Version 2 is right.  
**Direction:** [Concept brief](00-concept-brief.md) · **Technical design:** [TRD](02-TRD.md) · **Player journey:** [App flow](03-App-Flow.md) · **Interface:** [UI/UX brief](04-UI-UX-Brief.md)

## In one sentence

Scrapball is an original, landscape, 2.5D baseball game for phones in which real baseball is played properly and every dirty trick lives on the main controls.

## Who it is for

- Phone players who want a real baseball game in a few spare minutes, not a home-run derby or a card collection.
- Baseball fans who enjoy counts, double plays, base running and a close ninth-inning feeling, without a simulation's roster and slider load.
- Players who like a rowdy, physical scrap and the cheeky pleasure of a tactic that is not in the rulebook.

## The promise

1. **The baseball works.** Balls, strikes, outs, base runners and scoring are real, readable and complete enough to finish a proper game.
2. **Dirt is a first-class choice.** In Full Scrap, dirty actions are always on the main controls and officials never punish them. Clean play remains viable because dirty moves cost execution risk, not umpire approval.
3. **The bench matters.** Short, optional dugout games turn a half-inning break into a small decision.
4. **The player you control has a name.** On defence, the selected non-pitcher wears a floating nameplate. The pitcher is never in the selection.
5. **Grudges become scraps.** Hard play and dirty play fill the Grudge meter. When it boils over, the benches clear and the winner gets fired up.
6. **It works on a phone, offline.** The whole game is local after one complete online visit.

## Words we use

| Term | Meaning |
|---|---|
| **Full Scrap** | The default ruleset. Dirty actions are available; officials do not warn or eject for them. |
| **Clean** | Optional ruleset. Dirty actions, Sign Lift, Grudge and scraps are removed. |
| **Load It Up** | Pitching dirty action. Adds break for a short stretch at the cost of control. |
| **Lean In** | Batting dirty action. Try to wear an inside pitch and take first base. |
| **Take-Out Slide** | Baserunning dirty action. Try to break up a double play. |
| **Grudge** | Shared match meter filled by hard contact and dirty play. A full meter leads to a scrap. |
| **Scrap** | A short, slapstick bench-clearing contest. No injuries and no ejections in Full Scrap. |
| **Fired Up** | The batting boost won by the team that wins a scrap. |
| **Sign Lift** | Optional pattern-recall dugout game that reveals one upcoming pitch type. |
| **Nameplate** | The floating player label on defence. Only non-pitchers have selectable nameplates. |

## The player's experience

The player takes one of two original clubs and plays as the **home team** against the CPU. A match is scheduled for **three innings**, with full extra innings if the score is tied. The player pitches and fields in the top half; the player bats and runs in the bottom half.

On defence, the view is a fixed elevated broadcast angle across a layered, illustrated ballpark. Every non-pitcher has a name tag. Tapping one selects that fielder and enlarges their nameplate for the next play. The pitcher is separate: the player chooses a pitch, aims, and releases at the accuracy prompt.

At bat, the player moves a swing reticle and times the swing. A clean swing, a walk, a steal or a sound piece of fielding can win a game without a single dirty act. So can a deliberate elbow, a loaded ball or a pair of spikes aimed at a shortstop.

Between half-innings, when the player's club is due to bat, the dugout offers **Sign Lift**. A successful round reveals the CPU's first pitch of the next at-bat. If the player skips it, nothing is lost.

The **Grudge** meter measures the temperature of the game. It fills from hard contact and dirty attempts. When it is full, the next completed play starts a **Scrap** before the next pitch. The player and CPU trade timing-ring taps; the first to three good connections wins. Nobody is thrown out. The winner's batters are **Fired Up** for their next turn at bat.

At the end, the final score, line score by inning, and simple highlights appear. A rematch or a return to the title is one tap away.

## v1 requirements

### Match and field

- **MATCH-01 — A complete three-inning game.** A single player chooses one club, plays as the home team and faces the CPU in a three-inning exhibition. A tied game continues in full extra innings until there is a winner. A walk-off ends the game immediately. If the home side leads after the top of the final scheduled or extra inning, the bottom half is not played.
- **MATCH-02 — Real outcomes.** Balls, called and swinging strikes, fouls, walks, strikeouts, hit-by-pitch, hits, outs and runs all resolve. A foul with two strikes stays alive. Three outs end the half-inning. Standard count and force rules apply to walks and hit-by-pitch.
- **MATCH-03 — Lineups and roles.** Each club has a nine-batter order with a designated hitter and one starting pitcher who works the whole game. The pitcher is not in the batting order. The batting order wraps. Each club has nine batters plus a pitcher: 80 original players. There are no substitutions.
- **MATCH-04 — Basic base running.** Runners occupy first, second and third. Walk and hit-by-pitch force advances apply. On fair hits, runners advance automatically by default; during a live play the player can select a runner and send or return them. Before a pitch, a runner can be told to steal. Ground balls with a runner on first and fewer than two outs can become double plays.
- **MATCH-05 — Fielding plays.** A ball in play can be caught for an out, fielded and thrown for a force, become a hit, or become an error. Baserunners can be caught stealing. Outfield and infield outcomes are arcade-readable, not a ball-flight simulation.
- **MATCH-06 — Eight clubs, one ballpark.** The game ships with eight original clubs, their players and one original ballpark. Every club spends the same 20 stat points on hitting, throwing, fielding and running, and has one special trick (`src/data/clubs.json`). Club and player names, art, text and audio are original. No real-world team, player, league or broadcast branding appears in the game.

### Pitching, hitting and fielding

- **PITCH-01 — Pitching.** Before delivery, the player chooses one of three pitch types, drags a target in or around the strike zone, then holds and releases THROW as the accuracy ring closes on its sweet spot. Timing and target quality affect the pitch result. Input is locked once the ball is released.
- **BAT-01 — Batting.** The player moves a swing reticle inside the strike zone and taps SWING to time the pitch. The reticle keeps moving until the swing, and is drawn as big as the bat's reach. A thin ring rides on the ball and turns yellow when it is time. Contact quality comes from timing and reticle overlap. Not swinging takes the pitch for a ball or strike. The CPU delivers all opponent pitches.
- **FIELD-01 — The nameplate rule.** On defence, every non-pitcher has a small name tag floating above them. Before a pitch, tapping a tag selects that fielder; their nameplate grows and hangs over them for the play. The pitcher has no selectable tag. If the player does not choose, the game selects the fielder nearest the projected play. The active nameplate stays pinned to the controlled fielder while the ball is live.
- **FIELD-02 — Fielding.** After contact, the player moves the selected fielder. Base buttons throw the ball; one tapped early is remembered and thrown as soon as the ball arrives. Control passes to whoever has the ball. The other fielders and CPU runners are AI-controlled. The selected fielder remains under control until the play ends or the half-inning ends.

### Dirty play and the rulesets

- **DIRTY-01 — Full Scrap by default; Clean is one choice.** A first-run Setup screen starts with Full Scrap selected. In Full Scrap, every dirty action is on the main gameplay controls and officials never warn or eject for it. The choice persists to the next new game. Clean removes dirty controls, hides and freezes Grudge, skips Sign Lift and never starts a Scrap. The active ruleset is shown on Setup and in Pause.
- **DIRTY-02 — Load It Up.** While pitching in Full Scrap, activating Load It Up doctors the next three pitches, or the rest of the half-inning if it ends sooner. Those pitches get sharper break; the release sweet spot is smaller, and a badly missed release can become a wild pitch with runners advancing. It cannot be stacked and its control is disabled while active.
- **DIRTY-03 — Lean In.** During an inside pitch, a timed LEAN IN input can deliberately wear the ball and take first base, forcing runners normally. A missed window is a strike. It is available only while the pitch is in flight.
- **DIRTY-04 — Take-Out Slide.** When the player's runner is approaching a force at second on a potential double play, a timed prompt offers TAKE-OUT SLIDE. Good timing raises the chance that the pivot throw is dropped or pulled wide, letting the batter-runner reach. A miss leaves the routine double-play outcome. There is no interference call or ejection in v1.
- **DIRTY-05 — No automatic advantage.** Dirty actions carry execution risk or a worse position rather than being strictly stronger than clean play. A player must still hit the prompt, and Clean remains a complete way to play.

### Grudge, the scrap and the dugout

- **GRUDGE-01 — Filling the meter.** A single shared Grudge meter rises from hard-hit contact and dirty attempts; successful dirty plays add more. When it is full, the next play that ends without ending the game triggers a Scrap before the next pitch. If that play is the third out, the Scrap happens before the half-inning break. The game ending takes priority over a Scrap. Grudge resets to zero after the Scrap. Clean freezes and hides it.
- **GRUDGE-02 — The scrap.** A short timing-ring contest: tap when the shrinking ring reaches the sweet spot. The first side to three clean connections wins; there are at most five exchanges. The CPU's timing is driven by the match seed and tuning. The scrap has no ejections, injuries or gore. It cannot be skipped.
- **GRUDGE-03 — Fired Up.** The scrap winner's batters get a wider swing-timing window for the rest of their current batting half if they are batting, otherwise for their next batting half. The boost expires when that half-inning ends. The loser gets no further penalty.
- **DUGOUT-01 — Sign Lift.** At a half-inning break when the player is due to bat and Full Scrap is active, the game offers an optional five-to-ten-second pattern-recall game. A sequence of three to five symbols is shown; the player repeats it on four large pads. Success reveals the CPU's first pitch type of the player's next at-bat; missing or choosing SKIP gives no bonus. The reveal is consumed by that first pitch.

### Saving, offline play and interface

- **SAVE-01 — Checkpoint saving and Continue.** There is one active game. It saves after every completed play and at every persistent phase boundary: next pitch, half-inning break, Sign Lift, Scrap start, resuming from Scrap, and game over. Continue restores score, inning, half, count, outs, runners, lineups, ruleset, Grudge, Load It Up pitches left, Fired Up state and any Sign Lift reveal. A pitch or live play in progress is not saved; closing during one resumes from the pre-pitch checkpoint for that play. A play already resolved stays resolved even if the app closes before its animation ends.
- **PWA-01 — Offline play.** After one complete online load, the game cold-starts, plays and continues with no network connection. It needs no account, backend, telemetry or runtime network request. Cached game files may be removed by the browser under storage pressure; a clear offline page explains that one online visit is needed to restore them. Saves stay on the device.
- **UX-01 — Landscape and pause.** The match is played in landscape with a fixed camera and two-thumb touch controls. Mouse input follows the same pointer model on desktop. Portrait orientation pauses play and shows a rotate prompt. Backgrounding the app pauses it. Pause can freeze any live action.
- **UX-02 — Readable feedback and basic options.** Every callout has a visible text or symbol equivalent. Dirty and clean actions differ by label and icon as well as colour. Touch targets are at least 44 CSS pixels. Settings include separate music and effects levels, a reduce-motion option that follows the device preference, and optional vibration. How to Play and Pause are reachable in one tap from the title and match.

## Baseball rules in the slice

These are the deliberate arcade simplifications behind “real baseball” in v1. The rules engine owns them and tests them.

- Both clubs use a designated hitter. One starting pitcher throws the whole game. There are no relief pitchers, pinch hitters, defensive substitutions or injuries.
- Runs, hits and outs use standard definitions. Extra innings are full innings. A run scored in the bottom half that puts the home team ahead ends the game immediately.
- Runners advance automatically by default on fair hits. The player may override a runner's destination while the ball is live. There is no tag-up advancement on caught fly balls, no lead-off, pick-off, balk, squeeze, double steal, rundown or appeal play.
- Caught stealing is an out. A double play is a ground-ball force play; the Take-Out Slide is the only way the player can disrupt its turn.
- There are no weather effects, pitch counts, fatigue, defensive shifts, instant replay, challenged calls or intentional walks.
- Strike-zone and timing judgments are deterministic from the input and the match seed. Presentation effects never change a call.

The full list of dirty actions is open in future versions. Nothing is ruled out on taste grounds; the three in this slice are the first that use the pitching, batting and running controls.

## Not in the vertical slice

- Full nine-inning games, seasons, a franchise, roster management, player growth, trades or unlocks.
- More than one ballpark.
- More dirty actions, more Sign Lift-style dugout games, or more than one scrap type.
- Bullpens, substitutions, injuries, ejections, suspensions or a “Bush League” official-enforcement ruleset.
- Online multiplayer, cloud saves, accounts, online leaderboards, live events or any server feature.
- Real-world or licensed teams, players, logos, stadiums, commentary or music.
- Free-camera 3D, full physics simulation, gamepad and keyboard remapping, or screen-reader narration.

## How we know the slice works

1. A first-time player can go from Title through Setup to the Result screen using touch only, without a soft-lock, after reading only the in-game How to Play.
2. A scripted Full Scrap game reaches and exercises nameplate selection, all three dirty actions, Sign Lift, a full Grudge meter, a Scrap, Fired Up and an extra-inning finish.
3. After a completed pitch, closing and reopening the game offline restores the same score, inning, half, count, outs, runners and ruleset.
4. Closing during a pitch or Scrap returns to the last valid checkpoint and never corrupts the previous save.
5. A Clean game never exposes a dirty action, Sign Lift, Grudge or Scrap, and still completes normally.
6. Seeded CPU-only games produce legal state at every step: no negative counts, always three or fewer outs before a change, and line-score totals equal the final score.
7. The title is interactive and the match runs within the budgets in the [TRD](02-TRD.md) on the reference phones, including a cold launch from the home-screen icon with the network off.

## Risks and answers

| Risk | What we do about it |
|---|---|
| The nameplate idea makes the field cluttered or hard to tap | Draw resting tags small but give them 96 × 96 logical hit areas; test eight-tag layouts over real ballpark art early. See the [UI/UX brief](04-UI-UX-Brief.md). |
| A Godot web build is heavy for a phone PWA | 2D layered art, one fixed camera, pre-rendered audio and a small slice; validate export size and cold start before content production. |
| PWA cache and save behaviour differs by browser | Local checkpoint saves, explicit persistent-save warning, an offline fallback page, and real-device tests with the network off. |
| Baseball edge cases swallow the schedule | The rule list above is the contract; anything not listed is out of v1. Pure rules tests cover the listed cases. |
| Dirty play makes clean play pointless | Every dirty move is a trade-off, not an upgrade. The Clean ruleset and seeded balance tests keep both routes honest. |

## Still open

Final title and trademark check, club and player names, art and audio direction, exact touch bindings, tuning values, and whether a Bush League enforcement mode is added after the slice. These do not block starting the vertical slice.

## Version 2

Added on request. These replace the older rules they name.

- **CAM-01: cameras.** Catcher's Eyes, Strike Zone, High, Behind Pitcher and Wide, for batting and for pitching. Batting also has Low Behind and High Wide; pitching also has Catcher's Mirror and Center Field. Settings and Pre-Game have a Batting Camera and a Pitching Camera list, and each choice is remembered. From every seat the strike zone and the pitcher's hand stay in sight. The view follows the ball when it is hit. Home runs are shown again; a tap skips it, and Calm camera turns it off.
- **PITCH-02: the meter (replaces PITCH-01's ring).** Three taps: wind up, power, accuracy. More power is faster and harder to control. The aim marker stays until the ball reaches the plate. Only the pitcher sees it.
- **BAT-02: hitting.** A mark on the zone starts where the ball looks like it is going, then slides to where it is really going. Normal, Contact and Power swings. A report card after each swing says early or late and shows the bat against the ball.
- **FIELD-03: be anyone (replaces FIELD-01 and the "pitcher is never in the selection" promise).** Any of the nine fielders can be picked, before the pitch or while the ball is live.
- **DUGOUT-02: the dugout.** Open only while you bat: at the break before your half, or from the DUGOUT button before a pitch (two phones: only at the break). All nine hitters stand there in order. Tap one to send them up now, and whoever was due waits on deck. It changes the order, not the team, so nobody comes out. It works on a fresh count, not for someone on base, and nobody can be called up twice in a half. The computer never bats for you.
- **DUGOUT-04: four games in the dugout.** Tee Toss (power), Pine Tar (contact), Seed Spit (vision) and Cap Shuffle (speed) are played by whoever is up, in the dugout itself. One try each per half, zero to three stars, all optional. The boost lasts until the half is over.
- **CLUB-01: rivals and spare arms.** The eight clubs of MATCH-06 form four rival pairs, and each has two relievers. Before the 20 points go on, club totals stay within 6% of each other. In 2,016 computer games every club won between 43% and 54%. The computer never uses players from the shop, so that has not moved. `node tools/balance.mjs` measures it again, and adds each shop player to every club: none may change a club's winning by more than 6 points.
- **HARD-01: Rookie, Veteran, Legend.** Veteran is the version 1 balance.
- **ARM-01: stamina and bullpen (replaces "one starting pitcher").** A starter and two relievers. A pitcher who leaves cannot come back. Pre-Game lets you start any of the three.
- **BENCH-01: substitutions.** Three spare players a club: a slugger, a sprinter and a glove. Before a pitch, put one in for the batter, a runner or any fielder. You play as them. Whoever comes out stays out.
- **FIELD-SWITCH: one button, two jobs.** While the ball is live, SWITCH takes the fielder who reaches it soonest; tap again for the next. Between pitches the same button says FANS: pick a fielder, then words ("Let's go!") or a move (wave, tip cap, flex, point). Only on defence, only for fun: no Grudge, no Fired Up, no effect on the game.
- **BAT-METER: contact meter.** After each swing, 0 to 100% for how well it met the ball. PERFECT needs good timing and a good aim. A perfect hit is never foul and nobody is out on it, unless a player taps GO and sends a runner for a base they did not have to take.
- **SHOW-01: tantrums.** Striking out swinging plays one of ten: broken bats, wrecked dugout, meltdowns, and words with the umpire.
- **SHOW-02: Bowey and Dolly.** Both clubs' bat dogs are in every view all game, in their club's colour and crest with their own names on. Bowey fetches the bat after a hit.
- **SHOW-03: cities.** New York, Chicago, San Francisco, London, Tokyo or Scrap Town behind the bleachers. Each club has its own; SETTINGS can pin one.
- **PRACTICE-01: practice.** Pitching, hitting, the dugout games and Sign Lift, with no score and nothing to lose. Some quests count here.
- **PREGAME-01: one screen before every game.** Career, quick game and practice all pass through it: starting pitcher, batting order with the DH, house rules, level and both cameras. A career also shows how the other club has been doing and the quests this game can move. START GAME takes it as it stands, and your choices are there next time.
- **CAREER-01: career.** One of eight clubs, 14 games (every other club twice), then a semi-final and final for the top four. A new year can follow.
- **CAREER-02: XP and players.** Win 100, loss 25, each run 10 (up to 10 runs), each home run 25, beating the rival 50 more. That XP is a bank, spent on one player at a time: hitters on power, contact, speed and fielding, the DH on power and contact, pitchers on pitching. Five steps each, at 20, 30, 40, 50 and 60 XP. A new career starts everybody again. A career from before this change gets all its points back to spend. Every 250 XP is a level, and a level pays 50 coins. The rankings show the same points for all eight clubs.
- **CAREER-03: rivals, trophies, spare copies.** Rivalry games start with Grudge half full in Full Scrap. Awards go on a trophy shelf that keeps every year. A career can be saved to a file and restored; a damaged or changed file is refused.
- **QUEST-01: quests.** Three a day, new at midnight, and two bigger ones a week, new on Monday, by the clock of the phone. They pay XP and coins by themselves the moment they are done. An unfinished one is gone, with no credit afterwards. XP earned without a career waits for the next one.
- **SHOP-01: the shop.** Coins come from quests and levels, never from real money. Eight new players, each with a strength and a weakness, join the current career, never improve, and take a spot in Pre-Game. Jersey colours, eye black, shades, a gold chain, bats, gloves and nameplates are only looks, and are yours for good. Clothes unlocked by levels before this change are kept.

Still out: nine innings, trades, more parks, online play with strangers, accounts.

## What changed while building

- **BC-01 — Bush Connect (added on request).** Two phones near each other can share one game. The host is home and pitches first; the friend is away and bats first. Everything works for both players: fielding, running, dirty tricks, Sign Lift and a scrap where both tap their own ring.
  - Three ways to link: pick a nearby game from a list, type or scan a four-letter code, or swap two QR squares with no internet at all.
  - Both phones must share a Wi-Fi network or a hotspot. Web pages cannot use Bluetooth or AirDrop to find each other.
  - If a phone drops out, the game waits. Reconnect with the same code, or let the CPU take over. Linked games are not saved.
- "Online multiplayer" stays out of scope: no playing with strangers, no accounts, no far-away games.
- Rules the PRD left open: a scrap that is tied after the last ring goes to the steadier timing. There is no dropped third strike, and runners cannot tag up on a caught fly.
