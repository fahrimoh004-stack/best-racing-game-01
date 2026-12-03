// Keyboard state: held keys and edge-triggered presses. The game reads the
// axes every step and consumes presses (menu moves, pause) once per frame.

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.onKeyDown = (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
      // Keep the page from scrolling on the keys the game owns.
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }
    };
    this.onKeyUp = (e) => {
      this.down.delete(e.code);
    };
  }

  attach() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  /** Whether a key is held right now. */
  is(code) {
    return this.down.has(code);
  }

  /** Whether a key was pressed since the last frame; consumes the press. */
  take(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  /** Clear edge presses at the end of a frame. */
  endFrame() {
    this.pressed.clear();
  }

  /** Steering axis: -1 (left) to 1 (right). */
  steerAxis() {
    const left = this.is('ArrowLeft') || this.is('KeyA');
    const right = this.is('ArrowRight') || this.is('KeyD');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  /** Throttle held: ArrowUp / W. */
  throttle() {
    return this.is('ArrowUp') || this.is('KeyW') ? 1 : 0;
  }

  /** Brake held: Space / ArrowDown / S. */
  brake() {
    return this.is('Space') || this.is('ArrowDown') || this.is('KeyS') ? 1 : 0;
  }
}
