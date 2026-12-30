import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource/saira-condensed/latin-600.css';
import '@fontsource/saira-condensed/latin-700.css';
import { controls } from './controls.js';
import { Fx } from './fx.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { buildPark } from './park.js';
import { clubs } from './rules.js';
import { Sound } from './sound.js';
import { View } from './view.js';

// Settings and the game in progress live on this device only.
const KEY = 'scrapball-nightshift';
const store = { settings: { music: 0.6, sfx: 0.9, replays: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }, match: null, save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, match: this.match })); } catch { /* private window: play on without saving */ } } };
try { const old = JSON.parse(localStorage.getItem(KEY)); Object.assign(store.settings, old?.settings); if (old?.match?.v === 1) store.match = old.match; } catch { /* nothing saved */ }

await Promise.all(['40px "Bowlby One"', '600 16px "Saira Condensed"'].map((f) => document.fonts.load(f)));
const small = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('lite');
const view = new View(document.getElementById('stage'));
const park = buildPark([clubs.grifters.color, clubs.haymakers.color], small ? 2100 : 2600, small ? 7000 : 15000);
view.scene.add(park.group); view.calm = store.settings.calm;
const hud = new Hud(), game = new Game({ view, park, hud, sound: new Sound(store.settings), fx: new Fx(view.scene), store });
controls(game, hud);

let last = performance.now();
const frame = (now) => { requestAnimationFrame(frame); const ms = now - last; last = now; game.update(ms / 1000); view.render(); if (!document.hidden && ms < 200) view.pace(ms); };
requestAnimationFrame(frame);
window.scrapball = game; // the play test drives the game through this
if (import.meta.env.PROD && 'serviceWorker' in navigator && window === window.top) {
  // What this first visit already loaded is saved too, so the second one needs no internet.
  const loaded = () => [location.pathname, ...performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(location.origin))];
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => caches.open('nightshift-1')).then((c) => Promise.allSettled([...new Set(loaded())].map((n) => c.add(n)))).catch(() => {});
}
