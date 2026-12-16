import "./styles/ui.css";
import { setVolume, sfx, unlockAudio } from "./audio/Sfx";
import { Input, type RawFrame } from "./input/Input";
import { registerServiceWorker } from "./pwa/register";
import { WorldView } from "./render/WorldView";
import { emptyInput, GameSim, STEP, type InputFrame } from "./sim/GameSim";
import { migrate, newSave } from "./sim/save";
import * as db from "./storage/db";
import { cleanSettings, PIXEL_HEIGHT, type Settings } from "./ui/settings";
import { UI } from "./ui/UI";

// Starts the game: loads the save and settings, builds the world view, and runs the main loop.
// The simulation advances in fixed 1/60 s steps; drawing happens once per screen refresh.

const SAVE_KEY = "save-1";
const SETTINGS_KEY = "settings";

const canvas = document.getElementById("game") as HTMLCanvasElement;

function webglOk(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

async function boot() {
  if (!webglOk()) {
    document.getElementById("ui")!.innerHTML = `<section class="screen error-screen"><p>Riftbound needs WebGL 2, which this browser does not have turned on. Try an up-to-date Safari, Chrome, Edge or Firefox.</p></section>`;
    return;
  }
  db.askToPersist();
  registerServiceWorker();

  let settings: Settings = cleanSettings(await db.get(SETTINGS_KEY));
  const raw = await db.get<unknown>(SAVE_KEY);
  let sim = raw ? GameSim.load(raw) : new GameSim(newSave(Date.now()));
  let view = new WorldView(canvas, sim);
  const input = new Input(canvas);
  let running = false;

  const save = () => {
    if (!running) return Promise.resolve();
    return db.set(SAVE_KEY, sim.toSave(Date.now()));
  };

  const applySettings = (s: Settings) => {
    settings = s;
    view.pixelHeight = PIXEL_HEIGHT[s.pixel];
    view.resize();
    Object.assign(view.rig, { sensitivity: s.sensitivity, invertY: s.invertY, autoFollow: s.autoFollow, reducedMotion: s.reducedMotion });
    sim.autoSkills = s.autoSkills;
    sim.reducedMotion = s.reducedMotion;
    input.haptics = s.haptics;
    setVolume(s.volume);
    document.documentElement.style.setProperty("--text-scale", String(s.textScale));
    document.body.classList.toggle("high-contrast", s.highContrast);
    document.body.classList.toggle("show-buttons", s.showButtons);
    void db.set(SETTINGS_KEY, s);
  };

  const ui = new UI({
    newGame: () => start(true),
    continueGame: () => start(false),
    settingsChanged: applySettings,
    exportSave: () => {
      const blob = new Blob([JSON.stringify(sim.toSave(Date.now()), null, 1)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `riftbound-save-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    importSave: async (file) => {
      try {
        const data = migrate(JSON.parse(await file.text()), Date.now());
        await db.set(SAVE_KEY, data);
        location.reload();
      } catch {
        ui.toast("That file is not a Riftbound save.");
      }
    },
    resetGame: async () => {
      await db.del(SAVE_KEY);
      location.reload();
    },
    project: (x, y, z) => view.project(x, y, z),
    camMode: () => view.rig.mode,
  });
  ui.sim = sim;
  ui.settings = settings;
  input.bindButtons(document.getElementById("hud")!);
  applySettings(settings);

  function start(fresh: boolean) {
    unlockAudio();
    if (fresh && raw) {
      sim = new GameSim(newSave(Date.now()));
      // A new world needs a new view.
      view.renderer.dispose();
      view = new WorldView(canvas, sim);
      applySettings(settings);
      ui.sim = sim;
      ui.invalidateMap();
    }
    ui.hideTitle();
    running = true;
    const away = sim.applyOffline(Date.now());
    if (away.seconds > 0) ui.showAway(away.seconds, away.items, away.levels);
    ui.showBiome(sim.biome);
    if (!sim.save.tutorialDone) {
      ui.toast("Welcome to the Vale. Find the shrine south-west of Hearthstead (it shows on your map).");
      sim.save.tutorialDone = true;
    }
    void save();
  }

  ui.showTitle(!!raw);
  // A read-only peek for the automated tests. Only exists when the address has ?test in it.
  // frameCosts holds how many milliseconds of work each of the last 600 frames took.
  const testMode = new URLSearchParams(location.search).has("test");
  const frameCosts: number[] = [];
  if (testMode) {
    Object.defineProperty(window, "__riftbound", { get: () => ({ sim, running, view, ui, frameCosts }) });
  }
  // Spin the camera slowly behind the title screen.
  view.rig.yaw = 2.2;

  // Saving: every 15 s, and whenever the page is hidden or closed.
  setInterval(save, 15000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void save();
    else if (running) {
      const away = sim.applyOffline(Date.now());
      if (away.seconds > 0) ui.showAway(away.seconds, away.items, away.levels);
    }
  });
  addEventListener("pagehide", () => void save());
  addEventListener("resize", () => view.resize());
  canvas.addEventListener("pointerdown", unlockAudio);

  let last = performance.now();
  let acc = 0;
  let lastOpen = 0;

  const frameInput = (raw: RawFrame): InputFrame => {
    const f = emptyInput();
    const b = view.rig.basis();
    f.moveX = b.fx * raw.my + b.rx * raw.mx;
    f.moveZ = b.fz * raw.my + b.rz * raw.mx;
    f.attack = raw.attackHeld || raw.pressed.has("attack");
    f.dodge = raw.pressed.has("dodge");
    f.skill = raw.pressed.has("skill");
    f.use = raw.pressed.has("use");
    f.jump = raw.pressed.has("jump");
    for (let i = 1; i <= 4; i++) if (raw.pressed.has(`switch${i}` as never)) f.switchTo = i - 1;
    return f;
  };

  function loop(now: number) {
    requestAnimationFrame(loop);
    const t0 = testMode ? performance.now() : 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    const raw = input.read();
    if (running) {
      if (raw.pressed.has("menu") || raw.pressed.has("pause")) {
        if (ui.open === "pulse") {
          sim.resolvePulse();
          ui.close();
        } else ui.toggleMenu();
      }
      if (raw.pressed.has("book")) ui.toggleMenu("book");
      if (raw.pressed.has("cam") && !ui.blocking) view.rig.toggle();
      if (raw.pressed.has("pulse") && !ui.blocking) {
        if (sim.startPulse()) {
          sfx.pulse();
          ui.openPulse();
        }
      } else if (raw.pressed.has("pulse") && ui.open === "pulse") {
        sim.resolvePulse();
        ui.close();
      }

      const f = ui.blocking ? emptyInput() : frameInput(raw);
      if (f.use) {
        const it = sim.nearestInteractable();
        if (it?.kind === "shrine") ui.openShrine(it.id);
        else if (it?.kind === "station") ui.toggleMenu("home");
      }
      if (!ui.blocking) {
        view.rig.look(raw.lookX, raw.lookY);
        if (raw.zoom) view.rig.zoomBy(raw.zoom);
      }
      // A queued switch or press only counts once, on the first step of the frame.
      acc += ui.blocking && ui.open !== "pulse" ? 0 : dt;
      let first = true;
      while (acc >= STEP) {
        sim.step(STEP, first ? f : { ...f, dodge: false, skill: false, use: false, jump: false, switchTo: null });
        first = false;
        acc -= STEP;
      }
      if (ui.open === "none" && lastOpen) acc = 0;
      lastOpen = ui.blocking ? 1 : 0;
      const events = sim.drainEvents();
      view.handle(events);
      ui.handle(events);
      if (events.some((e) => e.type === "summon")) ui.invalidateMap();
    } else {
      view.rig.yaw += dt * 0.05;
    }

    const a = sim.active;
    const info = view.modelInfo(a);
    view.rig.update(dt, { x: a.x, y: a.y, z: a.z, facing: a.facing, height: info.height, eye: info.eye, moving: Math.hypot(a.vx, a.vz) > 0.5 });
    view.update(ui.open === "pulse" ? 0 : dt, view.rig.hideActive);
    ui.update(dt);
    view.render();
    if (testMode) {
      frameCosts.push(performance.now() - t0);
      if (frameCosts.length > 600) frameCosts.shift();
    }
  }
  requestAnimationFrame(loop);
}

void boot();
