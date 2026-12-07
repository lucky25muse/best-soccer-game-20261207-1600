// Keyboard and mouse, reduced to the few things the game asks for: a movement direction, whether
// the player is sprinting, how long the shoot key has been held (a charge), and one-shot events for
// a pass, a switch of the controlled player, and start/pause. Edge events are queued and consumed so
// a fast tap is never lost between frames.
import { FIELD } from './config.js';

export const ACTION_START = 1;
export const ACTION_PAUSE = 2;

const MOVE = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

export function createInput(canvas) {
  const down = new Set();
  let passQueued = false;
  let switchQueued = false;
  let actionBits = 0;
  let shootHeld = 0;            // seconds the shoot key has been down, 0 when not
  let shootReleased = -1;       // charge (0..1) of a shoot released this frame, -1 when none
  let pointer = null;           // {x,y} in logical coords, or null

  function isShoot(key) { return key === 'KeyJ'; }

  function onKeyDown(e, repeat) {
    const code = e.code;
    if (MOVE[code] || isShoot(code) || code === 'Space') e.preventDefault();
    if (repeat) return;
    down.add(code);
    if (code === 'Space') {
      // Space starts from a menu screen, passes during play; the caller decides which applies.
      passQueued = true;
      actionBits |= ACTION_START;
    } else if (code === 'Enter') {
      actionBits |= ACTION_START;
    } else if (code === 'Escape' || code === 'KeyP') {
      actionBits |= ACTION_PAUSE;
    } else if (code === 'KeyQ' || code === 'Tab') {
      e.preventDefault();
      switchQueued = true;
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    down.delete(code);
    if (isShoot(code) && shootHeld > 0) {
      shootReleased = Math.min(1, 0.18 + shootHeld / 0.85);
      shootHeld = 0;
    }
  }

  window.addEventListener('keydown', (e) => onKeyDown(e, e.repeat));
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => down.clear());

  function toLogical(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * FIELD.width,
      y: ((clientY - r.top) / Math.max(1, r.height)) * FIELD.height,
    };
  }
  canvas.addEventListener('pointermove', (e) => { pointer = toLogical(e.clientX, e.clientY); });
  canvas.addEventListener('pointerdown', (e) => {
    pointer = toLogical(e.clientX, e.clientY);
    if (e.button === 0 && !shootHeld) shootHeld = 0.0001;
  });
  canvas.addEventListener('pointerup', () => {
    if (shootHeld > 0) { shootReleased = Math.min(1, 0.18 + shootHeld / 0.85); shootHeld = 0; }
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; });

  return {
    dir() {
      let x = 0;
      let y = 0;
      for (const code of down) {
        const m = MOVE[code];
        if (m) { x += m[0]; y += m[1]; }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprint() {
      return down.has('ShiftLeft') || down.has('ShiftRight') || down.has('KeyK');
    },
    charging() { return shootHeld > 0; },
    charge() { return Math.min(1, 0.18 + shootHeld / 0.85); },
    pointer() { return pointer; },
    /** Advance the shoot-charge clock by dt; call once per frame. */
    tick(dt) { if (shootHeld > 0) shootHeld += dt; },
    takePass() { const v = passQueued; passQueued = false; return v; },
    takeSwitch() { const v = switchQueued; switchQueued = false; return v; },
    takeShoot() { const v = shootReleased; shootReleased = -1; return v; },
    takeActions() { const v = actionBits; actionBits = 0; return v; },
    clearPass() { passQueued = false; },
  };
}
