// Keyboard and mouse, read fresh every frame. The game asks for actions
// (move, pass, shoot, sprint, tackle) instead of raw keys, so the world
// never learns which key did what.
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT_HOLD = 'shootHold';
export const ACTION_SHOOT_RELEASE = 'shootRelease';
export const ACTION_TACKLE = 'tackle';
export const ACTION_SWITCH = 'switch';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

const KEYMAP = {
  Space: ACTION_PASS,
  KeyX: ACTION_PASS,
  KeyC: ACTION_SHOOT_HOLD,
  KeyZ: ACTION_TACKLE,
  Tab: ACTION_SWITCH,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, downEdge: false, moved: false };
  let shootReleased = false;

  function codeOf(event) {
    return event.code || event.key;
  }

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      held.add(codeOf(event));
      pressed.add(codeOf(event));
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
    if (codeOf(event) === 'KeyC') shootReleased = true;
  });
  window.addEventListener('blur', () => held.clear());

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event);
    mouse.x = p.x; mouse.y = p.y; mouse.moved = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.downEdge = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  function moveVector() {
    let x = 0;
    let y = 0;
    if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
    if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
    if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
    if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv; y *= inv;
    }
    return { x, y };
  }

  return {
    mouse,
    /** The direction the player wants to move, unit length or zero. */
    move() { return moveVector(); },
    sprinting() { return held.has('ShiftLeft') || held.has('ShiftRight'); },
    shooting() { return held.has('KeyC') || mouse.down; },
    /** True on the frame an action key went down; cleared by endFrame(). */
    action(name) {
      if (name === ACTION_SHOOT_RELEASE) return shootReleased;
      for (const code of pressed) {
        if (KEYMAP[code] === name) return true;
      }
      if (name === ACTION_PASS && mouse.downEdge) return true;
      return false;
    },
    endFrame() {
      pressed.clear();
      mouse.downEdge = false;
      shootReleased = false;
    },
    /** Test/automation hook: pretend a key is held. A fresh press also
     *  registers as an action edge, like a real keydown would. */
    inject(code, down) {
      if (down) {
        if (!held.has(code)) pressed.add(code);
        held.add(code);
      } else held.delete(code);
    },
  };
}
