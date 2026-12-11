import { describe, expect, it } from "vitest";
import { OneThumbAim, ONE_THUMB } from "../../src/input/OneThumbAim";
import { InputManager } from "../../src/input/InputManager";
import { defaultSettings, migrateSettings, PRESETS } from "../../src/core/Settings";
import { BUTTONS, defaultPositions } from "../../src/input/TouchControls";

const tap = (a: OneThumbAim, t: number) => {
  a.press(t);
  a.release(t + 60);
};

describe("tap to aim, press to fire", () => {
  it("a quick tap raises the gun and keeps it up, without shooting", () => {
    const a = new OneThumbAim();
    a.press(0);
    expect(a.output()).toEqual({ aim: true, fire: false }); // raised at once, so the tap feels instant
    a.release(80);
    expect(a.state).toBe("armed");
    expect(a.justArmed).toBe(true);
    expect(a.output()).toEqual({ aim: true, fire: false });
  });

  it("while armed, touching the button shoots for as long as the thumb stays down", () => {
    const a = new OneThumbAim();
    tap(a, 0);
    a.press(500);
    expect(a.output()).toEqual({ aim: true, fire: true });
    a.update(900, true);
    expect(a.output().fire).toBe(true); // automatic guns keep firing
    a.release(1000);
    expect(a.output()).toEqual({ aim: true, fire: false }); // stopped shooting, still aiming
    expect(a.state).toBe("armed");
  });

  it("touch and hold peeks: aims while held, never shoots, and lowers on release", () => {
    const a = new OneThumbAim();
    a.press(0);
    a.update(ONE_THUMB.tapMs + 10, null);
    expect(a.state).toBe("peek");
    expect(a.output()).toEqual({ aim: true, fire: false });
    a.release(600);
    expect(a.state).toBe("idle");
    expect(a.output().aim).toBe(false);
  });

  it("dragging to look turns a touch into a peek, not a lock", () => {
    const a = new OneThumbAim();
    a.press(0);
    a.drag(ONE_THUMB.slopPx + 5, 40);
    expect(a.state).toBe("peek");
    a.release(90); // quick, but it moved: not a tap
    expect(a.state).toBe("idle");
  });

  it("the Lower chip puts the gun down", () => {
    const a = new OneThumbAim();
    tap(a, 0);
    a.lower();
    expect(a.state).toBe("idle");
    expect(a.output()).toEqual({ aim: false, fire: false });
  });

  it("follows the game when the game stops aiming (sprint, roll, climb)", () => {
    const a = new OneThumbAim();
    tap(a, 0);
    a.update(100, false); // too soon: the game may not have ticked yet
    expect(a.state).toBe("armed");
    a.update(400, false);
    expect(a.state).toBe("idle");
  });

  it("can lower itself after a few quiet seconds", () => {
    const a = new OneThumbAim(3);
    tap(a, 0);
    a.update(2900, true);
    expect(a.state).toBe("armed");
    a.update(3200, true);
    expect(a.state).toBe("idle");
    const never = new OneThumbAim(0);
    tap(never, 0);
    never.update(60_000, true);
    expect(never.state).toBe("armed");
  });
});

describe("locked aim and the 'Toggle aim' setting", () => {
  it("a latched aim is held without flipping the toggle", () => {
    const s = defaultSettings();
    s.controls.toggleAim = true;
    const im = new InputManager(() => s);
    im.touch.latched = new Set(["aim"]);
    const f1 = im.poll();
    expect(f1.buttons.aim.held).toBe(true);
    expect(f1.buttons.aim.pressed).toBe(true);
    const f2 = im.poll();
    expect(f2.buttons.aim.held).toBe(true);
    expect(f2.buttons.aim.pressed).toBe(false);
    im.touch.latched.clear();
    const f3 = im.poll();
    expect(f3.buttons.aim.held).toBe(false); // lowering it really lowers it, even in toggle mode
    expect(f3.buttons.aim.released).toBe(true);
  });
});

describe("settings upgrade to v7", () => {
  it("turns the old Aim + Fire switch into a style", () => {
    const on = migrateSettings({ version: 6, controls: { touchAimFire: true } }) as { version: number; controls: Record<string, unknown> };
    expect(on.version).toBe(7);
    expect(on.controls.touchAimFireStyle).toBe("aimThenFire");
    expect("touchAimFire" in on.controls).toBe(false);
    const off = migrateSettings({ version: 6, controls: { touchAimFire: false } }) as { controls: Record<string, unknown> };
    expect(off.controls.touchAimFireStyle).toBe("off");
  });

  it("the motor preset turns on tap to aim, press to fire", () => {
    const s = defaultSettings();
    PRESETS.motor.apply(s);
    expect(s.controls.touchAimFireStyle).toBe("tapAimPressFire");
  });

  it("every layout has a spot for the Lower chip", () => {
    expect(BUTTONS.find((b) => b.id === "aimLower")?.action).toBeNull();
    for (const l of ["standard", "oneHandedRight", "oneHandedLeft"] as const) expect(defaultPositions(l).aimLower).toBeDefined();
  });
});
