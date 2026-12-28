# Scrapball

Bush-league baseball. Major-league grudges. A three-inning baseball game for a phone held sideways, where the dirty tricks are real buttons. Take one of eight clubs through a career, play a quick game with no internet, or link two phones with **Bush Connect** and start a scrap with a friend.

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
- **Rename a player or club:** `src/data/clubs.json`.
- **Change a picture:** edit `tools/people.js` or `tools/things.js`, then `npm run art`.
- **Publishing:** a Vercel project with Root Directory `games/scrapball` publishes every merge to `main`. `.github/workflows/scrapball.yml` tests every pull request.

## Bush Connect in one minute
Both phones need the same Wi-Fi or hotspot. One taps **Host a game**, the other taps **Join a game** and picks it from the list, types the code or scans the square. With no internet at all, use **Link by camera**: each phone reads one square off the other. Browsers do not let web pages link phones by Bluetooth, so this is the closest thing that works on both iPhone and Android.
