// Turns fingers, keys and gamepads into the same small set of buttons.
import type { Settings } from "./save";
import { idle, type Input } from "./sim/sim";

export type Device = "touch" | "keys" | "pad";
type Button = "run" | "sneak" | "use" | "lure";
const KEYS: Record<string, Button | "up" | "down" | "left" | "right"> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  ShiftLeft: "run", ShiftRight: "run", KeyC: "sneak", KeyQ: "sneak", KeyE: "use", Space: "use", KeyF: "lure",
};
export const NAMES: Record<Device, Record<string, string>> = {
  touch: { MOVE: "the stick", RUN: "RUN", SNEAK: "SNEAK", USE: "USE", LURE: "CHIRP" },
  keys: { MOVE: "W A S D", RUN: "Shift", SNEAK: "C", USE: "E", LURE: "F" },
  pad: { MOVE: "the left stick", RUN: "R2", SNEAK: "L1", USE: "A", LURE: "X" },
};

export class Controls {
  device: Device = matchMedia("(pointer: coarse)").matches ? "touch" : "keys";
  private held = new Set<string>(); private runOn = false; private sneakOn = false; private usePressed = false; private lurePressed = false;
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private padWas: boolean[] = [];
  private zone = document.getElementById("stick-zone")!; private base = document.getElementById("stick")!; private knob = document.getElementById("knob")!;
  private buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-press]")];
  live = false;

  constructor(private settings: () => Settings, private onPause: () => void, private onDevice: () => void) {
    addEventListener("keydown", (e) => {
      if (!this.live) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); this.onPause(); return; }
      const k = KEYS[e.code]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); this.use("keys");
      if (!e.repeat) this.down(k, `key:${e.code}`);
    });
    addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) this.up(k, `key:${e.code}`); });
    addEventListener("blur", () => this.reset());
    for (const b of this.buttons) {
      const k = b.dataset.press as Button;
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.use(e.pointerType === "mouse" ? this.device : "touch"); this.down(k, `btn:${k}`); this.buzz(8); });
      for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, () => this.up(k, `btn:${k}`));
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    // The stick appears wherever the thumb lands, and follows if the thumb drifts too far.
    this.zone.addEventListener("pointerdown", (e) => {
      if (this.stick || !this.live) return;
      e.preventDefault(); this.zone.setPointerCapture(e.pointerId); this.use(e.pointerType === "mouse" ? this.device : "touch");
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; this.showStick();
    });
    this.zone.addEventListener("pointermove", (e) => {
      const s = this.stick; if (!s || e.pointerId !== s.id) return;
      const r = this.reach(); let dx = e.clientX - s.x, dy = e.clientY - s.y; const d = Math.hypot(dx, dy);
      if (d > r * 1.35) { s.x += (dx / d) * (d - r * 1.35); s.y += (dy / d) * (d - r * 1.35); dx = e.clientX - s.x; dy = e.clientY - s.y; }
      const k = Math.min(1, r / Math.max(1, Math.hypot(dx, dy)));
      s.dx = (dx * k) / r; s.dy = (dy * k) / r; this.showStick();
    });
    const drop = (e: PointerEvent) => { if (this.stick?.id === e.pointerId) { this.stick = null; this.showStick(); } };
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) this.zone.addEventListener(t, drop);
  }

  private reach() { return 56 * this.settings().size; }
  private showStick() {
    const s = this.stick; this.base.classList.toggle("on", !!s);
    this.base.style.translate = s ? `${s.x}px ${s.y}px` : ""; this.knob.style.translate = s ? `${s.dx * this.reach()}px ${s.dy * this.reach()}px` : "";
  }
  private use(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(); } }
  buzz(ms: number | number[]) { if (this.settings().buzz && this.device === "touch") navigator.vibrate?.(ms); }

  private down(k: string, from: string) {
    this.held.add(`${k}|${from}`);
    if (k === "sneak") { this.sneakOn = !this.sneakOn; this.runOn = false; }
    if (k === "run") { this.runOn = this.settings().runToggle ? !this.runOn : true; this.sneakOn = false; }
    if (k === "use") this.usePressed = true;
    if (k === "lure") this.lurePressed = true;
    this.paint();
  }
  private up(k: string, from: string) { if (!this.held.delete(`${k}|${from}`)) return; if (k === "run" && !this.settings().runToggle && !this.has("run")) this.runOn = false; this.paint(); }
  private has(k: string) { for (const h of this.held) if (h.startsWith(k + "|")) return true; return false; }
  private paint() { for (const b of this.buttons) { const k = b.dataset.press; b.classList.toggle("on", k === "run" ? this.runOn : k === "sneak" ? this.sneakOn : this.has(k!)); } }
  reset() { this.held.clear(); this.runOn = this.sneakOn = this.usePressed = this.lurePressed = false; this.stick = null; this.showStick(); this.paint(); }

  private pad(i: Input) {
    const p = navigator.getGamepads?.().find((g) => g?.mapping === "standard"); if (!p) return;
    const [x, y] = p.axes, was = this.padWas, is = p.buttons.map((b) => b.pressed), hit = (n: number) => is[n] && !was[n];
    this.padWas = is;
    if (Math.hypot(x, y) > 0.2) { i.x = x; i.y = y; this.use("pad"); }
    if (is.some(Boolean)) this.use("pad");
    if (is[7] || is[1]) i.run = true;
    if (hit(4)) { this.sneakOn = !this.sneakOn; this.paint(); }
    if (is[0]) i.use = true;
    if (hit(0)) i.usePressed = true;
    if (hit(2)) i.lurePressed = true;
    if (hit(9)) this.onPause();
  }

  read(): Input {
    const i = idle(), s = this.stick, dz = this.settings().deadZone;
    if (s) { const m = Math.hypot(s.dx, s.dy); if (m > dz) { const k = Math.min(1, (m - dz) / (0.8 - dz)) / m; i.x = s.dx * k; i.y = s.dy * k; } }
    else { i.x = +this.has("right") - +this.has("left"); i.y = +this.has("down") - +this.has("up"); }
    i.run = this.runOn; i.use = this.has("use"); i.usePressed = this.usePressed; i.lurePressed = this.lurePressed;
    this.usePressed = this.lurePressed = false;
    this.pad(i);
    i.sneak = this.sneakOn && !i.run;
    return i;
  }
}
