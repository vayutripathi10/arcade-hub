// ClipDeck shared utilities — pure client-side helpers

let _idCounter = 1;
export function uid(prefix = 'cd') {
  return `${prefix}_${Date.now().toString(36)}_${(_idCounter++).toString(36)}`;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function formatTime(seconds) {
  const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseRatio(ratioStr) {
  const [w, h] = String(ratioStr || '9:16').split(':').map(Number);
  return { w: w || 9, h: h || 16, aspect: (w || 9) / (h || 16) };
}

export function getExportDimensions(ratioStr, resolution = '1080p') {
  const base = resolution === '720p' ? 720 : 1080;
  switch (ratioStr) {
    case '16:9': return { width: Math.round((base * 16) / 9), height: base };
    case '4:5': return { width: base, height: Math.round((base * 5) / 4) };
    case '1:1': return { width: base, height: base };
    case '9:16':
    default: return { width: base, height: Math.round((base * 16) / 9) };
  }
}

export function getPreviewDimensions(ratioStr) {
  switch (ratioStr) {
    case '16:9': return { width: 800, height: 450 };
    case '4:5': return { width: 540, height: 675 };
    case '1:1': return { width: 600, height: 600 };
    case '9:16':
    default: return { width: 450, height: 800 };
  }
}

export function fitFrameToStage(frameEl, stageEl, ratioStr) {
  if (!frameEl || !stageEl) return;
  const rect = stageEl.getBoundingClientRect();
  const availW = Math.max(120, rect.width - 14);
  const availH = Math.max(120, rect.height - 14);
  const { aspect } = parseRatio(ratioStr);
  let w = availW;
  let h = w / aspect;
  if (h > availH) {
    h = availH;
    w = h * aspect;
  }
  frameEl.style.width = `${Math.floor(w)}px`;
  frameEl.style.height = `${Math.floor(h)}px`;
}

export const BG_SWATCHES = ['#0F0F12', '#18181D', '#FFFFFF', '#E8E4DC', '#1E2538', '#2A1D24', '#162823', '#2E2318'];

export const BG_GRADIENTS = [
  ['#1E2538', '#0F0F12'],
  ['#2E1F33', '#121218'],
  ['#162C2B', '#0F1418'],
  ['#33241A', '#121010'],
  ['#2A344B', '#171C28']
];

export const BLUR_LEVELS = [
  { id: 0, label: 'Off', px: 0 },
  { id: 1, label: 'Light', px: 10 },
  { id: 2, label: 'Medium', px: 22 },
  { id: 3, label: 'Heavy', px: 38 }
];

export const CROP_RATIOS = [
  { id: 'free', label: 'Free', aspect: null },
  { id: '9:16', label: '9:16', aspect: 9 / 16 },
  { id: '4:5', label: '4:5', aspect: 4 / 5 },
  { id: '1:1', label: '1:1', aspect: 1 },
  { id: '16:9', label: '16:9', aspect: 16 / 9 }
];

export const COMPRESS_PRESETS = [
  { id: 'high', label: 'High', desc: 'Crisp HD · Higher bitrate', videoBps: 6_500_000, audioBps: 192_000, defaultRes: '1080p' },
  { id: 'balanced', label: 'Balanced', desc: 'Great quality · Moderate size', videoBps: 3_200_000, audioBps: 128_000, defaultRes: '1080p' },
  { id: 'compact', label: 'Compact / Small File', desc: 'Fast share · Smallest MB', videoBps: 1_150_000, audioBps: 96_000, defaultRes: '720p' }
];

export function getCompressPreset(id) {
  return COMPRESS_PRESETS.find((c) => c.id === id) || COMPRESS_PRESETS[1];
}

export function estimateExportMB(durationSec, presetId = 'balanced', resolution = '1080p') {
  const preset = getCompressPreset(presetId);
  const resScale = resolution === '720p' && preset.defaultRes === '1080p' ? 0.68 : 1;
  const totalBps = preset.videoBps * resScale + preset.audioBps;
  const bytes = (totalBps / 8) * Math.max(0.5, durationSec || 0);
  return Math.max(0.1, bytes / (1024 * 1024));
}

export const CANVAS_EFFECTS = [
  { id: 'none', label: 'None' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'blur', label: 'Soft Blur' },
  { id: 'mosaic', label: 'Mosaic' }
];

export const TEXT_FONTS = [
  { id: 'system', label: 'Sans', css: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  { id: 'serif', label: 'Serif', css: 'Georgia, "Times New Roman", serif' },
  { id: 'mono', label: 'Mono', css: 'ui-monospace, Menlo, Consolas, monospace' },
  { id: 'display', label: 'Bold', css: 'Impact, "Arial Black", sans-serif' }
];

export const TEXT_ANIMATIONS = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide Up' },
  { id: 'pop', label: 'Pop' }
];

export const VECTOR_SHAPES = [
  { id: 'shape-arrow', label: 'Arrow', draw: (ctx, s, color) => {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.42, 0); ctx.lineTo(s * 0.35, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.14, -s * 0.24); ctx.lineTo(s * 0.42, 0); ctx.lineTo(s * 0.14, s * 0.24); ctx.stroke();
  }},
  { id: 'shape-circle', label: 'Ring', draw: (ctx, s, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = s * 0.09;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2); ctx.stroke();
  }},
  { id: 'shape-frame', label: 'Box', draw: (ctx, s, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = s * 0.08;
    ctx.strokeRect(-s * 0.42, -s * 0.3, s * 0.84, s * 0.6);
  }},
  { id: 'shape-star', label: 'Star', draw: (ctx, s, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? s * 0.44 : s * 0.19;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  }},
  { id: 'shape-badge', label: 'Tag', draw: (ctx, s, color) => {
    ctx.fillStyle = color;
    const w = s * 0.88, h = s * 0.42, r = h * 0.45;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, r);
    ctx.fill();
  }},
  { id: 'shape-check', label: 'Check', draw: (ctx, s, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = s * 0.11; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.34, 0); ctx.lineTo(-s * 0.08, s * 0.26); ctx.lineTo(s * 0.38, -s * 0.26); ctx.stroke();
  }}
];

export const EMOJI_STICKERS = ['🔥', '✨', '🎬', '🎵', '❤️', '⭐', '📍', '⚡', '🎯', '🚀', '💡', '📷'];

export function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file'));
    img.src = url;
  });
}

export function loadVideoFromUrl(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    let settled = false;

    const done = () => { if (!settled) { settled = true; resolve(video); } };
    const fail = () => { if (!settled) { settled = true; reject(new Error('Could not load video file')); } };

    video.addEventListener('loadeddata', done, { once: true });
    video.addEventListener('loadedmetadata', () => { if (video.readyState >= 2) done(); }, { once: true });
    video.addEventListener('error', fail, { once: true });
    video.src = url;
    video.load();
  });
}

export function generateImageThumbnail(img, maxW = 96, maxH = 64) {
  const c = document.createElement('canvas');
  const scale = Math.min(maxW / (img.naturalWidth || 100), maxH / (img.naturalHeight || 100), 1);
  c.width = Math.max(24, Math.round((img.naturalWidth || 100) * scale));
  c.height = Math.max(24, Math.round((img.naturalHeight || 100) * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.65);
}

export async function generateVideoThumbnails(videoEl, count = 4) {
  const thumbs = [];
  const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 1;
  const c = document.createElement('canvas');
  const vw = videoEl.videoWidth || 320;
  const vh = videoEl.videoHeight || 180;
  const scale = Math.min(96 / vw, 64 / vh, 1);
  c.width = Math.max(32, Math.round(vw * scale));
  c.height = Math.max(24, Math.round(vh * scale));
  const ctx = c.getContext('2d');

  for (let i = 0; i < count; i++) {
    const targetTime = Math.min(dur - 0.05, Math.max(0, (dur * (i + 0.5)) / count));
    try {
      await new Promise((res) => {
        let done = false;
        const finish = () => { if (!done) { done = true; res(); } };
        const timer = setTimeout(finish, 350);
        videoEl.addEventListener('seeked', () => { clearTimeout(timer); finish(); }, { once: true });
        videoEl.currentTime = targetTime;
      });
      ctx.drawImage(videoEl, 0, 0, c.width, c.height);
      thumbs.push(c.toDataURL('image/jpeg', 0.6));
    } catch {}
  }
  try { videoEl.currentTime = 0; } catch {}
  return thumbs;
}

export async function decodeAudioFile(file, bars = 72) {
  const objectUrl = URL.createObjectURL(file);
  let duration = 10;
  let peaks = null;
  let audioBuffer = null;

  try {
    const arrayBuf = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
        duration = Math.max(0.5, audioBuffer.duration);
        const data = audioBuffer.getChannelData(0);
        const step = Math.max(1, Math.floor(data.length / bars));
        peaks = [];
        for (let i = 0; i < bars; i++) {
          let maxVal = 0;
          const start = i * step;
          const end = Math.min(data.length, start + step);
          for (let j = start; j < end; j += Math.max(1, Math.floor(step / 24))) {
            const v = Math.abs(data[j]);
            if (v > maxVal) maxVal = v;
          }
          peaks.push(clamp(maxVal, 0.08, 1));
        }
      } finally {
        ctx.close().catch(() => {});
      }
    }
  } catch {
    try {
      duration = await new Promise((resolve) => {
        const audio = new Audio();
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) ? Math.max(0.5, audio.duration) : 10);
        audio.onerror = () => resolve(10);
        audio.src = objectUrl;
      });
    } catch {}
  }

  if (!peaks) {
    peaks = Array.from({ length: bars }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.17)));
  }

  return { objectUrl, duration, peaks, audioBuffer };
}

let toastTimer = null;
export function showToast(message, durationMs = 2200) {
  const el = document.getElementById('cd-toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, durationMs);
}
