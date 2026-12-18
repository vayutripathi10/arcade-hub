// ClipDeck v2 Mode 3: Collage Maker (Grid + Freestyle Collage)
// Supports 2-9 local photos, standard grid layouts + Freestyle mode (drag-to-move, pinch/slider resize, rotate,
// bring-to-front/send-to-back z-order, card border & shadow), shared filter strip + 6 adjustments,
// Background/Colors, HD Quality Enhancer, Box/Brush Remover, Persistent-Input Text, Stickers, High-Res PNG/JPG Export & Share.

import { createDefaultAdjust, getMedia, registerMedia, store } from './state.js';
import {
  BG_GRADIENTS,
  BG_SWATCHES,
  BLUR_LEVELS,
  EMOJI_STICKERS,
  TEXT_FONTS,
  VECTOR_SHAPES,
  clamp,
  fitFrameToStage,
  getExportDimensions,
  getPreviewDimensions,
  loadImageFromUrl,
  showToast,
  uid
} from './utils.js';
import {
  HD_ENHANCE_MODES,
  applyHdQualityEnhancer,
  applySharedPostEffects,
  buildSharedCanvasFilter,
  renderSharedAdjustControls,
  renderSharedFilterStrip
} from './filters.js';
import { icon } from './icons.js';
import { drawCanvasBackground, drawDraftMarkOverlay, drawStickerLayers, drawTimedTextLayers } from './renderer.js';
import { applyMarkRemovalRegions } from './mark-remover.js';
import { textDock } from './text-dock.js';

export const COLLAGE_LAYOUTS = [
  { id: '2-vert', label: '2 Vert', slots: 2, rects: [
    { x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }
  ]},
  { id: '2-horiz', label: '2 Horiz', slots: 2, rects: [
    { x: 0, y: 0, w: 1, h: 0.5 }, { x: 0, y: 0.5, w: 1, h: 0.5 }
  ]},
  { id: '3-grid', label: '3 Grid', slots: 3, rects: [
    { x: 0, y: 0, w: 1, h: 0.5 }, { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
  ]},
  { id: '4-grid', label: '4 Grid', slots: 4, rects: [
    { x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
  ]},
  { id: '6-grid', label: '6 Grid', slots: 6, rects: [
    { x: 0, y: 0, w: 0.5, h: 1 / 3 }, { x: 0.5, y: 0, w: 0.5, h: 1 / 3 },
    { x: 0, y: 1 / 3, w: 0.5, h: 1 / 3 }, { x: 0.5, y: 1 / 3, w: 0.5, h: 1 / 3 },
    { x: 0, y: 2 / 3, w: 0.5, h: 1 / 3 }, { x: 0.5, y: 2 / 3, w: 0.5, h: 1 / 3 }
  ]},
  { id: '9-grid', label: '9 Grid', slots: 9, rects: Array.from({ length: 9 }, (_, i) => ({
    x: (i % 3) / 3, y: Math.floor(i / 3) / 3, w: 1 / 3, h: 1 / 3
  }))}
];

const CO_DOCK_TOOLS = [
  { id: 'layout', label: 'Layout', ico: 'grid' },
  { id: 'bg', label: 'Bg/Style', ico: 'canvas' },
  { id: 'cell', label: 'Item', ico: 'layers' },
  { id: 'adjust', label: 'Adjust', ico: 'adjust' },
  { id: 'hd', label: 'Enhance', ico: 'hd' },
  { id: 'remover', label: 'Remover', ico: 'markRemove' },
  { id: 'text', label: 'Text', ico: 'text' },
  { id: 'sticker', label: 'Sticker', ico: 'sticker' }
];

function computeCellBoxes(layoutId, w, h, margin, gap) {
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === layoutId) || COLLAGE_LAYOUTS[3];
  const innerW = Math.max(20, w - margin * 2);
  const innerH = Math.max(20, h - margin * 2);
  const halfGap = gap / 2;

  return layout.rects.map((r) => {
    const left = margin + r.x * innerW + (r.x > 0.001 ? halfGap : 0);
    const top = margin + r.y * innerH + (r.y > 0.001 ? halfGap : 0);
    const right = margin + (r.x + r.w) * innerW - (r.x + r.w < 0.999 ? halfGap : 0);
    const bottom = margin + (r.y + r.h) * innerH - (r.y + r.h < 0.999 ? halfGap : 0);
    return { x: left, y: top, w: Math.max(8, right - left), h: Math.max(8, bottom - top) };
  });
}

function getFreestyleCardDims(cell, w, h) {
  const media = cell?.mediaId ? getMedia(cell.mediaId) : null;
  const img = media?.element;
  const aspect = img ? (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1) : 1;
  const base = Math.min(w, h) * clamp(cell.scale || 0.44, 0.18, 1.15);
  const cw = aspect >= 1 ? base : base * aspect;
  const ch = aspect >= 1 ? base / aspect : base;
  return { cx: (cell.x ?? 0.5) * w, cy: (cell.y ?? 0.5) * h, cw, ch };
}

export function renderCollageCanvas(ctx, w, h, project, opts = {}) {
  const scaleFactor = w / 600;
  const margin = (project.margin ?? 12) * scaleFactor;
  const gap = (project.gap ?? 8) * scaleFactor;
  const radius = (project.radius ?? 10) * scaleFactor;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // 1. Background (color / blur level / gradient)
  const firstMedia = project.cells.find((c) => c?.mediaId);
  const bgSource = firstMedia ? getMedia(firstMedia.mediaId)?.element : null;
  drawCanvasBackground(ctx, w, h, {
    mode: project.bgMode || 'color',
    blurLevel: project.bgBlur ?? 2,
    color: project.bgColor || '#0F0F12',
    gradient: project.bgGradient || ['#1E2538', '#0F0F12']
  }, bgSource);

  const sharedFilterStr = buildSharedCanvasFilter(project.adjust, project.filter || 'original');

  // 2A. FREESTYLE COLLAGE RENDERING
  if (project.collageMode === 'freestyle') {
    const ordered = project.cells
      .map((cell, idx) => ({ cell, idx }))
      .filter((entry) => entry.cell?.mediaId)
      .sort((a, b) => (a.cell.zIndex ?? a.idx) - (b.cell.zIndex ?? b.idx));

    for (const { cell, idx } of ordered) {
      const media = getMedia(cell.mediaId);
      if (!media?.element) continue;
      const img = media.element;
      const { cx, cy, cw, ch } = getFreestyleCardDims(cell, w, h);
      const rotRad = ((cell.freeRot ?? 0) * Math.PI) / 180;
      const bw = (cell.borderWidth ?? 6) * scaleFactor;
      const cardRad = Math.min(radius, cw * 0.25, ch * 0.25);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotRad);

      // Optional soft card drop shadow
      if (cell.shadow !== false) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
        ctx.shadowBlur = 18 * scaleFactor;
        ctx.shadowOffsetY = 6 * scaleFactor;
        ctx.fillStyle = bw > 0 ? (cell.borderColor || '#FFFFFF') : '#18181D';
        ctx.beginPath();
        ctx.roundRect(-cw / 2 - bw, -ch / 2 - bw, cw + bw * 2, ch + bw * 2, cardRad + bw * 0.4);
        ctx.fill();
        ctx.restore();
      } else if (bw > 0) {
        ctx.fillStyle = cell.borderColor || '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(-cw / 2 - bw, -ch / 2 - bw, cw + bw * 2, ch + bw * 2, cardRad + bw * 0.4);
        ctx.fill();
      }

      // Photo inside clipped card
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-cw / 2, -ch / 2, cw, ch, cardRad);
      ctx.clip();
      ctx.filter = cell.filter && cell.filter !== 'inherit'
        ? buildSharedCanvasFilter(project.adjust, cell.filter)
        : sharedFilterStr;
      ctx.drawImage(img, -cw / 2, -ch / 2, cw, ch);
      ctx.restore();

      if (!opts.isExport && opts.selectedCellIdx === idx) {
        ctx.strokeStyle = '#4F8CFF';
        ctx.lineWidth = Math.max(2, 2.2 * scaleFactor);
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(-cw / 2 - bw - 3, -ch / 2 - bw - 3, cw + bw * 2 + 6, ch + bw * 2 + 6);
      }

      ctx.restore();
    }
  } else {
    // 2B. STANDARD GRID COLLAGE RENDERING
    const boxes = computeCellBoxes(project.layout, w, h, margin, gap);

    boxes.forEach((box, idx) => {
      const cell = project.cells[idx];
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, Math.min(radius, box.w / 2, box.h / 2));
      ctx.clip();

      ctx.fillStyle = '#18181D';
      ctx.fillRect(box.x, box.y, box.w, box.h);

      const media = cell?.mediaId ? getMedia(cell.mediaId) : null;
      if (media?.element) {
        const img = media.element;
        const iw = img.naturalWidth || 1;
        const ih = img.naturalHeight || 1;
        const rot = ((cell.rotation || 0) % 360 + 360) % 360;
        const swapped = rot === 90 || rot === 270;
        const effW = swapped ? ih : iw;
        const effH = swapped ? iw : ih;
        const baseScale = Math.max(box.w / effW, box.h / effH);
        const zoom = clamp(cell.zoom || 1, 1, 3);
        const drawW = iw * baseScale * zoom;
        const drawH = ih * baseScale * zoom;
        const panX = (cell.panX || 0) * box.w * 0.5;
        const panY = (cell.panY || 0) * box.h * 0.5;

        ctx.save();
        ctx.filter = cell.filter && cell.filter !== 'inherit'
          ? buildSharedCanvasFilter(project.adjust, cell.filter)
          : sharedFilterStr;
        ctx.translate(box.x + box.w / 2 + panX, box.y + box.h / 2 + panY);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      } else if (!opts.isExport) {
        ctx.fillStyle = '#525262';
        ctx.font = `600 ${Math.round(13 * scaleFactor)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+ Photo ${idx + 1}`, box.x + box.w / 2, box.y + box.h / 2);
      }

      ctx.restore();

      if (!opts.isExport && (opts.selectedCellIdx === idx || opts.swapSourceIdx === idx)) {
        ctx.save();
        ctx.strokeStyle = opts.swapSourceIdx === idx ? '#34B37B' : '#4F8CFF';
        ctx.lineWidth = Math.max(2, 2.4 * scaleFactor);
        ctx.beginPath();
        ctx.roundRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2, Math.min(radius, box.w / 2, box.h / 2));
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  // 3. Shared Preset Tint, Grain & Vignette
  applySharedPostEffects(ctx, w, h, project.adjust, project.filter || 'original', 0.5);

  // 4. Instant Edge-Blend Mark Remover
  applyMarkRemovalRegions(ctx, w, h, project.markRegions, 0, {
    showGuides: Boolean(opts.showMarkGuides && !opts.isExport),
    selectedRegionId: opts.selectedMarkId
  });

  // 5. HD Quality Enhancer
  applyHdQualityEnhancer(ctx, w, h, project.hdEnhance || 'off');

  // 6. Stickers & Text overlays
  drawStickerLayers(ctx, w, h, project.stickerLayers, 0, {
    ignoreTiming: true, selectedOverlayId: opts.selectedOverlayId, isExport: opts.isExport
  });
  drawTimedTextLayers(ctx, w, h, project.textLayers, 0, {
    ignoreTiming: true, selectedOverlayId: opts.selectedOverlayId, isExport: opts.isExport
  });

  if (!opts.isExport && opts.draftMark) {
    drawDraftMarkOverlay(ctx, w, h, opts.draftMark);
  }

  ctx.restore();
}

export class CollageController {
  constructor() {
    this.stageWrap = document.getElementById('co-stage-wrap');
    this.canvasFrame = document.getElementById('co-canvas-frame');
    this.canvas = document.getElementById('co-canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.stageBadge = document.getElementById('co-stage-badge');
    this.stageHint = document.getElementById('co-stage-hint');
    this.emptyState = document.getElementById('co-empty-state');
    this.filterStripEl = document.getElementById('co-filter-strip');
    this.inspectorBody = document.getElementById('co-inspector-body');
    this.toolDock = document.getElementById('co-tool-dock');

    this.photosInput = document.getElementById('input-co-photos');
    this.replaceInput = document.getElementById('input-co-replace');
    this.stickerInput = document.getElementById('input-co-sticker');

    this.activeTool = 'layout';
    this.selectedCellIdx = 0;
    this.swapMode = false;
    this.swapSourceIdx = null;
    this.selectedTextId = null;
    this.selectedStickerId = null;
    this.selectedMarkId = null;
    this.markDrawMode = 'box';
    this.markBrushSize = 0.048;
    this.markFeather = 7;
    this.draftMark = null;
    this.dragState = null;
    this.pinchState = null;

    this.initUI();
    this.bindEvents();
    this.resizeCanvas();
    this.refreshAll();
  }

  initUI() {
    this.toolDock.innerHTML = CO_DOCK_TOOLS.map((t) =>
      `<button type="button" class="dock-btn ${t.id === this.activeTool ? 'is-active' : ''}" data-co-tool="${t.id}" id="co-dock-${t.id}">${icon(t.ico, 'cd-ico')}<span>${t.label}</span></button>`
    ).join('');
  }

  bindEvents() {
    document.getElementById('co-empty-import').addEventListener('click', () => this.photosInput.click());

    this.toolDock.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-co-tool]');
      if (!btn) return;
      this.activeTool = btn.dataset.coTool;
      if (this.activeTool !== 'cell') { this.swapMode = false; this.swapSourceIdx = null; }
      this.toolDock.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.coTool === this.activeTool));
      this.refreshAll();
    });

    this.photosInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []).slice(0, 9);
      e.target.value = '';
      if (files.length) await this.importPhotos(files);
    });

    this.replaceInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.replaceCellPhoto(this.selectedCellIdx, file);
    });

    this.stickerInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.importStickerImage(file);
    });

    this.bindCanvasPointerEvents();

    store.subscribe((reason, mode) => {
      if (mode !== 'collage' && reason !== 'undo' && reason !== 'redo') return;
      if (store.activeScreen !== 'collage') return;

      // Focus-safe text input: ONLY redraw canvas while typing!
      if (reason === 'text-input' || textDock.isFocused()) {
        this.renderPreview();
        return;
      }

      this.resizeCanvas();
      this.refreshAll();
    });

    window.addEventListener('resize', () => {
      if (store.activeScreen === 'collage') {
        this.resizeCanvas();
        this.renderPreview();
      }
    });
  }

  bindCanvasPointerEvents() {
    const getCanvasPt = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        nx: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
        ny: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
        px: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.canvas.width,
        py: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.canvas.height
      };
    };

    // Two-finger pinch resize for Freestyle card
    this.canvas.addEventListener('touchstart', (e) => {
      const project = store.getProject('collage');
      if (e.touches.length === 2 && project.collageMode === 'freestyle') {
        const cell = project.cells[this.selectedCellIdx];
        if (!cell) return;
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        store.snapshot('collage');
        this.pinchState = { idx: this.selectedCellIdx, startDist: dist, origScale: cell.scale || 0.44 };
      }
    }, { passive: true });

    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && this.pinchState) {
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const factor = dist / Math.max(12, this.pinchState.startDist);
        store.mutate('collage', (p) => {
          const c = p.cells[this.pinchState.idx];
          if (c) c.scale = clamp(Number((this.pinchState.origScale * factor).toFixed(3)), 0.18, 1.15);
        }, { recordHistory: false });
      }
    }, { passive: true });

    this.canvas.addEventListener('touchend', () => { this.pinchState = null; }, { passive: true });

    this.canvas.addEventListener('pointerdown', (e) => {
      const project = store.getProject('collage');
      if (!project.cells.length) return;
      const pt = getCanvasPt(e);

      // 1. Remover tool draw
      if (this.activeTool === 'remover') {
        this.canvas.setPointerCapture(e.pointerId);
        this.draftMark = this.markDrawMode === 'box'
          ? { type: 'box', startX: pt.nx, startY: pt.ny, x: pt.nx, y: pt.ny, w: 0.01, h: 0.01 }
          : { type: 'brush', brushSize: this.markBrushSize, points: [{ x: pt.nx, y: pt.ny }] };
        this.renderPreview();
        return;
      }

      // 2. Text / Sticker drag
      for (let i = project.textLayers.length - 1; i >= 0; i--) {
        const t = project.textLayers[i];
        if (Math.abs(pt.nx - t.x) <= 0.16 && Math.abs(pt.ny - t.y) <= 0.09) {
          this.canvas.setPointerCapture(e.pointerId);
          this.selectedTextId = t.id; this.selectedStickerId = null;
          store.snapshot('collage');
          this.dragState = { kind: 'text', id: t.id, offX: t.x - pt.nx, offY: t.y - pt.ny };
          this.renderPreview();
          return;
        }
      }
      for (let i = project.stickerLayers.length - 1; i >= 0; i--) {
        const s = project.stickerLayers[i];
        if (Math.abs(pt.nx - s.x) <= 0.14 && Math.abs(pt.ny - s.y) <= 0.11) {
          this.canvas.setPointerCapture(e.pointerId);
          this.selectedStickerId = s.id; this.selectedTextId = null;
          store.snapshot('collage');
          this.dragState = { kind: 'sticker', id: s.id, offX: s.x - pt.nx, offY: s.y - pt.ny };
          this.renderPreview();
          return;
        }
      }

      // 3A. Freestyle Collage hit-test (top z-index first) & free drag-to-move
      if (project.collageMode === 'freestyle') {
        const ordered = project.cells
          .map((cell, idx) => ({ cell, idx }))
          .filter((entry) => entry.cell?.mediaId)
          .sort((a, b) => (b.cell.zIndex ?? b.idx) - (a.cell.zIndex ?? a.idx));

        for (const { cell, idx } of ordered) {
          const { cx, cy, cw, ch } = getFreestyleCardDims(cell, this.canvas.width, this.canvas.height);
          if (Math.abs(pt.px - cx) <= cw * 0.56 && Math.abs(pt.py - cy) <= ch * 0.56) {
            this.canvas.setPointerCapture(e.pointerId);
            this.selectedCellIdx = idx;
            store.snapshot('collage');
            this.dragState = { kind: 'freestyle-move', idx, offX: (cell.x ?? 0.5) - pt.nx, offY: (cell.y ?? 0.5) - pt.ny };
            this.refreshAll();
            return;
          }
        }
        return;
      }

      // 3B. Grid Collage hit-test
      const scaleFactor = this.canvas.width / 600;
      const boxes = computeCellBoxes(project.layout, this.canvas.width, this.canvas.height, (project.margin ?? 12) * scaleFactor, (project.gap ?? 8) * scaleFactor);
      const hitIdx = boxes.findIndex((b) => pt.px >= b.x && pt.px <= b.x + b.w && pt.py >= b.y && pt.py <= b.y + b.h);
      if (hitIdx < 0) return;

      if (this.swapMode) {
        if (this.swapSourceIdx === null) {
          this.swapSourceIdx = hitIdx;
          this.selectedCellIdx = hitIdx;
          showToast(`Selected cell ${hitIdx + 1} — tap another cell to swap`);
          this.refreshAll();
        } else if (this.swapSourceIdx === hitIdx) {
          this.swapSourceIdx = null;
          this.refreshAll();
        } else {
          const a = this.swapSourceIdx, b = hitIdx;
          store.mutate('collage', (p) => {
            while (p.cells.length <= Math.max(a, b)) p.cells.push(this.makeEmptyCell(p.cells.length));
            const tmp = p.cells[a]; p.cells[a] = p.cells[b]; p.cells[b] = tmp;
          });
          this.swapSourceIdx = null;
          this.selectedCellIdx = b;
          showToast(`Swapped cell ${a + 1} & cell ${b + 1}`);
        }
        return;
      }

      this.selectedCellIdx = hitIdx;
      const cell = project.cells[hitIdx];
      if (cell?.mediaId) {
        this.canvas.setPointerCapture(e.pointerId);
        store.snapshot('collage');
        this.dragState = { kind: 'cell-pan', idx: hitIdx, startX: pt.nx, startY: pt.ny, origPanX: cell.panX || 0, origPanY: cell.panY || 0 };
      }
      this.refreshAll();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.draftMark && !this.dragState) return;
      const pt = getCanvasPt(e);

      if (this.draftMark) {
        if (this.draftMark.type === 'box') {
          this.draftMark.x = Math.min(this.draftMark.startX, pt.nx);
          this.draftMark.y = Math.min(this.draftMark.startY, pt.ny);
          this.draftMark.w = Math.max(0.02, Math.abs(pt.nx - this.draftMark.startX));
          this.draftMark.h = Math.max(0.02, Math.abs(pt.ny - this.draftMark.startY));
        } else {
          this.draftMark.points.push({ x: pt.nx, y: pt.ny });
        }
        this.renderPreview();
        return;
      }

      if (this.dragState.kind === 'text') {
        store.mutate('collage', (p) => {
          const t = p.textLayers.find((x) => x.id === this.dragState.id);
          if (t) { t.x = clamp(pt.nx + this.dragState.offX, 0.05, 0.95); t.y = clamp(pt.ny + this.dragState.offY, 0.05, 0.95); }
        }, { recordHistory: false });
      } else if (this.dragState.kind === 'sticker') {
        store.mutate('collage', (p) => {
          const s = p.stickerLayers.find((x) => x.id === this.dragState.id);
          if (s) { s.x = clamp(pt.nx + this.dragState.offX, 0.05, 0.95); s.y = clamp(pt.ny + this.dragState.offY, 0.05, 0.95); }
        }, { recordHistory: false });
      } else if (this.dragState.kind === 'freestyle-move') {
        store.mutate('collage', (p) => {
          const c = p.cells[this.dragState.idx];
          if (c) { c.x = clamp(pt.nx + this.dragState.offX, 0.06, 0.94); c.y = clamp(pt.ny + this.dragState.offY, 0.06, 0.94); }
        }, { recordHistory: false });
      } else if (this.dragState.kind === 'cell-pan') {
        const dx = (pt.nx - this.dragState.startX) * 2.4;
        const dy = (pt.ny - this.dragState.startY) * 2.4;
        store.mutate('collage', (p) => {
          const c = p.cells[this.dragState.idx];
          if (c) { c.panX = clamp(Number((this.dragState.origPanX + dx).toFixed(3)), -1, 1); c.panY = clamp(Number((this.dragState.origPanY + dy).toFixed(3)), -1, 1); }
        }, { recordHistory: false });
      }
    });

    const endDrag = (e) => {
      if (this.draftMark) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
        const draft = this.draftMark;
        this.draftMark = null;
        const valid = draft.type === 'box' ? (draft.w >= 0.025 && draft.h >= 0.02) : (draft.points.length >= 1);
        if (valid) {
          const region = {
            id: uid('cmark'), type: draft.type,
            x: draft.x ?? 0, y: draft.y ?? 0, w: draft.w ?? 0, h: draft.h ?? 0,
            points: draft.points || [], brushSize: this.markBrushSize, feather: this.markFeather,
            startTime: 0, endTime: 1
          };
          store.mutate('collage', (p) => p.markRegions.push(region));
          this.selectedMarkId = region.id;
          showToast('Mark blended seamlessly');
        }
        this.renderPreview();
      }
      if (this.dragState) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
        this.dragState = null;
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  makeEmptyCell(idx, mediaId = null) {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    return {
      id: uid('cell'),
      mediaId,
      panX: 0, panY: 0, zoom: 1, rotation: 0,
      filter: 'inherit',
      // Freestyle layout defaults (clean staggered polaroid cards)
      x: clamp(0.32 + col * 0.36 + (row % 2) * 0.05, 0.22, 0.78),
      y: clamp(0.28 + row * 0.24, 0.22, 0.78),
      scale: 0.44,
      freeRot: ((idx % 3) - 1) * 7,
      zIndex: idx + 1,
      borderWidth: 6,
      borderColor: '#FFFFFF',
      shadow: true
    };
  }

  async importPhotos(files) {
    const newCells = [];
    const baseIdx = store.getProject('collage').cells.filter((c) => c.mediaId).length;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await loadImageFromUrl(objectUrl);
        const rec = registerMedia({ type: 'photo', name: file.name, objectUrl, element: img, width: img.naturalWidth, height: img.naturalHeight });
        newCells.push(this.makeEmptyCell(baseIdx + newCells.length, rec.id));
      } catch {
        URL.revokeObjectURL(objectUrl);
      }
    }
    if (!newCells.length) { showToast('No supported images found'); return; }

    store.mutate('collage', (p) => {
      const merged = [...p.cells.filter((c) => c.mediaId), ...newCells].slice(0, 9);
      p.cells = merged;
      const count = merged.length;
      if (count <= 2) p.layout = '2-vert';
      else if (count === 3) p.layout = '3-grid';
      else if (count === 4) p.layout = '4-grid';
      else if (count <= 6) p.layout = '6-grid';
      else p.layout = '9-grid';
    });
    this.selectedCellIdx = 0;
    showToast(`Loaded ${newCells.length} photo${newCells.length > 1 ? 's' : ''} into collage`);
  }

  async replaceCellPhoto(idx, file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageFromUrl(objectUrl);
      const rec = registerMedia({ type: 'photo', name: file.name, objectUrl, element: img });
      store.mutate('collage', (p) => {
        while (p.cells.length <= idx) p.cells.push(this.makeEmptyCell(p.cells.length));
        p.cells[idx] = { ...p.cells[idx], mediaId: rec.id, panX: 0, panY: 0, zoom: 1, rotation: 0 };
      });
      showToast(`Updated item ${idx + 1}`);
    } catch {
      URL.revokeObjectURL(objectUrl);
      showToast('Could not decode image');
    }
  }

  async importStickerImage(file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageFromUrl(objectUrl);
      const rec = registerMedia({ type: 'sticker', name: file.name, objectUrl, element: img });
      const st = { id: uid('cstk'), kind: 'image', mediaId: rec.id, value: file.name, scale: 0.22, rotation: 0, x: 0.5, y: 0.5 };
      store.mutate('collage', (p) => p.stickerLayers.push(st));
      this.selectedStickerId = st.id;
    } catch {
      URL.revokeObjectURL(objectUrl);
      showToast('Invalid sticker image');
    }
  }

  exportImageBlob(format = 'png') {
    return new Promise((resolve) => {
      const project = store.getProject('collage');
      const dims = getExportDimensions(project.ratio, '1080p');
      const out = document.createElement('canvas');
      out.width = Math.round(dims.width * 1.4);
      out.height = Math.round(dims.height * 1.4);
      const ctx = out.getContext('2d', { willReadFrequently: true });
      renderCollageCanvas(ctx, out.width, out.height, project, { isExport: true });
      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      out.toBlob((blob) => resolve({ blob, mime, ext: format === 'jpg' ? 'jpg' : 'png', width: out.width, height: out.height }), mime, 0.94);
    });
  }

  onActivate() {
    this.resizeCanvas();
    this.refreshAll();
    this.syncTextDock(false);
  }

  onDeactivate() {
    textDock.hide();
  }

  resizeCanvas() {
    const project = store.getProject('collage');
    const dims = getPreviewDimensions(project.ratio);
    if (this.canvas.width !== dims.width || this.canvas.height !== dims.height) {
      this.canvas.width = dims.width;
      this.canvas.height = dims.height;
    }
    fitFrameToStage(this.canvasFrame, this.stageWrap, project.ratio);
    const meta = COLLAGE_LAYOUTS.find((l) => l.id === project.layout);
    const modeTag = project.collageMode === 'freestyle' ? 'Freestyle' : (meta?.label || project.layout);
    this.stageBadge.textContent = `${modeTag} \u00B7 ${project.ratio}`;
  }

  renderPreview() {
    const project = store.getProject('collage');
    this.emptyState.classList.toggle('is-hidden', project.cells.some((c) => c.mediaId));
    renderCollageCanvas(this.ctx, this.canvas.width, this.canvas.height, project, {
      selectedCellIdx: this.selectedCellIdx,
      swapSourceIdx: this.swapSourceIdx,
      showMarkGuides: this.activeTool === 'remover',
      selectedMarkId: this.selectedMarkId,
      selectedOverlayId: this.activeTool === 'text' ? this.selectedTextId : this.activeTool === 'sticker' ? this.selectedStickerId : null,
      draftMark: this.draftMark,
      isExport: false
    });
  }

  syncTextDock(autoFocus = false) {
    if (store.activeScreen !== 'collage' || this.activeTool !== 'text') {
      if (!textDock.isFocused()) textDock.hide();
      return;
    }
    const sel = store.getProject('collage').textLayers.find((t) => t.id === this.selectedTextId) || store.getProject('collage').textLayers[0] || null;
    if (!sel) { textDock.hide(); return; }
    this.selectedTextId = sel.id;
    textDock.bind({
      mode: 'collage',
      layerId: sel.id,
      value: sel.text,
      label: 'Collage Text',
      autoFocus,
      onSnapshot: () => store.snapshot('collage'),
      onChange: (val) => {
        store.mutate('collage', (p) => {
          const t = p.textLayers.find((x) => x.id === sel.id);
          if (t) t.text = val;
        }, { recordHistory: false, reason: 'text-input' });
      }
    });
  }

  refreshAll() {
    const project = store.getProject('collage');
    renderSharedFilterStrip(this.filterStripEl, project.filter || 'original', (presetId) => {
      store.mutate('collage', (p) => { p.filter = presetId; });
    });
    this.renderPreview();
    this.renderInspector();
    this.syncTextDock(false);

    if (this.activeTool === 'remover' && project.cells.length) {
      this.stageHint.textContent = this.markDrawMode === 'box' ? 'Drag box over unwanted mark' : 'Brush over mark to blend';
      this.stageHint.classList.remove('is-hidden');
    } else if (project.collageMode === 'freestyle' && project.cells.length) {
      this.stageHint.textContent = 'Drag cards to arrange · Pinch to resize';
      this.stageHint.classList.remove('is-hidden');
    } else if (this.swapMode) {
      this.stageHint.textContent = this.swapSourceIdx === null ? 'Tap first cell to swap' : `Tap second cell to swap with #${this.swapSourceIdx + 1}`;
      this.stageHint.classList.remove('is-hidden');
    } else {
      this.stageHint.classList.add('is-hidden');
    }
  }

  renderInspector() {
    const project = store.getProject('collage');
    const body = this.inspectorBody;
    body.innerHTML = '';

    if (this.activeTool === 'layout') {
      body.innerHTML = `
        <div class="ctrl-row">
          <div class="chip-row">
            <button type="button" class="chip ${project.collageMode === 'grid' ? 'is-active' : ''}" data-co-mode="grid" id="co-mode-grid">Grid</button>
            <button type="button" class="chip ${project.collageMode === 'freestyle' ? 'is-active' : ''}" data-co-mode="freestyle" id="co-mode-freestyle">Freestyle</button>
          </div>
          <button type="button" class="btn-surface is-accent" id="co-btn-add-photos">${icon('photo', 'cd-ico cd-ico-sm')} Photos (${project.cells.filter((c) => c.mediaId).length}/9)</button>
        </div>
        ${project.collageMode === 'grid' ? `
          <div class="chip-scroll">
            ${COLLAGE_LAYOUTS.map((l) => `
              <button type="button" class="collage-layout-btn ${project.layout === l.id ? 'is-active' : ''}" data-co-layout="${l.id}">
                <strong>${l.slots}</strong><span>${l.label}</span>
              </button>`).join('')}
          </div>` : `<div class="empty-sub">Freestyle mode active: tap any card on canvas to drag, pinch-resize, rotate, reorder layers, or style borders.</div>`}
        <div class="ctrl-row">
          <span class="ctrl-label">Aspect Ratio</span>
          <div class="chip-row">
            ${['9:16', '4:5', '1:1', '16:9'].map((r) => `<button type="button" class="chip ${project.ratio === r ? 'is-active' : ''}" data-co-ratio="${r}">${r}</button>`).join('')}
          </div>
        </div>
      `;
      body.querySelectorAll('[data-co-mode]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.collageMode = b.dataset.coMode; })));
      body.querySelector('#co-btn-add-photos').addEventListener('click', () => this.photosInput.click());
      body.querySelectorAll('[data-co-layout]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.layout = b.dataset.coLayout; })));
      body.querySelectorAll('[data-co-ratio]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.ratio = b.dataset.coRatio; })));
      return;
    }

    if (this.activeTool === 'bg') {
      body.innerHTML = `
        ${project.collageMode === 'grid' ? `
          <div class="ctrl-row"><span class="ctrl-label">Outer Margin</span><input type="range" id="co-rng-margin" min="0" max="44" step="1" value="${project.margin}"><span class="ctrl-val">${project.margin}px</span></div>
          <div class="ctrl-row"><span class="ctrl-label">Cell Gap</span><input type="range" id="co-rng-gap" min="0" max="34" step="1" value="${project.gap}"><span class="ctrl-val">${project.gap}px</span></div>
        ` : ''}
        <div class="ctrl-row"><span class="ctrl-label">Corner Radius</span><input type="range" id="co-rng-rad" min="0" max="36" step="1" value="${project.radius}"><span class="ctrl-val">${project.radius}px</span></div>
        <div class="ctrl-row">
          <span class="ctrl-label">Background</span>
          <div class="chip-row">
            ${['color', 'blur', 'gradient'].map((m) => `<button type="button" class="chip ${project.bgMode === m ? 'is-active' : ''}" data-co-bg="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}
          </div>
        </div>
        ${project.bgMode === 'blur' ? `
          <div class="ctrl-row"><span class="ctrl-label">Blur Level</span><div class="chip-row">${BLUR_LEVELS.map((b) => `<button type="button" class="chip ${project.bgBlur === b.id ? 'is-active' : ''}" data-co-bl="${b.id}">${b.label}</button>`).join('')}</div></div>` : ''}
        ${project.bgMode === 'color' ? `
          <div class="color-swatch-row">${BG_SWATCHES.map((c) => `<button type="button" class="swatch-btn ${project.bgColor === c ? 'is-active' : ''}" data-co-col="${c}" style="background:${c}"></button>`).join('')}<input type="color" class="color-input-mini" id="co-bg-picker" value="${project.bgColor}"></div>` : ''}
        ${project.bgMode === 'gradient' ? `
          <div class="color-swatch-row">${BG_GRADIENTS.map((g, i) => `<button type="button" class="swatch-btn" data-co-gr="${i}" style="background:linear-gradient(${g[0]}, ${g[1]})"></button>`).join('')}</div>` : ''}
      `;
      const bindSlider = (id, key) => {
        const el = body.querySelector(id);
        if (!el) return;
        el.addEventListener('pointerdown', () => store.snapshot('collage'));
        el.addEventListener('input', (e) => store.mutate('collage', (p) => { p[key] = Number(e.target.value); }, { recordHistory: false }));
      };
      bindSlider('#co-rng-margin', 'margin');
      bindSlider('#co-rng-gap', 'gap');
      bindSlider('#co-rng-rad', 'radius');
      body.querySelectorAll('[data-co-bg]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.bgMode = b.dataset.coBg; })));
      body.querySelectorAll('[data-co-bl]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.bgBlur = Number(b.dataset.coBl); })));
      body.querySelectorAll('[data-co-col]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.bgColor = b.dataset.coCol; })));
      body.querySelector('#co-bg-picker')?.addEventListener('input', (e) => store.mutate('collage', (p) => { p.bgColor = e.target.value; }, { recordHistory: false }));
      body.querySelectorAll('[data-co-gr]').forEach((b) => b.addEventListener('click', () => { const g = BG_GRADIENTS[Number(b.dataset.coGr)]; if (g) store.mutate('collage', (p) => { p.bgGradient = [...g]; }); }));
      return;
    }

    if (this.activeTool === 'cell') {
      const cell = project.cells[this.selectedCellIdx];
      if (!cell) { body.innerHTML = `<div class="empty-sub">Import photos and tap any card/cell on canvas to edit.</div>`; return; }

      if (project.collageMode === 'freestyle') {
        body.innerHTML = `
          <div class="chip-row">
            <button type="button" class="chip" id="co-fs-front">Bring Front</button>
            <button type="button" class="chip" id="co-fs-back">Send Back</button>
            <button type="button" class="chip ${cell.shadow !== false ? 'is-active' : ''}" id="co-fs-shadow">Shadow</button>
            <button type="button" class="chip" id="co-btn-replace">Replace #${this.selectedCellIdx + 1}</button>
          </div>
          <div class="ctrl-row"><span class="ctrl-label">Card Size</span><input type="range" id="co-fs-scale" min="0.18" max="1.1" step="0.02" value="${cell.scale || 0.44}"><span class="ctrl-val">${Math.round((cell.scale || 0.44) * 100)}%</span></div>
          <div class="ctrl-row"><span class="ctrl-label">Rotate</span><input type="range" id="co-fs-rot" min="-180" max="180" step="2" value="${cell.freeRot || 0}"><span class="ctrl-val">${cell.freeRot || 0}&deg;</span></div>
          <div class="ctrl-row">
            <span class="ctrl-label">Border</span>
            <input type="range" id="co-fs-bw" min="0" max="18" step="1" value="${cell.borderWidth ?? 6}">
            <input type="color" class="color-input-mini" id="co-fs-bcol" value="${cell.borderColor || '#FFFFFF'}">
          </div>
        `;
        body.querySelector('#co-fs-front').addEventListener('click', () => {
          store.mutate('collage', (p) => {
            const maxZ = Math.max(1, ...p.cells.map((c, i) => c.zIndex ?? i));
            if (p.cells[this.selectedCellIdx]) p.cells[this.selectedCellIdx].zIndex = maxZ + 1;
          });
        });
        body.querySelector('#co-fs-back').addEventListener('click', () => {
          store.mutate('collage', (p) => {
            const minZ = Math.min(0, ...p.cells.map((c, i) => c.zIndex ?? i));
            if (p.cells[this.selectedCellIdx]) p.cells[this.selectedCellIdx].zIndex = minZ - 1;
          });
        });
        body.querySelector('#co-fs-shadow').addEventListener('click', () => {
          store.mutate('collage', (p) => { const c = p.cells[this.selectedCellIdx]; if (c) c.shadow = c.shadow === false; });
        });
        body.querySelector('#co-btn-replace').addEventListener('click', () => this.replaceInput.click());
        const bindFs = (id, key) => {
          body.querySelector(id).addEventListener('pointerdown', () => store.snapshot('collage'));
          body.querySelector(id).addEventListener('input', (e) => store.mutate('collage', (p) => { const c = p.cells[this.selectedCellIdx]; if (c) c[key] = Number(e.target.value); }, { recordHistory: false }));
        };
        bindFs('#co-fs-scale', 'scale');
        bindFs('#co-fs-rot', 'freeRot');
        bindFs('#co-fs-bw', 'borderWidth');
        body.querySelector('#co-fs-bcol').addEventListener('input', (e) => store.mutate('collage', (p) => { const c = p.cells[this.selectedCellIdx]; if (c) c.borderColor = e.target.value; }, { recordHistory: false }));
      } else {
        body.innerHTML = `
          <div class="chip-row">
            <button type="button" class="chip ${this.swapMode ? 'is-active' : ''}" id="co-btn-swap">${icon('swap', 'cd-ico cd-ico-sm')} ${this.swapMode ? 'Swapping' : 'Tap-to-Swap'}</button>
            <button type="button" class="chip" id="co-btn-replace">Replace #${this.selectedCellIdx + 1}</button>
            <button type="button" class="chip" id="co-btn-rot">${icon('rotate', 'cd-ico cd-ico-sm')} 90&deg;</button>
            <button type="button" class="chip" id="co-btn-reset-cell">Reset</button>
          </div>
          <div class="ctrl-row"><span class="ctrl-label">Zoom</span><input type="range" id="co-cell-zoom" min="1" max="3" step="0.05" value="${cell.zoom || 1}"><span class="ctrl-val">${(cell.zoom || 1).toFixed(2)}x</span></div>
          <div class="ctrl-row"><span class="ctrl-label">Pan X</span><input type="range" id="co-cell-panx" min="-1" max="1" step="0.02" value="${cell.panX || 0}"><span class="ctrl-val">${Math.round((cell.panX || 0) * 100)}%</span></div>
          <div class="ctrl-row"><span class="ctrl-label">Pan Y</span><input type="range" id="co-cell-pany" min="-1" max="1" step="0.02" value="${cell.panY || 0}"><span class="ctrl-val">${Math.round((cell.panY || 0) * 100)}%</span></div>
        `;
        body.querySelector('#co-btn-swap').addEventListener('click', () => { this.swapMode = !this.swapMode; this.swapSourceIdx = null; this.refreshAll(); });
        body.querySelector('#co-btn-replace').addEventListener('click', () => this.replaceInput.click());
        body.querySelector('#co-btn-rot').addEventListener('click', () => store.mutate('collage', (p) => { const c = p.cells[this.selectedCellIdx]; if (c) c.rotation = ((c.rotation || 0) + 90) % 360; }));
        body.querySelector('#co-btn-reset-cell').addEventListener('click', () => store.mutate('collage', (p) => { const c = p.cells[this.selectedCellIdx]; if (c) { c.panX = 0; c.panY = 0; c.zoom = 1; c.rotation = 0; } }));
        const bindCellRng = (id, prop) => {
          body.querySelector(id).addEventListener('pointerdown', () => store.snapshot('collage'));
          body.querySelector(id).addEventListener('input', (e) => store.mutate('collage', (p) => { const c = p.cells[this.selectedCellIdx]; if (c) c[prop] = Number(e.target.value); }, { recordHistory: false }));
        };
        bindCellRng('#co-cell-zoom', 'zoom');
        bindCellRng('#co-cell-panx', 'panX');
        bindCellRng('#co-cell-pany', 'panY');
      }
      return;
    }

    if (this.activeTool === 'adjust') {
      renderSharedAdjustControls(body, project.adjust, {
        onSnapshot: () => store.snapshot('collage'),
        onChange: (key, val) => store.mutate('collage', (p) => { if (!p.adjust) p.adjust = createDefaultAdjust(); p.adjust[key] = val; }, { recordHistory: false }),
        onReset: () => store.mutate('collage', (p) => { p.filter = 'original'; p.adjust = createDefaultAdjust(); })
      });
      return;
    }

    if (this.activeTool === 'hd') {
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">HD Enhancer</span>
          <div class="chip-row">
            ${HD_ENHANCE_MODES.map((m) => `<button type="button" class="chip ${(project.hdEnhance || 'off') === m.id ? 'is-active' : ''}" data-co-hd="${m.id}">${m.label}</button>`).join('')}
          </div>
        </div>
        <div class="empty-sub">Applies crisp unsharp-mask clarity, micro-contrast, and mild denoise to your collage.</div>
      `;
      body.querySelectorAll('[data-co-hd]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { p.hdEnhance = b.dataset.coHd; })));
      return;
    }

    if (this.activeTool === 'remover') {
      const regions = project.markRegions || [];
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Draw Mode</span>
          <div class="chip-row">
            <button type="button" class="chip ${this.markDrawMode === 'box' ? 'is-active' : ''}" data-co-md="box">Box Area</button>
            <button type="button" class="chip ${this.markDrawMode === 'brush' ? 'is-active' : ''}" data-co-md="brush">Brush</button>
            ${regions.length ? `<button type="button" class="chip is-danger" id="co-clr-mk">Clear (${regions.length})</button>` : ''}
          </div>
        </div>
        <div class="ctrl-row"><span class="ctrl-label">Edge Feather</span><input type="range" id="co-mk-fth" min="2" max="18" step="1" value="${this.markFeather}"><span class="ctrl-val">${this.markFeather}px</span></div>
      `;
      body.querySelectorAll('[data-co-md]').forEach((b) => b.addEventListener('click', () => { this.markDrawMode = b.dataset.coMd; this.refreshAll(); }));
      body.querySelector('#co-clr-mk')?.addEventListener('click', () => store.mutate('collage', (p) => { p.markRegions = []; }));
      body.querySelector('#co-mk-fth').addEventListener('input', (e) => { this.markFeather = Number(e.target.value); });
      return;
    }

    if (this.activeTool === 'text') {
      const sel = project.textLayers.find((t) => t.id === this.selectedTextId) || project.textLayers[0] || null;
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface is-accent" id="co-add-txt">${icon('plus', 'cd-ico cd-ico-sm')} Add Text</button>
          ${sel ? `<button type="button" class="chip is-danger" id="co-del-txt">Delete</button>` : ''}
        </div>
        ${sel ? `
          <div class="ctrl-row">
            <div class="chip-row">
              ${TEXT_FONTS.map((f) => `<button type="button" class="chip ${sel.font === f.id ? 'is-active' : ''}" data-co-font="${f.id}">${f.label}</button>`).join('')}
              <button type="button" class="chip ${sel.bgPill ? 'is-active' : ''}" id="co-txt-pill">Pill</button>
              <input type="color" class="color-input-mini" id="co-txt-col" value="${sel.color || '#FFFFFF'}">
            </div>
          </div>` : `<div class="empty-sub">Tap Add Text and type smoothly in the persistent text bar above.</div>`}
      `;
      body.querySelector('#co-add-txt').addEventListener('click', () => {
        const layer = { id: uid('ctxt'), text: 'My Collage', font: 'system', size: 0.068, color: '#FFFFFF', bgPill: true, bgColor: 'rgba(15,15,18,0.78)', align: 'center', x: 0.5, y: 0.5 };
        store.mutate('collage', (p) => p.textLayers.push(layer));
        this.selectedTextId = layer.id;
        this.syncTextDock(true);
      });
      body.querySelector('#co-del-txt')?.addEventListener('click', () => {
        store.mutate('collage', (p) => { p.textLayers = p.textLayers.filter((t) => t.id !== sel.id); });
        textDock.hide();
      });
      body.querySelectorAll('[data-co-font]').forEach((b) => b.addEventListener('click', () => store.mutate('collage', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.font = b.dataset.coFont; })));
      body.querySelector('#co-txt-pill')?.addEventListener('click', () => store.mutate('collage', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.bgPill = !t.bgPill; }));
      body.querySelector('#co-txt-col')?.addEventListener('input', (e) => store.mutate('collage', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.color = e.target.value; }, { recordHistory: false }));
      return;
    }

    if (this.activeTool === 'sticker') {
      const sel = project.stickerLayers.find((s) => s.id === this.selectedStickerId) || project.stickerLayers[0] || null;
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface" id="co-imp-stk">${icon('photo', 'cd-ico cd-ico-sm')} Custom Sticker</button>
          ${sel ? `<button type="button" class="chip is-danger" id="co-del-stk">Delete</button>` : ''}
        </div>
        <div class="chip-scroll">${VECTOR_SHAPES.map((s) => `<button type="button" class="chip" data-co-shape="${s.id}">${s.label}</button>`).join('')}</div>
        <div class="sticker-grid">${EMOJI_STICKERS.map((em) => `<button type="button" class="sticker-cell" data-co-emoji="${em}">${em}</button>`).join('')}</div>
      `;
      body.querySelector('#co-imp-stk').addEventListener('click', () => this.stickerInput.click());
      body.querySelector('#co-del-stk')?.addEventListener('click', () => store.mutate('collage', (p) => { p.stickerLayers = p.stickerLayers.filter((s) => s.id !== sel.id); }));
      body.querySelectorAll('[data-co-shape]').forEach((b) => b.addEventListener('click', () => {
        const st = { id: uid('cstk'), kind: 'shape', value: b.dataset.coShape, color: '#4F8CFF', scale: 0.2, rotation: 0, x: 0.5, y: 0.5 };
        store.mutate('collage', (p) => p.stickerLayers.push(st));
        this.selectedStickerId = st.id;
      }));
      body.querySelectorAll('[data-co-emoji]').forEach((b) => b.addEventListener('click', () => {
        const st = { id: uid('cstk'), kind: 'emoji', value: b.dataset.coEmoji, scale: 0.2, rotation: 0, x: 0.5, y: 0.5 };
        store.mutate('collage', (p) => p.stickerLayers.push(st));
        this.selectedStickerId = st.id;
      }));
    }
  }
}
