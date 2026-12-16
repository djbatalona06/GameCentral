// Turns keyboard, mouse, touch and game controllers into one simple set of actions per frame.
// Touch layout: left thumb anywhere on the left side is a floating joystick, dragging on the
// right side turns the camera, two fingers pinch to zoom, and the HUD buttons do the rest.

export type Action =
  | "attack" | "dodge" | "skill" | "use" | "jump" | "pulse" | "cam" | "menu" | "book"
  | "switch1" | "switch2" | "switch3" | "switch4" | "pause";

export interface RawFrame {
  mx: number; // stick right
  my: number; // stick forward
  lookX: number;
  lookY: number;
  zoom: number;
  attackHeld: boolean;
  pressed: Set<Action>;
}

const KEYS: Record<string, Action> = {
  Space: "jump", ShiftLeft: "dodge", ShiftRight: "dodge", KeyF: "attack", KeyJ: "attack", KeyQ: "skill", KeyK: "skill",
  KeyE: "use", KeyR: "pulse", KeyV: "cam", KeyM: "menu", Tab: "menu", KeyB: "book", Escape: "pause",
  Digit1: "switch1", Digit2: "switch2", Digit3: "switch3", Digit4: "switch4",
};

export class Input {
  enabled = true;
  haptics = true;
  private keys = new Set<string>();
  private pressed = new Set<Action>();
  private held = new Set<Action>();
  private lookX = 0;
  private lookY = 0;
  private zoom = 0;
  private stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private looks = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private mouse: { x: number; y: number; moved: number; button: number } | null = null;
  private padPrev = new Set<number>();
  private stickEl: HTMLElement | null = null;
  private knobEl: HTMLElement | null = null;

  constructor(private surface: HTMLElement) {
    addEventListener("keydown", (e) => {
      if (!this.enabled || (e.target as HTMLElement)?.tagName === "INPUT") return;
      const act = KEYS[e.code];
      if (act || e.code.startsWith("Arrow")) e.preventDefault();
      if (!e.repeat && act) this.pressed.add(act);
      this.keys.add(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => {
      this.keys.clear();
      this.held.clear();
      this.stick = null;
      this.looks.clear();
    });

    surface.addEventListener("pointerdown", (e) => this.down(e));
    addEventListener("pointermove", (e) => this.move(e));
    addEventListener("pointerup", (e) => this.up(e));
    addEventListener("pointercancel", (e) => this.up(e));
    surface.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoom += Math.sign(e.deltaY) * 0.9;
    }, { passive: false });
    surface.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** Wire up HUD buttons: any element with data-act="attack" etc. */
  bindButtons(root: HTMLElement) {
    root.querySelectorAll<HTMLElement>("[data-act]").forEach((el) => {
      const act = el.dataset.act as Action;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.pressed.add(act);
        this.held.add(act);
        el.classList.add("is-down");
        if (this.haptics && e.pointerType === "touch") navigator.vibrate?.(8);
      });
      const release = () => {
        this.held.delete(act);
        el.classList.remove("is-down");
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointerleave", release);
      el.addEventListener("pointercancel", release);
    });
    this.stickEl = root.querySelector("#stick");
    this.knobEl = root.querySelector("#stick-knob");
  }

  press(act: Action) {
    this.pressed.add(act);
  }

  private down(e: PointerEvent) {
    if (!this.enabled) return;
    if (e.pointerType === "mouse") {
      this.mouse = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };
      return;
    }
    e.preventDefault();
    if (!this.stick && e.clientX < innerWidth * 0.42) {
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      if (this.stickEl) {
        this.stickEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        this.stickEl.classList.add("is-on");
      }
    } else {
      this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pinch = this.pinchDist();
    }
  }

  private pinchDist(): number {
    if (this.looks.size < 2) return 0;
    const [a, b] = [...this.looks.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private move(e: PointerEvent) {
    if (e.pointerType === "mouse") {
      if (!this.mouse) return;
      const dx = e.clientX - this.mouse.x;
      const dy = e.clientY - this.mouse.y;
      this.mouse.moved += Math.abs(dx) + Math.abs(dy);
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.lookX += dx;
      this.lookY += dy;
      return;
    }
    if (this.stick && e.pointerId === this.stick.id) {
      this.stick.x = e.clientX;
      this.stick.y = e.clientY;
      const dx = this.stick.x - this.stick.ox;
      const dy = this.stick.y - this.stick.oy;
      const len = Math.min(56, Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx);
      if (this.knobEl) this.knobEl.style.transform = `translate(${Math.cos(a) * len}px, ${Math.sin(a) * len}px)`;
      return;
    }
    const l = this.looks.get(e.pointerId);
    if (!l) return;
    if (this.looks.size >= 2) {
      l.x = e.clientX;
      l.y = e.clientY;
      const d = this.pinchDist();
      if (this.pinch) this.zoom -= (d - this.pinch) * 0.03;
      this.pinch = d;
      return;
    }
    this.lookX += (e.clientX - l.x) * 1.3;
    this.lookY += (e.clientY - l.y) * 1.3;
    l.x = e.clientX;
    l.y = e.clientY;
  }

  private up(e: PointerEvent) {
    if (e.pointerType === "mouse") {
      if (this.mouse && this.mouse.moved < 6 && this.mouse.button === 0 && e.target === this.surface) this.pressed.add("attack");
      this.mouse = null;
      return;
    }
    if (this.stick && e.pointerId === this.stick.id) {
      this.stick = null;
      this.stickEl?.classList.remove("is-on");
      if (this.knobEl) this.knobEl.style.transform = "";
    }
    this.looks.delete(e.pointerId);
    this.pinch = this.pinchDist();
  }

  private pad(frame: RawFrame) {
    const pads = navigator.getGamepads?.() ?? [];
    const p = [...pads].find((g) => g && g.connected);
    if (!p) return;
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    frame.mx += dz(p.axes[0] ?? 0);
    frame.my -= dz(p.axes[1] ?? 0);
    frame.lookX += dz(p.axes[2] ?? 0) * 14;
    frame.lookY += dz(p.axes[3] ?? 0) * 10;
    const map: [number, Action][] = [[0, "jump"], [2, "attack"], [1, "dodge"], [3, "skill"], [5, "pulse"], [4, "use"], [8, "cam"], [9, "menu"], [12, "switch1"], [15, "switch2"], [13, "switch3"], [14, "switch4"]];
    const now = new Set<number>();
    p.buttons.forEach((b, i) => b.pressed && now.add(i));
    for (const [i, act] of map) if (now.has(i) && !this.padPrev.has(i)) frame.pressed.add(act);
    if (now.has(2) || (p.buttons[7]?.value ?? 0) > 0.5) frame.attackHeld = true;
    if (now.has(6)) frame.zoom += 0.2;
    if (now.has(10)) frame.zoom -= 0.2;
    this.padPrev = now;
  }

  read(): RawFrame {
    const k = this.keys;
    const frame: RawFrame = {
      mx: (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0),
      my: (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0),
      lookX: this.lookX,
      lookY: this.lookY,
      zoom: this.zoom,
      attackHeld: this.held.has("attack") || k.has("KeyF") || k.has("KeyJ"),
      pressed: new Set(this.pressed),
    };
    if (this.stick) {
      const dx = this.stick.x - this.stick.ox;
      const dy = this.stick.y - this.stick.oy;
      const len = Math.hypot(dx, dy);
      const s = Math.min(1, len / 56) / (len || 1);
      frame.mx += dx * s;
      frame.my -= dy * s;
    }
    this.pad(frame);
    this.pressed.clear();
    this.lookX = this.lookY = this.zoom = 0;
    if (!this.enabled) {
      frame.mx = frame.my = frame.lookX = frame.lookY = frame.zoom = 0;
      frame.attackHeld = false;
    }
    return frame;
  }
}
