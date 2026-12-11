// Bakes each chapter's Blender terrain (public/assets/terrain/chNN.glb) into a small height map
// (public/assets/terrain/chNN.height.bin) that the game reads for the camera and thrown objects.
//
//   npm run heightfields
//
// Idea from Terrain3D (MIT, https://github.com/TokisanGames/Terrain3D): store the ground as a
// grid of heights instead of triangles, so "how high is the ground here?" is one quick lookup.
//
// How: for every triangle of the terrain mesh, find the grid points inside it (seen from above)
// and record the height there; where two layers overlap, the higher one wins. Points no triangle
// covers stay holes. The grid covers the playable area (from assets-src/blender/levels.json, made
// by `npm run export-levels`) plus MARGIN metres around it, at SPACING metres per cell.
//
// The file format lives in one place, src/sim/world/Heightfield.ts, loaded here through Vite.
import { createServer } from "vite";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const SPACING = 2; // metres per cell
const MARGIN = 60; // metres around the playable area

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const levels = JSON.parse(readFileSync(path.join(root, "assets-src", "blender", "levels.json"), "utf8"));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** The playable area: every box except the far-off invisible edges. */
function playArea(level) {
  const a = [Infinity, Infinity, -Infinity, -Infinity];
  for (const b of level.boxes) {
    if (b[0] < -500 || b[3] > 500 || b[2] < -500 || b[5] > 2000) continue;
    a[0] = Math.min(a[0], b[0]);
    a[1] = Math.min(a[1], b[2]);
    a[2] = Math.max(a[2], b[3]);
    a[3] = Math.max(a[3], b[5]);
  }
  return a;
}

/** All triangles of the glb, in game coordinates (each node's own transform applied). */
async function triangles(file) {
  const doc = await io.read(file);
  const tris = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const xf = (p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const pts = [];
      for (let i = 0; i < pos.getCount(); i++) pts.push(xf(pos.getElement(i, [])));
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pts.length;
      for (let i = 0; i + 2 < n; i += 3) {
        const at = (k) => pts[idx ? idx.getScalar(k) : k];
        tris.push([at(i), at(i + 1), at(i + 2)]);
      }
    }
  }
  return tris;
}

function rasterise(tris, area) {
  const originX = Math.floor((area[0] - MARGIN) / SPACING) * SPACING;
  const originZ = Math.floor((area[1] - MARGIN) / SPACING) * SPACING;
  const w = Math.ceil((area[2] + MARGIN - originX) / SPACING) + 1;
  const h = Math.ceil((area[3] + MARGIN - originZ) / SPACING) + 1;
  const heights = new Float32Array(w * h).fill(NaN);
  for (const [a, b, c] of tris) {
    // Barycentric test in the xz plane.
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue; // a vertical sliver: no top to stand on
    const x0 = Math.max(0, Math.ceil((Math.min(a[0], b[0], c[0]) - originX) / SPACING));
    const x1 = Math.min(w - 1, Math.floor((Math.max(a[0], b[0], c[0]) - originX) / SPACING));
    const z0 = Math.max(0, Math.ceil((Math.min(a[2], b[2], c[2]) - originZ) / SPACING));
    const z1 = Math.min(h - 1, Math.floor((Math.max(a[2], b[2], c[2]) - originZ) / SPACING));
    for (let iz = z0; iz <= z1; iz++) {
      const z = originZ + iz * SPACING;
      for (let ix = x0; ix <= x1; ix++) {
        const x = originX + ix * SPACING;
        const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d;
        const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
        const k = iz * w + ix;
        if (!(heights[k] >= y)) heights[k] = y;
      }
    }
  }
  return { originX, originZ, spacing: SPACING, w, h, heights };
}

const server = await createServer({ root, logLevel: "error", server: { middlewareMode: true, watch: null }, appType: "custom" });
try {
  const { Heightfield } = await server.ssrLoadModule("/src/sim/world/Heightfield.ts");
  for (const [id, level] of Object.entries(levels)) {
    if (id.startsWith("_") || level.scroll) continue;
    const glb = path.join(root, "public", "assets", "terrain", `${id}.glb`);
    if (!existsSync(glb)) continue;
    const data = rasterise(await triangles(glb), playArea(level));
    const buf = new Heightfield(data).encode();
    const out = path.join(root, "public", "assets", "terrain", `${id}.height.bin`);
    writeFileSync(out, Buffer.from(buf));
    let holes = 0;
    for (const v of data.heights) if (Number.isNaN(v)) holes++;
    console.log(`  ${id}: ${data.w} x ${data.h} cells, ${((100 * holes) / data.heights.length).toFixed(1)}% holes, ${(buf.byteLength / 1024).toFixed(0)} KB`);
  }
} finally {
  await server.close();
}
