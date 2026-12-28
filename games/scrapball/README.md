# Scrapball

Bush-league baseball. Major-league grudges. A three-inning baseball game for a phone held sideways, where the dirty tricks are real buttons. Take one of eight clubs through a career, play a quick game with no internet, or link two phones with **Bush Connect** and start a scrap with a friend.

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

## Run it
```bash
npm install
npm run build      # gets the right Godot by itself, finished game in dist/ (needs Linux)
npm run dev        # play dist/ at http://localhost:4180
npm test           # every rule, plus hundreds of computer games (under a minute)
npm run test:e2e   # plays the built game with real touches, one and two phones
npm run art        # draws all the pictures again
```
To open it in the editor, use Godot **4.8** and pick `project.godot`.

## Where things are
```
src/core/          the rules, with no graphics: rules.gd, live_play.gd, match_state.gd, season.gd (career)
src/data/          tuning.json (all the numbers), career.json, clubs.json, field.json (and cameras)
src/app/           who plays, turns, saving, sound, and the bridge to the web page
src/stage/         the ballpark, players and ball
src/ui/            screens, thumb controls, career pages, and dugout/ (the mini games)
web/               the web page: index.html, shell.css, shell.js, sw.js (offline), bush.js (linking)
api/bush.js        introduces two phones, forgets them after ten minutes
tools/             code that draws the art and makes the sound
tests/             rule tests, and tests/e2e for the browser
docs/              00 Brief, 01 PRD, 02 TRD, 03 App Flow, 04 UI/UX, 05 Data Schema, 06 Plan
```

## Common changes
- **Easier or harder:** change a number in `src/data/tuning.json`, then `npm test`. The season test says if games stop feeling like baseball.
- **Faster or slower levels:** change `level` in `src/data/career.json`.
- **Move a camera:** change its numbers under `views` in `src/data/field.json`, then `npm run art -- park`.
- **Rename a player or club, or change its stats:** `src/data/clubs.json`. Keep each club at 20 points; `npm test` checks.
- **Change a picture:** edit `tools/people.js` or `tools/things.js`, then `npm run art`.
- **Publishing:** a Vercel project with Root Directory `games/scrapball` publishes every merge to `main`. `.github/workflows/scrapball.yml` tests every pull request.

## Bush Connect in one minute
Both phones need the same Wi-Fi or hotspot. One taps **Host a game**, the other taps **Join a game** and picks it from the list, types the code or scans the square. With no internet at all, use **Link by camera**: each phone reads one square off the other. Browsers do not let web pages link phones by Bluetooth, so this is the closest thing that works on both iPhone and Android.
