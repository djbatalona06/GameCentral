// Player settings, saved separately from the game so they survive a new journey.

export interface Settings {
  pixel: "chunky" | "classic" | "fine";
  sensitivity: number;
  invertY: boolean;
  autoFollow: boolean;
  autoSkills: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  textScale: number;
  volume: number;
  haptics: boolean;
  showButtons: boolean;
}

export const PIXEL_HEIGHT: Record<Settings["pixel"], number> = { chunky: 270, classic: 360, fine: 540 };

export function defaultSettings(): Settings {
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const contrast = typeof matchMedia !== "undefined" && matchMedia("(prefers-contrast: more)").matches;
  return {
    pixel: "classic",
    sensitivity: 1,
    invertY: false,
    autoFollow: true,
    autoSkills: true,
    reducedMotion: reduce,
    highContrast: contrast,
    textScale: 1,
    volume: 0.6,
    haptics: true,
    showButtons: false,
  };
}

export function cleanSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Partial<Settings>;
  return {
    pixel: r.pixel && r.pixel in PIXEL_HEIGHT ? r.pixel : d.pixel,
    sensitivity: typeof r.sensitivity === "number" ? Math.min(2.5, Math.max(0.3, r.sensitivity)) : d.sensitivity,
    invertY: typeof r.invertY === "boolean" ? r.invertY : d.invertY,
    autoFollow: typeof r.autoFollow === "boolean" ? r.autoFollow : d.autoFollow,
    autoSkills: typeof r.autoSkills === "boolean" ? r.autoSkills : d.autoSkills,
    reducedMotion: typeof r.reducedMotion === "boolean" ? r.reducedMotion : d.reducedMotion,
    highContrast: typeof r.highContrast === "boolean" ? r.highContrast : d.highContrast,
    textScale: typeof r.textScale === "number" ? Math.min(1.5, Math.max(0.85, r.textScale)) : d.textScale,
    volume: typeof r.volume === "number" ? Math.min(1, Math.max(0, r.volume)) : d.volume,
    haptics: typeof r.haptics === "boolean" ? r.haptics : d.haptics,
    showButtons: typeof r.showButtons === "boolean" ? r.showButtons : d.showButtons,
  };
}
