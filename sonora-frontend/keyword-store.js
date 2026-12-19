// Sonora Keyword Store — lightweight localStorage & sessionStorage personalization utility
(function (global) {
    'use strict';

    const SEARCH_KEY = 'searchKeywords';
    const INTEREST_KEY = 'interestKeywords';
    const LEGACY_RECENT_KEY = 'sonora_ytm_recent_searches';
    const MIGRATED_FLAG_KEY = 'sonora_kw_migrated_v1';
    const MAX_PER_LIST = 30;
    const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
    const SESSION_CACHE_PREFIX = 'sonora_kw_cache_v1::';

    const GENERIC_LABELS = new Set([
        'youtube', 'youtube shorts', 'sonora', 'sonora library', 'sonora ad-free',
        'shorts', 'up next', 'playlist', 'liked', 'saved', 'watch later',
        'home', 'subs', 'subscriptions', 'following', 'trending', 'for you',
        'more shorts', 'all', 'live', 'video', 'videos', 'audio', 'untitled video'
    ]);

    const memCache = new Map();

    function normalizeKeyword(raw) {
        if (typeof raw !== 'string') return '';
        let s = raw.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!s || s.length < 2) return '';
        // Ignore raw URLs or bare 11-char YouTube video IDs
        if (/^https?:\/\//i.test(s) || /(?:youtube\.com|youtu\.be)\//i.test(s)) return '';
        if (/^[a-z0-9_-]{11}$/i.test(raw.trim()) && !/\s/.test(raw.trim()) && /[A-Z0-9_-]/.test(raw.trim()) && /[0-9]/.test(raw.trim())) {
            return '';
        }
        if (s.length > 60) s = s.slice(0, 60).trim();
        return s.length >= 2 ? s : '';
    }

    function cleanVideoTitleToKeyword(title) {
        if (typeof title !== 'string') return '';
        let s = title;
        // Remove emojis / pictographs / variation selectors
        try {
            s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, ' ');
        } catch {
            s = s.replace(/[^\w\s\u0900-\u097F&+\-|–—()[\]]/g, ' ');
        }
        // Remove bracketed/parenthetical tags like [Official Video], (4K), (Lyrics)
        s = s.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
        // Remove hashtags and @handles
        s = s.replace(/#[a-zA-Z0-9_\u0900-\u097F]+/g, ' ').replace(/@[a-zA-Z0-9_.-]+/g, ' ');
        // Strip common YouTube noise phrases
        s = s.replace(/\b(official\s+(music\s+)?video|official\s+audio|official\s+trailer|official\s+teaser|lyric(s|al)?\s*video|full\s+(video|song|movie|episode|hd)|video\s+song|audio\s+song|hd|4k|8k|uhd|1080p|720p|ft\.?|feat\.?|featuring|prod\.?\s+by|shorts?|viral|trending|new\s+song|latest|202\d)\b/gi, ' ');
        // Take primary phrase before pipe/dash separators
        const parts = s.split(/\s*[|•·—–]\s*|\s+-\s+/).map(p => p.trim()).filter(p => p.length >= 2);
        let picked = parts[0] || s;
        picked = picked.replace(/[^\w\s\u0900-\u097F&+]/g, ' ').replace(/\s+/g, ' ').trim();
        // Keep concise (up to 4 words) so searches stay relevant
        const words = picked.split(' ').filter(w => w.length > 1).slice(0, 4);
        const joined = words.join(' ');
        const norm = normalizeKeyword(joined);
        return (norm && !GENERIC_LABELS.has(norm)) ? norm : '';
    }

    function deriveKeywordFromVideo(video) {
        if (!video || typeof video !== 'object') return '';
        // 1. Prefer explicit tags if present
        if (Array.isArray(video.tags)) {
            for (const t of video.tags) {
                const n = normalizeKeyword(String(t || ''));
                if (n && !GENERIC_LABELS.has(n)) return n;
            }
        }
        // 2. Use video category if specific (not generic UI label)
        const cat = normalizeKeyword(String(video.category || ''));
        if (cat && !GENERIC_LABELS.has(cat)) {
            return cat;
        }
        // 3. Fall back to cleaned title
        const fromTitle = cleanVideoTitleToKeyword(String(video.title || ''));
        if (fromTitle) return fromTitle;
        // 4. Last resort: channel name if meaningful
        const ch = normalizeKeyword(String(video.channel || ''));
        if (ch && !GENERIC_LABELS.has(ch)) return ch;
        return '';
    }

    function safeReadArray(key) {
        try {
            const raw = global.localStorage.getItem(key);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function safeWriteArray(key, arr) {
        try {
            global.localStorage.setItem(key, JSON.stringify(arr));
            return true;
        } catch {
            return false;
        }
    }

    function migrateLegacyRecentSearches() {
        try {
            if (global.localStorage.getItem(MIGRATED_FLAG_KEY) === '1') return;
            const existing = safeReadArray(SEARCH_KEY);
            if (!existing.length) {
                const legacy = safeReadArray(LEGACY_RECENT_KEY);
                if (legacy.length) {
                    const now = Date.now();
                    const seen = new Set();
                    const migrated = [];
                    legacy.forEach((item, idx) => {
                        const kw = normalizeKeyword(typeof item === 'string' ? item : (item && item.keyword));
                        if (kw && !seen.has(kw)) {
                            seen.add(kw);
                            migrated.push({ keyword: kw, ts: now - idx * 1000 });
                        }
                    });
                    if (migrated.length) {
                        safeWriteArray(SEARCH_KEY, migrated.slice(0, MAX_PER_LIST));
                    }
                }
            }
            global.localStorage.setItem(MIGRATED_FLAG_KEY, '1');
        } catch {}
    }

    function getSearchKeywords() {
        migrateLegacyRecentSearches();
        const raw = safeReadArray(SEARCH_KEY);
        const seen = new Set();
        const out = [];
        for (const entry of raw) {
            const kw = normalizeKeyword(typeof entry === 'string' ? entry : (entry && entry.keyword));
            if (!kw || seen.has(kw)) continue;
            seen.add(kw);
            out.push({
                keyword: kw,
                ts: (entry && Number.isFinite(entry.ts)) ? entry.ts : Date.now()
            });
            if (out.length >= MAX_PER_LIST) break;
        }
        return out;
    }

    function addSearchKeyword(rawKeyword) {
        const kw = normalizeKeyword(rawKeyword);
        if (!kw) return null;
        const current = getSearchKeywords().filter(x => x.keyword !== kw);
        const entry = { keyword: kw, ts: Date.now() };
        const next = [entry, ...current].slice(0, MAX_PER_LIST);
        safeWriteArray(SEARCH_KEY, next);
        return entry;
    }

    function removeSearchKeyword(rawKeyword) {
        const kw = normalizeKeyword(rawKeyword);
        if (!kw) return;
        const next = getSearchKeywords().filter(x => x.keyword !== kw);
        safeWriteArray(SEARCH_KEY, next);
    }

    function getInterestKeywords() {
        const raw = safeReadArray(INTEREST_KEY);
        const seen = new Set();
        const out = [];
        for (const entry of raw) {
            if (!entry || typeof entry !== 'object') continue;
            const kw = normalizeKeyword(entry.keyword);
            if (!kw || seen.has(kw)) continue;
            seen.add(kw);
            const src = (entry.source === 'saved' || entry.source === 'watchLater' || entry.source === 'liked')
                ? entry.source
                : 'liked';
            out.push({
                keyword: kw,
                source: src,
                ts: Number.isFinite(entry.ts) ? entry.ts : Date.now()
            });
            if (out.length >= MAX_PER_LIST) break;
        }
        return out;
    }

    function addInterestKeyword(rawKeyword, source) {
        const kw = normalizeKeyword(rawKeyword);
        if (!kw || GENERIC_LABELS.has(kw)) return null;
        const validSource = (source === 'saved' || source === 'watchLater' || source === 'liked')
            ? source
            : 'saved';
        const current = getInterestKeywords().filter(x => x.keyword !== kw);
        const entry = { keyword: kw, source: validSource, ts: Date.now() };
        const next = [entry, ...current].slice(0, MAX_PER_LIST);
        safeWriteArray(INTEREST_KEY, next);
        return entry;
    }

    function addInterestFromVideo(video, source) {
        const kw = deriveKeywordFromVideo(video);
        if (!kw) return null;
        return addInterestKeyword(kw, source);
    }

    function getPersonalKeywords(options) {
        const opts = options || {};
        const maxSearch = Number.isFinite(opts.maxSearch) ? opts.maxSearch : 10;
        const maxInterest = Number.isFinite(opts.maxInterest) ? opts.maxInterest : 10;
        const searches = getSearchKeywords().slice(0, maxSearch);
        const interests = getInterestKeywords().slice(0, maxInterest);
        const seen = new Set();
        const combined = [];
        const maxLen = Math.max(searches.length, interests.length);
        // Interleave search & interest keywords (search slightly ahead) so both shape the feed
        for (let i = 0; i < maxLen; i++) {
            const s = searches[i];
            if (s && !seen.has(s.keyword)) {
                seen.add(s.keyword);
                combined.push({ keyword: s.keyword, source: 'search', ts: s.ts });
            }
            const it = interests[i];
            if (it && !seen.has(it.keyword)) {
                seen.add(it.keyword);
                combined.push({ keyword: it.keyword, source: it.source, ts: it.ts });
            }
        }
        return combined;
    }

    function getCombinedFeedKeywords(categories, options) {
        const personal = getPersonalKeywords(options);
        const seen = new Set(personal.map(x => x.keyword));
        const list = personal.map(x => ({ keyword: x.keyword, isPersonal: true, source: x.source }));
        (Array.isArray(categories) ? categories : []).forEach(cat => {
            const kw = normalizeKeyword(String(cat || ''));
            if (kw && !seen.has(kw)) {
                seen.add(kw);
                list.push({ keyword: String(cat).trim(), isPersonal: false, source: 'category' });
            }
        });
        return list;
    }

    function getCachedKeywordItems(namespace, keyword, ttlMs) {
        const norm = normalizeKeyword(keyword);
        if (!norm) return null;
        const ttl = Number.isFinite(ttlMs) ? ttlMs : DEFAULT_CACHE_TTL_MS;
        const fullKey = `${namespace}::${norm}`;
        const now = Date.now();

        const mem = memCache.get(fullKey);
        if (mem && (now - mem.ts) < ttl && Array.isArray(mem.items)) {
            return mem.items;
        }
        try {
            const raw = global.sessionStorage.getItem(SESSION_CACHE_PREFIX + fullKey);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && (now - (parsed.ts || 0)) < ttl && Array.isArray(parsed.items)) {
                memCache.set(fullKey, parsed);
                return parsed.items;
            }
        } catch {}
        return null;
    }

    function setCachedKeywordItems(namespace, keyword, items) {
        const norm = normalizeKeyword(keyword);
        if (!norm || !Array.isArray(items)) return;
        const fullKey = `${namespace}::${norm}`;
        const record = { ts: Date.now(), items };
        memCache.set(fullKey, record);
        try {
            global.sessionStorage.setItem(SESSION_CACHE_PREFIX + fullKey, JSON.stringify(record));
        } catch {}
    }

    global.SonoraKeywordStore = {
        SEARCH_KEY,
        INTEREST_KEY,
        MAX_PER_LIST,
        DEFAULT_CACHE_TTL_MS,
        normalizeKeyword,
        cleanVideoTitleToKeyword,
        deriveKeywordFromVideo,
        getSearchKeywords,
        addSearchKeyword,
        removeSearchKeyword,
        getInterestKeywords,
        addInterestKeyword,
        addInterestFromVideo,
        getPersonalKeywords,
        getCombinedFeedKeywords,
        getCachedKeywordItems,
        setCachedKeywordItems
    };
})(typeof window !== 'undefined' ? window : globalThis);
