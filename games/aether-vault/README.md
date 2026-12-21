# Aether Vault

A one-handed dungeon battler where your weapon is a slot machine. Spin, fix the result with two holds or nudges, strike, and rig your own reels between floors. Free, works offline, nothing to buy.

## Run it
```bash
npm install
npm run dev        # play at the address it prints
npm test           # game rules and difficulty
npm run balance    # more simulated runs, prints win rates (about 1 minute)
npm run build      # finished game in dist/
npm run preview    # serve dist/ on port 4175, with the live security rules
npm run e2e        # plays the game on a phone screen (needs preview running)
```

## Where things are
```
index.html         every screen, as plain HTML
src/style.css      every colour and layout rule
src/main.ts        taps in, screens out
src/machine.ts     draws the reels and sparks
src/feel.ts        sound and vibration
src/sim/           the rules, with no graphics: symbols.ts, reels.ts, run.ts
src/art/           one .svg per symbol and enemy
public/sw.js       offline play
vercel.json        Vercel settings: build, security and caching rules
docs/              01 PRD, 02 TRD, 03 App Flow, 04 UI/UX, 05 Data Schema, 06 Plan
```

## Common changes
- **Difficulty:** enemy numbers are the `ENEMIES` table in `src/sim/run.ts`. Run `npm run balance` after.
- **A new symbol:** add a line in `src/sim/symbols.ts` and a drawing with the same name in `src/art/symbols/`.
- **Publishing:** a Vercel project with Root Directory `games/aether-vault` publishes every merge to `main`. `.github/workflows/aether-vault.yml` tests every pull request.
- **After editing `public/sw.js`,** raise the number in `CACHE`.
