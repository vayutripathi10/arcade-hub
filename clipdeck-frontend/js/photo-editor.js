// ClipDeck v2 Mode 2: Photo Editor
// Shared 10-preset filter strip, 6 adjustments, interactive Crop, Background/Colors,
// HD Quality Enhancer, Box/Brush Edge-Blend Remover, Persistent-Input Text, Stickers, High-Res PNG/JPG Export & Share.

import { createDefaultAdjust, createDefaultCrop, registerMedia, store } from './state.js';
import {
  BG_GRADIENTS,
  BG_SWATCHES,
  BLUR_LEVELS,
  CROP_RATIOS,
  EMOJI_STICKERS,
  TEXT_FONTS,
  VECTOR_SHAPES,
  clamp,
  escapeHtml,
  fitFrameToStage,
  getExportDimensions,
  getPreviewDimensions,
  loadImageFromUrl,
  showToast,
  uid
} from './utils.js';
import {
  HD_ENHANCE_MODES,
  renderSharedAdjustControls,
  renderSharedFilterStrip
} from './filters.js';
import { icon } from './icons.js';
import { renderPhotoCanvas } from './renderer.js';
import { textDock } from './text-dock.js';

const PE_DOCK_TOOLS = [
  { id: 'adjust', label: 'Adjust', ico: 'adjust' },
  { id: 'crop', label: 'Crop', ico: 'crop' },
  { id: 'bg', label: 'Bg/Color', ico: 'canvas' },
  { id: 'hd', label: 'Enhance', ico: 'hd' },
  { id: 'remover', label: 'Remover', ico: 'markRemove' },
  { id: 'text', label: 'Text', ico: 'text' },
  { id: 'sticker', label: 'Sticker', ico: 'sticker' }
];

export class PhotoEditorController {
  constructor() {
    this.stageWrap = document.getElementById('pe-stage-wrap');
    this.canvasFrame = document.getElementById('pe-canvas-frame');
    this.canvas = document.getElementById('pe-canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.stageBadge = document.getElementById('pe-stage-badge');
    this.stageHint = document.getElementById('pe-stage-hint');
    this.emptyState = document.getElementById('pe-empty-state');
    this.filterStripEl = document.getElementById('pe-filter-strip');
    this.inspectorBody = document.getElementById('pe-inspector-body');
    this.toolDock = document.getElementById('pe-tool-dock');

    this.photoInput = document.getElementById('input-pe-photo');
    this.stickerInput = document.getElementById('input-pe-sticker');

    this.activeTool = 'adjust';
    this.selectedTextId = null;
    this.selectedStickerId = null;
    this.selectedMarkId = null;
    this.markDrawMode = 'box';
    this.markBrushSize = 0.048;
    this.markFeather = 7;
    this.draftMark = null;
    this.dragState = null;

    this.initUI();
    this.bindEvents();
    this.resizeCanvas();
    this.refreshAll();
  }

  initUI() {
    this.toolDock.innerHTML = PE_DOCK_TOOLS.map((t) =>
      `<button type="button" class="dock-btn ${t.id === this.activeTool ? 'is-active' : ''}" data-pe-tool="${t.id}" id="pe-dock-${t.id}">${icon(t.ico, 'cd-ico')}<span>${t.label}</span></button>`
    ).join('');
  }

  bindEvents() {
    document.getElementById('pe-empty-import').addEventListener('click', () => this.photoInput.click());

    this.toolDock.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pe-tool]');
      if (!btn) return;
      this.activeTool = btn.dataset.peTool;
      this.toolDock.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.peTool === this.activeTool));
      this.refreshAll();
    });

    this.photoInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.importPhoto(file);
    });

    this.stickerInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.importSticker(file);
    });

    this.bindCanvasPointerEvents();

    store.subscribe((reason, mode) => {
      if (mode !== 'photo' && reason !== 'undo' && reason !== 'redo') return;
      if (store.activeScreen !== 'photo') return;

      // Focus-safe text input: ONLY redraw canvas while typing!
      if (reason === 'text-input' || textDock.isFocused()) {
        this.renderPreview();
        return;
      }

      this.resizeCanvas();
      this.refreshAll();
    });

    window.addEventListener('resize', () => {
      if (store.activeScreen === 'photo') {
        this.resizeCanvas();
        this.renderPreview();
      }
    });
  }

  bindCanvasPointerEvents() {
    const getNorm = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
        y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
      };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      const project = store.getProject('photo');
      if (!project.mediaId) return;
      const pt = getNorm(e);

      if (this.activeTool === 'remover') {
        this.canvas.setPointerCapture(e.pointerId);
        this.draftMark = this.markDrawMode === 'box'
          ? { type: 'box', startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, w: 0.01, h: 0.01 }
          : { type: 'brush', brushSize: this.markBrushSize, points: [pt] };
        this.renderPreview();
        return;
      }

      if (this.activeTool === 'crop') {
        this.canvas.setPointerCapture(e.pointerId);
        const c = project.crop || createDefaultCrop();
        const corners = [
          ['tl', c.x, c.y], ['tr', c.x + c.w, c.y],
          ['bl', c.x, c.y + c.h], ['br', c.x + c.w, c.y + c.h]
        ];
        const hitCorner = corners.find(([, cx, cy]) => Math.hypot(pt.x - cx, pt.y - cy) < 0.07);
        store.snapshot('photo');
        this.dragState = { kind: 'crop', handle: hitCorner ? hitCorner[0] : 'move', startX: pt.x, startY: pt.y, orig: { ...c } };
        return;
      }

      for (let i = project.textLayers.length - 1; i >= 0; i--) {
        const t = project.textLayers[i];
        if (Math.abs(pt.x - t.x) <= 0.16 && Math.abs(pt.y - t.y) <= 0.09) {
          this.canvas.setPointerCapture(e.pointerId);
          this.selectedTextId = t.id;
          this.selectedStickerId = null;
          store.snapshot('photo');
          this.dragState = { kind: 'text', id: t.id, offX: t.x - pt.x, offY: t.y - pt.y };
          this.renderPreview();
          return;
        }
      }

      for (let i = project.stickerLayers.length - 1; i >= 0; i--) {
        const s = project.stickerLayers[i];
        if (Math.abs(pt.x - s.x) <= 0.14 && Math.abs(pt.y - s.y) <= 0.11) {
          this.canvas.setPointerCapture(e.pointerId);
          this.selectedStickerId = s.id;
          this.selectedTextId = null;
          store.snapshot('photo');
          this.dragState = { kind: 'sticker', id: s.id, offX: s.x - pt.x, offY: s.y - pt.y };
          this.renderPreview();
          return;
        }
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.draftMark && !this.dragState) return;
      const pt = getNorm(e);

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
        store.mutate('photo', (p) => {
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
          p.crop = { ...o, x, y, w, h, ratio: 'free' };
        }, { recordHistory: false });
        return;
      }

      store.mutate('photo', (p) => {
        const list = this.dragState.kind === 'text' ? p.textLayers : p.stickerLayers;
        const item = list.find((k) => k.id === this.dragState.id);
        if (item) {
          item.x = clamp(pt.x + this.dragState.offX, 0.05, 0.95);
          item.y = clamp(pt.y + this.dragState.offY, 0.05, 0.95);
        }
      }, { recordHistory: false });
    });

    const end = (e) => {
      if (this.draftMark) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
        const draft = this.draftMark;
        this.draftMark = null;
        const valid = draft.type === 'box' ? (draft.w >= 0.025 && draft.h >= 0.02) : (draft.points.length >= 1);
        if (valid) {
          const region = {
            id: uid('pmark'), type: draft.type,
            x: draft.x ?? 0, y: draft.y ?? 0, w: draft.w ?? 0, h: draft.h ?? 0,
            points: draft.points || [], brushSize: this.markBrushSize, feather: this.markFeather,
            startTime: 0, endTime: 1
          };
          store.mutate('photo', (p) => p.markRegions.push(region));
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
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  async importPhoto(file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageFromUrl(objectUrl);
      const rec = registerMedia({ type: 'photo', name: file.name, objectUrl, element: img, width: img.naturalWidth, height: img.naturalHeight });
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const autoRatio = aspect > 1.25 ? '16:9' : aspect < 0.72 ? '9:16' : aspect > 0.92 ? '1:1' : '4:5';
      store.mutate('photo', (p) => {
        p.mediaId = rec.id;
        p.canvasRatio = autoRatio;
        p.crop = createDefaultCrop();
      });
      showToast(`Loaded photo (${img.naturalWidth}x${img.naturalHeight})`);
    } catch {
      URL.revokeObjectURL(objectUrl);
      showToast('Could not decode photo');
    }
  }

  async importSticker(file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageFromUrl(objectUrl);
      const rec = registerMedia({ type: 'sticker', name: file.name, objectUrl, element: img });
      const st = { id: uid('pstk'), kind: 'image', mediaId: rec.id, value: file.name, scale: 0.22, rotation: 0, x: 0.5, y: 0.5 };
      store.mutate('photo', (p) => p.stickerLayers.push(st));
      this.selectedStickerId = st.id;
    } catch {
      URL.revokeObjectURL(objectUrl);
      showToast('Invalid sticker image');
    }
  }

  exportImageBlob(format = 'png') {
    return new Promise((resolve) => {
      const project = store.getProject('photo');
      const dims = getExportDimensions(project.canvasRatio, '1080p');
      const out = document.createElement('canvas');
      out.width = Math.round(dims.width * 1.4);
      out.height = Math.round(dims.height * 1.4);
      const ctx = out.getContext('2d', { willReadFrequently: true });
      renderPhotoCanvas(ctx, out.width, out.height, project, { isExport: true });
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
    const project = store.getProject('photo');
    const dims = getPreviewDimensions(project.canvasRatio);
    if (this.canvas.width !== dims.width || this.canvas.height !== dims.height) {
      this.canvas.width = dims.width;
      this.canvas.height = dims.height;
    }
    fitFrameToStage(this.canvasFrame, this.stageWrap, project.canvasRatio);
    const hdTag = project.hdEnhance && project.hdEnhance !== 'off' ? ` \u00B7 ${project.hdEnhance === 'ultra' ? 'Ultra HD' : 'HD'}` : '';
    this.stageBadge.textContent = `${project.canvasRatio}${hdTag}`;
  }

  renderPreview() {
    const project = store.getProject('photo');
    this.emptyState.classList.toggle('is-hidden', Boolean(project.mediaId));
    renderPhotoCanvas(this.ctx, this.canvas.width, this.canvas.height, project, {
      showCropGuide: this.activeTool === 'crop',
      showMarkGuides: this.activeTool === 'remover',
      selectedMarkId: this.selectedMarkId,
      selectedOverlayId: this.activeTool === 'text' ? this.selectedTextId : this.activeTool === 'sticker' ? this.selectedStickerId : null,
      draftMark: this.draftMark,
      isExport: false
    });
  }

  syncTextDock(autoFocus = false) {
    if (store.activeScreen !== 'photo' || this.activeTool !== 'text') {
      if (!textDock.isFocused()) textDock.hide();
      return;
    }
    const sel = store.getProject('photo').textLayers.find((t) => t.id === this.selectedTextId) || store.getProject('photo').textLayers[0] || null;
    if (!sel) { textDock.hide(); return; }
    this.selectedTextId = sel.id;
    textDock.bind({
      mode: 'photo',
      layerId: sel.id,
      value: sel.text,
      label: 'Photo Text',
      autoFocus,
      onSnapshot: () => store.snapshot('photo'),
      onChange: (val) => {
        store.mutate('photo', (p) => {
          const t = p.textLayers.find((x) => x.id === sel.id);
          if (t) t.text = val;
        }, { recordHistory: false, reason: 'text-input' });
      }
    });
  }

  refreshAll() {
    const project = store.getProject('photo');
    renderSharedFilterStrip(this.filterStripEl, project.filter || 'original', (presetId) => {
      store.mutate('photo', (p) => { p.filter = presetId; });
    });
    this.renderPreview();
    this.renderInspector();
    this.syncTextDock(false);
    if (project.mediaId && this.activeTool === 'remover') {
      this.stageHint.textContent = this.markDrawMode === 'box' ? 'Drag box over unwanted mark' : 'Brush over mark to blend';
      this.stageHint.classList.remove('is-hidden');
    } else if (project.mediaId && this.activeTool === 'crop') {
      this.stageHint.textContent = 'Drag crop corners to frame photo';
      this.stageHint.classList.remove('is-hidden');
    } else {
      this.stageHint.classList.add('is-hidden');
    }
  }

  renderInspector() {
    const project = store.getProject('photo');
    const body = this.inspectorBody;
    body.innerHTML = '';

    if (this.activeTool === 'adjust') {
      const topRow = document.createElement('div');
      topRow.className = 'ctrl-row';
      topRow.innerHTML = `<button type="button" class="btn-surface is-accent" id="pe-btn-chg">${icon('photo', 'cd-ico cd-ico-sm')} ${project.mediaId ? 'Change Photo' : 'Import Photo'}</button>`;
      topRow.querySelector('#pe-btn-chg').addEventListener('click', () => this.photoInput.click());
      const adjWrap = document.createElement('div');
      adjWrap.style.display = 'flex';
      adjWrap.style.flexDirection = 'column';
      adjWrap.style.gap = '8px';
      renderSharedAdjustControls(adjWrap, project.adjust, {
        onSnapshot: () => store.snapshot('photo'),
        onChange: (key, val) => store.mutate('photo', (p) => { p.adjust[key] = val; }, { recordHistory: false }),
        onReset: () => store.mutate('photo', (p) => { p.filter = 'original'; p.adjust = createDefaultAdjust(); })
      });
      body.appendChild(topRow);
      body.appendChild(adjWrap);
      return;
    }

    if (this.activeTool === 'crop') {
      const c = project.crop || createDefaultCrop();
      body.innerHTML = `
        <div class="chip-scroll">
          ${CROP_RATIOS.map((r) => `<button type="button" class="chip ${c.ratio === r.id ? 'is-active' : ''}" data-pe-cr="${r.id}">${r.label}</button>`).join('')}
        </div>
        <div class="chip-row">
          <button type="button" class="chip" id="pe-rot">${icon('rotate', 'cd-ico cd-ico-sm')} Rotate ${project.rotation}&deg;</button>
          <button type="button" class="chip ${project.flipH ? 'is-active' : ''}" id="pe-flip">${icon('flipH', 'cd-ico cd-ico-sm')} Flip H</button>
          <button type="button" class="chip" id="pe-cr-rst">Reset Crop</button>
        </div>
      `;
      body.querySelectorAll('[data-pe-cr]').forEach((b) => b.addEventListener('click', () => {
        const meta = CROP_RATIOS.find((r) => r.id === b.dataset.peCr);
        store.mutate('photo', (p) => {
          if (!meta || !meta.aspect) { p.crop = { ...(p.crop || createDefaultCrop()), ratio: 'free' }; return; }
          const canvasAspect = this.canvas.width / Math.max(1, this.canvas.height);
          const rel = meta.aspect / canvasAspect;
          const nw = rel >= 1 ? 0.9 : clamp(0.9 * rel, 0.25, 0.96);
          const nh = rel >= 1 ? clamp(0.9 / rel, 0.25, 0.96) : 0.9;
          p.crop = { x: (1 - nw) / 2, y: (1 - nh) / 2, w: nw, h: nh, ratio: meta.id };
        });
      }));
      body.querySelector('#pe-rot').addEventListener('click', () => store.mutate('photo', (p) => { p.rotation = (p.rotation + 90) % 360; }));
      body.querySelector('#pe-flip').addEventListener('click', () => store.mutate('photo', (p) => { p.flipH = !p.flipH; }));
      body.querySelector('#pe-cr-rst').addEventListener('click', () => store.mutate('photo', (p) => { p.crop = createDefaultCrop(); }));
      return;
    }

    if (this.activeTool === 'bg') {
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Frame Ratio</span>
          <div class="chip-row">
            ${['9:16', '4:5', '1:1', '16:9'].map((r) => `<button type="button" class="chip ${project.canvasRatio === r ? 'is-active' : ''}" data-pe-ratio="${r}">${r}</button>`).join('')}
          </div>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Background</span>
          <div class="chip-row">
            ${['blur', 'color', 'gradient'].map((m) => `<button type="button" class="chip ${project.backgroundMode === m ? 'is-active' : ''}" data-pe-bgm="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}
            <button type="button" class="chip ${project.fitMode === 'cover' ? 'is-active' : ''}" id="pe-fit">${project.fitMode === 'cover' ? 'Fill' : 'Fit'}</button>
          </div>
        </div>
        ${project.backgroundMode === 'blur' ? `
          <div class="ctrl-row">
            <span class="ctrl-label">Blur Level</span>
            <div class="chip-row">
              ${BLUR_LEVELS.map((b) => `<button type="button" class="chip ${project.backgroundBlur === b.id ? 'is-active' : ''}" data-pe-bl="${b.id}">${b.label}</button>`).join('')}
            </div>
          </div>` : ''}
        ${project.backgroundMode === 'color' ? `
          <div class="color-swatch-row">
            ${BG_SWATCHES.map((c) => `<button type="button" class="swatch-btn ${project.backgroundColor === c ? 'is-active' : ''}" data-pe-col="${c}" style="background:${c}"></button>`).join('')}
            <input type="color" class="color-input-mini" id="pe-bg-pk" value="${project.backgroundColor}">
          </div>` : ''}
        ${project.backgroundMode === 'gradient' ? `
          <div class="color-swatch-row">
            ${BG_GRADIENTS.map((g, i) => `<button type="button" class="swatch-btn" data-pe-gr="${i}" style="background:linear-gradient(${g[0]}, ${g[1]})"></button>`).join('')}
          </div>` : ''}
      `;
      body.querySelectorAll('[data-pe-ratio]').forEach((b) => b.addEventListener('click', () => store.mutate('photo', (p) => { p.canvasRatio = b.dataset.peRatio; })));
      body.querySelectorAll('[data-pe-bgm]').forEach((b) => b.addEventListener('click', () => store.mutate('photo', (p) => { p.backgroundMode = b.dataset.peBgm; })));
      body.querySelector('#pe-fit').addEventListener('click', () => store.mutate('photo', (p) => { p.fitMode = p.fitMode === 'cover' ? 'contain' : 'cover'; }));
      body.querySelectorAll('[data-pe-bl]').forEach((b) => b.addEventListener('click', () => store.mutate('photo', (p) => { p.backgroundBlur = Number(b.dataset.peBl); })));
      body.querySelectorAll('[data-pe-col]').forEach((b) => b.addEventListener('click', () => store.mutate('photo', (p) => { p.backgroundColor = b.dataset.peCol; })));
      body.querySelector('#pe-bg-pk')?.addEventListener('input', (e) => store.mutate('photo', (p) => { p.backgroundColor = e.target.value; }, { recordHistory: false }));
      body.querySelectorAll('[data-pe-gr]').forEach((b) => b.addEventListener('click', () => {
        const g = BG_GRADIENTS[Number(b.dataset.peGr)];
        if (g) store.mutate('photo', (p) => { p.backgroundGradient = [...g]; });
      }));
      return;
    }

    if (this.activeTool === 'hd') {
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">HD Enhancer</span>
          <div class="chip-row">
            ${HD_ENHANCE_MODES.map((m) => `<button type="button" class="chip ${(project.hdEnhance || 'off') === m.id ? 'is-active' : ''}" data-pe-hd="${m.id}">${m.label}</button>`).join('')}
          </div>
        </div>
        <div class="empty-sub">Enhances photo clarity, micro-contrast, and subtle denoise live and in high-res export.</div>
      `;
      body.querySelectorAll('[data-pe-hd]').forEach((b) => b.addEventListener('click', () => store.mutate('photo', (p) => { p.hdEnhance = b.dataset.peHd; })));
      return;
    }

    if (this.activeTool === 'remover') {
      const regions = project.markRegions || [];
      body.innerHTML = `
        <div class="ctrl-row">
          <span class="ctrl-label">Draw Mode</span>
          <div class="chip-row">
            <button type="button" class="chip ${this.markDrawMode === 'box' ? 'is-active' : ''}" data-pe-md="box">Box Area</button>
            <button type="button" class="chip ${this.markDrawMode === 'brush' ? 'is-active' : ''}" data-pe-md="brush">Brush</button>
            ${regions.length ? `<button type="button" class="chip is-danger" id="pe-clr-mk">Clear (${regions.length})</button>` : ''}
          </div>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Edge Feather</span>
          <input type="range" id="pe-mk-fth" min="2" max="18" step="1" value="${this.markFeather}">
          <span class="ctrl-val">${this.markFeather}px</span>
        </div>
      `;
      body.querySelectorAll('[data-pe-md]').forEach((b) => b.addEventListener('click', () => { this.markDrawMode = b.dataset.peMd; this.refreshAll(); }));
      body.querySelector('#pe-clr-mk')?.addEventListener('click', () => store.mutate('photo', (p) => { p.markRegions = []; }));
      body.querySelector('#pe-mk-fth').addEventListener('input', (e) => { this.markFeather = Number(e.target.value); });
      return;
    }

    if (this.activeTool === 'text') {
      const sel = project.textLayers.find((t) => t.id === this.selectedTextId) || project.textLayers[0] || null;
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface is-accent" id="pe-add-txt">${icon('plus', 'cd-ico cd-ico-sm')} Add Text</button>
          ${sel ? `<button type="button" class="chip is-danger" id="pe-del-txt">Delete</button>` : ''}
        </div>
        ${sel ? `
          <div class="ctrl-row">
            <div class="chip-row">
              ${TEXT_FONTS.map((f) => `<button type="button" class="chip ${sel.font === f.id ? 'is-active' : ''}" data-pe-fnt="${f.id}">${f.label}</button>`).join('')}
              <button type="button" class="chip ${sel.bgPill ? 'is-active' : ''}" id="pe-txt-pill">Pill</button>
              <input type="color" class="color-input-mini" id="pe-txt-col" value="${sel.color || '#FFFFFF'}">
            </div>
          </div>
          <div class="ctrl-row">
            <span class="ctrl-label">Size</span>
            <input type="range" id="pe-txt-sz" min="0.035" max="0.14" step="0.004" value="${sel.size || 0.068}">
            <span class="ctrl-val">${Math.round((sel.size || 0.068) * 500)}px</span>
          </div>` : `<div class="empty-sub">Tap Add Text and type smoothly in the persistent text bar above.</div>`}
      `;
      body.querySelector('#pe-add-txt').addEventListener('click', () => {
        const layer = { id: uid('ptxt'), text: 'Photo Caption', font: 'system', size: 0.068, color: '#FFFFFF', bgPill: true, bgColor: 'rgba(15,15,18,0.78)', align: 'center', x: 0.5, y: 0.5 };
        store.mutate('photo', (p) => p.textLayers.push(layer));
        this.selectedTextId = layer.id;
        this.syncTextDock(true);
      });
      body.querySelector('#pe-del-txt')?.addEventListener('click', () => {
        store.mutate('photo', (p) => { p.textLayers = p.textLayers.filter((t) => t.id !== sel.id); });
        textDock.hide();
      });
      body.querySelectorAll('[data-pe-fnt]').forEach((b) => b.addEventListener('click', () => store.mutate('photo', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.font = b.dataset.peFnt; })));
      body.querySelector('#pe-txt-pill')?.addEventListener('click', () => store.mutate('photo', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.bgPill = !t.bgPill; }));
      body.querySelector('#pe-txt-col')?.addEventListener('input', (e) => store.mutate('photo', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.color = e.target.value; }, { recordHistory: false }));
      body.querySelector('#pe-txt-sz')?.addEventListener('change', (e) => store.mutate('photo', (p) => { const t = p.textLayers.find((x) => x.id === sel.id); if (t) t.size = Number(e.target.value); }));
      return;
    }

    if (this.activeTool === 'sticker') {
      const sel = project.stickerLayers.find((s) => s.id === this.selectedStickerId) || project.stickerLayers[0] || null;
      body.innerHTML = `
        <div class="ctrl-row">
          <button type="button" class="btn-surface" id="pe-imp-stk">${icon('photo', 'cd-ico cd-ico-sm')} Custom Sticker</button>
          ${sel ? `<button type="button" class="chip is-danger" id="pe-del-stk">Delete</button>` : ''}
        </div>
        <div class="chip-scroll">
          ${VECTOR_SHAPES.map((s) => `<button type="button" class="chip" data-pe-shp="${s.id}">${s.label}</button>`).join('')}
        </div>
        <div class="sticker-grid">
          ${EMOJI_STICKERS.map((em) => `<button type="button" class="sticker-cell" data-pe-em="${em}">${em}</button>`).join('')}
        </div>
      `;
      body.querySelector('#pe-imp-stk').addEventListener('click', () => this.stickerInput.click());
      body.querySelector('#pe-del-stk')?.addEventListener('click', () => store.mutate('photo', (p) => { p.stickerLayers = p.stickerLayers.filter((s) => s.id !== sel.id); }));
      body.querySelectorAll('[data-pe-shp]').forEach((b) => b.addEventListener('click', () => {
        const st = { id: uid('pstk'), kind: 'shape', value: b.dataset.peShp, color: '#4F8CFF', scale: 0.2, rotation: 0, x: 0.5, y: 0.5 };
        store.mutate('photo', (p) => p.stickerLayers.push(st));
        this.selectedStickerId = st.id;
      }));
      body.querySelectorAll('[data-pe-em]').forEach((b) => b.addEventListener('click', () => {
        const st = { id: uid('pstk'), kind: 'emoji', value: b.dataset.peEm, scale: 0.2, rotation: 0, x: 0.5, y: 0.5 };
        store.mutate('photo', (p) => p.stickerLayers.push(st));
        this.selectedStickerId = st.id;
      }));
    }
  }
}
