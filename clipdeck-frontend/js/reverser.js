// ClipDeck Client-Side Video Clip Reverser
// Decodes frames of a trimmed video clip into an offscreen buffer (with memory safety guard & Cancel support)
// and writes them in reverse order into a temporary Object URL via MediaRecorder.

import { clamp, loadVideoFromUrl, generateVideoThumbnails } from './utils.js';
import { pickSupportedVideoMime } from './exporter.js';

const MAX_REVERSE_SECONDS = 15; // Memory safety guard for mobile RAM
const REVERSE_FPS = 18;
const MAX_DIM = 540;

/**
 * Reverses a video clip client-side with live progress callback and AbortSignal cancel support.
 * Returns { objectUrl, videoEl, duration, thumbs } or throws { cancelled: true } / Error.
 */
export async function reverseVideoClip(sourceVideoEl, trimStart, trimEnd, { onProgress, signal } = {}) {
  if (!sourceVideoEl) throw new Error('Source video not loaded');
  const rawStart = Math.max(0, trimStart || 0);
  const rawEnd = Math.min(sourceVideoEl.duration || trimEnd || 0, trimEnd || sourceVideoEl.duration || 0);
  const clipDur = rawEnd - rawStart;

  if (clipDur <= 0.2) throw new Error('Clip too short to reverse');
  if (clipDur > MAX_REVERSE_SECONDS) {
    throw new Error(`Reverse supports clips up to ${MAX_REVERSE_SECONDS}s for mobile memory safety. Trim or Split first.`);
  }

  const vw = sourceVideoEl.videoWidth || 360;
  const vh = sourceVideoEl.videoHeight || 640;
  const scale = Math.min(1, MAX_DIM / Math.max(vw, vh));
  const outW = Math.max(64, Math.round(vw * scale));
  const outH = Math.max(64, Math.round(vh * scale));

  const totalFrames = clamp(Math.round(clipDur * REVERSE_FPS), 6, MAX_REVERSE_SECONDS * REVERSE_FPS);
  const frames = [];

  // Use dedicated clone video element so main playback element is never disturbed
  const probeVideo = document.createElement('video');
  probeVideo.muted = true;
  probeVideo.playsInline = true;
  probeVideo.crossOrigin = 'anonymous';
  probeVideo.src = sourceVideoEl.src;

  await new Promise((res, rej) => {
    probeVideo.addEventListener('loadeddata', res, { once: true });
    probeVideo.addEventListener('error', () => rej(new Error('Could not decode video for reversal')), { once: true });
    probeVideo.load();
  });

  const capCanvas = document.createElement('canvas');
  capCanvas.width = outW;
  capCanvas.height = outH;
  const capCtx = capCanvas.getContext('2d');

  // Phase 1 (0% -> 55%): Capture frames sequentially
  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) throw Object.assign(new Error('Cancelled'), { cancelled: true });
    const t = clamp(rawStart + (i / Math.max(1, totalFrames - 1)) * clipDur, 0, Math.max(0, (probeVideo.duration || rawEnd) - 0.02));
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const timer = setTimeout(finish, 300);
      probeVideo.addEventListener('seeked', () => { clearTimeout(timer); finish(); }, { once: true });
      try { probeVideo.currentTime = t; } catch { clearTimeout(timer); finish(); }
    });
    capCtx.drawImage(probeVideo, 0, 0, outW, outH);
    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = outW;
    frameCanvas.height = outH;
    frameCanvas.getContext('2d').drawImage(capCanvas, 0, 0);
    frames.push(frameCanvas);
    onProgress?.(Math.round(((i + 1) / totalFrames) * 55), `Capturing frame ${i + 1}/${totalFrames}...`);
  }

  // Phase 2 (55% -> 100%): Play captured frames in reverse order into MediaRecorder
  const mimePick = pickSupportedVideoMime();
  if (!mimePick) throw new Error('MediaRecorder unavailable in this browser');

  const recCanvas = document.createElement('canvas');
  recCanvas.width = outW;
  recCanvas.height = outH;
  const recCtx = recCanvas.getContext('2d');

  const stream = recCanvas.captureStream(REVERSE_FPS);
  const chunks = [];
  const opts = { videoBitsPerSecond: 2_600_000 };
  if (mimePick.mime) opts.mimeType = mimePick.mime;

  const recorder = new MediaRecorder(stream, opts);
  const stopPromise = new Promise((resolve, reject) => {
    recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
    recorder.onerror = (ev) => reject(ev.error || new Error('Recorder error'));
    recorder.onstop = resolve;
  });

  // Draw first reversed frame before starting
  recCtx.drawImage(frames[frames.length - 1], 0, 0);
  recorder.start(150);

  const frameMs = Math.max(30, Math.round(1000 / REVERSE_FPS));
  for (let i = frames.length - 1; i >= 0; i--) {
    if (signal?.aborted) {
      try { if (recorder.state !== 'inactive') recorder.stop(); } catch {}
      throw Object.assign(new Error('Cancelled'), { cancelled: true });
    }
    recCtx.clearRect(0, 0, outW, outH);
    recCtx.drawImage(frames[i], 0, 0);
    const doneIdx = frames.length - i;
    onProgress?.(55 + Math.round((doneIdx / frames.length) * 44), `Encoding reversed clip (${doneIdx}/${frames.length})...`);
    await new Promise((r) => setTimeout(r, frameMs));
  }

  if (recorder.state !== 'inactive') recorder.stop();
  await stopPromise;

  const blob = new Blob(chunks, { type: mimePick.mime || 'video/webm' });
  const objectUrl = URL.createObjectURL(blob);
  const reversedVideo = await loadVideoFromUrl(objectUrl);
  const thumbs = await generateVideoThumbnails(reversedVideo, 4);
  onProgress?.(100, 'Reversed clip ready');

  return {
    objectUrl,
    videoEl: reversedVideo,
    duration: Number.isFinite(reversedVideo.duration) && reversedVideo.duration > 0 ? reversedVideo.duration : clipDur,
    thumbs
  };
}
