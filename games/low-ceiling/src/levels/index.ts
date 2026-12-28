import { parseLevel, type Level } from "../sim/level";
const files = import.meta.glob<string>("./*.tmj", { query: "?raw", import: "default", eager: true });
/** The story missions, in order. The city itself is "city". */
export const levelIds = Object.keys(files).map((f) => f.slice(2, -4)).filter((f) => /^m\d/.test(f)).sort();
export const loadLevel = (id: string): Level => parseLevel(id, JSON.parse(files[`./${id}.tmj`]));
