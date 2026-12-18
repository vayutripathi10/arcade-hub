// ClipDeck v2 Client-Side Exporter & Share Sheet
// Supports Video Maker (MediaRecorder + Web Audio 0-200% GainNode mix for main clip, PIP & music,
// Compress presets High/Balanced/Compact with live MB estimate, Wake Lock, Cancel),
// Photo Editor (high-res PNG/JPG), and Collage (high-res PNG/JPG).

import {
  COMPACT_RECOMMEND_SECONDS,
  findClipAtTime,
  getClipTimelineBounds,
  getMedia,
  getVideoProjectDuration,
  getVideoProjectMediaBytes,
  store
} from './state.js';
import {
  COMPRESS_PRESETS,
  clamp,
  escapeHtml,
  estimateExportMB,
  getCompressPreset,
  getExportDimensions,
  showToast
} from './utils.js';
import { icon } from './icons.js';
import { renderVideoFrame } from './renderer.js';

const MIME_CANDIDATES = [
  { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264)' },
  { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
  { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9)' },
  { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8)' },
  { mime: 'video/webm', ext: 'webm', label: 'WebM' }
];

export function pickSupportedVideoMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const c of MIME_CANDIDATES) {
    try { if (MediaRecorder.isTypeSupported(c.mime)) return c; } catch {}
  }
  return { mime: '', ext: 'webm', label: 'WebM' };
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class ExportModalController {
  constructor(controllers) {
    this.controllers = controllers; // { video, photo, collage }
    this.backdrop = document.getElementById('export-modal');
    this.titleEl = document.getElementById('export-modal-title');
    this.bodyEl = document.getElementById('export-modal-body');
    this.closeBtn = document.getElementById('export-modal-close');

    this.activeBlobUrl = null;
    this.activeAbort = null;
    this.isExporting = false;
    this.imageFormat = 'png';

    this.closeBtn.innerHTML = icon('close', 'cd-ico cd-ico-sm');
    this.closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop && !this.isExporting) this.close();
    });
  }

  revokeActiveUrl() {
    if (this.activeBlobUrl) {
      try { URL.revokeObjectURL(this.activeBlobUrl); } catch {}
      this.activeBlobUrl = null;
    }
  }

  open(mode = store.activeMode) {
    this.controllers.video?.pause();
    this.revokeActiveUrl();

    if (mode === 'photo') {
      const p = store.getProject('photo');
      if (!p.mediaId) { showToast('Import a photo first'); return; }
      this.titleEl.textContent = 'Export Photo';
      this.renderImagePreExport('photo');
    } else if (mode === 'collage') {
      const p = store.getProject('collage');
      if (!p.cells.some((c) => c.mediaId)) { showToast('Import photos into your collage first'); return; }
      this.titleEl.textContent = 'Export Collage';
      this.renderImagePreExport('collage');
    } else {
      const p = store.getProject('video');
      if (!p.clips.length) { showToast('Add at least one clip to export'); return; }
      this.titleEl.textContent = 'Export Video';
      this.renderVideoPreExport();
    }

    this.backdrop.classList.remove('is-hidden');
  }

  close() {
    if (this.isExporting && this.activeAbort) this.activeAbort();
    this.revokeActiveUrl();
    this.backdrop.classList.add('is-hidden');
    this.bodyEl.innerHTML = '';
  }

  renderImagePreExport(mode) {
    const project = store.getProject(mode);
    const ratio = mode === 'photo' ? project.canvasRatio : project.ratio;
    const dims = getExportDimensions(ratio, '1080p');
    const outW = Math.round(dims.width * 1.4);
    const outH = Math.round(dims.height * 1.4);
    const label = mode === 'photo' ? 'Photo' : (project.collageMode === 'freestyle' ? 'Freestyle Collage' : `${project.layout} Collage`);

    this.bodyEl.innerHTML = `
      <div class="export-summary-box">
        <div><strong>Output:</strong> ${escapeHtml(label)} &middot; ${ratio}</div>
        <div><strong>Resolution:</strong> ${outW} &times; ${outH} px${project.hdEnhance && project.hdEnhance !== 'off' ? ` &middot; ${project.hdEnhance.toUpperCase()} Enhanced` : ''}</div>
      </div>
      <div class="ctrl-row">
        <span class="ctrl-label">Format</span>
        <div class="chip-row">
          <button type="button" class="chip ${this.imageFormat === 'png' ? 'is-active' : ''}" data-img-fmt="png">PNG (Lossless)</button>
          <button type="button" class="chip ${this.imageFormat === 'jpg' ? 'is-active' : ''}" data-img-fmt="jpg">JPG (Compact)</button>
        </div>
      </div>
      <div class="privacy-badge">100% client-side render &middot; Zero uploads &middot; Zero watermarks</div>
      <div class="export-btn-stack">
        <button type="button" class="btn-full is-primary" id="exp-img-run">${icon('export', 'cd-ico cd-ico-sm')} Render &amp; Prepare Image</button>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-img-fmt]').forEach((b) => b.addEventListener('click', () => {
      this.imageFormat = b.dataset.imgFmt;
      this.renderImagePreExport(mode);
    }));

    this.bodyEl.querySelector('#exp-img-run').addEventListener('click', async () => {
      const ctrl = mode === 'photo' ? this.controllers.photo : this.controllers.collage;
      const res = await ctrl.exportImageBlob(this.imageFormat);
      if (!res?.blob) { showToast('Export failed'); return; }
      const filename = `clipdeck-${mode}-${Date.now()}.${res.ext}`;
      this.renderCompletedSheet(res.blob, filename, `${res.width}\u00D7${res.height} ${res.ext.toUpperCase()}`, 'Image');
    });
  }

  renderVideoPreExport() {
    const project = store.getProject('video');
    const resolution = project.resolution || '1080p';
    const compressId = project.compressPreset || 'balanced';
    const dims = getExportDimensions(project.canvasRatio, resolution);
    const duration = getVideoProjectDuration(project);
    const mimePick = pickSupportedVideoMime();
    const estMB = estimateExportMB(duration, compressId, resolution);
    const usedMB = (getVideoProjectMediaBytes(project) / (1024 * 1024)).toFixed(1);
    const recommendCompact = duration > COMPACT_RECOMMEND_SECONDS && compressId !== 'compact';

    this.bodyEl.innerHTML = `
      <div class="export-summary-box">
        <div><strong>Canvas:</strong> ${project.canvasRatio} &middot; ${dims.width}&times;${dims.height} (${resolution})</div>
        <div><strong>Duration:</strong> ${duration.toFixed(1)}s &middot; <strong>Est. Size:</strong> ~${estMB.toFixed(1)} MB</div>
        <div><strong>Format:</strong> ${mimePick ? mimePick.label : 'Unsupported Browser'} &middot; Media: ${usedMB} / 400 MB</div>
      </div>
      ${recommendCompact ? `
        <div class="ctrl-row" style="padding:7px 9px;border-radius:6px;background:#2C2414;border:1px solid var(--warn)">
          <span style="font-size:11px;color:#F8DF9F">Over 2:00 &mdash; Compact (720p) recommended for mobile</span>
          <button type="button" class="chip is-active" id="exp-quick-compact">Use 720p</button>
        </div>` : ''}
      <div class="ctrl-row">
        <span class="ctrl-label">Compress</span>
        <div class="chip-scroll">
          ${COMPRESS_PRESETS.map((cp) => `<button type="button" class="chip ${compressId === cp.id ? 'is-active' : ''}" data-exp-comp="${cp.id}">${cp.label}</button>`).join('')}
        </div>
      </div>
      <div class="ctrl-row">
        <span class="ctrl-label">Resolution</span>
        <div class="chip-row">
          <button type="button" class="chip ${resolution === '720p' ? 'is-active' : ''}" data-exp-res="720p">720p (Fast)</button>
          <button type="button" class="chip ${resolution === '1080p' ? 'is-active' : ''}" data-exp-res="1080p">1080p (HD)</button>
        </div>
      </div>
      <div class="privacy-badge">100% on-device MediaRecorder &middot; Zero uploads &middot; Zero watermarks</div>
      <div class="export-btn-stack">
        <button type="button" class="btn-full is-primary" id="exp-vid-start" ${mimePick ? '' : 'disabled'}>${icon('export', 'cd-ico cd-ico-sm')} Start On-Device Export</button>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-exp-comp]').forEach((b) => b.addEventListener('click', () => {
      const meta = getCompressPreset(b.dataset.expComp);
      store.mutate('video', (p) => { p.compressPreset = b.dataset.expComp; if (meta.defaultRes) p.resolution = meta.defaultRes; });
      this.renderVideoPreExport();
    }));

    this.bodyEl.querySelectorAll('[data-exp-res]').forEach((b) => b.addEventListener('click', () => {
      store.mutate('video', (p) => { p.resolution = b.dataset.expRes; });
      this.renderVideoPreExport();
    }));

    this.bodyEl.querySelector('#exp-quick-compact')?.addEventListener('click', () => {
      store.mutate('video', (p) => { p.compressPreset = 'compact'; p.resolution = '720p'; });
      this.renderVideoPreExport();
    });

    this.bodyEl.querySelector('#exp-vid-start').addEventListener('click', () => this.runVideoExport());
  }

  async runVideoExport() {
    const project = store.getProject('video');
    const resolution = project.resolution || '1080p';
    const compressMeta = getCompressPreset(project.compressPreset || 'balanced');
    const dims = getExportDimensions(project.canvasRatio, resolution);
    const totalDuration = getVideoProjectDuration(project);
    const mimePick = pickSupportedVideoMime();

    if (!mimePick || totalDuration <= 0) { showToast('MediaRecorder export unavailable'); return; }

    this.isExporting = true;
    let cancelled = false;
    let wakeLock = null;
    let audioCtx = null;
    let recorder = null;
    let rafId = null;
    const cleanupNodes = [];
    const activeExportVideos = new Set();

    this.bodyEl.innerHTML = `
      <div class="export-summary-box">
        <div class="ctrl-row">
          <strong>Rendering on device...</strong>
          <span class="ctrl-val" id="exp-pct">0%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" id="exp-fill"></div></div>
        <div class="item-card-sub" id="exp-status">Preparing ${dims.width}&times;${dims.height} (${compressMeta.label} &middot; ${mimePick.label})</div>
      </div>
      <div class="export-btn-stack">
        <button type="button" class="btn-full is-danger" id="exp-cancel-btn">Cancel Export</button>
      </div>
    `;

    const pctEl = this.bodyEl.querySelector('#exp-pct');
    const fillEl = this.bodyEl.querySelector('#exp-fill');
    const statusEl = this.bodyEl.querySelector('#exp-status');
    const cancelBtn = this.bodyEl.querySelector('#exp-cancel-btn');

    const cleanupResources = async () => {
      this.isExporting = false;
      this.activeAbort = null;
      if (rafId) cancelAnimationFrame(rafId);
      for (const node of cleanupNodes) { try { node.stop?.(); } catch {} try { node.disconnect?.(); } catch {} }
      for (const vid of activeExportVideos) { try { vid.pause(); } catch {} }
      if (audioCtx) { try { await audioCtx.close(); } catch {} }
      if (wakeLock) { try { await wakeLock.release(); } catch {} wakeLock = null; }
    };

    const abortExport = () => {
      if (cancelled) return;
      cancelled = true;
      try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch {}
    };
    this.activeAbort = abortExport;
    cancelBtn.addEventListener('click', () => { abortExport(); showToast('Export cancelled'); });

    try {
      if ('wakeLock' in navigator && typeof navigator.wakeLock.request === 'function') {
        try { wakeLock = await navigator.wakeLock.request('screen'); } catch {}
      }

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = dims.width;
      exportCanvas.height = dims.height;
      const ectx = exportCanvas.getContext('2d', { willReadFrequently: true });

      const videoStream = exportCanvas.captureStream(30);
      const combinedTracks = [...videoStream.getVideoTracks()];

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') { try { await audioCtx.resume(); } catch {} }
        const dest = audioCtx.createMediaStreamDestination();
        const masterGain = audioCtx.createGain();
        masterGain.gain.value = 1;
        masterGain.connect(dest);

        const silentOsc = audioCtx.createOscillator();
        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0.00001;
        silentOsc.connect(silentGain);
        silentGain.connect(masterGain);
        silentOsc.start();
        cleanupNodes.push(silentOsc, silentGain, masterGain);

        const baseAudioTime = audioCtx.currentTime + 0.05;

        // 1. Background music tracks (supports 0-200% GainNode volume)
        for (const tr of project.audioTracks || []) {
          if (tr.muted) continue;
          const media = getMedia(tr.mediaId);
          if (!media?.audioBuffer) continue;
          const src = audioCtx.createBufferSource();
          src.buffer = media.audioBuffer;
          const g = audioCtx.createGain();
          g.gain.value = clamp(tr.volume ?? 0.9, 0, 2);
          src.connect(g);
          g.connect(masterGain);
          const startAt = baseAudioTime + (tr.startTime || 0);
          const playDur = Math.max(0.1, Math.min(tr.duration || totalDuration, totalDuration - (tr.startTime || 0)));
          src.start(startAt, 0, playDur);
          cleanupNodes.push(src, g);
        }

        // 2. Main clip video audio (0-200% GainNode volume + speed sync)
        const bounds = getClipTimelineBounds(project.clips);
        for (const b of bounds) {
          if (b.clip.type !== 'video' || b.clip.muted || (b.clip.volume ?? 1) <= 0) continue;
          const media = getMedia(b.clip.mediaId);
          if (!media?.objectUrl) continue;
          try {
            const resp = await fetch(media.objectUrl);
            const decoded = await audioCtx.decodeAudioData(await resp.arrayBuffer());
            const src = audioCtx.createBufferSource();
            src.buffer = decoded;
            src.playbackRate.value = clamp(b.clip.speed || 1, 0.25, 4);
            const g = audioCtx.createGain();
            g.gain.value = clamp(b.clip.volume ?? 1, 0, 2);
            src.connect(g);
            g.connect(masterGain);
            const offset = clamp(b.clip.trimStart || 0, 0, decoded.duration);
            const rawLen = Math.max(0.1, (b.clip.trimEnd || decoded.duration) - offset);
            src.start(baseAudioTime + b.start, offset, rawLen);
            cleanupNodes.push(src, g);
          } catch {}
        }

        // 3. Secondary PIP video audio (0-200% GainNode volume)
        for (const pip of project.pipLayers || []) {
          if (pip.type !== 'video' || pip.muted || (pip.volume ?? 1) <= 0) continue;
          const media = getMedia(pip.mediaId);
          if (!media?.objectUrl) continue;
          try {
            const resp = await fetch(media.objectUrl);
            const decoded = await audioCtx.decodeAudioData(await resp.arrayBuffer());
            const src = audioCtx.createBufferSource();
            src.buffer = decoded;
            const g = audioCtx.createGain();
            g.gain.value = clamp(pip.volume ?? 1, 0, 2);
            src.connect(g);
            g.connect(masterGain);
            const playDur = Math.max(0.1, (pip.endTime || totalDuration) - (pip.startTime || 0));
            src.start(baseAudioTime + (pip.startTime || 0), 0, playDur);
            cleanupNodes.push(src, g);
          } catch {}
        }

        for (const t of dest.stream.getAudioTracks()) combinedTracks.push(t);
      }

      const finalStream = new MediaStream(combinedTracks);
      const chunks = [];
      const resScale = resolution === '720p' && compressMeta.defaultRes === '1080p' ? 0.68 : 1;
      const recOpts = {
        videoBitsPerSecond: Math.round(compressMeta.videoBps * resScale),
        audioBitsPerSecond: compressMeta.audioBps
      };
      if (mimePick.mime) recOpts.mimeType = mimePick.mime;

      recorder = new MediaRecorder(finalStream, recOpts);
      const donePromise = new Promise((resolve, reject) => {
        recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        recorder.onerror = (ev) => reject(ev.error || new Error('MediaRecorder error'));
        recorder.onstop = () => resolve();
      });

      renderVideoFrame(ectx, dims.width, dims.height, project, 0, { isExport: true });
      recorder.start(250);
      const startWall = performance.now();

      await new Promise((resolveLoop) => {
        const step = (now) => {
          if (cancelled) { resolveLoop(); return; }
          const elapsed = (now - startWall) / 1000;
          const clampedT = Math.min(elapsed, totalDuration);

          const info = findClipAtTime(project.clips, clampedT);
          if (info && info.clip.type === 'video') {
            const vid = getMedia(info.clip.mediaId)?.element;
            if (vid) {
              activeExportVideos.add(vid);
              vid.muted = true;
              vid.playbackRate = clamp(info.clip.speed || 1, 0.25, 4);
              if (Math.abs((vid.currentTime || 0) - info.sourceTime) > 0.22) {
                try { vid.currentTime = info.sourceTime; } catch {}
              }
              if (vid.paused) vid.play().catch(() => {});
            }
          }

          for (const pip of project.pipLayers || []) {
            if (pip.type !== 'video') continue;
            const pv = getMedia(pip.mediaId)?.element;
            if (!pv) continue;
            if (clampedT >= pip.startTime && clampedT <= pip.endTime) {
              activeExportVideos.add(pv);
              pv.muted = true;
              const target = clamp(clampedT - pip.startTime, 0, Math.max(0, (pv.duration || 10) - 0.02));
              if (Math.abs((pv.currentTime || 0) - target) > 0.25) { try { pv.currentTime = target; } catch {} }
              if (pv.paused) pv.play().catch(() => {});
            } else if (!pv.paused) {
              pv.pause();
            }
          }

          renderVideoFrame(ectx, dims.width, dims.height, project, clampedT, { isExport: true });

          const pct = Math.min(100, Math.round((clampedT / totalDuration) * 100));
          pctEl.textContent = `${pct}%`;
          fillEl.style.width = `${pct}%`;
          statusEl.textContent = `${clampedT.toFixed(1)}s / ${totalDuration.toFixed(1)}s \u00B7 ${compressMeta.label}`;

          if (elapsed >= totalDuration) { resolveLoop(); return; }
          rafId = requestAnimationFrame(step);
        };
        rafId = requestAnimationFrame(step);
      });

      if (recorder.state !== 'inactive') recorder.stop();
      await donePromise;
      await cleanupResources();

      if (cancelled) { this.renderVideoPreExport(); return; }

      const blob = new Blob(chunks, { type: mimePick.mime || 'video/webm' });
      const filename = `clipdeck-video-${Date.now()}.${mimePick.ext}`;
      this.renderCompletedSheet(blob, filename, `${dims.width}\u00D7${dims.height} \u00B7 ${compressMeta.label} \u00B7 ${mimePick.label}`, 'Video');
    } catch (err) {
      await cleanupResources();
      console.error('[ClipDeck] Export error:', err);
      showToast('Export interrupted — try Compact preset');
      this.renderVideoPreExport();
    }
  }

  renderCompletedSheet(blob, filename, metaLabel, kindLabel) {
    this.revokeActiveUrl();
    const url = URL.createObjectURL(blob);
    this.activeBlobUrl = url;

    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    const canShareFiles = Boolean(navigator.share && navigator.canShare && (() => {
      try { return navigator.canShare({ files: [file] }); } catch { return false; }
    })());

    this.bodyEl.innerHTML = `
      <div class="export-summary-box">
        <div><strong>Ready to Save</strong></div>
        <div>${escapeHtml(filename)}</div>
        <div class="item-card-sub">${escapeHtml(metaLabel)} &middot; ${formatBytes(blob.size)}</div>
      </div>
      <div class="export-btn-stack">
        <a class="btn-full is-primary" id="exp-download-link" href="${url}" download="${escapeHtml(filename)}">
          ${icon('download', 'cd-ico cd-ico-sm')} Download ${kindLabel}
        </a>
        ${canShareFiles ? `
          <button type="button" class="btn-full is-secondary" id="exp-share-btn">
            ${icon('share', 'cd-ico cd-ico-sm')} Share / Save ${kindLabel}
          </button>` : ''}
        <button type="button" class="btn-full is-secondary" id="exp-done-btn">Done &amp; Release Memory</button>
      </div>
    `;

    this.bodyEl.querySelector('#exp-download-link').addEventListener('click', () => showToast(`Downloading ${filename}`));
    this.bodyEl.querySelector('#exp-share-btn')?.addEventListener('click', async () => {
      try { await navigator.share({ files: [file], title: 'ClipDeck Export' }); showToast('Shared successfully'); }
      catch (err) { if (err?.name !== 'AbortError') showToast('Share unavailable — use Download'); }
    });
    this.bodyEl.querySelector('#exp-done-btn').addEventListener('click', () => {
      this.close();
      showToast('Temporary export memory cleared');
    });
  }
}
