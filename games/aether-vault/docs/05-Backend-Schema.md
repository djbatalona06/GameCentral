# 05 · Data Schema

There is no server and no account. Everything is in the browser's IndexedDB: database `aether-vault`, store `kv`.

| Key | Holds |
|---|---|
| `run` | The current run, or nothing |
| `best` | `{ floor, gold }` |
| `settings` | `{ sound, buzz, calm }` |

## A run (`Run` in `src/sim/run.ts`)
| Field | Meaning |
|---|---|
| `version` | Raise it if this shape changes; older saves are then ignored |
| `rng` | Position in the random number sequence, so reopening cannot change your luck |
| `phase` | `ready`, `spun`, `reward`, `workshop`, `won` or `dead` |
| `floor`, `fight` | Where you are |
| `hp`, `mana`, `gold` | You. `gold` is banked and safe |
| `pot`, `doubles`, `ambush` | Unbanked prize, times doubled, damage the ambush needs |
| `enemy` | `id`, `hp`, `maxHp`, `block`, and `step` in its pattern |
| `strips` | Three lists of symbols: your reels |
| `stops`, `held`, `charges` | Where each reel stands, which are held, changes left |
| `picks`, `offer` | Workshop choices left |

Saves are written after every action, before the animation. `isRun()` checks a save before using it. Clearing the browser's data deletes the save.
