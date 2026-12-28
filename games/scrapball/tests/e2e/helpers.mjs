// Small tools for driving the real game in a real browser. The page must be opened with ?test=1.
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
export const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
export const launch = (...more) => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...more] });
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

export class Player {
  constructor(page, shots) {
    this.page = page;
    this.shots = shots;
    this.errors = [];
    page.on('pageerror', (e) => this.errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /SCRIPT ERROR|USER ERROR|Refused to|violates/.test(m.text())) this.errors.push(m.text());
    });
  }

  async open(url) {
    await this.page.goto(url);
    await this.loaded();
  }

  async reload() { await this.page.reload(); await this.loaded(); }

  async loaded() {
    await this.page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
    await this.until((g) => g.menu === 'title', 'the title screen');
  }

  call(what, ...args) {
    return this.page.evaluate(([w, a]) => { scrapball.answer = ''; scrapball[w](...a); return scrapball.answer; }, [what, args]);
  }

  async peek() { return JSON.parse(await this.call('peek')); }

  async until(test, what, seconds = 30) {
    const end = Date.now() + seconds * 1000;
    let g;
    while (Date.now() < end) {
      g = await this.peek();
      if (test(g)) return g;
      await sleep(40);
    }
    throw new Error(`Waited ${seconds}s for ${what}. Saw: ${JSON.stringify(g).slice(0, 700)}`);
  }

  async find(text, seconds = 10) {
    const end = Date.now() + seconds * 1000;
    for (;;) {
      const at = await this.call('point', text);
      const size = this.page.viewportSize();
      if (at) { const [x, y] = JSON.parse(at); return { x: x * size.width, y: y * size.height }; }
      if (Date.now() > end) throw new Error(`No button says "${text}"`);
      await sleep(40);
    }
  }

  async tap(text) { const { x, y } = await this.find(text); await this.page.touchscreen.tap(x, y); await sleep(120); }

  async hold(text, ready) {
    const { x, y } = await this.find(text);
    await this.touch('touchStart', [{ x, y }]);
    await ready();
    await this.touch('touchEnd', []);
  }

  async touch(type, touchPoints) {
    this.cdp ??= await this.page.context().newCDPSession(this.page);
    await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  }

  async jump(state) { if ((await this.call('jump', JSON.stringify(state))) !== 'true') throw new Error('The game refused that state'); await sleep(250); }

  // Browsers put saves away in the background. Waits until a file with these words in it has arrived.
  async stored(file, words) {
    const look = () => this.page.evaluate(async ([f, w]) => {
      const result = (ask) => new Promise((ok, no) => { ask.onsuccess = () => ok(ask.result); ask.onerror = no; });
      for (const { name } of await indexedDB.databases()) {
        const db = await result(indexedDB.open(name));
        try {
          for (const table of db.objectStoreNames) {
            const store = db.transaction(table).objectStore(table);
            const [keys, values] = await Promise.all([result(store.getAllKeys()), result(store.getAll())]);
            if (keys.some((k, i) => String(k).includes(f) && values[i].contents && new TextDecoder().decode(values[i].contents).includes(w))) return true;
          }
        } finally { db.close(); }
      }
      return false;
    }, [file, words]);
    for (const end = Date.now() + 15000; !(await look());) {
      if (Date.now() > end) throw new Error(`Nothing saved in ${file} with ${words}`);
      await sleep(100);
    }
  }

  async shot(name) { if (this.shots) await this.page.screenshot({ path: `${this.shots}/${name}.png` }); }
}

// Plays like a person with good timing until test(game) is true.
export async function play(p, test, what, seconds = 50) {
  const end = Date.now() + seconds * 1000;
  const press = (text) => p.tap(text).catch(() => {}); // the button may vanish between looking and tapping
  let lastBase = '';
  while (Date.now() < end) {
    const g = await p.peek();
    if (test(g)) return g;
    const batting = g.s.half === (g.role === 2 ? 0 : 1);
    if (g.card === 'break') await press('CONTINUE');
    else if (g.special === 'SignLift' && batting) await press('SKIP');
    else if (g.special === 'Scrap') await press('TAP!');
    else if (g.mode === 1 && !batting) {
      await p.hold('HOLD TO', async () => { await p.until((x) => x.held > -0.1 || x.mode !== 2 && x.mode !== 1, 'the ring', 8); }).catch(() => {});
    } else if (g.mode === 3 && batting && g.t > g.flight.time - 0.1) await press('SWING');
    else if (g.mode === 4 && !batting && g.live.held >= 0 && g.live.best > 0) {
      const base = `${g.live.held}${g.live.best}`;
      if (base !== lastBase) await press(['', '1ST', '2ND', '3RD', 'HOME'][g.live.best]);
      lastBase = base;
    } else await sleep(20);
  }
  throw new Error(`Played ${seconds}s without reaching: ${what}. Saw ${JSON.stringify(await p.peek()).slice(0, 600)}`);
}
