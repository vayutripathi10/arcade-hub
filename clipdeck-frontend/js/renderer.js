// ClipDeck v2 Real-Time HTML5 <canvas> Compositor
// Shared identically by live preview AND client-side export across Video Maker, Photo Editor, and Collage.

import { findClipAtTime, getMedia } from './state.js';
import {
  BLUR_LEVELS,
  TEXT_FONTS,
  VECTOR_SHAPES,
  clamp
} from './utils.js';
import {
  applyHdQualityEnhancer,
  applySharedPostEffects,
  buildSharedCanvasFilter
} from './filters.js';
import { applyMarkRemovalRegions } from './mark-remover.js';

let _fxBuffer = null;
let _fxCtx = null;
let _blurBgCanvas = null;
let _blurBgCtx = null;

function ensureBlurBgCanvas(bw, bh) {
  if (!_blurBgCanvas) {
    _blurBgCanvas = document.createElement('canvas');
    _blurBgCtx = _blurBgCanvas.getContext('2d', { alpha: false });
  }
  if (_blurBgCanvas.width !== bw || _blurBgCanvas.height !== bh) {
    _blurBgCanvas.width = bw;
    _blurBgCanvas.height = bh;
  }
}

function ensureFxBuffer(w, h) {
  if (!_fxBuffer) {
    _fxBuffer = document.createElement('canvas');
    _fxCtx = _fxBuffer.getContext('2d');
  }
  if (_fxBuffer.width !== w || _fxBuffer.height !== h) {
    _fxBuffer.width = w;
    _fxBuffer.height = h;
  }
}

export function drawCanvasBackground(ctx, w, h, bgOpts, sourceEl) {
  const mode = bgOpts?.mode || 'blur';
  if (mode === 'color') {
    ctx.fillStyle = bgOpts.color || '#14141A';
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (mode === 'gradient') {
    const [c1, c2] = bgOpts.gradient || ['#1E2538', '#0F0F12'];
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  // Fast GPU-friendly blur background: downscale to tiny offscreen buffer & upscale smoothly (~200x faster than full-res CSS blur!)
  ctx.fillStyle = bgOpts?.color || '#0F0F12';
  ctx.fillRect(0, 0, w, h);
  if (sourceEl) {
    const sw = sourceEl.videoWidth || sourceEl.naturalWidth || 0;
    const sh = sourceEl.videoHeight || sourceEl.naturalHeight || 0;
    if (sw > 0 && sh > 0) {
      const blurMeta = BLUR_LEVELS.find((b) => b.id === (bgOpts?.blurLevel ?? 2)) || BLUR_LEVELS[2];
      if (blurMeta.px > 0) {
        const downDim = blurMeta.id === 3 ? 24 : blurMeta.id === 2 ? 40 : 68;
        const aspect = w / Math.max(1, h);
        const bw = Math.max(12, Math.round(aspect >= 1 ? downDim : downDim * aspect));
        const bh = Math.max(12, Math.round(aspect >= 1 ? downDim / aspect : downDim));
        ensureBlurBgCanvas(bw, bh);

        const scale = Math.max(bw / sw, bh / sh) * 1.12;
        const dw = sw * scale;
        const dh = sh * scale;
        _blurBgCtx.imageSmoothingEnabled = true;
        _blurBgCtx.imageSmoothingQuality = 'low';
        _blurBgCtx.drawImage(sourceEl, (bw - dw) / 2, (bh - dh) / 2, dw, dh);

        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(_blurBgCanvas, 0, 0, bw, bh, 0, 0, w, h);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }
}

export function drawCroppedMedia(ctx, sourceEl, w, h, { crop, rotation = 0, flipH = false, flipV = false, fitMode = 'contain', scaleBoost = 1 }) {
  const sw = sourceEl.videoWidth || sourceEl.naturalWidth || 0;
  const sh = sourceEl.videoHeight || sourceEl.naturalHeight || 0;
  if (sw <= 0 || sh <= 0) return;

  const c = crop || { x: 0, y: 0, w: 1, h: 1 };
  const sx = clamp(c.x ?? 0, 0, 0.95) * sw;
  const sy = clamp(c.y ?? 0, 0, 0.95) * sh;
  const cw = clamp(c.w ?? 1, 0.05, 1 - (c.x ?? 0)) * sw;
  const ch = clamp(c.h ?? 1, 0.05, 1 - (c.y ?? 0)) * sh;

  const rot = ((rotation || 0) % 360 + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  const effW = swapped ? ch : cw;
  const effH = swapped ? cw : ch;
  const scale = fitMode === 'cover' ? Math.max(w / effW, h / effH) : Math.min(w / effW, h / effH);

  const drawW = cw * scale * scaleBoost;
  const drawH = ch * scale * scaleBoost;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(sourceEl, sx, sy, cw, ch, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export function drawCropOverlayGuide(ctx, w, h, crop) {
  const c = crop || { x: 0, y: 0, w: 1, h: 1 };
  const rx = c.x * w;
  const ry = c.y * h;
  const rw = c.w * w;
  const rh = c.h * h;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fillRect(0, 0, w, ry);
  ctx.fillRect(0, ry + rh, w, h - (ry + rh));
  ctx.fillRect(0, ry, rx, rh);
  ctx.fillRect(rx + rw, ry, w - (rx + rw), rh);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.strokeRect(rx, ry, rw, rh);

  // Rule-of-thirds grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rx + rw / 3, ry); ctx.lineTo(rx + rw / 3, ry + rh);
  ctx.moveTo(rx + (rw * 2) / 3, ry); ctx.lineTo(rx + (rw * 2) / 3, ry + rh);
  ctx.moveTo(rx, ry + rh / 3); ctx.lineTo(rx + rw, ry + rh / 3);
  ctx.moveTo(rx, ry + (rh * 2) / 3); ctx.lineTo(rx + rw, ry + (rh * 2) / 3);
  ctx.stroke();

  // Corner handles
  ctx.fillStyle = '#4F8CFF';
  const hs = 10;
  for (const [hx, hy] of [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]]) {
    ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
  }
  ctx.restore();
}

export function drawPipLayers(ctx, w, h, pipLayers, currentTime, opts = {}) {
  if (!pipLayers || !pipLayers.length) return;
  const baseUnit = Math.min(w, h);

  for (const pip of pipLayers) {
    if (currentTime < (pip.startTime ?? 0) || currentTime > (pip.endTime ?? Infinity)) continue;
    const media = pip.mediaId ? getMedia(pip.mediaId) : null;
    const el = media?.element;
    if (!el) continue;

    const sw = el.videoWidth || el.naturalWidth || 100;
    const sh = el.videoHeight || el.naturalHeight || 100;
    const aspect = sw / Math.max(1, sh);
    const maxDim = clamp(pip.scale || 0.36, 0.15, 0.88) * baseUnit;
    const dw = aspect >= 1 ? maxDim : maxDim * aspect;
    const dh = aspect >= 1 ? maxDim / aspect : maxDim;
    const px = (pip.x ?? 0.72) * w;
    const py = (pip.y ?? 0.25) * h;
    const rad = clamp(pip.radius || 0, 0, 0.5) * Math.min(dw, dh);

    ctx.save();
    ctx.globalAlpha = clamp(pip.opacity ?? 1, 0.1, 1);
    ctx.translate(px, py);
    ctx.beginPath();
    ctx.roundRect(-dw / 2, -dh / 2, dw, dh, rad);
    ctx.clip();
    ctx.drawImage(el, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    if (opts.selectedPipId === pip.id && !opts.isExport) {
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = '#4F8CFF';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.roundRect(-dw / 2 - 2, -dh / 2 - 2, dw + 4, dh + 4, rad + 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawTimedTextLayers(ctx, w, h, textLayers, currentTime, opts = {}) {
  if (!textLayers || !textLayers.length) return;
  const baseUnit = Math.min(w, h);

  for (const layer of textLayers) {
    const start = layer.startTime ?? 0;
    const end = layer.endTime ?? Infinity;
    if (!opts.ignoreTiming && (currentTime < start || currentTime > end)) continue;

    const elapsed = Math.max(0, currentTime - start);
    const p = clamp(elapsed / 0.42, 0, 1);

    let alpha = 1;
    let offsetY = 0;
    let scale = 1;
    if (!opts.ignoreTiming) {
      if (layer.animation === 'fade') {
        alpha = p;
      } else if (layer.animation === 'slide') {
        alpha = p;
        offsetY = (1 - p) * (baseUnit * 0.08);
      } else if (layer.animation === 'pop') {
        alpha = clamp(p * 2, 0, 1);
        scale = p < 0.7 ? 0.65 + (p / 0.7) * 0.43 : 1.08 - ((p - 0.7) / 0.3) * 0.08;
      }
    }

    const fontMeta = TEXT_FONTS.find((f) => f.id === layer.font) || TEXT_FONTS[0];
    const fontSize = Math.max(12, Math.round((layer.size || 0.065) * baseUnit));
    const tx = (layer.x ?? 0.5) * w;
    const ty = (layer.y ?? 0.5) * h + offsetY;
    const text = layer.text ?? '';
    if (!text.length) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);
    ctx.font = `700 ${fontSize}px ${fontMeta.css}`;
    ctx.textBaseline = 'middle';
    const align = layer.align || 'center';
    ctx.textAlign = align;

    const lines = text.split('\n');
    const lineHeight = fontSize * 1.24;
    const totalH = lines.length * lineHeight;
    let maxW = 0;
    for (const ln of lines) {
      const m = ctx.measureText(ln).width;
      if (m > maxW) maxW = m;
    }

    const padX = fontSize * 0.42;
    const padY = fontSize * 0.24;
    let boxX = -maxW / 2 - padX;
    if (align === 'left') boxX = -padX;
    if (align === 'right') boxX = -maxW - padX;
    const boxY = -totalH / 2 - padY;
    const boxW = Math.max(24, maxW + padX * 2);
    const boxH = totalH + padY * 2;

    if (layer.bgPill) {
      ctx.fillStyle = layer.bgColor || 'rgba(15, 15, 18, 0.78)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, Math.min(12, fontSize * 0.32));
      ctx.fill();
    }

    ctx.fillStyle = layer.color || '#FFFFFF';
    if (!layer.bgPill) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = Math.max(3, fontSize * 0.14);
      ctx.shadowOffsetY = 1;
    }

    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 0, -totalH / 2 + lineHeight * (idx + 0.5));
    });

    if (opts.selectedOverlayId && opts.selectedOverlayId === layer.id && !opts.isExport) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#4F8CFF';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(boxX - 4, boxY - 4, boxW + 8, boxH + 8);
    }

    ctx.restore();
  }
}

export function drawStickerLayers(ctx, w, h, stickerLayers, currentTime, opts = {}) {
  if (!stickerLayers || !stickerLayers.length) return;
  const baseUnit = Math.min(w, h);

  for (const st of stickerLayers) {
    const start = st.startTime ?? 0;
    const end = st.endTime ?? Infinity;
    if (!opts.ignoreTiming && (currentTime < start || currentTime > end)) continue;

    const size = Math.max(24, (st.scale || 0.18) * baseUnit);
    const sx = (st.x ?? 0.5) * w;
    const sy = (st.y ?? 0.5) * h;

    ctx.save();
    ctx.translate(sx, sy);
    if (st.rotation) ctx.rotate((st.rotation * Math.PI) / 180);

    if (st.kind === 'emoji') {
      ctx.font = `${Math.round(size * 0.85)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.value || '✨', 0, 0);
    } else if (st.kind === 'shape') {
      const shape = VECTOR_SHAPES.find((v) => v.id === st.value) || VECTOR_SHAPES[0];
      shape.draw(ctx, size, st.color || '#FFFFFF');
    } else if (st.kind === 'image' && st.mediaId) {
      const media = getMedia(st.mediaId);
      if (media?.element) {
        const img = media.element;
        const aspect = (img.naturalWidth || 100) / Math.max(1, img.naturalHeight || 100);
        const dw = aspect >= 1 ? size : size * aspect;
        const dh = aspect >= 1 ? size / aspect : size;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      }
    }

    if (opts.selectedOverlayId && opts.selectedOverlayId === st.id && !opts.isExport) {
      ctx.strokeStyle = '#4F8CFF';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-size * 0.56, -size * 0.56, size * 1.12, size * 1.12);
    }

    ctx.restore();
  }
}

export function drawDraftMarkOverlay(ctx, w, h, draftMark) {
  if (!draftMark) return;
  ctx.save();
  ctx.strokeStyle = '#4F8CFF';
  ctx.fillStyle = 'rgba(79, 140, 255, 0.22)';
  ctx.lineWidth = 2;
  if (draftMark.type === 'box') {
    ctx.fillRect(draftMark.x * w, draftMark.y * h, draftMark.w * w, draftMark.h * h);
    ctx.strokeRect(draftMark.x * w, draftMark.y * h, draftMark.w * w, draftMark.h * h);
  } else if (draftMark.type === 'brush' && draftMark.points?.length) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(8, (draftMark.brushSize || 0.045) * Math.min(w, h));
    ctx.strokeStyle = 'rgba(79, 140, 255, 0.5)';
    ctx.beginPath();
    draftMark.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x * w, pt.y * h);
      else ctx.lineTo(pt.x * w, pt.y * h);
    });
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Lightweight transparent overlay pass drawn over the Zero-Copy Hardware <video> element during mobile playback.
 * Does ZERO ctx.drawImage(video) copies — only draws active tint, grain, vignette, fades, PIP, stickers & text!
 * Returns true if anything was drawn, false if canvas is cleanly empty.
 */
export function renderVideoOverlaysOnly(ctx, w, h, project, currentTime, activeInfo, opts = {}) {
  const { clip, localTime, duration } = activeInfo;
  const hasPip = (project.pipLayers || []).some((p) => currentTime >= p.startTime && currentTime <= p.endTime);
  const hasText = (project.textLayers || []).some((t) => currentTime >= t.startTime && currentTime <= t.endTime);
  const hasSticker = (project.stickerLayers || []).some((s) => currentTime >= s.startTime && currentTime <= s.endTime);
  const hasGrainOrVig = (clip.adjust?.grain || 0) > 1 || (clip.adjust?.vignette || 0) > 1;
  const fadeDur = 0.5;
  let fadeAlpha = 0;
  if (clip.fadeIn && localTime < fadeDur) fadeAlpha = Math.max(fadeAlpha, 1 - localTime / fadeDur);
  if (clip.fadeOut && duration - localTime < fadeDur) fadeAlpha = Math.max(fadeAlpha, 1 - (duration - localTime) / fadeDur);
  const hasGradeTint = Boolean(clip.grade && clip.grade !== 'original' && clip.grade !== 'vivid' && clip.grade !== 'bw');

  if (!hasPip && !hasText && !hasSticker && !hasGrainOrVig && fadeAlpha <= 0.005 && !hasGradeTint) {
    if (!opts.canvasAlreadyClear) ctx.clearRect(0, 0, w, h);
    return false;
  }

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (hasGradeTint || hasGrainOrVig) {
    applySharedPostEffects(ctx, w, h, clip.adjust, clip.grade || 'original', currentTime);
  }
  if (fadeAlpha > 0.005) {
    ctx.fillStyle = `rgba(0, 0, 0, ${clamp(fadeAlpha, 0, 1).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (hasPip) drawPipLayers(ctx, w, h, project.pipLayers, currentTime, opts);
  if (hasSticker) drawStickerLayers(ctx, w, h, project.stickerLayers, currentTime, opts);
  if (hasText) drawTimedTextLayers(ctx, w, h, project.textLayers, currentTime, opts);

  ctx.restore();
  return true;
}

/**
 * VIDEO MAKER FRAME RENDERER (preview + export identical)
 */
export function renderVideoFrame(ctx, w, h, project, currentTime, opts = {}) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const activeInfo = findClipAtTime(project.clips, currentTime);
  if (!activeInfo) {
    drawCanvasBackground(ctx, w, h, {
      mode: project.backgroundMode,
      blurLevel: project.backgroundBlur,
      color: project.backgroundColor,
      gradient: project.backgroundGradient
    }, null);
    ctx.restore();
    return;
  }

  const { clip, localTime, duration } = activeInfo;
  const media = clip.mediaId ? getMedia(clip.mediaId) : null;
  const sourceEl = media?.element || null;

  // 1. Background (blur level / solid color / gradient)
  drawCanvasBackground(ctx, w, h, {
    mode: project.backgroundMode,
    blurLevel: project.backgroundBlur,
    color: project.backgroundColor,
    gradient: project.backgroundGradient
  }, clip.type === 'blank' ? null : sourceEl);

  // 2. Active Clip Media with Crop, Rotation, Flip, Fit, Shared Filter + Adjustments
  const fx = clip.effect || 'none';
  const pulseScale = fx === 'pulse' ? 1 + 0.045 * Math.sin(currentTime * Math.PI * 3.5) : 1;

  ctx.save();
  const clipFilter = buildSharedCanvasFilter(clip.adjust, clip.grade || 'original', fx === 'blur' ? 5 : 0);
  if (clipFilter !== 'none') ctx.filter = clipFilter;

  if (clip.type === 'blank') {
    ctx.fillStyle = clip.color || '#1F2430';
    ctx.fillRect(0, 0, w, h);
  } else if (sourceEl) {
    // When interactive Crop tool is open in preview, show full uncropped image with interactive crop box on top!
    const useCrop = opts.showCropGuide && !opts.isExport ? { x: 0, y: 0, w: 1, h: 1 } : clip.crop;
    drawCroppedMedia(ctx, sourceEl, w, h, {
      crop: useCrop,
      rotation: clip.rotation,
      flipH: clip.flipH,
      flipV: clip.flipV,
      fitMode: clip.fitMode,
      scaleBoost: pulseScale
    });
  }
  ctx.restore();

  // 3. Canvas FX: Mosaic / Glitch
  if (fx === 'mosaic') {
    const step = Math.max(6, Math.round(Math.min(w, h) / 42));
    const mw = Math.max(12, Math.floor(w / step));
    const mh = Math.max(12, Math.floor(h / step));
    ensureFxBuffer(mw, mh);
    _fxCtx.imageSmoothingEnabled = true;
    _fxCtx.clearRect(0, 0, mw, mh);
    _fxCtx.drawImage(ctx.canvas, 0, 0, mw, mh);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(_fxBuffer, 0, 0, mw, mh, 0, 0, w, h);
    ctx.restore();
  } else if (fx === 'glitch') {
    ensureFxBuffer(w, h);
    _fxCtx.clearRect(0, 0, w, h);
    _fxCtx.drawImage(ctx.canvas, 0, 0);
    const shift = Math.round(Math.sin(currentTime * 28) * 6 + 4);
    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(_fxBuffer, shift, 0);
    ctx.drawImage(_fxBuffer, -shift, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.85;
    for (let s = 0; s < 3; s++) {
      const sy = Math.floor(((Math.sin(currentTime * 19 + s * 4.1) + 1) * 0.45) * h);
      const sh = Math.max(8, Math.floor(h * 0.04));
      const dx = Math.round(Math.cos(currentTime * 31 + s * 2.3) * 14);
      ctx.drawImage(_fxBuffer, 0, sy, w, sh, dx, sy, w, sh);
    }
    ctx.restore();
  }

  // 4. Shared Preset Tint, Grain & Vignette
  applySharedPostEffects(ctx, w, h, clip.adjust, clip.grade || 'original', currentTime);

  // 5. Instant Edge-Blend Mark Remover (live in preview AND export)
  applyMarkRemovalRegions(ctx, w, h, project.markRegions, currentTime, {
    showGuides: Boolean(opts.showMarkGuides && !opts.isExport),
    selectedRegionId: opts.selectedMarkId
  });

  // 6. HD Quality Enhancer (Off | HD | Ultra HD)
  applyHdQualityEnhancer(ctx, w, h, project.hdEnhance || 'off', { fastPreview: Boolean(opts.isPlayingPreview) });

  // 7. 0.5s Fade-In / Fade-Out Transitions
  const fadeDur = 0.5;
  let fadeAlpha = 0;
  if (clip.fadeIn && localTime < fadeDur) fadeAlpha = Math.max(fadeAlpha, 1 - localTime / fadeDur);
  if (clip.fadeOut && duration - localTime < fadeDur) fadeAlpha = Math.max(fadeAlpha, 1 - (duration - localTime) / fadeDur);
  if (fadeAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${clamp(fadeAlpha, 0, 1).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // 8. Secondary PIP Track
  drawPipLayers(ctx, w, h, project.pipLayers, currentTime, opts);

  // 9. Stickers & Timed Text Overlays
  drawStickerLayers(ctx, w, h, project.stickerLayers, currentTime, opts);
  drawTimedTextLayers(ctx, w, h, project.textLayers, currentTime, opts);

  // 10. Preview-only interactive guides (Crop Box or Draft Mark)
  if (!opts.isExport) {
    if (opts.showCropGuide) drawCropOverlayGuide(ctx, w, h, clip.crop);
    if (opts.draftMark) drawDraftMarkOverlay(ctx, w, h, opts.draftMark);
  }

  ctx.restore();
}

/**
 * PHOTO EDITOR FRAME RENDERER (preview + high-res export identical)
 */
export function renderPhotoCanvas(ctx, w, h, project, opts = {}) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const media = project.mediaId ? getMedia(project.mediaId) : null;
  const img = media?.element || null;

  drawCanvasBackground(ctx, w, h, {
    mode: project.backgroundMode,
    blurLevel: project.backgroundBlur,
    color: project.backgroundColor,
    gradient: project.backgroundGradient
  }, img);

  if (img) {
    ctx.save();
    ctx.filter = buildSharedCanvasFilter(project.adjust, project.filter || 'original');
    const useCrop = opts.showCropGuide && !opts.isExport ? { x: 0, y: 0, w: 1, h: 1 } : project.crop;
    drawCroppedMedia(ctx, img, w, h, {
      crop: useCrop,
      rotation: project.rotation,
      flipH: project.flipH,
      fitMode: project.fitMode || 'contain'
    });
    ctx.restore();
  }

  // Shared Preset Tint, Grain, Vignette
  applySharedPostEffects(ctx, w, h, project.adjust, project.filter || 'original', 0.5);

  // Instant Edge-Blend Mark Remover (timing-free: currentTime = 0)
  applyMarkRemovalRegions(ctx, w, h, project.markRegions, 0, {
    showGuides: Boolean(opts.showMarkGuides && !opts.isExport),
    selectedRegionId: opts.selectedMarkId
  });

  // HD Quality Enhancer (Off | HD | Ultra HD)
  applyHdQualityEnhancer(ctx, w, h, project.hdEnhance || 'off');

  // Stickers & Timing-free Text
  drawStickerLayers(ctx, w, h, project.stickerLayers, 0, {
    ignoreTiming: true,
    selectedOverlayId: opts.selectedOverlayId,
    isExport: opts.isExport
  });
  drawTimedTextLayers(ctx, w, h, project.textLayers, 0, {
    ignoreTiming: true,
    selectedOverlayId: opts.selectedOverlayId,
    isExport: opts.isExport
  });

  if (!opts.isExport) {
    if (opts.showCropGuide) drawCropOverlayGuide(ctx, w, h, project.crop);
    if (opts.draftMark) drawDraftMarkOverlay(ctx, w, h, opts.draftMark);
  }

  ctx.restore();
}
