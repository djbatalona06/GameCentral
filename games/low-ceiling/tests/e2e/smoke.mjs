// Plays the built game in a real browser: by thumb on a phone, by keyboard on a computer, and with no internet.
// Usage: npm run build && npm run preview (in another terminal), then npm run e2e.
// Screenshots go to tests/e2e/screenshots/ so a person can look them over.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const URL_ = `${process.env.BASE_URL ?? "http://localhost:4176/"}?debug`;
const OUT = new URL("./screenshots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail !== "" ? `  (${detail})` : ""}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const PHONE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1280, height: 720 } };

async function open(opts, name) {
  const context = await browser.newContext(opts), page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(`${m.text()} ${m.location().url}`));
  await page.goto(URL_); await page.waitForSelector("body[data-ready]");
  return { context, page, shot: (n) => page.screenshot({ path: `${OUT}${name}-${n}.png` }), done: async () => { check(`${name}: no errors in the console`, !errors.length, errors.slice(0, 3).join(" | ")); await context.close(); } };
}
const playing = (page) => page.waitForFunction(() => window.low.sim?.time > 0.05 && document.getElementById("loading").hidden, null, { timeout: 30_000 });
const sim = (page, fn) => page.evaluate(`(() => { const s = window.low.sim, p = s?.player; return (${fn}); })()`);
/** Waits by the game's own clock, so a slow computer gives the same answer as a fast one. */
const pass = async (page, secs) => { const t = await sim(page, "s.time"); await page.waitForFunction((end) => window.low.sim.time >= end, t + secs, { timeout: 30_000 }); };
/** Watches every frame for something to happen. A fixed wait can end before a slow computer has drawn even one. */
const soon = (page, fn) => page.waitForFunction(fn, null, { timeout: 10_000 }).then(() => true, () => false);
/** Turns or resizes the phone. Browsers refuse to resize a full-screen window, so leave full screen first. */
const resize = async (page, size) => { await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await page.setViewportSize(size); await page.waitForTimeout(300); };
/** Puts Wren somewhere, so the test can get to the interesting part quickly. */
const put = (page, x, y, z = 0) => page.evaluate(([x, y, z]) => Object.assign(window.low.sim.player, { x, y, z, move: null, speed: 0, hidden: false }), [x, y, z]);
const small = (page, root) => page.evaluate((root) => [...document.querySelectorAll(`${root} button`)].filter((b) => b.offsetParent && !b.disabled).map((b) => [b.id || b.textContent, b.getBoundingClientRect()]).filter(([, r]) => r.width < 47.5 || r.height < 47.5).map(([n, r]) => `${n} ${r.width | 0}x${r.height | 0}`), root);
const outside = (page, root) => page.evaluate((root) => [...document.querySelectorAll(`${root} button, ${root} .plate`)].filter((b) => b.offsetParent).filter((b) => { const r = b.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1 || r.top < -1; }).map((b) => b.id || b.textContent), root);

async function phone() {
  const { context, page, shot, done } = await open(PHONE, "phone"), cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const middle = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  await shot("title"); await page.tap("#start");
  check("phone: first visit explains the home screen", await page.isVisible("#coach")); await shot("coach");
  await page.tap("#coach-skip"); await shot("brief");
  await page.tap("#brief-start"); await playing(page);
  check("phone: play buttons are big enough for thumbs", !(await small(page, "#hud")).length, (await small(page, "#hud")).join(", "));
  check("phone: nothing hangs off the screen", !(await outside(page, "#hud")).length, (await outside(page, "#hud")).join(", "));
  // Two thumbs at once: push right on the stick while holding Run.
  const [rx, ry] = await middle("[data-press=run]"), x0 = await sim(page, "p.x");
  await touch("touchStart", [[150, 280, 1]]); await touch("touchMove", [[195, 280, 1]]); await pass(page, 0.5);
  const walk = await sim(page, "p.speed"); await touch("touchStart", [[195, 280, 1], [rx, ry, 2]]); await pass(page, 0.4);
  const run = await sim(page, "[p.running, p.speed, p.x, p.move?.kind]"); await shot("run"); await touch("touchEnd", []);
  check("phone: the stick walks and Run runs", walk > 2 && (run[0] || run[3]) && run[2] > x0 + 1, `walk ${walk.toFixed(1)}, run ${run[1].toFixed(1)}`);
  await pass(page, 0.6); const still = await sim(page, "p.x"); await pass(page, 0.3);
  check("phone: letting go stops", (await sim(page, "p.x")) === still && !(await sim(page, "p.running")));
  await page.tap("[data-press=sneak]"); await page.waitForTimeout(150); check("phone: Sneak stays on after one tap", await page.evaluate(() => document.querySelector("[data-press=sneak]").classList.contains("on")));
  await resize(page, { width: 390, height: 844 });
  const t = await sim(page, "s.time"); await page.waitForTimeout(400);
  check("phone: turning upright pauses and asks to turn back", (await page.isVisible("#rotate")) && (await sim(page, "s.time")) === t); await shot("upright");
  await resize(page, PHONE.viewport); check("phone: turning back shows the pause menu", (await page.isVisible("#paused")) && !(await page.isVisible("#rotate"))); await shot("paused");
  await page.tap("#resume"); await pass(page, 0.3); check("phone: Resume carries on", (await sim(page, "s.time")) > t);
  check("phone: the city fills the screen again after turning", await page.evaluate(() => { const c = window.low.game.scene.getScene("mission").cameras.main, r = document.querySelector("#stage canvas").getBoundingClientRect(); return Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight && c.width === window.low.game.scale.width; }));
  await page.tap("#pause"); await page.tap("#paused [data-dialog=settings]"); await shot("settings");
  check("phone: settings targets are big enough", !(await small(page, "#settings")).length);
  await page.check("[name=mirror]"); await page.check("[name=bigText]"); await page.tap("#settings .primary"); await page.tap("#resume"); await page.waitForTimeout(300); await shot("mirrored");
  check("phone: left-handed layout swaps sides and still fits", (await middle("[data-press=use]"))[0] < 422 && !(await outside(page, "#hud")).length, (await outside(page, "#hud")).join(", "));
  // Caught, then back to the checkpoint.
  await page.evaluate(() => { const s = window.low.sim; s.player.hp = 1; s.player.safe = 0; s.player.move = null; s.hurt(s.guards[0]); }); await page.waitForSelector("#caught[open]"); await shot("caught");
  await page.tap("#retry"); await page.waitForFunction(() => window.low.sim.status === "play" && window.low.sim.time > 0.05); check("phone: Try again restarts from the checkpoint", (await sim(page, "p.hp")) === 3);
  await resize(page, { width: 667, height: 375 }); check("phone: fits a small iPhone", !(await outside(page, "#hud")).length, (await outside(page, "#hud")).join(", ")); await shot("small");
  await done();
}

async function desk() {
  const { page, shot, done } = await open(DESK, "desk");
  await page.click("#start"); await page.click("#brief-start"); await playing(page);
  await page.keyboard.down("KeyD"); await pass(page, 0.4); await page.keyboard.down("ShiftLeft"); await page.waitForFunction(() => window.low.sim.player.x > 7, null, { timeout: 30_000 });
  check("desk: keys walk, run and jump the first planter", true); await page.keyboard.up("KeyD"); await page.keyboard.up("ShiftLeft");
  const goal = await sim(page, "s.open[0]"); await put(page, goal.x, goal.y, goal.z); await page.waitForTimeout(150); await shot("goal");
  await page.keyboard.down("KeyE"); await page.waitForFunction(() => window.low.sim.done.length === 1, null, { timeout: 8000 }); await page.keyboard.up("KeyE"); check("desk: holding the button picks up the parcel", true);
  await page.waitForTimeout(400); await page.keyboard.press("Escape"); await page.click("#quit"); await page.reload(); await page.waitForSelector("body[data-ready]"); await page.click("#start"); await shot("menu");
  await page.click("#continue"); await playing(page); check("desk: closing the game keeps the checkpoint", (await sim(page, "s.done.length")) === 1);
  const exit = await sim(page, "s.level.exit"); await put(page, exit.x, exit.y, exit.z); await page.waitForSelector("#debrief:not([hidden])", { timeout: 8000 }); await shot("debrief");
  check("desk: finishing pays favours", /You earned [3-5] favours/.test(await page.textContent("#end-pay")), await page.textContent("#end-pay"));
  await page.click("#debrief [data-go=upgrades]"); await page.click("#shop button:not(:disabled)"); await shot("upgrades"); check("desk: an upgrade can be bought", /●/.test(await page.textContent("#shop")));
  await page.click("#upgrades [data-go=menu]"); await page.click("#menu [data-go=missions]"); await shot("missions"); check("desk: the next mission opens and later ones stay locked", (await page.$$eval("#line button", (b) => b.filter((x) => !x.disabled).length)) === 2);
  await page.click("#missions [data-go=menu]"); await page.click("#menu [data-dialog=saves]"); await page.click("#code-copy"); const code = await page.inputValue("#code"); await shot("saves");
  await page.click("#slots li.now button:last-child"); await page.click("#ask-yes"); await page.waitForFunction(() => /^Save 1: empty/.test(document.querySelector("#slots li").textContent)); check("desk: a save can be erased", true);
  await page.fill("#code", code.slice(0, -9)); await page.click("#code-load"); check("desk: a broken code is refused in plain words", /Part of that code is missing/.test(await page.textContent("#code-note")));
  await page.fill("#code", code); await page.click("#code-load"); await page.waitForFunction(() => document.getElementById("code-note").textContent === "Loaded."); check("desk: a save code brings the game back", /1 of 6 missions/.test(await page.textContent("#slots li.now")));
  await done();
}

/** Opens every mission, so a map that won't draw can't slip through. */
async function tour(ids) {
  const { page, shot, done } = await open(DESK, `tour-${ids[0]}`);
  for (const id of ids) {
    await page.evaluate((m) => { document.getElementById("title").hidden = true; document.getElementById("loading").hidden = false; void window.low.begin(m, null); }, id);
    await page.waitForFunction((m) => window.low.sim?.level.id === m && window.low.sim.time > 0.4, id, { timeout: 60_000 });
    const g = await sim(page, "(() => { const g = s.guards[0]; return [g.x, g.y]; })()"); await page.evaluate(([x, y]) => Object.assign(window.low.sim.player, { x, y: y + 2.5, hidden: true }), g); await page.waitForTimeout(900); await shot(id);
    check(`tour: ${id} draws and runs`, await sim(page, "s.status === 'play' && s.guards.length > 0"));
  }
  await done();
}

/** A fight in the street: warnings, blocking, an opening and the finish. */
async function fight() {
  const { page, shot, done } = await open(DESK, "fight");
  const tick = (i, n = 1) => page.evaluate(([i, n]) => { for (let k = 0; k < n; k++) window.low.sim.tick({ x: 0, y: 0, run: false, sneak: false, use: false, usePressed: false, lurePressed: false, hit: false, hitPressed: false, guardPressed: false, ...i }); }, [i, n]);
  await page.evaluate(() => { document.getElementById("title").hidden = true; document.getElementById("loading").hidden = false; void window.low.begin("m1", null); });
  await page.waitForFunction(() => window.low.sim?.level.id === "m1" && window.low.sim.time > 0.3, null, { timeout: 60_000 });
  const wind = async (heavy) => { await page.waitForFunction((h) => { const s = window.low.sim, g = s.guards[0]; s.player.safe = 3; if (g.aim > 0) g.heavy = h; return g.aim > 0.35 && g.aim < 0.8; }, heavy, { timeout: 30_000, polling: "raf" }); };
  await page.evaluate(() => { const s = window.low.sim, g = s.guards[0], p = s.player; for (const q of s.guards.slice(1)) q.state = "down"; for (const [dx, dy] of [[1.3, 0], [-1.3, 0], [0, 1.3]]) if (s.world.canStand(g.x + dx, g.y + dy, g.z)) { Object.assign(p, { x: g.x + dx, y: g.y + dy, z: g.z, move: null }); break; } g.anger(); });
  await wind(false); await shot("warning"); await wind(true); await shot("heavy");
  await page.evaluate(() => { const s = window.low.sim, g = s.guards[0]; g.aim = 0; g.off(99); }); await page.waitForTimeout(120); await shot("open");
  check("fight: an opening lights up", await sim(page, "s.guards[0].open > 0"));
  await page.keyboard.press("KeyJ"); await page.waitForFunction(() => window.low.sim.guards[0].down, null, { timeout: 5000 }); await shot("finish"); check("fight: Hit finishes it", true);
  await pass(page, 0.6); await page.mouse.click(640, 400); check("fight: the left mouse button swings", await soon(page, () => ["jab", "sweep"].includes(window.low.sim.player.move?.kind)));
  await pass(page, 0.6); await page.keyboard.press("Space"); check("fight: Space guards", await soon(page, () => window.low.sim.player.parry < 1 || window.low.sim.player.move?.kind === "dodge")); await tick({});
  await done();
}

async function city() {
  const { context, page, shot, done } = await open(PHONE, "city");
  await page.evaluate(() => { const s = window.low.save; s.campaign.missionsCompleted = ["m0"]; }); await page.tap("#start"); await page.waitForTimeout(200);
  await page.evaluate(() => window.low.show("menu")); await shot("menu"); await page.tap("#roam"); await playing(page); await page.waitForTimeout(700); await shot("start");
  check("city: play buttons are big enough and on the screen", !(await small(page, "#hud")).length && !(await outside(page, "#hud")).length, [...(await small(page, "#hud")), ...(await outside(page, "#hud"))].join(", "));
  const stops = await sim(page, "[...s.level.jobs.filter((j) => j.kind !== 'dash').map((j) => [j.id, j.x, j.y, j.z]), ...s.level.zips.slice(0, 1).map((z) => ['zip', z.x0, z.y0, z.z0])]");
  await resize(page, DESK.viewport);
  for (const [id, x, y, z] of stops) {
    await page.evaluate(([x, y, z]) => { const s = window.low.sim, spot = [[1.7, 0.4], [-1.7, 0.4], [0, 1.8], [0, -1.8], [0, 0]].find(([a, b]) => s.world.canStand(x + a, y + b, z)) ?? [0, 0]; Object.assign(s.player, { x: x + spot[0], y: y + spot[1], z, move: null, grip: null, hidden: false, safe: 99, hp: 3 }); }, [x, y, z]);
    await page.waitForFunction(() => { const m = window.low.game.scene.getScene("mission"), v = m.cameras.main.worldView, p = window.low.sim.player; return Math.abs(v.centerX - p.x * 80) < 260 && !m.busy.size; }, null, { timeout: 30_000 }); await page.waitForTimeout(350); await shot(id);
  }
  const held = await page.evaluate(() => window.low.game.textures.getTextureKeys().filter((k) => k.startsWith("city-")).length); check("city: only the nearby streets stay in memory", held <= 30, `${held} tiles`);
  await page.evaluate(() => window.low.sim.jobs.finish("leak")); await page.waitForFunction(() => window.low.save.progression.currency > 0); check("city: a job pays favours", true);
  await resize(page, PHONE.viewport); await page.evaluate(() => { const s = window.low.sim; s.wanted = 9; }); await page.waitForTimeout(100); await shot("wanted"); await page.evaluate(() => { window.low.sim.wanted = 0; });
  await page.tap("#pause"); await page.tap("#open-map"); await page.waitForTimeout(300); await shot("map"); check("city: the map opens and fits", await page.evaluate(() => document.getElementById("map").scrollWidth <= innerWidth && document.querySelectorAll("#map-pins li").length > 8)); await page.tap("#map .primary"); await page.tap("#resume");
  const door = await sim(page, "s.level.doors.find((d) => d.id === 'm1')"); await page.evaluate(() => { for (const g of window.low.sim.guards) g.state = "patrol"; }); await put(page, door.x, door.y, door.z); await page.waitForFunction(() => window.low.sim.context === "door", null, { timeout: 5000 }); await page.tap("[data-press=use]");
  await page.waitForSelector("#brief:not([hidden])", { timeout: 5000 }); check("city: a gold door starts its story", (await page.textContent("#brief-name")).length > 2); await page.tap("#brief-back"); await playing(page);
  check("city: Back returns to the same spot, jobs kept", Math.abs((await sim(page, "p.x")) - door.x) < 1 && (await sim(page, "s.jobs.done.includes('leak')")));
  void context; await done();
}

async function offline() {
  const { context, page, shot, done } = await open(PHONE, "offline");
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => { const k = (await caches.keys()).find((n) => n.includes("precache")); return k && (await (await caches.open(k)).keys()).some((r) => r.url.includes("m5.webp")); }, null, { timeout: 60_000 });
  const mb = await page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) n += (await (await (await caches.open(k)).match(r)).blob()).size; return n / 1e6; });
  check("offline: the whole game is under 25 MB", mb < 25, `${mb.toFixed(1)} MB`);
  await context.setOffline(true); await page.reload(); await page.waitForSelector("body[data-ready]"); await page.tap("#start"); await page.tap("#coach-skip"); await page.tap("#brief-start"); await playing(page); await shot("play");
  check("offline: a mission starts with no internet", (await sim(page, "s.time")) > 0);
  await done();
}

const only = process.argv[2], acts = { phone, desk, fight, city, tourA: () => tour(["m1", "m2", "m3"]), tourB: () => tour(["m4", "m5"]), offline };
// Names on the command line pick acts: npm run e2e -- city
// One at a time: several copies drawing at once starve each other on a computer with no graphics card.
for (const [k, act] of Object.entries(acts)) if (!only || k.startsWith(only)) await act().catch((e) => check(`${k} finished`, false, e.message.split("\n").slice(0, 3).join(" ")));
await browser.close();
console.log(failed ? `\n${failed} checks failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
