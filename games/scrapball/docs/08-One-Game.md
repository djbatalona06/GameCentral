# 08 · One Game (version 3)

**Status:** built. Where this and documents 00 to 07 differ, this one is right.

## What changed and why

There were three Scrapballs: the first one (made with Godot), Night Shift (3D, made with JavaScript) and Pocket (pixel art, made with Rust). Now there is one. It has Night Shift's look and everything the first one could do. Pocket is gone.

One codebase means one place to fix a bug. The download also gets much smaller, because there is no game engine to fetch first.

## Technical requirements now

| Area | Choice | Why |
|---|---|---|
| Language | JavaScript modules, no framework | Runs in every browser with nothing extra to download |
| 3D | Three.js | The one large library we need |
| Build | Vite | Packs the files, nothing more |
| Pages and menus | Plain HTML and CSS over the 3D picture | Sharp text, works with screen readers and keyboards |
| Two phones | WebRTC data channel, introduced by `api/bush.js` or by camera | The game travels straight from phone to phone |
| Offline | `public/sw.js` keeps a copy of everything after one visit | Plays on a train |
| Tests | `node --test` for the rules, Playwright robots for the finished game | The robots bench players, win stars, finish a season and link two phones |

**The golden rule:** `rules.js`, `live.js` and `season.js` never touch the screen, never look at the clock and never roll their own dice. The same start and the same buttons always give the same game. Numbers are rounded so an iPhone and an Android agree.

## What is saved

One entry, `scrapball-3`, in the browser's own storage on this device. Nothing is sent anywhere.

| Part | Holds |
|---|---|
| `settings` | Music, sounds, replays, calm camera, buzz, ball marker, city, both cameras, and the last Pre-Game choices |
| `match` | A quick game left half way |
| `career` | The club, year, table, XP, what each player learned, signed players, batting spots, starter and trophies |
| `account` | Coins, waiting XP, today's and this week's quests, and the clothes you own and wear. A new career does not touch it |
| `careerMatch` | The career game being played |

Every part is checked when the game opens. A damaged part is set aside under `scrapball-3-damaged`, never thrown away. Older careers and half-played games are brought up to date as they open: `adopt()` in `season.js`, `fill()` in `rules.js` and `inherit()` in `account.js`. A career from the first Scrapball is brought over the first time you open this one. **Save a copy** makes the same kind of file as before, and old files still open. A copy holds the career, not the account.

## What two linked phones say to each other

| Message | Who says it | Means |
|---|---|---|
| `club`, `go` | both, host | The lobby, then the start |
| `sync` | host | The whole game, before every pitch, so the phones can never drift |
| `load`, `relief`, `sub`, `windup`, `pitch` | the pitching phone | Loaded ball, new arm, new player, here it comes |
| `sub?`, `bat` | the batting phone | May I change the hitter? Here is my swing |
| `do`, `live` | guest, host | A tap while the ball is rolling, and the step on which both phones obey it |
| `signs`, `tap`, `drill`, `up`, `ready`, `time` | both | Sign Lift, a scrap punch, stars won, a hitter called up, ready, time out |

Anything that arrives is checked before it is believed.

## What each phase made

| # | Phase | How it is checked |
|---|---|---|
| 1 | Pocket removed, Night Shift moved in | It still builds and plays |
| 2 | Career, bench, stars, signs and practice in the rules | Old games replay pitch for pitch; 30 careers of 3 years |
| 3 | Dogs, cities, clothes, tantrums, dugout games, career pages | Robots use each one and take pictures |
| 4 | Two phones in 3D | Two browsers play a whole game, lose the link, find it again and agree on every pitch |
| 5 | Cameras, Pre-Game, player XP, quests, shop, the dugout in 3D, fans | Rules, account and camera tests; `tools/balance.mjs`; robots use every screen, close the page and open it again without internet |
| 6 | Real phones | **Open.** Needs hands: frame rate, sound and linking on an iPhone and an Android |
