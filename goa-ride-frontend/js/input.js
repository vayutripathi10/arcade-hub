/**
 * Goa Ride Input Manager:
 * - Desktop: WASD / Arrow Keys, Space (Brake), Shift (Nitro Boost), H (Horn), P / Esc (Pause)
 * - Mobile / Tablet ONLY: Automatically detects touch devices (`ontouchstart` / coarse pointer)
 *   and renders ergonomic bottom-left (◀ ▶) and bottom-right (▲ ▼ ⚡) touch controls.
 *   Strictly hidden on desktop!
 */
export class GoaInput {
  constructor(touchContainer, callbacks = {}) {
    this.touchContainer = touchContainer;
    this.callbacks = callbacks;

    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    this.isMobileTouch =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      (navigator.maxTouchPoints || 0) > 0;
    this.playing = false;

    this._bindKeyboard();
    this._bindTouch();
    this.syncTouchVisibility();
  }

  setPlaying(isPlaying) {
    this.playing = isPlaying;
    if (!isPlaying) {
      this.keys.clear();
      this.touch.left = false;
      this.touch.right = false;
      this.touch.gas = false;
      this.touch.brake = false;
      this.touch.nitro = false;
    }
    this.syncTouchVisibility();
  }

  syncTouchVisibility() {
    if (!this.touchContainer) return;
    const show = this.playing && this.isMobileTouch;
    this.touchContainer.classList.toggle('hidden', !show);
  }

  _handleKeyDown(code, repeat = false) {
    // Hide mobile touch overlay if desktop keyboard is actively used
    if (this.isMobileTouch && !repeat) {
      this.isMobileTouch = false;
      this.syncTouchVisibility();
    }
    if (!repeat) {
      if (code === 'KeyP' || code === 'Escape') {
        this.callbacks.onPauseToggle?.();
        return;
      }
      if (code === 'KeyH' && this.playing) {
        this.callbacks.onHorn?.();
      }
    }
    this.keys.add(code);
  }

  _handleKeyUp(code) {
    this.keys.delete(code);
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this._handleKeyDown(code, e.repeat);
    });

    window.addEventListener('keyup', (e) => this._handleKeyUp(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // Receive forwarded keyboard events from parent Arcade Hub wrapper (keeps controls working in Fullscreen!)
    window.addEventListener('message', (e) => {
      if (!e.data) return;
      if (e.data.type === 'GOA_KEY') {
        if (e.data.eventType === 'keydown') {
          this._handleKeyDown(e.data.code, Boolean(e.data.repeat));
        } else if (e.data.eventType === 'keyup') {
          this._handleKeyUp(e.data.code);
        }
      } else if (e.data.type === 'FULLSCREEN_CHANGE') {
        window.focus();
      }
    });

    // Grab focus when clicking inside the game canvas
    window.addEventListener('pointerdown', () => window.focus(), { passive: true });
  }

  _bindTouch() {
    const map = [
      ['touch-left', 'left'],
      ['touch-right', 'right'],
      ['touch-gas', 'gas'],
      ['touch-brake', 'brake'],
      ['touch-nitro', 'nitro']
    ];

    for (const [id, prop] of map) {
      const el = document.getElementById(id);
      if (!el) continue;

      const down = (e) => {
        e.preventDefault();
        this.isMobileTouch = true;
        this.syncTouchVisibility();
        this.touch[prop] = true;
        el.classList.add('pressed');
      };
      const up = (e) => {
        e.preventDefault();
        this.touch[prop] = false;
        el.classList.remove('pressed');
      };

      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    }

    window.addEventListener(
      'touchstart',
      () => {
        if (!this.isMobileTouch) {
          this.isMobileTouch = true;
          this.syncTouchVisibility();
        }
      },
      { passive: true }
    );
  }

  getState() {
    const throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas ? 1 : 0;
    const brake =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('Space') || this.touch.brake
        ? 1
        : 0;
    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right) steer += 1;
    const nitro =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.nitro;

    return { throttle, brake, steer, nitro };
  }
}
