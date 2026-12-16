// Load test: plays four stress scenes on an iPhone 16 sized screen and measures every frame.
// Usage: npm run build && npm run preview (in another terminal), then npm run perf.
//   CPU_SLOWDOWN=2 npm run perf   pretends the processor is 2x slower (a safety margin).
//   PERF_STRICT=1 npm run perf    also fails if frames take too long (for real devices, not CI).
//
// What the numbers mean:
//   fps        frames shown per second (the browser caps this at 60).
//   work p95   milliseconds of game work (rules + drawing commands) in 95% of frames.
//              At 60 fps a frame has 16.7 ms, so this must stay well under that.
//   draws      separate drawing jobs sent to the graphics chip each frame (budget 150).
//   triangles  shapes drawn each frame (budget 300,000).
// This machine draws with a software graphics chip, so fps here is a worst case.
// "work" and "draws" carry over to a real iPhone; see docs/perf-report.md.

import { createRequire } from "module";
import { appendFileSync, mkdirSync, writeFileSync } from "fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:4174/";
const SLOWDOWN = Number(process.env.CPU_SLOWDOWN ?? 1);
const STRICT = process.env.PERF_STRICT === "1";
const OUT = new URL("./results/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const BUDGET = { draws: 150, triangles: 300_000, workP95: 12 };

// iPhone 16 as an installed full-screen app, held sideways: 852 x 393 points, 3x pixels.
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({
  viewport: { width: 852, height: 393 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
if (SLOWDOWN > 1) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
}

await page.goto(`${BASE}?test`);
await page.waitForSelector("#title-new", { state: "visible", timeout: 20000 });
await page.locator("#title-new").tap();
await page.waitForTimeout(2000);

/** Watches the game for `ms` and returns frame statistics. */
async function measure(ms) {
  return page.evaluate(async (ms) => {
    const g = window.__riftbound;
    g.frameCosts.length = 0;
    const gaps = [];
    let last = performance.now();
    let draws = 0, tris = 0, n = 0;
    const start = last;
    await new Promise((done) => {
      const tick = (t) => {
        gaps.push(t - last);
        last = t;
        const info = g.view.renderer.info.render;
        draws = Math.max(draws, info.calls);
        tris = Math.max(tris, info.triangles);
        n++;
        if (t - start < ms) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    const pct = (arr, p) => {
      const s = [...arr].sort((a, b) => a - b);
      return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0;
    };
    const secs = (last - start) / 1000;
    return {
      fps: n / secs,
      frameP95: pct(gaps, 0.95),
      workP50: pct(g.frameCosts, 0.5),
      workP95: pct(g.frameCosts, 0.95),
      workMax: Math.max(...g.frameCosts),
      draws,
      triangles: tris,
      actors: g.sim.actors.length,
    };
  }, ms);
}

const scenes = [];
async function scene(name, setup, ms = 8000) {
  await setup();
  await page.waitForTimeout(500);
  const r = await measure(ms);
  scenes.push({ name, ...r });
  console.log(
    `${name.padEnd(30)} fps ${r.fps.toFixed(1).padStart(5)} | work p50 ${r.workP50.toFixed(2)} p95 ${r.workP95.toFixed(2)} max ${r.workMax.toFixed(1)} ms | draws ${r.draws} | tris ${r.triangles} | actors ${r.actors}`,
  );
}

const release = () => page.evaluate(() => ["KeyW", "KeyF"].forEach((code) => window.dispatchEvent(new KeyboardEvent("keyup", { code }))));

await scene("1. Standing at Hearthstead", async () => {});

await scene("2. Running + camera turning", async () => {
  await page.keyboard.down("KeyW");
  await page.evaluate(() => {
    const rig = window.__riftbound.view.rig;
    const spin = () => { rig.yaw += 0.01; if (window.__spin) requestAnimationFrame(spin); };
    window.__spin = true;
    spin();
  });
});
await page.evaluate(() => { window.__spin = false; });
await page.keyboard.up("KeyW");

await scene("3. Zoomed out over the island", async () => {
  await page.evaluate(() => {
    const rig = window.__riftbound.view.rig;
    rig.zoomBy(50);
    rig.pitch = 0.6;
  });
});

// The big fight: put the party in a camp and add 24 extra enemies (about 5x a normal camp).
await scene("4. Big fight (30+ enemies)", async () => {
  await page.evaluate(() => {
    const sim = window.__riftbound.sim;
    const camp = sim.world.camps.filter((c) => c.biome === "verdant").sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    for (let i = 0; i < 24; i++) sim.spawnEnemy(i % 6 === 0 ? "gloambrute" : i % 2 ? "shardspitter" : "thornling", camp.id, "verdant", camp.x, camp.z, i + 3);
    for (const a of sim.party) { a.x = camp.x + 4; a.z = camp.z + 4; a.y += 3; a.vx = a.vz = 0; }
    window.__riftbound.view.rig.zoomBy(-40);
  });
  await page.keyboard.down("KeyF");
}, 10000);
await page.keyboard.up("KeyF");
await release();

await browser.close();

// ---------------------------------------------------------------- verdict
const worst = (k) => Math.max(...scenes.map((s) => s[k]));
const checks = [
  ["no errors in the page", errors.length === 0, errors.slice(0, 2).join(" | ")],
  [`draw calls under ${BUDGET.draws}`, worst("draws") <= BUDGET.draws, `worst ${worst("draws")}`],
  [`triangles under ${BUDGET.triangles}`, worst("triangles") <= BUDGET.triangles, `worst ${worst("triangles")}`],
];
if (STRICT) checks.push([`work p95 under ${BUDGET.workP95} ms`, worst("workP95") <= BUDGET.workP95, `worst ${worst("workP95").toFixed(2)} ms`]);

console.log("");
for (const [name, ok, detail] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
const report = { date: new Date().toISOString(), device: "iPhone 16 (852x393 @3x, installed app)", cpuSlowdown: SLOWDOWN, scenes, checks };
writeFileSync(`${OUT}perf-${SLOWDOWN}x.json`, JSON.stringify(report, null, 2));
console.log(`\nSaved ${OUT}perf-${SLOWDOWN}x.json`);

// On GitHub, also show the table on the check's summary page.
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = scenes.map((s) => `| ${s.name} | ${s.workP50.toFixed(1)} ms | ${s.workP95.toFixed(1)} ms | ${s.workMax.toFixed(1)} ms | ${s.draws} | ${s.triangles} |`);
  const verdict = checks.map(([n, ok, d]) => `- ${ok ? "✅" : "❌"} ${n}${d ? ` (${d})` : ""}`);
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      `## Load test: iPhone 16 size, CPU ${SLOWDOWN}x`,
      "Work = milliseconds of game work per frame (60 fps allows 16.7 ms). This runner draws in software, so only work and draws carry over to a phone.",
      "",
      "| Scene | work p50 | work p95 | worst | draws | triangles |",
      "|---|---|---|---|---|---|",
      ...rows,
      "",
      ...verdict,
      "",
    ].join("\n"),
  );
}
process.exit(checks.every((c) => c[1]) ? 0 : 1);
