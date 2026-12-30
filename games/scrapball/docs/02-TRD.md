# 02 · Technical Requirements

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Status:** built as version 2.0. Where [Version 2](#version-2) and older text differ, Version 2 is right. See also [as built](#as-built).  
**Product behaviour:** [PRD](01-PRD.md) · **Direction:** [Concept brief](00-concept-brief.md) · **Player journey:** [App flow](03-App-Flow.md) · **Interface:** [UI/UX brief](04-UI-UX-Brief.md)

This document owns how the vertical slice is built. Where it and the PRD differ, the PRD's player-visible behaviour wins and this document is corrected.

## 1. Goals and hard constraints

- One player, one phone, one offline-first PWA. No account, backend, telemetry or gameplay network call.
- A fixed-camera, landscape **2.5D look** built from layered 2D art and animated cutouts, not a 3D physics game.
- Real baseball outcomes, three dirty actions, Sign Lift, Grudge and one scrap in a three-inning vertical slice.
- Gameplay rules must be deterministic from saved state, input and a seeded random stream so they can be tested headlessly.
- A finished play must never be lost to a closed tab. An unfinished ball in flight may restart from its checkpoint.
- Keep the slice small enough to finish and test. Future features wait.

## 2. Stack

| Piece | Choice | Why |
|---|---|---|
| Engine | Current stable Godot 4.x, pinned in the project and CI | Agreed engine; strong 2D tooling and first-party Web export |
| Language | Typed GDScript | Web export supports it; C# cannot be exported to the Web in Godot 4 |
| Rendering | Compatibility renderer, WebGL 2, 2D nodes only | Godot 4's web target is WebGL 2 via Compatibility; no 3D pipeline is needed |
| Web export | **Thread Support off**, **Progressive Web App: on** | Single-threaded export avoids SharedArrayBuffer and cross-origin isolation headers, works on ordinary static hosting, and is the more compatible option for iOS |
| Logical canvas | 1280 × 720, landscape, `canvas_items` stretch with `expand` aspect | One layout for phone and desktop; safe-area insets applied on top |
| Static content | JSON in `res://src/data/`, validated and loaded into typed classes | Easy to tune, diff and test; no scene edits for balance values |
| Saves | Canonical JSON in `user://`, which the Web export persists in IndexedDB | Local to the device; works offline; no server sync |
| Audio | Pre-rendered Ogg Vorbis files; Web export's default Sample playback | Single-threaded/Sample mode on the web does not support procedural audio or AudioEffect buses; bake the sound in advance |
| Automated tests | Headless GDScript rules/save suites; Playwright for the web/PWA smoke test | Fast logic coverage plus a real service-worker/offline check |
| Hosting | Static HTTPS, relative paths, served under a stable base path such as `/scrapball/` | Required for service workers; the same build works on GitHub Pages or Vercel |

Do not add an ECS, a third-party test framework, a UI framework or an engine add-on to the slice without a concrete need. No gameplay code belongs in an `@tool` script.

## 3. Architecture

```
res://
  project.godot
  src/
    core/          pure rules, match state, deterministic random, tuning types
    app/           AppRouter, MatchController, SaveStore, SettingsStore, audio director
    stage/         ballpark layers, cutout actors, ball, VFX, field anchors
    ui/            screens, HUD, overlays and reusable touch controls
    data/          clubs, lineups, tuning, original names and copy
  tests/           headless rule, invariant and save suites
  docs/            these documents; excluded from the exported pack
```

Five layers with one-way dependencies:

| Layer | Owns | Must not |
|---|---|---|
| **Core** (`core/`) | `MatchState`, legal transitions, pitch/bat/run/field resolution, Grudge, subgame rules, PRNG | Read input, draw, read the clock for gameplay, play audio, touch `FileAccess`, or hold scene nodes |
| **App** (`app/`) | Current route and match phase, input-intent validation, commit order, save/settings, CPU orchestration and audio direction | Reimplement a baseball rule that belongs in Core |
| **Stage** (`stage/`) | Fixed-camera field, actors, ball path, nameplate anchors, hit/result animations | Mutate match state, choose outcomes, or call Core |
| **UI** (`ui/`) | HUD, scorebug, action deck, overlays, menus | Resolve gameplay; it only emits intents and renders view data |
| **Infrastructure** (`app/SaveStore`, `SettingsStore`, web bridge) | Local persistence, safe-area and reduced-motion queries, audio-unlock state | Decide game rules |

`MatchController` is the only object allowed to replace the active `MatchState`. UI and Stage receive immutable snapshots and typed event lists. A UI intent is checked against the current phase before it reaches Core.

## 4. Match state and the state machine

### Persisted phases

| Phase | Meaning | Next |
|---|---|---|
| `PRE_PITCH_PITCHING` | Top half. The player is pitching and fielding; the CPU is batting. Ready for selection, Load It Up and a delivery. | Result of the next play, or `SCRAP` / `HALF_INNING_BREAK` / `GAME_OVER` |
| `PRE_PITCH_BATTING` | Bottom half. The player is batting and running; the CPU is pitching and fielding. | Result of the next play, or `SCRAP` / `HALF_INNING_BREAK` / `GAME_OVER` |
| `HALF_INNING_BREAK` | The third out is recorded, the line score is updated and the next half is set. No pitch has been thrown. | `SIGN_LIFT` when eligible, otherwise the appropriate `PRE_PITCH_*` |
| `SIGN_LIFT` | The optional dugout minigame is waiting to start. | `PRE_PITCH_BATTING` after success, failure or SKIP |
| `SCRAP` | A completed play filled Grudge (or the third out did), and a scrap is waiting to start. | `HALF_INNING_BREAK` if the scrap followed the third out; otherwise the current half's `PRE_PITCH_*` |
| `GAME_OVER` | The match is complete and the result screen can be restored. | A new match or Title |

`BALL_IN_FLIGHT`, `IN_PLAY`, `PLAY_RESULT`, pause, and the active rounds of Sign Lift or Scrap are transient presentation states. They are never written mid-flight. `SIGN_LIFT` and `SCRAP` are persisted **at the start**; if the app closes during either attempt, that attempt restarts from its stored sub-seed and no partial reward is kept.

### Transition order after a play

`MatchController` asks Core for a `PlayResolution`. Core computes the complete next persistent state and returns the events the presentation needs. The order is:

1. If the game has ended, go to `GAME_OVER`. A walk-off or final out beats any pending scrap.
2. Otherwise, if the third out was recorded, apply the half-inning change and append the line score. If Full Scrap applies and Grudge is full, make the next persistent phase `SCRAP` with an “after scrap, show the break” flag; otherwise `HALF_INNING_BREAK`.
3. Otherwise, if Full Scrap applies and Grudge is full, make the next persistent phase `SCRAP`.
4. Otherwise, stay in the same half and return to the appropriate `PRE_PITCH_*`.

When a break continues, the only branch is:

- Full Scrap + player due to bat: `SIGN_LIFT`
- Everything else: `PRE_PITCH_BATTING` or `PRE_PITCH_PITCHING`

Clean never enters `SIGN_LIFT` or `SCRAP`. The match is the player's home game, so the player pitches in the top half and bats in the bottom half.

### Persisted `MatchState`

At minimum: schema revision; match seed and PRNG state; ruleset; scheduled innings (3); inning and half; outs; balls; strikes; score and line score by inning; each club's lineup and batting index; current pitcher; runner occupancy for first, second and third; selected fielder; Grudge; pitches left on Load It Up; Fired Up winner and expiry half; Sign Lift reward if pending; `after_scrap`; `last_play_summary`; and the persisted phase. Team, player, pitch-type and rule data live in validated content files and are referenced by stable IDs.

One half-inning key is `(inning - 1) * 2 + (0 for top, 1 for bottom)`. Fired Up stores the winning club and the key of the half at whose end it expires. Load It Up clears at the end of every half. The Sign Lift reward is spent by the CPU's first pitch of the next player at-bat. A pending walk-off or final out ends the game before any scrap starts.

## 5. Rules engine and live play

### One deterministic core

Core is a set of `RefCounted` GDScript classes with no scene-tree dependency. A command takes a serializable state, an intent and the match PRNG, and returns a new state plus `DomainEvent`s. A `DomainEvent` is a typed record such as `PitchResolved`, `Hit`, `Out`, `RunnerAdvanced`, `GrudgeFilled`, `ScrapWon`, or `PowerUpExpired`. Core decides; UI and Stage only present.

Two forms of play share that core:

- **Discrete decisions** — choose pitch, release accuracy, swing or take, Lean In, steal, throw choice. Inputs are normalised metrics (for example, signed timing error and reticle offset), not raw frame counts, so the same intent gives the same result at 30, 60 or 120 Hz.
- **Live fielding** — a small fixed-timestep (60 Hz) kinematic play model owned by Core. It covers the hit ball, the selected fielder, AI fielders and runners, catches and throws. It uses plain vectors and tuning data, not Godot physics bodies. The controller feeds it per-tick steering or a discrete throw intent. Stage interpolates positions for rendering only. `LivePlay` is never serialised; a restart returns to the pre-pitch checkpoint.

### Input and outcome rules

- Timing comes from the difference between the input time and the ideal time for that pitch, expressed as a signed value in `[-1, 1]`. Reticle accuracy is the distance from the pitch location in the logical strike-zone space. Both become an intent field.
- Pitch type supplies base velocity and break. Batter and pitcher ratings apply small multipliers. Contact quality combines timing and reticle overlap, then maps to the outcome bands in tuning data: miss, foul, out in play, or fair hit. A fair hit supplies exit quality, spray direction, landing zone and hang time for the fielding model.
- CPU pitch choices, swings, takes, throws and runner decisions come from Core using the same seeded PRNG. No AI decision is made by a UI timer or a scene animation callback.
- Hard-hit, error, wild-pitch, steal and double-play definitions live in tuning data. Tests use the same data.
- All balance numbers, probability weights and timing windows live in `src/data/tuning.json`; `core/` has no unexplained constants. Loading validates ranges and fails loudly in development, falling back to safe defaults only if a release pack is damaged.

### Dirty action hooks

| Action | Core state | Resolution hook |
|---|---|---|
| Load It Up | `loaded_pitches_remaining: 3`; clears at half end | Modifies pitch break and widens the timing error; the release band shrinks; a wild-pitch result can advance runners |
| Lean In | None beyond the in-flight intent | Inside-pitch timing window; success is a hit-by-pitch and a force advance, failure is a strike |
| Take-Out Slide | None beyond the live-play intent | Active only on a force at second with a double-play turn; a good input adds a throw-error chance, a miss leaves the routine turn |

Grudge increments are weighted per event in tuning (hard contact, dirty attempt, successful dirty act). When the value reaches its maximum, Core marks the next eligible play as the scrap trigger as described in Section 4. The scrap is a deterministic best-of-five timing contest stored with its own sub-seed; the first side to three successes wins. Fired Up is expressed as an expiry half, not as a wall-clock timer.

## 6. Persistence and resume

### Files and commit rule

Use two save slots, `user://save_a.json` and `user://save_b.json`, containing an envelope:

```json
{
  "schema": 1,
  "revision": 14,
  "build": "<build id>",
  "written_at": "<ISO 8601 metadata only>",
  "checksum": "<SHA-256 of canonical state bytes>",
  "state": { "phase": "PRE_PITCH_BATTING" }
}
```

`revision` increases on every commit. A commit serialises the next state, writes it to the slot that does **not** hold the newest valid save, reopens and validates it, then treats it as the current save. The older valid slot stays as the fallback. If writing, reading back or checksum validation fails, the previous save remains untouched and the game shows a persistent save warning. Never write both slots in one commit. Settings are a separate `user://settings.json`; corrupt or missing settings simply reset to defaults.

`written_at` is metadata only. It never drives gameplay, rewards or eligibility.

### When a commit happens

- At the start of each `PRE_PITCH_*` state, before a delivery.
- Whenever a persisted pre-pitch choice changes (selected fielder, Load It Up activation), or at the next pitch boundary if the choice is transient.
- When a play has resolved and Core returns the next persisted phase — **before** the result animation starts. If the app closes during that animation, the resumed state is the already-resolved next phase; a short `last_play_summary` prevents the player from wondering what happened.
- On entering and leaving `HALF_INNING_BREAK`, `SIGN_LIFT`, `SCRAP`, and `GAME_OVER`.

A pitch in flight or a live play has no save. If the app is killed there, the last valid checkpoint is the pre-pitch state for that play. That is the only progress that may be replayed. Pausing mid-play freezes the in-memory live play; choosing Quit to Title abandons that unresolved play and resumes from the checkpoint.

### Load, migration and failure

- Load both slots, validate their envelope and checksum, and prefer the valid one with the higher revision.
- Run ordered migration functions for older schemas before the state enters Core. A migration is deterministic and covered by fixtures; never delete a save just because it is old.
- If both slots are invalid, hide Continue, keep the files, and show a small “Saved game couldn't be loaded” note on the title. A new game may overwrite them only after confirmation.
- Check `OS.is_userfs_persistent()` and treat a failed write as a warning, not a crash. The player may continue the in-memory session, but no Continue is promised after a reload.
- Clearing browser/site data or the browser evicting storage removes saves. There is no cloud backup in v1.

## 7. PWA, export and hosting

### Export configuration

- Godot Web preset, output `index.html`; **Progressive Web App > Enable** on; **Thread Support** off.
- PWA name, short name, theme/background colours, 192 and 512 px icons (including a maskable icon), display mode `standalone` or `fullscreen`, and orientation `landscape`.
- An in-export `offline.html` offline page with inline styling: “Connect once to load Scrapball, then it can play offline.”
- Project stretch mode `canvas_items`, aspect `expand`, landscape orientation; export Canvas Resize Policy `Project`.
- Do not hand-edit the generated HTML; use Godot's custom HTML shell/head options if a small head snippet is needed. Do not rename the exported files after export.
- Exclude `docs/` and `tests/` from the pack. Keep source art outside the packed resources or compress it before import.

### What offline means

Godot's PWA export installs a service worker on the first load. The game can start without a network only after that first **complete online load**. A first-ever offline launch is not possible. Browsers may evict cache and save data when storage is low or the app has not been opened for a long time; bookmarking or adding to the home screen helps retention, not a guarantee. The game must therefore never depend on a network response to start or continue.

No runtime scripts contact a server. There are no analytics, ads, remote fonts, remote audio or CDN dependencies. The How to Play screen includes the install/offline sentence. Audio playback needs a user gesture: the first Title tap unlocks audio; no sound is required to understand a call.

### Release and cache versioning

The Godot docs warn that service-worker caching does not automatically bust itself for new builds. Treat a release as one unit:

1. Build from a clean export; stamp a content-derived `BUILD_ID` into the build metadata and the service-worker cache name.
2. Upload every exported file for that build before pointing the installed worker at the new cache. Never leave a mixed old/new release online.
3. On activation, remove older Scrapball caches only after the new cache is complete.
4. Test the update path with an already-installed PWA, not just a fresh browser profile. Update checks may happen online at launch, but a running match is never reloaded under the player. A save must survive the update.

Hosting must serve HTTPS, the correct MIME type for `.wasm`, and normal compression for `.wasm` and `.pck`. Single-threaded export does not require COOP/COEP headers. If the final hosting path changes, re-check the manifest scope, start URL and relative asset paths.

## 8. Presentation and input implementation

- Base logical canvas is 1280 × 720. The Stage scales with the viewport; HUD uses anchors rather than absolute phone pixels. Apply safe-area insets to HUD margins and the Pause control so notches and rounded corners do not cover the scorebug or action deck.
- Canvas layers: field/sky/stands; y-sorted actors; ball and ground effects; nameplates; HUD; modal overlays; system/rotate message. The UI brief fixes the visual hierarchy; this ordering keeps the ball and active nameplate above scenery but below result overlays.
- The 2.5D effect is produced by painted/layered background planes, perspective field anchors, y-sorted chased cutouts, shadows and scale. Do not add a 3D world, free camera, physics bodies or dynamic lighting to fake depth.
- Nameplates are positioned from per-actor field anchor nodes. Their hit rectangles are at least 96 × 96 logical units even when the resting tag is drawn smaller. Only the selected non-pitcher grows; the pitcher has no tag node in the selectable group. During `IN_PLAY` the selection is locked and the chosen nameplate follows its fielder.
- Pointer ownership: the left-thumb region consumes touch-drag/mouse-drag for aim or steering; right-side controls are ordinary `Control` buttons. Track touch index so a thumb already steering cannot press a button. Do not rely on multi-finger gestures beyond two independent pointers. Keyboard/gamepad mapping is out of v1.
- Global pause uses the scene tree pause state and pauses audio streams and the live-play clock. When the document becomes hidden or the window loses focus during a match, open Pause; when it returns, wait for the player rather than resuming into a live pitch. A portrait viewport opens the rotate overlay and pauses first.
- Stage reacts to domain events with tweens, sprite frames and particles. Actor positions are visual interpolation of logical positions. Reduced motion removes camera shake, hit-stop, flashes and parallax; it never removes a cue or shortens a gameplay window. Sound is routed through dedicated music and SFX players with separate levels.
- A debug-only `?test=1` bridge in non-release web builds may expose a read-only snapshot and send normal controller intents to Playwright. It is compiled out of the release export.

## 9. Performance budgets

These are budgets to measure in the first phone build, not measured claims.

| Budget | Target |
|---|---|
| Compressed transfer, complete game | 25 MB or less |
| Time to interactive Title, warm/offline cold launch | 5 seconds or less on a recent reference phone |
| Time to interactive Title, first online load | 10 seconds or less on a normal mid-range phone over Wi-Fi |
| Gameplay frame rate | 60 fps target on a recent phone; never below 30 fps on the reference mid-range phone |
| Draw calls / texture pages | At most 150 draw calls and four 2048 px atlas pages in a typical match scene |
| Rules work | A normal intent resolves in under 2 ms on the desktop test machine; no gameplay rule runs per rendered frame |

Use texture atlases, small palette-limited cutouts, short pre-rendered audio loops and pooled hit effects. Do not ship 4K background art. If the first export exceeds a budget, cut asset weight and visual extras before adding optimisation complexity. Record measurements in a short performance note with device, browser and build ID.

## 10. Testing and CI

### Automated suites

- **Rules** (headless GDScript): walks, strikeouts, fouls on two strikes, hit-by-pitch, force advances, run scoring, three-out changes, extra innings, walk-offs, double plays, steals, caught stealing, errors, and extra-base hits. Fixed seeds make every assertion repeatable.
- **Dirty play and subgames:** Load It Up lasts exactly three pitches or until the half ends and expiry restores accuracy; Lean In succeeds only in its window; Take-Out Slide only applies to a double-play turn; Clean never records dirty state; Grudge triggers once and resets; Fired Up expires at the right half; Sign Lift reveals only the first pitch and only after success; Scrap needs three wins and no more than five exchanges.
- **Invariants:** auto-play hundreds of seeded games. At every checkpoint: outs and base occupancy are legal, counts and scores are non-negative, line-score column sums equal the headline score, batting indexes advance modulo nine, Clean has zero dirty events and zero scraps, and every match ends in a finite number of innings or a walk-off.
- **Persistence:** round-trip every persisted phase; load the older slot when the newest is corrupt; load the fallback when the newest checksum fails; check migration fixtures; close during flight and confirm pre-pitch restore; close after a resolved play and confirm the resolved state survives. Every PRD requirement ID is named in at least one automated or manual check.
- **PWA smoke** (Playwright, Chromium): serve the real export, load once online, wait for the service worker, set the browser context offline, reload, reach Title, start or Continue and make a saved advance. Assert that no runtime request leaves the origin and that the manifest declares landscape orientation. Repeat a fresh-context run with the cache cleared to see the offline page. WebKit coverage is useful where available but does not replace real-device tests.
- **Real-phone release check:** install to the home screen on at least one iPhone (Safari) and one Android phone (Chrome/Edge). With the network off, cold-launch, continue a saved game, finish an inning, rotate to portrait and back, background and restore, and check safe areas and audio unlock. Record device, OS, browser and build ID.

Headless tests do not need a browser. Run them before every export; the web export and PWA smoke run in CI before a release is offered. Automated browser tests cannot prove feel, real touch latency or iOS memory behaviour, so the phone check is a release gate.

## 11. Technical risks and choices

| Risk | Response |
|---|---|
| Godot's WebAssembly and engine download is heavy on a phone | Start with a PWA shell spike before content; use 2D, minimal audio and atlases; track the transfer and start-up budgets |
| Safari/iOS WebGL and PWA behaviour differs | Single-threaded export, no threads, no 3D, no runtime network; test installed on a real iPhone before growing scope |
| An old service worker serves a stale build | Build-ID cache stamping, one-unit uploads and an update-path test; never mix release files |
| Saves lost to private mode, eviction or a crash | Two-slot checksummed commits, persistence warning, corrupt-slot fallback, no mid-write overwrite of the valid save |
| Touch timing feels unfair across frame rates | Core takes normalised timing metrics; fixed-step live play; test on real phones and tune windows from data |
| Nameplates or controls obscure the play | Field-anchor layout, hit rectangles outside the visual bounds, early layout tests at the smallest supported landscape size |

## 12. Deliberately absent

Backend, accounts, cloud saves, leaderboards, multiplayer, ads, analytics, live operations, push notifications, nine-inning modes, seasons, substitutions, officials' enforcement, more dirty actions, more minigames and extra stadiums are not part of this design. A future Bush League `Umpire Heat` ruleset can read the same dirty-action events, but no unused enforcement framework is built now.

## Version 2

| Piece | Where | How it works |
|---|---|---|
| Cameras | `src/stage/cam.gd`, `views` in `field.json` | One set of numbers per view turns field feet into screen pixels. Gliding is blending one set of numbers into another. |
| Park | `src/stage/park.gd`, `ground.gdshader`, `stands.gdshader` | Drawn live from the camera's numbers, so players always stand on the paint. The ground shader works backwards: which spot on the field is this pixel looking at, and what colour is it there? |
| Players | `src/stage/rig.gd`, `poses.json` | A pose is a list of joints. Limbs swing to the next pose on springs, and a limiter slows the whole body if any joint would jump. |
| One rating | `Rules.rating()` | Born with it, plus career upgrades, plus dugout stars. Every rule asks here. |
| Shirt colours | `src/stage/jersey.gdshader` | People are printed in magenta. The shader swaps the magenta for the club's colour, so one picture sheet serves eight clubs and every jersey. |
| Meter | `src/ui/meter.gd` | Sends two numbers with the throw: power from 0 to 1, and how early or late the last tap was. The rules never see the drawing. |
| Dugout | `src/ui/dugout/` | Four games on one base class. A side in the dugout is treated as a computer seat on defence. The match decides if stars count: right side, one try, three at most. |
| Replay | `src/stage/stage.gd` | Keeps the positions it already drew and draws them again, slower. No rules run. |
| Career | `src/core/season.gd` | Rules only. Schedule, level and spare upgrades are worked out from a few saved numbers. Games nobody watches use seeded dice weighted by ratings. Each game has a number, so it counts exactly once. |
| Saves | `src/app/save_store.gd` | Friendly, career, and career match each have two files. Files are blanked, never deleted: a file that vanishes while the browser is copying saves cancels the whole copy. |

Browsers put saves away in the background, a moment after the game writes them (about half a second on the slow test machine). Closing the page inside that moment can lose the last play.

## References

- [Godot: Exporting for the Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) — WebGL 2/Compatibility, single-threaded export, PWA service worker, IndexedDB persistence, Sample audio and service-worker cache notes.
- [Godot: EditorExportPlatformWeb](https://docs.godotengine.org/en/stable/classes/class_editorexportplatformweb.html) — web export and PWA options.
- Product and interface companions: [PRD](01-PRD.md), [App flow](03-App-Flow.md), [UI/UX brief](04-UI-UX-Brief.md).

## As built

Where this list and the sections above differ, this list is what the code does.

| Topic | Built |
|---|---|
| Engine | Godot 4.8 stable, pinned in `scripts/godot.mjs`, web template without threads |
| Offline | Our own `web/sw.js`. Godot's worker only stores the big engine and game files the second time they are asked for, so one visit was not enough to play offline. Ours stores every file on the first visit. |
| Updates | A new version downloads in the background and takes over at the next launch, never during a game. Big files carry a fingerprint of their contents in their names, so only changed files download again. |
| Rules and view | `MatchController` is the only thing that changes a match. The view hears short messages and sends back what the thumbs did. Because of that, the second phone needed no new game rules: the same messages travel over the link. |
| Bush Connect | A WebRTC data channel, straight from phone to phone, with no STUN or TURN servers. One small Vercel Function introduces the phones. Details in [05](05-Backend-Schema.md). |
| Hosting | Vercel, because of that function. Solo play and camera linking also work from any plain HTTPS host. |
| Drawing | One picture sheet for players, buttons and icons, so the phone draws a busy screen in about 30 to 60 batches. The grass and dirt are one rectangle with a shader. |
| Download | About 15 MB, against a budget of 25 MB. The build fails if it goes over. |
| Not checked yet | Real phones: speed, sound, touch feel, notches, iPhone home-screen launch, and linking over real Wi-Fi and hotspots. |
