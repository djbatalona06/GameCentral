// Runs inside the page. It takes over the clock, so a slow computer plays exactly the same game as a fast one,
// and it presses the same buttons a player would.
(() => {
  const g = window.scrapball, real = g.update.bind(g), draw = g.view.render.bind(g.view), $ = (q) => document.querySelector(q), seen = {}, line = new MessageChannel(), signs = [];
  g.update = () => real(0.0001);
  let wake; line.port1.onmessage = () => wake();
  const breathe = () => new Promise((ok) => { wake = ok; line.port2.postMessage(0); });
  // While this phone waits for the other one it rests, or its fast clock would run out long before a slow friend answers.
  const waiting = () => g.link && (g.link.slow || (g.L && !g.L.over && !g.link.ready(g.L))), rest = () => new Promise((ok) => setTimeout(ok, 4));
  // Painting is slow without a graphics card, so only pictures get painted. The 2D drawing code still runs on every step, with a dry pen.
  const dry = (pen) => new Proxy(pen, { get: (o, k) => (typeof o[k] !== 'function' ? o[k] : /^(create|measure)/.test(k) ? o[k].bind(o) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const pens = [g.hud.ctx, g.dugout.g], use = ([a, b]) => { g.hud.ctx = a; g.dugout.g = b; }, dryPens = pens.map(dry);
  g.view.render = () => {}; use(dryPens);
  window.paint = () => { use(pens); real(0.0001); draw(); use(dryPens); };
  const spent = window.spent = { steps: 0, game: 0, wait: 0 }; // where the time goes, for the report when a run is too slow
  window.tick = async (sec) => { for (let t = 0; t < sec - 1e-9; t += 1 / 60) { const a = performance.now(); real((g.L && window.pace || 1) / 60); await null; await null; await null; const b = performance.now(); await (waiting() ? rest() : breathe()); spent.steps++; spent.game += b - a; spent.wait += performance.now() - b; } };
  const play = g.sound.play.bind(g.sound); g.sound.play = (n, ...a) => { if (/^sign\d/.test(n) && $('.flash')) signs.push(+n[4]); return play(n, ...a); };

  let from = 0, pitch = null, asked = null, drills = 0; const any = Math.random;
  window.think = () => {
    const { s, mode, L, me, dugout } = g, slot = $('.pads');
    if ($('#panel [data-act=next]')) { g.menu('next'); return 'break'; }
    if ($('#signs [data-act=next]')) { signs.length = 0; g.menu('next'); return 'signs'; }
    if (slot && g.next && g.next !== asked) { asked = g.next; g.menu('sign', signs.shift() ?? 0); return 'signs'; }
    if (dugout.open) {
      const d = dugout.now;
      if (d && !d.over) { const at = d.hint(); if (at) { d.press(...at); d.drag?.(...at); if (dugout.which === 2) d.lift(); } return `drill${dugout.which}`; }
      if (!d) { const list = document.querySelectorAll('#drills button:not(:disabled)'), b = list[drills++ % list.length]; g.menu(...(b ? ['drill', b.dataset.value] : ['field'])); }
      return 'dugout';
    }
    if (!mode?.press) return '';
    if (L) {
      if (me !== s.half && L.humanField && L.mode === 1) { const b = L.bestThrow(); if (b) g.press(`k${b}`); return 'field'; }
      if (me === s.half && L.humanBat && L.slideDue >= 0 && L.time >= L.slideDue) { g.press('dirty'); return 'slide'; }
      return 'live';
    }
    if (s.phase === 'scrap') { if (!from) from = g.time; if (g.time - from > 1.5) { g.press('go'); from = 0; } return 'scrap'; }
    if (mode.release) {
      if (!from) { mode.drag((any() - 0.5) * 60, (any() - 0.5) * 60); if (s.fullScrap && any() < 0.1) g.press('dirty'); g.press('go'); from = g.time; }
      else if (from > 0 && g.time - from > 0.4) { g.release('go'); from = -g.time; }
      else if (from < 0 && g.time + from > 0.73) { g.press('go'); from = 0; }
      return 'pitch';
    }
    if (mode.drag && s.half === me && g.pitch && g.pitch !== pitch) {
      const { f, t0 } = g.pitch;
      if (g.time - t0 >= f.time - 0.11 + (any() - 0.5) * 0.24) { pitch = g.pitch; const [x, y] = g.px(g.pitchAt(1)); mode.point(x + (any() - 0.5) * 90, y + (any() - 0.5) * 90); if (Math.abs(f.x) < 1.2 && Math.abs(f.y) < 1.2) g.press(['go', 'contact', 'power'][Math.floor(any() * 3)]); }
    }
    return s.half === me ? 'bat' : '';
  };
  // What this page is doing, for the report when something goes wrong.
  window.where = () => ({ steps: spent.steps, game: spent.game | 0, wait: spent.wait | 0, k: g.link?.k, phase: g.s?.phase, half: g.s?.half, me: g.me, count: g.s && [g.s.outs, g.s.balls, g.s.strikes], step: g.L?.stepNo, over: g.L?.over, told: g.link?.live.n, inbox: g.link?.inbox.map((m) => m.t + m.k), paused: g.paused, slow: g.link?.slow, mode: !!g.mode?.press, says: $('#panel')?.textContent.slice(0, 80), time: g.time | 0 });
  // Plays until stop() says so. max is in seconds of game time.
  window.playTo = async (stop, max) => { for (let n = 0; n < max * 60; n++) { await tick(1 / 60); const k = think(); seen[k] = (seen[k] ?? 0) + 1; if (stop(g, k)) return { ok: true, seen }; } return { ok: false, seen }; };
})();
