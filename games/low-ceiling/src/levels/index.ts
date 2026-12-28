import { parseLevel, type Level } from "../sim/level";
const files = import.meta.glob<string>("./*.tmj", { query: "?raw", import: "default", eager: true });
export const levelIds = Object.keys(files).map((f) => f.slice(2, -4)).sort();
export const loadLevel = (id: string): Level => parseLevel(id, JSON.parse(files[`./${id}.tmj`]));
