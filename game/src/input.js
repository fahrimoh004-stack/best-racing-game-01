// Keyboard and mouse input. The car answers to arrows or WASD; the menus
// answer to both keys and clicks, so the whole game is playable either way.
// Every frame the game reads a fresh snapshot: held keys, keys pressed
// exactly once since the last frame, and the latest mouse click.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;
  let mouse = { x: 0, y: 0 };

  const KEYMAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Space: 'brake',
    Enter: 'confirm',
    KeyR: 'restart',
    Escape: 'escape',
    KeyM: 'mute',
    KeyP: 'pause',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) held.delete(action);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function onMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    click = { x: mouse.x, y: mouse.y };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    // True while the action's key is down.
    isDown(action) {
      return held.has(action);
    },
    // True once, on the frame the key went down.
    wasPressed(action) {
      return pressed.has(action);
    },
    // The mouse position in canvas pixels, scaled for the canvas backing store.
    mouse() {
      return mouse;
    },
    // The click since the last frame, if any, then forgotten.
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    // Steering: -1 (left) .. 1 (right), from keys.
    steer() {
      return (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    },
    throttle() {
      return held.has('up') ? 1 : 0;
    },
    braking() {
      return held.has('down') || held.has('brake');
    },
    // Called at the end of each frame: one-shot presses expire.
    endFrame() {
      pressed.clear();
    },
  };
}
