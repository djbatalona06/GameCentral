// Player settings: gameplay assists, controls, accessibility, audio and video.
// Stored separately from save files so they apply to every slot.

import { DEFAULT_KEYS, DEFAULT_PAD, type ButtonAction } from "../input/actions";
import { defaultGameplay, type GameplayOptions } from "../sim/GameSim";
import type { KeyValueStore } from "../save/storage";
import type { GlyphChoice } from "../input/glyphs";

export type ColorblindMode = "none" | "protanopia" | "deuteranopia" | "tritanopia";
export type TouchLayout = "standard" | "oneHandedRight" | "oneHandedLeft";
export type SubtitleSize = "small" | "medium" | "large" | "xl";
export type Quality = "auto" | "low" | "medium" | "high" | "ultra";
export type TouchPositions = Record<string, { x: number; y: number }>;
export type MotionBlur = "off" | "low" | "high";
export type FpsCap = 30 | 60 | 90 | 120 | 144;
export type GyroMode = "off" | "aiming" | "always";
export type StickCurve = "linear" | "dynamic" | "precise";
export type TouchStick = "floating" | "fixed";
/** The extra one-thumb button: hidden, "aim then fire" (fires 0.1 s after you touch it), or
 *  "tap to aim, press to fire" (a tap locks aim, then each press fires). */
export type TouchAimFireStyle = "off" | "aimThenFire" | "tapAimPressFire";

export interface Settings {
  version: 7;
  firstRunDone: boolean;
  /** Set once the player has opened Quick setup, which hides the "New here?" hint on the main menu. */
  quickSetupSeen: boolean;
  gameplay: GameplayOptions;
  controls: {
    keys: Record<ButtonAction, string[]>;
    pad: Record<ButtonAction, number[]>;
    toggleAim: boolean;
    toggleSprint: boolean;
    toggleCrouch: boolean;
    lookSensitivity: number;
    /** Vertical look speed as a share of the horizontal speed. */
    lookYScale: number;
    /** Extra speed while aiming, on top of zoom matching (1 = matched exactly). */
    aimSensitivity: number;
    /**
     * Where on screen aiming speed is matched between zoom levels, as a share of half the screen
     * height: 0 = the crosshair (precise), 1.33 = 4:3 edge, 1.78 = 16:9 edge.
     */
    zoomMatch: number;
    /** How far a stick must move before it counts (0..0.4). */
    stickDeadzone: number;
    /** Button names shown in prompts: picked from the connected controller, or chosen. */
    glyphs: GlyphChoice;
    /** Mouse movement straight from the mouse, without the system's pointer acceleration. */
    rawMouse: boolean;
    /** Phone motion-sensor aiming: off, only while aiming, or always. */
    gyroMode: GyroMode;
    /** 1 = turning the phone 10 degrees turns the camera 10 degrees. */
    gyroSensitivity: number;
    /** Controller look-stick response: linear, dynamic (squared) or precise (cubed). */
    stickCurve: StickCurve;
    /** Turn faster after holding the look stick all the way over for a moment. */
    lookBoost: boolean;
    /** Controller: the right stick points the camera where you push it (pair with gyro "always"). */
    flickStick: boolean;
    /** Touch movement stick: appears where your thumb lands, or stays in one place. */
    touchStick: TouchStick;
    /** Quick swipes turn further than slow ones (0 = off). */
    touchLookAccel: number;
    /** An extra touch button that aims and fires with one thumb (see TouchAimFireStyle). */
    touchAimFireStyle: TouchAimFireStyle;
    /** "Tap to aim" style: seconds without touching before a locked aim lowers itself (0 = never). */
    touchAimLowerAfter: 0 | 3 | 5;
    vibration: boolean;
    touchLayout: TouchLayout;
    touchScale: number;
    touchOpacity: number;
    /** Custom button positions from the layout editor, kept separately for each orientation. */
    touchPositions: TouchPositions;
  };
  a11y: {
    /** Health bars over enemies, the hero's bar on the HUD and boss bars. */
    healthBars: boolean;
    subtitles: boolean;
    subtitleSize: SubtitleSize;
    subtitleBackground: number;
    speakerNames: boolean;
    speakerColors: boolean;
    colorblind: ColorblindMode;
    colorblindStrength: number;
    highContrast: boolean;
    textScale: number;
    reduceMotion: boolean;
    cameraShake: number;
    menuNarration: boolean;
    voiceLines: boolean;
    soundIndicators: boolean;
    threatIndicators: boolean;
    tutorialHints: boolean;
    largeReticle: boolean;
    /** Speed lines, movement trails and dust. Reduce motion turns the strong ones off too. */
    motionEffects: boolean;
  };
  audio: {
    master: number;
    music: number;
    sfx: number;
    voice: number;
    ui: number;
    /** Wind, sea, insects, train: the world's background sound. */
    ambience: number;
    mono: boolean;
    /** Lower the music while someone is talking. */
    duck: boolean;
    /** Squash loud peaks (explosions) so quiet sounds stay audible at low volume. */
    nightMode: boolean;
  };
  video: {
    quality: Quality;
    fpsCap: FpsCap;
    dynamicResolution: boolean;
    showFps: boolean;
    brightness: number;
    /** Blur on fast-moving characters and objects (High and Ultra only). Off by default. */
    motionBlur: MotionBlur;
    /** Share of the screen's resolution the 3D view is drawn at (0.5..1). */
    renderScale: number;
  };
}

export const defaultSettings = (): Settings => ({
  version: 7,
  firstRunDone: false,
  quickSetupSeen: false,
  gameplay: defaultGameplay(),
  controls: {
    keys: structuredClone(DEFAULT_KEYS),
    pad: structuredClone(DEFAULT_PAD),
    toggleAim: false,
    toggleSprint: true,
    toggleCrouch: true,
    lookSensitivity: 1,
    lookYScale: 1,
    aimSensitivity: 1,
    zoomMatch: 0,
    stickDeadzone: 0.18,
    glyphs: "auto",
    rawMouse: true,
    gyroMode: "off",
    gyroSensitivity: 1,
    stickCurve: "dynamic",
    lookBoost: true,
    flickStick: false,
    touchStick: "floating",
    touchLookAccel: 0.3,
    touchAimFireStyle: "off",
    touchAimLowerAfter: 0,
    vibration: true,
    touchLayout: "standard",
    touchScale: 1,
    touchOpacity: 0.55,
    touchPositions: {},
  },
  a11y: {
    healthBars: true,
    subtitles: true,
    subtitleSize: "medium",
    subtitleBackground: 0.6,
    speakerNames: true,
    speakerColors: true,
    colorblind: "none",
    colorblindStrength: 1,
    highContrast: false,
    textScale: 1,
    reduceMotion: false,
    cameraShake: 1,
    menuNarration: false,
    voiceLines: false,
    soundIndicators: false,
    threatIndicators: true,
    tutorialHints: true,
    largeReticle: false,
    motionEffects: true,
  },
  audio: { master: 0.8, music: 0.6, sfx: 0.9, voice: 1, ui: 0.7, ambience: 0.7, mono: false, duck: true, nightMode: false },
  video: { quality: "auto", fpsCap: 60, dynamicResolution: true, showFps: false, brightness: 1, motionBlur: "off", renderScale: 1 },
});

/** One-tap starting points for players with different needs; every option can still be changed. */
export const PRESETS: Record<"vision" | "hearing" | "motor", { label: string; description: string; apply: (s: Settings) => void }> = {
  vision: {
    label: "Vision",
    description: "High contrast, large text and subtitles, menu narration, strong aim assist and a large reticle.",
    apply: (s) => {
      s.a11y.highContrast = true;
      s.a11y.textScale = 1.35;
      s.a11y.subtitleSize = "xl";
      s.a11y.subtitleBackground = 0.9;
      s.a11y.menuNarration = true;
      s.a11y.voiceLines = true;
      s.a11y.largeReticle = true;
      s.a11y.threatIndicators = true;
      s.gameplay.aimAssist = "high";
      s.gameplay.autoTraversal = true;
    },
  },
  hearing: {
    label: "Hearing",
    description: "Subtitles with speaker names and colours, on-screen sound indicators, threat arrows and stronger vibration cues.",
    apply: (s) => {
      s.a11y.subtitles = true;
      s.a11y.speakerNames = true;
      s.a11y.speakerColors = true;
      s.a11y.subtitleBackground = 0.8;
      s.a11y.soundIndicators = true;
      s.a11y.threatIndicators = true;
      s.controls.vibration = true;
    },
  },
  motor: {
    label: "Motor",
    description: "Toggle instead of hold, a one-thumb aim and fire button, traversal and pickup assists, high aim assist with auto-fire, slow-motion aiming and early puzzle skip.",
    apply: (s) => {
      s.controls.toggleAim = true;
      s.controls.toggleSprint = true;
      s.controls.toggleCrouch = true;
      s.gameplay.autoTraversal = true;
      s.gameplay.autoPickup = true;
      s.gameplay.aimAssist = "high";
      s.gameplay.autoFireOnTarget = true;
      s.gameplay.slowMoAim = true;
      s.gameplay.puzzleSkipAfter = 1;
      // One thumb can aim and shoot: tap to lock aim, then press the same button to fire.
      s.controls.touchAimFireStyle = "tapAimPressFire";
    },
  },
};

/** Fills in any settings added in newer versions so old saved settings keep working. */
function mergeDefaults<T>(base: T, saved: unknown): T {
  if (saved === null || typeof saved !== "object" || Array.isArray(base)) return (saved ?? base) as T;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b !== null && typeof b === "object" && !Array.isArray(b) ? mergeDefaults(b, v) : v;
  }
  return out as T;
}

/** Upgrades settings saved by older versions (v1 had one set of touch positions; v2 to v3 added per-orientation ones, v4 went back to one, v5 added desktop and controller options, v6 zoom-matched aiming and gyro modes, v7 the one-thumb aim and fire styles). */
export function migrateSettings(saved: unknown): unknown {
  const s = structuredClone(saved) as { version?: number; controls?: { touchPositions?: Record<string, unknown> } };
  if ((s.version ?? 1) < 2) {
    const old = s.controls?.touchPositions;
    if (s.controls) s.controls.touchPositions = { landscape: old && !("landscape" in old) ? old : {}, portrait: {} };
    s.version = 2;
  }
  if ((s.version ?? 1) < 3) {
    // v3 replaced the round Swap and Goal buttons with the gun and goal cards (new ids), so the
    // saved spots of the old buttons are dropped. Every other button keeps its saved spot.
    const pos = s.controls?.touchPositions as Record<string, Record<string, unknown>> | undefined;
    for (const o of Object.values(pos ?? {})) {
      delete o.swapWeapon;
      delete o.navAssist;
    }
    s.version = 3;
  }
  if ((s.version ?? 1) < 4) {
    // v4: the game is landscape-only, so there is one set of touch positions. The landscape
    // positions are kept; portrait positions (no longer used) are dropped.
    if (s.controls) {
      const pos = s.controls.touchPositions as { landscape?: Record<string, unknown> } | undefined;
      s.controls.touchPositions = pos?.landscape ?? {};
    }
    s.version = 4;
  }
  if ((s.version ?? 1) < 5) {
    // v5 added motion blur, render scale, controller button names, stick deadzone, vertical look
    // speed, raw mouse and the motion-effects switch. Their defaults are filled in by mergeDefaults.
    s.version = 5;
  }
  if ((s.version ?? 1) < 6) {
    // v6: aim speed is matched to the zoom automatically, so "aim sensitivity" is now relative to
    // that (1 = matched). The old default 0.7 felt like 1 does now, so old values are rescaled.
    // The gyro switch became a mode (off / while aiming / always).
    const c = s.controls as Record<string, unknown> | undefined;
    if (c) {
      if (typeof c.aimSensitivity === "number") c.aimSensitivity = Math.round(Math.min(2, Math.max(0.2, c.aimSensitivity / 0.7)) * 100) / 100;
      if ("gyroAim" in c) {
        c.gyroMode = c.gyroAim ? "aiming" : "off";
        delete c.gyroAim;
      }
    }
    s.version = 6;
  }
  if ((s.version ?? 1) < 7) {
    // v7: the Aim + Fire on/off switch became a style (off / aim then fire / tap to aim, press to fire).
    const c = s.controls as Record<string, unknown> | undefined;
    if (c && "touchAimFire" in c) {
      c.touchAimFireStyle = c.touchAimFire ? "aimThenFire" : "off";
      delete c.touchAimFire;
    }
    s.version = 7;
  }
  return s;
}

export class SettingsStore {
  current: Settings = defaultSettings();
  private listeners: Array<(s: Settings) => void> = [];

  constructor(private store: KeyValueStore) {}

  async load(): Promise<Settings> {
    const saved = await this.store.get<unknown>("settings");
    this.current = saved ? mergeDefaults(defaultSettings(), migrateSettings(saved)) : defaultSettings();
    return this.current;
  }

  async save(): Promise<void> {
    await this.store.set("settings", this.current);
    for (const l of this.listeners) l(this.current);
  }

  onChange(fn: (s: Settings) => void): void {
    this.listeners.push(fn);
  }

  async reset(): Promise<void> {
    const firstRun = this.current.firstRunDone;
    this.current = defaultSettings();
    this.current.firstRunDone = firstRun;
    await this.save();
  }
}
