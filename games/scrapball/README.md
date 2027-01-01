# Scrapball

Bush-league baseball. Major-league grudges. A three-inning 3D baseball game under stadium lights, for a phone held sideways, where the dirty tricks are real buttons. Take one of eight clubs through a career, play a quick game with no internet, or link two phones with **Bush Connect** and start a scrap with a friend.

## The eight clubs
Every club gets 20 points to spend and one special trick. Five is ordinary.

| Club | Style | Hit | Throw | Field | Run | Special trick |
|---|---|---|---|---|---|---|
| Gravel Pit Grifters | Tricksters | 6 | 6 | 5 | 3 | LOAD UP lasts 5 pitches, not 3 |
| Boiler Bay Haymakers | Sluggers | 8 | 4 | 5 | 3 | Every hit comes off the bat harder |
| Back Alley Banditos | Brawlers | 6 | 5 | 4 | 5 | GRUDGE starts half full |
| Dust Road Jackrabbits | Speedsters | 3 | 5 | 4 | 8 | Steals work far more often |
| Canal Street Snappers | Gold gloves | 6 | 4 | 7 | 3 | Hardly ever drop the ball |
| Smelter Town Comets | Fireballers | 5 | 8 | 3 | 4 | HEAT gets there faster |
| Lantern Hill Owls | Sharp eyes | 6 | 4 | 5 | 5 | A bigger sight at the plate |
| Last Chance Strays | Comeback kids | 5 | 5 | 5 | 5 | Swing better when they are losing |

Beat the computer in a scrap and you also win **Toughness**: +1 hitting and +1 throwing for the rest of the game, up to +3.

## What is in a game
- **A 3D night game.** Stadium lights, a full crowd, slow-motion replays of home runs, fireworks when you win.
- **A career.** Fourteen games, playoffs and a trophy shelf. Spend XP on the players you choose.
- **Quests and a shop.** Three quests a day and two a week pay XP and coins. Coins buy new players and clothes. No real money anywhere.
- **Pre-Game.** Pick your starter, the rules, the level and your cameras, then one tap to play.
- **Nine cameras**, chosen separately for batting and pitching.
- **Bowey and Dolly**, every club's bat dogs, sit by the dugout in their club's colours. Bowey fetches the bat after a hit.
- **A swing report.** Early or late, and how well the bat met the ball.
- **Bench** swaps in one of three spare players. **Dugout**, while you bat, sends up any hitter you tap and has four little games for stars. **Fans**, between pitches in the field, is only for showing off.
- **Sign Lift.** Copy the catcher's signs and you know the first pitch.
- **Ten tantrums** for striking out swinging, and **six skylines** behind the fence.
- **Practice** for pitching, hitting, the dugout games and the signs.
- **Calm camera** in Settings turns off shaking, flashing and the tantrums.

## Run it
```bash
npm install
npm run dev        # play while you change things
npm test           # every rule, plus hundreds of computer games (a few seconds)
npm run build      # the finished game, in dist/
npm run preview    # play dist/ at http://localhost:4180, with two-phone linking
npm run test:play  # robots play the finished game in a real browser, pictures land in shots/
```

## Where things are
The rules never draw anything, and the pictures never decide anything. That is why two phones can play the same game.

| File | Job |
|---|---|
| `src/rules.js` | The rulebook: one pitch in, one result out |
| `src/live.js` | One ball in play: who runs, who catches, who is out |
| `src/season.js` | The career rules: schedule, points, player XP, trophies |
| `src/account.js` | Coins, quests and clothes, which outlive a career |
| `src/cameras.js` | Every seat you can bat or pitch from |
| `src/data/` | All the numbers: clubs, field, tuning, career |
| `src/game.js` | Runs the show from first pitch to last |
| `src/pregame.js` | The screen before every game |
| `src/career.js`, `src/dugout.js`, `src/tantrums.js`, `src/dogs.js` | The career pages, the four little games, the meltdowns, the bat dogs |
| `src/bush.js`, `src/note.js`, `src/link.js`, `api/bush.js` | Find the other phone, then keep both games the same |
| `src/save.js` | Everything the game remembers |
| `src/people.js`, `src/poses.js` | Builds each player, and how they stand and move |
| `src/park.js`, `src/skyline.js` | The stadium, the crowd and the cities |
| `src/view.js`, `src/fx.js`, `src/sound.js` | Camera and lights, sparks and dust, noise |
| `index.html`, `src/style.css`, `src/hud.js`, `src/controls.js` | The page, its looks, the buttons, the fingers |
| `public/sw.js` | Lets the game open with no internet |

## Common changes
- **Easier or harder:** change a number in `src/data/tuning.json`, then `npm test`. The tests say if games stop feeling like baseball.
- **Faster or slower levels, cheaper skills:** change `level`, `skill_cost` and `skill_more` in `src/data/career.json`.
- **A new quest:** one line in `src/data/quests.json`. **A new player or colour:** one line in `src/data/shop.json`, added at the end, then `node tools/balance.mjs` (about a minute) to see that it is fair.
- **A new camera:** one line in `src/cameras.js`. `npm test` says if the zone cannot be read from there.
- **Rename a player or club, or change its stats:** `src/data/clubs.json`. Keep each club at 20 points.
- **Change how a player stands or swings:** edit a pose in `src/poses.js`.
- **Change a city:** `src/skyline.js`. A club's home city is `city` in `clubs.json`.
- **Change a tantrum:** `src/tantrums.js`. Each one is a short list of poses and waits.
- **Publishing:** a Vercel project with Root Directory `games/scrapball` publishes every merge to `main`. `.github/workflows/scrapball.yml` tests every pull request.

The six planning documents are in `docs/`. [08 One Game](docs/08-One-Game.md) says what changed in version 3.

## Bush Connect in one minute
Both phones need the same Wi-Fi or hotspot. One taps **Host a game**, the other taps **Join a game** and picks it from the list, types the code or scans the square. With no internet at all, use **Link by camera**: each phone reads one square off the other. Browsers do not let web pages link phones by Bluetooth, so this is the closest thing that works on both iPhone and Android.
