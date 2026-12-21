// Connects taps to the rules (sim/run.ts), then shows what happened. Every action follows the
// same order: change the run, save it, animate. Closing the app mid-spin therefore loses nothing.
import { enemyArt, symArt } from "./art";
import { askToPersist, get, set } from "./db";
import { feel, play, wakeAudio } from "./feel";
import { Machine } from "./machine";
import { tension, type Outcome } from "./sim/reels";
import * as R from "./sim/run";
import { SYMBOLS, type Sym } from "./sim/symbols";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)];
const on = (id: string, fn: () => void) => $(id).addEventListener("click", fn);
const text = (id: string, t: string | number) => ($(id).textContent = String(t));
const icon = (sym: Sym) => Object.assign(new Image(), { src: symArt[sym], alt: "" });
const wait = (ms: number) => new Promise((r) => setTimeout(r, settings.calm ? ms / 3 : ms));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const machine = new Machine($<HTMLCanvasElement>("reels"), $<HTMLCanvasElement>("fx"), $("cabinet"));
const settings = { sound: true, buzz: true, calm: matchMedia("(prefers-reduced-motion: reduce)").matches };
let best = { floor: 0, gold: 0 };
let run: R.Run | null = null;
let atTitle = true;
let busy = false;
let hot = "";
/** Workshop selection: a new symbol to add, or one on a reel to take off. */
let chosen: { sym: Sym; reel: number | null } | null = null;

const save = () => set("run", run && run.phase !== "dead" ? run : null);

// ---------- showing the current state ----------

function render() {
  const phase = run?.phase;
  $("title").hidden = !atTitle;
  $("game").hidden = atTitle || !["ready", "spun", "reward"].includes(phase!);
  $("reward").hidden = atTitle || phase !== "reward";
  $("workshop").hidden = atTitle || phase !== "workshop";
  $("end").hidden = atTitle || (phase !== "won" && phase !== "dead");
  if (atTitle) return renderTitle();
  if (!run) return;
  if (phase === "workshop") return renderWorkshop(run);
  if (phase === "won" || phase === "dead") return renderEnd(run);
  renderFight(run);
  if (phase === "reward") renderReward(run);
}

function renderTitle() {
  $("continue").hidden = !run;
  $("start").className = run ? "" : "primary";
  text("start", run ? "Start over" : "Enter the vault");
  if (run) text("continue", `Continue on floor ${run.floor}`);
  $("best").hidden = !best.floor;
  text("best", `Your best: floor ${best.floor}, ${best.gold} gold`);
}

function bar(id: string, share: number) { $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, share))})`; }

function renderFight(run: R.Run) {
  const spun = run.phase === "spun";
  const fixing = spun && !busy && run.charges > 0;
  text("where", `Floor ${run.floor}, ${run.fight === R.FIGHTS - 1 ? "boss" : `fight ${run.fight + 1} of ${R.FIGHTS}`}`);
  text("gold", run.gold);

  const next = run.ambush ? null : R.intent(run);
  $("intent").hidden = run.phase === "reward";
  $("intent").className = !next || next.kind === "attack" ? "attack" : "";
  text("intent", !next ? `One spin: deal ${run.ambush} damage` : { attack: `Will hit you for ${next.amount}`, guard: `Will block ${next.amount}`, curse: "Will put a Hex on your reels" }[next.kind]);
  $<HTMLImageElement>("foe-art").src = enemyArt[run.enemy.id];
  text("foe-name", R.ENEMIES[run.enemy.id].name);
  showFoeHp(run.enemy.hp, run.enemy.block);

  text("hp", `Health ${run.hp} / ${R.MAX_HP}`);
  bar("hp-bar", run.hp / R.MAX_HP);
  const full = run.mana >= R.MANA_FULL;
  text("mana", full ? `Bolt: ${R.BOLT} damage` : `Mana ${run.mana} / ${R.MANA_FULL}`);
  bar("mana-bar", run.mana / R.MANA_FULL);
  $("bolt").classList.toggle("full", full);
  $<HTMLButtonElement>("bolt").disabled = !full || busy || !!run.ambush || run.phase === "reward";

  machine.held = run.held;
  machine.wake();
  all("[data-hold]").forEach((b, r) => {
    b.setAttribute("aria-pressed", String(run.held[r]));
    const showing = [0, 1, 2].map((row) => SYMBOLS[run.strips[r][(run.stops[r] + row - 1 + run.strips[r].length) % run.strips[r].length]].name).join(", ");
    b.setAttribute("aria-label", `Hold reel ${r + 1}. ${busy ? "Spinning" : `Showing ${showing}`}`);
    (b as HTMLButtonElement).disabled = !fixing;
  });
  all("[data-nudge]").forEach((b) => ((b as HTMLButtonElement).disabled = !fixing));

  const held = run.held.filter(Boolean).length;
  $("respin").hidden = !spun || run.charges < 1;
  $<HTMLButtonElement>("respin").disabled = !fixing || held === 3;
  text("respin", held ? `Respin ${plural(3 - held, "reel")}` : "Respin all");
  text("lever", busy && spun ? "Stop" : spun ? "Strike" : "Spin");
  renderOutcome(run);
}

function showFoeHp(hp: number, block = 0) {
  if (!run) return;
  bar("foe-bar", hp / run.enemy.maxHp);
  text("foe-hp", block ? `${hp} + ${block} block` : `${hp} / ${run.enemy.maxHp}`);
}

function renderOutcome(run: R.Run) {
  const box = $("outcome");
  box.classList.toggle("hot", !!hot);
  if (hot) return void (box.textContent = hot);
  if (run.phase !== "spun") return void (box.textContent = run.ambush ? "Sudden death. Make it count." : "");
  if (busy) return void (box.textContent = "");
  const o = R.preview(run);
  const parts: [keyof Outcome, Sym, string][] = [["damage", "sword", "damage"], ["block", "shield", "block"], ["mana", "mana", "mana"], ["heal", "heart", "healing"], ["gold", "coin", "gold"], ["hurt", "skull", "damage to you"]];
  box.replaceChildren(...parts.filter(([k]) => (o[k] as number) > 0).map(([k, sym, label]) => {
    const s = document.createElement("span");
    s.append(icon(sym), String(o[k]));
    s.setAttribute("aria-label", `${o[k]} ${label}`);
    s.setAttribute("role", "img");
    return s;
  }));
  const tip = document.createElement("small");
  tip.textContent = run.charges ? `${plural(run.charges, "change")} left: hold or nudge` : "No changes left";
  box.append(tip);
}

function renderReward(run: R.Run) {
  text("reward-title", run.doubles ? "Ambush beaten" : `${R.ENEMIES[run.enemy.id].name} defeated`);
  text("pot", run.pot);
  text("reward-note", "This prize isn't yours until you bank it.");
  text("bank", `Bank ${run.pot} gold`);
  const more = run.doubles < R.MAX_DOUBLES;
  $("double").hidden = !more;
  text("double", `Double down for ${run.pot * 2}`);
  text("double-odds", more
    ? `One spin to deal ${R.ambushTarget(run)} damage. With your reels, perfect play wins ${Math.round(R.ambushOdds(run) * 100)}% of the time. Lose and the prize is gone, plus you take ${R.ambushDamage(run)} damage.`
    : "That was the last ambush. Time to bank.");
}

/** Groups a strip into "3 of 10 are Swords", most common first. */
function counts(strip: Sym[]) {
  const n = new Map<Sym, number>();
  for (const s of strip) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
}
function strips(run: R.Run, tile: (sym: Sym, n: number, reel: number) => HTMLElement) {
  return run.strips.map((strip, reel) => {
    const box = document.createElement("div");
    box.append(`Reel ${reel + 1}`, ...counts(strip).map(([sym, n]) => tile(sym, n, reel)));
    return box;
  });
}
function button(label: (Node | string)[], cls: string, fn: () => void) {
  const b = document.createElement("button");
  b.className = cls;
  b.append(...label);
  b.addEventListener("click", fn);
  return b;
}

function renderWorkshop(run: R.Run) {
  const adding = chosen && chosen.reel === null ? chosen.sym : null;
  const removing = chosen && chosen.reel !== null ? { sym: chosen.sym, reel: chosen.reel } : null;
  text("shop-status", `Floor ${run.floor} cleared. Health ${run.hp} / ${R.MAX_HP}. ${run.gold} gold.`);
  $("offer").replaceChildren(...run.offer.map((sym) => {
    const about = document.createElement("small");
    about.textContent = SYMBOLS[sym].about;
    const b = button([icon(sym), SYMBOLS[sym].name, about], "tile", () => { play.tap(); chosen = { sym, reel: null }; render(); });
    b.setAttribute("aria-pressed", String(adding === sym));
    return b;
  }));
  text("shop-hint", adding ? `Which reel gets the ${SYMBOLS[adding].name}?` : run.picks ? `Pick a free symbol for your reels (${run.picks} left)` : "Tap a symbol on a reel to take it off");
  const reels = strips(run, (sym, n, reel) => {
    const b = button([icon(sym), `× ${n}`], "tile", () => { play.tap(); chosen = { sym, reel }; render(); });
    b.setAttribute("aria-label", `${SYMBOLS[sym].name}, ${n} on reel ${reel + 1}`);
    b.setAttribute("aria-pressed", String(removing?.sym === sym && removing.reel === reel));
    return b;
  });
  if (adding) reels.forEach((box, reel) => box.firstChild!.after(button(["Add here"], "add primary", () => {
    if (!R.draft(run, adding, reel)) return;
    play.line(1);
    chosen = null; save(); render();
  })));
  $("shop-reels").replaceChildren(...reels);
  $("shop-act").hidden = !removing;
  if (removing) {
    text("shop-act", `Take one ${SYMBOLS[removing.sym].name} off reel ${removing.reel + 1} for ${R.PRICE.purge} gold`);
    $<HTMLButtonElement>("shop-act").disabled = run.gold < R.PRICE.purge || run.strips[removing.reel].length <= R.MIN_STRIP;
  }
  text("shop-heal", `Heal ${R.HEAL_AMOUNT} for ${R.PRICE.heal} gold`);
  $<HTMLButtonElement>("shop-heal").disabled = run.gold < R.PRICE.heal || run.hp >= R.MAX_HP;
  text("shop-next", run.picks ? `Skip and go to floor ${run.floor + 1}` : `Go to floor ${run.floor + 1}`);
}

function renderEnd(run: R.Run) {
  const won = run.phase === "won";
  $<HTMLImageElement>("end-art").src = enemyArt[won ? "heart" : run.enemy.id];
  text("end-title", won ? "The vault is open" : "The vault keeps you");
  text("end-note", won ? `You banked ${run.gold} gold. You can stop here a winner, or see how deep it goes.` : `You reached floor ${run.floor} and banked ${run.gold} gold.`);
  $("deeper").hidden = !won;
  $("again").className = won ? "" : "primary";
}

// ---------- effects ----------

function float(label: string, big = false, top = "28%") {
  const el = Object.assign(document.createElement("div"), { className: `float ${big ? "big" : label.length > 8 ? "long" : ""}`, textContent: label });
  el.style.top = top;
  $("app").append(el);
  el.animate([{ transform: "translate(-50%, 0) scale(.6)" }, { transform: "translate(-50%, -14px) scale(1.12)", offset: 0.2 }, { transform: "translate(-50%, -60px) scale(1)", opacity: 0 }], { duration: 900, easing: "ease-out" }).onfinish = () => el.remove();
}
function knock(id: string, dy: number, scale: number) {
  if (!settings.calm) $(id).animate([{ transform: "none" }, { transform: `translateY(${dy}px) scale(${scale})`, filter: "brightness(1.7)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });
}

// ---------- actions ----------

/** Runs one action at a time, so fast tapping can never do two things at once. */
async function act(fn: (run: R.Run) => Promise<void> | void) {
  if (busy || !run || atTitle) return;
  busy = true;
  try {
    await fn(run);
  } finally {
    busy = false; hot = "";
    render();
  }
}

const spin = () => act(async (run) => {
  const moving = run.held.map((h) => !h);
  if (!R.spin(run)) return;
  save();
  play.pull();
  const last = moving.lastIndexOf(true);
  const t = tension(run.strips, run.stops, last);
  if (settings.calm) t.level = 0;
  render();
  const landed = machine.spin(run.stops, moving, t.level);
  if (t.level === 2) {
    // Wait until the other two reels have landed before saying anything.
    const first = 620 + (moving.filter(Boolean).length - 2) * 230;
    setTimeout(() => {
      if (!busy) return;
      hot = `Jackpot chance: ${Math.round(t.chance * 100)}%`;
      renderOutcome(run);
      play.tension(1.9);
    }, Math.max(0, first));
  }
  await landed;
  run.held = [false, false, false];
  save();
  celebrate(run);
});

function celebrate(run: R.Run) {
  const good = R.preview(run).lines.filter((l) => l.family !== "skull");
  if (!good.length) return;
  const jackpot = good.some((l) => l.family === "star");
  machine.celebrate(good.map((l) => l.line), jackpot ? 26 : 5 + good.length * 3);
  machine.jolt(jackpot ? 14 : 3 + good.length * 2);
  if (jackpot) { play.jackpot(); float("Jackpot!", true, "45%"); }
  else { play.line(good.length); if (good.length > 1) float(`${good.length} lines, bonus × ${good.length}`, false, "46%"); }
}

const hold = (reel: number) => { if (!busy && run && R.toggleHold(run, reel)) { play.tap(); save(); render(); } };

const nudge = (reel: number, by: 1 | -1) => act(async (run) => {
  if (!R.nudge(run, reel, by)) return;
  save();
  await machine.step(reel, run.stops[reel], by);
  celebrate(run);
});

const strike = () => act(async (run) => {
  const before = { ...run.enemy };
  const r = R.strike(run);
  if (!r) return;
  save();
  machine.lines = [];
  if (r.outcome.damage) {
    knock("foe-art", -10, 0.9);
    machine.burst($("foe-art"), 8 + Math.min(60, r.outcome.damage));
    play.hit(r.dealt);
    float(r.dealt ? String(r.dealt) : "Blocked", r.dealt >= 25);
    if (r.dealt >= 25) machine.jolt(9);
    bar("foe-bar", (before.hp - r.dealt) / before.maxHp);
    text("foe-hp", String(Math.max(0, before.hp - r.dealt)));
    await wait(420);
  }
  if (r.ambush === "won") { play.line(3); float("Doubled!", true); await wait(500); }
  if (r.enemy?.kind === "attack" || r.ambush === "lost") {
    knock("foe-art", 46, 1.18);
    await wait(110);
    if (r.taken) { play.hurt(); machine.jolt(5 + r.taken / 2); knock("me", 4, 1.03); float(`-${r.taken}`, false, "74%"); }
    else { play.block(); float("Blocked", false, "74%"); }
    await wait(380);
  } else if (r.enemy) {
    play.block();
    float(r.enemy.kind === "curse" ? "Hexed" : "Guard up");
    if (r.taken) float(`-${r.taken}`, false, "74%");
    await wait(420);
  }
  changed(run);
});

const bolt = () => act(async (run) => {
  const dealt = R.castBolt(run);
  if (dealt === false) return;
  save();
  play.bolt();
  knock("foe-art", -12, 0.88);
  machine.burst($("foe-art"), 50, ["#8f6bff", "#6ff2d0", "#ffffff"]);
  float(String(dealt), true);
  showFoeHp(run.enemy.hp, run.enemy.block);
  await wait(420);
  changed(run);
});

/** After anything that can end a fight: refresh the reels, keep records, play the right ending. */
function changed(run: R.Run) {
  machine.lines = [];
  machine.show(run.strips, run.stops);
  if (run.phase === "dead") play.lose();
  if (run.phase === "won") play.jackpot();
  if (run.floor > best.floor || (run.floor === best.floor && run.gold > best.gold)) set("best", (best = { floor: run.floor, gold: run.gold }));
}

function begin(next: R.Run) {
  run = next; atTitle = false; chosen = null;
  save(); render();
  machine.show(run.strips, run.stops);
}
const fresh = () => begin(R.newRun(crypto.getRandomValues(new Uint32Array(1))[0]));

/** The title's one flourish: the wheel turns and the door swings past you. */
async function openDoor(then: () => void) {
  if (busy) return;
  busy = true;
  play.pull();
  if (!settings.calm) {
    const o = { duration: 520, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" } as const;
    const moves = [document.querySelector("#door .wheel")!.animate([{ transform: "rotate(0)" }, { transform: "rotate(200deg)" }], o),
      $("title").animate([{ opacity: 1, transform: "none" }, { opacity: 1, transform: "none", offset: 0.55 }, { opacity: 0, transform: "scale(1.7)" }], o)];
    await wait(520);
    moves.forEach((m) => m.cancel());
  }
  busy = false;
  then();
}

on("start", () => openDoor(fresh));
on("continue", () => openDoor(() => begin(run!)));
on("again", fresh);
on("home", () => { if (run?.phase === "dead") run = null; atTitle = true; render(); });
on("quit", () => { if (busy) return; $<HTMLDialogElement>("settings").close(); atTitle = true; render(); });
on("lever", () => (busy ? machine.skip() : run?.phase === "spun" ? strike() : spin()));
on("respin", spin);
on("bolt", bolt);
on("bank", () => act((run) => { if (R.bank(run)) { save(); play.coin(); machine.burst($("reward"), 40, ["#ffd45e", "#d6a54a"], [0.5, 0.25]); changed(run); } }));
on("double", () => act((run) => { if (R.doubleDown(run)) { save(); play.hurt(); machine.jolt(8); changed(run); } }));
on("deeper", () => act((run) => { if (R.goDeeper(run)) save(); }));
on("shop-next", () => act((run) => { if (R.nextFloor(run)) { chosen = null; save(); changed(run); } }));
on("shop-heal", () => act((run) => { if (R.buyHeal(run)) { play.coin(); save(); } }));
on("shop-act", () => act((run) => { if (chosen?.reel != null && R.purge(run, chosen.reel, chosen.sym)) { play.coin(); chosen = null; save(); } }));
all("[data-nudge]").forEach((b) => b.addEventListener("click", () => { const [r, by] = b.dataset.nudge!.split(",").map(Number); nudge(r, by as 1 | -1); }));

// Reels: tap to hold, or flick up and down to nudge.
all("[data-hold]").forEach((b, reel) => {
  let y = 0, flicked = false;
  b.addEventListener("pointerdown", (e) => { y = e.clientY; flicked = false; });
  b.addEventListener("pointerup", (e) => {
    const dy = e.clientY - y;
    if (Math.abs(dy) > 24) { flicked = true; nudge(reel, dy > 0 ? -1 : 1); }
  });
  b.addEventListener("click", () => (flicked ? (flicked = false) : hold(reel)));
});

all("[data-open]").forEach((b) => b.addEventListener("click", () => {
  document.querySelector<HTMLDialogElement>("dialog[open]")?.close();
  play.tap();
  if (b.dataset.open === "odds" && run) {
    $("odds-reels").replaceChildren(...strips(run, (sym, n, reel) => {
      const t = Object.assign(document.createElement("span"), { className: "tile" });
      t.append(icon(sym), `${n} in ${run!.strips[reel].length}`);
      t.setAttribute("aria-label", `${SYMBOLS[sym].name}: ${n} in ${run!.strips[reel].length}`);
      t.setAttribute("role", "img");
      return t;
    }));
  }
  const d = $<HTMLDialogElement>(b.dataset.open!);
  d.showModal();
  d.scrollTop = 0; // focus lands on Close, which would otherwise scroll past the content
}));
$("odds-list").replaceChildren(...(Object.keys(SYMBOLS) as Sym[]).flatMap((sym) => {
  const dt = document.createElement("dt"), dd = document.createElement("dd"), b = document.createElement("b");
  dt.append(icon(sym));
  b.textContent = SYMBOLS[sym].name;
  dd.append(b, `. ${SYMBOLS[sym].about}`);
  return [dt, dd];
}));
all("[data-sym]").forEach((i) => ((i as HTMLImageElement).src = symArt[i.dataset.sym as Sym]));

function applySettings() {
  feel.sound = settings.sound; feel.buzz = settings.buzz; machine.calm = settings.calm;
  document.body.classList.toggle("calm", settings.calm);
}
for (const key of ["sound", "buzz", "calm"] as const)
  $<HTMLInputElement>(`set-${key}`).addEventListener("change", (e) => {
    settings[key] = (e.target as HTMLInputElement).checked;
    applySettings(); wakeAudio(); set("settings", settings);
  });
addEventListener("pointerdown", wakeAudio, { capture: true });

async function boot() {
  const [saved, oldBest, oldSettings] = await Promise.all([get("run"), get<typeof best>("best"), get<typeof settings>("settings")]);
  if (R.isRun(saved)) run = saved;
  best = oldBest ?? best;
  Object.assign(settings, oldSettings);
  for (const key of ["sound", "buzz", "calm"] as const) $<HTMLInputElement>(`set-${key}`).checked = settings[key];
  applySettings();
  render();
  await machine.load();
  askToPersist();
}
boot();
if (new URLSearchParams(location.search).has("test")) Object.assign(window, { __vault: { get run() { return run; }, get busy() { return busy; }, begin } });
if (import.meta.env.PROD) navigator.serviceWorker?.register("./sw.js").catch(() => undefined);
