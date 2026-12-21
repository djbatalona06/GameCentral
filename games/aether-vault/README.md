# Aether Vault

A one-handed dungeon battler where your weapon is a slot machine. Spin, fix the result with two holds or nudges, strike, and rig your own reels between floors. Free, works offline, nothing to buy.

## Run it
```bash
npm install
npm run dev        # play at the address it prints
npm test           # game rules and difficulty
npm run balance    # more simulated runs, prints win rates (about 1 minute)
npm run build      # finished game in dist/
npm run preview    # serve dist/ with Cloudflare's local server on port 4175
npm run e2e        # plays the game on a phone screen (needs preview running)
npm run deploy     # build and publish to Cloudflare (needs a Cloudflare login)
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
wrangler.json      Cloudflare settings
docs/              01 PRD, 02 TRD, 03 App Flow, 04 UI/UX, 05 Data Schema, 06 Plan
```

## Common changes
- **Difficulty:** enemy numbers are the `ENEMIES` table in `src/sim/run.ts`. Run `npm run balance` after.
- **A new symbol:** add a line in `src/sim/symbols.ts` and a drawing with the same name in `src/art/symbols/`.
- **Publishing:** `.github/workflows/aether-vault.yml` checks every pull request and publishes on `main` once the repository has a `CLOUDFLARE_API_TOKEN` secret.
- **After editing `public/sw.js`,** raise the number in `CACHE`.
