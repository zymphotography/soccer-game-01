// Keyboard and mouse input. Keys are held state; presses (pass, switch, pause,
// confirm, mute, shoot-release) are edge-triggered and consumed once, so a held
// key never fires twice. Clicking the canvas passes toward the click.
export const ACTION_PASS = 1;
export const ACTION_SWITCH = 2;
export const ACTION_PAUSE = 4;
export const ACTION_CONFIRM = 8;
export const ACTION_MUTE = 16;

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let clickPoint = null;
  let shootHeld = false;
  let shootWasHeld = false;
  let shootReleased = false;

  function onKeyDown(event) {
    if (event.code === 'Space' || MOVE_KEYS[event.code] || event.code === 'Tab') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'KeyX') queued |= ACTION_PASS;
    if (event.code === 'Tab') queued |= ACTION_SWITCH;
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'Space' || event.code === 'Enter') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (event.code === 'Space') shootHeld = true;
  }

  function onKeyUp(event) {
    held.delete(event.code);
    if (event.code === 'Space') {
      shootHeld = false;
      if (shootWasHeld) shootReleased = true;
      shootWasHeld = false;
    }
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    clickPoint = {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
    queued |= ACTION_PASS;
  }

  function onBlur() {
    held.clear();
    shootHeld = false;
    shootWasHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('blur', onBlur);

  return {
    // Normalised move vector from WASD / arrows, each component in -1..1.
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    get sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    get shootHeld() {
      if (shootHeld) shootWasHeld = true;
      return shootHeld;
    },
    // True once, on the frame after the space bar was released.
    takeShootReleased() {
      const released = shootReleased;
      shootReleased = false;
      return released;
    },
    // Forget any shot in progress: starting the game with Space must not
    // also charge the kickoff shot.
    clearShoot() {
      shootHeld = false;
      shootWasHeld = false;
      shootReleased = false;
      held.delete('Space');
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      const point = clickPoint;
      clickPoint = null;
      return { actions, point };
    },
  };
}
