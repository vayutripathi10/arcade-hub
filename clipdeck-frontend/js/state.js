// ClipDeck v2 Non-Destructive JSON State + Media Registry + 30-Step Undo/Redo
// 3 Modes: 'video' (Video Maker, max 300s), 'photo' (Photo Editor), 'collage' (Grid + Freestyle Collage)

import { uid } from './utils.js';
import { createDefaultAdjust } from './filters.js';

export const MAX_VIDEO_DURATION = 300;              // Hard 5:00 (300s) maximum timeline duration
export const MAX_VIDEO_FILE_BYTES = 250 * 1024 * 1024;   // 250 MB hard cap per file
export const SOFT_WARN_FILE_BYTES = 150 * 1024 * 1024;   // 150 MB soft advisory
export const MAX_PROJECT_MEDIA_BYTES = 400 * 1024 * 1024; // 400 MB total project media cap
export const MAX_VIDEO_CLIPS = 20;                       // Max clips on timeline
export const COMPACT_RECOMMEND_SECONDS = 120;            // Recommend Compact 720p above 2:00
const MAX_HISTORY = 30;

export { createDefaultAdjust };

// Holds decoded HTMLImageElement / HTMLVideoElement / AudioBuffer / ObjectURLs outside JSON snapshots
export const mediaRegistry = new Map();

export function registerMedia(entry) {
  const id = entry.id || uid('med');
  const record = { ...entry, id };
  mediaRegistry.set(id, record);
  return record;
}

export function getMedia(id) {
  return mediaRegistry.get(id) || null;
}

export function createDefaultCrop() {
  return { x: 0, y: 0, w: 1, h: 1, ratio: 'free' };
}

export function createVideoProject() {
  return {
    canvasRatio: '9:16',          // "9:16" | "4:5" | "16:9" | "1:1"
    backgroundMode: 'blur',       // "blur" | "color" | "gradient"
    backgroundBlur: 2,            // 0 (off) | 1 (light) | 2 (medium) | 3 (heavy)
    backgroundColor: '#14141A',
    backgroundGradient: ['#1E2538', '#0F0F12'],
    resolution: '1080p',          // "720p" | "1080p"
    compressPreset: 'balanced',   // "high" | "balanced" | "compact"
    hdEnhance: 'off',             // "off" | "hd" | "ultra"
    previewSpeed: 1,              // 0.5 | 1 | 1.5 | 2
    clips: [],
    pipLayers: [],                // [{ id, type, mediaId, name, startTime, endTime, x, y, scale, opacity, radius, volume, muted }]
    audioTracks: [],
    textLayers: [],
    stickerLayers: [],
    markRegions: []
  };
}

export function createPhotoProject() {
  return {
    mediaId: null,
    canvasRatio: '4:5',           // "9:16" | "4:5" | "1:1" | "16:9"
    backgroundMode: 'blur',       // "blur" | "color" | "gradient"
    backgroundBlur: 2,
    backgroundColor: '#0F0F12',
    backgroundGradient: ['#1E2538', '#0F0F12'],
    fitMode: 'contain',           // "contain" | "cover"
    rotation: 0,
    flipH: false,
    crop: createDefaultCrop(),
    filter: 'original',
    adjust: createDefaultAdjust(),
    hdEnhance: 'off',             // "off" | "hd" | "ultra"
    markRegions: [],
    textLayers: [],
    stickerLayers: []
  };
}

export function createCollageProject() {
  return {
    collageMode: 'grid',          // "grid" | "freestyle"
    ratio: '1:1',                 // "9:16" | "4:5" | "1:1" | "16:9"
    layout: '4-grid',             // "2-vert" | "2-horiz" | "3-grid" | "4-grid" | "6-grid" | "9-grid"
    margin: 12,
    gap: 8,
    radius: 10,
    bgMode: 'color',              // "color" | "blur" | "gradient"
    bgBlur: 2,
    bgColor: '#0F0F12',
    bgGradient: ['#1E2538', '#0F0F12'],
    filter: 'original',
    adjust: createDefaultAdjust(),
    hdEnhance: 'off',             // "off" | "hd" | "ultra"
    cells: [],                    // [{ id, mediaId, panX, panY, zoom, rotation, filter, x, y, scale, freeRot, zIndex, borderWidth, borderColor, shadow }]
    markRegions: [],
    textLayers: [],
    stickerLayers: []
  };
}

export function createClipItem({ type, mediaId = null, name, sourceDuration, color = '#1F2430' }) {
  const dur = Math.max(0.5, sourceDuration || 3);
  return {
    id: uid('clip'),
    type, // 'video' | 'photo' | 'blank'
    mediaId,
    originalMediaId: mediaId,
    reversed: false,
    name: name || (type === 'blank' ? 'Blank' : 'Clip'),
    color,
    sourceDuration: dur,
    trimStart: 0,
    trimEnd: dur,
    speed: 1,
    volume: 1,        // 0 to 2 (0% - 200%)
    muted: false,
    rotation: 0,
    flipH: false,
    flipV: false,
    fitMode: 'contain',
    crop: createDefaultCrop(),
    fadeIn: false,
    fadeOut: false,
    grade: 'original',
    effect: 'none',
    adjust: createDefaultAdjust()
  };
}

export function getClipEffectiveDuration(clip) {
  const raw = Math.max(0.2, (clip.trimEnd ?? clip.sourceDuration) - (clip.trimStart ?? 0));
  const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
  return raw / speed;
}

export function getClipTimelineBounds(clips) {
  let cursor = 0;
  return (clips || []).map((clip, index) => {
    const duration = getClipEffectiveDuration(clip);
    const start = cursor;
    const end = cursor + duration;
    cursor = end;
    return { clip, index, start, end, duration };
  });
}

export function getVideoProjectDuration(project) {
  const bounds = getClipTimelineBounds(project?.clips || []);
  return bounds.length ? bounds[bounds.length - 1].end : 0;
}

export function getRemainingVideoDuration(project, excludeClipId = null) {
  const clips = excludeClipId
    ? (project?.clips || []).filter((c) => c.id !== excludeClipId)
    : (project?.clips || []);
  const used = clips.reduce((sum, c) => sum + getClipEffectiveDuration(c), 0);
  return Math.max(0, MAX_VIDEO_DURATION - used);
}

export function getVideoProjectMediaBytes(project) {
  const seen = new Set();
  let total = 0;
  const addId = (id) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const m = mediaRegistry.get(id);
    if (m?.fileSize) total += m.fileSize;
  };
  for (const c of project?.clips || []) addId(c.mediaId);
  for (const p of project?.pipLayers || []) addId(p.mediaId);
  for (const a of project?.audioTracks || []) addId(a.mediaId);
  return total;
}

export function findClipAtTime(clips, time) {
  const bounds = getClipTimelineBounds(clips);
  if (!bounds.length) return null;
  for (let i = 0; i < bounds.length; i++) {
    const b = bounds[i];
    if (time >= b.start && (time < b.end || i === bounds.length - 1)) {
      const localTimelineTime = Math.max(0, Math.min(b.duration, time - b.start));
      const sourceTime = (b.clip.trimStart || 0) + localTimelineTime * (b.clip.speed || 1);
      return { ...b, localTime: localTimelineTime, sourceTime };
    }
  }
  return bounds[bounds.length - 1];
}

// Central Application Store with 30-step Undo/Redo per mode
class ClipDeckStore {
  constructor() {
    this.activeScreen = 'home'; // 'home' | 'video' | 'photo' | 'collage'
    this.activeMode = 'video';  // 'video' | 'photo' | 'collage'
    this.projects = {
      video: createVideoProject(),
      photo: createPhotoProject(),
      collage: createCollageProject()
    };
    this.history = {
      video: { undo: [], redo: [] },
      photo: { undo: [], redo: [] },
      collage: { undo: [], redo: [] }
    };
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(reason = 'update', mode = this.activeMode) {
    for (const fn of this.listeners) {
      try { fn(reason, mode); } catch (err) { console.error('[ClipDeck] Store listener error:', err); }
    }
  }

  getProject(mode = this.activeMode) {
    return this.projects[mode];
  }

  snapshot(mode = this.activeMode) {
    const stack = this.history[mode];
    if (!stack) return;
    const serialized = JSON.stringify(this.projects[mode]);
    if (stack.undo.length && stack.undo[stack.undo.length - 1] === serialized) return;
    stack.undo.push(serialized);
    if (stack.undo.length > MAX_HISTORY) stack.undo.shift();
    stack.redo.length = 0;
    this.notify('history', mode);
  }

  mutate(mode, mutator, { recordHistory = true, reason = 'mutate' } = {}) {
    if (recordHistory) this.snapshot(mode);
    mutator(this.projects[mode]);
    this.notify(reason, mode);
  }

  canUndo(mode = this.activeMode) {
    return Boolean(this.history[mode]?.undo.length);
  }

  canRedo(mode = this.activeMode) {
    return Boolean(this.history[mode]?.redo.length);
  }

  undo(mode = this.activeMode) {
    const stack = this.history[mode];
    if (!stack || !stack.undo.length) return false;
    stack.redo.push(JSON.stringify(this.projects[mode]));
    if (stack.redo.length > MAX_HISTORY) stack.redo.shift();
    this.projects[mode] = JSON.parse(stack.undo.pop());
    this.notify('undo', mode);
    return true;
  }

  redo(mode = this.activeMode) {
    const stack = this.history[mode];
    if (!stack || !stack.redo.length) return false;
    stack.undo.push(JSON.stringify(this.projects[mode]));
    if (stack.undo.length > MAX_HISTORY) stack.undo.shift();
    this.projects[mode] = JSON.parse(stack.redo.pop());
    this.notify('redo', mode);
    return true;
  }
}

export const store = new ClipDeckStore();
