// "Tap to aim, press to fire": one thumb raises the gun, keeps it up, and shoots.
//
// Plain words:
//   - Quick tap on the button: the gun comes up and STAYS up (aim is locked, "armed").
//   - While armed, touching the button fires at once (hold it for automatic guns), and dragging
//     your thumb on it turns the camera. Lifting your thumb stops firing but keeps the gun up.
//   - Touch and hold (or drag) while NOT armed: a "peek". The gun is up only while you hold, and
//     nothing fires. Let go and it comes back down.
//   - To lower the gun: tap the small Lower chip next to the button, or just do something that
//     can't be done while aiming (sprint, roll, climb...). The game then stops aiming and this
//     button follows it (`syncAiming`). An optional timer lowers it after a few quiet seconds.
//
// This mirrors the styles mobile shooters offer ("Tap ADS", "Hold ADS", "Hybrid" and
// "1-Tap ADS Fire" in Call of Duty: Mobile). It holds no DOM: TouchControls feeds it touches and
// copies the result into the input source, so the rules can be tested on their own.

export type OneThumbState = "idle" | "pending" | "peek" | "armed";

export interface OneThumbOutput {
  /** Hold the aim action this tick. */
  aim: boolean;
  /** Hold the fire action this tick. */
  fire: boolean;
}

export const ONE_THUMB = {
  /** A touch shorter than this (ms) that barely moved counts as a tap. */
  tapMs: 180,
  /** How far (px) the thumb may move and still count as a tap. */
  slopPx: 12,
} as const;

export class OneThumbAim {
  state: OneThumbState = "idle";
  /** True while a thumb is on the button. */
  private down = false;
  private downAt = 0;
  private moved = 0;
  /** Time (ms) of the last touch or shot while armed, for the auto-lower timer. */
  private lastActive = 0;
  /** Set when the gun was locked up this tick (TouchControls plays a haptic tick). */
  justArmed = false;

  /** Seconds of no touching before an armed aim lowers by itself (0 = never). */
  constructor(public lowerAfterS = 0) {}

  get armed(): boolean {
    return this.state === "armed";
  }

  /** A thumb touched the button. */
  press(now: number): void {
    this.down = true;
    this.downAt = now;
    this.moved = 0;
    this.lastActive = now;
    if (this.state === "idle") this.state = "pending";
    // Armed: the press itself fires (see output()).
  }

  /** The thumb moved `px` pixels while on the button. */
  drag(px: number, now: number): void {
    if (!this.down) return;
    this.moved += Math.abs(px);
    this.lastActive = now;
    if (this.state === "pending" && this.moved > ONE_THUMB.slopPx) this.state = "peek";
  }

  /** The thumb lifted off the button. */
  release(now: number): void {
    if (!this.down) return;
    this.down = false;
    this.lastActive = now;
    if (this.state === "pending") {
      const quick = now - this.downAt < ONE_THUMB.tapMs && this.moved <= ONE_THUMB.slopPx;
      if (quick) {
        this.state = "armed";
        this.justArmed = true;
      } else this.state = "idle";
    } else if (this.state === "peek") this.state = "idle";
    // Armed stays armed: lifting only stops the shooting.
  }

  /** Lower the gun (the Lower chip, or the game stopped aiming). */
  lower(): void {
    // A thumb still on the button keeps peeking, so the gun doesn't drop under it mid-drag.
    this.state = this.down ? "peek" : "idle";
  }

  /** Forget everything (all touches lifted at once, controls hidden). */
  reset(): void {
    this.state = "idle";
    this.down = false;
    this.moved = 0;
  }

  /**
   * Call each frame. `simAiming` is whether the game is actually aiming: if the gun is locked up
   * here but the game dropped it (sprint, roll, swapping to no gun...), the button follows.
   */
  update(now: number, simAiming: boolean | null): void {
    this.justArmed = false;
    if (this.state === "pending" && this.down && now - this.downAt >= ONE_THUMB.tapMs) this.state = "peek";
    if (this.state === "armed") {
      // `null` means "not known yet" (the game hasn't had a tick since we armed).
      if (simAiming === false && !this.down && now - this.lastActive > 120) this.state = "idle";
      else if (this.lowerAfterS > 0 && !this.down && now - this.lastActive > this.lowerAfterS * 1000) this.state = "idle";
    }
  }

  /** What to hold this tick. */
  output(): OneThumbOutput {
    switch (this.state) {
      case "armed":
        return { aim: true, fire: this.down };
      case "peek":
        return { aim: true, fire: false };
      default:
        // "pending": the thumb just landed and it isn't a tap or a hold yet. Raising the gun
        // straight away makes the tap feel instant; if it turns out to be a tap it stays up.
        return { aim: this.state === "pending", fire: false };
    }
  }
}
