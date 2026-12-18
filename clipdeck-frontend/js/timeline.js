// ClipDeck v2 Horizontal Timeline Controller
// Fixed center playhead, clip thumbnails, draggable L/R trim handles (300s cap enforced),
// pinch & button zoom, PIP + overlay bars, audio waveform, and focus-safe auto-scroll pause while editing text.

import {
  MAX_VIDEO_DURATION,
  getClipTimelineBounds,
  getMedia,
  getRemainingVideoDuration,
  getVideoProjectDuration,
  store
} from './state.js';
import { clamp, escapeHtml, formatTime } from './utils.js';
import { icon } from './icons.js';
import { textDock } from './text-dock.js';

export class TimelineController {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.viewportEl = document.getElementById('ve-timeline-viewport');
    this.innerEl = document.getElementById('ve-timeline-inner');
    this.rulerEl = document.getElementById('ve-timeline-ruler');
    this.trackVideoEl = document.getElementById('ve-track-video');
    this.trackOverlaysEl = document.getElementById('ve-track-overlays');
    this.trackAudioEl = document.getElementById('ve-track-audio');

    this.pxPerSec = 56;
    this.minPxPerSec = 18;
    this.maxPxPerSec = 160;
    this.userInteracting = false;
    this.userInteractTimer = null;
    this.expectedScrollLeft = 0;
    this.pinchStartDist = null;
    this.pinchStartPx = this.pxPerSec;
    this.trimState = null;

    this.bindEvents();
  }

  getLeadPad() {
    const vw = this.viewportEl?.clientWidth || 390;
    return Math.floor(vw / 2);
  }

  isUserEditingText() {
    if (textDock.isFocused()) return true;
    const ae = document.activeElement;
    return Boolean(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable));
  }

  bindEvents() {
    if (!this.viewportEl) return;

    const markUserInteract = (holdMs = 500) => {
      this.userInteracting = true;
      clearTimeout(this.userInteractTimer);
      if (holdMs > 0) {
        this.userInteractTimer = setTimeout(() => { this.userInteracting = false; }, holdMs);
      }
    };

    // Only real user pointer/touch/wheel input may scrub & pause playback; programmatic scrollToTime NEVER pauses!
    let mouseDrag = null;
    this.viewportEl.addEventListener('pointerdown', (e) => {
      markUserInteract(0);
      if (e.pointerType === 'mouse' && !e.target.closest('.tl-trim-handle')) {
        mouseDrag = { startX: e.clientX, startScroll: this.viewportEl.scrollLeft, moved: false };
      }
    }, { passive: true });
    this.viewportEl.addEventListener('pointermove', (e) => {
      if (!mouseDrag) return;
      const dx = e.clientX - mouseDrag.startX;
      if (Math.abs(dx) > 3) {
        mouseDrag.moved = true;
        this.viewportEl.scrollLeft = Math.max(0, mouseDrag.startScroll - dx);
      }
    }, { passive: true });
    this.viewportEl.addEventListener('pointerup', () => { mouseDrag = null; markUserInteract(450); }, { passive: true });
    this.viewportEl.addEventListener('pointercancel', () => { mouseDrag = null; markUserInteract(300); }, { passive: true });
    this.viewportEl.addEventListener('wheel', () => markUserInteract(400), { passive: true });

    this.viewportEl.addEventListener('scroll', () => {
      if (this.trimState) return;
      if (!this.userInteracting) return;
      const curLeft = this.viewportEl.scrollLeft;
      if (Math.abs(curLeft - this.expectedScrollLeft) <= 2) return;
      markUserInteract(350);
      const project = store.getProject('video');
      const total = getVideoProjectDuration(project);
      if (total <= 0) return;
      const t = clamp(curLeft / this.pxPerSec, 0, total);
      this.callbacks.onSeek(t, { fromScroll: true });
    }, { passive: true });

    this.viewportEl.addEventListener('touchstart', (e) => {
      markUserInteract(0);
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        this.pinchStartDist = Math.hypot(dx, dy);
        this.pinchStartPx = this.pxPerSec;
      }
    }, { passive: true });

    this.viewportEl.addEventListener('touchmove', (e) => {
      markUserInteract(0);
      if (e.touches.length === 2 && this.pinchStartDist) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        this.setZoom(this.pinchStartPx * (dist / Math.max(10, this.pinchStartDist)));
      }
    }, { passive: true });

    this.viewportEl.addEventListener('touchend', () => {
      this.pinchStartDist = null;
      markUserInteract(450);
    }, { passive: true });

    this.viewportEl.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        this.setZoom(this.pxPerSec * (e.deltaY < 0 ? 1.15 : 0.87));
      }
    }, { passive: false });
  }

  setZoom(nextPxPerSec) {
    const clamped = clamp(Math.round(nextPxPerSec), this.minPxPerSec, this.maxPxPerSec);
    if (clamped === this.pxPerSec) return;
    const currentT = this.callbacks.getCurrentTime ? this.callbacks.getCurrentTime() : 0;
    this.pxPerSec = clamped;
    this.render(currentT, this.callbacks.getSelection?.() || {});
    this.scrollToTime(currentT);
  }

  zoomIn() { this.setZoom(this.pxPerSec * 1.25); }
  zoomOut() { this.setZoom(this.pxPerSec * 0.8); }

  scrollToTime(timeSec) {
    // Pause timeline auto-scroll while user is typing in a text input or manually scrubbing
    if (!this.viewportEl || this.isUserEditingText() || this.userInteracting) return;
    const targetLeft = Math.max(0, Math.round(timeSec * this.pxPerSec));
    if (Math.abs(this.viewportEl.scrollLeft - targetLeft) < 2) return;
    this.expectedScrollLeft = targetLeft;
    this.viewportEl.scrollLeft = targetLeft;
  }

  updateTextOverlayLabel(layerId, nextText) {
    const el = this.trackOverlaysEl?.querySelector(`[data-ov-id="${layerId}"]`);
    if (el) el.textContent = `T: ${nextText || 'Text'}`;
  }

  render(currentTime = 0, selection = {}) {
    const project = store.getProject('video');
    const bounds = getClipTimelineBounds(project.clips);
    const totalDur = getVideoProjectDuration(project);
    const pad = this.getLeadPad();
    const contentWidth = Math.max(120, Math.ceil((Math.max(totalDur, 5) + 2) * this.pxPerSec));
    this.innerEl.style.width = `${contentWidth + pad * 2}px`;

    this.renderRuler(Math.max(totalDur + 2, 8), pad);
    this.renderVideoTrack(bounds, pad, selection.clipId);
    this.renderOverlayTrack(project, pad, selection);
    this.renderAudioTrack(project, pad, selection.audioId);
  }

  renderRuler(maxSec, pad) {
    const step = this.pxPerSec >= 80 ? 0.5 : this.pxPerSec >= 40 ? 1 : this.pxPerSec >= 24 ? 2 : 5;
    let html = '';
    for (let s = 0; s <= maxSec; s += step) {
      const left = Math.round(pad + s * this.pxPerSec);
      const isMajor = Math.abs(s - Math.round(s)) < 0.001 && (step >= 1 ? Math.round(s) % (step * 2) === 0 : Math.round(s) % 1 === 0);
      html += `<span class="ruler-tick ${isMajor ? 'is-major' : ''}" style="left:${left}px"></span>`;
      if (isMajor) {
        html += `<span class="ruler-label" style="left:${left}px">${formatTime(s).slice(0, 5)}</span>`;
      }
    }
    this.rulerEl.innerHTML = html;
  }

  renderVideoTrack(bounds, pad, selectedClipId) {
    this.trackVideoEl.innerHTML = '';

    for (const b of bounds) {
      const { clip, start, duration } = b;
      const left = Math.round(pad + start * this.pxPerSec);
      const width = Math.max(30, Math.round(duration * this.pxPerSec));
      const isSelected = clip.id === selectedClipId;

      const el = document.createElement('div');
      el.className = `tl-clip ${isSelected ? 'is-selected' : ''}`;
      el.style.left = `${left}px`;
      el.style.width = `${width}px`;
      el.dataset.clipId = clip.id;

      const media = clip.mediaId ? getMedia(clip.mediaId) : null;
      if (clip.type === 'blank') {
        el.innerHTML = `<div class="tl-clip-blank" style="background:${escapeHtml(clip.color || '#1F2430')}">Blank</div>`;
      } else if (media?.thumbs?.length) {
        // Tile thumbnails cleanly across the entire clip width even on long 5-minute clips
        const repeatCount = Math.max(1, Math.min(180, Math.ceil(width / 46)));
        let imgs = '';
        for (let i = 0; i < repeatCount; i++) {
          imgs += `<img src="${media.thumbs[i % media.thumbs.length]}" alt="" draggable="false">`;
        }
        el.innerHTML = `<div class="tl-clip-thumbs">${imgs}</div>`;
      } else {
        el.innerHTML = `<div class="tl-clip-blank">${escapeHtml(clip.name || 'Clip')}</div>`;
      }

      const meta = document.createElement('div');
      meta.className = 'tl-clip-meta';
      const speedBadge = clip.speed !== 1 ? ` ${clip.speed}x` : '';
      const revBadge = clip.reversed ? ' REV' : '';
      const muteBadge = clip.muted ? ' M' : '';
      meta.innerHTML = `<span class="tl-chip">${duration.toFixed(1)}s${speedBadge}${revBadge}${muteBadge}</span>`;
      el.appendChild(meta);

      if (isSelected) {
        const leftHandle = document.createElement('div');
        leftHandle.className = 'tl-trim-handle is-left';
        leftHandle.title = 'Drag to trim start';
        this.attachTrimHandle(leftHandle, clip.id, 'left');

        const rightHandle = document.createElement('div');
        rightHandle.className = 'tl-trim-handle is-right';
        rightHandle.title = 'Drag to trim end';
        this.attachTrimHandle(rightHandle, clip.id, 'right');

        el.appendChild(leftHandle);
        el.appendChild(rightHandle);
      }

      el.addEventListener('click', (e) => {
        if (e.target.closest('.tl-trim-handle')) return;
        this.callbacks.onSelectClip(clip.id);
      });

      this.trackVideoEl.appendChild(el);
    }

    const endSec = bounds.length ? bounds[bounds.length - 1].end : 0;
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'tl-add-btn';
    addBtn.style.left = `${Math.round(pad + endSec * this.pxPerSec + 8)}px`;
    addBtn.title = 'Add Video or Photo Clip';
    addBtn.innerHTML = icon('plus', 'cd-ico cd-ico-sm');
    addBtn.addEventListener('click', () => this.callbacks.onAddClip());
    this.trackVideoEl.appendChild(addBtn);
  }

  attachTrimHandle(handleEl, clipId, side) {
    handleEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      handleEl.setPointerCapture(e.pointerId);
      const project = store.getProject('video');
      const clip = project.clips.find((c) => c.id === clipId);
      if (!clip) return;

      store.snapshot('video');
      this.trimState = {
        clipId,
        side,
        startX: e.clientX,
        origTrimStart: clip.trimStart,
        origTrimEnd: clip.trimEnd,
        sourceDuration: clip.sourceDuration,
        speed: clip.speed || 1,
        type: clip.type,
        notifiedCap: false
      };
    });

    handleEl.addEventListener('pointermove', (e) => {
      if (!this.trimState || this.trimState.clipId !== clipId || this.trimState.side !== side) return;
      e.stopPropagation();
      const dx = e.clientX - this.trimState.startX;
      const deltaSourceSec = (dx / this.pxPerSec) * this.trimState.speed;

      store.mutate('video', (proj) => {
        const clip = proj.clips.find((c) => c.id === clipId);
        if (!clip) return;
        const remaining = getRemainingVideoDuration(proj, clip.id);
        const maxSourceSpan = remaining * (clip.speed || 1);

        if (side === 'left') {
          const maxStart = clip.trimEnd - 0.3 * clip.speed;
          const minStart = Math.max(0, clip.trimEnd - maxSourceSpan);
          clip.trimStart = clamp(Number((this.trimState.origTrimStart + deltaSourceSec).toFixed(2)), minStart, Math.max(0, maxStart));
        } else {
          const rawMaxEnd = clip.type === 'video' ? this.trimState.sourceDuration : MAX_VIDEO_DURATION;
          const capMaxEnd = Math.min(rawMaxEnd, clip.trimStart + maxSourceSpan);
          const minEnd = clip.trimStart + 0.3 * clip.speed;
          const desired = Number((this.trimState.origTrimEnd + deltaSourceSec).toFixed(2));
          if (desired > capMaxEnd + 0.05 && capMaxEnd < rawMaxEnd && !this.trimState.notifiedCap) {
            this.trimState.notifiedCap = true;
            this.callbacks.onLimitHit?.();
          }
          const nextEnd = clamp(desired, minEnd, Math.max(minEnd, capMaxEnd));
          clip.trimEnd = nextEnd;
          if (clip.type !== 'video' && nextEnd > clip.sourceDuration) {
            clip.sourceDuration = nextEnd;
          }
        }
      }, { recordHistory: false, reason: 'trim' });
    });

    const endTrim = (e) => {
      if (!this.trimState || this.trimState.clipId !== clipId) return;
      try { handleEl.releasePointerCapture(e.pointerId); } catch {}
      this.trimState = null;
      this.callbacks.onTrimEnd?.();
    };
    handleEl.addEventListener('pointerup', endTrim);
    handleEl.addEventListener('pointercancel', endTrim);
  }

  renderOverlayTrack(project, pad, selection) {
    this.trackOverlaysEl.innerHTML = '';
    const items = [
      ...(project.pipLayers || []).map((p, i) => ({ kind: 'pip', id: p.id, label: `PIP #${i + 1}`, start: p.startTime, end: p.endTime })),
      ...(project.textLayers || []).map((t) => ({ kind: 'text', id: t.id, label: `T: ${t.text || 'Text'}`, start: t.startTime, end: t.endTime })),
      ...(project.stickerLayers || []).map((s) => ({ kind: 'sticker', id: s.id, label: s.kind === 'emoji' ? s.value : 'Sticker', start: s.startTime, end: s.endTime })),
      ...(project.markRegions || []).map((m, i) => ({ kind: 'mark', id: m.id, label: `Mark #${i + 1}`, start: m.startTime, end: m.endTime }))
    ];

    for (const item of items) {
      const left = Math.round(pad + (item.start || 0) * this.pxPerSec);
      const width = Math.max(28, Math.round(Math.max(0.4, (item.end || 2) - (item.start || 0)) * this.pxPerSec));
      const isSelected = selection.overlayId === item.id || selection.markId === item.id || selection.pipId === item.id;
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = `tl-overlay-bar is-${item.kind} ${isSelected ? 'is-selected' : ''}`;
      bar.dataset.ovId = item.id;
      bar.style.left = `${left}px`;
      bar.style.width = `${width}px`;
      bar.textContent = item.label;
      bar.addEventListener('click', () => this.callbacks.onSelectOverlay(item.kind, item.id));
      this.trackOverlaysEl.appendChild(bar);
    }
  }

  renderAudioTrack(project, pad, selectedAudioId) {
    this.trackAudioEl.innerHTML = '';
    for (const track of project.audioTracks || []) {
      const left = Math.round(pad + (track.startTime || 0) * this.pxPerSec);
      const width = Math.max(44, Math.round(Math.max(0.5, track.duration || 4) * this.pxPerSec));
      const isSelected = track.id === selectedAudioId;

      const bar = document.createElement('div');
      bar.className = `tl-audio-bar ${isSelected ? 'is-selected' : ''}`;
      bar.style.left = `${left}px`;
      bar.style.width = `${width}px`;

      const wave = document.createElement('canvas');
      wave.className = 'tl-audio-wave';
      wave.width = Math.min(800, Math.max(60, width));
      wave.height = 28;
      this.drawWaveform(wave, track.mediaId, track.muted);
      bar.appendChild(wave);

      const lbl = document.createElement('span');
      lbl.className = 'tl-audio-label';
      lbl.textContent = `${track.muted ? '[Muted] ' : ''}${track.name || 'Audio'} (${Math.round((track.volume ?? 1) * 100)}%)`;
      bar.appendChild(lbl);

      bar.addEventListener('click', () => this.callbacks.onSelectAudio(track.id));
      this.trackAudioEl.appendChild(bar);
    }
  }

  drawWaveform(canvas, mediaId, muted) {
    const ctx = canvas.getContext('2d');
    const media = getMedia(mediaId);
    const peaks = media?.peaks || [0.3, 0.7, 0.5, 0.9, 0.4, 0.8, 0.6];
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = muted ? '#5C6675' : '#4F8CFF';
    const barW = Math.max(2, w / peaks.length - 1);
    for (let i = 0; i < peaks.length; i++) {
      const bh = Math.max(3, Math.max(0.12, peaks[i]) * (h - 6));
      ctx.fillRect((i / peaks.length) * w, (h - bh) / 2, barW, bh);
    }
  }
}
