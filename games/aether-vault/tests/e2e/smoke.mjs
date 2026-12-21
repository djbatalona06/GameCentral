// Plays Aether Vault on a phone-sized touch screen, served by Cloudflare's own local server.
// Usage: npm run build && npm run preview (in another terminal), then npm run e2e.
// Screenshots go to tests/e2e/screenshots/ so a person can look them over.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const URL_ = `${process.env.BASE_URL ?? "http://localhost:4175/"}?test`;
const OUT = new URL("./screenshots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const errors = [];
const browser = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const open = async (opts = {}) => {
  const context = await browser.newContext({ ...phone, ...opts });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return { context, page };
};
const { context, page } = await open();
const shot = (name, p = page) => p.screenshot({ path: `${OUT}${name}.png` });
const state = () => page.evaluate(() => structuredClone(window.__vault.run));
const idle = () => page.waitForFunction(() => !window.__vault.busy);
/** Jumps to an exact situation, so rare moments can be tested every time. */
const setup = async (change) => {
  await page.evaluate((src) => { const r = structuredClone(window.__vault.run); new Function("r", src)(r); window.__vault.begin(r); }, change);
  await idle();
};
const small = (p = page) => p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && !b.disabled).map((b) => [b.id || b.textContent || b.ariaLabel, b.getBoundingClientRect()]).filter(([, r]) => r.width < 44 || r.height < 44).map(([n, r]) => `${n} ${r.width | 0}x${r.height | 0}`));
const outside = (p = page) => p.evaluate(() => [...document.querySelectorAll("#game button, #game header, #game .meter")].filter((b) => b.offsetParent).filter((b) => { const r = b.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < 0; }).length);

try {
  await page.goto(URL_);
  await page.waitForFunction(() => window.__vault);
  const fcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime);
  check("title appears in under 2 seconds", fcp < 2000, `${Math.round(fcp)} ms`);
  await page.waitForTimeout(300);
  await shot("01-title");

  await page.tap("#start");
  await page.waitForSelector("#game:not([hidden])");
  await page.waitForTimeout(200);
  await shot("02-fight");
  await page.tap("#lever");
  await page.waitForTimeout(250);
  await shot("03-spinning");
  await idle();
  await shot("04-spun");
  check("spinning shows a result", (await state()).phase === "spun");
  check("every button is at least 44 by 44", (await small()).length === 0, (await small()).join(", "));
  check("nothing hangs off the screen", (await outside()) === 0);

  const a = await state();
  await page.tap("[data-hold='0']");
  await page.tap("[data-hold='1']");
  await shot("05-held");
  await page.tap("#respin");
  await idle();
  const b = await state();
  check("held reels stay, one change is used", a.stops[0] === b.stops[0] && a.stops[1] === b.stops[1] && b.charges === 1);
  await page.tap("[data-nudge='2,1']");
  await idle();
  const c = await state();
  check("a nudge moves one reel one step", c.stops[2] === (b.stops[2] + 1) % c.strips[2].length && c.charges === 0);
  await page.tap("#lever");
  await page.waitForTimeout(150);
  await shot("06-strike");
  await idle();

  // Close the app in the middle of a spin.
  await page.tap("#lever");
  await page.waitForTimeout(120);
  const mid = await state();
  await page.reload();
  await page.waitForSelector("#continue:not([hidden])");
  await page.tap("#continue");
  await page.waitForSelector("#game:not([hidden])");
  const back = await state();
  check("closing mid-spin keeps the exact result", JSON.stringify(mid.stops) === JSON.stringify(back.stops) && back.phase === "spun");

  // Close call: the first two reels are all stars, so the last one decides the jackpot.
  const speeds = await page.evaluate(async () => {
    const v = window.__vault, base = structuredClone(v.run);
    base.phase = "ready"; base.held = [false, false, false];
    base.strips = [["star", "star", "star"], ["star", "star", "star"], ["sword", "star", "shield", "mana", "coin", "skull"]];
    base.stops = [0, 0, 0];
    v.begin(base);
    const gaps = []; let prev = performance.now(), go = true;
    const f = (t) => { gaps.push(t - prev); prev = t; if (go) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    document.getElementById("lever").click();
    const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 1500));
    window.__hot = document.getElementById("outcome").textContent;
    while (v.busy) await new Promise((r) => setTimeout(r, 30));
    go = false;
    gaps.sort((x, y) => x - y);
    return { ms: performance.now() - t0, hot: window.__hot, median: gaps[gaps.length >> 1], p95: gaps[Math.floor(gaps.length * 0.95)] };
  });
  check("two lined-up stars slow the last reel and show the true chance", speeds.ms > 2300 && /Jackpot chance: \d+%/.test(speeds.hot), speeds.hot);
  check("animation holds 60 frames a second here", speeds.median < 18, `typical ${speeds.median.toFixed(1)} ms, slowest 5% ${speeds.p95.toFixed(1)} ms`);

  await setup(`r.phase="ready"; r.strips=[["star","star","star"],["star","star","star"],["star","star","star"]]; r.stops=[0,0,0]; r.held=[false,false,false]`);
  await page.tap("#lever");
  await idle();
  await page.waitForTimeout(140);
  await shot("07-jackpot");
  await setup(`r.phase="spun"; r.enemy.hp=5; r.enemy.block=0; r.strips=[["sword","shield","mana","sword","skull","shield","star","sword","mana","shield"],["shield","sword","mana","shield","sword","star","shield","mana","sword","skull"],["mana","sword","shield","star","sword","shield","skull","mana","shield","sword"]]; r.stops=[0,1,1]; r.hp=50`);
  await page.tap("#lever");
  await idle();
  await page.waitForTimeout(400);
  await shot("08-reward");
  check("winning offers the prize", await page.isVisible("#bank") && /\d+% of the time/.test(await page.textContent("#double-odds")));
  await page.tap("#double");
  await idle();
  await shot("09-ambush");
  check("double down starts an ambush", (await state()).ambush > 0);

  await setup(`r.phase="reward"; r.ambush=0; r.enemy.id="warden"; r.fight=2; r.pot=60; r.doubles=0`);
  await page.tap("#bank");
  await page.waitForSelector("#workshop:not([hidden])");
  await page.tap("#offer button >> nth=0");
  await page.waitForTimeout(300);
  await shot("10-workshop");
  await page.tap(".add >> nth=1");
  await page.waitForTimeout(100);
  check("a drafted symbol lands on the chosen reel", (await state()).strips[1].length === 11);
  await page.tap("#shop-reels .tile >> nth=0");
  await page.tap("#shop-act");
  check("gold takes a symbol off a reel", (await state()).strips[0].length === 9);
  check("workshop buttons are big enough", (await small()).length === 0, (await small()).join(", "));
  await page.tap("#shop-next");
  check("the next floor starts", (await state()).floor === 2);
  await page.tap("[data-open=odds]");
  await page.waitForTimeout(200);
  await shot("11-odds");
  await page.tap("#odds form button");

  // A quick, careless player: spin and strike until the run ends. Nothing may get stuck.
  await page.evaluate(() => { document.getElementById("set-calm").click(); });
  let steps = 0;
  for (; steps < 400; steps++) {
    const { phase } = await state();
    if (phase === "dead" || phase === "won") break;
    await page.evaluate((id) => document.getElementById(id).click(), phase === "reward" ? "bank" : phase === "workshop" ? "shop-next" : "lever");
    await page.waitForTimeout(20);
    await idle();
  }
  check("a whole run plays to its end by tapping", steps < 400, `${steps} taps`);
  await page.waitForTimeout(600);
  await shot("12-end");
  await page.tap("#again");
  check("a new run starts clean", (await state()).floor === 1);

  // Brand-new phone: visits once, then loses signal.
  const f = await open();
  await f.page.goto(URL_);
  await f.page.evaluate(() => navigator.serviceWorker.ready);
  await f.context.setOffline(true);
  await f.page.reload();
  await f.page.tap("#start");
  await f.page.waitForSelector("#game:not([hidden])");
  await f.page.tap("#lever");
  await f.page.waitForFunction(() => window.__vault.run.phase === "spun" && !window.__vault.busy);
  const fonts = await f.page.evaluate(async () => { await document.fonts.ready; return document.fonts.check("20px Limelight") && [...document.fonts].filter((x) => x.status === "loaded").length; });
  check("plays with no internet after a single visit, fonts included", fonts >= 2, `${fonts} fonts`);
  await f.context.close();

  for (const [name, width, height] of [["small phone", 320, 568], ["phone browser with bars", 375, 548], ["iPhone 16 in Safari", 393, 660], ["tablet", 820, 1180], ["computer", 1280, 720]]) {
    const s = await open({ viewport: { width, height } });
    await s.page.goto(URL_);
    await s.page.waitForFunction(() => window.__vault);
    await s.page.click("#start");
    await s.page.waitForSelector("#game:not([hidden])");
    await s.page.click("#lever");
    await s.page.waitForFunction(() => window.__vault.run.phase === "spun" && !window.__vault.busy);
    await shot(`size-${width}x${height}`, s.page);
    const [out, tiny] = [await outside(s.page), await small(s.page)];
    const foe = await s.page.evaluate(() => document.getElementById("foe-art").getBoundingClientRect().height);
    check(`fits a ${name}`, out === 0 && tiny.length === 0 && foe >= 60, `${width}x${height}, enemy ${foe | 0}px ${out ? out + " outside" : ""} ${tiny.join(", ")}`);
    await s.context.close();
  }
  check("no errors in the browser", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("the test ran to the end", false, e.message.split("\n").slice(0, 3).join(" "));
  await shot("crash");
} finally {
  await browser.close();
}
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);
