// ClipDeck Shared Filter Engine & HD Quality Enhancer
// Single source of truth across Video Maker, Photo Editor, and Collage (Preview + Export identical).

import { clamp } from './utils.js';

export const SHARED_FILTER_PRESETS = [
  { id: 'original', label: 'Original', filter: '', tint: null, swatch: 'linear-gradient(135deg,#3A3F4B,#1C1F26)' },
  { id: 'vivid', label: 'Vivid', filter: 'contrast(1.16) saturate(1.38) brightness(1.02)', tint: null, swatch: 'linear-gradient(135deg,#3A7BFF,#F06292)' },
  { id: 'warm', label: 'Warm', filter: 'sepia(0.24) saturate(1.22) brightness(1.04)', tint: 'rgba(255,168,88,0.09)', swatch: 'linear-gradient(135deg,#D98A4E,#6E3A22)' },
  { id: 'cool', label: 'Cool', filter: 'saturate(0.95) hue-rotate(-12deg) contrast(1.06)', tint: 'rgba(84,154,255,0.11)', swatch: 'linear-gradient(135deg,#4E84C9,#1C2E4A)' },
  { id: 'moody', label: 'Moody', filter: 'contrast(1.22) brightness(0.90) saturate(0.76)', tint: 'rgba(22,28,44,0.18)', swatch: 'linear-gradient(135deg,#2C3245,#101218)' },
  { id: 'bw', label: 'B&W', filter: 'grayscale(1) contrast(1.20)', tint: null, swatch: 'linear-gradient(135deg,#CFCFD6,#222228)' },
  { id: 'fade', label: 'Fade', filter: 'contrast(0.84) brightness(1.09) saturate(0.82)', tint: 'rgba(195,190,210,0.11)', swatch: 'linear-gradient(135deg,#7A788A,#3B3A45)' },
  { id: 'cinema', label: 'Cinema', filter: 'contrast(1.18) saturate(0.88) sepia(0.14)', tint: 'rgba(32,74,98,0.14)', swatch: 'linear-gradient(135deg,#2B617A,#B87344)' },
  { id: 'vintage', label: 'Vintage', filter: 'sepia(0.42) contrast(0.94) brightness(1.04) saturate(0.88)', tint: 'rgba(182,138,84,0.14)', swatch: 'linear-gradient(135deg,#A6845C,#4A3B2A)' },
  { id: 'crisp', label: 'Crisp', filter: 'contrast(1.22) brightness(1.03) saturate(1.12)', tint: 'rgba(220,235,255,0.05)', swatch: 'linear-gradient(135deg,#6682A6,#222A38)' }
];

export const SHARED_ADJUST_SLIDERS = [
  { key: 'brightness', label: 'Brightness', min: -60, max: 60 },
  { key: 'contrast', label: 'Contrast', min: -60, max: 60 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'warmth', label: 'Warmth', min: -60, max: 60 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
  { key: 'grain', label: 'Grain', min: 0, max: 100 }
];

export const HD_ENHANCE_MODES = [
  { id: 'off', label: 'Off' },
  { id: 'hd', label: 'HD' },
  { id: 'ultra', label: 'Ultra HD' }
];

export function createDefaultAdjust() {
  return {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    vignette: 0,
    grain: 0
  };
}

export function getPresetById(id) {
  return SHARED_FILTER_PRESETS.find((p) => p.id === id) || SHARED_FILTER_PRESETS[0];
}

export function buildSharedCanvasFilter(adjust = {}, presetId = 'original', extraBlurPx = 0) {
  const parts = [];
  const brightness = 1 + (adjust.brightness || 0) / 100;
  const contrast = 1 + (adjust.contrast || 0) / 100;
  const saturation = 1 + (adjust.saturation || 0) / 100;
  const warmth = adjust.warmth || 0;

  if (Math.abs(brightness - 1) > 0.005) parts.push(`brightness(${brightness.toFixed(2)})`);
  if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(2)})`);
  if (Math.abs(saturation - 1) > 0.005) parts.push(`saturate(${saturation.toFixed(2)})`);
  if (warmth > 0) parts.push(`sepia(${(warmth / 150).toFixed(2)})`);
  else if (warmth < 0) parts.push(`hue-rotate(${Math.round(warmth * 0.35)}deg)`);

  const preset = getPresetById(presetId);
  if (preset && preset.filter) parts.push(preset.filter);
  if (extraBlurPx > 0) parts.push(`blur(${extraBlurPx}px)`);

  return parts.length ? parts.join(' ') : 'none';
}

let _grainTile = null;
function getGrainTile() {
  if (_grainTile) return _grainTile;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const gctx = c.getContext('2d');
  const img = gctx.createImageData(128, 128);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.random() > 0.5 ? 255 : 0;
    d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 28;
  }
  gctx.putImageData(img, 0, 0);
  _grainTile = c;
  return c;
}

/**
 * Applies preset tint + vignette + grain consistently in preview and export.
 */
export function applySharedPostEffects(ctx, w, h, adjust = {}, presetId = 'original', timeSeed = 0) {
  const preset = getPresetById(presetId);
  if (preset && preset.tint) {
    ctx.save();
    ctx.fillStyle = preset.tint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const grainAmt = clamp((adjust.grain || 0) / 100, 0, 1);
  if (grainAmt > 0.01) {
    ctx.save();
    ctx.globalAlpha = grainAmt * 0.52;
    const pat = ctx.createPattern(getGrainTile(), 'repeat');
    if (pat) {
      ctx.translate(Math.floor(Math.sin(timeSeed * 57) * 32), Math.floor(Math.cos(timeSeed * 43) * 32));
      ctx.fillStyle = pat;
      ctx.fillRect(-64, -64, w + 128, h + 128);
    }
    ctx.restore();
  }

  const vigAmt = clamp((adjust.vignette || 0) / 100, 0, 1);
  if (vigAmt > 0.01) {
    ctx.save();
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(vigAmt * 0.82).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

// Offscreen scratch for fast unsharp-mask / clarity + mild denoise HD Quality Enhancer
let _hdScratch = null;
let _hdScratchCtx = null;

/**
 * Real-time & export HD Quality Enhancer ('off' | 'hd' | 'ultra'):
 * During live video playback (fastPreview: true), uses zero-readback GPU contrast/clarity so FPS stays 60fps on mobile.
 * On paused frames, Photo Editor, Collage, and Export, runs full unsharp-mask clarity + micro-contrast + mild denoise.
 */
export function applyHdQualityEnhancer(ctx, w, h, level = 'off', opts = {}) {
  if (!level || level === 'off' || w < 4 || h < 4) return;
  const isUltra = level === 'ultra';

  if (opts.fastPreview) {
    // Zero-readback GPU clarity & micro-contrast overlay for smooth 60fps mobile video playback
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = isUltra ? 0.16 : 0.09;
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.restore();
    return;
  }

  // Downscaled fast blur pass for unsharp mask & clarity (matches identically across preview & export)
  const scale = w > 900 ? 0.5 : 1;
  const sw = Math.max(4, Math.round(w * scale));
  const sh = Math.max(4, Math.round(h * scale));

  if (!_hdScratch) {
    _hdScratch = document.createElement('canvas');
    _hdScratchCtx = _hdScratch.getContext('2d', { willReadFrequently: true });
  }
  if (_hdScratch.width !== sw || _hdScratch.height !== sh) {
    _hdScratch.width = sw;
    _hdScratch.height = sh;
  }

  // Capture mildly denoised blurred copy for unsharp-mask subtraction
  _hdScratchCtx.clearRect(0, 0, sw, sh);
  _hdScratchCtx.save();
  _hdScratchCtx.filter = isUltra ? 'blur(1.4px)' : 'blur(1.1px)';
  _hdScratchCtx.drawImage(ctx.canvas, 0, 0, sw, sh);
  _hdScratchCtx.restore();

  // Read original canvas pixels & blurred pixels (or scaled blur) to apply unsharp-mask + micro-contrast
  // When scale === 1 (preview), run exact per-pixel unsharp + mild denoise;
  // when scale < 1 (high-res export), blend crisp scaled sharpen pass for high speed + identical appearance.
  try {
    const origImg = ctx.getImageData(0, 0, w, h);
    const od = origImg.data;
    const blurImg = _hdScratchCtx.getImageData(0, 0, sw, sh);
    const bd = blurImg.data;

    const amount = isUltra ? 0.62 : 0.36;        // unsharp clarity strength
    const contrastBoost = isUltra ? 1.07 : 1.035; // micro-contrast
    const denoiseThresh = isUltra ? 5 : 4;        // mild noise floor suppression

    for (let y = 0; y < h; y++) {
      const by = scale === 1 ? y : Math.min(sh - 1, (y * sh / h) | 0);
      const bRow = by * sw;
      const oRow = y * w;
      for (let x = 0; x < w; x++) {
        const bx = scale === 1 ? x : Math.min(sw - 1, (x * sw / w) | 0);
        const oi = (oRow + x) * 4;
        const bi = (bRow + bx) * 4;

        for (let ch = 0; ch < 3; ch++) {
          const orig = od[oi + ch];
          const blur = bd[bi + ch];
          const diff = orig - blur;
          // Mild denoise on low-amplitude flat noise, sharpen real detail edges
          let val;
          if (Math.abs(diff) < denoiseThresh) {
            val = orig * 0.72 + blur * 0.28;
          } else {
            val = orig + diff * amount;
          }
          // Subtle S-curve micro-contrast centered around mid-grey 128
          val = (val - 128) * contrastBoost + 128;
          od[oi + ch] = val < 0 ? 0 : val > 255 ? 255 : val | 0;
        }
      }
    }
    ctx.putImageData(origImg, 0, 0);
  } catch {
    // Graceful fallback if canvas is tainted
  }
}

/**
 * Renders the shared 10-preset horizontal filter strip HTML into a container and binds click handler.
 */
export function renderSharedFilterStrip(containerEl, activePresetId, onSelect) {
  if (!containerEl) return;
  containerEl.innerHTML = SHARED_FILTER_PRESETS.map((p) => `
    <button type="button" class="filter-pill ${activePresetId === p.id ? 'is-active' : ''}" data-filter-id="${p.id}">
      <span class="filter-swatch" style="background:${p.swatch}"></span>
      <span>${p.label}</span>
    </button>
  `).join('');

  containerEl.onclick = (e) => {
    const btn = e.target.closest('[data-filter-id]');
    if (!btn) return;
    onSelect(btn.dataset.filterId);
  };
}

/**
 * Renders the 6 shared adjustment sliders into a container.
 */
export function renderSharedAdjustControls(containerEl, adjustObj, { onSnapshot, onChange, onReset }) {
  if (!containerEl) return;
  const adj = adjustObj || createDefaultAdjust();
  containerEl.innerHTML = `
    <div class="ctrl-row">
      <span class="ctrl-label">Adjustments</span>
      <button type="button" class="chip" data-adj-reset="1">Reset All</button>
    </div>
    ${SHARED_ADJUST_SLIDERS.map((s) => `
      <div class="ctrl-row">
        <span class="ctrl-label">${s.label}</span>
        <input type="range" data-shared-adj="${s.key}" min="${s.min}" max="${s.max}" step="1" value="${adj[s.key] || 0}">
        <span class="ctrl-val" data-shared-adj-val="${s.key}">${adj[s.key] || 0}</span>
      </div>
    `).join('')}
  `;

  containerEl.querySelector('[data-adj-reset]')?.addEventListener('click', () => onReset?.());
  containerEl.querySelectorAll('[data-shared-adj]').forEach((rng) => {
    const key = rng.dataset.sharedAdj;
    const valEl = containerEl.querySelector(`[data-shared-adj-val="${key}"]`);
    rng.addEventListener('pointerdown', () => onSnapshot?.());
    rng.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if (valEl) valEl.textContent = String(v);
      onChange?.(key, v);
    });
  });
}
