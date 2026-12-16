import { COMPANIONS, COMPANION_BY_ID, RARITY_ORDER } from "../data/companions";
import { BIOMES, BIOME_ORDER, ITEMS, ITEM_ORDER, RARITY_COLORS, STATIONS, STATION_MAX, STATION_ORDER, stationUpgradeCost } from "../data/world";
import { HERO_SKILL, type GameSim, type SimEvent } from "../sim/GameSim";
import { companionRate, slotsFor } from "../sim/idle";
import { bondToNext, masteryToNext, xpToNext } from "../sim/progression";
import { biomeAt, heightAt, WATER_LEVEL } from "../sim/terrain";
import type { BiomeId, CompanionDef, ItemId, StationId } from "../sim/types";
import { portrait } from "../render/Portraits";
import { sfx } from "../audio/Sfx";
import type { Settings } from "./settings";
import awayHtml from "./screens/away.html?raw";
import hudHtml from "./screens/hud.html?raw";
import menuHtml from "./screens/menu.html?raw";
import pulseHtml from "./screens/pulse.html?raw";
import rotateHtml from "./screens/rotate.html?raw";
import shrineHtml from "./screens/shrine.html?raw";
import titleHtml from "./screens/title.html?raw";

// The interface around the 3D view: HUD, menus, shrine, Tactical Pulse and the welcome-back
// screen. Layout lives in the .html files next to this; this file only fills in live data.

type Tab = "party" | "book" | "home" | "bag" | "settings";

export interface UIHooks {
  newGame(): void;
  continueGame(): void;
  settingsChanged(s: Settings): void;
  exportSave(): void;
  importSave(file: File): void;
  resetGame(): void;
  project(x: number, y: number, z: number): { x: number; y: number; on: boolean };
  camMode(): string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const nameOf = (id: string) => (id === "hero" ? "Explorer" : COMPANION_BY_ID[id]?.name ?? id);
const fmt = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n)));

interface Num {
  el: HTMLElement;
  x: number;
  y: number;
  z: number;
  t: number;
}

export class UI {
  sim!: GameSim;
  settings!: Settings;
  open: "none" | "menu" | "shrine" | "pulse" | "away" | "title" = "title";
  private root: HTMLElement;
  private $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  private tab: Tab = "party";
  private bookSel = "";
  private shrineBiome: BiomeId = "verdant";
  private shrineSel = "";
  private nums: Num[] = [];
  private mapBase: HTMLCanvasElement | null = null;
  private mapT = 0;
  private biomeT = 0;
  private partyKey = "";
  private pickFor: StationId | null = null;

  constructor(private hooks: UIHooks) {
    this.root = document.getElementById("ui")!;
    this.root.innerHTML = hudHtml + menuHtml + shrineHtml + pulseHtml + awayHtml + titleHtml + rotateHtml;
    this.$("menu-close").onclick = () => this.close();
    this.$("shrine-close").onclick = () => this.close();
    this.$("pulse-go").onclick = () => {
      this.sim.resolvePulse();
      this.close();
    };
    this.$("away-ok").onclick = () => this.close();
    this.$("title-new").onclick = () => this.hooks.newGame();
    this.$("title-continue").onclick = () => this.hooks.continueGame();
    this.root.querySelectorAll<HTMLButtonElement>(".tab").forEach((b) => (b.onclick = () => this.showTab(b.dataset.tab as Tab)));
    this.root.querySelectorAll(".panel-screen").forEach((s) =>
      s.addEventListener("pointerdown", (e) => {
        if (e.target === s && this.open !== "away") this.close();
      }),
    );
  }

  get blocking(): boolean {
    return this.open !== "none";
  }

  // ------------------------------------------------------------------ screens

  showTitle(hasSave: boolean) {
    this.open = "title";
    this.$("title").hidden = false;
    this.$("hud").hidden = true;
    this.$("title-continue").hidden = !hasSave;
    const touch = matchMedia("(pointer: coarse)").matches;
    this.$("title-hint").textContent = touch
      ? "Left thumb moves, drag on the right to look, pinch to zoom."
      : "WASD to move, drag to look, F or click to attack, Q skill, Shift roll, E use, R pulse, V camera, M menu.";
  }

  hideTitle() {
    this.$("title").hidden = true;
    this.$("hud").hidden = false;
    this.open = "none";
  }

  close() {
    for (const id of ["menu", "shrine", "pulse", "away"]) this.$(id).hidden = true;
    this.open = "none";
    this.pickFor = null;
  }

  toggleMenu(tab?: Tab) {
    if (this.open === "menu" && (!tab || tab === this.tab)) return this.close();
    if (this.open === "pulse" || this.open === "title") return;
    this.close();
    this.open = "menu";
    this.$("menu").hidden = false;
    this.showTab(tab ?? this.tab);
  }

  private showTab(t: Tab) {
    this.tab = t;
    this.pickFor = null;
    this.root.querySelectorAll<HTMLButtonElement>(".tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
    this.renderTab();
  }

  private renderTab() {
    const body = this.$("menu-body");
    switch (this.tab) {
      case "party":
        body.innerHTML = this.partyTab();
        break;
      case "book":
        body.innerHTML = this.bookTab();
        break;
      case "home":
        body.innerHTML = this.homeTab();
        break;
      case "bag":
        body.innerHTML = this.bagTab();
        break;
      case "settings":
        body.innerHTML = this.settingsTab();
        this.bindSettings(body);
        return;
    }
    body.querySelectorAll<HTMLElement>("[data-do]").forEach((el) => (el.onclick = () => this.doAction(el.dataset.do!, el.dataset.arg ?? "")));
  }

  private doAction(what: string, arg: string) {
    sfx.ui();
    const sim = this.sim;
    let err: string | null = null;
    switch (what) {
      case "book":
        this.bookSel = arg;
        break;
      case "to-party":
        err = sim.assign(arg, "party");
        break;
      case "rest":
        err = sim.assign(arg, null);
        break;
      case "pick":
        this.pickFor = this.pickFor === arg ? null : (arg as StationId);
        this.renderTab();
        return;
      case "assign": {
        const [cid, st] = arg.split("|");
        err = sim.assign(cid, st as StationId);
        this.pickFor = null;
        break;
      }
      case "upgrade":
        err = sim.upgradeStation(arg as StationId);
        if (!err) sfx.levelup();
        break;
    }
    if (err) {
      sfx.denied();
      this.toast(err);
    }
    this.renderTab();
  }

  private partyTab(): string {
    const sim = this.sim;
    const s = sim.save;
    const owned = Object.keys(s.owned);
    const where = (cid: string) => {
      if (s.party.includes(cid)) return "In party";
      for (const id of STATION_ORDER) if (s.stations[id].assigned.includes(cid)) return `At ${STATIONS[id].name}`;
      return "Resting";
    };
    const card = (cid: string) => {
      const d = COMPANION_BY_ID[cid];
      const o = s.owned[cid];
      const inParty = s.party.includes(cid);
      return `<div class="card" style="cursor:default">
        <img src="${portrait(cid)}" alt="">
        <div>
          <div class="card-name">${esc(d.name)} <span class="card-meta">Lv ${o.level}</span></div>
          <div class="card-meta"><span class="rarity" style="color:${RARITY_COLORS[d.rarity]}">${d.rarity}</span> ${d.element} ${d.role}</div>
          <div class="card-meta">${where(cid)}</div>
          <div style="margin-top:6px;display:flex;gap:6px">
            ${inParty ? `<button class="btn btn-small" data-do="rest" data-arg="${cid}">Rest</button>` : `<button class="btn btn-small" data-do="to-party" data-arg="${cid}">Join party</button>`}
            <button class="btn btn-small" data-do="book" data-arg="${cid}">Details</button>
          </div>
        </div>
      </div>`;
    };
    const hero = s.hero;
    return `<h3 class="section-title">Explorer</h3>
      <p class="progress-line">Level ${hero.level}, ${fmt(hero.xp)} / ${fmt(xpToNext(hero.level))} XP. ${s.party.length}/3 companions travelling with you.</p>
      <h3 class="section-title">Your companions (${owned.length})</h3>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">${owned.map(card).join("")}</div>
      ${this.bookSel && s.owned[this.bookSel] ? this.companionDetail(COMPANION_BY_ID[this.bookSel]) : ""}`;
  }

  private companionDetail(d: CompanionDef): string {
    const o = this.sim.save.owned[d.id];
    const skill = d.active;
    return `<article style="margin-top:16px;border-top:1px solid var(--line);padding-top:14px">
      <div class="detail-head">
        <img src="${portrait(d.id)}" alt="">
        <div>
          <h3>${esc(d.name)}</h3>
          <div class="card-meta">No. ${d.num} <span class="rarity" style="color:${RARITY_COLORS[d.rarity]}">${d.rarity}</span> ${d.element} ${d.role}, from ${BIOMES[d.habitat].name}</div>
          ${d.personality ? `<p style="margin:6px 0 0">${esc(d.personality)}</p>` : ""}
        </div>
      </div>
      <dl class="kv">
        <dt>Skill</dt><dd><b>${esc(d.signature)}</b>${skill ? `: ${esc(skill.desc)} (${skill.cooldown} s)` : ""}</dd>
        ${d.passive ? `<dt>Passive</dt><dd><b>${esc(d.passive.name)}</b>: ${esc(d.passive.desc)}</dd>` : ""}
        ${d.idle ? `<dt>Best job</dt><dd>${STATIONS[d.idle.station].name} (+${Math.round(d.idle.bonus * 100)}%)</dd>` : ""}
        ${o ? `<dt>Level</dt><dd>${o.level} (${fmt(o.xp)} / ${fmt(xpToNext(o.level))} XP)</dd>
        <dt>Bond</dt><dd>${o.bond} / 5 ${o.bond < 5 ? `(${Math.floor(o.bondXp)} / ${bondToNext(o.bond)} s together)` : ""}</dd>
        <dt>Mastery</dt><dd>${o.mastery} / 5 ${o.mastery < 5 ? `(${o.masteryXp} / ${masteryToNext(o.mastery)} skill uses)` : ""}</dd>` : ""}
      </dl>
      ${d.lines && o ? `<p class="muted">"${esc(d.lines[o.level % d.lines.length])}"</p>` : ""}
    </article>`;
  }

  private bookTab(): string {
    const s = this.sim.save;
    const ownedN = Object.keys(s.owned).length;
    const groups = RARITY_ORDER.map((r) => {
      const list = COMPANIONS.filter((c) => c.rarity === r);
      return `<h3 class="section-title"><span class="rarity" style="color:${RARITY_COLORS[r]}">${r}</span> <span class="muted">${list.filter((c) => s.owned[c.id]).length} / ${list.length}</span></h3>
        <div class="grid">${list
          .map((c) => {
            const owned = !!s.owned[c.id];
            const seen = owned || c.status === "playable";
            return `<button class="card ${owned ? "" : "is-locked"} ${this.bookSel === c.id ? "is-selected" : ""}" data-do="book" data-arg="${c.id}">
              <img src="${portrait(c.id, !seen)}" alt="" loading="lazy">
              <span><span class="card-name">${seen ? esc(c.name) : "Unknown"}</span><br><span class="card-meta">No. ${c.num} ${seen ? c.element : BIOMES[c.habitat].name}</span></span>
            </button>`;
          })
          .join("")}</div>`;
    }).join("");
    const sel = this.bookSel ? COMPANION_BY_ID[this.bookSel] : null;
    let detail = "";
    if (sel) {
      if (sel.status === "playable" || s.owned[sel.id]) detail = this.companionDetail(sel);
      else
        detail = `<article style="margin-top:16px;border-top:1px solid var(--line);padding-top:14px"><div class="detail-head"><img src="${portrait(sel.id, true)}" alt=""><div><h3>No. ${sel.num}: not yet awakened</h3>
          <div class="card-meta"><span class="rarity" style="color:${RARITY_COLORS[sel.rarity]}">${sel.rarity}</span>, sleeping somewhere in ${BIOMES[sel.habitat].name}.</div>
          <p class="muted">This companion wakes up in a later update.</p></div></div></article>`;
    }
    return `<p class="progress-line">${ownedN} of 100 companions found. ${COMPANIONS.filter((c) => c.status === "playable").length} can be summoned today; the rest wake up in later updates.</p>${detail}${groups}`;
  }

  private homeTab(): string {
    const sim = this.sim;
    const s = sim.save;
    const free = Object.keys(s.owned).filter((cid) => !s.party.includes(cid) && !STATION_ORDER.some((id) => s.stations[id].assigned.includes(cid)));
    const stations = STATION_ORDER.map((id) => {
      const st = s.stations[id];
      const def = STATIONS[id];
      const out = Object.entries(def.output)
        .map(([k, v]) => `${k === "xp" ? "XP" : ITEMS[k as ItemId].name} ${Math.round(v * st.assigned.reduce((a, cid) => a + companionRate(id, cid, st.level), 0))}/h`)
        .join(", ");
      const cost = st.level < STATION_MAX ? stationUpgradeCost(st.level + 1) : null;
      const slots = slotsFor(st.level);
      const filled = st.assigned
        .map((cid) => `<button class="slot" data-do="rest" data-arg="${cid}" title="Send to rest"><img src="${portrait(cid)}" alt="">${esc(nameOf(cid))} <span class="muted">x${companionRate(id, cid, st.level).toFixed(2)}</span></button>`)
        .join("");
      const empty = slots - st.assigned.length > 0 ? `<button class="slot slot-empty" data-do="pick" data-arg="${id}">+ Assign (${slots - st.assigned.length} free)</button>` : "";
      const picker =
        this.pickFor === id
          ? `<div class="picker">${
              free.length
                ? free.map((cid) => `<button class="slot" data-do="assign" data-arg="${cid}|${id}"><img src="${portrait(cid)}" alt="">${esc(nameOf(cid))} <span class="muted">x${companionRate(id, cid, st.level).toFixed(2)}</span></button>`).join("")
                : `<span class="muted">Everyone is busy. Take someone out of the party in the Party tab first.</span>`
            }</div>`
          : "";
      return `<div class="station">
        <div class="station-head"><h4>${def.name} <span class="muted">Lv ${st.level}</span></h4><span class="card-meta">${out || "Idle"}</span></div>
        <div class="card-meta">${def.desc} Likes ${def.likes.join(" and ")} companions.</div>
        <div class="slots">${filled}${empty}</div>${picker}
        ${cost ? `<button class="btn btn-small" data-do="upgrade" data-arg="${id}">Upgrade: ${Object.entries(cost).map(([k, v]) => `${v} ${ITEMS[k as ItemId].name}`).join(", ")}</button>` : `<span class="muted">Top level</span>`}
      </div>`;
    }).join("");
    return `<p class="progress-line">Companions at a station keep working while you play and while you are away (up to 6 hours). Tap a working companion to send them to rest.</p>${stations}`;
  }

  private bagTab(): string {
    const s = this.sim.save;
    const items = ITEM_ORDER.map((k) => `<li class="chip"><span style="color:${ITEMS[k].color}">${ITEMS[k].name}</span> <b>${fmt(s.inventory[k])}</b></li>`).join("");
    const biomes = BIOME_ORDER.map((b) => {
      const open = this.sim.isOpen(b);
      return `<li class="chip ${open ? "" : "is-short"}">${BIOMES[b].name}: ${open ? "open" : `opens with ${BIOMES[b].unlockOwned} companions`}</li>`;
    }).join("");
    const lore = s.loreFound.length;
    const hours = (s.playSeconds / 3600).toFixed(1);
    return `<h3 class="section-title">Materials</h3><ul class="chip-list">${items}</ul>
      <h3 class="section-title">The Vale</h3><ul class="chip-list">${biomes}</ul>
      <p class="progress-line">Shrines found ${s.shrinesFound.length} / 4. Lore stones read ${lore} / ${this.sim.world.lore.length}. Rift creatures calmed ${Object.values(s.defeats).reduce((a, b) => a + b, 0)}. Time played ${hours} h.</p>`;
  }

  private settingsTab(): string {
    const st = this.settings;
    const toggle = (key: keyof Settings, label: string, help: string) =>
      `<div class="setting"><label for="set-${key}">${label}<small>${help}</small></label><input type="checkbox" id="set-${key}" data-key="${key}" ${st[key] ? "checked" : ""}></div>`;
    return `
      <div class="setting"><label for="set-pixel">Pixel size<small>Bigger pixels also run faster on older phones.</small></label>
        <select id="set-pixel" data-key="pixel">${(["chunky", "classic", "fine"] as const).map((p) => `<option value="${p}" ${st.pixel === p ? "selected" : ""}>${p[0].toUpperCase() + p.slice(1)}</option>`).join("")}</select></div>
      <div class="setting"><label for="set-sensitivity">Look speed<small>How fast dragging turns the camera.</small></label><input type="range" id="set-sensitivity" data-key="sensitivity" min="0.3" max="2.5" step="0.1" value="${st.sensitivity}"></div>
      <div class="setting"><label for="set-textScale">Text size</label><input type="range" id="set-textScale" data-key="textScale" min="0.85" max="1.5" step="0.05" value="${st.textScale}"></div>
      <div class="setting"><label for="set-volume">Sound volume</label><input type="range" id="set-volume" data-key="volume" min="0" max="1" step="0.05" value="${st.volume}"></div>
      ${toggle("invertY", "Invert look up and down", "Drag up to look down.")}
      ${toggle("autoFollow", "Camera follows you", "Swings behind you while you run.")}
      ${toggle("autoSkills", "Companions use skills by themselves", "Turn off to fire every skill yourself.")}
      ${toggle("reducedMotion", "Reduce motion", "No camera shake, slow motion or sliding transitions.")}
      ${toggle("highContrast", "High contrast menus", "Darker panels and brighter text.")}
      ${toggle("haptics", "Vibration", "Short buzz on button presses (Android).")}
      ${toggle("showButtons", "Show touch buttons with a mouse", "For touch laptops.")}
      <h3 class="section-title">Your save</h3>
      <p class="progress-line">Your game saves on this device by itself. Export a copy to move it to another device.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-small" id="set-export">Export save</button>
        <label class="btn btn-small" for="set-import" style="display:inline-block">Import save</label>
        <input type="file" id="set-import" accept="application/json,.json" hidden>
        <button class="btn btn-small" id="set-reset">Start over</button>
      </div>
      <h3 class="section-title">Controls</h3>
      <p class="progress-line">Touch: left thumb moves, drag on the right looks, pinch zooms (pinch all the way in for first person).<br>
      Keyboard: WASD move, drag mouse to look, wheel zoom, F or click attack, Q skill, Shift roll, Space jump, E use, R pulse, V camera, 1 to 4 switch, M menu, B companions.<br>
      Controller: left stick move, right stick look, X attack, Y skill, B roll, A jump, LB use, RB pulse, D-pad switch.</p>`;
  }

  private bindSettings(body: HTMLElement) {
    body.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-key]").forEach((el) => {
      el.onchange = el.oninput = () => {
        const k = el.dataset.key as keyof Settings;
        const v = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked : el instanceof HTMLInputElement && el.type === "range" ? Number(el.value) : el.value;
        (this.settings as unknown as Record<string, unknown>)[k] = v;
        this.hooks.settingsChanged(this.settings);
      };
    });
    this.$("set-export").onclick = () => this.hooks.exportSave();
    this.$<HTMLInputElement>("set-import").onchange = (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (f) this.hooks.importSave(f);
    };
    let armed = false;
    this.$("set-reset").onclick = (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      if (!armed) {
        armed = true;
        b.textContent = "Tap again to erase everything";
        return;
      }
      this.hooks.resetGame();
    };
  }

  // ------------------------------------------------------------------ shrine

  openShrine(id: string) {
    const shrine = this.sim.world.shrines.find((s) => s.id === id);
    if (!shrine) return;
    this.close();
    this.open = "shrine";
    this.shrineBiome = shrine.biome;
    this.$("shrine").hidden = false;
    this.$("shrine-title").textContent = `${BIOMES[shrine.biome].name} Shrine`;
    const list = COMPANIONS.filter((c) => c.habitat === shrine.biome);
    this.shrineSel = list.find((c) => c.status === "playable" && !this.sim.save.owned[c.id])?.id ?? list[0].id;
    this.renderShrine();
  }

  private renderShrine() {
    const s = this.sim.save;
    const list = COMPANIONS.filter((c) => c.habitat === this.shrineBiome).sort((a, b) => (a.status === b.status ? a.num - b.num : a.status === "playable" ? -1 : 1));
    this.$("shrine-list").innerHTML = list
      .map((c) => {
        const awake = c.status === "playable";
        const owned = !!s.owned[c.id];
        const state = owned ? "With you" : awake ? (this.sim.summonCheck(c.id).ok ? "Ready to summon" : "Awake") : "Asleep";
        return `<li><button class="card ${awake ? "" : "is-locked"} ${this.shrineSel === c.id ? "is-selected" : ""}" data-pick="${c.id}">
          <img src="${portrait(c.id, !awake && !owned)}" alt=""><span><span class="card-name">${awake || owned ? esc(c.name) : "Unknown"}</span><br>
          <span class="card-meta"><span class="rarity" style="color:${RARITY_COLORS[c.rarity]}">${c.rarity}</span> ${state}</span></span></button></li>`;
      })
      .join("");
    this.$("shrine-list").querySelectorAll<HTMLElement>("[data-pick]").forEach((b) => (b.onclick = () => ((this.shrineSel = b.dataset.pick!), sfx.ui(), this.renderShrine())));

    const c = COMPANION_BY_ID[this.shrineSel];
    const check = this.sim.summonCheck(c.id);
    const detail = this.$("shrine-detail");
    if (c.status !== "playable") {
      detail.innerHTML = `<div class="detail-head"><img src="${portrait(c.id, true)}" alt=""><div><h3>Asleep</h3><div class="card-meta"><span class="rarity" style="color:${RARITY_COLORS[c.rarity]}">${c.rarity}</span> companion No. ${c.num}</div></div></div>
        <p class="muted">The shrine hums, but this one is still asleep. It wakes in a later update.</p>`;
      return;
    }
    const owned = !!s.owned[c.id];
    detail.innerHTML = `<div class="detail-head"><img src="${portrait(c.id)}" alt=""><div><h3>${esc(c.name)}</h3>
        <div class="card-meta"><span class="rarity" style="color:${RARITY_COLORS[c.rarity]}">${c.rarity}</span> ${c.element} ${c.role}</div>
        <p style="margin:6px 0 0">${esc(c.personality ?? "")}</p></div></div>
      <dl class="kv"><dt>Skill</dt><dd><b>${esc(c.signature)}</b>: ${esc(c.active?.desc ?? "")}</dd>
      <dt>Passive</dt><dd><b>${esc(c.passive?.name ?? "")}</b>: ${esc(c.passive?.desc ?? "")}</dd></dl>
      ${owned ? `<p class="muted">Already travelling with you.</p>` : `
        ${check.reqs.length ? `<h4 class="section-title">Conditions</h4><ul class="reqs">${check.reqs.map((r) => `<li class="${r.met ? "ok" : ""}">${r.met ? "Done" : `${Math.min(r.have, r.need)} / ${r.need}`}: ${esc(r.text)}</li>`).join("")}</ul>` : ""}
        <h4 class="section-title">Offering</h4>
        <ul class="chip-list">${check.costs.map((k) => `<li class="chip ${k.have >= k.need ? "" : "is-short"}">${ITEMS[k.item].name} <b>${fmt(k.have)} / ${k.need}</b></li>`).join("")}</ul>
        <button class="btn btn-primary" id="shrine-summon" ${check.ok ? "" : "disabled"}>Summon ${esc(c.name)}</button>
        ${check.ok ? "" : `<p class="muted">${esc(check.reason ?? "")}</p>`}`}`;
    const btn = document.getElementById("shrine-summon");
    if (btn)
      btn.onclick = () => {
        if (this.sim.trySummon(c.id)) this.renderShrine();
      };
  }

  // ------------------------------------------------------------------ pulse

  openPulse() {
    this.close();
    this.open = "pulse";
    this.$("pulse").hidden = false;
    this.renderPulse();
  }

  private renderPulse() {
    const sim = this.sim;
    const box = this.$("pulse-party");
    box.innerHTML = sim.party
      .map((p) => {
        const ab = p.kind === "hero" ? HERO_SKILL : COMPANION_BY_ID[p.cid].active!;
        const order = sim.pulseQueue.indexOf(p.id);
        return `<button class="pulse-pick ${order >= 0 ? "is-picked" : ""}" data-id="${p.id}" ${p.down ? "disabled" : ""}>
          <span class="pulse-order">${order >= 0 ? order + 1 : ""}</span><img src="${portrait(p.cid)}" alt=""><b>${esc(ab.name)}</b><span class="muted">${esc(nameOf(p.cid))}</span></button>`;
      })
      .join("");
    box.querySelectorAll<HTMLElement>("[data-id]").forEach(
      (b) =>
        (b.onclick = () => {
          sim.togglePulseQueue(Number(b.dataset.id));
          sfx.ui();
          this.renderPulse();
        }),
    );
  }

  private updatePulseLabels() {
    const box = this.$("pulse-labels");
    const html: string[] = [];
    for (const e of this.sim.engaged()) {
      const p = this.hooks.project(e.x, e.y + e.size * 2 + 1.2, e.z);
      if (!p.on) continue;
      const what = e.intent ? `${e.intent.label} in ${e.intent.t.toFixed(1)} s` : e.state === "chase" ? "Closing in" : "Recovering";
      html.push(`<div class="intent-label" style="left:${p.x}px;top:${p.y}px">${what}</div>`);
    }
    box.innerHTML = html.join("");
  }

  // ------------------------------------------------------------------ away

  showAway(seconds: number, items: Record<string, number>, levels: string[]) {
    this.close();
    this.open = "away";
    this.$("away").hidden = false;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    this.$("away-time").textContent = `You were gone ${h ? `${h} h ` : ""}${m} min. Your companions kept busy.`;
    const list = Object.entries(items).filter(([, v]) => v > 0);
    this.$("away-items").innerHTML = list.length
      ? list.map(([k, v]) => `<li class="chip"><span style="color:${ITEMS[k as ItemId]?.color ?? "inherit"}">${ITEMS[k as ItemId]?.name ?? k}</span> <b>+${fmt(v)}</b></li>`).join("")
      : `<li class="chip">Nobody was working. Assign companions at Hearthstead.</li>`;
    this.$("away-note").textContent = levels.length ? `${levels.map(nameOf).join(", ")} levelled up while training.` : seconds >= 6 * 3600 ? "Rewards stop counting after 6 hours away." : "";
  }

  // ------------------------------------------------------------------ HUD

  toast(text: string) {
    const box = this.$("hud-toasts");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = text;
    box.prepend(el);
    while (box.children.length > 3) box.lastElementChild!.remove();
    setTimeout(() => el.remove(), 2600);
  }

  private number(x: number, y: number, z: number, text: string, cls: string) {
    const el = document.createElement("div");
    el.className = `num ${cls}`;
    el.textContent = text;
    this.$("hud-numbers").appendChild(el);
    this.nums.push({ el, x: x + (Math.random() - 0.5) * 0.6, y, z, t: 0 });
    if (this.nums.length > 40) this.nums.shift()!.el.remove();
  }

  handle(events: SimEvent[]) {
    for (const e of events) {
      switch (e.type) {
        case "hit":
          this.number(e.x, e.y, e.z, String(e.amount), e.onEnemy ? "" : "ally");
          (e.onEnemy ? sfx.hit : sfx.hurt)();
          break;
        case "dodged":
          this.number(e.x, e.y, e.z, "Dodged", "miss");
          break;
        case "heal":
          this.number(e.x, e.y, e.z, `+${e.amount}`, "heal");
          break;
        case "swing":
          sfx.swing();
          break;
        case "skill":
          sfx.skill();
          break;
        case "defeat":
          sfx.defeat();
          break;
        case "gain":
          sfx.gain();
          this.toast(`+${e.amount} ${ITEMS[e.item].name}`);
          break;
        case "levelup":
          sfx.levelup();
          this.toast(`${nameOf(e.who)} reached level ${e.level}`);
          break;
        case "bond":
          this.toast(`${nameOf(e.who)} trusts you more (bond ${e.bond})`);
          break;
        case "mastery":
          this.toast(`${nameOf(e.who)} mastered their skill a little more (${e.mastery})`);
          break;
        case "shrine":
          sfx.summon();
          this.toast("You found a Resonance Shrine. Press Use near it to summon.");
          break;
        case "lore":
          this.toast("You read an old lore stone.");
          break;
        case "blocked": {
          const b = BIOMES[e.biome];
          this.toast(`A rift barrier blocks ${b.name}. It opens when ${b.unlockOwned} companions travel with you.`);
          break;
        }
        case "biome":
          this.showBiome(e.biome);
          break;
        case "wipe":
          this.toast("Your party was overwhelmed and returned to Hearthstead.");
          break;
        case "summon":
          sfx.summon();
          this.toast(`${nameOf(e.id)} joined you!`);
          this.bookSel = e.id;
          break;
        case "pulse-ready":
          sfx.pulse();
          break;
        case "down":
          this.toast(`${nameOf(this.sim.actors.find((a) => a.id === e.actor)?.cid ?? "")} is down. They get back up after the fight.`);
          break;
        case "toast":
          this.toast(e.text);
          break;
      }
    }
  }

  showBiome(b: BiomeId) {
    const el = this.$("hud-biome");
    el.textContent = BIOMES[b].name;
    el.classList.add("is-on");
    this.biomeT = 3;
  }

  // The HUD is refreshed every frame; only touching the page when a value really changed keeps the
  // browser from redoing styles and layout 60 times a second.
  private written = new WeakMap<HTMLElement, Record<string, string>>();
  private put(el: HTMLElement, key: "text" | "width" | "transform", value: string) {
    let w = this.written.get(el);
    if (!w) this.written.set(el, (w = {}));
    if (w[key] === value) return;
    w[key] = value;
    if (key === "text") el.textContent = value;
    else el.style[key] = value;
  }

  update(dt: number) {
    if (this.open === "title") return;
    const sim = this.sim;
    // floating numbers
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.t += dt;
      const p = this.hooks.project(n.x, n.y + n.t * 1.4, n.z);
      // transform (not left/top) moves the number without making the browser re-lay out the page.
      n.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
      n.el.style.opacity = String(Math.max(0, 1 - n.t / 0.9));
      n.el.style.display = p.on ? "" : "none";
      if (n.t > 0.9) {
        n.el.remove();
        this.nums.splice(i, 1);
      }
    }
    if (this.biomeT > 0) {
      this.biomeT -= dt;
      if (this.biomeT <= 0) this.$("hud-biome").classList.remove("is-on");
    }

    // party cards
    const key = sim.party.map((p) => p.cid).join(",");
    const box = this.$("hud-party");
    if (key !== this.partyKey) {
      this.partyKey = key;
      box.innerHTML = sim.party
        .map((p, i) => `<button class="pcard" data-i="${i}" aria-label="Play as ${esc(nameOf(p.cid))}"><img src="${portrait(p.cid)}" alt=""><span class="pcard-key">${i + 1}</span><div class="bar"><i></i></div></button>`)
        .join("");
      box.querySelectorAll<HTMLElement>(".pcard").forEach((el) =>
        el.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          sim.switchTo(Number(el.dataset.i));
        }),
      );
    }
    sim.party.forEach((p, i) => {
      const el = box.children[i] as HTMLElement | undefined;
      if (!el) return;
      el.classList.toggle("is-active", i === sim.save.active);
      el.classList.toggle("is-down", p.down);
      const frac = Math.max(0, p.hp / p.maxHp);
      const bar = el.querySelector(".bar") as HTMLElement;
      this.put(bar.firstElementChild as HTMLElement, "width", `${Math.round(frac * 100)}%`);
      bar.classList.toggle("low", frac < 0.35);
    });

    // pulse meter and buttons
    this.put(this.$("hud-pulse"), "width", `${Math.round(sim.pulse)}%`);
    this.$("btn-pulse").hidden = !sim.canPulse();
    const a = sim.active;
    const ab = a.kind === "hero" ? HERO_SKILL : COMPANION_BY_ID[a.cid]?.active;
    this.put(this.$("skill-name"), "text", ab?.name ?? "Skill");
    this.put(this.$("skill-cd"), "transform", `scaleY(${a.skillMax ? (a.skillCd / a.skillMax).toFixed(2) : 0})`);
    this.put(this.$("btn-cam"), "text", this.hooks.camMode() === "first" ? "1st" : "3rd");

    const it = sim.nearestInteractable();
    const prompt = this.$("hud-prompt");
    const use = this.$("btn-use");
    if (it && !sim.gather) {
      prompt.hidden = false;
      this.put(prompt, "text", it.kind === "node" ? it.label.replace(/^Gather (.*)$/, (_, k) => `Gather ${ITEMS[k as ItemId]?.name ?? k}`) : it.label);
      use.hidden = false;
      this.put(use, "text", it.kind === "node" ? "Gather" : "Open");
    } else {
      prompt.hidden = true;
      use.hidden = true;
    }
    const gb = this.$("gather-bar");
    gb.hidden = !sim.gather;
    if (sim.gather) this.$("gather-fill").style.width = `${Math.min(100, (sim.gather.t / 0.8) * 100)}%`;

    if (this.open === "pulse") this.updatePulseLabels();

    this.mapT -= dt;
    if (this.mapT <= 0) {
      this.mapT = 0.2;
      this.drawMap();
    }
  }

  // ------------------------------------------------------------------ map

  private buildMapBase(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = c.height = 120;
    const g = c.getContext("2d")!;
    const img = g.createImageData(120, 120);
    const col: Record<BiomeId, [number, number, number]> = { verdant: [92, 140, 70], dunes: [214, 178, 110], mycelium: [88, 74, 118], skyshard: [186, 200, 214] };
    for (let y = 0; y < 120; y++)
      for (let x = 0; x < 120; x++) {
        const wx = (x / 120) * 300 - 150;
        const wz = (y / 120) * 300 - 150;
        const h = heightAt(wx, wz);
        let rgb: [number, number, number];
        if (h < WATER_LEVEL) rgb = [52, 112, 140];
        else {
          const b = biomeAt(wx, wz);
          const s = 0.8 + Math.min(0.4, h / 40);
          rgb = col[b].map((v) => Math.min(255, v * s)) as [number, number, number];
          if (!this.sim.isOpen(b)) rgb = rgb.map((v) => v * 0.45) as [number, number, number];
        }
        const i = (y * 120 + x) * 4;
        img.data.set([...rgb, 255], i);
      }
    g.putImageData(img, 0, 0);
    return c;
  }

  invalidateMap() {
    this.mapBase = null;
  }

  private drawMap() {
    const canvas = this.$<HTMLCanvasElement>("hud-map");
    const g = canvas.getContext("2d")!;
    if (!this.mapBase) this.mapBase = this.buildMapBase();
    g.drawImage(this.mapBase, 0, 0);
    const toMap = (x: number, z: number) => [((x + 150) / 300) * 120, ((z + 150) / 300) * 120];
    const dot = (x: number, z: number, color: string, r = 2) => {
      const [mx, my] = toMap(x, z);
      g.fillStyle = color;
      g.fillRect(Math.round(mx - r), Math.round(my - r), r * 2, r * 2);
    };
    dot(0, 0, "#ffa64a", 3);
    for (const s of this.sim.world.shrines) if (this.sim.save.shrinesFound.includes(s.id) || Math.hypot(s.x - this.sim.active.x, s.z - this.sim.active.z) < 60) dot(s.x, s.z, "#f2e7ff", 3);
    for (const l of this.sim.world.lore) if (this.sim.loreVisible(l.id)) dot(l.x, l.z, "#f2d27a", 2);
    for (const e of this.sim.engaged()) dot(e.x, e.z, "#e0705a", 1.5);
    for (const p of this.sim.party) if (p !== this.sim.active && !p.down) dot(p.x, p.z, "#cfe3f2", 1.5);
    const a = this.sim.active;
    const [mx, my] = toMap(a.x, a.z);
    g.save();
    g.translate(mx, my);
    g.rotate(-a.facing + Math.PI);
    g.fillStyle = "#e0a43a";
    g.beginPath();
    g.moveTo(0, -5);
    g.lineTo(3.5, 4);
    g.lineTo(-3.5, 4);
    g.closePath();
    g.fill();
    g.restore();
  }
}
