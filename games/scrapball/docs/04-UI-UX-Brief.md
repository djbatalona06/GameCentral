# 04 · UI and UX Brief

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Status:** built as version 2.0. Where [Version 2](#version-2) and older text differ, Version 2 is right. See also [as built](#as-built).  
**Product rules:** [PRD](01-PRD.md) · **Player journey:** [App flow](03-App-Flow.md) · **Implementation:** [TRD](02-TRD.md) · **Direction:** [Concept brief](00-concept-brief.md)

## Feel in three words

**Rowdy. Chunky. Legible.**

Scrapball should look like a sun-faded 1970s bush-league programme left on the dashboard of a pickup truck: halftone grain, fat ink outlines, warm paper, stamped lettering and a ballpark built like a pop-up book. The look is affectionate, not sneering. The dirt is cartoon mischief, not real menace.

The field is the star. The interface sits around its edges and never makes the player hunt for the ball or the nameplate.

## Palette

| Token | Hex | Used for |
|---|---|---|
| **Ink** | `#1B211C` | Outlines, shadows, primary text on light surfaces |
| **Paper** | `#F5E6C4` | Cards, ordinary buttons, light text on dark fills |
| **Mustard** | `#EFB63C` | Primary actions and the selected fielder; always with Ink lettering |
| **Stamp** | `#B43C22` | Dirty-action controls and Grudge; always paired with the word DIRTY or a Grudge label |
| **Clean Blue** | `#2C7E8F` | Timing-ring success, clean-state accents and neutral confirmations; never the only signal |
| **Clay** | `#B55A36` | Infield dirt, base paths, skid marks |
| **Turf** | `#4B6E4B` | Grass, outfield depth, painted outfield wall accents |
| **Sky** | `#A9C7C4` | Sky, distant stands, the quiet third of the field palette |

Light surfaces carry Ink text; Stamp and dark fills carry Paper text. Paper text on Stamp is at least 4.5:1, and Ink on Paper or Mustard is much higher. Clean Blue is an accent, not a background for small text.

The palette is warm and print-like. Do not introduce glossy gradients, neon glow, glass panels, pure white or pure black. Halftone, misregistered colour blocks and paper grain are welcome in backgrounds and cards, but never over the ball, nameplates or labels. Texture may not lower contrast.

## Typography and copy

- **Display:** `Alfa Slab One` (OFL) for the wordmark, club names, result numbers and big stamps. It gives the 1970s sports-programme voice.
- **Interface:** `Barlow Condensed` (OFL) in SemiBold and Bold for HUD, buttons, scorecards and help. Use sentence case for instructions; HUD and buttons are uppercase.
- **Logical sizes at 1280 × 720:** instructions and body at least 30 px; HUD labels 30–36 px; action labels 36–42 px; plate calls 56–72 px; title and final numerals 96 px and up. Credits may be 24 px.
- Bundle the font files locally with their licence. Do not fetch fonts at runtime.
- **Voice:** clipped, rowdy, plain and good-natured. Short sentences. Cheeky about the trick, never cruel about a person or group. No slurs, real-player references or real-team shorthand.
- Useful labels: **PLAY BALL**, **CONTINUE**, **START GAME**, **THROW**, **SWING**, **LOAD IT UP**, **LEAN IN**, **TAKE-OUT SLIDE**, **STEAL**, **GO**, **BACK**, **READ THE SIGNS**, **SKIP**, **PLAY AGAIN**, **TITLE**, **RESUME**, **QUIT TO TITLE**.
- Example microcopy:
  - Overwrite: “Start fresh? Your saved game will be replaced.”
  - Save warning: “Can't save on this device. Keep this tab open to finish the game.”
  - Clean choice: “No dirty tricks. Just baseball.”
  - Rotate: “Turn the phone sideways. The game waits.”
  - Offline page: “Connect once to load Scrapball, then it can play offline.”

## Layout

Design on a **1280 × 720 logical canvas**, landscape, with the Stage filling any wider or slightly taller landscape viewport. Apply the device safe-area insets to all fixed UI. Never put an essential control under a notch, camera cutout or rounded corner.

```
┌──────────────────────────── 1280 × 720 logical ─────────────────────────────┐
│  AWAY 0     ▲ 2ND      ● ● ○      B 2 · S 1       HOME 0             [II]  │
│  GRUDGE  ▰▰▰▰▰▰▱▱▱▱  60%                         LOADED ×3                 │
│                                                                              │
│                    LF · BULL       CF · PEAK       RF · DOC                  │
│                          SS · ROOK     2B · TANK      1B · MOSS             │
│                     3B · CHIP          [ACTIVE NAMEPLATE]     C · SPLINTER   │
│                               P · no selectable tag                           │
│                                                                              │
│   ┌──────────────────┐                                        ┌────────────┐ │
│   │  drag to aim /   │                                        │ LOAD IT UP │ │
│   │  move / steer    │                                        │   DIRTY    │ │
│   └──────────────────┘                                        │ HEAT  HOOK │ │
│                                                               │ CHANGE     │ │
│                                                               │   THROW    │ │
│                                                               └────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

This is a schematic, not a fixed formation. The real field art supplies the fielder anchors. The zones are:

- **Top:** scorebug, outs, count, base diamond, Grudge/effect chips and Pause. Keep them on one shallow rail so they do not crowd the sky or hide high fly balls.
- **Centre:** the play. The ball, batter, pitcher, active fielder and selected nameplate have first claim on this space. Overlays in menus never cover the active play.
- **Bottom-left:** the left-thumb drag surface for aiming, moving or steering. No permanent joystick base; a ghost ring appears wherever the thumb lands.
- **Bottom-right:** the action deck. Only controls relevant to the current phase appear. The largest button is the current primary action: THROW when pitching, SWING when batting, the base choice when fielding, GO/BACK when running.
- **Bottom edge:** at least 96 × 96 logical units for every touch target, with 12 logical units between neighbours. Invisible hit rectangles may be larger than the drawn control.

For very small landscape phones, the logical layout scales as a whole; do not squeeze extra controls into the centre. If something does not fit, hide a secondary affordance, not the ball or the primary action. In portrait, a full-screen rotate overlay appears and play pauses.

## Components and states

### Scorebug and match status

A cream paper scorecard strip pinned along the top rail, edged in Ink with a hard offset shadow. It carries, in reading order: away abbreviation and runs, inning arrow and half, three out dots, ball–strike count, home abbreviation and runs, and base diamond. Bases fill with a small runner shape, not colour alone.

- **Grudge:** a chunky bar beneath the left side of the scorebug, labelled `GRUDGE`. It fills with Stamp and a diagonal hatch. At full it reads `SCRAP READY!` and the hatch animates only when reduced motion is off. The bar and all its labels are absent in Clean.
- **Effect chips:** `LOADED · 3` with a ball-jar icon beside the pitch controls; `FIRED UP` in Mustard beside the benefiting club; `FIRST PITCH: HOOK` near the batting controls when Sign Lift succeeded. Chips use text plus a small symbol.
- **Out dots:** three outlined circles; an out is an Ink-filled circle with a small diagonal mark. Count uses the letters `B` and `S` plus numerals, not dots alone.
- **Pause:** a 96 × 96 Paper square with a bold `II` glyph and an accessible label. It sits top-right inside the safe area.

### Nameplates — the signature component

The nameplate is how defence is played and how Scrapball looks like itself.

- **At rest:** each of the eight non-pitchers has a small Paper tag hanging from a short leader line above their head. Show the position code and the player's short name (`SS · ROOK`). The resting tag uses Barlow Condensed SemiBold around 28 px, Ink outline 3 px, slight tilt and a small hard shadow.
- **Selected:** the tag grows to roughly 1.4 times the resting size, turns Mustard, gains a thick Ink border and a chevron pointing down at the fielder. A thin Mustard ring and corner ticks appear around the fielder's feet. This is the active nameplate; it stays pinned to that fielder for the entire play while the ball is live. Size, shape, fill and ring all say “selected”, so colour is not doing the work alone.
- **Touch area:** every resting tag has an invisible hit rectangle of at least 96 × 96 logical units. Resting tags avoid each other where possible; the selected tag may overlap scenery but never the ball or the primary action deck. It is drawn above actors and below modal overlays.
- **The pitcher never has a tag.** Do not draw a disabled or greyed-out tag on the mound. Pitching has its own controls and its own name in the scorebug.
- Selection feedback: a 120 ms lift and tiny tick sound; reduced motion cross-fades the states and keeps the tick. The selection persists until another tag is tapped or the half-inning ends. On a new half it returns to the fielder nearest the projected play.
- During live play, the other seven tags dim slightly and do not accept taps. The active tag follows its fielder.

### Action deck

One visual family for ordinary play and one for dirt, with never a scavenger hunt for either.

- **Ordinary buttons:** Paper fill, 4 px Ink outline, hard offset shadow, Ink uppercase label. Primary button is Mustard with Ink text and a thicker bottom edge. Pressed state sinks 2–3 px and collapses the shadow; focus uses a visible high-contrast double outline.
- **Pitch cards:** three small Paper cards labelled with a tiny break pictogram and the pitch name. The chosen card lifts and takes a Mustard tick. Pitch types are always named in text; the pictogram is redundant.
- **Dirty controls:** Stamp fill, Paper text, a heavy top ribbon reading `DIRTY`, and a simple original icon (a jar for Load It Up, an elbow guard for Lean In, a sliding spike for Take-Out Slide). They are placed next to the ordinary controls they modify, never inside Pause, a long-press menu or a settings page. Disabled dirty controls say why in one or two words: `LOADED` with a count, or `NO DOUBLE PLAY`.
- **Timing prompts:** a clean ring closes around a target dot with a pale Clean Blue sweet-spot band. The player taps when the ring meets the band. A successful release flashes the band and shows `GOOD`; a miss shows `OFF` and the ring breaks. Shape, position and text carry the result as well as colour. At bat the ring is thin and rides on the ball, never on the aim.
- **Do not show** every control at once. Pitching shows pitch cards, LOAD UP, target and WIND UP. Batting shows reticle, SWING and — only while the pitch is on its way — LEAN IN. Fielding shows base throws for the whole play, so a throw can be picked early. Baserunning shows runner chips and GO/BACK only while the ball is live.

### Plate calls and result stamps

A result banner drops just below the top rail, in the upper-middle of the field: **BALL**, **STRIKE**, **FOUL**, **OUT!**, **SAFE**, **HOME RUN**, **CAUGHT STEALING**, **DOUBLE PLAY**, **ERROR**. Each has a distinct shape or icon as well as text. Hold for 0.7–1.0 seconds, long enough to read, and never cover the active nameplate. A dirty act also gets a short Stamp stamp — **LOADED!**, **LEANED IN!**, **TAKE-OUT!** — with its icon.

## Screens

### S-01 — Title

A full-bleed day-game diorama: the ballpark ready but empty, a few cutout figures loitering, a gently shifting flag or cloud. A large Alfa Slab One **Scrapball** wordmark and the tagline sit over the quiet sky side. Menu items stack along the lower-left or centre, outside the field's action area: **CONTINUE** when a save exists, **PLAY BALL**, **HOW TO PLAY**, **SETTINGS**. The Continue card also names both clubs, the score and the last saved half-inning in small type; the primary action is unmistakable. A small “Playable offline after one visit” line can sit in the footer. No carousel, no news feed, no instalment nag.

### S-02 — Setup

A wide paper programme on a darker stadium backdrop. Two large club cards carry an original crest, club name, short colour stripe and three named batters. Selected card: Mustard tab, Ink check mark and a lifted border. The unselected club is labelled `CPU`. Below is a **SCRAP RULES** strip with two big options:

- **FULL SCRAP** — “Dirty tricks on. No umpires.” (default)
- **CLEAN** — “No dirty tricks. Just baseball.”

The active option has a check and a lifted border, not only colour. **START GAME** is the Mustard primary at bottom-right; Back is Paper at bottom-left. The same ruleset is mentioned in Pause later.

### S-03 — Match field

The base play screen. Layout, nameplates, scorebug and action deck follow the sections above. Additional handoffs:

- On first entering defence, the eight resting tags fade in over half a second with a one-line hint: “Tap a name to take that fielder.” This hint appears once per match, not as a blocking dialog. If no tag is chosen, the default is visible immediately.
- A Sign Lift reward appears as a compact chip near the batting controls, never a modal. The CPU's first pitch type name stays visible until that pitch is resolved.
- On contact, the camera glides (see Version 2); the active nameplate and ball carry the eye. There is no cut to a different field view that hides the nameplate.
- After a pitch resolves, show the banner and result first. The next pre-pitch control deck returns only after the result has been read. Repeated taps during this gap do nothing.
- When the Grudge meter fills, a brief `SCRAP READY!` stamp appears on the meter. The comic takeover arrives after the current result, not on top of the ball.

### S-04 — Half-inning break

A cream newspaper-style line-score card over the field, headed by the next half (`BOTTOM 2`). Rows for both clubs; runs by inning in a neat grid; a total column. A small note names the next batter or pitcher in plain language. **CONTINUE** is the single Mustard button at bottom-right. Pause remains top-right. If Full Scrap and the player is due to bat, the button goes on to S-05; otherwise directly to the next half.

### S-05 — Sign Lift

A centred comic panel framed as a spy's eye view from the bench. Title and one-line rule at the top. The catcher's sequenced symbols appear one at a time in a large window; progress pips beneath show which symbol is being shown. Then four large symbol pads replace the window; the player repeats the sequence. A row of attempt pips fills as each correct pad is tapped.

The card carries **SKIP** in Paper at all times. Correct sequence: big Mustard `GOT IT!` and the revealed pitch type named in words. Wrong or timed out: `NO READ` and straight back to batting. The whole attempt is five to ten seconds and uses no scrolling. Each symbol is distinct by silhouette, not just colour.

### S-06 — Scrap

The screen turns into an oversized comic-book panel: `BENCHES CLEAR!` in Alfa Slab One across the top, chunky cutout players in a harmless shoving scrum beneath, dust puffs and flying caps. No blood, injuries or weapons. Below it, the timing ring and two rows of three pips: `YOU` on the left in Mustard, `CPU` on the right in Clean Blue. Each good tap fills one left pip with an Ink stamp; CPU pips fill from the timing model. The first row to three ends the contest. Stamp `FIRED UP: [CLUB]` or `CPU FIRED UP` on the result; Grudge bar empties. In reduced motion, the panel is static and the pips change instantly instead of shaking or bouncing.

### S-07 — Result

A full paper scorecard, like the morning-after sports page. Final score is the biggest type after the wordmark. Beneath it, the line score by inning, then at most three short highlights with tiny original icons. Winner is written in words (`[CLUB] WIN`) and marked by a stamp. **PLAY AGAIN** is Mustard; **TITLE** is Paper. The Result stays the active save until a new game replaces it.

### S-08 — Pause

The field dims under Ink at about 60% and blurs only if performance allows; the score stays visible. A paper programme panel in the centre shows clubs, score, inning and a small ruleset chip (`FULL SCRAP` or `CLEAN`). Buttons stack: **RESUME**, **HOW TO PLAY**, **SETTINGS**, **QUIT TO TITLE**. The last is not Mustard. If a pitch or exchange is unresolved, the quit confirmation appears as a smaller paper slip over the panel. Pause works in every match phase, including during Sign Lift and Scrap.

### S-09 — How to Play

Short paper cards in a horizontal paged stack, each with one big original diagram and a few lines. Cards: **Play ball** (the innings and outs), **Pitch & field** (pitch ring, nameplate rule, move and throw), **Bat & run** (reticle, SWING, runner chips, STEAL), **Full Scrap** (the three dirty actions and Grudge), **Sign Lift & Scrap** (the two subgames), **Offline** (one online visit then add to home screen). Back returns to wherever it was opened. No wall of rules; the exact arcade rules are in the PRD, and the player can learn the rest by playing.

### S-10 — Settings

One paper sheet: **MUSIC** slider, **EFFECTS** slider, **REDUCE MOTION** switch (follows the phone's setting on first launch), **VIBRATION** switch (hidden or disabled with a label when the browser cannot vibrate), and **CREDITS & LICENCES** for fonts, audio and original art. Sliders show a numeral and a notch, not colour alone. Back saves immediately. No account, language, resolution or quality controls in v1.

### S-11 and S-12 — System states

- **Rotate overlay:** Ink field, a simple rotated-phone line illustration, the sentence “Turn the phone sideways. The game waits.” No buttons other than Pause context if already open. It clears only when the viewport is landscape; play returns through Pause.
- **Offline page:** cream page, Stamp band, the wordmark, one short sentence about reconnecting once, and a browser `Retry` button. It must work with no external font, image or script.

## Motion, sound and feedback

- **Nameplate tap:** 120 ms lift, tiny tick, subtle nudge of the leader line. Active tag settles with a 1-degree tilt.
- **Pitch:** glove pop, ring tone on release, a short trail on a well-struck ball. **Bat contact:** 60–90 ms hit-stop, a hard crack, a quick halftone burst and a 4–8 px camera punch. **Catch/throw:** glove thump, base dust, base buttons flash on success.
- **Dirty acts:** each one stamps in with its own short sound and icon: a jar glint and dull thunk for Load It Up, a whoosh and `LEANED IN!` for the elbow, a skid and dust fan for Take-Out Slide. No act triggers a police siren, red alarm or shaming overlay; Full Scrap treats it as cheeky.
- **Scrap:** comic panel snaps in, three beats of timing-ring taps, a rubbery crowd roar and a Stamp result. No slow-motion gore. Reduced motion swaps the snap and shake for a fade and static poses.
- **Audio direction:** small-park organ, handclaps, a fuzz-guitar sting for the title and dirty stamps, dry bat cracks and glove thumps. All original or licensed for the project. Pre-render the music and effects. Audio starts after the first tap. Music and effects have separate levels and can be brought to zero.
- **No information is audio-only.** Every plate call, out, run, success and failure appears in words or an icon on screen. No flashing above three times per second. Pause stops motion and audio immediately.

## Accessibility and comfort

| Need | v1 response |
|---|---|
| Motor | Targets at least 96 × 96 logical (about 50 CSS px on a 667 × 375 landscape phone); 12-unit gaps; primary action anchored in one place; no mandatory two-finger chord; taps during resolution are ignored; pause freezes everything |
| Low vision | Large type, bold condensed HUD, high-contrast Ink/Paper, gameplay text at 30 logical px or more, no texture over labels |
| Colour blindness | Every state has a second cue: nameplates grow plus a ring; dirty buttons say DIRTY plus an icon; pips carry stamps; Grudge says SCRAP READY; banners carry words/icons |
| Motion sensitivity | Reduce Motion can follow the phone or be set manually; removes shake, hit-stop, parallax, flash, bounce and animated crowd; timing rings and banners stay |
| Hearing | Every call has an on-screen text or symbol twin; separate music/effects levels |
| Comfort | Pause anytime, auto-pause on backgrounding, portrait rotates pause, no streaks, timers, notifications or rewards that depend on time away |

Not promised in v1: screen-reader narration, full keyboard/gamepad remapping, a timing-assist mode and colour-filter themes. These are future candidates, not hidden requirements.

## Guardrails for the look

- **Do** make the ball, active fielder and active nameplate the three brightest, clearest shapes in a play. **Do not** let banners, Grudge animation or the action deck compete with them.
- **Do** use the print-programme palette and typography everywhere, including system states. **Do not** mix in glossy sports-broadcast graphics, blue glass panels or modern neon.
- **Do** let the game look like a rowdy ballpark. **Do not** copy any real club's colours together with its name, logo, uniform or mascot; every mark is original.
- **Do** keep Full Scrap visible and confident on the main controls. **Do not** bury dirty play in a secret menu or scold the player for choosing it.
- **Do** keep all-important calls legible at arm's length on the smallest landscape phone. **Do not** shrink labels to make room for decoration.

## First art pass

Get these readable before drawing extras: the layered ballpark and field anchors; batter, pitcher and one fielder pose set; the ball, pitch ring and hit burst; the eight nameplate anchors and the selected state; the scorebug; the ordinary/dirty button families; the plate-call banners; and the Sign Lift and Scrap panels. If those work over real field art at the smallest target size, the rest of the slice has a visual language to follow.

## Version 2

- **Cameras:** in Catcher's Eyes the mitt sits at the bottom edge and the batter stands to one side, so nothing covers the ball. Name tags show only in the wide view and while the ball is live. Before the pitch, fielders are picked from a small 3 × 3 pad laid out like the field.
- **Moving camera:** from the hit to the end of the play it glides: back and up, then after a deep ball, then back out when somebody holds it so the bases can be seen. Reduce motion turns every glide into a cut.
- **The meter** is a paper bar with a power side and a blue accuracy band. The buttons say what the next tap does.
- **Aim and landing marks** look different: the pitcher's aim is a yellow target, the hitter's landing mark is red.
- **Swing report:** a small card with EARLY, GOOD or LATE in words and a picture of bat against ball.
- **The dugout** is a brown plank wall: a paper card with the mini game on the left, the field in a frame on the right.
- **Career home:** club and progress meter on top, four tabs, one big mustard button. Locked things say the level they need. Your own club is stamp red in the rankings, and a line marks the top four.
- **Jerseys:** eight colours, all from the same faded print family.
- **Trophies** are stamped paper badges, newest year first.

## As built

- **LOAD IT UP became LOAD UP** and moved beside THROW, so the panel no longer covers first base on small phones.
- **The catcher's nameplate** sits on the side away from the batter.
- **Bush Connect** is a normal web page panel in the same paper, ink and mustard. It needs a camera view and a keyboard, which the browser does better than the game engine.
- **On a computer:** arrow keys aim, Space throws and swings.
