// Everything the game remembers. It stays on this device: settings, a career, and a game left half way.
import * as Account from './account.js';
import * as Season from './season.js';
import { fill, legal } from './rules.js';

const KEY = 'scrapball-3';
export const store = {
  settings: { music: 0.6, sfx: 0.9, replays: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, buzz: true, marker: true, city: 'home', camBat: 'zone', camPitch: 'behind', you: 'grifters', them: 'haymakers', level: 1, full: true, starter: 0 },
  match: null, career: null, careerMatch: null, account: Account.fresh(), damaged: false,
  // False means the phone refused, for example in a private window.
  save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, match: this.match, career: this.career, careerMatch: this.careerMatch, account: this.account })); return true; } catch { return false; } },
};

try {
  const text = localStorage.getItem(KEY), old = JSON.parse(text ?? '{}');
  for (const k in store.settings) if (typeof old.settings?.[k] === typeof store.settings[k]) store.settings[k] = old.settings[k];
  const newer = (make, x) => { try { return make(x); } catch { return null; } };
  for (const [k, ok, make] of [['match', legal, fill], ['careerMatch', legal, fill], ['account', Account.legal, (x) => x], ['career', Season.legal, Season.adopt]]) {
    const found = old[k] && newer(make, old[k]);
    if (found && ok(found)) store[k] = found;
    else if (old[k]) { store.damaged = true; localStorage.setItem(`${KEY}-damaged`, text); } // never thrown away, just not used
  }
  if (store.career) Account.inherit(store.account, store.career);
} catch { store.damaged = true; }

// The first Scrapball kept careers somewhere else on the device. Bring one over the first time.
export async function oldCareer() {
  if (store.career || !window.indexedDB) return false;
  const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = no; });
  try {
    const open = indexedDB.open('/userfs');
    open.onupgradeneeded = () => open.transaction.abort(); // there never was one, so do not make one
    const files = (await wait(open)).transaction('FILE_DATA').objectStore('FILE_DATA');
    const saves = (await Promise.all((await wait(files.getAllKeys())).filter((k) => /career_[ab]\.json$/.test(k)).map((k) => wait(files.get(k))))).map((f) => new TextDecoder().decode(f.contents));
    const newest = saves.map((t) => { try { return [JSON.parse(t).revision, t]; } catch { return [0, '']; } }).sort((a, b) => b[0] - a[0]);
    for (const [, text] of newest) { const c = await Season.fromText(text); if (c && !store.career) { store.career = c; Account.inherit(store.account, c); return store.save(); } }
  } catch { /* nothing to bring over */ }
  return false;
}
