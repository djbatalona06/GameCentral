# 05 · Backend Schema

> **Version 3:** Scrapball is now one 3D game made with JavaScript. The player rules here still hold; for how it is built and saved, read [08 One Game](08-One-Game.md) first.

**Status:** built as version 2.0.  
**Product rules:** [PRD](01-PRD.md) · **Implementation:** [TRD](02-TRD.md) · **Player journey:** [App flow](03-App-Flow.md)

Scrapball has no database, no accounts and no tracking. Data lives in three places: on the phone, on a noticeboard that wipes itself after ten minutes, and in messages between two linked phones.

## 1. On the phone

Saved with Godot's `user://` files, which the browser keeps in IndexedDB. Code: `src/app/save_store.gd`, `src/app/settings.gd`.

**A save** is written after every pitch, to two files in turn. If the newest is damaged, the older one is used. There are three kinds, and none can overwrite another:

| Files | Holds |
|---|---|
| `save_a`, `save_b` | A friendly match |
| `career_a`, `career_b` | The career |
| `career_match_a`, `career_match_b` | The career game being played |

| Field | Type | Meaning |
|---|---|---|
| `schema` | number | Version of this layout |
| `revision` | number | Goes up by one each save; the higher one is newer |
| `build` | text | Game version that wrote it |
| `written_at` | number | Clock time |
| `checksum` | text | Fingerprint of `state`; a mismatch means damaged |
| `state` | text | The match, as JSON (next table) |

**The match** (`src/core/match_state.gd`). Loading checks every rule, for example no more than two outs and runs that add up.

| Field | Type | Meaning |
|---|---|---|
| `clubs` | two club ids | Away, home |
| `humans` | two yes/no | Which side is a person |
| `full_scrap` | yes/no | Dirty tricks on |
| `inning`, `half` | numbers | `half` 0 is the top, 1 the bottom |
| `phase` | text | Pitching, batting, break, Sign Lift, scrap or over |
| `outs`, `balls`, `strikes` | numbers | The count |
| `bases` | three numbers | Batting-order place of each runner, −1 if empty |
| `bat_index` | two numbers | Who bats next for each side |
| `score`, `line`, `hits`, `errors` | pairs | The line score |
| `selected` | number | The fielder you tapped, −1 for automatic |
| `loaded` | number | Slippery pitches left |
| `grudge`, `fired_side`, `fired_until` | numbers | The Grudge bar and who is fired up until when |
| `tough` | two numbers | Toughness won by beating the computer in a scrap, 0 to 3: each point is +1 hitting and +1 throwing. May be missing from old saves |
| `scrap_seed`, `after_scrap`, `sign_reward` | mixed | Scrap and Sign Lift bookkeeping |
| `rng` | number | Where the dice are, so a reload cannot change your luck |
| `last_play`, `highlights` | text | Words for the pause and result cards |

**Added to the match in layout 2.** Older saves get safe starting values, so nobody loses a game.

| Field | Type | Meaning |
|---|---|---|
| `difficulty` | number | 0 Rookie, 1 Veteran, 2 Legend |
| `mods` | two lists of 5 | Career upgrades: power, contact, speed, fielding, pitching |
| `buffs`, `drills` | two lists of 4 | Dugout stars won, and games already tried |
| `benched` | two yes/no | Who is in the dugout, watching, at bat or in the field |
| `lineup` | two lists of 9 player numbers | Who is in each batting slot: 0-8 the starters, 9-11 the bench (new in schema 3) |
| `used` | two lists of player numbers | Who has come out. They cannot come back (new in schema 3) |
| `pitcher_index`, `stamina` | pairs | Who is pitching, and how fresh (0 to 100) |
| `slugs`, `ks` | lists | Home runs by batter, strikeouts by pitcher |
| `career` | number | Which career game this is, −1 for a friendly |

**The career** (`src/core/season.gd`)

| Field | Type | Meaning |
|---|---|---|
| `club`, `year`, `full_scrap`, `difficulty` | mixed | What was picked at the start, and which year it is |
| `seed_value` | number | Decides the schedule and the games nobody watches |
| `played` | number | Games finished this year; 14 is the semi-final, 15 the final |
| `table` | 8 rows | Won, lost, runs, runs against, home runs, points |
| `bracket` | list | Top four, then two finalists, then the champion |
| `progress` | number | Every point ever earned; levels are worked out from it |
| `upgrades`, `color`, `wear` | mixed | What has been bought and what is worn |
| `slugs`, `ks`, `results` | lists | This year's home runs, strikeouts and scores |
| `trophies` | list | One entry for each finished year |

**A spare copy** is a file with `game`, `checksum` and `state`. Restoring checks the fingerprint and then every rule: upgrades must be paid for, standings must add up, clothes must be unlocked.

**Settings:** `music`, `effects`, `reduce_motion`, `vibration`, `full_scrap`, `club`, `foe`, `difficulty`, `pitch_view`, `bat_view`, `ball_marker`, `hinted`, `city`.

## 2. Rules for who can change what

| Data | Written by | Read by |
|---|---|---|
| Saved game, settings | This phone only | This phone only |
| A noticeboard entry | The host (with its secret key); a friend may add one answer | Anyone who knows the four-letter code |
| The nearby list | The server | Phones with the same internet address |
| A linked match | The host's phone | Both phones |

## 3. Bush Connect

### The noticeboard

`api/bush.js`, one Vercel Function, stored in Vercel's Runtime Cache under `scrapball`. Every entry disappears after 10 minutes.

| Key | Value |
|---|---|
| `game:CODE` | `key` (host's secret), `near` (which house list it is on), `offer`, `answer` |
| `house:HASH` | List of `{ code, at }` for hosts sharing one internet address. The address is scrambled before it is stored. |

| Ask | Send | Get back |
|---|---|---|
| `GET /api/bush` | nothing | `{ games: ["KTPM"] }` near you |
| `do: "host"` | `offer`, and `code` + `key` to reopen an old code | `{ code, key }` |
| `do: "look"` | `code` | `{ offer }` |
| `do: "join"` | `code`, `answer` | `{}`; only the first friend gets in |
| `do: "wait"` | `code`, `key` | `{ answer }`, empty until someone joins |
| `do: "close"` | `code`, `key` | `{}` |

Limits: 2,000 letters per request, notes must match a strict pattern, 12 open games per house. Codes use no vowels, so they cannot spell a word.

### The note

An offer or answer is one line: `SB1~o~name~password~fingerprint~addresses`. It holds only what a phone needs to find the other one on the local network, and it is small enough for a QR square. `web/note.js` checks each part when unpacking.

### Between the phones

JSON messages on an encrypted WebRTC channel. The host's phone runs the match and the friend's phone shows it.

| Host sends | Meaning |
|---|---|
| `go`, `sync` | Open this phase with this match state |
| `update`, `windup`, `pitch`, `bat`, `contact` | What just happened |
| `live` | Where everyone and the ball are, 20 times a second |
| `result`, `hit`, `pause` | A finished play, a scrap ring, a pause |

| Friend sends | Meaning |
|---|---|
| `select`, `windup`, `throw`, `load`, `bullpen` | Pitching |
| `swing`, `lean`, `take`, `steal` | Batting |
| `steer`, `base`, `go`, `slide` | Fielding and running |
| `time` | Hold the pitch while the bench is open, 20 seconds at most |
| `sub` | `slot`, `with`: bench player `with` (9-11) goes in for whoever is in batting slot `slot`. Own side only, before the pitch, and only someone who has not played |
| `bench`, `drill`, `seen` | The dugout, its stars, and "I have seen the replay" |
| `sign`, `tap`, `next`, `again`, `pause`, `bye` | Everything else |

The host checks every message: right side, right moment, sensible numbers. Anything else is ignored. The friend checks match states the same way a save file is checked. A phone that knows how could still claim perfect timing; that is fine between friends in the same room.
