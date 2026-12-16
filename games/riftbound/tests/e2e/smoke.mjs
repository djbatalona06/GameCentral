// End-to-end smoke test: plays the first minute of Riftbound on a phone-sized touch screen.
// Usage: npm run build && npm run preview (in another terminal), then npm run e2e.
// Screenshots go to tests/e2e/screenshots/ so a person can look them over.

import { createRequire } from "module";
import { mkdirSync } from "fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:4174/";
const URL_ = `${BASE}?test`;
const OUT = new URL("./screenshots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const errors = [];
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});

const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const game = (fn) => page.evaluate(fn);
const tap = async (sel) => {
  await page.locator(sel).first().tap();
  await page.waitForTimeout(300);
};

/** Pushes the left-hand virtual stick in a direction for a while. */
async function holdStick(dx, dy, ms) {
  await page.evaluate(({ dx, dy }) => {
    const c = document.getElementById("game");
    const o = (x, y) => ({ pointerId: 7, pointerType: "touch", clientX: x, clientY: y, bubbles: true, isPrimary: true });
    c.dispatchEvent(new PointerEvent("pointerdown", o(150, 280)));
    window.dispatchEvent(new PointerEvent("pointermove", o(150 + dx, 280 + dy)));
  }, { dx, dy });
  await page.waitForTimeout(ms);
  await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch", clientX: 150, clientY: 280, bubbles: true }));
  });
}

try {
  await page.goto(URL_);
  await page.waitForSelector("#title-new", { state: "visible", timeout: 15000 });
  await page.waitForTimeout(800);
  await shot("01-title");
  check("title screen shows", await page.isVisible("#title-new"));

  await tap("#title-new");
  await page.waitForTimeout(1200);
  await shot("02-start");
  const party = await game(() => window.__riftbound.sim.party.length);
  check("starts with the explorer and 3 starter companions", party === 4, `party ${party}`);
  const cards = await page.locator("#hud-party > *").count();
  check("party cards on the HUD", cards === 4, `${cards} cards`);

  const before = await game(() => ({ x: window.__riftbound.sim.active.x, z: window.__riftbound.sim.active.z }));
  await holdStick(0, -60, 1500);
  const after = await game(() => ({ x: window.__riftbound.sim.active.x, z: window.__riftbound.sim.active.z }));
  const moved = Math.hypot(after.x - before.x, after.z - before.z);
  check("the stick moves the explorer", moved > 2, `${moved.toFixed(1)} m`);
  await shot("03-walked");

  await tap("#hud-party > *:nth-child(2)");
  const activeKind = await game(() => window.__riftbound.sim.active.kind);
  check("tapping a party card switches who you control", activeKind === "companion", activeKind);

  await tap("[data-act=cam]");
  await page.waitForTimeout(600);
  const camLabel = (await page.textContent("#btn-cam"))?.trim();
  check("camera button switches to first person", camLabel === "1st", camLabel);
  await shot("04-first-person");
  await tap("[data-act=cam]");

  await tap("[data-act=menu]");
  await tap("[data-tab=book]");
  const bookText = await page.textContent("#ui");
  check("Companion Book lists all 100", /3 of 100 companions found/.test(bookText ?? ""));
  await shot("05-book");
  await tap("[data-tab=home]");
  await shot("06-hearthstead");

  // Saving: reload and the title should offer Continue.
  await game(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.evaluate(() => Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }));
  await game(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForSelector("#title-continue", { state: "visible", timeout: 15000 });
  check("a saved game offers Continue after reloading", await page.isVisible("#title-continue"));

  // Offline: once the game has loaded one time, it must open with the network switched off.
  const swReady = await page.evaluate(() =>
    Promise.race([
      navigator.serviceWorker.ready.then((r) => !!r.active),
      new Promise((res) => setTimeout(() => res(false), 10000)),
    ]),
  );
  check("the offline helper (service worker) is running", swReady);
  await context.setOffline(true);
  await page.reload();
  const offlineOk = await page.waitForSelector("#title-continue", { state: "visible", timeout: 15000 }).then(() => true, () => false);
  check("the game opens with no internet", offlineOk);
  if (offlineOk) {
    await tap("#title-continue");
    await page.waitForTimeout(1500);
    await shot("07-offline");
    const playing = await game(() => window.__riftbound.running);
    check("you can keep playing offline", playing === true);
  }
  await context.setOffline(false);

  // Harder case: a brand-new phone visits ONCE, then loses signal. Nothing was cached on a
  // second visit, so this only works if the offline helper saved the scripts when it installed.
  const fresh = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const p2 = await fresh.newPage();
  p2.on("pageerror", (e) => errors.push(`first-visit pageerror: ${e.message}`));
  await p2.goto(URL_);
  await p2.waitForSelector("#title-new", { state: "visible", timeout: 15000 });
  await p2.evaluate(() => navigator.serviceWorker.ready);
  await p2.waitForTimeout(1000);
  await fresh.setOffline(true);
  await p2.reload().catch(() => undefined);
  const firstVisitOk = await p2.waitForSelector("#title-new", { state: "visible", timeout: 15000 }).then(() => true, () => false);
  check("works offline after only one visit", firstVisitOk);
  await fresh.close();
} catch (e) {
  errors.push(`test crashed: ${e.message}`);
}

check("no errors in the page", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
