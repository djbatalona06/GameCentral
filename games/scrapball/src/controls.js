// Fingers, mouse and keys all end up as the same few messages: press(act), release(act), drag, point and steer.
const KEYS = { Space: 'go', Enter: 'go', Digit1: 'k1', Digit2: 'k2', Digit3: 'k3', Digit4: 'k4', KeyZ: 'contact', KeyX: 'swing', KeyC: 'power', KeyL: 'dirty', KeyT: 'steal', ShiftLeft: 'switch', ShiftRight: 'switch', KeyG: 'run', KeyB: 'back', KeyR: 'relief', KeyN: 'bench', KeyM: 'dugout', Escape: 'pause', KeyP: 'pause' };
const MOVE = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

export function controls(game, hud) {
  const pad = document.getElementById('pad'), knob = document.getElementById('stick'), held = new Set(), reach = 52;
  let finger = null, sx = 0, sy = 0, px = 0, py = 0;
  const steer = (x, y) => { const d = Math.hypot(x, y); game.steer = d > 1 ? [x / d, y / d] : [x, y]; };
  const keys = () => { let x = 0, y = 0; for (const k of held) { x += MOVE[k][0]; y += MOVE[k][1]; } steer(x, y); game.keysAim = held.size > 0; };

  pad.addEventListener('pointerdown', (e) => {
    game.wake();
    if (e.pointerType === 'mouse') { game.mode?.point?.(e.clientX, e.clientY); game.press('go'); return; }
    if (finger !== null) return;
    finger = e.pointerId; [sx, sy] = [px, py] = [e.clientX, e.clientY];
    game.tap();
    if (game.mode?.stick) { knob.style.left = `${sx}px`; knob.style.top = `${sy}px`; knob.classList.add('on'); }
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { game.mode?.point?.(e.clientX, e.clientY); return; }
    if (e.pointerId !== finger) return;
    game.mode?.drag?.(e.clientX - px, e.clientY - py); [px, py] = [e.clientX, e.clientY];
    if (!game.mode?.stick) return;
    let x = px - sx, y = py - sy; const d = Math.hypot(x, y);
    if (d > reach) { x *= reach / d; y *= reach / d; }
    knob.firstElementChild.style.transform = `translate(${x}px, ${y}px)`;
    steer(x / reach, -y / reach);
  });
  const lift = (e) => {
    if (e.pointerType === 'mouse') { game.release('go'); return; }
    if (e.pointerId !== finger) return;
    finger = null; knob.classList.remove('on'); knob.firstElementChild.style.transform = ''; game.steer = [0, 0];
  };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);

  // Game buttons answer the moment a finger lands; menus wait for a proper click.
  hud.box.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-go]'); if (!b || b.disabled) return; e.preventDefault(); e.stopPropagation(); game.wake(); b.setPointerCapture(e.pointerId); b.classList.add('down'); game.press(b.dataset.go); });
  const up = (e) => { const b = e.target.closest?.('[data-go]'); if (!b) return; b.classList.remove('down'); game.release(b.dataset.go); };
  hud.box.addEventListener('pointerup', up); hud.box.addEventListener('pointercancel', up);
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) { game.wake(); game.menu(b.dataset.act, b.dataset.value); } });
  document.addEventListener('input', (e) => { const { type, value, checked, dataset } = e.target; if (dataset.set) game.set(dataset.set, type === 'checkbox' ? checked : type === 'range' ? +value : value); });

  addEventListener('keydown', (e) => {
    if (MOVE[e.code]) { held.add(e.code); keys(); if (e.code.startsWith('Arrow')) e.preventDefault(); return; }
    const act = KEYS[e.code];
    if (!act || e.repeat || (act === 'go' && e.target.closest?.('button')) || e.target.closest?.('input, dialog')) return;
    game.wake();
    if (['pause', 'bench', 'dugout'].includes(act)) game.menu(act); else if (document.body.dataset.screen === 'play') { e.preventDefault(); game.press(act); }
  });
  addEventListener('keyup', (e) => { if (held.delete(e.code)) keys(); else if (KEYS[e.code]) game.release(KEYS[e.code]); });
  addEventListener('blur', () => { held.clear(); keys(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.menu('pause', 'away'); });
  addEventListener('contextmenu', (e) => e.preventDefault());
}
