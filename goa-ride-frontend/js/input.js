/**
 * Goa Ride V10 Input Manager:
 * - Desktop: WASD / Arrow Keys, Space (Brake), Shift (Nitro Boost), T (Day/Sunset/Night), H (Horn), P / Esc (Pause)
 * - Mobile / Tablet ONLY: Automatically detects touch devices (`ontouchstart` / coarse pointer)
 *   and renders LARGE ergonomic bottom-left (◀ ▶) and bottom-right (⚡ / ▼ ▲) thumb zones with:
 *   • True multi-touch hit-testing across all active `e.touches` (simultaneous Steer + Gas + Nitro!)
 *   • Seamless thumb-sliding between ◀ and ▶ without lifting your finger or losing steering
 *   • Generous +12px invisible touch hit-slop around every button so arrow controls never miss!
 */
export class GoaInput {
  constructor(touchContainer, callbacks = {}) {
    this.touchContainer = touchContainer;
    this.callbacks = callbacks;

    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    this.activePointers = new Map(); // pointerId -> prop (for non-touch / mouse / DevTools emulation)
    this._isMobileUA = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent || '');
    this.isMobileTouch =
      this._isMobileUA ||
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      (navigator.maxTouchPoints || 0) > 0;
    this.playing = false;

    this._buttons = [];
    this._cachedRects = [];
    this._bindKeyboard();
    this._bindTouch();
    this.syncTouchVisibility();

    window.addEventListener('resize', () => this._refreshButtonRects(), { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(() => this._refreshButtonRects(), 120), { passive: true });

    // Activate touch controls automatically on the very first screen touch anywhere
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

  setPlaying(isPlaying) {
    this.playing = isPlaying;
    if (!isPlaying) {
      this.keys.clear();
      this.activePointers.clear();
      this._clearTouchState();
    }
    this.syncTouchVisibility();
  }

  _clearTouchState() {
    this.touch.left = false;
    this.touch.right = false;
    this.touch.gas = false;
    this.touch.brake = false;
    this.touch.nitro = false;
    for (const b of this._buttons) {
      b.el.classList.remove('pressed');
    }
  }

  syncTouchVisibility() {
    if (!this.touchContainer) return;
    const show = this.playing && this.isMobileTouch;
    this.touchContainer.classList.toggle('hidden', !show);
    if (show) this._refreshButtonRects();
  }

  _refreshButtonRects() {
    this._cachedRects = this._buttons.map((b) => {
      const r = b.el.getBoundingClientRect();
      return { prop: b.prop, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
    });
  }

  _handleKeyDown(code, repeat = false) {
    // Hide mobile touch overlay only when physical desktop keyboard keys are actively pressed on non-mobile UAs
    if (this.isMobileTouch && !this._isMobileUA && !repeat) {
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
      if (code === 'KeyC' && this.playing) {
        this.callbacks.onCameraCycle?.();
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
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.activePointers.clear();
      this._clearTouchState();
    });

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

    window.addEventListener('pointerdown', () => window.focus(), { passive: true });
  }

  _syncTouchVisuals() {
    for (const b of this._buttons) {
      b.el.classList.toggle('pressed', Boolean(this.touch[b.prop]));
    }
  }

  /**
   * Evaluates ALL active multi-touch fingers simultaneously against the 5 large control pads
   * (with +12px generous hit-slop) so thumbs can slide smoothly between ◀ and ▶ without ever
   * losing control and can press Gas + Nitro + Steer simultaneously!
   */
  _evaluateTouches(touchList, refreshRects = false) {
    if (!touchList || typeof touchList.length !== 'number') return;
    if (refreshRects || !this._cachedRects.length || this._cachedRects[0].w === 0) {
      this._refreshButtonRects();
    }
    const next = { left: false, right: false, gas: false, brake: false, nitro: false };
    const slop = 14;

    for (let i = 0; i < touchList.length; i++) {
      const t = touchList[i];
      const tx = t.clientX;
      const ty = t.clientY;
      let matched = false;
      for (let j = 0; j < this._cachedRects.length; j++) {
        const r = this._cachedRects[j];
        if (r.w === 0 || r.h === 0) continue;
        if (tx >= r.left - slop && tx <= r.right + slop && ty >= r.top - slop && ty <= r.bottom + slop) {
          next[r.prop] = true;
          matched = true;
        }
      }
      // Instant direct-target fallback if browser reports a touch before layout settles
      if (!matched && t.target && typeof t.target.closest === 'function') {
        const btn = t.target.closest('.touch-btn');
        if (btn) {
          const found = this._buttons.find((b) => b.el === btn);
          if (found) next[found.prop] = true;
        }
      }
    }

    this.touch.left = next.left;
    this.touch.right = next.right;
    this.touch.gas = next.gas;
    this.touch.brake = next.brake;
    this.touch.nitro = next.nitro;
    this._syncTouchVisuals();
  }

  _recomputeFromPointers() {
    const next = { left: false, right: false, gas: false, brake: false, nitro: false };
    for (const prop of this.activePointers.values()) {
      next[prop] = true;
    }
    this.touch.left = next.left;
    this.touch.right = next.right;
    this.touch.gas = next.gas;
    this.touch.brake = next.brake;
    this.touch.nitro = next.nitro;
    this._syncTouchVisuals();
  }

  _bindTouch() {
    const map = [
      ['touch-left', 'left'],
      ['touch-right', 'right'],
      ['touch-gas', 'gas'],
      ['touch-brake', 'brake'],
      ['touch-nitro', 'nitro']
    ];

    this._buttons = [];
    for (const [id, prop] of map) {
      const el = document.getElementById(id);
      if (el) this._buttons.push({ el, prop });
    }

    if (this.touchContainer) {
      // 1. Native Multi-Touch Engine (zero layout-thrash on touchmove + zero-drop thumb sliding!)
      const onTouchStart = (e) => {
        if (!this.playing) return;
        e.preventDefault();
        if (!this.isMobileTouch) {
          this.isMobileTouch = true;
          this.syncTouchVisibility();
        }
        this._evaluateTouches(e.touches, true);
      };
      const onTouchMoveOrEnd = (e) => {
        if (!this.playing) return;
        e.preventDefault();
        this._evaluateTouches(e.touches, false);
      };
      this.touchContainer.addEventListener('touchstart', onTouchStart, { passive: false });
      this.touchContainer.addEventListener('touchmove', onTouchMoveOrEnd, { passive: false });
      this.touchContainer.addEventListener('touchend', onTouchMoveOrEnd, { passive: false });
      this.touchContainer.addEventListener('touchcancel', onTouchMoveOrEnd, { passive: false });
    }

    // 2. PointerEvent fallback (works cleanly for stylus, mouse-emulated touch, and DevTools mobile mode!)
    for (const { el, prop } of this._buttons) {
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return; // Handled natively by multi-touch above
        e.preventDefault();
        this.isMobileTouch = true;
        this.syncTouchVisibility();
        try { el.setPointerCapture(e.pointerId); } catch {}
        this.activePointers.set(e.pointerId, prop);
        this._recomputeFromPointers();
      });

      el.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || !this.activePointers.has(e.pointerId)) return;
        const slop = 12;
        const tx = e.clientX;
        const ty = e.clientY;
        let hit = null;
        for (const b of this._buttons) {
          const r = b.el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (tx >= r.left - slop && tx <= r.right + slop && ty >= r.top - slop && ty <= r.bottom + slop) {
            hit = b.prop;
            break;
          }
        }
        if (hit && this.activePointers.get(e.pointerId) !== hit) {
          this.activePointers.set(e.pointerId, hit);
          this._recomputeFromPointers();
        }
      });

      const endPtr = (e) => {
        if (e.pointerType === 'touch') return;
        if (this.activePointers.has(e.pointerId)) {
          e.preventDefault();
          this.activePointers.delete(e.pointerId);
          this._recomputeFromPointers();
        }
      };
      el.addEventListener('pointerup', endPtr);
      el.addEventListener('pointercancel', endPtr);
      el.addEventListener('lostpointercapture', endPtr);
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
