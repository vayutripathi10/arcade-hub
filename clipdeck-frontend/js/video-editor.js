// ClipDeck v2 Mode 1: Video Maker (Hard 300s / 5:00 Max Duration)
// Full toolset: Shared Filters, Trim, Split, Speed/Playback Speed, Interactive Crop, Client-Side Reverse,
// PIP Secondary Track, Volume (0-200%), Background/Colors, HD Quality Enhancer, Edge-Blend Remover,
// Persistent-Input Text, Stickers, and Compress Preset with live MB estimate.

import {
  COMPACT_RECOMMEND_SECONDS,
  MAX_PROJECT_MEDIA_BYTES,
  MAX_VIDEO_CLIPS,
  MAX_VIDEO_DURATION,
  MAX_VIDEO_FILE_BYTES,
  SOFT_WARN_FILE_BYTES,
  createClipItem,
  createDefaultAdjust,
  createDefaultCrop,
  findClipAtTime,
  getClipEffectiveDuration,
  getMedia,
  getRemainingVideoDuration,
  getVideoProjectDuration,
  getVideoProjectMediaBytes,
  registerMedia,
  store
} from './state.js';
import {
  BG_GRADIENTS,
  BG_SWATCHES,
  BLUR_LEVELS,
  CANVAS_EFFECTS,
  COMPRESS_PRESETS,
  CROP_RATIOS,
  EMOJI_STICKERS,
  TEXT_ANIMATIONS,
  TEXT_FONTS,
  VECTOR_SHAPES,
  clamp,
  decodeAudioFile,
  escapeHtml,
  estimateExportMB,
  fitFrameToStage,
  formatTime,
  generateImageThumbnail,
  generateVideoThumbnails,
  getPreviewDimensions,
  loadImageFromUrl,
  loadVideoFromUrl,
  showToast,
  uid
} from './utils.js';
import {
  HD_ENHANCE_MODES,
  buildSharedCanvasFilter,
  renderSharedAdjustControls,
  renderSharedFilterStrip
} from './filters.js';
import { icon } from './icons.js';
import { renderVideoFrame, renderVideoOverlaysOnly } from './renderer.js';
import { TimelineController } from './timeline.js';
import { textDock } from './text-dock.js';
import { reverseVideoClip } from './reverser.js';

const VE_DOCK_TOOLS = [
  { id: 'trim', label: 'Trim', ico: 'trim' },
  { id: 'split', label: 'Split', ico: 'split' },
  { id: 'speed', label: 'Speed', ico: 'speed' },
  { id: 'crop', label: 'Crop', ico: 'crop' },
  { id: 'reverse', label: 'Reverse', ico: 'reverse' },
  { id: 'pip', label: 'PIP', ico: 'pip' },
  { id: 'volume', label: 'Volume', ico: 'volume' },
  { id: 'bg', label: 'Bg/Color', ico: 'canvas' },
  { id: 'adjust', label: 'Adjust', ico: 'adjust' },
  { id: 'hd', label: 'Enhance', ico: 'hd' },
  { id: 'remover', label: 'Remover', ico: 'markRemove' },
  { id: 'text', label: 'Text', ico: 'text' },
  { id: 'sticker', label: 'Sticker', ico: 'sticker' },
  { id: 'compress', label: 'Compress', ico: 'compress' }
];

const PREVIEW_SPEEDS = [0.5, 1, 1.5, 2];

export class VideoEditorController {
  constructor({ onOpenExport } = {}) {
    this.onOpenExport = onOpenExport;
    this.stageWrap = document.getElementById('ve-stage-wrap');
    this.canvasFrame = document.getElementById('ve-canvas-frame');
    this.hwStage = document.getElementById('ve-hw-stage');
    this.canvas = document.getElementById('ve-canvas');
    // GPU hardware-accelerated transparent overlay context (never use willReadFrequently: true!)
    this.ctx = this.canvas.getContext('2d', { alpha: true });
    this.hwVideoMountedEl = null;
    this.overlayCanvasClear = false;
    this.stageBadge = document.getElementById('ve-stage-badge');
    this.stageHint = document.getElementById('ve-stage-hint');
    this.limitBanner = document.getElementById('ve-limit-banner');
    this.emptyState = document.getElementById('ve-empty-state');
    this.playBtn = document.getElementById('ve-play-btn');
    this.previewSpeedBtn = document.getElementById('ve-preview-speed-btn');
    this.timecodeEl = document.getElementById('ve-timecode');
    this.filterStripEl = document.getElementById('ve-filter-strip');
    this.inspectorEl = document.getElementById('ve-inspector');
    this.inspectorTitle = document.getElementById('ve-inspector-title');
    this.inspectorBody = document.getElementById('ve-inspector-body');
    this.inspectorClose = document.getElementById('ve-inspector-close');
    this.toolDock = document.getElementById('ve-tool-dock');

    this.mediaInput = document.getElementById('input-ve-media');
    this.audioInput = document.getElementById('input-ve-audio');
    this.stickerInput = document.getElementById('input-ve-sticker');
    this.pipInput = document.getElementById('input-ve-pip');

    this.currentTime = 0;
    this.isPlaying = false;
    this.rafId = null;
    this.lastFrameTs = 0;
    this.activeTool = null;

    this.selectedClipId = null;
    this.selectedPipId = null;
    this.selectedTextId = null;
    this.selectedStickerId = null;
    this.selectedMarkId = null;
    this.selectedAudioId = null;

    this.markDrawMode = 'box';
    this.markBrushSize = 0.048;
    this.markFeather = 7;
    this.draftMark = null;
    this.dragState = null;
    this.pinchState = null;
    this.limitTimer = null;

    // Reverse job status
    this.reverseJob = null; // { abortCtrl, pct, msg }

    // Live audio players & playback clock tracking
    this.activeAudioEls = new Map();
    this.activePlayingVideoEl = null;
    this.activeClipIdPlaying = null;
    this.activePipVideos = new Set();
    this.lastRenderedVideoTime = -1;
    this.lastTimecodeStr = '';
    this.lastTimelineScrollTs = 0;

    this.timeline = new TimelineController({
      onSeek: (t, opts) => this.seek(t, opts),
      onSelectClip: (clipId) => {
        this.selectedClipId = clipId;
        this.refreshAll();
      },
      onSelectOverlay: (kind, id) => {
        if (kind === 'text') {
          this.selectedTextId = id;
          this.openTool('text');
        } else if (kind === 'sticker') {
          this.selectedStickerId = id;
          this.openTool('sticker');
        } else if (kind === 'mark') {
          this.selectedMarkId = id;
          this.openTool('remover');
        } else if (kind === 'pip') {
          this.selectedPipId = id;
          this.openTool('pip');
        }
        this.refreshAll();
      },
      onSelectAudio: (audioId) => {
        this.selectedAudioId = audioId;
        this.openTool('volume');
        this.refreshAll();
      },
      onAddClip: () => this.mediaInput?.click(),
      onTrimEnd: () => {
        this.clampPlayhead();
        this.refreshAll();
      },
      onLimitHit: () => this.showLimitNotice('5:00 (300s) maximum timeline duration reached.'),
      getCurrentTime: () => this.currentTime,
      getSelection: () => ({
        clipId: this.selectedClipId,
        pipId: this.selectedPipId,
        overlayId: this.selectedTextId || this.selectedStickerId,
        markId: this.selectedMarkId,
        audioId: this.selectedAudioId
      })
    });

    this.initUI();
    this.bindEvents();
    this.resizeCanvas();
    this.refreshAll();
  }

  initUI() {
    this.playBtn.innerHTML = icon('play', 'cd-ico cd-ico-sm');
    document.getElementById('ve-zoom-out').innerHTML = icon('zoomOut', 'cd-ico cd-ico-sm');
    document.getElementById('ve-zoom-in').innerHTML = icon('zoomIn', 'cd-ico cd-ico-sm');
    this.inspectorClose.innerHTML = icon('close', 'cd-ico cd-ico-sm');

    this.toolDock.innerHTML = VE_DOCK_TOOLS.map((t) =>
      `<button type="button" class="dock-btn" data-tool="${t.id}" id="ve-dock-${t.id}">${icon(t.ico, 'cd-ico')}<span>${t.label}</span></button>`
    ).join('');
  }

  showLimitNotice(message) {
    if (!this.limitBanner) return;
    this.limitBanner.textContent = message;
    this.limitBanner.classList.remove('is-hidden');
    clearTimeout(this.limitTimer);
    this.limitTimer = setTimeout(() => {
      this.limitBanner.classList.add('is-hidden');
    }, 3600);
    showToast(message, 2600);
  }

  bindEvents() {
    document.getElementById('ve-empty-import-media').addEventListener('click', () => this.mediaInput.click());
    document.getElementById('ve-empty-add-blank').addEventListener('click', () => this.addBlankClip());
    document.getElementById('ve-add-clip-btn').addEventListener('click', () => this.mediaInput.click());
    document.getElementById('ve-zoom-out').addEventListener('click', () => this.timeline.zoomOut());
    document.getElementById('ve-zoom-in').addEventListener('click', () => this.timeline.zoomIn());

    this.previewSpeedBtn.addEventListener('click', () => {
      const p = store.getProject('video');
      const idx = PREVIEW_SPEEDS.indexOf(p.previewSpeed || 1);
      const next = PREVIEW_SPEEDS[(idx + 1) % PREVIEW_SPEEDS.length];
      store.mutate('video', (proj) => { proj.previewSpeed = next; }, { recordHistory: false });
      showToast(`Preview playback speed: ${next}x`);
    });

    this.playBtn.addEventListener('click', () => this.togglePlay());
    this.inspectorClose.addEventListener('click', () => this.closeInspector());

    this.toolDock.addEventListener('click', (e) => {
      const btn = e.target.closest('.dock-btn');
      if (!btn) return;
      const toolId = btn.dataset.tool;
      if (toolId === 'split') {
        this.splitAtPlayhead();
        return;
      }
      if (this.activeTool === toolId) this.closeInspector();
      else this.openTool(toolId);
    });

    this.mediaInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length) await this.importMediaFiles(files);
    });

    this.audioInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.importAudioFile(file);
    });

    this.stickerInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.importCustomSticker(file);
    });

    this.pipInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.importPipMedia(file);
    });

    this.bindCanvasPointerEvents();

    store.subscribe((reason, mode) => {
      if (mode !== 'video' && reason !== 'undo' && reason !== 'redo') return;
      if (store.activeScreen !== 'video') return;

      // CRITICAL FIX: While user is typing/erasing text, ONLY redraw preview canvas & update timeline label.
      // Never rebuild inspector DOM or steal focus / dismiss mobile keyboard!
      if (reason === 'text-input' || textDock.isFocused()) {
        this.renderPreview();
        const selTxt = store.getProject('video').textLayers.find((t) => t.id === this.selectedTextId);
        if (selTxt) this.timeline.updateTextOverlayLabel(selTxt.id, selTxt.text);
        return;
      }

      this.ensureValidSelection();
      this.clampPlayhead();
      this.resizeCanvas();
      this.refreshAll();
    });

    window.addEventListener('resize', () => {
      if (store.activeScreen === 'video') {
        this.resizeCanvas();
        this.renderPreview();
      }
    });
  }

  bindCanvasPointerEvents() {
    const getNormCoords = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
        y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
      };
    };

    // Two-finger pinch gesture on canvas for PIP scale or interactive Crop zoom
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (this.activeTool === 'pip' && this.selectedPipId) {
          const pip = store.getProject('video').pipLayers.find((p) => p.id === this.selectedPipId);
          if (pip) {
            store.snapshot('video');
            this.pinchState = { kind: 'pip', id: pip.id, startDist: dist, origScale: pip.scale || 0.36 };
          }
        } else if (this.activeTool === 'crop') {
          const clip = this.getSelectedClip();
          if (clip) {
            store.snapshot('video');
            const c = clip.crop || createDefaultCrop();
            this.pinchState = { kind: 'crop', clipId: clip.id, startDist: dist, origW: c.w, origH: c.h, cx: c.x + c.w / 2, cy: c.y + c.h / 2 };
          }
        }
      }
    }, { passive: true });

    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && this.pinchState) {
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const factor = dist / Math.max(12, this.pinchState.startDist);
        if (this.pinchState.kind === 'pip') {
          store.mutate('video', (p) => {
            const pip = p.pipLayers.find((x) => x.id === this.pinchState.id);
            if (pip) pip.scale = clamp(Number((this.pinchState.origScale * factor).toFixed(3)), 0.15, 0.85);
          }, { recordHistory: false });
        } else if (this.pinchState.kind === 'crop') {
          store.mutate('video', (p) => {
            const clip = p.clips.find((x) => x.id === this.pinchState.clipId);
            if (!clip) return;
            const nw = clamp(this.pinchState.origW / factor, 0.2, 1);
            const nh = clamp(this.pinchState.origH / factor, 0.2, 1);
            clip.crop = {
              ...(clip.crop || createDefaultCrop()),
              x: clamp(this.pinchState.cx - nw / 2, 0, 1 - nw),
              y: clamp(this.pinchState.cy - nh / 2, 0, 1 - nh),
              w: nw,
              h: nh
            };
          }, { recordHistory: false });
        }
      }
    }, { passive: true });

    this.canvas.addEventListener('touchend', () => { this.pinchState = null; }, { passive: true });

    this.canvas.addEventListener('pointerdown', (e) => {
      const project = store.getProject('video');
      if (!project.clips.length) return;
      const pt = getNormCoords(e);

      // 1. Mark Remover drawing
      if (this.activeTool === 'remover') {
        this.canvas.setPointerCapture(e.pointerId);
        this.pause();
        this.draftMark = this.markDrawMode === 'box'
          ? { type: 'box', startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, w: 0.01, h: 0.01 }
          : { type: 'brush', brushSize: this.markBrushSize, points: [pt] };
        this.renderPreview();
        return;
      }

      // 2. Interactive Crop box drag/resize
      if (this.activeTool === 'crop') {
        const clip = this.getSelectedClip();
        if (clip) {
          this.canvas.setPointerCapture(e.pointerId);
          this.pause();
          const c = clip.crop || createDefaultCrop();
          const corners = [
            ['tl', c.x, c.y], ['tr', c.x + c.w, c.y],
            ['bl', c.x, c.y + c.h], ['br', c.x + c.w, c.y + c.h]
          ];
          const hitCorner = corners.find(([, cx, cy]) => Math.hypot(pt.x - cx, pt.y - cy) < 0.07);
          store.snapshot('video');
          this.dragState = {
            kind: 'crop',
            clipId: clip.id,
            handle: hitCorner ? hitCorner[0] : 'move',
            startX: pt.x,
            startY: pt.y,
            orig: { ...c }
          };
          return;
        }
      }

      // 3. Hit-test Text overlays
      const hitText = this.hitTestOverlay(project.textLayers, pt, this.currentTime);
      if (hitText) {
        this.canvas.setPointerCapture(e.pointerId);
        this.selectedTextId = hitText.id;
        this.selectedStickerId = null;
        store.snapshot('video');
        this.dragState = { kind: 'text', id: hitText.id, offsetX: hitText.x - pt.x, offsetY: hitText.y - pt.y };
        if (this.activeTool !== 'text') this.openTool('text');
        this.renderPreview();
        return;
      }

      // 4. Hit-test Stickers
      const hitSticker = this.hitTestOverlay(project.stickerLayers, pt, this.currentTime);
      if (hitSticker) {
        this.canvas.setPointerCapture(e.pointerId);
        this.selectedStickerId = hitSticker.id;
        this.selectedTextId = null;
        store.snapshot('video');
        this.dragState = { kind: 'sticker', id: hitSticker.id, offsetX: hitSticker.x - pt.x, offsetY: hitSticker.y - pt.y };
        if (this.activeTool !== 'sticker') this.openTool('sticker');
        this.renderPreview();
        return;
      }

      // 5. Hit-test PIP layers
      const hitPip = this.hitTestOverlay(project.pipLayers, pt, this.currentTime, 0.2);
      if (hitPip) {
        this.canvas.setPointerCapture(e.pointerId);
        this.selectedPipId = hitPip.id;
        store.snapshot('video');
        this.dragState = { kind: 'pip', id: hitPip.id, offsetX: hitPip.x - pt.x, offsetY: hitPip.y - pt.y };
        if (this.activeTool !== 'pip') this.openTool('pip');
        this.renderPreview();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.draftMark && !this.dragState) return;
      const pt = getNormCoords(e);

      if (this.draftMark) {
        if (this.draftMark.type === 'box') {
          this.draftMark.x = Math.min(this.draftMark.startX, pt.x);
          this.draftMark.y = Math.min(this.draftMark.startY, pt.y);
          this.draftMark.w = Math.max(0.02, Math.abs(pt.x - this.draftMark.startX));
          this.draftMark.h = Math.max(0.02, Math.abs(pt.y - this.draftMark.startY));
        } else {
          this.draftMark.points.push(pt);
        }
        this.renderPreview();
        return;
      }

      if (this.dragState.kind === 'crop') {
        const dx = pt.x - this.dragState.startX;
        const dy = pt.y - this.dragState.startY;
        const o = this.dragState.orig;
        store.mutate('video', (p) => {
          const clip = p.clips.find((x) => x.id === this.dragState.clipId);
          if (!clip) return;
          let { x, y, w, h } = o;
          if (this.dragState.handle === 'move') {
            x = clamp(o.x + dx, 0, 1 - o.w);
            y = clamp(o.y + dy, 0, 1 - o.h);
          } else if (this.dragState.handle === 'br') {
            w = clamp(o.w + dx, 0.18, 1 - o.x);
            h = clamp(o.h + dy, 0.18, 1 - o.y);
          } else if (this.dragState.handle === 'tl') {
            x = clamp(o.x + dx, 0, o.x + o.w - 0.18);
            y = clamp(o.y + dy, 0, o.y + o.h - 0.18);
            w = o.x + o.w - x;
            h = o.y + o.h - y;
          } else if (this.dragState.handle === 'tr') {
            y = clamp(o.y + dy, 0, o.y + o.h - 0.18);
            w = clamp(o.w + dx, 0.18, 1 - o.x);
            h = o.y + o.h - y;
          } else if (this.dragState.handle === 'bl') {
            x = clamp(o.x + dx, 0, o.x + o.w - 0.18);
            w = o.x + o.w - x;
            h = clamp(o.h + dy, 0.18, 1 - o.y);
          }
          clip.crop = { ...o, x, y, w, h, ratio: 'free' };
        }, { recordHistory: false, reason: 'drag-crop' });
        return;
      }

      store.mutate('video', (proj) => {
        const list = this.dragState.kind === 'text' ? proj.textLayers
          : this.dragState.kind === 'sticker' ? proj.stickerLayers
          : proj.pipLayers;
        const item = list.find((it) => it.id === this.dragState.id);
        if (!item) return;
        item.x = clamp(pt.x + this.dragState.offsetX, 0.04, 0.96);
        item.y = clamp(pt.y + this.dragState.offsetY, 0.04, 0.96);
      }, { recordHistory: false, reason: 'drag-overlay' });
    });

    const finishPointer = (e) => {
      if (this.draftMark) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
        const project = store.getProject('video');
        const total = Math.max(1, getVideoProjectDuration(project));
        const activeClipInfo = findClipAtTime(project.clips, this.currentTime);
        const startT = activeClipInfo ? Number(activeClipInfo.start.toFixed(2)) : 0;
        const endT = activeClipInfo ? Number(activeClipInfo.end.toFixed(2)) : Number(total.toFixed(2));
        const draft = this.draftMark;
        this.draftMark = null;

        const valid = draft.type === 'box' ? (draft.w >= 0.025 && draft.h >= 0.02) : (draft.points.length >= 1);
        if (valid) {
          const newRegion = {
            id: uid('mark'),
            type: draft.type,
            x: draft.x ?? 0, y: draft.y ?? 0, w: draft.w ?? 0, h: draft.h ?? 0,
            points: draft.points || [],
            brushSize: this.markBrushSize,
            feather: this.markFeather,
            startTime: startT,
            endTime: endT
          };
          store.mutate('video', (proj) => proj.markRegions.push(newRegion));
          this.selectedMarkId = newRegion.id;
          showToast('Mark removal region applied live');
        }
        this.renderPreview();
      }
      if (this.dragState) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
        this.dragState = null;
      }
    };

    this.canvas.addEventListener('pointerup', finishPointer);
    this.canvas.addEventListener('pointercancel', finishPointer);
  }

  hitTestOverlay(list, pt, time, radius = 0.15) {
    if (!list?.length) return null;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (time < (it.startTime ?? 0) || time > (it.endTime ?? Infinity)) continue;
      if (Math.abs(pt.x - (it.x ?? 0.5)) <= radius && Math.abs(pt.y - (it.y ?? 0.5)) <= radius * 0.72) return it;
    }
    return null;
  }

  onActivate() {
    this.resizeCanvas();
    this.refreshAll();
    this.syncTextDock();
  }

  onDeactivate() {
    this.pause();
    textDock.hide();
  }

  resizeCanvas() {
    const project = store.getProject('video');
    // Crisp mobile-optimized preview resolution (export still uses full 720p/1080p)
    const previewDims = project.canvasRatio === '16:9' ? { width: 640, height: 360 }
      : project.canvasRatio === '4:5' ? { width: 384, height: 480 }
      : project.canvasRatio === '1:1' ? { width: 480, height: 480 }
      : { width: 360, height: 640 };
    if (this.canvas.width !== previewDims.width || this.canvas.height !== previewDims.height) {
      this.canvas.width = previewDims.width;
      this.canvas.height = previewDims.height;
    }
    fitFrameToStage(this.canvasFrame, this.stageWrap, project.canvasRatio);
    const hdTag = project.hdEnhance && project.hdEnhance !== 'off' ? ` \u00B7 ${project.hdEnhance === 'ultra' ? 'Ultra HD' : 'HD'}` : '';
    this.stageBadge.textContent = `${project.canvasRatio} \u00B7 ${project.resolution}${hdTag}`;
  }

  ensureValidSelection() {
    const p = store.getProject('video');
    if (this.selectedClipId && !p.clips.some((c) => c.id === this.selectedClipId)) this.selectedClipId = p.clips[0]?.id || null;
    if (!this.selectedClipId && p.clips.length) this.selectedClipId = p.clips[0].id;
    if (this.selectedPipId && !p.pipLayers.some((x) => x.id === this.selectedPipId)) this.selectedPipId = p.pipLayers[0]?.id || null;
    if (this.selectedTextId && !p.textLayers.some((t) => t.id === this.selectedTextId)) this.selectedTextId = p.textLayers[0]?.id || null;
    if (this.selectedStickerId && !p.stickerLayers.some((s) => s.id === this.selectedStickerId)) this.selectedStickerId = p.stickerLayers[0]?.id || null;
    if (this.selectedMarkId && !p.markRegions.some((m) => m.id === this.selectedMarkId)) this.selectedMarkId = p.markRegions[0]?.id || null;
    if (this.selectedAudioId && !p.audioTracks.some((a) => a.id === this.selectedAudioId)) this.selectedAudioId = p.audioTracks[0]?.id || null;
  }

  clampPlayhead() {
    const total = getVideoProjectDuration(store.getProject('video'));
    this.currentTime = clamp(this.currentTime, 0, Math.max(0, total));
  }

  getSelectedClip() {
    const p = store.getProject('video');
    return p.clips.find((c) => c.id === this.selectedClipId) || p.clips[0] || null;
  }

  // =========================================================================
  // MEDIA IMPORTS (WITH HARD 300s CAP ENFORCEMENT)
  // =========================================================================

  checkImportSizeGuard(file) {
    const size = file?.size || 0;
    const mb = (size / (1024 * 1024)).toFixed(1);
    if (size > MAX_VIDEO_FILE_BYTES) {
      this.showLimitNotice(`"${file.name}" is ${mb} MB — max single file limit is 250 MB on mobile. Trim or compress first.`);
      return { ok: false };
    }
    const usedBytes = getVideoProjectMediaBytes(store.getProject('video'));
    if (usedBytes + size > MAX_PROJECT_MEDIA_BYTES) {
      const usedMb = (usedBytes / (1024 * 1024)).toFixed(0);
      this.showLimitNotice(`Project media would exceed 400 MB mobile limit (${usedMb} MB used). Remove unused clips first.`);
      return { ok: false };
    }
    if (size > SOFT_WARN_FILE_BYTES) {
      return { ok: true, warn: `Large file (${mb} MB) imported — Compact 720p export is recommended on mobile.` };
    }
    return { ok: true };
  }

  async importMediaFiles(files) {
    let added = 0;
    for (const file of files) {
      const proj = store.getProject('video');
      if (proj.clips.length >= MAX_VIDEO_CLIPS) {
        this.showLimitNotice(`Maximum ${MAX_VIDEO_CLIPS} clips reached on timeline — remove or split fewer clips.`);
        break;
      }

      const sizeCheck = this.checkImportSizeGuard(file);
      if (!sizeCheck.ok) continue;

      const remaining = getRemainingVideoDuration(proj);
      if (remaining < 0.5) {
        this.showLimitNotice('5:00 (300s) maximum duration reached — trim or remove clips before importing more.');
        break;
      }

      const objectUrl = URL.createObjectURL(file);
      try {
        if (file.type.startsWith('video/')) {
          const videoEl = await loadVideoFromUrl(objectUrl);
          const rawDur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 4;
          const fitDur = Math.min(rawDur, remaining);
          const thumbs = await generateVideoThumbnails(videoEl, 4);
          const rec = registerMedia({
            type: 'video', name: file.name, fileSize: file.size || 0, objectUrl, element: videoEl,
            duration: rawDur, width: videoEl.videoWidth, height: videoEl.videoHeight, thumbs
          });
          const clip = createClipItem({ type: 'video', mediaId: rec.id, name: file.name, sourceDuration: rawDur });
          clip.trimEnd = Number(fitDur.toFixed(2));
          store.mutate('video', (p) => proj.clips === p.clips ? p.clips.push(clip) : p.clips.push(clip));
          this.selectedClipId = clip.id;
          added++;
          if (rawDur > remaining + 0.05) {
            this.showLimitNotice(`Trimmed "${file.name}" to ${fitDur.toFixed(1)}s to stay within 5:00 (300s) limit.`);
          } else if (sizeCheck.warn) {
            this.showLimitNotice(sizeCheck.warn);
          }
        } else if (file.type.startsWith('image/')) {
          const imgEl = await loadImageFromUrl(objectUrl);
          const thumb = generateImageThumbnail(imgEl);
          const fitDur = Math.min(4, remaining);
          const rec = registerMedia({
            type: 'photo', name: file.name, fileSize: file.size || 0, objectUrl, element: imgEl,
            duration: fitDur, width: imgEl.naturalWidth, height: imgEl.naturalHeight, thumbs: [thumb]
          });
          const clip = createClipItem({ type: 'photo', mediaId: rec.id, name: file.name, sourceDuration: fitDur });
          store.mutate('video', (p) => p.clips.push(clip));
          this.selectedClipId = clip.id;
          added++;
        }
      } catch {
        URL.revokeObjectURL(objectUrl);
        showToast(`Skipped ${file.name}: unsupported format`);
      }
    }
    if (added > 0) {
      const totalDur = getVideoProjectDuration(store.getProject('video'));
      if (totalDur > COMPACT_RECOMMEND_SECONDS && store.getProject('video').compressPreset !== 'compact') {
        store.mutate('video', (p) => { p.compressPreset = 'compact'; p.resolution = '720p'; }, { recordHistory: false });
        showToast('Longer than 2:00 — auto-selected Compact (720p) for faster mobile export', 3000);
      } else {
        showToast(`Imported ${added} clip${added > 1 ? 's' : ''}`);
      }
      this.syncVideoElementForTime(this.currentTime, false);
      this.refreshAll();
    }
  }

  addBlankClip(color = '#1E2538', requestedDur = 3) {
    const proj = store.getProject('video');
    if (proj.clips.length >= MAX_VIDEO_CLIPS) {
      this.showLimitNotice(`Maximum ${MAX_VIDEO_CLIPS} clips reached on timeline.`);
      return;
    }
    const remaining = getRemainingVideoDuration(proj);
    if (remaining < 0.5) {
      this.showLimitNotice('5:00 (300s) maximum duration reached — cannot add another segment.');
      return;
    }
    const dur = Math.min(requestedDur, remaining);
    const clip = createClipItem({ type: 'blank', name: 'Blank Canvas', sourceDuration: dur, color });
    store.mutate('video', (p) => p.clips.push(clip));
    this.selectedClipId = clip.id;
    showToast(`Added ${dur.toFixed(1)}s blank segment`);
    this.refreshAll();
  }

  async importPipMedia(file) {
    const project = store.getProject('video');
    if (!project.clips.length) {
      showToast('Add a main clip before adding PIP');
      return;
    }
    const sizeCheck = this.checkImportSizeGuard(file);
    if (!sizeCheck.ok) return;
    const total = Math.max(1, getVideoProjectDuration(project));
    const objectUrl = URL.createObjectURL(file);
    try {
      let rec;
      let dur = 4;
      if (file.type.startsWith('video/')) {
        const vid = await loadVideoFromUrl(objectUrl);
        dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 4;
        rec = registerMedia({ type: 'video', name: file.name, fileSize: file.size || 0, objectUrl, element: vid, duration: dur });
      } else {
        const img = await loadImageFromUrl(objectUrl);
        rec = registerMedia({ type: 'photo', name: file.name, fileSize: file.size || 0, objectUrl, element: img, duration: 4 });
      }
      const start = Number(this.currentTime.toFixed(2));
      const end = Number(Math.min(total, start + Math.min(dur, Math.max(2, total - start))).toFixed(2));
      const pip = {
        id: uid('pip'),
        type: rec.type,
        mediaId: rec.id,
        name: file.name,
        startTime: start,
        endTime: Math.max(start + 0.5, end),
        x: 0.72,
        y: 0.26,
        scale: 0.36,
        opacity: 1,
        radius: 0.08,
        volume: 1,
        muted: false
      };
      store.mutate('video', (p) => p.pipLayers.push(pip));
      this.selectedPipId = pip.id;
      this.openTool('pip');
      showToast(sizeCheck.warn || `Added PIP: ${file.name}`);
    } catch {
      URL.revokeObjectURL(objectUrl);
      showToast('Unsupported PIP media file');
    }
  }

  async importAudioFile(file) {
    const sizeCheck = this.checkImportSizeGuard(file);
    if (!sizeCheck.ok) return;
    showToast('Analyzing audio waveform...');
    const decoded = await decodeAudioFile(file);
    const rec = registerMedia({
      type: 'audio', name: file.name, fileSize: file.size || 0, objectUrl: decoded.objectUrl,
      duration: decoded.duration, peaks: decoded.peaks, audioBuffer: decoded.audioBuffer
    });
    const projDur = getVideoProjectDuration(store.getProject('video'));
    const track = {
      id: uid('aud'),
      mediaId: rec.id,
      name: file.name,
      startTime: Number(this.currentTime.toFixed(2)),
      duration: Number(Math.min(decoded.duration, Math.max(projDur || decoded.duration, 3), MAX_VIDEO_DURATION).toFixed(2)),
      sourceDuration: decoded.duration,
      volume: 0.9,
      muted: false
    };
    store.mutate('video', (proj) => proj.audioTracks.push(track));
    this.selectedAudioId = track.id;
    this.openTool('volume');
    showToast(`Added audio: ${file.name}`);
  }

  async importCustomSticker(file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageFromUrl(objectUrl);
      const rec = registerMedia({ type: 'sticker', name: file.name, objectUrl, element: img });
      this.addStickerLayer({ kind: 'image', mediaId: rec.id, value: file.name });
      showToast('Added custom image sticker');
    } catch {
      URL.revokeObjectURL(objectUrl);
      showToast('Could not load sticker image');
    }
  }

  addTextLayer() {
    const total = Math.max(3, getVideoProjectDuration(store.getProject('video')));
    const start = Number(this.currentTime.toFixed(2));
    const end = Number(Math.min(total, start + 3).toFixed(2));
    const layer = {
      id: uid('txt'),
      text: 'ClipDeck Title',
      font: 'system',
      size: 0.068,
      color: '#FFFFFF',
      bgPill: true,
      bgColor: 'rgba(15, 15, 18, 0.78)',
      align: 'center',
      animation: 'fade',
      x: 0.5,
      y: 0.5,
      startTime: start,
      endTime: Math.max(start + 0.5, end)
    };
    store.mutate('video', (proj) => proj.textLayers.push(layer));
    this.selectedTextId = layer.id;
    this.openTool('text');
    this.syncTextDock(true);
  }

  addStickerLayer({ kind, value, mediaId = null, color = '#FFFFFF' }) {
    const total = Math.max(3, getVideoProjectDuration(store.getProject('video')));
    const start = Number(this.currentTime.toFixed(2));
    const end = Number(Math.min(total, start + 3).toFixed(2));
    const layer = {
      id: uid('stk'), kind, value, mediaId, color,
      scale: 0.2, rotation: 0, x: 0.5, y: 0.45,
      startTime: start, endTime: Math.max(start + 0.5, end)
    };
    store.mutate('video', (proj) => proj.stickerLayers.push(layer));
    this.selectedStickerId = layer.id;
    this.openTool('sticker');
  }

  // =========================================================================
  // PLAYBACK CLOCK & LIVE PREVIEW SPEED (0.5x / 1x / 1.5x / 2x)
  // =========================================================================

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  play() {
    const project = store.getProject('video');
    const total = getVideoProjectDuration(project);
    if (total <= 0) { showToast('Add a clip first'); return; }
    if (this.currentTime >= total - 0.04) this.currentTime = 0;

    this.isPlaying = true;
    this.activeClipIdPlaying = null;
    this.lastRenderedVideoTime = -1;
    this.lastFrameTs = performance.now();
    this.lastTimelineScrollTs = 0;
    this.playBtn.classList.add('is-playing');
    this.playBtn.innerHTML = icon('pause', 'cd-ico cd-ico-sm');
    this.syncVideoElementForTime(this.currentTime, true, true);
    this.syncPipVideosForTime(this.currentTime, true);
    this.syncAudioTracksForTime(this.currentTime, true);

    const tick = (now) => {
      if (!this.isPlaying) return;
      const proj = store.getProject('video');
      const pSpeed = proj.previewSpeed || 1;
      const dt = Math.min(0.1, (now - this.lastFrameTs) / 1000) * pSpeed;
      this.lastFrameTs = now;
      const dur = getVideoProjectDuration(proj);

      // Hardware-clock-driven playback for video clips: NEVER fight the native video decoder with forced seeks!
      const curInfo = findClipAtTime(proj.clips, this.currentTime);
      let shouldRender = true;

      if (curInfo && curInfo.clip.type === 'video' && this.activeClipIdPlaying === curInfo.clip.id) {
        const vid = getMedia(curInfo.clip.mediaId)?.element;
        if (vid && !vid.paused && vid.readyState >= 2) {
          const clipSpeed = clamp(curInfo.clip.speed || 1, 0.25, 4);
          const clipEndSrc = curInfo.clip.trimEnd ?? curInfo.clip.sourceDuration;
          const vTime = vid.currentTime || 0;

          if (vid.ended || vTime >= clipEndSrc - 0.03) {
            // Seamlessly step into next clip (or end of project)
            this.currentTime = curInfo.end + 0.002;
            this.activeClipIdPlaying = null;
          } else {
            const derivedTime = curInfo.start + Math.max(0, vTime - (curInfo.clip.trimStart || 0)) / clipSpeed;
            this.currentTime = clamp(derivedTime, curInfo.start, curInfo.end);
            // Skip redundant canvas draws on 120Hz mobile displays if video decoder hasn't decoded a new frame yet
            const hasTimeAnim = (curInfo.clip.effect && curInfo.clip.effect !== 'none') || curInfo.clip.fadeIn || curInfo.clip.fadeOut || proj.textLayers.length > 0 || proj.pipLayers.length > 0;
            if (!hasTimeAnim && Math.abs(vTime - this.lastRenderedVideoTime) < 0.001) {
              shouldRender = false;
            } else {
              this.lastRenderedVideoTime = vTime;
            }
          }
        } else {
          // Video buffering / starting up — advance gently only if not seeking
          if (vid && vid.paused) vid.play().catch(() => {});
          if (vid && !vid.seeking && vid.readyState >= 2) {
            this.currentTime += dt;
          }
        }
      } else {
        this.currentTime += dt;
      }

      if (this.currentTime >= dur) {
        this.currentTime = dur;
        this.pause();
        this.renderPreview();
        this.updateTimecode();
        this.timeline.scrollToTime(this.currentTime);
        return;
      }

      this.syncVideoElementForTime(this.currentTime, true, false);
      this.syncPipVideosForTime(this.currentTime, true);
      this.syncAudioTracksForTime(this.currentTime, true);

      if (shouldRender) {
        this.renderPreview();
      }
      this.updateTimecode();

      // Throttle timeline DOM scroll updates to ~20Hz during playback to avoid 60Hz layout reflows
      if (now - this.lastTimelineScrollTs >= 50) {
        this.lastTimelineScrollTs = now;
        this.timeline.scrollToTime(this.currentTime);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    const wasPlaying = this.isPlaying;
    this.isPlaying = false;
    this.activeClipIdPlaying = null;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.playBtn.classList.remove('is-playing');
    this.playBtn.innerHTML = icon('play', 'cd-ico cd-ico-sm');
    if (this.activePlayingVideoEl) { try { this.activePlayingVideoEl.pause(); } catch {} this.activePlayingVideoEl = null; }
    for (const pv of this.activePipVideos) { try { pv.pause(); } catch {} }
    this.activePipVideos.clear();
    for (const audio of this.activeAudioEls.values()) { try { audio.pause(); } catch {} }
    // Re-render paused still frame at full quality (including full HD unsharp-mask if enabled)
    if (wasPlaying) this.renderPreview();
  }

  seek(timeSec, opts = {}) {
    const total = getVideoProjectDuration(store.getProject('video'));
    this.currentTime = clamp(timeSec, 0, Math.max(0, total));
    if (this.isPlaying && opts.fromScroll) this.pause();
    this.lastRenderedVideoTime = -1;
    this.syncVideoElementForTime(this.currentTime, this.isPlaying, true);
    this.syncPipVideosForTime(this.currentTime, this.isPlaying);
    this.syncAudioTracksForTime(this.currentTime, this.isPlaying);
    this.renderPreview();
    this.updateTimecode();
    if (!opts.fromScroll) this.timeline.scrollToTime(this.currentTime);
  }

  syncVideoElementForTime(timeSec, playing, forceSeek = false) {
    const project = store.getProject('video');
    const info = findClipAtTime(project.clips, timeSec);
    if (!info || info.clip.type !== 'video') {
      if (this.activePlayingVideoEl) { try { this.activePlayingVideoEl.pause(); } catch {} this.activePlayingVideoEl = null; }
      this.activeClipIdPlaying = null;
      return;
    }
    const vid = getMedia(info.clip.mediaId)?.element;
    if (!vid) return;

    const switchedClip = this.activeClipIdPlaying !== info.clip.id || this.activePlayingVideoEl !== vid;
    if (this.activePlayingVideoEl && this.activePlayingVideoEl !== vid) {
      try { this.activePlayingVideoEl.pause(); } catch {}
    }
    this.activePlayingVideoEl = vid;
    if (playing) this.activeClipIdPlaying = info.clip.id;

    const pSpeed = project.previewSpeed || 1;
    const targetRate = clamp((info.clip.speed || 1) * pSpeed, 0.25, 4);
    if (Math.abs((vid.playbackRate || 1) - targetRate) > 0.01) {
      vid.playbackRate = targetRate;
    }
    vid.muted = Boolean(info.clip.muted);
    vid.volume = clamp(info.clip.volume ?? 1, 0, 1);

    // ONLY seek when paused, explicitly scrubbed, or transitioning into a new clip!
    // NEVER force-seek a playing video mid-clip (eliminates decoder seek stutter!).
    if (!playing || forceSeek || switchedClip) {
      const targetSrcTime = clamp(info.sourceTime, 0, Math.max(0, (vid.duration || info.sourceTime) - 0.02));
      if (Math.abs((vid.currentTime || 0) - targetSrcTime) > 0.04) {
        try { vid.currentTime = targetSrcTime; } catch {}
      }
    }
    if (playing && vid.paused) vid.play().catch(() => {});
    else if (!playing && !vid.paused) vid.pause();
  }

  syncPipVideosForTime(timeSec, playing) {
    const project = store.getProject('video');
    const pSpeed = project.previewSpeed || 1;
    for (const pip of project.pipLayers || []) {
      if (pip.type !== 'video') continue;
      const vid = getMedia(pip.mediaId)?.element;
      if (!vid) continue;
      const inWin = timeSec >= pip.startTime && timeSec <= pip.endTime;
      if (inWin) {
        this.activePipVideos.add(vid);
        vid.muted = Boolean(pip.muted);
        vid.volume = clamp(pip.volume ?? 1, 0, 1);
        vid.playbackRate = clamp(pSpeed, 0.25, 4);
        const expected = clamp(timeSec - pip.startTime, 0, Math.max(0, (vid.duration || 10) - 0.02));
        if (!playing || Math.abs((vid.currentTime || 0) - expected) > 0.25) {
          try { vid.currentTime = expected; } catch {}
        }
        if (playing && vid.paused) vid.play().catch(() => {});
        else if (!playing && !vid.paused) vid.pause();
      } else if (!vid.paused) {
        vid.pause();
      }
    }
  }

  syncAudioTracksForTime(timeSec, playing) {
    const project = store.getProject('video');
    const pSpeed = project.previewSpeed || 1;
    const activeIds = new Set();
    for (const tr of project.audioTracks || []) {
      const media = getMedia(tr.mediaId);
      if (!media?.objectUrl) continue;
      let audio = this.activeAudioEls.get(tr.id);
      if (!audio) {
        audio = new Audio(media.objectUrl);
        audio.preload = 'auto';
        this.activeAudioEls.set(tr.id, audio);
      }
      activeIds.add(tr.id);
      const inWindow = playing && !tr.muted && timeSec >= tr.startTime && timeSec < tr.startTime + tr.duration;
      audio.volume = clamp(tr.volume ?? 0.9, 0, 1);
      audio.playbackRate = clamp(pSpeed, 0.5, 2);
      if (inWindow) {
        const expected = timeSec - tr.startTime;
        if (Math.abs(audio.currentTime - expected) > 0.25) {
          try { audio.currentTime = expected; } catch {}
        }
        if (audio.paused) audio.play().catch(() => {});
      } else if (!audio.paused) {
        audio.pause();
      }
    }
    for (const [id, audio] of this.activeAudioEls.entries()) {
      if (!activeIds.has(id)) { try { audio.pause(); } catch {} this.activeAudioEls.delete(id); }
    }
  }

  // =========================================================================
  // CLIP ACTIONS (SPLIT, REORDER, DUPLICATE, DELETE, FREEZE, REVERSE)
  // =========================================================================

  splitAtPlayhead() {
    const project = store.getProject('video');
    const info = findClipAtTime(project.clips, this.currentTime);
    if (!info) { showToast('Add a clip first'); return; }
    if (info.localTime < 0.2 || info.duration - info.localTime < 0.2) {
      showToast('Move playhead inside a clip to split');
      return;
    }
    const splitSourceTime = Number(info.sourceTime.toFixed(2));
    store.mutate('video', (proj) => {
      const idx = proj.clips.findIndex((c) => c.id === info.clip.id);
      if (idx < 0) return;
      const orig = proj.clips[idx];
      const second = JSON.parse(JSON.stringify(orig));
      second.id = uid('clip');
      orig.trimEnd = splitSourceTime;
      second.trimStart = splitSourceTime;
      proj.clips.splice(idx + 1, 0, second);
      this.selectedClipId = second.id;
    });
    showToast('Clip split at playhead');
  }

  moveSelectedClip(dir) {
    const clip = this.getSelectedClip();
    if (!clip) return;
    store.mutate('video', (proj) => {
      const idx = proj.clips.findIndex((c) => c.id === clip.id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= proj.clips.length) return;
      const [item] = proj.clips.splice(idx, 1);
      proj.clips.splice(next, 0, item);
    });
  }

  duplicateSelectedClip() {
    const clip = this.getSelectedClip();
    if (!clip) return;
    const proj = store.getProject('video');
    if (proj.clips.length >= MAX_VIDEO_CLIPS) {
      this.showLimitNotice(`Maximum ${MAX_VIDEO_CLIPS} clips reached on timeline.`);
      return;
    }
    const clipDur = getClipEffectiveDuration(clip);
    const remaining = getRemainingVideoDuration(proj);
    if (clipDur > remaining + 0.01) {
      this.showLimitNotice(`Cannot duplicate: would exceed 5:00 (300s) max duration (${remaining.toFixed(1)}s left).`);
      return;
    }
    const copy = JSON.parse(JSON.stringify(clip));
    copy.id = uid('clip');
    store.mutate('video', (proj) => {
      const idx = proj.clips.findIndex((c) => c.id === clip.id);
      proj.clips.splice(idx + 1, 0, copy);
      this.selectedClipId = copy.id;
    });
    showToast('Clip duplicated');
  }

  deleteSelectedClip() {
    const clip = this.getSelectedClip();
    if (!clip) return;
    store.mutate('video', (proj) => { proj.clips = proj.clips.filter((c) => c.id !== clip.id); });
    this.selectedClipId = store.getProject('video').clips[0]?.id || null;
    showToast('Clip deleted');
  }

  async freezeFrameAtPlayhead() {
    const project = store.getProject('video');
    const info = findClipAtTime(project.clips, this.currentTime);
    if (!info) return;
    if (project.clips.length >= MAX_VIDEO_CLIPS) {
      this.showLimitNotice(`Maximum ${MAX_VIDEO_CLIPS} clips reached on timeline.`);
      return;
    }
    const remaining = getRemainingVideoDuration(project);
    if (remaining < 0.5) {
      this.showLimitNotice('5:00 (300s) maximum duration reached — cannot insert freeze frame.');
      return;
    }
    this.pause();
    // Force full canvas composite so freeze frame captures the actual hardware video frame
    this.hideHardwareVideoLayer();
    renderVideoFrame(this.ctx, this.canvas.width, this.canvas.height, project, this.currentTime, { isExport: true });
    const dataUrl = this.canvas.toDataURL('image/png');
    this.renderPreview();
    try {
      const img = await loadImageFromUrl(dataUrl);
      const thumb = generateImageThumbnail(img);
      const dur = Math.min(2, remaining);
      const rec = registerMedia({ type: 'photo', name: 'Freeze Frame', objectUrl: dataUrl, element: img, duration: dur, thumbs: [thumb] });
      const freezeClip = createClipItem({ type: 'photo', mediaId: rec.id, name: `Freeze ${dur.toFixed(1)}s`, sourceDuration: dur });
      store.mutate('video', (proj) => {
        const idx = proj.clips.findIndex((c) => c.id === info.clip.id);
        proj.clips.splice(idx + 1, 0, freezeClip);
        this.selectedClipId = freezeClip.id;
      });
      showToast(`Inserted ${dur.toFixed(1)}s freeze frame`);
    } catch {
      showToast('Could not capture freeze frame');
    }
  }

  async runReverseForSelectedClip() {
    const clip = this.getSelectedClip();
    if (!clip || clip.type !== 'video') {
      showToast('Select a video clip to reverse');
      return;
    }
    const media = getMedia(clip.mediaId);
    if (!media?.element) return;

    this.pause();
    const abortCtrl = new AbortController();
    this.reverseJob = { abortCtrl, pct: 0, msg: 'Starting reversal...' };
    this.renderInspector();

    try {
      const res = await reverseVideoClip(media.element, clip.trimStart, clip.trimEnd, {
        signal: abortCtrl.signal,
        onProgress: (pct, msg) => {
          if (!this.reverseJob) return;
          this.reverseJob.pct = pct;
          this.reverseJob.msg = msg;
          const pctEl = document.getElementById('ve-rev-pct');
          const fillEl = document.getElementById('ve-rev-fill');
          const msgEl = document.getElementById('ve-rev-msg');
          if (pctEl) pctEl.textContent = `${pct}%`;
          if (fillEl) fillEl.style.width = `${pct}%`;
          if (msgEl) msgEl.textContent = msg;
        }
      });

      const revRec = registerMedia({
        type: 'video',
        name: `${clip.name} (Reversed)`,
        objectUrl: res.objectUrl,
        element: res.videoEl,
        duration: res.duration,
        thumbs: res.thumbs
      });

      this.reverseJob = null;
      store.mutate('video', (p) => {
        const c = p.clips.find((x) => x.id === clip.id);
        if (!c) return;
        c.mediaId = revRec.id;
        c.reversed = true;
        c.sourceDuration = res.duration;
        c.trimStart = 0;
        c.trimEnd = res.duration;
      });
      showToast('Clip reversed successfully');
    } catch (err) {
      this.reverseJob = null;
      if (err?.cancelled) showToast('Reverse cancelled');
      else showToast(err?.message || 'Reverse failed', 3200);
      this.renderInspector();
    }
  }

  // =========================================================================
  // RENDERING, SHARED FILTER STRIP, PERSISTENT TEXT DOCK & INSPECTOR
  // =========================================================================

  renderPreview() {
    const project = store.getProject('video');
    this.emptyState.classList.toggle('is-hidden', project.clips.length > 0);
    const activeInfo = findClipAtTime(project.clips, this.currentTime);
    if (this.canUseHardwareVideoLayer(project, activeInfo)) {
      this.syncHardwareVideoLayer(project, activeInfo);
      const drewOverlay = renderVideoOverlaysOnly(this.ctx, this.canvas.width, this.canvas.height, project, this.currentTime, activeInfo, {
        selectedPipId: this.activeTool === 'pip' ? this.selectedPipId : null,
        selectedOverlayId: this.activeTool === 'text' ? this.selectedTextId : this.activeTool === 'sticker' ? this.selectedStickerId : null,
        canvasAlreadyClear: this.overlayCanvasClear,
        isExport: false
      });
      this.overlayCanvasClear = !drewOverlay;
      return;
    }

    this.hideHardwareVideoLayer();
    this.overlayCanvasClear = false;
    renderVideoFrame(this.ctx, this.canvas.width, this.canvas.height, project, this.currentTime, {
      showMarkGuides: this.activeTool === 'remover',
      showCropGuide: this.activeTool === 'crop',
      selectedMarkId: this.selectedMarkId,
      selectedPipId: this.activeTool === 'pip' ? this.selectedPipId : null,
      selectedOverlayId: this.activeTool === 'text' ? this.selectedTextId : this.activeTool === 'sticker' ? this.selectedStickerId : null,
      draftMark: this.draftMark,
      isPlayingPreview: this.isPlaying,
      isExport: false
    });
  }

  canUseHardwareVideoLayer(project, activeInfo) {
    if (!this.hwStage || !activeInfo || activeInfo.clip.type !== 'video') return false;
    const clip = activeInfo.clip;
    const media = clip.mediaId ? getMedia(clip.mediaId) : null;
    const vid = media?.element;
    if (!vid) return false;

    // Fall back to full canvas only when pixel-destructive FX, active Mark Remover, or interactive Crop is in use
    if (clip.effect && clip.effect !== 'none' && clip.effect !== 'blur') return false;
    if (this.activeTool === 'remover' || this.activeTool === 'crop') return false;
    if ((project.markRegions || []).some((r) => this.currentTime >= (r.startTime ?? 0) - 0.01 && this.currentTime <= (r.endTime ?? Infinity) + 0.01)) return false;

    const c = clip.crop;
    if (c && (c.x > 0.005 || c.y > 0.005 || c.w < 0.995 || c.h < 0.995)) return false;
    if ((clip.rotation || 0) % 180 !== 0) return false;

    // For letterboxed videos with Blur background, check if video already matches canvas aspect (e.g. 9:16 reel on 9:16 frame)
    if (project.backgroundMode === 'blur' && (project.backgroundBlur ?? 2) > 0 && clip.fitMode !== 'cover') {
      const vw = vid.videoWidth || 0;
      const vh = vid.videoHeight || 0;
      if (vw > 0 && vh > 0) {
        const vAspect = vw / vh;
        const cAspect = this.canvas.width / Math.max(1, this.canvas.height);
        if (Math.abs(vAspect - cAspect) > 0.08) return false;
      }
    }
    return true;
  }

  syncHardwareVideoLayer(project, activeInfo) {
    const clip = activeInfo.clip;
    const vid = getMedia(clip.mediaId)?.element;
    if (!vid || !this.hwStage) return;

    if (this.hwVideoMountedEl !== vid) {
      this.hwStage.innerHTML = '';
      this.hwStage.appendChild(vid);
      this.hwVideoMountedEl = vid;
    }
    this.hwStage.classList.remove('is-hidden');

    // Stage background
    if (project.backgroundMode === 'gradient') {
      const [c1, c2] = project.backgroundGradient || ['#1E2538', '#0F0F12'];
      this.hwStage.style.background = `linear-gradient(${c1}, ${c2})`;
    } else if (project.backgroundMode === 'color') {
      this.hwStage.style.background = project.backgroundColor || '#14141A';
    } else {
      this.hwStage.style.background = '#000000';
    }

    // Hardware-composited CSS fit, transform & shared filter (zero CPU frame copy!)
    vid.style.objectFit = clip.fitMode === 'cover' ? 'cover' : 'contain';
    const rot = clip.rotation || 0;
    const sx = clip.flipH ? -1 : 1;
    const sy = clip.flipV ? -1 : 1;
    vid.style.transform = (rot || sx !== 1 || sy !== 1) ? `rotate(${rot}deg) scale(${sx}, ${sy})` : '';

    const extraBlur = clip.effect === 'blur' ? 5 : 0;
    let cssFilter = buildSharedCanvasFilter(clip.adjust, clip.grade || 'original', extraBlur);
    if (project.hdEnhance === 'hd') {
      cssFilter = cssFilter === 'none' ? 'contrast(1.07) saturate(1.04)' : `${cssFilter} contrast(1.07) saturate(1.04)`;
    } else if (project.hdEnhance === 'ultra') {
      cssFilter = cssFilter === 'none' ? 'contrast(1.14) saturate(1.08)' : `${cssFilter} contrast(1.14) saturate(1.08)`;
    }
    vid.style.filter = cssFilter === 'none' ? '' : cssFilter;
  }

  hideHardwareVideoLayer() {
    if (!this.hwStage) return;
    this.hwStage.classList.add('is-hidden');
  }

  updateTimecode() {
    const proj = store.getProject('video');
    const total = getVideoProjectDuration(proj);
    const curStr = formatTime(this.currentTime);
    const totStr = formatTime(total);
    const key = `${curStr}|${totStr}`;
    if (key !== this.lastTimecodeStr) {
      this.lastTimecodeStr = key;
      this.timecodeEl.innerHTML = `${curStr} <span>/ ${totStr} (5:00 max)</span>`;
    }
    const spLabel = `${proj.previewSpeed || 1}x`;
    if (this.previewSpeedBtn.textContent !== spLabel) {
      this.previewSpeedBtn.textContent = spLabel;
    }
  }

  renderFilterStrip() {
    const clip = this.getSelectedClip();
    const activePreset = clip?.grade || 'original';
    renderSharedFilterStrip(this.filterStripEl, activePreset, (presetId) => {
      const c = this.getSelectedClip();
      if (!c) { showToast('Import a clip first'); return; }
      store.mutate('video', (p) => {
        const target = p.clips.find((x) => x.id === c.id);
        if (target) target.grade = presetId;
      });
    });
  }

  syncTextDock(autoFocus = false) {
    if (store.activeScreen !== 'video' || this.activeTool !== 'text') {
      if (!textDock.isFocused()) textDock.hide();
      return;
    }
    const sel = store.getProject('video').textLayers.find((t) => t.id === this.selectedTextId) || null;
    if (!sel) { textDock.hide(); return; }
    textDock.bind({
      mode: 'video',
      layerId: sel.id,
      value: sel.text,
      label: 'Video Text',
      autoFocus,
      onSnapshot: () => store.snapshot('video'),
      onChange: (val) => {
        store.mutate('video', (p) => {
          const t = p.textLayers.find((x) => x.id === sel.id);
          if (t) t.text = val;
        }, { recordHistory: false, reason: 'text-input' });
      }
    });
  }

  refreshAll() {
    this.ensureValidSelection();
    this.renderPreview();
    this.updateTimecode();
    this.renderFilterStrip();
    this.timeline.render(this.currentTime, {
      clipId: this.selectedClipId,
      pipId: this.selectedPipId,
      overlayId: this.selectedTextId || this.selectedStickerId,
      markId: this.selectedMarkId,
      audioId: this.selectedAudioId
    });
    if (this.activeTool) this.renderInspector();
    this.syncTextDock(false);
    this.updateStageHint();
  }

  updateStageHint() {
    const hasClips = store.getProject('video').clips.length > 0;
    if (!hasClips) { this.stageHint.classList.add('is-hidden'); return; }
    if (this.activeTool === 'remover') {
      this.stageHint.textContent = this.markDrawMode === 'box' ? 'Drag box on preview to erase mark' : 'Paint over mark on preview';
      this.stageHint.classList.remove('is-hidden');
    } else if (this.activeTool === 'crop') {
      this.stageHint.textContent = 'Drag box corners or pinch to crop clip';
      this.stageHint.classList.remove('is-hidden');
    } else if (this.activeTool === 'pip' && this.selectedPipId) {
      this.stageHint.textContent = 'Drag PIP on preview or pinch to resize';
      this.stageHint.classList.remove('is-hidden');
    } else if ((this.activeTool === 'text' && this.selectedTextId) || (this.activeTool === 'sticker' && this.selectedStickerId)) {
      this.stageHint.textContent = 'Drag directly on preview to position';
      this.stageHint.classList.remove('is-hidden');
    } else {
      this.stageHint.classList.add('is-hidden');
    }
  }

  openTool(toolId) {
    this.activeTool = toolId;
    this.inspectorEl.classList.remove('is-collapsed');
    this.toolDock.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.tool === toolId));
    const meta = VE_DOCK_TOOLS.find((t) => t.id === toolId);
    this.inspectorTitle.innerHTML = `${icon(meta?.ico || 'clip', 'cd-ico cd-ico-sm')}<span>${meta?.label || 'Inspector'}</span>`;
    this.renderInspector();
    this.syncTextDock(false);
    this.updateStageHint();
    this.resizeCanvas();
    this.renderPreview();
  }

  closeInspector() {
    this.activeTool = null;
    this.inspectorEl.classList.add('is-collapsed');
    this.toolDock.querySelectorAll('.dock-btn').forEach((b) => b.classList.remove('is-active'));
    textDock.hide();
    this.updateStageHint();
    this.resizeCanvas();
    this.renderPreview();
  }

  renderInspector() {
    if (!this.activeTool) return;
    const project = store.getProject('video');
    const body = this.inspectorBody;
    body.innerHTML = '';

    if (this.activeTool === 'trim') {
      const clip = this.getSelectedClip();
      if (!clip) {
        body.innerHTML = `<div class="chip-row"><button type="button" class="btn-surface is-accent" id="ve-ins-imp">Import Video / Photo</button><button type="button" class="btn-surface" id="ve-ins-blk">Blank 3s</button></div>`;
        body.querySelector('#ve-ins-imp').addEventListener('click', () => this.mediaInput.click());
        body.querySelector('#ve-ins-blk').addEventListener('click', () => this.addBlankClip());
        return;
      }
      const effDur = getClipEffectiveDuration(clip);
      const maxDurForPhoto = Math.min(60, Math.max(0.5, getRemainingVideoDuration(project, clip.id)));
      body.innerHTML = `
        <div class="action-grid">
          <button type="button" class="action-tile" id="act-split">${icon('split', 'cd-ico cd-ico-sm')}<span>Split</span></button>
          <button type="button" class="action-tile" id="act-dup">${icon('duplicate', 'cd-ico cd-ico-sm')}<span>Duplicate</span></button>
          <button type="button" class="action-tile" id="act-freeze">${icon('freeze', 'cd-ico cd-ico-sm')}<span>Freeze</span></button>
          <button type="button" class="action-tile is-danger" id="act-del">${icon('trash', 'cd-ico cd-ico-sm')}<span>Delete</span></button>
        </div>
        <div class="chip-row">
          <button type="button" class="chip" id="act-left">${icon('arrowLeft', 'cd-ico cd-ico-sm')} Left</button>
          <button type="button" class="chip" id="act-right">Right ${icon('arrowRight', 'cd-ico cd-ico-sm')}</button>
          <button type="button" class="chip ${clip.fadeIn ? 'is-active' : ''}" id="act-fade-in">0.5s Fade In</button>
          <button type="button" class="chip ${clip.fadeOut ? 'is-active' : ''}" id="act-fade-out">0.5s Fade Out</button>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Trim Start</span>
          <input type="range" id="rng-trim-s" min="0" max="${Math.max(0.1, clip.trimEnd - 0.3).toFixed(2)}" step="0.1" value="${clip.trimStart.toFixed(2)}">
          <span class="ctrl-val">${clip.trimStart.toFixed(1)}s</span>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Trim End</span>
          <input type="range" id="rng-trim-e" min="${(clip.trimStart + 0.3).toFixed(2)}" max="${Math.max(clip.trimEnd, clip.sourceDuration).toFixed(2)}" step="0.1" value="${clip.trimEnd.toFixed(2)}">
          <span class="ctrl-val">${clip.trimEnd.toFixed(1)}s</span>
        </div>
        ${clip.type !== 'video' ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Photo Dur</span>
            <input type="range" id="rng-photo-dur" min="0.5" max="${Math.max(effDur, maxDurForPhoto).toFixed(1)}" step="0.5" value="${effDur.toFixed(1)}">
            <span class="ctrl-val">${effDur.toFixed(1)}s</span>
          </div>` : ''}
      `;
      body.querySelector('#act-split').addEventListener('click', () => this.splitAtPlayhead());
      body.querySelector('#act-dup').addEventListener('click', () => this.duplicateSelectedClip());
      body.querySelector('#act-freeze').addEventListener('click', () => this.freezeFrameAtPlayhead());
      body.querySelector('#act-del').addEventListener('click', () => this.deleteSelectedClip());
      body.querySelector('#act-left').addEventListener('click', () => this.moveSelectedClip(-1));
      body.querySelector('#act-right').addEventListener('click', () => this.moveSelectedClip(1));
      body.querySelector('#act-fade-in').addEventListener('click', () => {
        store.mutate('video', (p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.fadeIn = !c.fadeIn; });
      });
      body.querySelector('#act-fade-out').addEventListener('click', () => {
        store.mutate('video', (p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.fadeOut = !c.fadeOut; });
      });
      body.querySelector('#rng-trim-s').addEventListener('change', (e) => {
        const val = Number(e.target.value);
        store.mutate('video', (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          if (c) c.trimStart = clamp(val, 0, Math.max(0, c.trimEnd - 0.3));
        });
      });
      body.querySelector('#rng-trim-e').addEventListener('change', (e) => {
        const val = Number(e.target.value);
        store.mutate('video', (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          if (!c) return;
          const rem = getRemainingVideoDuration(p, c.id);
          const maxAllowed = c.trimStart + rem * (c.speed || 1);
          if (val > maxAllowed + 0.05) this.showLimitNotice('Capped at 5:00 (300s) maximum duration.');
          c.trimEnd = clamp(val, c.trimStart + 0.3, Math.min(c.sourceDuration, maxAllowed));
        });
      });
      body.querySelector('#rng-photo-dur')?.addEventListener('change', (e) => {
        const desired = Number(e.target.value);
        const rem = getRemainingVideoDuration(store.getProject('video'), clip.id);
        if (desired > rem + 0.01) this.showLimitNotice(`Photo duration capped at ${rem.toFixed(1)}s (5:00 max total).`);
        const finalDur = clamp(desired, 0.5, rem);
        store.mutate('video', (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          if (c) { c.trimStart = 0; c.trimEnd = Number((finalDur * (c.speed || 1)).toFixed(2)); c.sourceDuration = c.trimEnd; }
        });
      });
      return;
    }

    if (this.activeTool === 'speed') {
      const clip = this.getSelectedClip();
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Preview Speed</span>
          <div class="chip-row">
            ${PREVIEW_SPEEDS.map((sp) => `<button type="button" class="chip ${(project.previewSpeed || 1) === sp ? 'is-active' : ''}" data-pspd="${sp}">${sp}x</button>`).join('')}
          </div>
        </div>
        ${clip ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Clip Speed</span>
            <input type="range" id="rng-clip-spd" min="0.25" max="4" step="0.25" value="${clip.speed}">
            <span class="ctrl-val" id="val-clip-spd">${clip.speed.toFixed(2)}x</span>
          </div>
          <div class="chip-scroll">
            ${[0.25, 0.5, 1, 1.5, 2, 3, 4].map((sp) => `<button type="button" class="chip ${Math.abs(clip.speed - sp) < 0.01 ? 'is-active' : ''}" data-cspd="${sp}">${sp}x</button>`).join('')}
          </div>
        ` : `<div class="empty-sub">Import a clip to adjust clip playback speed.</div>`}
      `;
      body.querySelectorAll('[data-pspd]').forEach((b) => b.addEventListener('click', () => {
        store.mutate('video', (p) => { p.previewSpeed = Number(b.dataset.pspd); }, { recordHistory: false });
      }));
      const applyClipSpeed = (desiredSpeed) => {
        if (!clip) return;
        const rawSpan = Math.max(0.2, clip.trimEnd - clip.trimStart);
        const rem = getRemainingVideoDuration(store.getProject('video'), clip.id);
        const minSpeedForCap = rawSpan / Math.max(0.2, rem);
        if (desiredSpeed < minSpeedForCap - 0.005) {
          this.showLimitNotice(`Slowdown limited to ${Math.min(4, Math.ceil(minSpeedForCap * 4) / 4).toFixed(2)}x to stay within 5:00 (300s) max.`);
        }
        const safeSpeed = clamp(Math.max(desiredSpeed, minSpeedForCap), 0.25, 4);
        store.mutate('video', (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          if (c) c.speed = Number(safeSpeed.toFixed(2));
        });
      };
      body.querySelector('#rng-clip-spd')?.addEventListener('input', (e) => {
        body.querySelector('#val-clip-spd').textContent = `${Number(e.target.value).toFixed(2)}x`;
      });
      body.querySelector('#rng-clip-spd')?.addEventListener('change', (e) => applyClipSpeed(Number(e.target.value)));
      body.querySelectorAll('[data-cspd]').forEach((b) => b.addEventListener('click', () => applyClipSpeed(Number(b.dataset.cspd))));
      return;
    }

    if (this.activeTool === 'crop') {
      const clip = this.getSelectedClip();
      if (!clip) { body.innerHTML = `<div class="empty-sub">Import a clip to crop, rotate, or flip.</div>`; return; }
      const c = clip.crop || createDefaultCrop();
      body.innerHTML = `
        <div class="chip-scroll">
          ${CROP_RATIOS.map((r) => `<button type="button" class="chip ${c.ratio === r.id ? 'is-active' : ''}" data-cr-ratio="${r.id}">${r.label}</button>`).join('')}
        </div>
        <div class="chip-row">
          <button type="button" class="chip" id="cr-rot">${icon('rotate', 'cd-ico cd-ico-sm')} Rotate ${clip.rotation}&deg;</button>
          <button type="button" class="chip ${clip.flipH ? 'is-active' : ''}" id="cr-flip">${icon('flipH', 'cd-ico cd-ico-sm')} Flip H</button>
          <button type="button" class="chip ${clip.fitMode === 'cover' ? 'is-active' : ''}" id="cr-fit">${clip.fitMode === 'cover' ? 'Crop Fill' : 'Fit Frame'}</button>
          <button type="button" class="chip" id="cr-reset">Reset Crop</button>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Crop Width</span>
          <input type="range" id="cr-w" min="0.2" max="1" step="0.02" value="${c.w.toFixed(2)}">
          <span class="ctrl-val">${Math.round(c.w * 100)}%</span>
        </div>
      `;
      body.querySelectorAll('[data-cr-ratio]').forEach((b) => b.addEventListener('click', () => {
        const meta = CROP_RATIOS.find((r) => r.id === b.dataset.crRatio);
        store.mutate('video', (p) => {
          const target = p.clips.find((x) => x.id === clip.id);
          if (!target) return;
          if (!meta || !meta.aspect) { target.crop = { ...(target.crop || createDefaultCrop()), ratio: 'free' }; return; }
          const canvasAspect = this.canvas.width / Math.max(1, this.canvas.height);
          const rel = meta.aspect / canvasAspect;
          const nw = rel >= 1 ? 0.9 : clamp(0.9 * rel, 0.25, 0.96);
          const nh = rel >= 1 ? clamp(0.9 / rel, 0.25, 0.96) : 0.9;
          target.crop = { x: (1 - nw) / 2, y: (1 - nh) / 2, w: nw, h: nh, ratio: meta.id };
        });
      }));
      body.querySelector('#cr-rot').addEventListener('click', () => {
        store.mutate('video', (p) => { const t = p.clips.find((x) => x.id === clip.id); if (t) t.rotation = (t.rotation + 90) % 360; });
      });
      body.querySelector('#cr-flip').addEventListener('click', () => {
        store.mutate('video', (p) => { const t = p.clips.find((x) => x.id === clip.id); if (t) t.flipH = !t.flipH; });
      });
      body.querySelector('#cr-fit').addEventListener('click', () => {
        store.mutate('video', (p) => { const t = p.clips.find((x) => x.id === clip.id); if (t) t.fitMode = t.fitMode === 'cover' ? 'contain' : 'cover'; });
      });
      body.querySelector('#cr-reset').addEventListener('click', () => {
        store.mutate('video', (p) => { const t = p.clips.find((x) => x.id === clip.id); if (t) t.crop = createDefaultCrop(); });
      });
      body.querySelector('#cr-w').addEventListener('input', (e) => {
        const nw = Number(e.target.value);
        store.mutate('video', (p) => {
          const t = p.clips.find((x) => x.id === clip.id);
          if (!t) return;
          const cur = t.crop || createDefaultCrop();
          const cx = cur.x + cur.w / 2;
          t.crop = { ...cur, w: nw, x: clamp(cx - nw / 2, 0, 1 - nw) };
        }, { recordHistory: false });
      });
      return;
    }

    if (this.activeTool === 'reverse') {
      const clip = this.getSelectedClip();
      if (this.reverseJob) {
        body.innerHTML = `
          <div class="export-summary-box">
            <div class="ctrl-row"><strong>Reversing clip on device...</strong><span class="ctrl-val" id="ve-rev-pct">${this.reverseJob.pct}%</span></div>
            <div class="progress-track"><div class="progress-fill" id="ve-rev-fill" style="width:${this.reverseJob.pct}%"></div></div>
            <div class="item-card-sub" id="ve-rev-msg">${escapeHtml(this.reverseJob.msg)}</div>
          </div>
          <button type="button" class="btn-surface is-danger" id="ve-rev-cancel">Cancel Reverse</button>
        `;
        body.querySelector('#ve-rev-cancel').addEventListener('click', () => this.reverseJob?.abortCtrl?.abort());
        return;
      }
      body.innerHTML = `
        <div class="empty-sub">Reverses frames of the selected video clip (up to 15s per clip for mobile memory safety) 100% locally in your browser.</div>
        <div class="chip-row">
          <button type="button" class="btn-surface is-accent" id="ve-rev-start" ${clip?.type === 'video' ? '' : 'disabled'}>${icon('reverse', 'cd-ico cd-ico-sm')} Reverse Selected Video</button>
          ${clip?.reversed && clip.originalMediaId ? `<button type="button" class="btn-surface" id="ve-rev-restore">Restore Original</button>` : ''}
        </div>
      `;
      body.querySelector('#ve-rev-start')?.addEventListener('click', () => this.runReverseForSelectedClip());
      body.querySelector('#ve-rev-restore')?.addEventListener('click', () => {
        const orig = getMedia(clip.originalMediaId);
        if (!orig) return;
        store.mutate('video', (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          if (!c) return;
          c.mediaId = c.originalMediaId;
          c.reversed = false;
          c.sourceDuration = orig.duration || c.sourceDuration;
          c.trimStart = 0;
          c.trimEnd = Math.min(c.sourceDuration, getRemainingVideoDuration(p, c.id));
        });
        showToast('Restored original forward clip');
      });
      return;
    }

    if (this.activeTool === 'pip') {
      const list = project.pipLayers || [];
      const sel = list.find((x) => x.id === this.selectedPipId) || list[0] || null;
      const total = Math.max(1, getVideoProjectDuration(project));
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface is-accent" id="ve-add-pip">${icon('pip', 'cd-ico cd-ico-sm')} Add PIP Video/Photo</button>
          ${sel ? `<button type="button" class="chip is-danger" id="ve-del-pip">Delete</button>` : ''}
        </div>
        ${sel ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Scale</span>
            <input type="range" id="pip-scale" min="0.15" max="0.85" step="0.02" value="${sel.scale}">
            <span class="ctrl-val">${Math.round(sel.scale * 100)}%</span>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Opacity</span>
            <input type="range" id="pip-op" min="0.1" max="1" step="0.05" value="${sel.opacity}">
            <span class="ctrl-val">${Math.round(sel.opacity * 100)}%</span>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Radius</span>
            <input type="range" id="pip-rad" min="0" max="0.5" step="0.02" value="${sel.radius}">
            <span class="ctrl-val">${Math.round(sel.radius * 100)}%</span>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Timing</span>
            <input type="range" id="pip-start" min="0" max="${total.toFixed(1)}" step="0.1" value="${sel.startTime}">
            <input type="range" id="pip-end" min="0.2" max="${total.toFixed(1)}" step="0.1" value="${sel.endTime}">
            <span class="ctrl-val">${sel.startTime.toFixed(1)}-${sel.endTime.toFixed(1)}s</span>
          </div>
        ` : `<div class="empty-sub">Overlay a secondary photo or video on top of your main track with drag, pinch scale, opacity & rounded corners.</div>`}
      `;
      body.querySelector('#ve-add-pip').addEventListener('click', () => this.pipInput.click());
      body.querySelector('#ve-del-pip')?.addEventListener('click', () => {
        store.mutate('video', (p) => { p.pipLayers = p.pipLayers.filter((x) => x.id !== sel.id); });
      });
      const bindPipRng = (id, key) => {
        body.querySelector(id)?.addEventListener('pointerdown', () => store.snapshot('video'));
        body.querySelector(id)?.addEventListener('input', (e) => {
          store.mutate('video', (p) => { const x = p.pipLayers.find((k) => k.id === sel.id); if (x) x[key] = Number(e.target.value); }, { recordHistory: false });
        });
      };
      bindPipRng('#pip-scale', 'scale');
      bindPipRng('#pip-op', 'opacity');
      bindPipRng('#pip-rad', 'radius');
      body.querySelector('#pip-start')?.addEventListener('change', (e) => {
        store.mutate('video', (p) => { const x = p.pipLayers.find((k) => k.id === sel.id); if (x) x.startTime = clamp(Number(e.target.value), 0, Math.max(0, x.endTime - 0.2)); });
      });
      body.querySelector('#pip-end')?.addEventListener('change', (e) => {
        store.mutate('video', (p) => { const x = p.pipLayers.find((k) => k.id === sel.id); if (x) x.endTime = clamp(Number(e.target.value), x.startTime + 0.2, total); });
      });
      return;
    }

    if (this.activeTool === 'volume') {
      const clip = this.getSelectedClip();
      const pip = project.pipLayers.find((x) => x.id === this.selectedPipId) || project.pipLayers[0] || null;
      const track = project.audioTracks.find((a) => a.id === this.selectedAudioId) || project.audioTracks[0] || null;
      body.innerHTML = `
        ${clip ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Clip Vol</span>
            <input type="range" id="vol-clip" min="0" max="2" step="0.05" value="${clip.volume ?? 1}">
            <span class="ctrl-val" id="val-vol-clip">${Math.round((clip.volume ?? 1) * 100)}%</span>
            <button type="button" class="chip ${clip.muted ? 'is-active' : ''}" id="btn-mute-clip">${clip.muted ? 'Muted' : 'On'}</button>
          </div>` : ''}
        ${pip ? `
          <div class="ctrl-row">
            <span class="ctrl-label">PIP Vol</span>
            <input type="range" id="vol-pip" min="0" max="2" step="0.05" value="${pip.volume ?? 1}">
            <span class="ctrl-val" id="val-vol-pip">${Math.round((pip.volume ?? 1) * 100)}%</span>
            <button type="button" class="chip ${pip.muted ? 'is-active' : ''}" id="btn-mute-pip">${pip.muted ? 'Muted' : 'On'}</button>
          </div>` : ''}
        <div class="ctrl-row">
          <button type="button" class="btn-surface is-accent" id="btn-imp-aud">${icon('music', 'cd-ico cd-ico-sm')} Add Music Track</button>
          ${track ? `<button type="button" class="chip is-danger" id="btn-del-aud">Remove Music</button>` : ''}
        </div>
        ${track ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Music Vol</span>
            <input type="range" id="vol-aud" min="0" max="2" step="0.05" value="${track.volume ?? 0.9}">
            <span class="ctrl-val" id="val-vol-aud">${Math.round((track.volume ?? 0.9) * 100)}%</span>
            <button type="button" class="chip ${track.muted ? 'is-active' : ''}" id="btn-mute-aud">${track.muted ? 'Muted' : 'On'}</button>
          </div>` : ''}
      `;
      body.querySelector('#vol-clip')?.addEventListener('input', (e) => {
        body.querySelector('#val-vol-clip').textContent = `${Math.round(Number(e.target.value) * 100)}%`;
        store.mutate('video', (p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) { c.volume = Number(e.target.value); if (c.volume > 0) c.muted = false; } }, { recordHistory: false });
      });
      body.querySelector('#btn-mute-clip')?.addEventListener('click', () => {
        store.mutate('video', (p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.muted = !c.muted; });
      });
      body.querySelector('#vol-pip')?.addEventListener('input', (e) => {
        body.querySelector('#val-vol-pip').textContent = `${Math.round(Number(e.target.value) * 100)}%`;
        store.mutate('video', (p) => { const x = p.pipLayers.find((k) => k.id === pip.id); if (x) { x.volume = Number(e.target.value); if (x.volume > 0) x.muted = false; } }, { recordHistory: false });
      });
      body.querySelector('#btn-mute-pip')?.addEventListener('click', () => {
        store.mutate('video', (p) => { const x = p.pipLayers.find((k) => k.id === pip.id); if (x) x.muted = !x.muted; });
      });
      body.querySelector('#btn-imp-aud').addEventListener('click', () => this.audioInput.click());
      body.querySelector('#btn-del-aud')?.addEventListener('click', () => {
        store.mutate('video', (p) => { p.audioTracks = p.audioTracks.filter((a) => a.id !== track.id); });
      });
      body.querySelector('#vol-aud')?.addEventListener('input', (e) => {
        body.querySelector('#val-vol-aud').textContent = `${Math.round(Number(e.target.value) * 100)}%`;
        store.mutate('video', (p) => { const a = p.audioTracks.find((x) => x.id === track.id); if (a) { a.volume = Number(e.target.value); if (a.volume > 0) a.muted = false; } }, { recordHistory: false });
      });
      body.querySelector('#btn-mute-aud')?.addEventListener('click', () => {
        store.mutate('video', (p) => { const a = p.audioTracks.find((x) => x.id === track.id); if (a) a.muted = !a.muted; });
      });
      return;
    }

    if (this.activeTool === 'bg') {
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Canvas Ratio</span>
          <div class="chip-row">
            ${['9:16', '4:5', '1:1', '16:9'].map((r) => `<button type="button" class="chip ${project.canvasRatio === r ? 'is-active' : ''}" data-ratio="${r}">${r}</button>`).join('')}
          </div>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Fill Mode</span>
          <div class="chip-row">
            ${['blur', 'color', 'gradient'].map((m) => `<button type="button" class="chip ${project.backgroundMode === m ? 'is-active' : ''}" data-bg-mode="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}
          </div>
        </div>
        ${project.backgroundMode === 'blur' ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Blur Level</span>
            <div class="chip-row">
              ${BLUR_LEVELS.map((b) => `<button type="button" class="chip ${project.backgroundBlur === b.id ? 'is-active' : ''}" data-blur-lv="${b.id}">${b.label}</button>`).join('')}
            </div>
          </div>` : ''}
        ${project.backgroundMode === 'color' ? `
          <div class="color-swatch-row">
            ${BG_SWATCHES.map((c) => `<button type="button" class="swatch-btn ${project.backgroundColor === c ? 'is-active' : ''}" data-bg-col="${c}" style="background:${c}"></button>`).join('')}
            <input type="color" class="color-input-mini" id="ve-bg-picker" value="${project.backgroundColor}">
          </div>` : ''}
        ${project.backgroundMode === 'gradient' ? `
          <div class="color-swatch-row">
            ${BG_GRADIENTS.map((g, i) => `<button type="button" class="swatch-btn" data-grad-idx="${i}" style="background:linear-gradient(${g[0]}, ${g[1]})"></button>`).join('')}
          </div>` : ''}
      `;
      body.querySelectorAll('[data-ratio]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { p.canvasRatio = b.dataset.ratio; })));
      body.querySelectorAll('[data-bg-mode]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { p.backgroundMode = b.dataset.bgMode; })));
      body.querySelectorAll('[data-blur-lv]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { p.backgroundBlur = Number(b.dataset.blurLv); })));
      body.querySelectorAll('[data-bg-col]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { p.backgroundColor = b.dataset.bgCol; })));
      body.querySelector('#ve-bg-picker')?.addEventListener('input', (e) => store.mutate('video', (p) => { p.backgroundColor = e.target.value; }, { recordHistory: false }));
      body.querySelectorAll('[data-grad-idx]').forEach((b) => b.addEventListener('click', () => {
        const g = BG_GRADIENTS[Number(b.dataset.gradIdx)];
        if (g) store.mutate('video', (p) => { p.backgroundGradient = [...g]; });
      }));
      return;
    }

    if (this.activeTool === 'adjust') {
      const clip = this.getSelectedClip();
      if (!clip) { body.innerHTML = `<div class="empty-sub">Import a clip to adjust color or apply effects.</div>`; return; }
      const fxRow = document.createElement('div');
      fxRow.innerHTML = `
        <div class="ctrl-row"><span class="ctrl-label">Canvas FX</span></div>
        <div class="chip-scroll">
          ${CANVAS_EFFECTS.map((fx) => `<button type="button" class="chip ${clip.effect === fx.id ? 'is-active' : ''}" data-ve-fx="${fx.id}">${fx.label}</button>`).join('')}
        </div>
      `;
      fxRow.querySelectorAll('[data-ve-fx]').forEach((b) => b.addEventListener('click', () => {
        store.mutate('video', (p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.effect = b.dataset.veFx; });
      }));
      const adjWrap = document.createElement('div');
      adjWrap.style.display = 'flex';
      adjWrap.style.flexDirection = 'column';
      adjWrap.style.gap = '8px';
      renderSharedAdjustControls(adjWrap, clip.adjust, {
        onSnapshot: () => store.snapshot('video'),
        onChange: (key, val) => {
          store.mutate('video', (p) => {
            const c = p.clips.find((x) => x.id === clip.id);
            if (c) { if (!c.adjust) c.adjust = createDefaultAdjust(); c.adjust[key] = val; }
          }, { recordHistory: false });
        },
        onReset: () => {
          store.mutate('video', (p) => {
            const c = p.clips.find((x) => x.id === clip.id);
            if (c) { c.grade = 'original'; c.effect = 'none'; c.adjust = createDefaultAdjust(); }
          });
        }
      });
      body.appendChild(fxRow);
      body.appendChild(adjWrap);
      return;
    }

    if (this.activeTool === 'hd') {
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">HD Enhancer</span>
          <div class="chip-row">
            ${HD_ENHANCE_MODES.map((m) => `<button type="button" class="chip ${(project.hdEnhance || 'off') === m.id ? 'is-active' : ''}" data-hd="${m.id}">${m.label}</button>`).join('')}
          </div>
        </div>
        <div class="empty-sub">Applies real-time unsharp-mask clarity, micro-contrast, and mild denoise identically in live preview and export.</div>
      `;
      body.querySelectorAll('[data-hd]').forEach((b) => b.addEventListener('click', () => {
        store.mutate('video', (p) => { p.hdEnhance = b.dataset.hd; });
        showToast(`HD Quality Enhancer: ${b.textContent}`);
      }));
      return;
    }

    if (this.activeTool === 'remover') {
      const regions = project.markRegions || [];
      const sel = regions.find((r) => r.id === this.selectedMarkId) || regions[regions.length - 1] || null;
      const total = Math.max(1, getVideoProjectDuration(project));
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Draw Mode</span>
          <div class="chip-row">
            <button type="button" class="chip ${this.markDrawMode === 'box' ? 'is-active' : ''}" data-md="box">Box Area</button>
            <button type="button" class="chip ${this.markDrawMode === 'brush' ? 'is-active' : ''}" data-md="brush">Brush</button>
          </div>
        </div>
        ${this.markDrawMode === 'brush' ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Brush Size</span>
            <input type="range" id="rng-mark-brush" min="0.02" max="0.12" step="0.005" value="${this.markBrushSize}">
            <span class="ctrl-val">${Math.round(this.markBrushSize * 100)}%</span>
          </div>` : ''}
        <div class="ctrl-row">
          <span class="ctrl-label">Edge Feather</span>
          <input type="range" id="rng-mark-feather" min="2" max="18" step="1" value="${sel ? sel.feather : this.markFeather}">
          <span class="ctrl-val">${sel ? sel.feather : this.markFeather}px</span>
        </div>
        ${sel ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Timing</span>
            <input type="range" id="rng-mark-start" min="0" max="${total.toFixed(1)}" step="0.1" value="${sel.startTime}">
            <input type="range" id="rng-mark-end" min="0.1" max="${total.toFixed(1)}" step="0.1" value="${sel.endTime}">
            <span class="ctrl-val">${sel.startTime.toFixed(1)}-${sel.endTime.toFixed(1)}s</span>
          </div>` : `<div class="empty-sub">Draw a box or brush stroke over your corner logo, date stamp, or burned-in caption on the preview canvas.</div>`}
        ${regions.length ? `
          <div class="item-list">
            ${regions.map((r, i) => `
              <div class="item-card ${sel?.id === r.id ? 'is-selected' : ''}" data-sel-mark="${r.id}">
                <div class="item-card-info"><div class="item-card-title">Mark #${i + 1} (${r.type})</div><div class="item-card-sub">${r.startTime.toFixed(1)}s &ndash; ${r.endTime.toFixed(1)}s</div></div>
                <button type="button" class="chip is-danger" data-del-mark="${r.id}">Remove</button>
              </div>`).join('')}
          </div>` : ''}
      `;
      body.querySelectorAll('[data-md]').forEach((b) => b.addEventListener('click', () => { this.markDrawMode = b.dataset.md; this.updateStageHint(); this.renderInspector(); }));
      body.querySelector('#rng-mark-brush')?.addEventListener('input', (e) => { this.markBrushSize = Number(e.target.value); });
      body.querySelector('#rng-mark-feather')?.addEventListener('change', (e) => {
        const val = Number(e.target.value); this.markFeather = val;
        if (sel) store.mutate('video', (p) => { const r = p.markRegions.find((x) => x.id === sel.id); if (r) r.feather = val; });
      });
      body.querySelector('#rng-mark-start')?.addEventListener('change', (e) => {
        store.mutate('video', (p) => { const r = p.markRegions.find((x) => x.id === sel.id); if (r) r.startTime = clamp(Number(e.target.value), 0, Math.max(0, r.endTime - 0.1)); });
      });
      body.querySelector('#rng-mark-end')?.addEventListener('change', (e) => {
        store.mutate('video', (p) => { const r = p.markRegions.find((x) => x.id === sel.id); if (r) r.endTime = clamp(Number(e.target.value), r.startTime + 0.1, total); });
      });
      body.querySelectorAll('[data-sel-mark]').forEach((card) => card.addEventListener('click', (e) => {
        if (e.target.closest('[data-del-mark]')) return;
        this.selectedMarkId = card.dataset.selMark; this.refreshAll();
      }));
      body.querySelectorAll('[data-del-mark]').forEach((btn) => btn.addEventListener('click', () => {
        store.mutate('video', (p) => { p.markRegions = p.markRegions.filter((r) => r.id !== btn.dataset.delMark); });
      }));
      return;
    }

    if (this.activeTool === 'text') {
      const list = project.textLayers || [];
      const sel = list.find((t) => t.id === this.selectedTextId) || list[0] || null;
      const total = Math.max(1, getVideoProjectDuration(project));
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface is-accent" id="btn-add-text">${icon('plus', 'cd-ico cd-ico-sm')} Add Text</button>
          ${sel ? `<button type="button" class="chip is-danger" id="btn-del-text">Delete</button>` : ''}
        </div>
        ${list.length > 1 ? `
          <div class="chip-scroll">
            ${list.map((t, i) => `<button type="button" class="chip ${sel?.id === t.id ? 'is-active' : ''}" data-sel-txt="${t.id}">#${i + 1} ${escapeHtml((t.text || 'Text').slice(0, 12))}</button>`).join('')}
          </div>` : ''}
        ${sel ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Font</span>
            <div class="chip-row">
              ${TEXT_FONTS.map((f) => `<button type="button" class="chip ${sel.font === f.id ? 'is-active' : ''}" data-txt-font="${f.id}">${f.label}</button>`).join('')}
            </div>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Animation</span>
            <div class="chip-scroll">
              ${TEXT_ANIMATIONS.map((a) => `<button type="button" class="chip ${sel.animation === a.id ? 'is-active' : ''}" data-txt-anim="${a.id}">${a.label}</button>`).join('')}
            </div>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Style</span>
            <div class="chip-row">
              <button type="button" class="chip ${sel.bgPill ? 'is-active' : ''}" id="btn-txt-pill">BG Pill</button>
              ${['left', 'center', 'right'].map((al) => `<button type="button" class="chip ${sel.align === al ? 'is-active' : ''}" data-txt-align="${al}">${al[0].toUpperCase()}</button>`).join('')}
              <input type="color" class="color-input-mini" id="inp-txt-color" value="${sel.color || '#FFFFFF'}">
            </div>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Size</span>
            <input type="range" id="rng-txt-size" min="0.035" max="0.14" step="0.004" value="${sel.size || 0.068}">
            <span class="ctrl-val">${Math.round((sel.size || 0.068) * 500)}px</span>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Timing</span>
            <input type="range" id="rng-txt-start" min="0" max="${total.toFixed(1)}" step="0.1" value="${sel.startTime}">
            <input type="range" id="rng-txt-end" min="0.2" max="${total.toFixed(1)}" step="0.1" value="${sel.endTime}">
            <span class="ctrl-val">${sel.startTime.toFixed(1)}-${sel.endTime.toFixed(1)}s</span>
          </div>
        ` : `<div class="empty-sub">Tap Add Text to place a caption. Type smoothly in the persistent text bar above.</div>`}
      `;
      body.querySelector('#btn-add-text').addEventListener('click', () => this.addTextLayer());
      body.querySelector('#btn-del-text')?.addEventListener('click', () => {
        store.mutate('video', (p) => { p.textLayers = p.textLayers.filter((t) => t.id !== sel.id); });
        textDock.hide();
      });
      body.querySelectorAll('[data-sel-txt]').forEach((b) => b.addEventListener('click', () => {
        this.selectedTextId = b.dataset.selTxt;
        this.refreshAll();
        this.syncTextDock(false);
      }));
      body.querySelectorAll('[data-txt-font]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.font = b.dataset.txtFont; })));
      body.querySelectorAll('[data-txt-anim]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.animation = b.dataset.txtAnim; })));
      body.querySelector('#btn-txt-pill')?.addEventListener('click', () => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.bgPill = !t.bgPill; }));
      body.querySelectorAll('[data-txt-align]').forEach((b) => b.addEventListener('click', () => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.align = b.dataset.txtAlign; })));
      body.querySelector('#inp-txt-color')?.addEventListener('input', (e) => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.color = e.target.value; }, { recordHistory: false }));
      body.querySelector('#rng-txt-size')?.addEventListener('change', (e) => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.size = Number(e.target.value); }));
      body.querySelector('#rng-txt-start')?.addEventListener('change', (e) => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.startTime = clamp(Number(e.target.value), 0, Math.max(0, t.endTime - 0.2)); }));
      body.querySelector('#rng-txt-end')?.addEventListener('change', (e) => store.mutate('video', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.endTime = clamp(Number(e.target.value), t.startTime + 0.2, total); }));
      return;
    }

    if (this.activeTool === 'sticker') {
      const list = project.stickerLayers || [];
      const sel = list.find((s) => s.id === this.selectedStickerId) || list[0] || null;
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface" id="btn-imp-stk">${icon('photo', 'cd-ico cd-ico-sm')} Custom Image</button>
          ${sel ? `<button type="button" class="chip is-danger" id="btn-del-stk">Delete Selected</button>` : ''}
        </div>
        <div class="chip-scroll">
          ${VECTOR_SHAPES.map((s) => `<button type="button" class="chip" data-add-shape="${s.id}">${s.label}</button>`).join('')}
        </div>
        <div class="sticker-grid">
          ${EMOJI_STICKERS.map((em) => `<button type="button" class="sticker-cell" data-add-emoji="${em}">${em}</button>`).join('')}
        </div>
        ${sel ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Scale</span>
            <input type="range" id="rng-stk-scale" min="0.08" max="0.55" step="0.02" value="${sel.scale || 0.2}">
            <span class="ctrl-val">${Math.round((sel.scale || 0.2) * 100)}%</span>
          </div>` : ''}
      `;
      body.querySelector('#btn-imp-stk').addEventListener('click', () => this.stickerInput.click());
      body.querySelector('#btn-del-stk')?.addEventListener('click', () => store.mutate('video', (p) => { p.stickerLayers = p.stickerLayers.filter((s) => s.id !== sel.id); }));
      body.querySelectorAll('[data-add-shape]').forEach((b) => b.addEventListener('click', () => this.addStickerLayer({ kind: 'shape', value: b.dataset.addShape, color: '#4F8CFF' })));
      body.querySelectorAll('[data-add-emoji]').forEach((b) => b.addEventListener('click', () => this.addStickerLayer({ kind: 'emoji', value: b.dataset.addEmoji })));
      body.querySelector('#rng-stk-scale')?.addEventListener('change', (e) => store.mutate('video', (p) => { const s = p.stickerLayers.find((x) => x.id === sel.id); if (s) s.scale = Number(e.target.value); }));
      return;
    }

    if (this.activeTool === 'compress') {
      const dur = getVideoProjectDuration(project);
      const estMB = estimateExportMB(dur, project.compressPreset, project.resolution);
      const usedMB = (getVideoProjectMediaBytes(project) / (1024 * 1024)).toFixed(1);
      const recommendCompact = dur > COMPACT_RECOMMEND_SECONDS && project.compressPreset !== 'compact';
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Compression</span>
          <span class="ctrl-val" id="ve-est-mb">~${estMB.toFixed(1)} MB</span>
        </div>
        <div class="chip-scroll">
          ${COMPRESS_PRESETS.map((cp) => `<button type="button" class="chip ${project.compressPreset === cp.id ? 'is-active' : ''}" data-comp="${cp.id}">${cp.label}</button>`).join('')}
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Resolution</span>
          <div class="chip-row">
            <button type="button" class="chip ${project.resolution === '720p' ? 'is-active' : ''}" data-res="720p">720p</button>
            <button type="button" class="chip ${project.resolution === '1080p' ? 'is-active' : ''}" data-res="1080p">1080p</button>
            <button type="button" class="btn-primary-sm" id="ve-comp-export">Export Now</button>
          </div>
        </div>
        <div class="item-card-sub">Project media: ${usedMB} / 400 MB &middot; Clips: ${project.clips.length}/${MAX_VIDEO_CLIPS} &middot; Max 250 MB/file</div>
        ${recommendCompact ? `<div class="item-card-sub" style="color:var(--warn)">Tip: Compact (720p) is recommended for projects over 2:00.</div>` : ''}
      `;
      body.querySelectorAll('[data-comp]').forEach((b) => b.addEventListener('click', () => {
        const meta = COMPRESS_PRESETS.find((c) => c.id === b.dataset.comp);
        store.mutate('video', (p) => { p.compressPreset = b.dataset.comp; if (meta?.defaultRes) p.resolution = meta.defaultRes; });
      }));
      body.querySelectorAll('[data-res]').forEach((b) => b.addEventListener('click', () => {
        store.mutate('video', (p) => { p.resolution = b.dataset.res; });
      }));
      body.querySelector('#ve-comp-export').addEventListener('click', () => this.onOpenExport?.());
    }
  }
}
