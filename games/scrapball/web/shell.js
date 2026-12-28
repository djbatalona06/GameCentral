// Starts the game, looks after offline play, and passes news about the phone to the game.
import './bush.js';

const $ = (id) => document.getElementById(id);
const asked = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;

// The game reads these and fills in the on… functions (see src/app/browser.gd).
const shell = (window.scrapball = {
  testing: asked.get('test') === '1',
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  answer: '',
  onhide() {},
  onturn() {},
  onedges() {},
  onfile() {},
  saveFile(name, text) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  },
  pickFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files[0];
      if (file) shell.onfile(file.size < 200000 ? await file.text() : '');
    };
    input.click();
  },
  ready() {
    $('loading').remove();
    tellEdges();
    if (asked.has('join')) window.bush.onjoinlink();
  },
});

// How far notches and round corners reach in, in CSS pixels.
function tellEdges() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:var(--top) var(--right) var(--bottom) var(--left)';
  document.body.append(probe);
  const s = getComputedStyle(probe);
  const px = [s.paddingLeft, s.paddingTop, s.paddingRight, s.paddingBottom].map((v) => parseFloat(v) * devicePixelRatio || 0);
  probe.remove();
  shell.onedges(...px);
}

addEventListener('resize', () => {
  tellEdges();
  if (touch) shell.onturn(innerHeight > innerWidth);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) shell.onhide();
  else stayAwake();
});
addEventListener('pagehide', () => shell.onhide());
document.addEventListener('contextmenu', (e) => e.preventDefault());

const stayAwake = () => navigator.wakeLock?.request('screen').catch(() => {});

// Browsers only allow fullscreen after a real tap.
addEventListener('pointerup', async () => {
  stayAwake();
  navigator.storage?.persist?.();
  if (!touch || shell.testing || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch { /* iPhones do not offer this; the page still works. */ }
}, { once: true });

function fail(text) {
  $('loading-text').textContent = text;
  $('loading-bar').hidden = true;
  $('loading-retry').hidden = false;
  $('loading-retry').onclick = () => location.reload();
}

// A new version that finished downloading last time takes over now, before the game starts.
async function takeUpdate() {
  const known = await navigator.serviceWorker?.getRegistration();
  if (!known?.waiting || sessionStorage.getItem('updated')) return false;
  sessionStorage.setItem('updated', '1');
  const swapped = new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', () => ok(true), { once: true }));
  known.waiting.postMessage('take over');
  return Promise.race([swapped, new Promise((ok) => setTimeout(ok, 2000, false))]);
}

async function start() {
  if (await takeUpdate()) return location.reload();
  const missing = Engine.getMissingFeatures({ threads: false });
  if (missing.length) return fail('This browser is too old for Scrapball. Try a newer one.');
  const config = JSON.parse($('game-config').textContent);
  config.canvas = $('canvas');
  const bar = $('loading-bar'); // kept, because news about the download can still arrive after ready() takes the bar away
  try {
    await new Engine(config).startGame({
      onProgress: (now, all) => { if (all) bar.value = now / all; },
    });
  } catch (error) {
    console.error(error);
    return fail('Scrapball could not load. Check the connection and try again.');
  }
  // Saving for offline play waits until now so it reuses what the browser just downloaded.
  await navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(console.warn);
}
start();
