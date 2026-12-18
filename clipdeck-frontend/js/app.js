// ClipDeck v2 Application Bootstrap
// Home Screen (3 cards: Video, Photo, Collage) -> Dedicated Editor Views + Back to Home + Persistent Text Dock.

import { store } from './state.js';
import { icon } from './icons.js';
import { showToast } from './utils.js';
import { textDock } from './text-dock.js';
import { VideoEditorController } from './video-editor.js';
import { PhotoEditorController } from './photo-editor.js';
import { CollageController } from './collage.js';
import { ExportModalController } from './exporter.js';

const MODE_TITLES = {
  video: 'Video Maker',
  photo: 'Photo Editor',
  collage: 'Collage'
};

function hasUnsavedWork() {
  const v = store.getProject('video');
  const p = store.getProject('photo');
  const c = store.getProject('collage');
  return Boolean(v?.clips?.length || p?.mediaId || c?.cells?.some((cell) => cell?.mediaId));
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  let reloading = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  // Auto-refresh cleanly when a newer Service Worker takes control (without losing active edits)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    if (hasUnsavedWork()) {
      showToast('ClipDeck updated — refresh after saving to load new version', 3600);
      return;
    }
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
      // Proactively check for fresh deploys on open and whenever the PWA returns to foreground
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          reg.update().catch(() => {});
        }
      });
    }).catch((err) => {
      console.warn('[ClipDeck] SW registration skipped:', err?.message || err);
    });
  });
}

function initIcons() {
  document.getElementById('btn-back-home').innerHTML = icon('back', 'cd-ico');
  document.getElementById('btn-undo').innerHTML = icon('undo', 'cd-ico');
  document.getElementById('btn-redo').innerHTML = icon('redo', 'cd-ico');
  document.getElementById('btn-export-ico').innerHTML = icon('export', 'cd-ico cd-ico-sm');

  document.getElementById('home-ico-video').innerHTML = icon('clapper', 'cd-ico cd-ico-home');
  document.getElementById('home-ico-photo').innerHTML = icon('photo', 'cd-ico cd-ico-home');
  document.getElementById('home-ico-collage').innerHTML = icon('grid', 'cd-ico cd-ico-home');
}

function updateUndoRedoButtons() {
  const undoBtn = document.getElementById('btn-undo');
  const redoBtn = document.getElementById('btn-redo');
  undoBtn.disabled = !store.canUndo(store.activeMode);
  redoBtn.disabled = !store.canRedo(store.activeMode);
}

function dismissSplash() {
  const splash = document.getElementById('cd-splash');
  if (!splash) return;
  const hide = () => {
    if (splash.classList.contains('is-done')) return;
    splash.classList.add('is-done');
    setTimeout(() => { splash.remove(); }, 420);
  };
  // Allow tapping splash to dismiss immediately, otherwise auto-dismiss after animation (~2.05s)
  splash.addEventListener('click', hide, { once: true });
  setTimeout(hide, 2050);
}

function bootstrap() {
  registerServiceWorker();
  initIcons();
  textDock.init();
  dismissSplash();

  let exportModal = null;
  const videoCtrl = new VideoEditorController({ onOpenExport: () => exportModal?.open('video') });
  const photoCtrl = new PhotoEditorController();
  const collageCtrl = new CollageController();

  exportModal = new ExportModalController({
    video: videoCtrl,
    photo: photoCtrl,
    collage: collageCtrl
  });

  const controllers = { video: videoCtrl, photo: photoCtrl, collage: collageCtrl };

  const homeScreen = document.getElementById('screen-home');
  const editorHeader = document.getElementById('editor-header');
  const editorTitle = document.getElementById('editor-mode-title');
  const modeViews = {
    video: document.getElementById('mode-video'),
    photo: document.getElementById('mode-photo'),
    collage: document.getElementById('mode-collage')
  };

  function openHome() {
    if (store.activeScreen !== 'home') {
      controllers[store.activeScreen]?.onDeactivate?.();
    }
    textDock.hide();
    store.activeScreen = 'home';
    homeScreen.classList.add('is-active');
    editorHeader.classList.add('is-hidden');
    Object.values(modeViews).forEach((el) => el.classList.remove('is-active'));
  }

  function openMode(nextMode) {
    if (!modeViews[nextMode]) return;
    if (store.activeScreen !== 'home' && store.activeScreen !== nextMode) {
      controllers[store.activeScreen]?.onDeactivate?.();
    }
    store.activeScreen = nextMode;
    store.activeMode = nextMode;

    homeScreen.classList.remove('is-active');
    editorHeader.classList.remove('is-hidden');
    editorTitle.textContent = MODE_TITLES[nextMode] || 'ClipDeck';

    Object.entries(modeViews).forEach(([k, el]) => {
      el.classList.toggle('is-active', k === nextMode);
    });

    controllers[nextMode]?.onActivate?.();
    updateUndoRedoButtons();
  }

  // Home 3-card click wiring (Video, Photo, Collage)
  document.querySelectorAll('.home-card[data-open-mode]').forEach((card) => {
    card.addEventListener('click', () => openMode(card.dataset.openMode));
  });

  // Back button to return to the 3-card Home Screen
  document.getElementById('btn-back-home').addEventListener('click', () => openHome());

  // Undo / Redo buttons
  document.getElementById('btn-undo').addEventListener('click', () => {
    if (store.undo(store.activeMode)) {
      showToast('Undid last action');
      updateUndoRedoButtons();
    }
  });

  document.getElementById('btn-redo').addEventListener('click', () => {
    if (store.redo(store.activeMode)) {
      showToast('Redid action');
      updateUndoRedoButtons();
    }
  });

  // Export button
  document.getElementById('btn-export-open').addEventListener('click', () => {
    exportModal.open(store.activeMode);
  });

  // Global keyboard shortcuts — CRITICAL: Always return early if event target is INPUT / TEXTAREA / contentEditable!
  window.addEventListener('keydown', (e) => {
    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      return;
    }
    if (store.activeScreen === 'home') return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        if (store.redo(store.activeMode)) showToast('Redid action');
      } else {
        if (store.undo(store.activeMode)) showToast('Undid last action');
      }
      updateUndoRedoButtons();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      if (store.redo(store.activeMode)) showToast('Redid action');
      updateUndoRedoButtons();
    } else if (e.code === 'Space' && store.activeScreen === 'video') {
      e.preventDefault();
      videoCtrl.togglePlay();
    }
  });

  store.subscribe(() => updateUndoRedoButtons());
  openHome();

  window.__CLIPDECK__ = { store, controllers, exportModal, openHome, openMode };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
