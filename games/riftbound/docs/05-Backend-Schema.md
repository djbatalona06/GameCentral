# 05 · Data and Save Schema

Riftbound has no server today. Everything lives on the player's device. This page describes the data the game ships with, the save file it writes, and the tables a future cloud save would use.

## 1. Where things are stored
| Where | Name | What |
|---|---|---|
| IndexedDB database | `riftbound`, object store `kv` | A tiny key-value store (`src/storage/db.ts`). |
| key `save-1` | `SaveData` (below) | The whole game. Written every 15 s and when the page is hidden or closed. |
| key `settings` | `Settings` | Player settings, cleaned by `cleanSettings()` on load. |
| Cache Storage | `riftbound-v1` | Offline copy of the game files (service worker). |

If IndexedDB is blocked (some private modes), the game keeps playing with an in-memory store and simply forgets on reload. The game asks the browser to keep storage (`navigator.storage.persist`) so it is not wiped under disk pressure.

## 2. The save file (`src/sim/save.ts`, version 1)
```ts
SaveData {
  version: 1
  seed: number                 // world layout seed (same seed = same island)
  createdAt, lastSeen: number  // ms timestamps; lastSeen drives away rewards
  playSeconds: number
  inventory: { wood, fiber, stone, glass, spores, frost, crystal, shards, lore: number }
  owned: { [companionId]: OwnedCompanion }
  party: string[]              // up to 3 companion ids travelling with you
  active: number               // 0 = explorer, 1..3 = party slot you control
  hero: { level, xp, x, z }
  stations: { grove|dig|study|training|expedition: { level: 1..5, assigned: string[] } }
  idleCarry: { [item]: number } // fractions left over between idle ticks
  shrinesFound: string[]       // biome ids
  loreFound: string[]          // lore stone ids
  defeats: { verdant, dunes, mycelium, skyshard: number }
  summons: number
  tutorialDone: boolean
}

OwnedCompanion { level, xp, bond, bondXp, mastery, masteryXp }
```

### Rules the save must always follow (enforced by `migrate()`)
- A companion is either in the party, at one station, or resting. Never two places.
- Only companions that exist and are `playable` can be owned.
- Numbers are finite and not negative; levels stay inside their caps.
- Anything unreadable is replaced with a fresh default instead of crashing.
- Export and Import in Settings use the same JSON, so a player can back up or move a save by hand.

## 3. Companion data schema (`src/data/companions.ts`)
All 100 companions are one compact table of rows:
`[name, rarityLetter, element, role, habitatLetter, bodyLetter, signatureSkill]`.
The 12 playable ones add a full kit:
```ts
CompanionDef {
  id: string            // slug of the name, e.g. "mirage-lynx"
  num: 1..100           // page in the Companion Book
  name, rarity, element, role, habitat, body, signature
  status: "playable" | "planned"
  personality?: string
  passive?:  { name, desc, kind: atk|def|speed|gather|regen|pulse, value }
  active?:   { name, desc, cooldown, effects: Effect[] }
  idle?:     { station, bonus }          // e.g. +25% at the Crystal Dig
  cost?:     { [item]: number }          // summon cost
  requires?: SummonReq[]                 // defeat N in a biome, own N, lore N, shrines N
  lines?:    string[]                    // what it says when summoned or switched to
}
Effect =
  | damage { power, radius, shape: circle|cone|line, status?, statusTime? }
  | heal { fraction, radius } | shield { reduction, duration, radius }
  | taunt { radius, duration } | dash { distance }
  | buff { stat: speed|atk, mult, duration, radius } | reveal { radius, duration }
```
Adding a new playable companion means filling in its kit; the model, portrait, book entry and shrine listing build themselves from the row.

Rarity split: 30 Common, 24 Uncommon, 18 Rare, 14 Epic, 10 Legendary, 4 Mythic. A unit test fails if this changes by accident.

## 4. Future cloud save (planned, not built)
For when accounts arrive (for example on Supabase or any Postgres). Row-level security: a player can only read and write their own rows.
| Table | Columns | Notes |
|---|---|---|
| `players` | `id uuid pk`, `created_at`, `display_name` | One per account. |
| `saves` | `player_id fk`, `slot int`, `version int`, `data jsonb`, `updated_at`, `device_id` | The same `SaveData` JSON. Primary key (`player_id`, `slot`). |
| `save_history` | `id`, `player_id`, `slot`, `data jsonb`, `saved_at` | Last 10 copies, for "undo a bad sync". |
| `purchases` | `player_id`, `sku`, `receipt`, `verified_at` | Only the one-time premium unlock. No currency. |

**Conflict rule:** the save with the larger `playSeconds` wins, and the other is kept in `save_history`. Away rewards are always computed on the device that loads, from `lastSeen`, and stay capped at 6 hours, so syncing can never pay twice.
