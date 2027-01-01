// ============================================================================
// SONORA STUDY MODE — Lazy-Loaded Learning Streaks, Calendar & Revision Engine
// Versioned localStorage key: sonora_study_streaks_v1
// ============================================================================

export const STUDY_STORAGE_KEY = 'sonora_study_streaks_v1';
const SCHEMA_VERSION = 1;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Crisp Sonora-matched 1.9px Stroke SVG Icon Set (matches Sonora sidebar & player icons)
const SM_SVG_PATHS = {
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    gradCap: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    archive: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
    bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    circle: '<circle cx="12" cy="12" r="9"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="6.34" y1="17.66" x2="4.93" y2="19.07"/><line x1="19.07" y1="4.93" x2="17.66" y2="6.34"/>',
    trendUp: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    crown: '<path d="M2 18h20v2H2z"/><path d="M3 16L5 7l4.5 4L12 5l2.5 6L19 7l2 9H3z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    chevLeft: '<polyline points="15 18 9 12 15 6"/>',
    chevRight: '<polyline points="9 18 15 12 9 6"/>',
    chevDown: '<polyline points="6 9 12 15 18 9"/>',
    chevUp: '<polyline points="18 15 12 9 6 15"/>',
    rotateCcw: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'
};

function smIcon(name, size = 16, extraClass = '') {
    const p = SM_SVG_PATHS[name] || SM_SVG_PATHS.gradCap;
    return `<span class="sm-ico${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
}

const ACHIEVEMENT_DEFS = [
    { id: 'first_session', icon: 'award', name: 'First Study Session', desc: 'Complete your very first study session.' },
    { id: 'streak_3', icon: 'flame', name: '3-Day Streak', desc: 'Meet your study goal 3 active days in a row.' },
    { id: 'streak_7', icon: 'zap', name: '7-Day Streak', desc: 'Keep a 7-day learning streak going strong.' },
    { id: 'streak_30', icon: 'crown', name: '30-Day Streak', desc: 'Unstoppable 30-day learning habit.' },
    { id: 'sessions_10', icon: 'target', name: '10 Sessions Completed', desc: 'Finish 10 tutorial study sessions.' },
    { id: 'first_tutorial', icon: 'gradCap', name: 'First Tutorial Completed', desc: 'Complete 100% of a full video tutorial.' },
    { id: 'hours_10', icon: 'trophy', name: '10 Hours Learned', desc: 'Accumulate 10 genuine hours of study.' }
];

// ============================================================================
// 1. PURE HELPERS (Dates, Timestamps, Chapter Parser, CSV, Escaping)
// ============================================================================

function uid(prefix = 'sm') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isPlaceholderTitle(title, videoId = '') {
    const t = String(title || '').trim();
    if (!t) return true;
    if (videoId && t === videoId) return true;
    return /^(YouTube\s+(Video|Tutorial)|Video|Loading\s+video\s+title)\b/i.test(t);
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function getLocalDateStr(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function parseDateStr(str) {
    const [y, m, d] = String(str || '').split('-').map(n => parseInt(n, 10));
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function addDays(dateStr, delta) {
    const d = parseDateStr(dateStr);
    if (!d) return '';
    d.setDate(d.getDate() + delta);
    return getLocalDateStr(d);
}

export function formatTime(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatHoursLabel(totalSec) {
    const mins = Math.round((Number(totalSec) || 0) / 60);
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const r = mins % 60;
    return r ? `${h}h ${r}m` : `${h}h`;
}

export function parseTimestampToSec(input) {
    const clean = String(input || '').trim();
    if (!clean) return -1;
    if (/^\d+$/.test(clean)) return parseInt(clean, 10);
    const parts = clean.split(':').map(n => parseInt(n, 10));
    if (parts.some(n => !Number.isFinite(n) || n < 0)) return -1;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return -1;
}

export function extractYouTubeVideoId(urlOrId) {
    const str = String(urlOrId || '').trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
    try {
        const u = new URL(str.startsWith('http') ? str : `https://${str}`);
        const host = u.hostname.replace(/^www\./, '').toLowerCase();
        if (host === 'youtu.be') {
            const id = u.pathname.split('/').filter(Boolean)[0] || '';
            return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
        }
        if (host.includes('youtube.com')) {
            const v = u.searchParams.get('v');
            if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
            const segs = u.pathname.split('/').filter(Boolean);
            const idx = segs.findIndex(s => ['embed', 'shorts', 'live', 'v'].includes(s));
            if (idx >= 0 && segs[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(segs[idx + 1])) return segs[idx + 1];
        }
    } catch {}
    const m = str.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : '';
}

export function splitByTime(totalDurationSec, chunkMin) {
    const total = Math.max(60, Math.floor(Number(totalDurationSec) || 0));
    const chunkSec = Math.max(60, Math.round((Number(chunkMin) || 15) * 60));
    const sessions = [];
    let cursor = 0;
    let index = 1;
    while (cursor < total) {
        let end = Math.min(total, cursor + chunkSec);
        // Merge tiny trailing sliver (< 45s) into previous chunk if multiple chunks exist
        if (total - end > 0 && total - end < 45 && sessions.length > 0) {
            end = total;
        }
        sessions.push({
            index,
            title: `Part ${index}`,
            startSec: cursor,
            endSec: end
        });
        cursor = end;
        index++;
        if (index > 240) break;
    }
    return sessions;
}

export function parseChaptersText(text, totalDurationSec = 0) {
    const lines = String(text || '').split(/\r?\n/);
    const tsRx = /(?:^|[\s(\[-])((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[\s)\]-]|$)/;
    const raw = [];
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        const m = line.match(tsRx);
        if (!m) continue;
        const sec = parseTimestampToSec(m[1]);
        if (sec < 0) continue;
        if (totalDurationSec > 0 && sec >= totalDurationSec) continue;
        const title = line
            .replace(m[1], '')
            .replace(/^[\s\-–—:|•·()\[\]]+|[\s\-–—:|•·]+$/g, '')
            .trim() || `Chapter ${raw.length + 1}`;
        raw.push({ startSec: sec, title: title.slice(0, 120) });
    }
    raw.sort((a, b) => a.startSec - b.startSec);
    const dedup = [];
    for (const item of raw) {
        if (!dedup.length || item.startSec > dedup[dedup.length - 1].startSec) {
            dedup.push(item);
        }
    }
    if (!dedup.length) return [];
    const lastSec = dedup[dedup.length - 1].startSec;
    const effectiveTotal = Math.max(totalDurationSec || 0, lastSec + 300);
    return dedup.map((ch, idx) => {
        const nextStart = dedup[idx + 1] ? dedup[idx + 1].startSec : effectiveTotal;
        return {
            index: idx + 1,
            title: ch.title,
            startSec: ch.startSec,
            endSec: Math.max(ch.startSec + 10, nextStart)
        };
    });
}

function csvCell(val) {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
}

export function buildCsv(headers, rows) {
    const lines = [headers.map(csvCell).join(',')];
    for (const row of rows) {
        lines.push(row.map(csvCell).join(','));
    }
    return '\uFEFF' + lines.join('\r\n');
}

function downloadTextFile(filename, content, mime = 'text/csv;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================================
// 2. VERSIONED STORAGE ENGINE (sonora_study_streaks_v1)
// ============================================================================

function createDefaultState() {
    return {
        schemaVersion: SCHEMA_VERSION,
        courses: [],
        sessions: [],
        dailyLogs: [],
        notes: [],
        bookmarks: [],
        stats: {
            currentStreak: 0,
            longestStreak: 0,
            lastCompletedDate: '',
            totalWatchedSec: 0,
            totalSessionsCompleted: 0
        },
        preferences: {
            dailyGoalMin: 15,
            restDays: [], // 0=Sun..6=Sat
            defaultChunkMin: 15,
            defaultPlaybackRate: 1,
            guideSeen: false,
            guideBannerDismissed: false
        },
        achievements: {}
    };
}

function sanitizeImportedState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;

    const validVid = (v) => /^[a-zA-Z0-9_-]{11}$/.test(String(v || '').trim());
    const safeCourses = Array.isArray(raw.courses)
        ? raw.courses.filter(c => c && c.id && validVid(c.videoId)).slice(0, 200).map(c => ({
            id: String(c.id).slice(0, 64),
            videoId: String(c.videoId).trim(),
            title: String(c.title || 'Tutorial').slice(0, 180),
            channel: String(c.channel || 'YouTube').slice(0, 90),
            thumbnail: `https://i.ytimg.com/vi/${String(c.videoId).trim()}/hqdefault.jpg`,
            totalDurationSec: Math.max(60, Math.floor(Number(c.totalDurationSec) || 900)),
            chunkMin: Math.max(1, Math.min(180, Math.round(Number(c.chunkMin) || 15))),
            splitMode: c.splitMode === 'chapters' ? 'chapters' : 'time',
            preferredDays: Array.isArray(c.preferredDays)
                ? c.preferredDays.map(Number).filter(n => n >= 0 && n <= 6)
                : [0, 1, 2, 3, 4, 5, 6],
            dailyGoalMin: Math.max(5, Math.min(360, Math.round(Number(c.dailyGoalMin) || 15))),
            targetDate: /^\d{4}-\d{2}-\d{2}$/.test(String(c.targetDate || '')) ? String(c.targetDate) : '',
            planNotes: String(c.planNotes || '').slice(0, 1000),
            status: ['active', 'paused', 'archived', 'completed'].includes(c.status) ? c.status : 'active',
            createdAt: Number(c.createdAt) || Date.now(),
            updatedAt: Number(c.updatedAt) || Date.now()
        }))
        : [];

    const courseIds = new Set(safeCourses.map(c => c.id));
    const safeSessions = Array.isArray(raw.sessions)
        ? raw.sessions.filter(s => s && s.id && courseIds.has(s.courseId)).slice(0, 4000).map((s, idx) => ({
            id: String(s.id).slice(0, 64),
            courseId: String(s.courseId).slice(0, 64),
            index: Math.max(1, Math.floor(Number(s.index) || (idx + 1))),
            title: String(s.title || `Part ${idx + 1}`).slice(0, 140),
            startSec: Math.max(0, Math.floor(Number(s.startSec) || 0)),
            endSec: Math.max(10, Math.floor(Number(s.endSec) || 600)),
            status: ['pending', 'in_progress', 'completed'].includes(s.status) ? s.status : 'pending',
            watchedSec: Math.max(0, Math.floor(Number(s.watchedSec) || 0)),
            lastPosSec: Math.max(0, Math.floor(Number(s.lastPosSec) || 0)),
            completedAt: s.completedAt ? Number(s.completedAt) : null,
            revisionCount: Math.max(0, Math.floor(Number(s.revisionCount) || 0))
        }))
        : [];

    const safeLogs = Array.isArray(raw.dailyLogs)
        ? raw.dailyLogs.filter(l => l && /^\d{4}-\d{2}-\d{2}$/.test(String(l.date || ''))).slice(0, 4000).map(l => ({
            id: String(l.id || uid('log')).slice(0, 64),
            date: String(l.date),
            courseId: String(l.courseId || '').slice(0, 64),
            courseTitle: String(l.courseTitle || 'Tutorial').slice(0, 180),
            videoId: validVid(l.videoId) ? String(l.videoId).trim() : '',
            sessionId: String(l.sessionId || '').slice(0, 64),
            sessionIndex: Math.max(1, Math.floor(Number(l.sessionIndex) || 1)),
            sessionTitle: String(l.sessionTitle || 'Session').slice(0, 140),
            startSec: Math.max(0, Math.floor(Number(l.startSec) || 0)),
            endSec: Math.max(10, Math.floor(Number(l.endSec) || 600)),
            durationMin: Math.max(1, Math.round(Number(l.durationMin) || 1)),
            actualWatchedSec: Math.max(0, Math.floor(Number(l.actualWatchedSec) || 0)),
            note: String(l.note || '').slice(0, 2000),
            status: 'completed',
            completedAt: Number(l.completedAt) || Date.now()
        }))
        : [];

    const safeNotes = Array.isArray(raw.notes)
        ? raw.notes.filter(n => n && n.id && typeof n.text === 'string').slice(0, 2000).map(n => ({
            id: String(n.id).slice(0, 64),
            courseId: String(n.courseId || '').slice(0, 64),
            courseTitle: String(n.courseTitle || 'Tutorial').slice(0, 180),
            videoId: validVid(n.videoId) ? String(n.videoId).trim() : '',
            sessionId: String(n.sessionId || '').slice(0, 64),
            sessionIndex: Math.max(0, Math.floor(Number(n.sessionIndex) || 0)),
            sessionTitle: String(n.sessionTitle || '').slice(0, 140),
            timestampSec: n.timestampSec != null ? Math.max(0, Math.floor(Number(n.timestampSec) || 0)) : null,
            text: String(n.text).slice(0, 4000),
            createdAt: Number(n.createdAt) || Date.now(),
            updatedAt: Number(n.updatedAt) || Date.now()
        }))
        : [];

    const safeBookmarks = Array.isArray(raw.bookmarks)
        ? raw.bookmarks.filter(b => b && b.id && validVid(b.videoId)).slice(0, 1500).map(b => ({
            id: String(b.id).slice(0, 64),
            courseId: String(b.courseId || '').slice(0, 64),
            courseTitle: String(b.courseTitle || 'Tutorial').slice(0, 180),
            videoId: String(b.videoId).trim(),
            sessionId: String(b.sessionId || '').slice(0, 64),
            sessionTitle: String(b.sessionTitle || '').slice(0, 140),
            timestampSec: Math.max(0, Math.floor(Number(b.timestampSec) || 0)),
            label: String(b.label || 'Bookmark').slice(0, 160),
            createdAt: Number(b.createdAt) || Date.now()
        }))
        : [];

    const prefs = (raw.preferences && typeof raw.preferences === 'object') ? raw.preferences : {};
    const safePrefs = {
        dailyGoalMin: Math.max(5, Math.min(360, Math.round(Number(prefs.dailyGoalMin) || 15))),
        restDays: Array.isArray(prefs.restDays) ? prefs.restDays.map(Number).filter(n => n >= 0 && n <= 6) : [],
        defaultChunkMin: Math.max(5, Math.min(120, Math.round(Number(prefs.defaultChunkMin) || 15))),
        defaultPlaybackRate: [0.75, 1, 1.25, 1.5, 2].includes(Number(prefs.defaultPlaybackRate)) ? Number(prefs.defaultPlaybackRate) : 1,
        guideSeen: Boolean(prefs.guideSeen),
        guideBannerDismissed: Boolean(prefs.guideBannerDismissed)
    };

    const safeAch = {};
    if (raw.achievements && typeof raw.achievements === 'object') {
        for (const def of ACHIEVEMENT_DEFS) {
            if (raw.achievements[def.id] && raw.achievements[def.id].unlockedAt) {
                safeAch[def.id] = { id: def.id, unlockedAt: Number(raw.achievements[def.id].unlockedAt) || Date.now() };
            }
        }
    }

    const state = {
        ...base,
        schemaVersion: SCHEMA_VERSION,
        courses: safeCourses,
        sessions: safeSessions,
        dailyLogs: safeLogs,
        notes: safeNotes,
        bookmarks: safeBookmarks,
        preferences: safePrefs,
        achievements: safeAch
    };
    recomputeStatsAndAchievements(state);
    return state;
}

function loadStateFromStorage() {
    try {
        const raw = localStorage.getItem(STUDY_STORAGE_KEY);
        if (!raw) return createDefaultState();
        return sanitizeImportedState(JSON.parse(raw));
    } catch {
        return createDefaultState();
    }
}

function persistState(state) {
    try {
        localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify(state));
        return true;
    } catch {
        return false;
    }
}

// ============================================================================
// 3. STREAK, GOAL & ACHIEVEMENT CALCULATOR
// ============================================================================

function getMinutesByDate(state) {
    const map = new Map();
    for (const log of state.dailyLogs) {
        const mins = Math.max(1, Math.round(Number(log.durationMin) || (Number(log.actualWatchedSec) || 60) / 60));
        map.set(log.date, (map.get(log.date) || 0) + mins);
    }
    return map;
}

function recomputeStatsAndAchievements(state) {
    const minsByDate = getMinutesByDate(state);
    const goalMin = Math.max(1, Number(state.preferences.dailyGoalMin) || 15);
    const restSet = new Set(Array.isArray(state.preferences.restDays) ? state.preferences.restDays : []);
    const allPlansPaused = state.courses.length > 0 && state.courses.every(c => c.status === 'paused' || c.status === 'archived');

    // A day qualifies if user completed >=1 session AND met at least min(goalMin, 5) or completed any session >= goalMin
    // To keep streak fair when user configures e.g. 5-min chunks with 15-min goal, any date with >= goalMin counts,
    // and if total logs on that date have >=1 completed session and dailyGoalMin <= 15, >=1 completed session counts when >= 50% goal or full session completed.
    const qualifiedDates = new Set();
    for (const [dateStr, mins] of minsByDate.entries()) {
        if (mins >= goalMin) {
            qualifiedDates.add(dateStr);
        }
    }

    const sortedDates = Array.from(qualifiedDates).sort();
    const todayStr = getLocalDateStr();
    const yesterdayStr = addDays(todayStr, -1);

    // Compute longest streak across all history (respecting rest days between active dates)
    let longest = 0;
    if (sortedDates.length) {
        let cur = 1;
        longest = 1;
        for (let i = 1; i < sortedDates.length; i++) {
            const prev = sortedDates[i - 1];
            const next = sortedDates[i];
            let cursor = addDays(prev, 1);
            let bridged = true;
            let guard = 0;
            while (cursor !== next && guard < 14) {
                const dt = parseDateStr(cursor);
                if (!dt || !restSet.has(dt.getDay())) {
                    bridged = false;
                    break;
                }
                cursor = addDays(cursor, 1);
                guard++;
            }
            if (bridged && cursor === next) {
                cur++;
            } else {
                cur = 1;
            }
            if (cur > longest) longest = cur;
        }
    }

    // Compute current streak ending today or yesterday (or bridged over rest days / paused plans)
    let currentStreak = 0;
    if (sortedDates.length) {
        const lastDate = sortedDates[sortedDates.length - 1];
        let canContinue = (lastDate === todayStr || lastDate === yesterdayStr || allPlansPaused);
        if (!canContinue) {
            // Check if every day strictly between lastDate and today is a configured rest day
            let c = addDays(lastDate, 1);
            let allRest = true;
            let g = 0;
            while (c < todayStr && g < 14) {
                const dt = parseDateStr(c);
                if (!dt || !restSet.has(dt.getDay())) { allRest = false; break; }
                c = addDays(c, 1);
                g++;
            }
            if (allRest && c === todayStr) canContinue = true;
        }
        if (canContinue) {
            currentStreak = 1;
            for (let i = sortedDates.length - 1; i > 0; i--) {
                const curD = sortedDates[i];
                const prevD = sortedDates[i - 1];
                let c = addDays(prevD, 1);
                let bridged = true;
                let g = 0;
                while (c !== curD && g < 14) {
                    const dt = parseDateStr(c);
                    if (!dt || !restSet.has(dt.getDay())) { bridged = false; break; }
                    c = addDays(c, 1);
                    g++;
                }
                if (bridged && c === curD) currentStreak++;
                else break;
            }
        }
    }

    const totalWatchedSec = state.dailyLogs.reduce((sum, l) => {
        const loggedSec = (Number(l.durationMin) || 0) * 60;
        const trackedSec = Number(l.actualWatchedSec) || 0;
        return sum + Math.max(loggedSec, trackedSec);
    }, 0);
    const totalSessionsCompleted = state.sessions.filter(s => s.status === 'completed').length;
    const completedCoursesCount = state.courses.filter(c => {
        const cs = state.sessions.filter(s => s.courseId === c.id);
        return cs.length > 0 && cs.every(s => s.status === 'completed');
    }).length;

    // Sync course completed status automatically
    state.courses.forEach(c => {
        const cs = state.sessions.filter(s => s.courseId === c.id);
        if (cs.length > 0 && cs.every(s => s.status === 'completed')) {
            if (c.status === 'active') c.status = 'completed';
        } else if (c.status === 'completed') {
            c.status = 'active';
        }
    });

    const prevLongest = Number(state.stats && state.stats.longestStreak) || 0;
    state.stats = {
        currentStreak,
        longestStreak: Math.max(prevLongest, longest, currentStreak),
        lastCompletedDate: sortedDates.length ? sortedDates[sortedDates.length - 1] : '',
        totalWatchedSec,
        totalSessionsCompleted
    };

    // Never erase unlocked achievements! Only unlock newly earned ones.
    const unlock = (id) => {
        if (!state.achievements[id]) {
            state.achievements[id] = { id, unlockedAt: Date.now() };
            return true;
        }
        return false;
    };

    const newlyUnlocked = [];
    if (totalSessionsCompleted >= 1 && unlock('first_session')) newlyUnlocked.push('First Study Session');
    if (state.stats.longestStreak >= 3 && unlock('streak_3')) newlyUnlocked.push('3-Day Streak');
    if (state.stats.longestStreak >= 7 && unlock('streak_7')) newlyUnlocked.push('7-Day Streak');
    if (state.stats.longestStreak >= 30 && unlock('streak_30')) newlyUnlocked.push('30-Day Streak');
    if (totalSessionsCompleted >= 10 && unlock('sessions_10')) newlyUnlocked.push('10 Sessions Completed');
    if (completedCoursesCount >= 1 && unlock('first_tutorial')) newlyUnlocked.push('First Tutorial Completed');
    if (totalWatchedSec >= 36000 && unlock('hours_10')) newlyUnlocked.push('10 Hours Learned');

    return newlyUnlocked;
}

// ============================================================================
// 4. CONTROLLER FACTORY (Single Instance Mounted Lazily by sonora.js)
// ============================================================================

export function createStudyModeController(bridge) {
    let state = loadStateFromStorage();
    let activeTab = 'overview'; // 'overview' | 'calendar' | 'notes' | 'progress'
    let courseFilter = 'active'; // 'active' | 'completed' | 'paused' | 'archived' | 'all'
    let expandedCourseIds = new Set();

    // Calendar & Logs state
    const nowInit = new Date();
    let calYear = nowInit.getFullYear();
    let calMonth = nowInit.getMonth();
    let selectedCalDate = getLocalDateStr(nowInit);
    let logsSubView = 'calendar'; // 'calendar' | 'table'
    let logFilterCourse = 'all';
    let logSearchQuery = '';
    let logSortBy = 'date_desc';

    // Notes filter state
    let notesSearchQuery = '';
    let notesCourseFilter = 'all';

    // Active Focused Study Playback Session
    let activeRun = null;
    /* activeRun = {
        courseId, sessionId, videoId, isRevision,
        startSec, endSec, playbackRate,
        lastTickSec, lastTickTime, genuineWatchedSec,
        watchedBuckets: Set<number>,
        endPromptShown: false,
        noteDrawerOpen: false
    } */

    let mountEl = null;
    let stripEl = null;
    let modalRootEl = null;
    let noteSaveTimer = null;
    let searchDebounceTimer = null;
    let cssInjected = false;

    const notify = (msg) => {
        if (bridge && typeof bridge.showToast === 'function') bridge.showToast(msg);
    };

    const ensureCss = () => {
        if (cssInjected || document.getElementById('sonora-study-css')) {
            cssInjected = true;
            return;
        }
        const link = document.createElement('link');
        link.id = 'sonora-study-css';
        link.rel = 'stylesheet';
        link.href = '/sonora-frontend/dist/study-streak.min.css?v=5';
        link.onerror = () => {
            link.href = '/sonora-frontend/study-streak.css?v=5';
        };
        document.head.appendChild(link);
        cssInjected = true;
    };

    const ensureModalRoot = () => {
        if (modalRootEl && document.body.contains(modalRootEl)) return modalRootEl;
        modalRootEl = document.createElement('div');
        modalRootEl.id = 'sonora-study-modal-root';
        modalRootEl.className = 'sm-modal-backdrop';
        modalRootEl.setAttribute('hidden', '');
        modalRootEl.addEventListener('click', (e) => {
            if (e.target === modalRootEl) closeModal();
        });
        document.body.appendChild(modalRootEl);
        return modalRootEl;
    };

    const closeModal = () => {
        if (!modalRootEl) return;
        modalRootEl.setAttribute('hidden', '');
        modalRootEl.innerHTML = '';
    };

    const openModal = (html, bindFn) => {
        ensureCss();
        const root = ensureModalRoot();
        root.innerHTML = `<div class="sm-modal" role="dialog" aria-modal="true">${html}</div>`;
        root.removeAttribute('hidden');
        root.querySelectorAll('[data-sm-close-modal]').forEach((btn) => {
            btn.addEventListener('click', closeModal);
        });
        if (typeof bindFn === 'function') bindFn(root.querySelector('.sm-modal'));
    };

    const confirmDialog = (title, message, confirmLabel, onConfirm, isDanger = true) => {
        openModal(`
            <div class="sm-modal-head">
                <h3>${escapeHtml(title)}</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">✕</button>
            </div>
            <p style="margin:0 0 14px;color:#d4d4e8;font-size:0.88rem;line-height:1.5;">${escapeHtml(message)}</p>
            <div class="sm-modal-footer">
                <button type="button" class="sm-btn" data-sm-close-modal>Cancel</button>
                <button type="button" class="sm-btn ${isDanger ? 'sm-btn-danger' : 'sm-btn-primary'}" id="sm-confirm-ok">${escapeHtml(confirmLabel)}</button>
            </div>
        `, (modal) => {
            modal.querySelector('#sm-confirm-ok').addEventListener('click', () => {
                closeModal();
                onConfirm();
            });
        });
    };

    const saveAndRefresh = (rerenderDashboard = true) => {
        const unlocked = recomputeStatsAndAchievements(state);
        persistState(state);
        if (unlocked.length) {
            notify(`🏆 Milestone Unlocked: ${unlocked[0]}!`);
        }
        if (rerenderDashboard && mountEl && bridge && typeof bridge.isStudySectionActive === 'function' && bridge.isStudySectionActive()) {
            renderDashboard(mountEl);
        }
    };

    // ========================================================================
    // 5. FOCUSED STUDY PLAYER STRIP & GENUINE WATCH TRACKER
    // ========================================================================

    const ensureStripMounted = () => {
        if (stripEl && document.body.contains(stripEl)) return stripEl;
        const playerWrap = document.getElementById('ytm-player-wrap');
        if (!playerWrap) return null;
        stripEl = document.createElement('div');
        stripEl.id = 'sm-player-strip';
        stripEl.className = 'sm-player-strip';
        stripEl.setAttribute('hidden', '');
        const npBar = document.getElementById('ytm-now-playing-bar');
        if (npBar && npBar.parentElement === playerWrap) {
            playerWrap.insertBefore(stripEl, npBar);
        } else {
            playerWrap.appendChild(stripEl);
        }
        return stripEl;
    };

    const renderPlayerStrip = () => {
        ensureCss();
        const el = ensureStripMounted();
        if (!el) return;
        if (!activeRun) {
            el.setAttribute('hidden', '');
            el.innerHTML = '';
            return;
        }
        const course = state.courses.find(c => c.id === activeRun.courseId);
        const session = state.sessions.find(s => s.id === activeRun.sessionId);
        if (!course || !session) {
            stopActiveStudySession(false);
            return;
        }
        const courseSessions = state.sessions.filter(s => s.courseId === course.id).sort((a, b) => a.index - b.index);
        const segDur = Math.max(10, session.endSec - session.startSec);
        const elapsed = Math.min(segDur, Math.max(0, (activeRun.lastPosSec || session.startSec) - session.startSec));
        const remaining = Math.max(0, segDur - elapsed);
        const genuinePct = Math.min(100, Math.round((activeRun.genuineWatchedSec / segDur) * 100));
        const existingNote = state.notes.find(n => n.sessionId === session.id && n.timestampSec == null);

        el.removeAttribute('hidden');
        el.innerHTML = `
            <div class="sm-ps-top">
                <div class="sm-ps-title-group">
                    <span class="sm-pill ${activeRun.isRevision ? 'sm-pill-amber' : ''}">
                        ${activeRun.isRevision ? `${smIcon('repeat', 13)} Revision` : `${smIcon('gradCap', 13)} Learn`} · Part ${session.index}/${courseSessions.length}
                    </span>
                    <span class="sm-ps-title" title="${escapeHtml(session.title)}">${escapeHtml(session.title)}</span>
                </div>
                <div class="sm-ps-timer" id="sm-ps-timer">
                    ${formatTime(elapsed)} / ${formatTime(segDur)} · -${formatTime(remaining)} · Watched ${genuinePct}%
                </div>
            </div>
            <div class="sm-progress-track" title="Genuine watched progress (skips excluded)">
                <div class="sm-progress-fill" id="sm-ps-prog-fill" style="width:${genuinePct}%"></div>
            </div>
            <div class="sm-ps-controls">
                <div class="sm-speed-group" role="group" aria-label="Playback Speed">
                    ${[0.75, 1, 1.25, 1.5, 2].map(r => `
                        <button type="button" class="sm-speed-btn${activeRun.playbackRate === r ? ' active' : ''}" data-sm-rate="${r}">${r}x</button>
                    `).join('')}
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    <button type="button" class="sm-btn sm-btn-sm" id="sm-ps-bookmark">${smIcon('bookmark', 14)} Bookmark</button>
                    <button type="button" class="sm-btn sm-btn-sm" id="sm-ps-note-toggle">${smIcon('note', 14)} Notes</button>
                    ${activeRun.isRevision
                        ? `<button type="button" class="sm-btn sm-btn-sm sm-btn-primary" id="sm-ps-finish-rev">${smIcon('check', 14)} Done Revising</button>`
                        : `<button type="button" class="sm-btn sm-btn-sm sm-btn-success" id="sm-ps-complete-now">${smIcon('check', 14)} Complete</button>`}
                    <button type="button" class="sm-btn sm-btn-sm" id="sm-ps-exit" title="Exit Learn Mode">${smIcon('x', 14)} Exit</button>
                </div>
            </div>
            <div class="sm-ps-note-box" id="sm-ps-note-box"${activeRun.noteDrawerOpen ? '' : ' hidden'}>
                <textarea class="sm-textarea" id="sm-ps-note-input" placeholder="Write session notes here (autosaves safely)…" style="min-height:64px;">${escapeHtml(existingNote ? existingNote.text : '')}</textarea>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span style="font-size:0.72rem;color:#a1a1b5;" id="sm-ps-note-status">Autosaves while typing</span>
                    <button type="button" class="sm-btn sm-btn-sm" id="sm-ps-ts-note">${smIcon('clock', 14)} Add Timestamp Note</button>
                </div>
            </div>
        `;

        el.querySelectorAll('[data-sm-rate]').forEach(btn => {
            btn.addEventListener('click', () => {
                const rate = Number(btn.dataset.smRate) || 1;
                activeRun.playbackRate = rate;
                state.preferences.defaultPlaybackRate = rate;
                persistState(state);
                if (bridge && typeof bridge.setPlaybackRate === 'function') bridge.setPlaybackRate(rate);
                el.querySelectorAll('[data-sm-rate]').forEach(b => b.classList.toggle('active', Number(b.dataset.smRate) === rate));
                notify(`Playback speed: ${rate}x`);
            });
        });

        el.querySelector('#sm-ps-bookmark').addEventListener('click', () => {
            const curSec = Math.floor(activeRun.lastPosSec || session.startSec);
            openAddBookmarkModal(course, session, curSec);
        });

        el.querySelector('#sm-ps-note-toggle').addEventListener('click', () => {
            activeRun.noteDrawerOpen = !activeRun.noteDrawerOpen;
            const nb = el.querySelector('#sm-ps-note-box');
            if (nb) nb.hidden = !activeRun.noteDrawerOpen;
        });

        const noteInp = el.querySelector('#sm-ps-note-input');
        const noteSt = el.querySelector('#sm-ps-note-status');
        if (noteInp) {
            noteInp.addEventListener('input', () => {
                if (noteSt) noteSt.textContent = 'Saving…';
                clearTimeout(noteSaveTimer);
                noteSaveTimer = setTimeout(() => {
                    upsertSessionNote(course, session, noteInp.value);
                    if (noteSt) noteSt.textContent = 'Saved ✓';
                }, 500);
            });
        }

        const tsNoteBtn = el.querySelector('#sm-ps-ts-note');
        if (tsNoteBtn) {
            tsNoteBtn.addEventListener('click', () => {
                const curSec = Math.floor(activeRun.lastPosSec || session.startSec);
                openTimestampNoteModal(course, session, curSec);
            });
        }

        const compBtn = el.querySelector('#sm-ps-complete-now');
        if (compBtn) {
            compBtn.addEventListener('click', () => {
                if (bridge && typeof bridge.pauseVideo === 'function') bridge.pauseVideo();
                openSessionCompleteModal(course, session);
            });
        }

        const finRevBtn = el.querySelector('#sm-ps-finish-rev');
        if (finRevBtn) {
            finRevBtn.addEventListener('click', () => {
                if (bridge && typeof bridge.pauseVideo === 'function') bridge.pauseVideo();
                session.revisionCount = (session.revisionCount || 0) + 1;
                persistState(state);
                stopActiveStudySession(true);
                notify('Revision finished ✓ (original streak unchanged)');
            });
        }

        el.querySelector('#sm-ps-exit').addEventListener('click', () => {
            stopActiveStudySession(true);
            notify('Exited Study Mode — back to normal player');
        });
    };

    const updatePlayerStripMetricsOnly = () => {
        if (!activeRun || !stripEl || stripEl.hidden) return;
        const session = state.sessions.find(s => s.id === activeRun.sessionId);
        if (!session) return;
        const segDur = Math.max(10, session.endSec - session.startSec);
        const elapsed = Math.min(segDur, Math.max(0, (activeRun.lastPosSec || session.startSec) - session.startSec));
        const remaining = Math.max(0, segDur - elapsed);
        const genuinePct = Math.min(100, Math.round((activeRun.genuineWatchedSec / segDur) * 100));
        const timerEl = stripEl.querySelector('#sm-ps-timer');
        const fillEl = stripEl.querySelector('#sm-ps-prog-fill');
        if (timerEl) {
            timerEl.textContent = `${formatTime(elapsed)} / ${formatTime(segDur)} · -${formatTime(remaining)} · Watched ${genuinePct}%`;
        }
        if (fillEl) fillEl.style.width = `${genuinePct}%`;
    };

    const startStudySession = (courseId, sessionId, options = {}) => {
        const course = state.courses.find(c => c.id === courseId);
        const session = state.sessions.find(s => s.id === sessionId && s.courseId === courseId);
        if (!course || !session) return;

        const isRevision = Boolean(options.isRevision || session.status === 'completed');
        const seekSec = options.startAtSec != null
            ? Math.max(0, Math.floor(Number(options.startAtSec)))
            : (session.status === 'in_progress' && session.lastPosSec > session.startSec && session.lastPosSec < session.endSec - 10
                ? session.lastPosSec
                : session.startSec);

        if (!isRevision && session.status === 'pending') {
            session.status = 'in_progress';
            persistState(state);
        }

        const preWatchedBuckets = new Set();
        if (!isRevision && session.watchedSec > 0) {
            const count = Math.floor(session.watchedSec / 5);
            for (let i = 0; i < count; i++) preWatchedBuckets.add(i);
        }

        activeRun = {
            courseId: course.id,
            sessionId: session.id,
            videoId: course.videoId,
            isRevision,
            startSec: session.startSec,
            endSec: session.endSec,
            playbackRate: state.preferences.defaultPlaybackRate || 1,
            lastTickSec: seekSec,
            lastPosSec: seekSec,
            lastTickTime: Date.now(),
            genuineWatchedSec: isRevision ? 0 : (session.watchedSec || 0),
            watchedBuckets: preWatchedBuckets,
            endPromptShown: false,
            noteDrawerOpen: false
        };

        if (bridge && typeof bridge.playStudyVideo === 'function') {
            bridge.playStudyVideo({
                id: `yt-${course.videoId}`,
                videoId: course.videoId,
                title: course.title,
                channel: course.channel,
                category: 'Study Mode',
                duration: formatTime(course.totalDurationSec),
                thumbnail: course.thumbnail
            }, seekSec, activeRun.playbackRate);
        }

        renderPlayerStrip();
        notify(isRevision
            ? `🔁 Revision: ${session.title} (${formatTime(seekSec)})`
            : `🎓 Part ${session.index}: ${session.title} (${formatTime(seekSec)}–${formatTime(session.endSec)})`
        );
    };

    const stopActiveStudySession = (persistProgress = true) => {
        if (activeRun && persistProgress && !activeRun.isRevision) {
            const session = state.sessions.find(s => s.id === activeRun.sessionId);
            if (session && session.status !== 'completed') {
                session.watchedSec = Math.max(session.watchedSec || 0, Math.floor(activeRun.genuineWatchedSec));
                session.lastPosSec = Math.floor(activeRun.lastPosSec || session.startSec);
                persistState(state);
            }
        }
        activeRun = null;
        if (stripEl) {
            stripEl.setAttribute('hidden', '');
            stripEl.innerHTML = '';
        }
    };

    // Called from sonora.js on YouTube iframe infoDelivery / onStateChange
    const onPlayerProgress = (videoId, currentTime, duration, playerState) => {
        if (!activeRun) return;
        if (!videoId || videoId !== activeRun.videoId) {
            // User switched to another video outside Study Mode -> cleanly exit
            stopActiveStudySession(true);
            return;
        }
        const session = state.sessions.find(s => s.id === activeRun.sessionId);
        const course = state.courses.find(c => c.id === activeRun.courseId);
        if (!session || !course) {
            stopActiveStudySession(false);
            return;
        }

        // Update duration on course if previously estimated and iframe now reports real duration
        if (duration > 60 && Math.abs((course.totalDurationSec || 0) - duration) > 60 && course.splitMode === 'time' && state.dailyLogs.every(l => l.courseId !== course.id)) {
            course.totalDurationSec = Math.floor(duration);
        }

        const now = Date.now();
        const prevSec = activeRun.lastTickSec;
        const deltaVideo = currentTime - prevSec;
        const deltaWall = (now - activeRun.lastTickTime) / 1000;

        // Genuine playback filter:
        // Only count forward playback while playing (playerState === 1),
        // rejecting manual seeks/skips (deltaVideo > maxExpected) and negative jumps.
        const maxExpectedDelta = Math.max(2.6, (deltaWall * (activeRun.playbackRate || 1)) + 1.4);
        if (playerState === 1 && deltaVideo > 0.05 && deltaVideo <= maxExpectedDelta) {
            if (currentTime >= activeRun.startSec - 2 && currentTime <= activeRun.endSec + 2) {
                const segDur = Math.max(10, activeRun.endSec - activeRun.startSec);
                const bucketIdx = Math.max(0, Math.floor((currentTime - activeRun.startSec) / 5));
                if (!activeRun.watchedBuckets.has(bucketIdx)) {
                    activeRun.watchedBuckets.add(bucketIdx);
                }
                const bucketCapSec = activeRun.watchedBuckets.size * 5;
                activeRun.genuineWatchedSec = Math.min(segDur, Math.max(activeRun.genuineWatchedSec, Math.min(activeRun.genuineWatchedSec + deltaVideo, bucketCapSec)));
            }
        }

        activeRun.lastTickSec = currentTime;
        activeRun.lastPosSec = currentTime;
        activeRun.lastTickTime = now;

        if (!activeRun.isRevision && session.status !== 'completed') {
            session.watchedSec = Math.max(session.watchedSec || 0, Math.floor(activeRun.genuineWatchedSec));
            session.lastPosSec = Math.floor(currentTime);
        }

        updatePlayerStripMetricsOnly();

        // Check session boundary reached!
        const reachedEnd = currentTime >= (activeRun.endSec - 0.6) || (duration > 0 && currentTime >= duration - 1.5);
        if (reachedEnd && !activeRun.endPromptShown) {
            activeRun.endPromptShown = true;
            if (bridge && typeof bridge.pauseVideo === 'function') bridge.pauseVideo();
            if (activeRun.isRevision) {
                session.revisionCount = (session.revisionCount || 0) + 1;
                persistState(state);
                openRevisionFinishedModal(course, session);
            } else {
                openSessionCompleteModal(course, session);
            }
        }
    };

    const onPlayerEnded = (videoId) => {
        if (!activeRun || videoId !== activeRun.videoId) return false;
        // Intercept normal playNext() so Study Mode NEVER autoplays the next video/session!
        const session = state.sessions.find(s => s.id === activeRun.sessionId);
        const course = state.courses.find(c => c.id === activeRun.courseId);
        if (course && session && !activeRun.endPromptShown) {
            activeRun.endPromptShown = true;
            if (activeRun.isRevision) openRevisionFinishedModal(course, session);
            else openSessionCompleteModal(course, session);
        }
        return true;
    };

    const onPlayerError = (videoId) => {
        if (!activeRun || videoId !== activeRun.videoId) return;
        stopActiveStudySession(true);
        notify('This tutorial cannot be embedded — try another video for Study Mode.');
    };

    const markSessionCompleted = (course, session, noteText = '') => {
        if (!course || !session) return false;
        // Strictly prevent duplicate completion records!
        if (session.status === 'completed' || state.dailyLogs.some(l => l.sessionId === session.id)) {
            notify('This session was already completed earlier ✓');
            return false;
        }
        const segDur = Math.max(60, session.endSec - session.startSec);
        const actualWatched = Math.max(
            activeRun && activeRun.sessionId === session.id ? Math.floor(activeRun.genuineWatchedSec) : 0,
            session.watchedSec || 0
        );
        const loggedDurationMin = Math.max(1, Math.round(segDur / 60));
        const todayStr = getLocalDateStr();
        const nowTs = Date.now();

        session.status = 'completed';
        session.completedAt = nowTs;
        session.watchedSec = Math.max(actualWatched, session.watchedSec || 0);
        session.lastPosSec = session.endSec;
        course.updatedAt = nowTs;

        const cleanNote = String(noteText || '').trim();
        if (cleanNote) {
            upsertSessionNote(course, session, cleanNote);
        }

        state.dailyLogs.unshift({
            id: uid('log'),
            date: todayStr,
            courseId: course.id,
            courseTitle: course.title,
            videoId: course.videoId,
            sessionId: session.id,
            sessionIndex: session.index,
            sessionTitle: session.title,
            startSec: session.startSec,
            endSec: session.endSec,
            durationMin: loggedDurationMin,
            actualWatchedSec: actualWatched > 0 ? actualWatched : segDur,
            note: cleanNote,
            status: 'completed',
            completedAt: nowTs
        });

        selectedCalDate = todayStr;
        saveAndRefresh(true);
        return true;
    };

    const openSessionCompleteModal = (course, session) => {
        const segDur = Math.max(10, session.endSec - session.startSec);
        const watched = Math.max(activeRun ? Math.floor(activeRun.genuineWatchedSec) : 0, session.watchedSec || 0);
        const pct = Math.min(100, Math.round((watched / segDur) * 100));
        const courseSessions = state.sessions.filter(s => s.courseId === course.id).sort((a, b) => a.index - b.index);
        const nextSess = courseSessions.find(s => s.index > session.index && s.status !== 'completed');
        const existingNote = state.notes.find(n => n.sessionId === session.id && n.timestampSec == null);
        const alreadyDone = session.status === 'completed';

        openModal(`
            <div class="sm-modal-head">
                <h3 class="sm-modal-title">${smIcon('checkCircle', 18, 'sm-ico-green')} Session Complete</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button>
            </div>
            <div class="sm-preview-box" style="margin-top:0;">
                <div style="font-weight:800;font-size:0.95rem;margin-bottom:4px;">Part ${session.index}: ${escapeHtml(session.title)}</div>
                <div style="font-size:0.8rem;color:#c4b5fd;">
                    ${escapeHtml(course.title)} · Range ${formatTime(session.startSec)} – ${formatTime(session.endSec)}
                </div>
                <div style="margin-top:8px;font-size:0.8rem;color:${pct >= 70 ? '#86efac' : '#fcd34d'};font-weight:700;">
                    Genuine playback tracked: ${pct}% (${formatTime(watched)} / ${formatTime(segDur)})
                    ${pct < 70 ? ' — You skipped some sections; you can still finish or replay.' : ' — Awesome focused study!'}
                </div>
            </div>
            <div class="sm-field">
                <label class="sm-label" for="sm-complete-note">Quick Session Takeaway (Optional)</label>
                <textarea class="sm-textarea" id="sm-complete-note" placeholder="Key points you learned in this part…">${escapeHtml(existingNote ? existingNote.text : '')}</textarea>
            </div>
            <div class="sm-modal-footer">
                <button type="button" class="sm-btn" id="sm-comp-replay">${smIcon('rotateCcw', 14)} Replay Part</button>
                ${alreadyDone
                    ? `<button type="button" class="sm-btn sm-btn-primary" data-sm-close-modal>${smIcon('check', 14)} Already Completed</button>`
                    : `<button type="button" class="sm-btn sm-btn-success" id="sm-comp-mark">${smIcon('check', 14)} Mark Complete &amp; Log</button>`}
                ${nextSess ? `<button type="button" class="sm-btn sm-btn-primary" id="sm-comp-next">Complete &amp; Next ${smIcon('play', 12)}</button>` : ''}
            </div>
        `, (modal) => {
            modal.querySelector('#sm-comp-replay').addEventListener('click', () => {
                closeModal();
                if (activeRun) {
                    activeRun.endPromptShown = false;
                    activeRun.lastTickSec = session.startSec;
                }
                if (bridge && typeof bridge.seekTo === 'function') {
                    bridge.seekTo(session.startSec);
                    bridge.playVideo();
                }
            });
            const markBtn = modal.querySelector('#sm-comp-mark');
            if (markBtn) {
                markBtn.addEventListener('click', () => {
                    const noteVal = modal.querySelector('#sm-complete-note').value;
                    markSessionCompleted(course, session, noteVal);
                    stopActiveStudySession(false);
                    closeModal();
                    const todayMinsNow = getMinutesByDate(state).get(getLocalDateStr()) || 0;
                    const goalNow = state.preferences.dailyGoalMin || 15;
                    if (todayMinsNow >= goalNow) {
                        notify(`🔥 Part ${session.index} logged! Daily goal hit · Streak: ${state.stats.currentStreak} day(s)`);
                    } else {
                        notify(`✅ Part ${session.index} logged (${todayMinsNow}/${goalNow}m toward today's streak goal)`);
                    }
                });
            }
            const nextBtn = modal.querySelector('#sm-comp-next');
            if (nextBtn && nextSess) {
                nextBtn.addEventListener('click', () => {
                    const noteVal = modal.querySelector('#sm-complete-note').value;
                    if (!alreadyDone) markSessionCompleted(course, session, noteVal);
                    closeModal();
                    startStudySession(course.id, nextSess.id, { isRevision: false });
                });
            }
        });
    };

    const openRevisionFinishedModal = (course, session) => {
        openModal(`
            <div class="sm-modal-head">
                <h3 class="sm-modal-title">${smIcon('repeat', 18, 'sm-ico-amber')} Revision Session Complete</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button>
            </div>
            <p style="margin:0 0 14px;color:#d4d4e8;font-size:0.88rem;line-height:1.5;">
                Finished revising <strong>Part ${session.index}: ${escapeHtml(session.title)}</strong> of <em>${escapeHtml(course.title)}</em>.
                Original completion records and streak counts were safely preserved without duplication.
            </p>
            <div class="sm-modal-footer">
                <button type="button" class="sm-btn" id="sm-rev-again">${smIcon('rotateCcw', 14)} Replay Again</button>
                <button type="button" class="sm-btn sm-btn-primary" id="sm-rev-done">Done</button>
            </div>
        `, (modal) => {
            modal.querySelector('#sm-rev-again').addEventListener('click', () => {
                closeModal();
                startStudySession(course.id, session.id, { isRevision: true });
            });
            modal.querySelector('#sm-rev-done').addEventListener('click', () => {
                closeModal();
                stopActiveStudySession(false);
            });
        });
    };

    // ========================================================================
    // 6. NOTES & BOOKMARKS CRUD
    // ========================================================================

    const upsertSessionNote = (course, session, text) => {
        const trimmed = String(text || '').trim();
        const existingIdx = state.notes.findIndex(n => n.sessionId === session.id && n.timestampSec == null);
        if (!trimmed) {
            if (existingIdx > -1) {
                state.notes.splice(existingIdx, 1);
                persistState(state);
            }
            return;
        }
        const now = Date.now();
        if (existingIdx > -1) {
            state.notes[existingIdx].text = trimmed.slice(0, 4000);
            state.notes[existingIdx].updatedAt = now;
        } else {
            state.notes.unshift({
                id: uid('note'),
                courseId: course.id,
                courseTitle: course.title,
                videoId: course.videoId,
                sessionId: session.id,
                sessionIndex: session.index,
                sessionTitle: session.title,
                timestampSec: null,
                text: trimmed.slice(0, 4000),
                createdAt: now,
                updatedAt: now
            });
        }
        persistState(state);
    };

    const openTimestampNoteModal = (course, session, curSec) => {
        openModal(`
            <div class="sm-modal-head">
                <h3 class="sm-modal-title">${smIcon('note', 18, 'sm-ico-purple')} Add Timestamp Note (${formatTime(curSec)})</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button>
            </div>
            <div class="sm-field">
                <label class="sm-label" for="sm-ts-note-txt">Note at ${formatTime(curSec)}</label>
                <textarea class="sm-textarea" id="sm-ts-note-txt" placeholder="Explain this concept or formula…"></textarea>
            </div>
            <div class="sm-modal-footer">
                <button type="button" class="sm-btn" data-sm-close-modal>Cancel</button>
                <button type="button" class="sm-btn sm-btn-primary" id="sm-ts-note-save">Save Note</button>
            </div>
        `, (modal) => {
            const inp = modal.querySelector('#sm-ts-note-txt');
            inp.focus();
            modal.querySelector('#sm-ts-note-save').addEventListener('click', () => {
                const txt = inp.value.trim();
                if (!txt) { notify('Enter note text first'); return; }
                const now = Date.now();
                state.notes.unshift({
                    id: uid('note'),
                    courseId: course.id,
                    courseTitle: course.title,
                    videoId: course.videoId,
                    sessionId: session.id,
                    sessionIndex: session.index,
                    sessionTitle: session.title,
                    timestampSec: curSec,
                    text: txt.slice(0, 4000),
                    createdAt: now,
                    updatedAt: now
                });
                saveAndRefresh(true);
                closeModal();
                notify(`Saved note at ${formatTime(curSec)} 📝`);
            });
        });
    };

    const openAddBookmarkModal = (course, session, curSec) => {
        openModal(`
            <div class="sm-modal-head">
                <h3 class="sm-modal-title">${smIcon('bookmark', 18, 'sm-ico-amber')} Bookmark Timestamp (${formatTime(curSec)})</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button>
            </div>
            <div class="sm-field">
                <label class="sm-label" for="sm-bm-label">Bookmark Label</label>
                <input type="text" class="sm-input" id="sm-bm-label" maxlength="140" value="Key point at ${formatTime(curSec)}" placeholder="e.g. Dynamic Programming recurrence">
            </div>
            <div class="sm-modal-footer">
                <button type="button" class="sm-btn" data-sm-close-modal>Cancel</button>
                <button type="button" class="sm-btn sm-btn-primary" id="sm-bm-save">Save Bookmark</button>
            </div>
        `, (modal) => {
            const inp = modal.querySelector('#sm-bm-label');
            inp.select();
            modal.querySelector('#sm-bm-save').addEventListener('click', () => {
                const label = inp.value.trim() || `Bookmark at ${formatTime(curSec)}`;
                state.bookmarks.unshift({
                    id: uid('bm'),
                    courseId: course.id,
                    courseTitle: course.title,
                    videoId: course.videoId,
                    sessionId: session.id,
                    sessionTitle: session.title,
                    timestampSec: curSec,
                    label: label.slice(0, 160),
                    createdAt: Date.now()
                });
                saveAndRefresh(true);
                closeModal();
                notify(`Bookmarked ${formatTime(curSec)} 🔖`);
            });
        });
    };

    // ========================================================================
    // 7. CREATE / EDIT STUDY PLAN MODAL (Search + Current Video + URL + Chapters)
    // ========================================================================

    const fetchVideoMetaFromApi = async (videoId) => {
        if (!bridge || !bridge.apiBase || !videoId) return null;
        try {
            const res = await fetch(`${bridge.apiBase}/video-meta?id=${encodeURIComponent(videoId)}`);
            if (!res.ok) return null;
            return await res.json();
        } catch {
            return null;
        }
    };

    const healedCourseIds = new Set();
    const healPlaceholderCourseTitles = () => {
        const toHeal = state.courses.filter(c => c && c.videoId && !healedCourseIds.has(c.id) && isPlaceholderTitle(c.title, c.videoId));
        if (!toHeal.length) return;
        toHeal.forEach(async (course) => {
            healedCourseIds.add(course.id);
            const meta = await fetchVideoMetaFromApi(course.videoId);
            if (!meta || !meta.title || isPlaceholderTitle(meta.title, course.videoId)) return;
            course.title = String(meta.title).slice(0, 180);
            if (meta.channel && (!course.channel || course.channel === 'YouTube')) {
                course.channel = String(meta.channel).slice(0, 90);
            }
            if (meta.durationSec > 0 && course.totalDurationSec < 60) {
                course.totalDurationSec = Math.floor(meta.durationSec);
            }
            state.dailyLogs.forEach(l => {
                if (l.courseId === course.id && isPlaceholderTitle(l.courseTitle, course.videoId)) l.courseTitle = course.title;
            });
            state.notes.forEach(n => {
                if (n.courseId === course.id && isPlaceholderTitle(n.courseTitle, course.videoId)) n.courseTitle = course.title;
            });
            state.bookmarks.forEach(b => {
                if (b.courseId === course.id && isPlaceholderTitle(b.courseTitle, course.videoId)) b.courseTitle = course.title;
            });
            persistState(state);
            if (mountEl && bridge && typeof bridge.isStudySectionActive === 'function' && bridge.isStudySectionActive()) {
                renderDashboard(mountEl);
            }
        });
    };

    const openPlanModal = (options = {}) => {
        const editingCourse = options.editCourseId ? state.courses.find(c => c.id === options.editCourseId) : null;
        const prefillTrack = options.track || null;

        let selectedVideo = editingCourse ? {
            videoId: editingCourse.videoId,
            title: editingCourse.title,
            channel: editingCourse.channel,
            durationSec: editingCourse.totalDurationSec,
            thumbnail: editingCourse.thumbnail,
            chapters: []
        } : (prefillTrack && prefillTrack.videoId ? {
            videoId: prefillTrack.videoId,
            title: prefillTrack.title || `YouTube Video (${prefillTrack.videoId})`,
            channel: prefillTrack.channel || 'YouTube',
            durationSec: parseTimestampToSec(prefillTrack.duration) > 0
                ? parseTimestampToSec(prefillTrack.duration)
                : Math.floor(Number(prefillTrack.durationSec) || 0),
            thumbnail: prefillTrack.thumbnail || `https://i.ytimg.com/vi/${prefillTrack.videoId}/hqdefault.jpg`,
            chapters: []
        } : null);

        let entryMode = selectedVideo ? 'selected' : 'search'; // 'search' | 'url' | 'selected'
        let splitMode = editingCourse ? editingCourse.splitMode : 'time';
        let chunkMin = editingCourse ? editingCourse.chunkMin : (state.preferences.defaultChunkMin || 15);
        let preferredDays = editingCourse ? [...editingCourse.preferredDays] : [0, 1, 2, 3, 4, 5, 6];
        let dailyGoalMin = editingCourse ? editingCourse.dailyGoalMin : (state.preferences.dailyGoalMin || 15);
        let draftSessions = editingCourse
            ? state.sessions.filter(s => s.courseId === editingCourse.id).sort((a, b) => a.index - b.index).map(s => ({
                id: s.id, index: s.index, title: s.title, startSec: s.startSec, endSec: s.endSec
            }))
            : [];

        const curPlaying = bridge && typeof bridge.getCurrentTrack === 'function' ? bridge.getCurrentTrack() : null;

        openModal(`
            <div class="sm-modal-head">
                <h3 class="sm-modal-title">${editingCourse ? `${smIcon('edit', 18, 'sm-ico-purple')} Edit Learn Plan` : `${smIcon('gradCap', 19, 'sm-ico-purple')} Create Learn Plan`}</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button>
            </div>

            ${!editingCourse ? `
                <div class="sm-filter-row" style="margin-bottom:12px;">
                    <button type="button" class="sm-chip${entryMode === 'search' ? ' active' : ''}" data-sm-entry="search">${smIcon('search', 14)} Search Tutorials</button>
                    <button type="button" class="sm-chip${entryMode === 'url' ? ' active' : ''}" data-sm-entry="url">${smIcon('link', 14)} Paste YouTube URL</button>
                    ${curPlaying && curPlaying.videoId ? `<button type="button" class="sm-chip" id="sm-use-current-btn">${smIcon('play', 12)} Use Current Video</button>` : ''}
                </div>

                <div id="sm-entry-search-pane"${entryMode === 'search' ? '' : ' hidden'}>
                    <div style="display:flex;gap:8px;">
                        <input type="search" class="sm-input" id="sm-plan-search-inp" placeholder="Search long tutorials (e.g. React full course, Python DSA)…">
                        <button type="button" class="sm-btn sm-btn-primary" id="sm-plan-search-go">Search</button>
                    </div>
                    <div class="sm-search-results" id="sm-plan-search-results">
                        <div style="font-size:0.78rem;color:#a1a1b5;padding:6px 2px;">Search any YouTube course or lecture — duration &amp; chapters auto-load when selected.</div>
                    </div>
                </div>

                <div id="sm-entry-url-pane"${entryMode === 'url' ? '' : ' hidden'}>
                    <div style="display:flex;gap:8px;">
                        <input type="url" class="sm-input" id="sm-plan-url-inp" placeholder="Paste YouTube watch URL or video ID…">
                        <button type="button" class="sm-btn sm-btn-primary" id="sm-plan-url-load">Load</button>
                    </div>
                </div>
            ` : ''}

            <div id="sm-plan-config-wrap"${selectedVideo ? '' : ' hidden'} style="margin-top:12px;">
                <div style="display:flex;gap:10px;align-items:center;padding:10px;border-radius:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(139,92,246,0.25);margin-bottom:12px;">
                    <img id="sm-plan-thumb" src="${selectedVideo ? escapeHtml(selectedVideo.thumbnail) : ''}" alt="" style="width:92px;aspect-ratio:16/9;border-radius:8px;object-fit:cover;flex-shrink:0;">
                    <div style="flex:1;min-width:0;">
                        <div style="font-size:0.75rem;color:#c4b5fd;" id="sm-plan-meta-status">Ready to split</div>
                        <div style="font-size:0.78rem;color:#a1a1b5;" id="sm-plan-channel">${selectedVideo ? escapeHtml(selectedVideo.channel) : ''}</div>
                    </div>
                </div>

                <div class="sm-field">
                    <label class="sm-label" for="sm-plan-title">Tutorial Title</label>
                    <input type="text" class="sm-input" id="sm-plan-title" value="${selectedVideo ? escapeHtml(selectedVideo.title) : ''}" maxlength="180">
                </div>

                <div class="sm-filter-grid-2 sm-field">
                    <div>
                        <label class="sm-label" for="sm-plan-dur">Total Video Duration (H:MM:SS or mins)</label>
                        <input type="text" class="sm-input" id="sm-plan-dur" value="${selectedVideo && selectedVideo.durationSec ? formatTime(selectedVideo.durationSec) : ''}" placeholder="e.g. 2:30:00 or 90">
                    </div>
                    <div>
                        <label class="sm-label">Split Method</label>
                        <div class="sm-filter-row">
                            <button type="button" class="sm-chip${splitMode === 'time' ? ' active' : ''}" data-sm-split="time">${smIcon('clock', 14)} Auto Time</button>
                            <button type="button" class="sm-chip${splitMode === 'chapters' ? ' active' : ''}" data-sm-split="chapters">${smIcon('list', 14)} Chapters</button>
                        </div>
                    </div>
                </div>

                <div id="sm-split-time-box"${splitMode === 'time' ? '' : ' hidden'} class="sm-field">
                    <label class="sm-label">Daily Session Duration</label>
                    <div class="sm-filter-row">
                        ${[5, 10, 15, 20, 30].map(m => `
                            <button type="button" class="sm-chip${chunkMin === m ? ' active' : ''}" data-sm-chunk="${m}">${m} min</button>
                        `).join('')}
                        <input type="number" class="sm-input" id="sm-chunk-custom" min="1" max="180" value="${chunkMin}" style="width:84px;padding:5px 8px;" title="Custom minutes">
                    </div>
                </div>

                <div id="sm-split-chapters-box"${splitMode === 'chapters' ? '' : ' hidden'} class="sm-field">
                    <label class="sm-label" for="sm-chapters-paste">Paste YouTube Chapters / Timestamps (1 per line, e.g. 00:00 Intro)</label>
                    <textarea class="sm-textarea" id="sm-chapters-paste" placeholder="00:00 Introduction&#10;12:30 Setup &amp; Architecture&#10;28:45 Core Concepts"></textarea>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                        <span style="font-size:0.72rem;color:#a1a1b5;" id="sm-chapters-hint">Auto-loaded chapters appear here when available.</span>
                        <button type="button" class="sm-btn sm-btn-sm" id="sm-chapters-parse-btn">Apply Chapters</button>
                    </div>
                </div>

                <div class="sm-preview-box">
                    <div class="sm-preview-summary" id="sm-preview-summary">Previewing sessions…</div>
                    <div class="sm-preview-list" id="sm-preview-list"></div>
                </div>

                <button type="button" class="sm-details-toggle" id="sm-adv-toggle">▸ Schedule &amp; Goal Options (Optional)</button>
                <div id="sm-adv-box" hidden style="padding:10px;border-radius:12px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.08);margin-bottom:10px;">
                    <div class="sm-field">
                        <label class="sm-label">Preferred Study Days</label>
                        <div class="sm-days-grid" id="sm-pref-days">
                            ${DAY_NAMES.map((dn, idx) => `
                                <button type="button" class="sm-day-pill${preferredDays.includes(idx) ? ' active' : ''}" data-sm-day="${idx}">${dn}</button>
                            `).join('')}
                        </div>
                    </div>
                    <div class="sm-filter-grid-2 sm-field">
                        <div>
                            <label class="sm-label" for="sm-plan-goal">Daily Learning Goal (min)</label>
                            <input type="number" class="sm-input" id="sm-plan-goal" min="5" max="360" value="${dailyGoalMin}">
                        </div>
                        <div>
                            <label class="sm-label" for="sm-plan-target">Target Completion Date</label>
                            <input type="date" class="sm-input" id="sm-plan-target" value="${editingCourse ? escapeHtml(editingCourse.targetDate || '') : ''}">
                        </div>
                    </div>
                    <div class="sm-field" style="margin-bottom:0;">
                        <label class="sm-label" for="sm-plan-notes">Plan Notes</label>
                        <textarea class="sm-textarea" id="sm-plan-notes" placeholder="Why you're learning this, project ideas…">${editingCourse ? escapeHtml(editingCourse.planNotes || '') : ''}</textarea>
                    </div>
                </div>

                <div class="sm-modal-footer">
                    <button type="button" class="sm-btn" data-sm-close-modal>Cancel</button>
                    <button type="button" class="sm-btn sm-btn-primary" id="sm-plan-save-btn">${editingCourse ? `${smIcon('check', 14)} Save Changes` : `${smIcon('plus', 14)} Create Learn Plan`}</button>
                </div>
            </div>
        `, (modal) => {
            const cfgWrap = modal.querySelector('#sm-plan-config-wrap');
            const thumbEl = modal.querySelector('#sm-plan-thumb');
            const statusEl = modal.querySelector('#sm-plan-meta-status');
            const chEl = modal.querySelector('#sm-plan-channel');
            const titleInp = modal.querySelector('#sm-plan-title');
            const durInp = modal.querySelector('#sm-plan-dur');
            const chunkCustom = modal.querySelector('#sm-chunk-custom');
            const chPaste = modal.querySelector('#sm-chapters-paste');
            const chHint = modal.querySelector('#sm-chapters-hint');
            const previewSummary = modal.querySelector('#sm-preview-summary');
            const previewList = modal.querySelector('#sm-preview-list');

            const getDurationSecInput = () => {
                const raw = durInp.value.trim();
                if (!raw) return selectedVideo && selectedVideo.durationSec ? selectedVideo.durationSec : 1800;
                if (/^\d+$/.test(raw)) return Math.max(60, parseInt(raw, 10) * 60);
                const parsed = parseTimestampToSec(raw);
                return parsed >= 60 ? parsed : (selectedVideo && selectedVideo.durationSec ? selectedVideo.durationSec : 1800);
            };

            const rebuildDraftSessions = (keepExisting = false) => {
                const durSec = getDurationSecInput();
                if (!keepExisting) {
                    if (splitMode === 'chapters') {
                        const parsed = parseChaptersText(chPaste.value, durSec);
                        draftSessions = parsed.length ? parsed : splitByTime(durSec, chunkMin);
                    } else {
                        draftSessions = splitByTime(durSec, chunkMin);
                    }
                }
                const daysPerWeek = Math.max(1, preferredDays.length);
                const sessionsPerDay = Math.max(1, Math.floor((Number(modal.querySelector('#sm-plan-goal').value) || chunkMin) / Math.max(1, chunkMin)));
                const estActiveDays = Math.max(1, Math.ceil(draftSessions.length / sessionsPerDay));
                const estCalDays = Math.ceil((estActiveDays / daysPerWeek) * 7);

                previewSummary.innerHTML = `
                    <span class="sm-inline-meta">${smIcon('clock', 14)} ${formatTime(durSec)}</span>
                    <span class="sm-inline-meta">${smIcon('layers', 14)} ${draftSessions.length} session${draftSessions.length === 1 ? '' : 's'}</span>
                    <span class="sm-inline-meta">${smIcon('calendar', 14)} ~${estActiveDays} study day${estActiveDays === 1 ? '' : 's'}${daysPerWeek < 7 ? ` (~${estCalDays} calendar days)` : ''}</span>
                `;
                previewList.innerHTML = draftSessions.map((s, i) => `
                    <div class="sm-preview-edit-row" data-sm-edit-idx="${i}">
                        <span style="color:#a1a1b5;font-weight:700;">#${i + 1}</span>
                        <input type="text" data-sm-fld="title" value="${escapeHtml(s.title)}" aria-label="Session ${i + 1} title">
                        <input type="text" data-sm-fld="start" value="${formatTime(s.startSec)}" aria-label="Start time">
                        <input type="text" data-sm-fld="end" value="${formatTime(s.endSec)}" aria-label="End time">
                    </div>
                `).join('');

                previewList.querySelectorAll('.sm-preview-edit-row').forEach(row => {
                    const idx = Number(row.dataset.smEditIdx);
                    row.querySelector('[data-sm-fld="title"]').addEventListener('input', (e) => {
                        if (draftSessions[idx]) draftSessions[idx].title = e.target.value;
                    });
                    row.querySelector('[data-sm-fld="start"]').addEventListener('change', (e) => {
                        const sec = parseTimestampToSec(e.target.value);
                        if (sec >= 0 && draftSessions[idx]) draftSessions[idx].startSec = sec;
                    });
                    row.querySelector('[data-sm-fld="end"]').addEventListener('change', (e) => {
                        const sec = parseTimestampToSec(e.target.value);
                        if (sec > 0 && draftSessions[idx]) draftSessions[idx].endSec = sec;
                    });
                });
            };

            let metaFetchPromise = null;
            const selectVideoForPlan = async (vidObj) => {
                const saveBtn = modal.querySelector('#sm-plan-save-btn');
                const initialTitle = isPlaceholderTitle(vidObj.title, vidObj.videoId) ? '' : vidObj.title;
                selectedVideo = {
                    videoId: vidObj.videoId,
                    title: initialTitle,
                    channel: vidObj.channel || 'YouTube',
                    durationSec: Number(vidObj.durationSec) || parseTimestampToSec(vidObj.duration) || 0,
                    thumbnail: vidObj.thumbnail || `https://i.ytimg.com/vi/${vidObj.videoId}/hqdefault.jpg`,
                    chapters: []
                };
                cfgWrap.removeAttribute('hidden');
                thumbEl.src = selectedVideo.thumbnail;
                chEl.textContent = selectedVideo.channel;
                titleInp.value = initialTitle;
                titleInp.placeholder = 'Fetching exact video title…';
                durInp.value = selectedVideo.durationSec ? formatTime(selectedVideo.durationSec) : '30:00';
                statusEl.textContent = 'Fetching exact video title, duration & chapters…';
                if (saveBtn && !initialTitle) saveBtn.disabled = true;
                rebuildDraftSessions(false);

                const p = fetchVideoMetaFromApi(selectedVideo.videoId);
                metaFetchPromise = p;
                const meta = await p;
                if (saveBtn) saveBtn.disabled = false;
                if (!selectedVideo || selectedVideo.videoId !== vidObj.videoId) return;
                if (meta) {
                    if (meta.embeddable === false) {
                        statusEl.textContent = '⚠️ Embed restricted by creator — may not play in Sonora';
                    }
                    if (meta.title && isPlaceholderTitle(titleInp.value, selectedVideo.videoId)) {
                        titleInp.value = meta.title;
                        selectedVideo.title = meta.title;
                    }
                    if (meta.channel) {
                        chEl.textContent = meta.channel;
                        selectedVideo.channel = meta.channel;
                    }
                    if (meta.durationSec > 0) {
                        selectedVideo.durationSec = meta.durationSec;
                        durInp.value = formatTime(meta.durationSec);
                    }
                    if (Array.isArray(meta.chapters) && meta.chapters.length >= 2) {
                        selectedVideo.chapters = meta.chapters;
                        chPaste.value = meta.chapters.map(c => `${formatTime(c.startSec)} ${c.title}`).join('\n');
                        chHint.textContent = `✨ Auto-detected ${meta.chapters.length} YouTube chapters! Switch to Chapters tab to use them.`;
                        statusEl.textContent = `✨ ${meta.chapters.length} chapters found · ${formatTime(selectedVideo.durationSec)}`;
                    } else if (meta.embeddable !== false) {
                        statusEl.textContent = `Ready · ${formatTime(selectedVideo.durationSec || getDurationSecInput())} (no chapters in description — using time split)`;
                    }
                    rebuildDraftSessions(false);
                } else {
                    if (!titleInp.value) titleInp.value = `Tutorial (${selectedVideo.videoId})`;
                    statusEl.textContent = selectedVideo.durationSec
                        ? `Ready · ${formatTime(selectedVideo.durationSec)}`
                        : 'Enter video duration (e.g. 1:30:00 or 90) or paste chapters';
                }
                titleInp.placeholder = 'Enter tutorial title…';
            };

            // Entry tabs (Search vs URL vs Current Video)
            modal.querySelectorAll('[data-sm-entry]').forEach(btn => {
                btn.addEventListener('click', () => {
                    entryMode = btn.dataset.smEntry;
                    modal.querySelectorAll('[data-sm-entry]').forEach(b => b.classList.toggle('active', b.dataset.smEntry === entryMode));
                    const sp = modal.querySelector('#sm-entry-search-pane');
                    const up = modal.querySelector('#sm-entry-url-pane');
                    if (sp) sp.hidden = entryMode !== 'search';
                    if (up) up.hidden = entryMode !== 'url';
                });
            });

            const curBtn = modal.querySelector('#sm-use-current-btn');
            if (curBtn && curPlaying) {
                curBtn.addEventListener('click', () => selectVideoForPlan(curPlaying));
            }

            // Live Tutorial Search right inside Create Plan modal!
            const runPlanSearch = async () => {
                const q = (modal.querySelector('#sm-plan-search-inp').value || '').trim();
                const resBox = modal.querySelector('#sm-plan-search-results');
                if (!q || !resBox) return;
                resBox.innerHTML = '<div style="font-size:0.8rem;color:#c4b5fd;padding:8px;">Searching tutorials…</div>';
                try {
                    const items = bridge && typeof bridge.searchVideos === 'function'
                        ? await bridge.searchVideos(q)
                        : [];
                    const videosOnly = (items || []).filter(v => v && v.videoId && !v.isPlaylist).slice(0, 12);
                    if (!videosOnly.length) {
                        resBox.innerHTML = '<div style="font-size:0.8rem;color:#a1a1b5;padding:8px;">No matching videos found. Try another keyword or paste a YouTube URL.</div>';
                        return;
                    }
                    resBox.innerHTML = '';
                    videosOnly.forEach(v => {
                        const hit = document.createElement('button');
                        hit.type = 'button';
                        hit.className = 'sm-search-hit';
                        hit.innerHTML = `
                            <img src="${escapeHtml(v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                            <div style="flex:1;min-width:0;">
                                <div style="font-size:0.82rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(v.title)}</div>
                                <div style="font-size:0.72rem;color:#a1a1b5;margin-top:2px;">${escapeHtml(v.channel || 'YouTube')}${v.duration ? ` · ⏱ ${escapeHtml(v.duration)}` : ''}</div>
                            </div>
                        `;
                        hit.addEventListener('click', () => selectVideoForPlan(v));
                        resBox.appendChild(hit);
                    });
                } catch {
                    resBox.innerHTML = '<div style="font-size:0.8rem;color:#fca5a5;padding:8px;">Search failed — check connection or paste a YouTube URL.</div>';
                }
            };

            const sGo = modal.querySelector('#sm-plan-search-go');
            const sInp = modal.querySelector('#sm-plan-search-inp');
            if (sGo) sGo.addEventListener('click', runPlanSearch);
            if (sInp) {
                sInp.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); runPlanSearch(); }
                });
            }

            const uLoad = modal.querySelector('#sm-plan-url-load');
            const uInp = modal.querySelector('#sm-plan-url-inp');
            if (uLoad && uInp) {
                uLoad.addEventListener('click', () => {
                    const vid = extractYouTubeVideoId(uInp.value);
                    if (!vid) { notify('Please paste a valid YouTube video URL'); return; }
                    selectVideoForPlan({ videoId: vid, title: '', channel: 'YouTube', durationSec: 0 });
                });
            }

            // Split Mode & Chunk Size controls
            modal.querySelectorAll('[data-sm-split]').forEach(btn => {
                btn.addEventListener('click', () => {
                    splitMode = btn.dataset.smSplit;
                    modal.querySelectorAll('[data-sm-split]').forEach(b => b.classList.toggle('active', b.dataset.smSplit === splitMode));
                    modal.querySelector('#sm-split-time-box').hidden = splitMode !== 'time';
                    modal.querySelector('#sm-split-chapters-box').hidden = splitMode !== 'chapters';
                    rebuildDraftSessions(false);
                });
            });

            modal.querySelectorAll('[data-sm-chunk]').forEach(btn => {
                btn.addEventListener('click', () => {
                    chunkMin = Number(btn.dataset.smChunk) || 15;
                    chunkCustom.value = chunkMin;
                    modal.querySelectorAll('[data-sm-chunk]').forEach(b => b.classList.toggle('active', Number(b.dataset.smChunk) === chunkMin));
                    rebuildDraftSessions(false);
                });
            });

            chunkCustom.addEventListener('input', () => {
                const v = Math.max(1, Math.min(180, parseInt(chunkCustom.value, 10) || 15));
                chunkMin = v;
                modal.querySelectorAll('[data-sm-chunk]').forEach(b => b.classList.toggle('active', Number(b.dataset.smChunk) === v));
                rebuildDraftSessions(false);
            });

            durInp.addEventListener('change', () => rebuildDraftSessions(false));
            modal.querySelector('#sm-chapters-parse-btn').addEventListener('click', () => {
                const parsed = parseChaptersText(chPaste.value, getDurationSecInput());
                if (!parsed.length) {
                    notify('No valid timestamps found (use format like 00:00 Intro)');
                    return;
                }
                draftSessions = parsed;
                rebuildDraftSessions(true);
                notify(`Parsed ${parsed.length} chapters ✓`);
            });

            // Collapsible Advanced Settings
            const advToggle = modal.querySelector('#sm-adv-toggle');
            const advBox = modal.querySelector('#sm-adv-box');
            advToggle.addEventListener('click', () => {
                const willOpen = advBox.hidden;
                advBox.hidden = !willOpen;
                advToggle.textContent = willOpen ? '▾ Schedule & Goal Options (Optional)' : '▸ Schedule & Goal Options (Optional)';
            });

            modal.querySelectorAll('[data-sm-day]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const d = Number(btn.dataset.smDay);
                    if (preferredDays.includes(d)) {
                        if (preferredDays.length > 1) preferredDays = preferredDays.filter(x => x !== d);
                    } else {
                        preferredDays.push(d);
                    }
                    btn.classList.toggle('active', preferredDays.includes(d));
                    rebuildDraftSessions(true);
                });
            });

            // Save / Create Plan
            modal.querySelector('#sm-plan-save-btn').addEventListener('click', async () => {
                if (!selectedVideo || !selectedVideo.videoId) {
                    notify('Select or load a video first');
                    return;
                }
                if (metaFetchPromise && isPlaceholderTitle(titleInp.value, selectedVideo.videoId)) {
                    try { await metaFetchPromise; } catch {}
                }
                const title = (titleInp.value || '').trim() || selectedVideo.title || `Tutorial (${selectedVideo.videoId})`;
                const totalDurSec = getDurationSecInput();
                if (!draftSessions.length) rebuildDraftSessions(false);

                // Validate session timestamps
                const cleanSessions = draftSessions
                    .map((s, idx) => ({
                        id: s.id || uid('sess'),
                        index: idx + 1,
                        title: String(s.title || `Part ${idx + 1}`).trim().slice(0, 140),
                        startSec: Math.max(0, Math.floor(Number(s.startSec) || 0)),
                        endSec: Math.max(10, Math.floor(Number(s.endSec) || 600))
                    }))
                    .filter(s => s.endSec > s.startSec)
                    .sort((a, b) => a.startSec - b.startSec)
                    .map((s, idx) => ({ ...s, index: idx + 1 }));

                if (!cleanSessions.length) {
                    notify('Check session start/end timestamps — at least 1 valid session required');
                    return;
                }

                const goalVal = Math.max(5, Math.min(360, parseInt(modal.querySelector('#sm-plan-goal').value, 10) || 15));
                const targetDate = modal.querySelector('#sm-plan-target').value || '';
                const planNotes = (modal.querySelector('#sm-plan-notes').value || '').trim().slice(0, 1000);
                const now = Date.now();

                if (editingCourse) {
                    editingCourse.title = title;
                    editingCourse.totalDurationSec = totalDurSec;
                    editingCourse.chunkMin = chunkMin;
                    editingCourse.splitMode = splitMode;
                    editingCourse.preferredDays = [...preferredDays];
                    editingCourse.dailyGoalMin = goalVal;
                    editingCourse.targetDate = targetDate;
                    editingCourse.planNotes = planNotes;
                    editingCourse.updatedAt = now;

                    // Preserve completion status for matching session IDs
                    const oldMap = new Map(state.sessions.filter(s => s.courseId === editingCourse.id).map(s => [s.id, s]));
                    state.sessions = state.sessions.filter(s => s.courseId !== editingCourse.id);
                    cleanSessions.forEach(cs => {
                        const prev = oldMap.get(cs.id);
                        state.sessions.push({
                            ...cs,
                            courseId: editingCourse.id,
                            status: prev ? prev.status : 'pending',
                            watchedSec: prev ? prev.watchedSec : 0,
                            lastPosSec: prev ? prev.lastPosSec : cs.startSec,
                            completedAt: prev ? prev.completedAt : null,
                            revisionCount: prev ? prev.revisionCount : 0
                        });
                    });
                    notify('Study plan updated ✓');
                } else {
                    const courseId = uid('crs');
                    state.courses.unshift({
                        id: courseId,
                        videoId: selectedVideo.videoId,
                        title,
                        channel: selectedVideo.channel || 'YouTube',
                        thumbnail: selectedVideo.thumbnail,
                        totalDurationSec: totalDurSec,
                        chunkMin,
                        splitMode,
                        preferredDays: [...preferredDays],
                        dailyGoalMin: goalVal,
                        targetDate,
                        planNotes,
                        status: 'active',
                        createdAt: now,
                        updatedAt: now
                    });
                    cleanSessions.forEach(cs => {
                        state.sessions.push({
                            ...cs,
                            courseId,
                            status: 'pending',
                            watchedSec: 0,
                            lastPosSec: cs.startSec,
                            completedAt: null,
                            revisionCount: 0
                        });
                    });
                    expandedCourseIds.add(courseId);
                    notify(`🎓 Study Plan created (${cleanSessions.length} sessions)!`);
                }

                state.preferences.dailyGoalMin = goalVal;
                state.preferences.defaultChunkMin = chunkMin;
                saveAndRefresh(true);
                closeModal();
            });

            // Initialize preview immediately if editing or prefilled from player
            if (editingCourse) {
                rebuildDraftSessions(true);
            } else if (selectedVideo) {
                selectVideoForPlan(selectedVideo);
            }
        });
    };

    // ========================================================================
    // 8. CSV EXPORTS (All Logs, Single Tutorial History, Notes)
    // ========================================================================

    const exportAllLogsCsv = () => {
        if (!state.dailyLogs.length) { notify('No learning logs to export yet'); return; }
        const headers = ['Date', 'Tutorial', 'Session', 'Time Range', 'Duration (min)', 'Genuine Watched (min)', 'Notes', 'Status'];
        const rows = state.dailyLogs.map(l => [
            l.date,
            l.courseTitle,
            `Part ${l.sessionIndex}: ${l.sessionTitle}`,
            `${formatTime(l.startSec)} - ${formatTime(l.endSec)}`,
            l.durationMin,
            Math.round((l.actualWatchedSec || 0) / 60),
            l.note || '',
            l.status
        ]);
        downloadTextFile(`sonora-study-logs-${getLocalDateStr()}.csv`, buildCsv(headers, rows));
        notify('Exported all learning logs (CSV) ⬇️');
    };

    const exportCourseHistoryCsv = (courseId) => {
        const course = state.courses.find(c => c.id === courseId);
        if (!course) return;
        const sessions = state.sessions.filter(s => s.courseId === courseId).sort((a, b) => a.index - b.index);
        const headers = ['Part', 'Session Title', 'Time Range', 'Status', 'Watched (min)', 'Completed Date', 'Notes'];
        const rows = sessions.map(s => {
            const noteObj = state.notes.find(n => n.sessionId === s.id && n.timestampSec == null);
            return [
                `Part ${s.index}`,
                s.title,
                `${formatTime(s.startSec)} - ${formatTime(s.endSec)}`,
                s.status,
                Math.round((s.watchedSec || 0) / 60),
                s.completedAt ? getLocalDateStr(new Date(s.completedAt)) : '',
                noteObj ? noteObj.text : ''
            ];
        });
        const safeSlug = course.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'tutorial';
        downloadTextFile(`sonora-study-${safeSlug}.csv`, buildCsv(headers, rows));
        notify(`Exported ${course.title} CSV ⬇️`);
    };

    const exportNotesCsv = () => {
        if (!state.notes.length && !state.bookmarks.length) { notify('No notes or bookmarks to export yet'); return; }
        const headers = ['Type', 'Tutorial', 'Session', 'Timestamp', 'Content', 'Date'];
        const rows = [
            ...state.notes.map(n => [
                n.timestampSec != null ? 'Timestamp Note' : 'Session Note',
                n.courseTitle,
                n.sessionTitle || '',
                n.timestampSec != null ? formatTime(n.timestampSec) : '',
                n.text,
                getLocalDateStr(new Date(n.updatedAt || n.createdAt))
            ]),
            ...state.bookmarks.map(b => [
                'Bookmark',
                b.courseTitle,
                b.sessionTitle || '',
                formatTime(b.timestampSec),
                b.label,
                getLocalDateStr(new Date(b.createdAt))
            ])
        ];
        downloadTextFile(`sonora-study-notes-${getLocalDateStr()}.csv`, buildCsv(headers, rows));
        notify('Exported notes & bookmarks (CSV) ⬇️');
    };

    // ========================================================================
    // 9. DASHBOARD RENDERING (4 CLEAN TABS)
    // ========================================================================

    const getCourseProgress = (courseId) => {
        const list = state.sessions.filter(s => s.courseId === courseId).sort((a, b) => a.index - b.index);
        const done = list.filter(s => s.status === 'completed').length;
        const pct = list.length ? Math.round((done / list.length) * 100) : 0;
        const nextPending = list.find(s => s.status === 'in_progress') || list.find(s => s.status === 'pending') || null;
        return { total: list.length, done, pct, nextPending, sessions: list };
    };

    const renderOverviewTab = (container) => {
        const todayStr = getLocalDateStr();
        const minsByDate = getMinutesByDate(state);
        const todayMin = minsByDate.get(todayStr) || 0;
        const goalMin = state.preferences.dailyGoalMin || 15;
        const goalPct = Math.min(100, Math.round((todayMin / goalMin) * 100));
        const completedTutorials = state.courses.filter(c => c.status === 'completed').length;

        // 1. Compact Stats Grid (4 cards covering all 6 metrics cleanly)
        const remainingToGoal = Math.max(0, goalMin - todayMin);
        const statsHtml = `
            <div class="sm-stats-grid">
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Current Streak</span>${smIcon('flame', 16, 'sm-ico-amber')}</div>
                    <div class="sm-stat-val">${state.stats.currentStreak} ${state.stats.currentStreak === 1 ? 'Day' : 'Days'}</div>
                    <div class="sm-stat-sub">Longest: ${state.stats.longestStreak} days${remainingToGoal > 0 && todayMin > 0 ? ` · ${remainingToGoal}m left today` : ''}</div>
                </div>
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Today's Goal</span>${smIcon('target', 16, 'sm-ico-pink')}</div>
                    <div class="sm-stat-val">${todayMin} / ${goalMin}m</div>
                    <div class="sm-progress-track" style="margin-top:4px;"><div class="sm-progress-fill" style="width:${goalPct}%"></div></div>
                </div>
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Total Learned</span>${smIcon('clock', 16, 'sm-ico-purple')}</div>
                    <div class="sm-stat-val">${formatHoursLabel(state.stats.totalWatchedSec)}</div>
                    <div class="sm-stat-sub">${state.stats.totalSessionsCompleted} sessions done</div>
                </div>
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Tutorials</span>${smIcon('gradCap', 16, 'sm-ico-green')}</div>
                    <div class="sm-stat-val">${completedTutorials} / ${state.courses.length}</div>
                    <div class="sm-stat-sub">${completedTutorials} completed</div>
                </div>
            </div>
        `;

        // 2. Continue Learning Hero
        const activeCourses = state.courses.filter(c => c.status === 'active');
        let continueItem = null;
        for (const c of activeCourses) {
            const p = getCourseProgress(c.id);
            if (p.nextPending) {
                continueItem = { course: c, prog: p, session: p.nextPending };
                break;
            }
        }

        const continueHtml = continueItem ? `
            <div class="sm-continue-hero">
                <img class="sm-continue-thumb" src="${escapeHtml(continueItem.course.thumbnail)}" alt="" referrerpolicy="no-referrer">
                <div class="sm-continue-body">
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                        <span class="sm-pill">${smIcon('play', 11)} Continue Learning</span>
                        <span class="sm-pill sm-pill-green">${continueItem.prog.done}/${continueItem.prog.total} Parts (${continueItem.prog.pct}%)</span>
                    </div>
                    <div class="sm-continue-title">${escapeHtml(continueItem.course.title)}</div>
                    <div class="sm-continue-sub">
                        Next: <strong>Part ${continueItem.session.index} — ${escapeHtml(continueItem.session.title)}</strong>
                        (${formatTime(continueItem.session.startSec)} – ${formatTime(continueItem.session.endSec)})
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="sm-btn sm-btn-primary" id="sm-hero-resume">${smIcon('play', 12)} Start Part ${continueItem.session.index}</button>
                        <button type="button" class="sm-btn" id="sm-hero-all-parts">${smIcon('list', 14)} View Parts</button>
                    </div>
                </div>
            </div>
        ` : `
            <div class="sm-empty" style="margin-bottom:16px;">
                <div class="sm-empty-icon">${smIcon('gradCap', 34, 'sm-ico-purple')}</div>
                <div class="sm-empty-title">Start your first Learning Streak</div>
                <div class="sm-empty-sub">Search any long YouTube tutorial or tap the Learn icon inside Sonora's player to split it into short daily sessions.</div>
                <button type="button" class="sm-btn sm-btn-primary" id="sm-empty-create-btn">${smIcon('plus', 15)} Create Learn Plan</button>
            </div>
        `;

        // 3. Weekly Summary + Upcoming Sessions (compact 2-col row)
        const weekDays = [];
        for (let i = 6; i >= 0; i--) {
            const dStr = addDays(todayStr, -i);
            const dt = parseDateStr(dStr);
            weekDays.push({ date: dStr, label: DAY_NAMES[dt.getDay()], mins: minsByDate.get(dStr) || 0 });
        }
        const weekTotalMin = weekDays.reduce((s, d) => s + d.mins, 0);
        const maxWeekMin = Math.max(goalMin, ...weekDays.map(d => d.mins), 10);

        const upcomingList = [];
        for (const c of activeCourses) {
            const p = getCourseProgress(c.id);
            const next2 = p.sessions.filter(s => s.status !== 'completed').slice(0, 2);
            next2.forEach(s => upcomingList.push({ course: c, session: s }));
        }

        const recentLogs = state.dailyLogs.slice(0, 4);

        // 4. My Tutorials (Filtered)
        const filteredCourses = courseFilter === 'all'
            ? state.courses
            : state.courses.filter(c => c.status === courseFilter);

        container.innerHTML = `
            ${statsHtml}
            ${continueHtml}
            <div class="sm-card">
                <div class="sm-card-head">
                    <h3 class="sm-card-title">${smIcon('layers', 17, 'sm-ico-purple')} My Tutorials</h3>
                    <div class="sm-filter-row">
                        ${['active', 'completed', 'paused', 'archived', 'all'].map(f => `
                            <button type="button" class="sm-chip${courseFilter === f ? ' active' : ''}" data-sm-cfilter="${f}">
                                ${f[0].toUpperCase() + f.slice(1)} (${f === 'all' ? state.courses.length : state.courses.filter(c => c.status === f).length})
                            </button>
                        `).join('')}
                    </div>
                </div>
                ${filteredCourses.length ? `<div class="sm-course-list" id="sm-course-list"></div>` : `
                    <div class="sm-empty">
                        <div class="sm-empty-sub" style="margin:0;">No ${courseFilter} tutorials yet.</div>
                    </div>
                `}
            </div>
            <div class="sm-grid-2">
                <div class="sm-card">
                    <div class="sm-card-head">
                        <h3 class="sm-card-title">${smIcon('chart', 17, 'sm-ico-purple')} Weekly Summary</h3>
                        <span class="sm-pill">${weekTotalMin} min this week</span>
                    </div>
                    <div class="sm-bars-chart">
                        ${weekDays.map(d => `
                            <div class="sm-bar-col">
                                <span class="sm-bar-val">${d.mins ? d.mins + 'm' : ''}</span>
                                <div class="sm-bar-stick" style="height:${Math.max(4, Math.round((d.mins / maxWeekMin) * 100))}%"></div>
                                <span class="sm-bar-lbl">${d.label}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
                <div class="sm-card">
                    <div class="sm-card-head">
                        <h3 class="sm-card-title">${smIcon('calendar', 17, 'sm-ico-purple')} Upcoming &amp; Recent</h3>
                    </div>
                    ${upcomingList.slice(0, 3).map(u => `
                        <div class="sm-session-row" style="margin-bottom:6px;">
                            <div class="sm-session-row-left">
                                <span class="sm-pill">Part ${u.session.index}</span>
                                <div style="min-width:0;">
                                    <div class="sm-session-row-title">${escapeHtml(u.course.title)}</div>
                                    <div class="sm-session-row-time">${escapeHtml(u.session.title)} · ${formatTime(u.session.startSec)}–${formatTime(u.session.endSec)}</div>
                                </div>
                            </div>
                            <button type="button" class="sm-btn sm-btn-sm sm-btn-primary" data-sm-start-c="${u.course.id}" data-sm-start-s="${u.session.id}" aria-label="Play part">${smIcon('play', 12)}</button>
                        </div>
                    `).join('') || '<div style="font-size:0.8rem;color:#a1a1b5;margin-bottom:8px;">No upcoming sessions queued.</div>'}
                    ${recentLogs.length ? `
                        <div style="font-size:0.74rem;font-weight:700;color:#c4b5fd;margin:10px 0 6px;">Recent Activity</div>
                        ${recentLogs.map(l => `
                            <div style="font-size:0.76rem;color:#d4d4e8;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.06);display:flex;justify-content:space-between;gap:8px;align-items:center;">
                                <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${smIcon('checkCircle', 13, 'sm-ico-green')}<span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(l.courseTitle)} · P${l.sessionIndex}</span></span>
                                <span style="color:#a1a1b5;white-space:nowrap;">${l.date} (${l.durationMin}m)</span>
                            </div>
                        `).join('')}
                    ` : ''}
                </div>
            </div>
        `;

        // Bind Hero buttons
        const resumeBtn = container.querySelector('#sm-hero-resume');
        if (resumeBtn && continueItem) {
            resumeBtn.addEventListener('click', () => startStudySession(continueItem.course.id, continueItem.session.id));
        }
        const allPartsBtn = container.querySelector('#sm-hero-all-parts');
        if (allPartsBtn && continueItem) {
            allPartsBtn.addEventListener('click', () => {
                expandedCourseIds.add(continueItem.course.id);
                renderDashboard(mountEl);
            });
        }
        const emptyCreate = container.querySelector('#sm-empty-create-btn');
        if (emptyCreate) emptyCreate.addEventListener('click', () => openPlanModal());

        container.querySelectorAll('[data-sm-cfilter]').forEach(btn => {
            btn.addEventListener('click', () => {
                courseFilter = btn.dataset.smCfilter;
                renderDashboard(mountEl);
            });
        });

        container.querySelectorAll('[data-sm-start-c]').forEach(btn => {
            btn.addEventListener('click', () => startStudySession(btn.dataset.smStartC, btn.dataset.smStartS));
        });

        // Render Course Cards
        const listEl = container.querySelector('#sm-course-list');
        if (listEl) {
            filteredCourses.forEach(course => {
                const prog = getCourseProgress(course.id);
                const isExpanded = expandedCourseIds.has(course.id);
                const card = document.createElement('article');
                card.className = 'sm-course-card';
                card.innerHTML = `
                    <div class="sm-course-top">
                        <img class="sm-course-thumb" src="${escapeHtml(course.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                        <div class="sm-course-info">
                            <div class="sm-course-title">${escapeHtml(course.title)}</div>
                            <div class="sm-course-meta">${escapeHtml(course.channel)} · ${formatTime(course.totalDurationSec)} · ${course.chunkMin}m/part</div>
                            <div style="display:flex;gap:6px;margin-top:5px;flex-wrap:wrap;">
                                <span class="sm-pill ${course.status === 'completed' ? 'sm-pill-green' : course.status === 'paused' ? 'sm-pill-amber' : ''}">${course.status.toUpperCase()}</span>
                                <span class="sm-pill">${prog.done}/${prog.total} done (${prog.pct}%)</span>
                            </div>
                        </div>
                    </div>
                    <div class="sm-progress-track"><div class="sm-progress-fill" style="width:${prog.pct}%"></div></div>
                    <div class="sm-course-actions">
                        ${prog.nextPending && course.status === 'active'
                            ? `<button type="button" class="sm-btn sm-btn-sm sm-btn-primary" data-sm-act="play-next">${smIcon('play', 11)} Part ${prog.nextPending.index}</button>`
                            : ''}
                        <button type="button" class="sm-btn sm-btn-sm" data-sm-act="toggle-parts">${isExpanded ? `${smIcon('chevUp', 13)} Hide Parts` : `${smIcon('chevDown', 13)} Parts (${prog.total})`}</button>
                        <button type="button" class="sm-btn sm-btn-sm" data-sm-act="edit" title="Edit Plan" aria-label="Edit Plan">${smIcon('edit', 13)}</button>
                        <button type="button" class="sm-btn sm-btn-sm" data-sm-act="pause">${course.status === 'paused' ? `${smIcon('play', 11)} Resume` : `${smIcon('pause', 11)} Pause`}</button>
                        <button type="button" class="sm-btn sm-btn-sm" data-sm-act="csv" title="Export Tutorial CSV">${smIcon('download', 13)} CSV</button>
                        <button type="button" class="sm-btn sm-btn-sm" data-sm-act="archive">${smIcon('archive', 13)} ${course.status === 'archived' ? 'Unarchive' : 'Archive'}</button>
                        <button type="button" class="sm-btn sm-btn-sm sm-btn-danger" data-sm-act="delete" title="Delete Plan" aria-label="Delete Plan">${smIcon('trash', 13)}</button>
                    </div>
                    ${isExpanded ? `
                        <div class="sm-sessions-drawer">
                            ${prog.sessions.map(s => `
                                <div class="sm-session-row${s.status === 'completed' ? ' is-done' : ''}">
                                    <div class="sm-session-row-left">
                                        ${s.status === 'completed' ? smIcon('checkCircle', 15, 'sm-ico-green') : s.status === 'in_progress' ? smIcon('clock', 15, 'sm-ico-amber') : smIcon('circle', 15, 'sm-ico-muted')}
                                        <div style="min-width:0;">
                                            <div class="sm-session-row-title">Part ${s.index}: ${escapeHtml(s.title)}</div>
                                            <div class="sm-session-row-time">${formatTime(s.startSec)} – ${formatTime(s.endSec)}${s.completedAt ? ` · Done ${getLocalDateStr(new Date(s.completedAt))}` : ''}</div>
                                        </div>
                                    </div>
                                    <button type="button" class="sm-btn sm-btn-sm ${s.status === 'completed' ? '' : 'sm-btn-primary'}" data-sm-play-sess="${s.id}">
                                        ${s.status === 'completed' ? `${smIcon('repeat', 13)} Revise` : `${smIcon('play', 11)} Learn`}
                                    </button>
                                </div>
                            `).join('')}
                        </div>
                    ` : ''}
                `;

                const playNextBtn = card.querySelector('[data-sm-act="play-next"]');
                if (playNextBtn && prog.nextPending) {
                    playNextBtn.addEventListener('click', () => startStudySession(course.id, prog.nextPending.id));
                }
                card.querySelector('[data-sm-act="toggle-parts"]').addEventListener('click', () => {
                    if (expandedCourseIds.has(course.id)) expandedCourseIds.delete(course.id);
                    else expandedCourseIds.add(course.id);
                    renderDashboard(mountEl);
                });
                card.querySelector('[data-sm-act="edit"]').addEventListener('click', () => openPlanModal({ editCourseId: course.id }));
                card.querySelector('[data-sm-act="pause"]').addEventListener('click', () => {
                    course.status = course.status === 'paused' ? 'active' : 'paused';
                    course.updatedAt = Date.now();
                    saveAndRefresh(true);
                    notify(course.status === 'paused' ? 'Study plan paused ⏸' : 'Study plan resumed ▶');
                });
                card.querySelector('[data-sm-act="csv"]').addEventListener('click', () => exportCourseHistoryCsv(course.id));
                card.querySelector('[data-sm-act="archive"]').addEventListener('click', () => {
                    course.status = course.status === 'archived' ? 'active' : 'archived';
                    course.updatedAt = Date.now();
                    saveAndRefresh(true);
                    notify(course.status === 'archived' ? 'Archived tutorial 📦' : 'Restored tutorial to active');
                });
                card.querySelector('[data-sm-act="delete"]').addEventListener('click', () => {
                    confirmDialog(
                        'Delete Study Plan?',
                        `Delete "${course.title}" and its sessions? Your past daily calendar logs and unlocked achievements will remain preserved.`,
                        'Delete Plan',
                        () => {
                            if (activeRun && activeRun.courseId === course.id) stopActiveStudySession(false);
                            state.courses = state.courses.filter(c => c.id !== course.id);
                            state.sessions = state.sessions.filter(s => s.courseId !== course.id);
                            saveAndRefresh(true);
                            notify('Study plan deleted');
                        }
                    );
                });
                card.querySelectorAll('[data-sm-play-sess]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const s = prog.sessions.find(x => x.id === btn.dataset.smPlaySess);
                        if (s) startStudySession(course.id, s.id, { isRevision: s.status === 'completed' });
                    });
                });

                listEl.appendChild(card);
            });
        }
    };

    const renderCalendarAndLogsTab = (container) => {
        const todayStr = getLocalDateStr();
        const logsByDate = new Map();
        for (const l of state.dailyLogs) {
            if (!logsByDate.has(l.date)) logsByDate.set(l.date, []);
            logsByDate.get(l.date).push(l);
        }

        const firstDayOfMonth = new Date(calYear, calMonth, 1).getDay();
        const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
        const goalMin = state.preferences.dailyGoalMin || 15;

        const cells = [];
        for (let i = 0; i < firstDayOfMonth; i++) {
            cells.push(`<div class="sm-cal-cell is-empty"></div>`);
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const dStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dayLogs = logsByDate.get(dStr) || [];
            const mins = dayLogs.reduce((s, l) => s + (Number(l.durationMin) || 0), 0);
            const isFuture = dStr > todayStr;
            const isToday = dStr === todayStr;
            const isSelected = dStr === selectedCalDate;
            let lvl = '';
            if (mins > 0) {
                if (mins >= goalMin * 2) lvl = ' lvl-4';
                else if (mins >= goalMin) lvl = ' lvl-3';
                else if (mins >= Math.max(5, Math.floor(goalMin / 2))) lvl = ' lvl-2';
                else lvl = ' lvl-1';
            }
            cells.push(`
                <button type="button" class="sm-cal-cell${lvl}${isFuture ? ' is-future' : ''}${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}" data-sm-date="${dStr}">
                    <span class="sm-cal-day-num">${day}</span>
                    ${dayLogs.length ? `<span class="sm-cal-meta">${dayLogs.length}s · ${mins}m</span>` : '<span></span>'}
                </button>
            `);
        }

        const dayLogsSelected = logsByDate.get(selectedCalDate) || [];

        // Filtered & Sorted All Logs
        let filteredLogs = state.dailyLogs.filter(l => {
            if (logFilterCourse !== 'all' && l.courseId !== logFilterCourse) return false;
            if (logSearchQuery) {
                const hay = `${l.date} ${l.courseTitle} ${l.sessionTitle} ${l.note || ''}`.toLowerCase();
                if (!hay.includes(logSearchQuery.toLowerCase())) return false;
            }
            return true;
        });
        filteredLogs.sort((a, b) => {
            if (logSortBy === 'date_asc') return a.date.localeCompare(b.date) || (a.completedAt - b.completedAt);
            if (logSortBy === 'dur_desc') return (b.durationMin || 0) - (a.durationMin || 0);
            return b.date.localeCompare(a.date) || (b.completedAt - a.completedAt);
        });

        container.innerHTML = `
            <div class="sm-card">
                <div class="sm-card-head">
                    <div class="sm-filter-row">
                        <button type="button" class="sm-chip${logsSubView === 'calendar' ? ' active' : ''}" data-sm-lview="calendar">${smIcon('calendar', 14)} Monthly Calendar</button>
                        <button type="button" class="sm-chip${logsSubView === 'table' ? ' active' : ''}" data-sm-lview="table">${smIcon('list', 14)} All Logs Sheet (${state.dailyLogs.length})</button>
                    </div>
                    <button type="button" class="sm-btn sm-btn-sm" id="sm-export-logs-csv">${smIcon('download', 14)} Export All Logs CSV</button>
                </div>

                ${logsSubView === 'calendar' ? `
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
                        <div class="sm-cal-nav">
                            <button type="button" class="sm-btn sm-btn-sm" id="sm-cal-prev" aria-label="Previous month">${smIcon('chevLeft', 15)}</button>
                            <span class="sm-cal-month-label">${MONTH_NAMES[calMonth]} ${calYear}</span>
                            <button type="button" class="sm-btn sm-btn-sm" id="sm-cal-next" aria-label="Next month">${smIcon('chevRight', 15)}</button>
                            <button type="button" class="sm-btn sm-btn-sm" id="sm-cal-today">Today</button>
                        </div>
                        <span style="font-size:0.78rem;color:#c4b5fd;">Tap any date to view its learning log</span>
                    </div>
                    <div class="sm-cal-weekdays">${DAY_NAMES.map(d => `<div>${d}</div>`).join('')}</div>
                    <div class="sm-cal-grid">${cells.join('')}</div>
                    <div class="sm-cal-legend">
                        <span>Less</span>
                        <span class="sm-legend-box" style="background:rgba(255,255,255,0.06);"></span>
                        <span class="sm-legend-box" style="background:rgba(34,197,94,0.2);"></span>
                        <span class="sm-legend-box" style="background:rgba(34,197,94,0.4);"></span>
                        <span class="sm-legend-box" style="background:rgba(22,163,74,0.72);"></span>
                        <span>More</span>
                    </div>

                    <div style="margin-top:16px;padding-top:14px;border-top:1px solid rgba(255,255,255,0.08);">
                        <h4 style="margin:0 0 10px;font-size:0.9rem;display:flex;align-items:center;gap:7px;">${smIcon('calendar', 15, 'sm-ico-purple')} Log for ${escapeHtml(selectedCalDate)} (${dayLogsSelected.length} session${dayLogsSelected.length === 1 ? '' : 's'})</h4>
                        ${dayLogsSelected.length ? `
                            <div class="sm-table-wrap sm-desk-table">
                                <table class="sm-table">
                                    <thead><tr><th>Tutorial</th><th>Session</th><th>Time Range</th><th>Duration</th><th>Notes</th><th>Status</th></tr></thead>
                                    <tbody>
                                        ${dayLogsSelected.map(l => `
                                            <tr>
                                                <td><strong>${escapeHtml(l.courseTitle)}</strong></td>
                                                <td>Part ${l.sessionIndex}: ${escapeHtml(l.sessionTitle)}</td>
                                                <td>${formatTime(l.startSec)} – ${formatTime(l.endSec)}</td>
                                                <td>${l.durationMin}m</td>
                                                <td>${escapeHtml(l.note || '—')}</td>
                                                <td><span class="sm-pill sm-pill-green">Completed</span></td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                            <div class="sm-mobile-log-cards">
                                ${dayLogsSelected.map(l => `
                                    <div class="sm-mobile-log-card">
                                        <div class="sm-mlc-top">
                                            <span class="sm-pill">Part ${l.sessionIndex} · ${l.durationMin}m</span>
                                            <span class="sm-pill sm-pill-green">Completed</span>
                                        </div>
                                        <div class="sm-mlc-title">${escapeHtml(l.courseTitle)}</div>
                                        <div class="sm-mlc-sub">${escapeHtml(l.sessionTitle)} (${formatTime(l.startSec)} – ${formatTime(l.endSec)})</div>
                                        ${l.note ? `<div class="sm-mlc-note">${escapeHtml(l.note)}</div>` : ''}
                                    </div>
                                `).join('')}
                            </div>
                        ` : `<div style="font-size:0.82rem;color:#a1a1b5;">No completed sessions recorded on ${escapeHtml(selectedCalDate)}.</div>`}
                    </div>
                ` : `
                    <div class="sm-filter-grid-3">
                        <input type="search" class="sm-input" id="sm-log-search" value="${escapeHtml(logSearchQuery)}" placeholder="Search logs or notes…">
                        <select class="sm-select" id="sm-log-course-filter">
                            <option value="all">All Tutorials</option>
                            ${state.courses.map(c => `<option value="${escapeHtml(c.id)}"${logFilterCourse === c.id ? ' selected' : ''}>${escapeHtml(c.title.slice(0, 48))}</option>`).join('')}
                        </select>
                        <select class="sm-select" id="sm-log-sort">
                            <option value="date_desc"${logSortBy === 'date_desc' ? ' selected' : ''}>Newest First</option>
                            <option value="date_asc"${logSortBy === 'date_asc' ? ' selected' : ''}>Oldest First</option>
                            <option value="dur_desc"${logSortBy === 'dur_desc' ? ' selected' : ''}>Longest Duration</option>
                        </select>
                    </div>
                    ${filteredLogs.length ? `
                        <div class="sm-table-wrap sm-desk-table">
                            <table class="sm-table">
                                <thead>
                                    <tr><th>Date</th><th>Tutorial</th><th>Session</th><th>Time Range</th><th>Duration</th><th>Notes</th><th>Status</th></tr>
                                </thead>
                                <tbody>
                                    ${filteredLogs.map(l => `
                                        <tr>
                                            <td style="white-space:nowrap;">${escapeHtml(l.date)}</td>
                                            <td><strong>${escapeHtml(l.courseTitle)}</strong></td>
                                            <td>Part ${l.sessionIndex}: ${escapeHtml(l.sessionTitle)}</td>
                                            <td style="white-space:nowrap;">${formatTime(l.startSec)} – ${formatTime(l.endSec)}</td>
                                            <td>${l.durationMin}m</td>
                                            <td>${escapeHtml(l.note || '—')}</td>
                                            <td><span class="sm-pill sm-pill-green">Completed</span></td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                        <div class="sm-mobile-log-cards">
                            ${filteredLogs.map(l => `
                                <div class="sm-mobile-log-card">
                                    <div class="sm-mlc-top">
                                        <span class="sm-pill">${escapeHtml(l.date)} · ${l.durationMin}m</span>
                                        <span class="sm-pill sm-pill-green">Completed</span>
                                    </div>
                                    <div class="sm-mlc-title">${escapeHtml(l.courseTitle)}</div>
                                    <div class="sm-mlc-sub">Part ${l.sessionIndex}: ${escapeHtml(l.sessionTitle)} (${formatTime(l.startSec)} – ${formatTime(l.endSec)})</div>
                                    ${l.note ? `<div class="sm-mlc-note">${escapeHtml(l.note)}</div>` : ''}
                                </div>
                            `).join('')}
                        </div>
                    ` : `<div class="sm-empty"><div class="sm-empty-sub" style="margin:0;">No matching study logs yet.</div></div>`}
                `}
            </div>
        `;

        container.querySelectorAll('[data-sm-lview]').forEach(btn => {
            btn.addEventListener('click', () => {
                logsSubView = btn.dataset.smLview;
                renderDashboard(mountEl);
            });
        });
        container.querySelector('#sm-export-logs-csv').addEventListener('click', exportAllLogsCsv);

        const prevBtn = container.querySelector('#sm-cal-prev');
        const nextBtn = container.querySelector('#sm-cal-next');
        const todayBtn = container.querySelector('#sm-cal-today');
        if (prevBtn) prevBtn.addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderDashboard(mountEl); });
        if (nextBtn) nextBtn.addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderDashboard(mountEl); });
        if (todayBtn) todayBtn.addEventListener('click', () => { const d = new Date(); calYear = d.getFullYear(); calMonth = d.getMonth(); selectedCalDate = getLocalDateStr(d); renderDashboard(mountEl); });
        container.querySelectorAll('[data-sm-date]').forEach(cell => {
            cell.addEventListener('click', () => {
                selectedCalDate = cell.dataset.smDate;
                renderDashboard(mountEl);
            });
        });

        const logSearchEl = container.querySelector('#sm-log-search');
        if (logSearchEl) {
            logSearchEl.addEventListener('input', () => {
                clearTimeout(searchDebounceTimer);
                searchDebounceTimer = setTimeout(() => {
                    logSearchQuery = logSearchEl.value;
                    renderDashboard(mountEl);
                }, 220);
            });
        }
        const logCourseEl = container.querySelector('#sm-log-course-filter');
        if (logCourseEl) logCourseEl.addEventListener('change', () => { logFilterCourse = logCourseEl.value; renderDashboard(mountEl); });
        const logSortEl = container.querySelector('#sm-log-sort');
        if (logSortEl) logSortEl.addEventListener('change', () => { logSortBy = logSortEl.value; renderDashboard(mountEl); });
    };

    const renderNotesAndRevisionTab = (container) => {
        const q = notesSearchQuery.trim().toLowerCase();
        const filteredNotes = state.notes.filter(n => {
            if (notesCourseFilter !== 'all' && n.courseId !== notesCourseFilter) return false;
            if (q && !`${n.courseTitle} ${n.sessionTitle} ${n.text}`.toLowerCase().includes(q)) return false;
            return true;
        });
        const filteredBookmarks = state.bookmarks.filter(b => {
            if (notesCourseFilter !== 'all' && b.courseId !== notesCourseFilter) return false;
            if (q && !`${b.courseTitle} ${b.sessionTitle} ${b.label}`.toLowerCase().includes(q)) return false;
            return true;
        });
        const completedSessions = state.sessions
            .filter(s => s.status === 'completed')
            .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

        container.innerHTML = `
            <div class="sm-card">
                <div class="sm-card-head">
                    <h3 class="sm-card-title">${smIcon('note', 17, 'sm-ico-purple')} My Notes &amp; Bookmarks</h3>
                    <button type="button" class="sm-btn sm-btn-sm" id="sm-export-notes-csv">${smIcon('download', 14)} Export Notes CSV</button>
                </div>
                <div class="sm-filter-grid-2" style="margin-bottom:14px;">
                    <input type="search" class="sm-input" id="sm-notes-search" value="${escapeHtml(notesSearchQuery)}" placeholder="Search notes &amp; bookmarks…">
                    <select class="sm-select" id="sm-notes-cfilter">
                        <option value="all">All Tutorials</option>
                        ${state.courses.map(c => `<option value="${escapeHtml(c.id)}"${notesCourseFilter === c.id ? ' selected' : ''}>${escapeHtml(c.title.slice(0, 48))}</option>`).join('')}
                    </select>
                </div>

                <div class="sm-grid-2">
                    <div>
                        <div style="font-size:0.8rem;font-weight:700;color:#d8b4fe;margin-bottom:8px;display:flex;align-items:center;gap:6px;">${smIcon('note', 14)} Notes (${filteredNotes.length})</div>
                        ${filteredNotes.length ? filteredNotes.map(n => `
                            <div class="sm-note-item">
                                <div class="sm-note-top">
                                    <div style="font-size:0.76rem;font-weight:700;color:#c4b5fd;">
                                        ${escapeHtml(n.courseTitle)} · ${escapeHtml(n.sessionTitle || `Part ${n.sessionIndex || 1}`)}
                                        ${n.timestampSec != null ? ` · <span class="sm-pill">${formatTime(n.timestampSec)}</span>` : ''}
                                    </div>
                                    <div style="display:flex;gap:5px;">
                                        ${n.videoId ? `<button type="button" class="sm-btn sm-btn-sm" data-sm-open-note="${n.id}">${smIcon('play', 11)} Open</button>` : ''}
                                        <button type="button" class="sm-btn sm-btn-sm" data-sm-edit-note="${n.id}" aria-label="Edit note">${smIcon('edit', 13)}</button>
                                        <button type="button" class="sm-btn sm-btn-sm sm-btn-danger" data-sm-del-note="${n.id}" aria-label="Delete note">${smIcon('trash', 13)}</button>
                                    </div>
                                </div>
                                <div class="sm-note-text">${escapeHtml(n.text)}</div>
                            </div>
                        `).join('') : `<div class="sm-empty"><div class="sm-empty-sub" style="margin:0;">No notes saved yet. Add notes during any study session!</div></div>`}
                    </div>
                    <div>
                        <div style="font-size:0.8rem;font-weight:700;color:#d8b4fe;margin-bottom:8px;display:flex;align-items:center;gap:6px;">${smIcon('bookmark', 14, 'sm-ico-amber')} Important Bookmarks (${filteredBookmarks.length})</div>
                        ${filteredBookmarks.length ? filteredBookmarks.map(b => `
                            <div class="sm-note-item">
                                <div class="sm-note-top">
                                    <span class="sm-pill sm-pill-amber">${smIcon('bookmark', 12)} ${formatTime(b.timestampSec)}</span>
                                    <div style="display:flex;gap:5px;">
                                        <button type="button" class="sm-btn sm-btn-sm sm-btn-primary" data-sm-play-bm="${b.id}">${smIcon('play', 11)} Jump</button>
                                        <button type="button" class="sm-btn sm-btn-sm sm-btn-danger" data-sm-del-bm="${b.id}" aria-label="Delete bookmark">${smIcon('trash', 13)}</button>
                                    </div>
                                </div>
                                <div style="font-weight:700;font-size:0.84rem;">${escapeHtml(b.label)}</div>
                                <div style="font-size:0.73rem;color:#a1a1b5;">${escapeHtml(b.courseTitle)} · ${escapeHtml(b.sessionTitle)}</div>
                            </div>
                        `).join('') : `<div class="sm-empty"><div class="sm-empty-sub" style="margin:0;">No bookmarks yet. Tap Bookmark while learning to mark key timestamps!</div></div>`}
                    </div>
                </div>
            </div>

            <div class="sm-card">
                <div class="sm-card-head">
                    <h3 class="sm-card-title">${smIcon('repeat', 17, 'sm-ico-amber')} Revision Mode</h3>
                    <span class="sm-pill sm-pill-amber">Replaying never duplicates logs or streaks</span>
                </div>
                ${completedSessions.length ? `
                    <div style="display:flex;flex-direction:column;gap:7px;">
                        ${completedSessions.slice(0, 20).map(s => {
                            const c = state.courses.find(x => x.id === s.courseId);
                            if (!c) return '';
                            return `
                                <div class="sm-session-row is-done">
                                    <div class="sm-session-row-left">
                                        ${smIcon('checkCircle', 15, 'sm-ico-green')}
                                        <div style="min-width:0;">
                                            <div class="sm-session-row-title">${escapeHtml(c.title)} — Part ${s.index}: ${escapeHtml(s.title)}</div>
                                            <div class="sm-session-row-time">${formatTime(s.startSec)}–${formatTime(s.endSec)} · Completed ${s.completedAt ? getLocalDateStr(new Date(s.completedAt)) : ''}${s.revisionCount ? ` · Revised ${s.revisionCount}x` : ''}</div>
                                        </div>
                                    </div>
                                    <button type="button" class="sm-btn sm-btn-sm" data-sm-rev-c="${c.id}" data-sm-rev-s="${s.id}">${smIcon('repeat', 13)} Revise</button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : `<div class="sm-empty"><div class="sm-empty-sub" style="margin:0;">Complete study sessions to unlock quick Revision Mode here.</div></div>`}
            </div>
        `;

        container.querySelector('#sm-export-notes-csv').addEventListener('click', exportNotesCsv);
        const nsInp = container.querySelector('#sm-notes-search');
        nsInp.addEventListener('input', () => {
            clearTimeout(searchDebounceTimer);
            searchDebounceTimer = setTimeout(() => { notesSearchQuery = nsInp.value; renderDashboard(mountEl); }, 220);
        });
        container.querySelector('#sm-notes-cfilter').addEventListener('change', (e) => {
            notesCourseFilter = e.target.value;
            renderDashboard(mountEl);
        });

        container.querySelectorAll('[data-sm-open-note]').forEach(btn => {
            btn.addEventListener('click', () => {
                const n = state.notes.find(x => x.id === btn.dataset.smOpenNote);
                if (!n) return;
                const s = state.sessions.find(x => x.id === n.sessionId);
                if (s) startStudySession(n.courseId, s.id, { isRevision: true, startAtSec: n.timestampSec != null ? n.timestampSec : s.startSec });
            });
        });

        container.querySelectorAll('[data-sm-edit-note]').forEach(btn => {
            btn.addEventListener('click', () => {
                const n = state.notes.find(x => x.id === btn.dataset.smEditNote);
                if (!n) return;
                openModal(`
                    <div class="sm-modal-head"><h3 class="sm-modal-title">${smIcon('edit', 17, 'sm-ico-purple')} Edit Note</h3><button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button></div>
                    <textarea class="sm-textarea" id="sm-edit-note-txt" style="min-height:110px;">${escapeHtml(n.text)}</textarea>
                    <div class="sm-modal-footer">
                        <button type="button" class="sm-btn" data-sm-close-modal>Cancel</button>
                        <button type="button" class="sm-btn sm-btn-primary" id="sm-edit-note-save">Save</button>
                    </div>
                `, (modal) => {
                    modal.querySelector('#sm-edit-note-save').addEventListener('click', () => {
                        n.text = modal.querySelector('#sm-edit-note-txt').value.trim().slice(0, 4000);
                        n.updatedAt = Date.now();
                        saveAndRefresh(true);
                        closeModal();
                        notify('Note updated ✓');
                    });
                });
            });
        });

        container.querySelectorAll('[data-sm-del-note]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.notes = state.notes.filter(x => x.id !== btn.dataset.smDelNote);
                saveAndRefresh(true);
                notify('Note deleted');
            });
        });

        container.querySelectorAll('[data-sm-play-bm]').forEach(btn => {
            btn.addEventListener('click', () => {
                const b = state.bookmarks.find(x => x.id === btn.dataset.smPlayBm);
                if (!b) return;
                const s = state.sessions.find(x => x.id === b.sessionId) || state.sessions.find(x => x.courseId === b.courseId);
                if (s) startStudySession(b.courseId, s.id, { isRevision: true, startAtSec: b.timestampSec });
            });
        });

        container.querySelectorAll('[data-sm-del-bm]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.bookmarks = state.bookmarks.filter(x => x.id !== btn.dataset.smDelBm);
                saveAndRefresh(true);
                notify('Bookmark removed');
            });
        });

        container.querySelectorAll('[data-sm-rev-c]').forEach(btn => {
            btn.addEventListener('click', () => {
                startStudySession(btn.dataset.smRevC, btn.dataset.smRevS, { isRevision: true });
            });
        });
    };

    const renderProgressTab = (container) => {
        const todayStr = getLocalDateStr();
        const minsByDate = getMinutesByDate(state);

        // Daily (7d), Weekly (4w), Monthly (6m)
        let dailyMin = minsByDate.get(todayStr) || 0;
        let weeklyMin = 0;
        let monthlyMin = 0;
        const monthPrefix = todayStr.slice(0, 7);
        for (const [d, m] of minsByDate.entries()) {
            if (d >= addDays(todayStr, -6) && d <= todayStr) weeklyMin += m;
            if (d.startsWith(monthPrefix)) monthlyMin += m;
        }

        // Last 6 months bar series
        const months = [];
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
            let sum = 0;
            for (const [d, m] of minsByDate.entries()) {
                if (d.startsWith(key)) sum += m;
            }
            months.push({ label: MONTH_NAMES[dt.getMonth()].slice(0, 3), mins: sum });
        }
        const maxMonthMin = Math.max(30, ...months.map(x => x.mins));

        // Most studied tutorials
        const courseMinsMap = new Map();
        for (const l of state.dailyLogs) {
            courseMinsMap.set(l.courseTitle, (courseMinsMap.get(l.courseTitle) || 0) + (Number(l.durationMin) || 0));
        }
        const topTutorials = Array.from(courseMinsMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);

        const totalSessions = state.sessions.length;
        const completedCount = state.sessions.filter(s => s.status === 'completed').length;
        const pendingCount = Math.max(0, totalSessions - completedCount);
        const avgSessionMin = state.dailyLogs.length
            ? Math.round(state.dailyLogs.reduce((s, l) => s + (Number(l.durationMin) || 0), 0) / state.dailyLogs.length)
            : 0;
        const completionPct = totalSessions ? Math.round((completedCount / totalSessions) * 100) : 0;

        container.innerHTML = `
            <div class="sm-stats-grid">
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Today</span>${smIcon('sun', 16, 'sm-ico-amber')}</div>
                    <div class="sm-stat-val">${dailyMin}m</div>
                    <div class="sm-stat-sub">Daily Goal: ${state.preferences.dailyGoalMin}m</div>
                </div>
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Last 7 Days</span>${smIcon('calendar', 16, 'sm-ico-purple')}</div>
                    <div class="sm-stat-val">${formatHoursLabel(weeklyMin * 60)}</div>
                    <div class="sm-stat-sub">Avg session: ${avgSessionMin}m</div>
                </div>
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>This Month</span>${smIcon('clock', 16, 'sm-ico-pink')}</div>
                    <div class="sm-stat-val">${formatHoursLabel(monthlyMin * 60)}</div>
                    <div class="sm-stat-sub">Total: ${formatHoursLabel(state.stats.totalWatchedSec)}</div>
                </div>
                <div class="sm-stat-card">
                    <div class="sm-stat-top"><span>Completion</span>${smIcon('trendUp', 16, 'sm-ico-green')}</div>
                    <div class="sm-stat-val">${completionPct}%</div>
                    <div class="sm-stat-sub">${completedCount} done · ${pendingCount} pending</div>
                </div>
            </div>

            <div class="sm-grid-2">
                <div class="sm-card">
                    <div class="sm-card-head"><h3 class="sm-card-title">${smIcon('chart', 17, 'sm-ico-purple')} Monthly Learning Time (6 Months)</h3></div>
                    <div class="sm-bars-chart">
                        ${months.map(m => `
                            <div class="sm-bar-col">
                                <span class="sm-bar-val">${m.mins ? m.mins + 'm' : ''}</span>
                                <div class="sm-bar-stick" style="height:${Math.max(4, Math.round((m.mins / maxMonthMin) * 100))}%"></div>
                                <span class="sm-bar-lbl">${m.label}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
                <div class="sm-card">
                    <div class="sm-card-head"><h3 class="sm-card-title">${smIcon('star', 17, 'sm-ico-amber')} Most Studied Tutorials</h3></div>
                    ${topTutorials.length ? topTutorials.map(([title, mins]) => `
                        <div style="margin-bottom:10px;min-width:0;">
                            <div style="display:flex;justify-content:space-between;font-size:0.79rem;margin-bottom:4px;gap:8px;min-width:0;">
                                <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;">${escapeHtml(title)}</span>
                                <span style="color:#c4b5fd;white-space:nowrap;font-weight:700;flex-shrink:0;">${mins}m</span>
                            </div>
                            <div class="sm-progress-track">
                                <div class="sm-progress-fill" style="width:${Math.min(100, Math.round((mins / topTutorials[0][1]) * 100))}%"></div>
                            </div>
                        </div>
                    `).join('') : `<div style="font-size:0.82rem;color:#a1a1b5;">Complete sessions to see your top studied courses.</div>`}
                </div>
            </div>

            <div class="sm-card">
                <div class="sm-card-head">
                    <h3 class="sm-card-title">${smIcon('trophy', 17, 'sm-ico-amber')} Achievements &amp; Milestones</h3>
                    <span class="sm-pill">${Object.keys(state.achievements).length} / ${ACHIEVEMENT_DEFS.length} Unlocked</span>
                </div>
                <div class="sm-badges-grid">
                    ${ACHIEVEMENT_DEFS.map(def => {
                        const got = state.achievements[def.id];
                        return `
                            <div class="sm-badge-card${got ? ' is-unlocked' : ''}">
                                <div class="sm-badge-icon">${smIcon(def.icon, 20)}</div>
                                <div class="sm-badge-name">${escapeHtml(def.name)}</div>
                                <div class="sm-badge-desc">${escapeHtml(def.desc)}</div>
                                ${got ? `<span class="sm-pill sm-pill-green" style="margin-top:4px;align-self:flex-start;">Unlocked ${getLocalDateStr(new Date(got.unlockedAt))}</span>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>

            <div class="sm-card">
                <div class="sm-card-head"><h3 class="sm-card-title">${smIcon('settings', 17, 'sm-ico-purple')} Streak Goal &amp; Rest Days</h3></div>
                <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end;">
                    <div>
                        <label class="sm-label" for="sm-pref-goal">Daily Goal (minutes)</label>
                        <input type="number" class="sm-input" id="sm-pref-goal" min="5" max="360" value="${state.preferences.dailyGoalMin}" style="width:120px;">
                    </div>
                    <div>
                        <label class="sm-label">Optional Rest Days (won't break streak)</label>
                        <div class="sm-days-grid">
                            ${DAY_NAMES.map((dn, idx) => `
                                <button type="button" class="sm-day-pill${(state.preferences.restDays || []).includes(idx) ? ' active' : ''}" data-sm-rest-day="${idx}">${dn}</button>
                            `).join('')}
                        </div>
                    </div>
                    <button type="button" class="sm-btn sm-btn-primary" id="sm-save-prefs">Save Settings</button>
                </div>
            </div>
        `;

        container.querySelectorAll('[data-sm-rest-day]').forEach(btn => {
            btn.addEventListener('click', () => {
                const d = Number(btn.dataset.smRestDay);
                const list = new Set(state.preferences.restDays || []);
                if (list.has(d)) list.delete(d);
                else list.add(d);
                state.preferences.restDays = Array.from(list).sort();
                btn.classList.toggle('active', list.has(d));
            });
        });

        container.querySelector('#sm-save-prefs').addEventListener('click', () => {
            state.preferences.dailyGoalMin = Math.max(5, Math.min(360, parseInt(container.querySelector('#sm-pref-goal').value, 10) || 15));
            saveAndRefresh(true);
            notify('Study preferences saved ✓');
        });
    };

    const openUserGuideModal = () => {
        if (!state.preferences.guideSeen) {
            state.preferences.guideSeen = true;
            persistState(state);
            const gBtn = mountEl && mountEl.querySelector('#sm-guide-btn');
            if (gBtn) {
                gBtn.classList.remove('is-highlighted');
                const dot = gBtn.querySelector('.sm-guide-dot');
                if (dot) dot.remove();
            }
        }
        openModal(`
            <div class="sm-modal-head">
                <h3 class="sm-modal-title">${smIcon('book', 18, 'sm-ico-purple')} How to Use Sonora Learn</h3>
                <button type="button" class="sm-close-x" data-sm-close-modal aria-label="Close">${smIcon('x', 16)}</button>
            </div>
            <p style="margin:0 0 12px;font-size:0.82rem;color:#c4b5fd;line-height:1.45;">
                Turn any 2–10 hour YouTube tutorial into bite-sized daily streaks — zero ads, zero login, 100% private in your browser.
            </p>
            <div class="sm-guide-steps-list">
                <div class="sm-guide-step-card">
                    <div class="sm-guide-step-num">1</div>
                    <div>
                        <div class="sm-guide-step-title">Add Any Long Tutorial</div>
                        <div class="sm-guide-step-desc">Click <strong>New Plan</strong> to search YouTube tutorials directly, paste a YouTube link, or tap the <strong>Learn</strong> icon inside Sonora's video player while watching.</div>
                    </div>
                </div>
                <div class="sm-guide-step-card">
                    <div class="sm-guide-step-num">2</div>
                    <div>
                        <div class="sm-guide-step-title">Split Into Short Daily Streaks</div>
                        <div class="sm-guide-step-desc">Choose <strong>Auto Time</strong> (5, 10, 15, 20, 30 min parts) or use <strong>Chapters</strong> (auto-detected from video descriptions or paste your own timestamps).</div>
                    </div>
                </div>
                <div class="sm-guide-step-card">
                    <div class="sm-guide-step-num">3</div>
                    <div>
                        <div class="sm-guide-step-title">Focus, Take Notes &amp; Bookmark</div>
                        <div class="sm-guide-step-desc">During playback, adjust speed (<strong>0.75x–2x</strong>), save timestamp <strong>Bookmarks</strong>, and jot down <strong>Notes</strong>. Sonora auto-pauses at the end of each part so you can mark it complete.</div>
                    </div>
                </div>
                <div class="sm-guide-step-card">
                    <div class="sm-guide-step-num">4</div>
                    <div>
                        <div class="sm-guide-step-title">Track Calendar Streaks, Revise &amp; Export</div>
                        <div class="sm-guide-step-desc">Check your <strong>Monthly Calendar</strong> &amp; <strong>All Logs Sheet</strong>, revisit completed parts in <strong>Revision Mode</strong> (never duplicates streaks), unlock badges, and export to <strong>CSV</strong> anytime.</div>
                    </div>
                </div>
            </div>
            <div class="sm-modal-footer">
                <button type="button" class="sm-btn" data-sm-close-modal>Got It</button>
                <button type="button" class="sm-btn sm-btn-primary" id="sm-guide-start-plan">${smIcon('plus', 15)} Create a Learn Plan</button>
            </div>
        `, (modal) => {
            modal.querySelector('#sm-guide-start-plan').addEventListener('click', () => {
                closeModal();
                openPlanModal();
            });
        });
    };

    const renderDashboard = (targetEl) => {
        ensureCss();
        mountEl = targetEl || mountEl;
        if (!mountEl) return;
        recomputeStatsAndAchievements(state);
        healPlaceholderCourseTitles();

        const showQuickGuide = !state.preferences.guideBannerDismissed;
        const highlightGuideIcon = !state.preferences.guideSeen;

        mountEl.innerHTML = '';
        const root = document.createElement('div');
        root.className = 'sm-root';
        root.id = 'sonora-study-dashboard';
        root.innerHTML = `
            <div class="sm-header">
                <div class="sm-header-title-wrap">
                    <div class="sm-header-badge" aria-hidden="true">${smIcon('gradCap', 22)}</div>
                    <div>
                        <h2>Sonora Learn <span class="ytm-new-badge" style="font-size:0.62rem;">NEW</span></h2>
                        <p>Learn, create streaks &amp; split long tutorials into daily sessions</p>
                    </div>
                </div>
                <div class="sm-header-actions">
                    <button type="button" class="sm-btn sm-guide-btn${highlightGuideIcon ? ' is-highlighted' : ''}" id="sm-guide-btn" title="How to use Sonora Learn">
                        ${smIcon('book', 15)}<span>How to Use</span>${highlightGuideIcon ? '<span class="sm-guide-dot" aria-hidden="true"></span>' : ''}
                    </button>
                    <button type="button" class="sm-btn sm-btn-primary" id="sm-new-plan-btn">${smIcon('plus', 15)} New Plan</button>
                </div>
            </div>
            ${showQuickGuide ? `
                <div class="sm-quickstart-banner" id="sm-quickstart-banner">
                    <div class="sm-quickstart-steps">
                        <strong style="color:#fff;display:inline-flex;align-items:center;gap:5px;">${smIcon('sparkles', 14, 'sm-ico-pink')} Quick Start:</strong>
                        <span class="sm-qs-step"><strong>1.</strong> Search or paste tutorial</span>
                        <span class="sm-qs-step"><strong>2.</strong> Split into 10–15m streaks</span>
                        <span class="sm-qs-step"><strong>3.</strong> Track in Calendar &amp; Notes</span>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;">
                        <button type="button" class="sm-btn sm-btn-sm sm-btn-primary" id="sm-qs-open-guide">${smIcon('book', 13)} Tutorial Guide</button>
                        <button type="button" class="sm-btn sm-btn-sm" id="sm-qs-dismiss" aria-label="Dismiss quick guide">${smIcon('x', 13)}</button>
                    </div>
                </div>
            ` : ''}
            <nav class="sm-tabs" role="tablist" aria-label="Sonora Learn Sections">
                <button type="button" class="sm-tab-btn${activeTab === 'overview' ? ' active' : ''}" data-sm-tab="overview">
                    <span class="sm-tab-icon" aria-hidden="true">${smIcon('home', 18)}</span>
                    <span class="sm-tab-full">Overview</span>
                    <span class="sm-tab-short">Overview</span>
                </button>
                <button type="button" class="sm-tab-btn${activeTab === 'calendar' ? ' active' : ''}" data-sm-tab="calendar">
                    <span class="sm-tab-icon" aria-hidden="true">${smIcon('calendar', 18)}</span>
                    <span class="sm-tab-full">Calendar &amp; Logs</span>
                    <span class="sm-tab-short">Calendar</span>
                </button>
                <button type="button" class="sm-tab-btn${activeTab === 'notes' ? ' active' : ''}" data-sm-tab="notes">
                    <span class="sm-tab-icon" aria-hidden="true">${smIcon('note', 18)}</span>
                    <span class="sm-tab-full">Notes &amp; Revision</span>
                    <span class="sm-tab-short">Notes</span>
                </button>
                <button type="button" class="sm-tab-btn${activeTab === 'progress' ? ' active' : ''}" data-sm-tab="progress">
                    <span class="sm-tab-icon" aria-hidden="true">${smIcon('chart', 18)}</span>
                    <span class="sm-tab-full">Progress &amp; Badges</span>
                    <span class="sm-tab-short">Progress</span>
                </button>
            </nav>
            <div id="sm-tab-body"></div>
        `;

        root.querySelector('#sm-guide-btn').addEventListener('click', openUserGuideModal);
        root.querySelector('#sm-new-plan-btn').addEventListener('click', () => openPlanModal());
        const qsOpen = root.querySelector('#sm-qs-open-guide');
        if (qsOpen) qsOpen.addEventListener('click', openUserGuideModal);
        const qsDismiss = root.querySelector('#sm-qs-dismiss');
        if (qsDismiss) {
            qsDismiss.addEventListener('click', () => {
                state.preferences.guideBannerDismissed = true;
                persistState(state);
                const banner = root.querySelector('#sm-quickstart-banner');
                if (banner) banner.remove();
            });
        }
        root.querySelectorAll('[data-sm-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                activeTab = btn.dataset.smTab;
                renderDashboard(mountEl);
            });
        });

        const body = root.querySelector('#sm-tab-body');
        if (activeTab === 'overview') renderOverviewTab(body);
        else if (activeTab === 'calendar') renderCalendarAndLogsTab(body);
        else if (activeTab === 'notes') renderNotesAndRevisionTab(body);
        else renderProgressTab(body);

        mountEl.appendChild(root);
    };

    return {
        renderDashboard,
        openCreatePlanModal: (track = null) => openPlanModal({ track }),
        onPlayerProgress,
        onPlayerEnded,
        onPlayerError,
        stopActiveStudySession,
        hasActiveSession: () => Boolean(activeRun),
        exportStudyState: () => JSON.parse(JSON.stringify(state)),
        importStudyState: (rawData) => {
            state = sanitizeImportedState(rawData);
            persistState(state);
            if (mountEl && bridge && typeof bridge.isStudySectionActive === 'function' && bridge.isStudySectionActive()) {
                renderDashboard(mountEl);
            }
            return true;
        }
    };
}
