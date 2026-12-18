// ClipDeck Persistent Text Input Controller
// Solves mobile virtual keyboard dismissal after 1 keystroke:
// The <input id="cd-stable-text-input"> is mounted ONCE in index.html outside all inspector/canvas/timeline re-renders,
// never recreated via innerHTML, never blurred on keystrokes, and never overwritten while focused.

class PersistentTextDock {
  constructor() {
    this.wrapEl = null;
    this.inputEl = null;
    this.doneBtn = null;
    this.modeLabelEl = null;
    this.activeHandler = null; // { mode, layerId, onSnapshot, onChange }
    this.hasSnapshottedThisFocus = false;
  }

  init() {
    this.wrapEl = document.getElementById('persistent-text-bar');
    this.inputEl = document.getElementById('cd-stable-text-input');
    this.doneBtn = document.getElementById('cd-stable-text-done');
    this.modeLabelEl = document.getElementById('cd-stable-text-label');

    if (!this.inputEl) return;

    this.inputEl.addEventListener('focus', () => {
      this.hasSnapshottedThisFocus = false;
    });

    // Pure input listener: updates active layer text WITHOUT rebuilding any inspector/DOM around this input!
    this.inputEl.addEventListener('input', () => {
      if (!this.activeHandler) return;
      if (!this.hasSnapshottedThisFocus) {
        this.activeHandler.onSnapshot?.();
        this.hasSnapshottedThisFocus = true;
      }
      this.activeHandler.onChange?.(this.inputEl.value);
    });

    this.doneBtn?.addEventListener('click', () => {
      this.inputEl.blur();
      this.hide();
    });
  }

  isFocused() {
    return Boolean(this.inputEl && document.activeElement === this.inputEl);
  }

  /**
   * Binds the persistent input to a specific text layer without destroying/remounting the DOM input.
   */
  bind({ mode, layerId, value, label = 'Edit Text', onSnapshot, onChange, autoFocus = false }) {
    if (!this.wrapEl || !this.inputEl) return;
    const isSameLayer = this.activeHandler && this.activeHandler.mode === mode && this.activeHandler.layerId === layerId;
    this.activeHandler = { mode, layerId, onSnapshot, onChange };

    if (this.modeLabelEl) this.modeLabelEl.textContent = label;
    this.wrapEl.classList.remove('is-hidden');

    // CRITICAL: Never clobber input.value while the user is actively typing/erasing in it!
    if (!this.isFocused() || !isSameLayer) {
      if (this.inputEl.value !== (value ?? '')) {
        this.inputEl.value = value ?? '';
      }
      this.hasSnapshottedThisFocus = false;
    }

    if (autoFocus && !this.isFocused()) {
      this.inputEl.focus();
    }
  }

  hide() {
    if (!this.wrapEl) return;
    this.activeHandler = null;
    this.wrapEl.classList.add('is-hidden');
  }
}

export const textDock = new PersistentTextDock();
