import { COMPANION_BY_ID } from "../data/companions";
import { BIOMES } from "../data/world";
import type { SaveData } from "./save";
import type { ItemId, SummonReq } from "./types";

// Resonance Shrine summoning. There is no luck involved and nothing to buy: you choose a
// companion, meet its conditions, bring its materials, and it joins you.

export interface ReqStatus {
  text: string;
  met: boolean;
  have: number;
  need: number;
}

export function reqStatus(req: SummonReq, save: SaveData): ReqStatus {
  switch (req.kind) {
    case "defeat":
      return { text: `Defeat ${req.count} rift creatures in ${BIOMES[req.biome].name}`, have: save.defeats[req.biome], need: req.count, met: save.defeats[req.biome] >= req.count };
    case "owned": {
      const have = Object.keys(save.owned).length;
      return { text: `Have ${req.count} companions`, have, need: req.count, met: have >= req.count };
    }
    case "lore":
      return { text: `Collect ${req.count} lore`, have: save.inventory.lore, need: req.count, met: save.inventory.lore >= req.count };
    case "shrines":
      return { text: `Find ${req.count} shrines`, have: save.shrinesFound.length, need: req.count, met: save.shrinesFound.length >= req.count };
  }
}

export interface SummonCheck {
  ok: boolean;
  reason?: string;
  reqs: ReqStatus[];
  costs: { item: ItemId; have: number; need: number }[];
}

export function canSummon(id: string, save: SaveData): SummonCheck {
  const def = COMPANION_BY_ID[id];
  const out: SummonCheck = { ok: false, reqs: [], costs: [] };
  if (!def) return { ...out, reason: "Unknown companion." };
  if (save.owned[id]) return { ...out, reason: "Already with you." };
  if (def.status !== "playable") return { ...out, reason: "This companion has not awakened yet. It arrives in a later update." };
  if (!save.shrinesFound.includes(`shrine-${def.habitat}`)) return { ...out, reason: `Find the ${BIOMES[def.habitat].name} shrine first.` };
  out.reqs = (def.requires ?? []).map((r) => reqStatus(r, save));
  out.costs = (Object.entries(def.cost ?? {}) as [ItemId, number][]).map(([item, need]) => ({ item, need, have: save.inventory[item] }));
  const reqsMet = out.reqs.every((r) => r.met);
  const paid = out.costs.every((c) => c.have >= c.need);
  out.ok = reqsMet && paid;
  if (!reqsMet) out.reason = "Not all conditions are met yet.";
  else if (!paid) out.reason = "Not enough materials yet.";
  return out;
}

/** Spend the cost and add the companion. Returns false (and changes nothing) if it cannot. */
export function summon(id: string, save: SaveData, makeOwned: () => SaveData["owned"][string]): boolean {
  const check = canSummon(id, save);
  if (!check.ok) return false;
  for (const c of check.costs) save.inventory[c.item] -= c.need;
  save.owned[id] = makeOwned();
  save.summons++;
  if (save.party.length < 3) save.party.push(id);
  return true;
}
