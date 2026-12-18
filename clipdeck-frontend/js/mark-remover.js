// Instant Client-Side Edge-Blend Mark Remover
// Smoothly fills user-drawn box or brush regions from surrounding border pixels
// Zero server uploads, zero external model downloads, real-time in preview & export.

import { clamp } from './utils.js';

let _patchCanvas = null;
let _patchCtx = null;
let _maskCanvas = null;
let _maskCtx = null;

function ensureScratch(w, h) {
  if (!_patchCanvas) {
    _patchCanvas = document.createElement('canvas');
    _patchCtx = _patchCanvas.getContext('2d', { willReadFrequently: true });
    _maskCanvas = document.createElement('canvas');
    _maskCtx = _maskCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (_patchCanvas.width !== w || _patchCanvas.height !== h) {
    _patchCanvas.width = w;
    _patchCanvas.height = h;
    _maskCanvas.width = w;
    _maskCanvas.height = h;
  }
}

function getRegionBoundsPx(region, canvasW, canvasH) {
  if (region.type === 'brush' && Array.isArray(region.points) && region.points.length > 0) {
    const pad = Math.max(4, (region.brushSize || 0.045) * Math.min(canvasW, canvasH) * 0.6);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of region.points) {
      const px = pt.x * canvasW;
      const py = pt.y * canvasH;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const x = clamp(Math.floor(minX - pad), 0, canvasW - 2);
    const y = clamp(Math.floor(minY - pad), 0, canvasH - 2);
    const x2 = clamp(Math.ceil(maxX + pad), x + 2, canvasW);
    const y2 = clamp(Math.ceil(maxY + pad), y + 2, canvasH);
    return { x, y, w: x2 - x, h: y2 - y, pad };
  }
  const x = clamp(Math.floor((region.x || 0) * canvasW), 0, canvasW - 2);
  const y = clamp(Math.floor((region.y || 0) * canvasH), 0, canvasH - 2);
  const w = clamp(Math.ceil((region.w || 0.1) * canvasW), 4, canvasW - x);
  const h = clamp(Math.ceil((region.h || 0.06) * canvasH), 4, canvasH - y);
  return { x, y, w, h, pad: 0 };
}

/**
 * Applies active timed edge-blend mark removal regions onto ctx.
 */
export function applyMarkRemovalRegions(ctx, canvasW, canvasH, regions, currentTime, opts = {}) {
  if (!regions || !regions.length) return;
  const active = regions.filter(
    (r) => currentTime >= (r.startTime ?? 0) - 0.001 && currentTime <= (r.endTime ?? Infinity) + 0.001
  );
  if (!active.length) return;

  for (const region of active) {
    const b = getRegionBoundsPx(region, canvasW, canvasH);
    if (b.w < 3 || b.h < 3) continue;

    // Sample margin around region (3px outside each edge when available)
    const border = 4;
    const sx = clamp(b.x - border, 0, canvasW - 1);
    const sy = clamp(b.y - border, 0, canvasH - 1);
    const sx2 = clamp(b.x + b.w + border, sx + 1, canvasW);
    const sy2 = clamp(b.y + b.h + border, sy + 1, canvasH);
    const sw = sx2 - sx;
    const sh = sy2 - sy;

    let srcData;
    try {
      srcData = ctx.getImageData(sx, sy, sw, sh);
    } catch {
      continue;
    }

    const d = srcData.data;
    const localX = b.x - sx;
    const localY = b.y - sy;

    // Extract smoothed top, bottom, left, right edge color strips
    const topStrip = new Float32Array(b.w * 3);
    const botStrip = new Float32Array(b.w * 3);
    const leftStrip = new Float32Array(b.h * 3);
    const rightStrip = new Float32Array(b.h * 3);

    const hasTop = localY > 0;
    const hasBot = localY + b.h < sh;
    const hasLeft = localX > 0;
    const hasRight = localX + b.w < sw;

    const samplePixel = (px, py) => {
      const cx = clamp(px, 0, sw - 1);
      const cy = clamp(py, 0, sh - 1);
      const idx = (cy * sw + cx) * 4;
      return [d[idx], d[idx + 1], d[idx + 2]];
    };

    for (let x = 0; x < b.w; x++) {
      const gx = localX + x;
      let tr = 0, tg = 0, tb = 0, tc = 0;
      let br = 0, bg = 0, bb = 0, bc = 0;
      for (let k = 1; k <= 3; k++) {
        if (hasTop) {
          const [r, g, bl] = samplePixel(gx, localY - k);
          tr += r; tg += g; tb += bl; tc++;
        }
        if (hasBot) {
          const [r, g, bl] = samplePixel(gx, localY + b.h - 1 + k);
          br += r; bg += g; bb += bl; bc++;
        }
      }
      if (!tc && bc) { tr = br; tg = bg; tb = bb; tc = bc; }
      if (!bc && tc) { br = tr; bg = tg; bb = tb; bc = tc; }
      if (!tc) {
        const [r, g, bl] = samplePixel(gx, localY);
        tr = br = r; tg = bg = g; tb = bb = bl; tc = bc = 1;
      }
      topStrip[x * 3] = tr / tc; topStrip[x * 3 + 1] = tg / tc; topStrip[x * 3 + 2] = tb / tc;
      botStrip[x * 3] = br / bc; botStrip[x * 3 + 1] = bg / bc; botStrip[x * 3 + 2] = bb / bc;
    }

    for (let y = 0; y < b.h; y++) {
      const gy = localY + y;
      let lr = 0, lg = 0, lb = 0, lc = 0;
      let rr = 0, rg = 0, rb = 0, rc = 0;
      for (let k = 1; k <= 3; k++) {
        if (hasLeft) {
          const [r, g, bl] = samplePixel(localX - k, gy);
          lr += r; lg += g; lb += bl; lc++;
        }
        if (hasRight) {
          const [r, g, bl] = samplePixel(localX + b.w - 1 + k, gy);
          rr += r; rg += g; rb += bl; rc++;
        }
      }
      if (!lc && rc) { lr = rr; lg = rg; lb = rb; lc = rc; }
      if (!rc && lc) { rr = lr; rg = lg; rb = lb; rc = lc; }
      if (!lc) {
        const [r, g, bl] = samplePixel(localX, gy);
        lr = rr = r; lg = rg = g; lb = rb = bl; lc = rc = 1;
      }
      leftStrip[y * 3] = lr / lc; leftStrip[y * 3 + 1] = lg / lc; leftStrip[y * 3 + 2] = lb / lc;
      rightStrip[y * 3] = rr / rc; rightStrip[y * 3 + 1] = rg / rc; rightStrip[y * 3 + 2] = rb / rc;
    }

    // Build smooth bilinear edge-interpolated patch weighted by inverse distance to nearest edge
    ensureScratch(b.w, b.h);
    const outImg = _patchCtx.createImageData(b.w, b.h);
    const out = outImg.data;
    const featherPx = Math.max(2, Math.min(Math.min(b.w, b.h) * 0.35, (region.feather ?? 6)));

    for (let y = 0; y < b.h; y++) {
      const ty = b.h > 1 ? y / (b.h - 1) : 0.5;
      const distY = Math.min(y + 1, b.h - y);
      const lOff = y * 3;
      for (let x = 0; x < b.w; x++) {
        const tx = b.w > 1 ? x / (b.w - 1) : 0.5;
        const distX = Math.min(x + 1, b.w - x);
        const tOff = x * 3;

        // Vertical interpolation (top -> bottom)
        const vr = topStrip[tOff] * (1 - ty) + botStrip[tOff] * ty;
        const vg = topStrip[tOff + 1] * (1 - ty) + botStrip[tOff + 1] * ty;
        const vb = topStrip[tOff + 2] * (1 - ty) + botStrip[tOff + 2] * ty;

        // Horizontal interpolation (left -> right)
        const hr = leftStrip[lOff] * (1 - tx) + rightStrip[lOff] * tx;
        const hg = leftStrip[lOff + 1] * (1 - tx) + rightStrip[lOff + 1] * tx;
        const hb = leftStrip[lOff + 2] * (1 - tx) + rightStrip[lOff + 2] * tx;

        // Distance-weighted blend: favors closer known edge for seamless continuity
        const wH = 1 / (distX + 0.75);
        const wV = 1 / (distY + 0.75);
        const wSum = wH + wV;
        const fr = (hr * wH + vr * wV) / wSum;
        const fg = (hg * wH + vg * wV) / wSum;
        const fb = (hb * wH + vb * wV) / wSum;

        // Feathered alpha at box perimeter
        const edgeDist = Math.min(distX, distY);
        const alpha = region.type === 'brush' ? 255 : Math.round(clamp(edgeDist / featherPx, 0, 1) * 255);

        const idx = (y * b.w + x) * 4;
        out[idx] = clamp(Math.round(fr), 0, 255);
        out[idx + 1] = clamp(Math.round(fg), 0, 255);
        out[idx + 2] = clamp(Math.round(fb), 0, 255);
        out[idx + 3] = alpha;
      }
    }

    _patchCtx.putImageData(outImg, 0, 0);

    // If brush region, clip patch strictly to the brushed stroke mask with soft feather
    if (region.type === 'brush' && Array.isArray(region.points) && region.points.length) {
      _maskCtx.clearRect(0, 0, b.w, b.h);
      _maskCtx.save();
      _maskCtx.filter = `blur(${Math.max(1, Math.round(featherPx * 0.45))}px)`;
      _maskCtx.strokeStyle = '#FFFFFF';
      _maskCtx.fillStyle = '#FFFFFF';
      _maskCtx.lineCap = 'round';
      _maskCtx.lineJoin = 'round';
      const strokeW = Math.max(8, (region.brushSize || 0.045) * Math.min(canvasW, canvasH));
      _maskCtx.lineWidth = strokeW;
      _maskCtx.beginPath();
      region.points.forEach((pt, idx) => {
        const px = pt.x * canvasW - b.x;
        const py = pt.y * canvasH - b.y;
        if (idx === 0) _maskCtx.moveTo(px, py);
        else _maskCtx.lineTo(px, py);
      });
      if (region.points.length === 1) {
        const px = region.points[0].x * canvasW - b.x;
        const py = region.points[0].y * canvasH - b.y;
        _maskCtx.arc(px, py, strokeW / 2, 0, Math.PI * 2);
        _maskCtx.fill();
      } else {
        _maskCtx.stroke();
      }
      _maskCtx.restore();

      _patchCtx.save();
      _patchCtx.globalCompositeOperation = 'destination-in';
      _patchCtx.drawImage(_maskCanvas, 0, 0);
      _patchCtx.restore();
    }

    // Soft blur pass when compositing to eliminate any stair-stepping
    ctx.save();
    ctx.filter = `blur(${Math.max(0.8, Math.min(3, featherPx * 0.25))}px)`;
    ctx.drawImage(_patchCanvas, b.x, b.y, b.w, b.h);
    ctx.restore();

    // Draw interactive guide outline in preview mode when Mark Remover inspector is active
    if (opts.showGuides) {
      const isSelected = opts.selectedRegionId === region.id;
      ctx.save();
      ctx.strokeStyle = isSelected ? '#4F8CFF' : 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = isSelected ? 2 : 1.25;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }
  }
}
