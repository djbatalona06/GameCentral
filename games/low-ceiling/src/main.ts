// Screens, saves and the start and end of each mission. The rules live in sim/, the drawing in view/.
import * as Phaser from "phaser";
import { registerSW } from "virtual:pwa-register";
import { Audio } from "./audio";
import { Controls, NAMES } from "./input";
import { levelIds, loadLevel } from "./levels";
import * as store from "./save";
import { Sim, type Checkpoint, type GameEvent } from "./sim/sim";
import { LEVEL, UPGRADES, type UpgradeId } from "./sim/tuning";
import { MISSIONS, SAID } from "./story";
import { MissionScene, type Play } from "./view/scene";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = (tag: string, text = "", cls = "") => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; return n; };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const root = document.documentElement, body = document.body;
const debug = new URLSearchParams(location.search).has("debug");
const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone === true;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let settings = { ...store.DEFAULTS };
let save = store.newSave(1);
let sim: Sim | null = null, game: Phaser.Game | null = null, scene: MissionScene | null = null;
let missionId = levelIds[0], counted = 0, wasChased = false, sideways = true;
let said = new Set<string>();
const audio = new Audio(() => settings);
const controls = new Controls(() => settings, () => pause(), paintDevice);

// ---- Moving between screens
const SCREENS = ["title", "menu", "coach", "missions", "brief", "debrief", "upgrades"];
function show(id: string | null) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  const playing = id === null;
  $("stage").hidden = $("hud").hidden = !playing; body.classList.toggle("playing", playing);
  if (id === "menu") paintMenu();
  if (id === "missions") paintMissions();
  if (id === "upgrades") paintShop();
  if (id) ($(id).querySelector<HTMLElement>(".primary:not([hidden])") ?? $(id).querySelector("button"))?.focus({ preventScroll: true });
}
const openDialog = (id: string) => { if (id === "saves") void paintSaves(); if (id === "settings") paintSettings(); $<HTMLDialogElement>(id).showModal(); };
function ask(title: string, text: string, yes: string): Promise<boolean> {
  $("ask-title").textContent = title; $("ask-text").textContent = text; $("ask-yes").textContent = yes;
  const d = $<HTMLDialogElement>("ask"); d.returnValue = ""; d.showModal();
  return new Promise((ok) => d.addEventListener("close", () => ok(d.returnValue === "yes"), { once: true }));
}
async function keep() { try { await store.storeSlot(save); if (settings.lastSlot !== save.slotId) { settings.lastSlot = save.slotId; await store.storeSettings(settings); } } catch { say("Your phone would not save just now. It may be out of space.", 6); } }

// ---- Menu
const started = () => save.playtimeSec > 0 || save.campaign.missionsCompleted.length > 0 || !!save.campaign.checkpoint;
function paintMenu() {
  const c = save.campaign, m = MISSIONS[c.checkpoint?.missionId ?? c.currentMissionId], all = c.missionsCompleted.length === levelIds.length;
  $("continue").textContent = !started() ? "Start" : all && !c.checkpoint ? "Play a mission again" : `Continue: ${m.name}`;
  $("slot-note").textContent = `Save ${save.slotId} · ${c.missionsCompleted.length} of ${levelIds.length} missions · ${save.progression.currency} favours`;
  $("install").hidden = standalone || !(installer || (apple && controls.device === "touch"));
  $("update").hidden = !update;
}
$("continue").onclick = () => {
  const c = save.campaign;
  if (c.checkpoint) void begin(c.checkpoint.missionId, c.checkpoint.state);
  else if (c.missionsCompleted.length === levelIds.length) show("missions");
  else brief(c.currentMissionId);
};
document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button"); if (!b) return;
  if (!b.dataset.press) audio.tap();
  if (b.dataset.go) show(b.dataset.go);
  if (b.dataset.dialog) openDialog(b.dataset.dialog);
});

function paintMissions() {
  const done = save.campaign.missionsCompleted, next = levelIds.find((id) => !done.includes(id));
  $("line").replaceChildren(...levelIds.map((id) => {
    const li = el("li", "", done.includes(id) ? "done" : id === next ? "now" : ""), b = el("button") as HTMLButtonElement, m = MISSIONS[id], c = save.challenges[id];
    b.disabled = !done.includes(id) && id !== next; b.onclick = () => brief(id);
    const stamps = c ? [c.unseen, c.gentle, c.quick].filter(Boolean).length : 0;
    b.append(el("b", m.name), el("small", m.place), el("small", b.disabled ? "Locked" : c ? `${stamps} of 3 stamps, ${c.letters.length} of 3 letters. Best ${clock(c.best)}` : "Not finished yet"));
    li.append(b); return li;
  }));
}

function brief(id: string) {
  missionId = id;
  const m = MISSIONS[id], c = save.challenges[id], level = loadLevel(id), cp = save.campaign.checkpoint?.missionId === id;
  body.style.setProperty("--map", `url("${new URL(`art/${id}.webp`, location.href)}")`);
  $("brief-place").textContent = m.place; $("brief-name").textContent = m.name;
  $("brief-text").replaceChildren(...m.brief.map((t) => el("p", t)));
  $("brief-extras").replaceChildren(...stamps(c, level.par), stamp(c?.letters.length === level.letters.length, `Find all ${level.letters.length} letters`, c ? `${c.letters.length} so far` : ""));
  $("brief-resume").hidden = !cp; $("brief-start").textContent = cp ? "Start over" : "Start"; $("brief-start").classList.toggle("primary", !cp);
  show("brief");
}
const stamp = (got: boolean | undefined, name: string, note: string) => { const li = el("li", "", got ? "got" : ""), d = el("div"); d.append(el("b", name), " ", el("span", note)); li.append(d); return li; };
const stamps = (c: { unseen: boolean; gentle: boolean; quick: boolean } | undefined, par: number) => [
  stamp(c?.unseen, "Unseen", "Nobody ever raises the alarm."), stamp(c?.gentle, "Gentle", id5() ? "Knock out nobody but Vane." : "Knock nobody out."), stamp(c?.quick, "Quick", `Finish in ${clock(par)}.`)];
const id5 = () => missionId === "m5";
$("brief-start").onclick = () => void begin(missionId, null);
$("brief-resume").onclick = () => void begin(missionId, save.campaign.checkpoint!.state);

function paintShop() {
  const p = save.progression;
  $("purse").textContent = `${p.currency} favours`;
  $("shop").replaceChildren(...(Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
    const u = UPGRADES[id], n = p.upgrades[id] ?? 0, li = el("li"), h = el("b", u.name), b = el("button") as HTMLButtonElement, full = n >= u.max;
    h.append(el("i", "●".repeat(n) + "○".repeat(u.max - n)));
    b.textContent = full ? "Owned" : `${u.cost[n]} favours`; b.disabled = full || p.currency < u.cost[n];
    b.setAttribute("aria-label", full ? `${u.name}: owned` : `Buy ${u.name} for ${u.cost[n]} favours`);
    b.onclick = () => { p.currency -= u.cost[n]; p.upgrades[id] = n + 1; void keep(); paintShop(); };
    li.append(h, el("p", u.text[Math.min(n, u.max - 1)]), b); return li;
  }));
}

// ---- Settings
const form = $("settings").querySelector("form")!;
function paintSettings() { for (const i of form.querySelectorAll("input")) { const v = settings[i.name as keyof store.Settings]; if (i.type === "checkbox") i.checked = v as boolean; else i.value = String(v); } }
form.addEventListener("input", (e) => {
  const i = e.target as HTMLInputElement;
  settings = store.checkedSettings({ ...settings, [i.name]: i.type === "checkbox" ? i.checked : Number(i.value) });
  applySettings(); void store.storeSettings(settings).catch(() => {});
});
function applySettings() {
  root.classList.toggle("big", settings.bigText); body.classList.toggle("mirror", settings.mirror);
  root.style.setProperty("--size", String(settings.size)); root.style.setProperty("--strength", String(settings.opacity));
  audio.levels(); if (sim) sim.difficulty = settings.difficulty;
}
function paintDevice() {
  body.classList.toggle("touch", controls.device === "touch"); lastHint = "";
  const n = NAMES[controls.device];
  $("keys").textContent = controls.device === "touch" ? "" : `Move: ${n.MOVE}. Run: ${n.RUN}. Sneak: ${n.SNEAK}. Use: ${n.USE}. Chirp: ${n.LURE}.`;
}

// ---- Saves
async function useSlot(n: number) { save = (await store.loadSlot(n)) ?? store.newSave(n); settings.lastSlot = n; await store.storeSettings(settings).catch(() => {}); paintMenu(); }
async function paintSaves() {
  $("blocked").hidden = !store.blocked; $("code-note").textContent = ""; $<HTMLTextAreaElement>("code").value = "";
  const all = await Promise.all([1, 2, 3].map(store.loadSlot));
  $("slots").replaceChildren(...all.map((s, i) => {
    const n = i + 1, li = el("li", "", n === save.slotId ? "now" : ""), t = el("span", s ? `Save ${n}: ${s.campaign.missionsCompleted.length} of ${levelIds.length} missions` : `Save ${n}: empty`);
    if (s) t.append(el("small", `${new Date(s.updatedAt * 1000).toLocaleDateString()}, ${Math.round(s.playtimeSec / 60)} min played`));
    li.append(t);
    if (n !== save.slotId) { const b = el("button", s ? "Use" : "New game"); b.onclick = async () => { await useSlot(n); await paintSaves(); }; li.append(b); }
    if (s) { const b = el("button", "Erase"); b.setAttribute("aria-label", `Erase save ${n}`); b.onclick = async () => { if (!(await ask(`Erase save ${n}?`, "This can't be undone.", "Erase"))) return; await store.clearSlot(n); if (n === save.slotId) await useSlot(n); await paintSaves(); }; li.append(b); }
    return li;
  }));
}
$("code-copy").onclick = async () => {
  const box = $<HTMLTextAreaElement>("code"); box.value = store.toCode(save); box.select();
  try { await navigator.clipboard.writeText(box.value); $("code-note").textContent = "Copied. Paste it somewhere safe."; } catch { $("code-note").textContent = "Press and hold the code to copy it."; }
};
$("code-load").onclick = async () => {
  try {
    const s = store.fromCode($<HTMLTextAreaElement>("code").value, save.slotId);
    if (started() && !(await ask(`Replace save ${save.slotId}?`, "The game in this slot will be swapped for the one in the code.", "Replace"))) return;
    save = s; await keep(); await paintSaves(); paintMenu(); $("code-note").textContent = "Loaded.";
  } catch (e) { $("code-note").textContent = (e as Error).message; }
};

// ---- Playing
const stage = $("stage"), ratio = () => Math.min(2, devicePixelRatio || 1, 2400 / stage.clientWidth);
function engine() {
  if (game) return game;
  game = new Phaser.Game({
    type: Phaser.WEBGL, parent: "stage", backgroundColor: "#141d24", banner: false, audio: { noAudio: true }, input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    scale: { mode: Phaser.Scale.NONE, width: stage.clientWidth * ratio(), height: stage.clientHeight * ratio() },
    render: { antialias: true, powerPreference: "high-performance" },
  });
  scene = new MissionScene(); game.scene.add("mission", scene);
  // Watch the box itself: when a phone turns, the window says so before its new size is ready.
  new ResizeObserver(() => { checkSideways(); if (!stage.clientWidth) return; game!.scale.resize(stage.clientWidth * ratio(), stage.clientHeight * ratio()); }).observe(stage);
  return game;
}

async function begin(id: string, from: Checkpoint | null) {
  missionId = id; said = new Set(); wasChased = false; lastHint = ""; lastGoal = "";
  if (!from) save.campaign.checkpoint = null;
  sim = new Sim(loadLevel(id), save.progression.upgrades, settings.difficulty, from, (Math.random() * 1e9) | 0);
  counted = sim.time;
  if (controls.device === "touch" && !standalone) { // Android can go full screen and turn itself sideways; iPhones ignore this
    try { await root.requestFullscreen?.({ navigationUI: "hide" }); await (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.("landscape"); } catch { /* not offered here */ }
  }
  show(null); $("loading").hidden = false; $("hint").hidden = $("radio").hidden = true;
  void navigator.storage?.persist?.().catch(() => {});
  const g = engine(), go = () => { g.loop.wake(); g.scene.start("mission", play); };
  if (g.isBooted) go(); else g.events.once("ready", go);
}
const play: Play = {
  get sim() { return sim!; }, get settings() { return settings; }, audio, read: () => controls.read(), onEvent, onFrame,
  onReady() {
    $("loading").hidden = true; controls.reset(); controls.live = true; void stayAwake();
    audio.setRain(true, sim!.downpour); audio.setMood("calm");
    if (!sim!.done.length) say(MISSIONS[missionId].start, 6);
    checkSideways(); if (document.hidden) pause();
  },
  onFail() { leave(); void ask("The city didn't load", "Check your connection, then try again. After one full load the game works offline.", "OK"); },
};

function halt() { if (scene) scene.frozen = true; controls.live = false; controls.reset(); game?.loop.sleep(); }
function resume() { if (!scene || !sideways) return; scene.frozen = false; controls.live = true; game!.loop.wake(); audio.setMood("calm"); void stayAwake(); }
function pause() {
  if (!sim || sim.status !== "play" || !controls.live) return;
  halt(); audio.setMood("off"); openDialog("paused");
}
function leave() {
  sim = null; controls.live = false; game?.scene.stop("mission"); game?.loop.sleep(); audio.setMood("off"); audio.setRain(false, false); void lock?.release().catch(() => {});
  $("loading").hidden = true; show("menu");
}
function again() { sim!.restore(); counted = sim!.time; wasChased = false; lastGoal = ""; audio.setRain(true, sim!.downpour); game!.loop.wake(); game!.scene.start("mission", play); }
let act: "resume" | "stay" = "resume"; // closing the pause box with Escape means "resume"
$<HTMLDialogElement>("paused").addEventListener("close", () => { if (act === "resume") resume(); act = "resume"; });
$("resume").onclick = () => $<HTMLDialogElement>("paused").close();
$("restart").onclick = () => { act = "stay"; $<HTMLDialogElement>("paused").close(); again(); };
$("quit").onclick = () => { act = "stay"; $<HTMLDialogElement>("paused").close(); leave(); };
$<HTMLDialogElement>("caught").addEventListener("cancel", (e) => e.preventDefault());
$("retry").onclick = () => { $<HTMLDialogElement>("caught").close(); again(); };
$("give-up").onclick = () => { $<HTMLDialogElement>("caught").close(); leave(); };
$("pause").onclick = pause;

function checkSideways() {
  sideways = !matchMedia("(orientation: portrait) and (pointer: coarse)").matches;
  if (sim && !sideways) pause();
}
addEventListener("gamepaddisconnected", () => { if (controls.device === "pad") pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else if (controls.live) void stayAwake(); });

let lock: WakeLockSentinel | null = null;
async function stayAwake() { try { lock = (await navigator.wakeLock?.request("screen")) ?? null; } catch { /* battery saver says no */ } }

const TIPS = ["Break their line of sight first, then change height.", "A bin or a crowd ends a chase if nobody sees you get in.", "Heavy rain halves the noise you make and shortens every guard's view.", "Throw a chirper to send guards the wrong way.", "Drop on a guard from above and it works from any direction."];
let radioOff = 0;
function say(text: string, secs = 5) { $("radio-text").textContent = text; $("radio").hidden = false; clearTimeout(radioOff); radioOff = window.setTimeout(() => ($("radio").hidden = true), secs * 1000); }
const once = (key: string, text: string) => { if (!said.has(key)) { said.add(key); say(text); } };
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

function onEvent(e: GameEvent) {
  const s = sim!, p = s.player, m = MISSIONS[missionId];
  audio.play(e, Math.hypot(e.x - p.x, e.y - p.y) / 16);
  switch (e.kind) {
    case "huh": once("huh", pick(SAID.huh)); break;
    case "alert": once("alert", pick(SAID.alert)); controls.buzz([40, 60, 40]); break;
    case "hurt": { const d = $("danger"); d.classList.add("hit"); setTimeout(() => d.classList.remove("hit"), 120); controls.buzz(120); break; }
    case "takedown": controls.buzz(35); break;
    case "land": if (e.size > 1) controls.buzz(20); break;
    case "downpour": audio.setRain(true, true); once("downpour", SAID.downpour); break;
    case "drizzle": audio.setRain(true, false); once("drizzle", SAID.drizzle); break;
    case "objective": say(m.on[e.id!] ?? "Good."); controls.buzz(30); break;
    case "letter": toast("Letter found. You can read it after the mission."); break;
    case "exit": setTimeout(() => { if (sim === s && s.status === "play") say(m.exit); }, 5200); break;
    case "checkpoint": save.campaign.checkpoint = { missionId, state: structuredClone(s.checkpoint) }; spend(); void keep(); break;
    case "caught": {
      controls.live = false; controls.reset(); audio.setMood("off"); $("caught-tip").textContent = pick(TIPS);
      setTimeout(() => { if (sim === s) { halt(); openDialog("caught"); } }, 1100); break;
    }
    case "won": controls.live = false; audio.setMood("off"); setTimeout(() => { if (sim === s) debrief(); }, 900); break;
  }
}
const spend = () => { save.playtimeSec += Math.max(0, Math.round(sim!.time - counted)); counted = sim!.time; };

// ---- What is written on the screen while playing. Text is only touched when it changes.
let lastHint = "", lastGoal = "", toastUntil = 0;
const put = (id: string, t: string) => { const n = $(id); if (n.textContent !== t) n.textContent = t; };
function toast(t: string) { put("hint", t); $("hint").hidden = false; toastUntil = performance.now() + 3500; lastHint = t; }
const USE = { takedown: "Take down", hide: "Hide", leave: "Get out", climb: "Climb", take: "Hold: take", tamper: "Hold: tap" };

function onFrame(s: Sim) {
  const p = s.player, open = s.open, total = s.level.objectives.length;
  const goal = s.chased ? "Get out of sight" : open.length ? open.slice().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0].label : "Get to the green ring";
  if (goal + s.done.length !== lastGoal) { lastGoal = goal + s.done.length; put("goal-text", goal); put("goal-count", !s.chased && total > 1 && open.length ? `${s.done.length + 1} of ${total}` : ""); $("goal").classList.toggle("out", !open.length); }
  const hp = $("hp"), mark = `${p.hp}/${s.maxHp}`;
  if (hp.dataset.v !== mark) { hp.dataset.v = mark; hp.setAttribute("aria-label", `Health ${p.hp} of ${s.maxHp}`); hp.replaceChildren(...Array.from({ length: s.maxHp }, (_, i) => el("i", "", i < p.hp ? "on" : ""))); }
  const r = s.rainClock; $("rain").classList.toggle("wet", r.wet); $("rain-bar").style.transform = `scaleX(${(r.wet ? 1 - r.part : r.part).toFixed(2)})`; put("rain-text", r.wet ? "Downpour" : r.part > 0.8 ? "Rain soon" : "Drizzle");
  const floor = 3 - Math.min(3, Math.round(p.z / LEVEL)), h = $("height");
  if (h.dataset.v !== `${floor}${s.downpour}`) { h.dataset.v = `${floor}${s.downpour}`; [...h.children].forEach((c, i) => { c.classList.toggle("on", i === floor); c.classList.toggle("cloud", i === 0 && s.downpour); }); }
  const use = s.context ? USE[s.context] : ""; put("use", use || "Use"); $("use").parentElement!.classList.toggle("ready", !!use);
  const hud = $("hud"), key = use && `${use.startsWith("Hold") ? "Hold " : ""}${NAMES[controls.device].USE}: ${use.replace("Hold: ", "").toLowerCase()}`; if ((hud.dataset.use ?? "") !== key) { if (key) hud.dataset.use = key; else delete hud.dataset.use; }
  put("lures", String(s.lures));
  if (performance.now() > toastUntil) {
    const near = s.level.hints.find((q) => Math.abs(q.z - p.z) < 0.8 && Math.hypot(q.x - p.x, q.y - p.y) < q.r), t = near ? near.text.replace(/\{(\w+)\}/g, (_, k: string) => NAMES[controls.device][k]) : "";
    if (t !== lastHint) { lastHint = t; if (t) put("hint", t); $("hint").hidden = !t; }
  }
  const chased = s.chased; $("danger").classList.toggle("chase", chased);
  if (s.status === "play") { audio.setMood(chased ? "chase" : s.guards.some((g) => !g.down && (g.meter > 0.2 || ["suspicious", "investigate", "search"].includes(g.state))) ? "uneasy" : "calm"); if (wasChased && !chased) once("lost", pick(SAID.lost)); }
  wasChased = chased;
  if (debug) put("debug", `${Math.round(game!.loop.actualFps)} fps  ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}  ${s.guards.map((g) => g.state[0]).join("")}`);
}

/** Every favour is paid once: 2 for finishing, 1 for each new stamp, 1 for each new letter. */
function debrief() {
  const s = sim!, m = MISSIONS[missionId], old = save.challenges[missionId], targets = s.level.objectives.filter((o) => o.kind === "target").length;
  const now = { unseen: s.stats.detections === 0, gentle: s.stats.takedowns <= targets, quick: s.time <= s.level.par };
  const c: store.Challenge = {
    unseen: now.unseen || !!old?.unseen, gentle: now.gentle || !!old?.gentle, quick: now.quick || !!old?.quick,
    letters: [...new Set([...(old?.letters ?? []), ...s.letters])], best: old?.best ? Math.min(old.best, s.time) : s.time,
  };
  const count = (k?: store.Challenge) => (k ? 2 + +k.unseen + +k.gentle + +k.quick + k.letters.length : 0), pay = count(c) - count(old);
  spend(); save.challenges[missionId] = c; save.progression.currency += pay; save.stats.detections += s.stats.detections; save.stats.takedowns += s.stats.takedowns;
  const done = save.campaign.missionsCompleted; if (!done.includes(missionId)) done.push(missionId);
  const next = levelIds.find((id) => !done.includes(id)); save.campaign.checkpoint = null; save.campaign.currentMissionId = next ?? missionId;
  void keep();
  $("end-name").textContent = m.name; $("end-text").textContent = m.after;
  $("end-letters").replaceChildren(...s.level.letters.filter((l) => s.letters.includes(l.id)).map((l) => el("blockquote", l.text)));
  $("end-stamps").replaceChildren(...stamps(now, s.level.par));
  $("end-stats").replaceChildren(...[["Time", clock(s.time)], ["Times spotted", String(s.stats.detections)], ["Knocked out", String(s.stats.takedowns)], ["Letters", `${s.letters.length} of ${s.level.letters.length}`]].flatMap(([a, b]) => [el("dt", a), el("dd", b)]));
  $("end-pay").textContent = pay ? `You earned ${pay} favours. You have ${save.progression.currency}.` : `Nothing new this time. You have ${save.progression.currency} favours.`;
  $("end-next").textContent = next ? `Next: ${MISSIONS[next].name}` : "The end. Back to menu"; $("end-next").onclick = () => (next ? brief(next) : show("menu"));
  leave(); show("debrief");
}

// ---- Installing and updating
interface InstallEvent extends Event { prompt(): Promise<void> }
let installer: InstallEvent | null = null, update: (() => void) | null = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installer = e as InstallEvent; if (!$("menu").hidden) paintMenu(); });
const refresh = registerSW({ onNeedRefresh() { update = () => void refresh(true); if (!$("menu").hidden) paintMenu(); } }); // offered on the menu only, never mid-mission
$("update").onclick = () => update?.();
const install = async () => { if (installer) { await installer.prompt(); installer = null; } };
function coach() { $("coach-ios").hidden = !apple; $("coach-android").hidden = apple; $("coach-install").hidden = apple; show("coach"); }
$("install").onclick = () => (installer ? void install().then(paintMenu) : coach());
$("coach-install").onclick = () => void install();
$("coach-skip").onclick = () => (started() ? show("menu") : brief(levelIds[0]));
audio.onStuck = (stuck) => ($("muted").hidden = !stuck);

$("start").onclick = () => {
  if (started()) return show("menu");
  if (settings.seenInstall || standalone || controls.device !== "touch") return settings.seenInstall ? show("menu") : (seen(), brief(levelIds[0]));
  seen(); coach();
};
const seen = () => { settings.seenInstall = true; void store.storeSettings(settings).catch(() => {}); };

settings = await store.loadSettings();
if (settings.lastSlot) save = (await store.loadSlot(settings.lastSlot)) ?? store.newSave(settings.lastSlot);
applySettings(); paintDevice(); body.dataset.ready = "1";
if (debug) Object.assign(window, { low: { get sim() { return sim; }, get game() { return game; }, begin } });
