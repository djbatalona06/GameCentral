// Finds every drawing by file name, so adding "axe.svg" to a folder is all it takes.
import type { EnemyId } from "../sim/run";
import type { Sym } from "../sim/symbols";

const load = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split("/").pop()!.slice(0, -4), url]));
// Vite reads these options while building, so they have to be written out in full each time.
export const symArt = load(import.meta.glob<string>("./symbols/*.svg", { eager: true, import: "default", query: "?url" })) as Record<Sym, string>;
export const enemyArt = load(import.meta.glob<string>("./enemies/*.svg", { eager: true, import: "default", query: "?url" })) as Record<EnemyId, string>;
