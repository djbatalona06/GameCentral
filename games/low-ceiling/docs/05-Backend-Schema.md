# 05 · Data Schema

There is no server and no account. Everything stays on the player's device, in an IndexedDB database called `low-ceiling` with one table, `kv`.

| Key | What it holds |
|---|---|
| `slot1` … `slot3` | `{ data, sum }`: the save as text, plus a short fingerprint of it |
| `slot1.last` … | The copy before that one |
| `settings` | Volumes, controls, comfort options, last slot used |

**A save**
```ts
{
  schemaVersion: 2, slotId, createdAt, updatedAt, playtimeSec,
  campaign:    { currentMissionId, missionsCompleted: [], checkpoint: { missionId, state } | null,
                 city: state | null },   // where you stood in the city, and jobs: ["leak"]
  progression: { currency, upgrades: { soles: 2 } },
  stats:       { takedowns, detections },
  challenges:  { m0: { unseen, gentle, quick, letters: ["a"], best } }
}
```

**Never losing a game:** the new save and the old copy are written in one transaction, so both land or neither does. When loading, a fingerprint that doesn't match means damage, and the older copy is used.

**Changing the shape later:** raise `VERSION` and add one function to `MIGRATIONS` in `src/save.ts`. Old saves walk through each step. Version 2 added `city`; a version 1 save opens with nothing lost.

**Save codes** look like `LC1.<fingerprint>.<base64>`. The fingerprint catches typing mistakes. It does not stop cheating, and doesn't need to: there is nobody to beat.

**If cloud saves are ever added:** one Cloudflare D1 table, `saves(code_hash TEXT PRIMARY KEY, body TEXT, updated_at INTEGER)`, holding the same save text. Left out because save codes already move a game between phones without storing anything about anyone.
