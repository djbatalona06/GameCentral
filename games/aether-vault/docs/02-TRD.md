# 02 · Technical Requirements

| Need | Choice | Why |
|---|---|---|
| Language and build | TypeScript, Vite | Same as Riftbound |
| Graphics | Canvas 2D for reels and sparks, HTML and CSS for the rest | No game library to download; buttons work with screen readers |
| Sound | Web Audio API | No files to load or license |
| Vibration | Vibration API | Android only: iPhones do not offer it to web apps |
| Saves | IndexedDB on the device | Works offline, no server, no player data held |
| Offline | Service worker saves the whole game on the first visit | |
| Hosting | Vercel, files only (`vercel.json`), its own project | Separate from the other games, so none can break another |
| Tests | Vitest for rules, Playwright for the phone play test | |

## Rules we follow
- **Rules never touch the screen.** `src/sim/` has no graphics, so tests can play thousands of turns.
- **Result first, animation second.** `run.ts` decides and saves before `machine.ts` moves anything.
- **Exact odds.** `solve()` in `reels.ts` checks every reel position and works backwards through the holds and nudges. A test compares it with 20,000 real spins.
- **Idle means idle.** Drawing stops when nothing moves, to save battery.

## Not measured yet
Speed was measured in desktop Chromium at phone size. It still needs a check on real, older phones.
