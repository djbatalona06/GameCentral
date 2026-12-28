# Low Ceiling

![Wren on a rooftop, looking over Sound City](public/art/title.webp)

An original open-city game about running wet rooftops, blending in and fighting your way out. Sound City, 2041: half the streets are under water, and the company that runs the pumps is choosing which ones. You are Wren, a courier who reads the wrong parcel. A city to roam, a tutorial and five missions, free, works offline, nothing to buy.

## Run it
```bash
npm install
npm run dev        # play at the address it prints
npm test           # rules, saves, and proof every mission can be finished unseen
npm run build      # finished game in dist/
npm run preview    # serve dist/ on port 4176, with the live security rules
npm run e2e        # plays it on a phone, on a computer and offline (needs preview running; add -- city to run one part)
```

## Where things are
```
index.html         every screen, as plain HTML
src/style.css      every colour and layout rule
src/main.ts        menus, saving, what happens when
src/story.ts       all the words
src/input.ts       touch, keyboard and controller
src/audio.ts       all sound and music
src/save.ts        save slots and save codes
src/sim/           the rules, with no graphics. Start with tuning.ts
src/view/          draws the rules
src/levels/        the maps, made to open in Tiled
tools/             Python that makes the pictures in Blender
docs/              01 PRD, 02 TRD, 03 App Flow, 04 UI/UX, 05 Data Schema, 06 Plan, CONVENTIONS
```

## Common changes
- **Difficulty:** `src/sim/tuning.ts`. Run `npm test` after. Fighting is under `fight`.
- **A map:** open `src/levels/m1.tmj` in Tiled and read `docs/CONVENTIONS.md`.
- **Looking around:** add `?debug` to the address, then type `low.begin("m3", null)` or `low.begin("city", null)` in the browser console.
- **Publishing:** merging to `main` puts it on the GameCentral website. `npm run build && npx wrangler deploy` puts it on Cloudflare instead.
