// Gives the game a place to save, a buzz on phones, and the size of the notch. Then starts it.
(() => {
  const KEY = 'scrapball-pocket';
  let saved = '';
  try { saved = localStorage.getItem(KEY) ?? ''; } catch { /* private window: play without saving */ }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
  document.body.append(probe);
  miniquad_add_plugin({
    version: 2, name: 'pocket',
    register_plugin: (imports) => Object.assign(imports.env, {
      // The engine asks for a depth buffer in an old way WebGL 2 refuses, so ask for a good 24-bit one instead.
      glTexImage2D: ((ask) => (target, level, inside, w, h, border, format, type, at) => format === gl.DEPTH_COMPONENT ? gl.texImage2D(target, level, gl.DEPTH_COMPONENT24, w, h, border, format, gl.UNSIGNED_INT, null) : ask(target, level, inside, w, h, border, format, type, at))(imports.env.glTexImage2D),
      pocket_save: (at, n) => { saved = UTF8ToString(at, n); try { localStorage.setItem(KEY, saved); } catch { /* nowhere to save */ } },
      pocket_saved: (at, room) => { const b = new TextEncoder().encode(saved); if (b.length > room) return 0; new Uint8Array(wasm_memory.buffer, at, b.length).set(b); return b.length; },
      pocket_buzz: (ms) => { if (!calm) navigator.vibrate?.(ms); },
      pocket_calm: () => +calm,
      pocket_inset: (side) => parseFloat(getComputedStyle(probe)[side ? 'paddingBottom' : 'paddingTop']) || 0,
      pocket_ready: () => { document.getElementById('loading').hidden = true; document.body.dataset.ready = '1'; const robot = +new URLSearchParams(location.search).get('robot'); if (robot) { wasm_exports.pocket_robot(robot); window.until = (scene) => wasm_exports.pocket_until(scene); } },
    }),
  });
  load('./scrapball-pocket.wasm');
  if ('serviceWorker' in navigator && window === window.top) navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
