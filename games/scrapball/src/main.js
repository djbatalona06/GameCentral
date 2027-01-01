import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource/saira-condensed/latin-600.css';
import '@fontsource/saira-condensed/latin-700.css';
import { controls } from './controls.js';
import { Fx } from './fx.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { buildPark } from './park.js';
import { clubs } from './rules.js';
import { oldCareer, store } from './save.js';
import { Sound } from './sound.js';
import { View } from './view.js';

await Promise.all([oldCareer(), ...['40px "Bowlby One"', '600 16px "Saira Condensed"'].map((f) => document.fonts.load(f))]);
const small = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('lite');
const view = new View(document.getElementById('stage'));
const park = buildPark([clubs.grifters.color, clubs.haymakers.color], small ? 2100 : 2600, small ? 7000 : 15000);
view.scene.add(park.group); view.calm = store.settings.calm;
const hud = new Hud(), game = new Game({ view, park, hud, sound: new Sound(store.settings), fx: new Fx(view.scene), store });
controls(game, hud);

let last = performance.now();
const frame = (now) => { requestAnimationFrame(frame); const ms = now - last; last = now; game.update(ms / 1000); view.render(); if (!document.hidden && ms < 200) view.pace(ms); };
requestAnimationFrame(frame);
if (store.damaged) hud.toast('Part of your save was damaged, so it was set aside. The rest is fine.');
// On a phone: fill the screen, stay sideways, and do not fall asleep between pitches.
let awake = null;
const settle = () => { if (navigator.wakeLock && !document.hidden && (!awake || awake.released)) navigator.wakeLock.request('screen').then((w) => { awake = w; }, () => {}); };
document.addEventListener('visibilitychange', settle);
document.addEventListener('pointerup', () => { settle(); navigator.storage?.persist?.(); if (matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().then(() => screen.orientation.lock('landscape')).catch(() => {}); }, { once: true });
if (new URLSearchParams(location.search).has('join')) game.menu('phones');
window.scrapball = game; // the play test drives the game through this
if (import.meta.env.PROD && 'serviceWorker' in navigator && window === window.top) {
  // What this first visit already loaded is saved too, so the second one needs no internet.
  const loaded = () => [location.pathname, ...Object.keys(clubs).map((id) => `./crests/${id}.webp`), ...performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(location.origin))];
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => caches.open('scrapball-3-2')).then((c) => Promise.allSettled([...new Set(loaded())].map((n) => c.add(n)))).catch(() => {});
}
