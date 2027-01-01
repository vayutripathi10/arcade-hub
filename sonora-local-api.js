// Local YouTube Search & Trending API for testing Sonora Live Search
// Mirrors the Cloudflare Worker API: GET /search?q=... and GET /trending
const http = require('http');
const { URL } = require('url');

const PORT = 3001;
const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9'
};

function extractLockupItem(lvm) {
    if (!lvm || typeof lvm !== 'object') return null;
    const contentType = String(lvm.contentType || '');
    const isPlaylist = contentType.includes('PLAYLIST') || contentType.includes('COURSE') || contentType.includes('MIX');
    const meta = lvm.metadata && lvm.metadata.lockupMetadataViewModel;
    const title = (meta && meta.title && meta.title.content) || '';
    const rows = (meta && meta.metadata && meta.metadata.contentMetadataViewModel && meta.metadata.contentMetadataViewModel.metadataRows) || [];
    let channel = '';
    let views = '';
    let published = '';
    rows.forEach((r, rIdx) => {
        if (!r || !Array.isArray(r.metadataParts)) return;
        const parts = r.metadataParts.map(p => p && p.text && p.text.content ? String(p.text.content).trim() : '').filter(Boolean);
        if (!parts.length) return;
        if (rIdx === 0 && !channel) {
            channel = parts[0];
        } else if (!isPlaylist && !views) {
            for (const pt of parts) {
                if (/view|watching/i.test(pt)) views = pt;
                else if (/ago|streamed/i.test(pt)) published = pt;
            }
        }
    });
    const watchCmd = lvm.rendererContext && lvm.rendererContext.commandContext && lvm.rendererContext.commandContext.onTap && lvm.rendererContext.commandContext.onTap.innertubeCommand && lvm.rendererContext.commandContext.onTap.innertubeCommand.watchEndpoint;

    // Extract badge text (duration for video, lesson/video count for playlist)
    let badgeText = '';
    const imgObj = lvm.contentImage || {};
    const thumbModel = (imgObj.collectionThumbnailViewModel && imgObj.collectionThumbnailViewModel.primaryThumbnail && imgObj.collectionThumbnailViewModel.primaryThumbnail.thumbnailViewModel)
        || imgObj.thumbnailViewModel
        || null;
    const overlays = (thumbModel && Array.isArray(thumbModel.overlays)) ? thumbModel.overlays : [];
    for (const ov of overlays) {
        const b1 = ov && ov.thumbnailOverlayBadgeViewModel && ov.thumbnailOverlayBadgeViewModel.thumbnailBadges && ov.thumbnailOverlayBadgeViewModel.thumbnailBadges[0] && ov.thumbnailOverlayBadgeViewModel.thumbnailBadges[0].thumbnailBadgeViewModel;
        const b2 = ov && ov.thumbnailBottomOverlayViewModel && ov.thumbnailBottomOverlayViewModel.badges && ov.thumbnailBottomOverlayViewModel.badges[0] && ov.thumbnailBottomOverlayViewModel.badges[0].thumbnailBadgeViewModel;
        const txt = (b1 && b1.text) || (b2 && b2.text) || '';
        if (txt) { badgeText = txt; break; }
    }
    const sources = thumbModel && thumbModel.image && Array.isArray(thumbModel.image.sources) ? thumbModel.image.sources : [];
    const thumbUrl = sources.length ? sources[sources.length - 1].url : '';

    if (isPlaylist) {
        const playlistId = (watchCmd && watchCmd.playlistId) || lvm.contentId || '';
        const firstVideoId = (watchCmd && watchCmd.videoId) || '';
        if (!playlistId || !firstVideoId) return null;
        return {
            isPlaylist: true,
            playlistId,
            videoId: firstVideoId,
            title: title || `YouTube Playlist (${playlistId})`,
            channel: channel || 'YouTube',
            videoCount: badgeText || 'Playlist',
            duration: badgeText || 'Playlist',
            thumbnail: thumbUrl || `https://i.ytimg.com/vi/${firstVideoId}/hqdefault.jpg`
        };
    }

    const videoId = (watchCmd && watchCmd.videoId) || lvm.contentId || '';
    if (!videoId || videoId.length !== 11) return null;
    return {
        isPlaylist: false,
        videoId,
        title: title || `YouTube Video (${videoId})`,
        channel: channel || 'YouTube',
        views,
        published,
        duration: badgeText || '',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    };
}

function extractVideosFromHtml(html, limit = 15, includePlaylists = false) {
    const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!m) return [];
    const data = JSON.parse(m[1]);
    const results = [];
    const seen = new Set();

    function walk(node) {
        if (!node || typeof node !== 'object' || results.length >= limit) return;
        if (node.videoRenderer && node.videoRenderer.videoId) {
            const v = node.videoRenderer;
            if (!seen.has(v.videoId)) {
                seen.add(v.videoId);
                results.push({
                    isPlaylist: false,
                    videoId: v.videoId,
                    title: (v.title && v.title.runs ? v.title.runs.map(r => r.text).join('') : '') || `YouTube Video (${v.videoId})`,
                    channel: (v.ownerText && v.ownerText.runs && v.ownerText.runs[0] ? v.ownerText.runs[0].text : '') || 'YouTube',
                    views: (v.shortViewCountText && v.shortViewCountText.simpleText) || (v.viewCountText && v.viewCountText.simpleText) || '',
                    published: (v.publishedTimeText && v.publishedTimeText.simpleText) || '',
                    duration: (v.lengthText && v.lengthText.simpleText) || '',
                    thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
                });
            }
            return;
        }
        if (includePlaylists && node.playlistRenderer && node.playlistRenderer.playlistId) {
            const p = node.playlistRenderer;
            const pid = p.playlistId;
            const firstVid = (p.navigationEndpoint && p.navigationEndpoint.watchEndpoint && p.navigationEndpoint.watchEndpoint.videoId)
                || (p.videos && p.videos[0] && p.videos[0].childVideoRenderer && p.videos[0].childVideoRenderer.videoId)
                || '';
            if (pid && firstVid && !seen.has(`pl:${pid}`)) {
                seen.add(`pl:${pid}`);
                const cnt = p.videoCount ? `${p.videoCount} videos` : 'Playlist';
                results.push({
                    isPlaylist: true,
                    playlistId: pid,
                    videoId: firstVid,
                    title: (p.title && (p.title.simpleText || (p.title.runs && p.title.runs.map(r => r.text).join('')))) || `Playlist (${pid})`,
                    channel: (p.shortBylineText && p.shortBylineText.runs && p.shortBylineText.runs[0] ? p.shortBylineText.runs[0].text : '') || 'YouTube',
                    videoCount: cnt,
                    duration: cnt,
                    thumbnail: `https://i.ytimg.com/vi/${firstVid}/hqdefault.jpg`
                });
            }
            return;
        }
        if (node.lockupViewModel) {
            const item = extractLockupItem(node.lockupViewModel);
            if (item && (includePlaylists || !item.isPlaylist)) {
                const key = item.isPlaylist ? `pl:${item.playlistId}` : item.videoId;
                if (!seen.has(key)) {
                    seen.add(key);
                    results.push(item);
                }
            }
            return;
        }
        if (Array.isArray(node)) {
            for (const item of node) walk(item);
        } else {
            for (const key of Object.keys(node)) walk(node[key]);
        }
    }

    walk(data);
    return results;
}

function parseDurationToSeconds(dur) {
    if (!dur || typeof dur !== 'string') return 0;
    const parts = dur.trim().split(':').map(n => parseInt(n, 10));
    if (parts.some(n => !Number.isFinite(n))) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
}

function extractShortsFromHtml(html, limit = 24, fallbackTag = 'Shorts') {
    const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!m) return [];
    let data;
    try { data = JSON.parse(m[1]); } catch { return []; }
    const results = [];
    const seen = new Set();

    function pushShort(item) {
        if (!item || !item.videoId || !/^[a-zA-Z0-9_-]{11}$/.test(item.videoId)) return;
        if (seen.has(item.videoId) || results.length >= limit) return;
        seen.add(item.videoId);
        results.push({
            isShort: true,
            isPlaylist: false,
            videoId: item.videoId,
            title: String(item.title || `Short (${item.videoId})`).trim(),
            channel: String(item.channel || 'YouTube Shorts').trim(),
            views: String(item.views || '').trim(),
            published: String(item.published || '').trim(),
            duration: 'Shorts',
            category: fallbackTag || 'Shorts',
            thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/oar2.jpg`
        });
    }

    function walk(node) {
        if (!node || typeof node !== 'object' || results.length >= limit) return;
        if (node.shortsLockupViewModel) {
            const s = node.shortsLockupViewModel;
            const ep = s.onTap && s.onTap.innertubeCommand && s.onTap.innertubeCommand.reelWatchEndpoint;
            const entityMatch = typeof s.entityId === 'string' ? s.entityId.match(/([a-zA-Z0-9_-]{11})$/) : null;
            const videoId = (ep && ep.videoId) || (entityMatch && entityMatch[1]) || '';
            const om = s.overlayMetadata || {};
            const title = (om.primaryText && om.primaryText.content)
                || (typeof s.accessibilityText === 'string' ? s.accessibilityText.replace(/,\s*[\d.,]+\s*(?:thousand|million|billion|K|M|B)?\s*views.*$/i, '').trim() : '')
                || '';
            const metaLine = (om.secondaryText && om.secondaryText.content)
                || (om.secondRow && Array.isArray(om.secondRow.metadataParts) && om.secondRow.metadataParts[0] && om.secondRow.metadataParts[0].text && om.secondRow.metadataParts[0].text.content)
                || '';
            const metaParts = metaLine ? metaLine.split(/\s*[·•]\s*/).filter(Boolean) : [];
            const views = metaParts.find(p => /view/i.test(p)) || metaParts[0] || '';
            const published = metaParts.find(p => /ago/i.test(p)) || '';
            const tvmSources = s.thumbnailViewModel && s.thumbnailViewModel.thumbnailViewModel && s.thumbnailViewModel.thumbnailViewModel.image && Array.isArray(s.thumbnailViewModel.thumbnailViewModel.image.sources)
                ? s.thumbnailViewModel.thumbnailViewModel.image.sources : [];
            const epThumbs = ep && ep.thumbnail && Array.isArray(ep.thumbnail.thumbnails) ? ep.thumbnail.thumbnails : [];
            const thumbUrl = (tvmSources[0] && tvmSources[0].url)
                || (epThumbs[0] && epThumbs[0].url)
                || (videoId ? `https://i.ytimg.com/vi/${videoId}/oar2.jpg` : '');
            const handleMatch = title.match(/@([A-Za-z0-9_.-]{2,30})/);
            pushShort({
                videoId,
                title,
                channel: handleMatch ? `@${handleMatch[1]}` : 'YouTube Shorts',
                views,
                published,
                thumbnail: thumbUrl
            });
            return;
        }
        if (node.reelItemRenderer && node.reelItemRenderer.videoId) {
            const r = node.reelItemRenderer;
            const thumbs = r.thumbnail && Array.isArray(r.thumbnail.thumbnails) ? r.thumbnail.thumbnails : [];
            pushShort({
                videoId: r.videoId,
                title: (r.headline && r.headline.simpleText) || '',
                channel: 'YouTube Shorts',
                views: (r.viewCountText && r.viewCountText.simpleText) || '',
                published: '',
                thumbnail: (thumbs[thumbs.length - 1] && thumbs[thumbs.length - 1].url) || `https://i.ytimg.com/vi/${r.videoId}/oar2.jpg`
            });
            return;
        }
        if (node.videoRenderer && node.videoRenderer.videoId) {
            const v = node.videoRenderer;
            const hasReel = !!(v.navigationEndpoint && v.navigationEndpoint.reelWatchEndpoint);
            const durText = (v.lengthText && v.lengthText.simpleText) || '';
            const secs = parseDurationToSeconds(durText);
            const title = (v.title && v.title.runs ? v.title.runs.map(r => r.text).join('') : '') || '';
            if (hasReel || (secs > 0 && secs <= 65) || /#shorts?\b/i.test(title)) {
                pushShort({
                    videoId: v.videoId,
                    title,
                    channel: (v.ownerText && v.ownerText.runs && v.ownerText.runs[0] ? v.ownerText.runs[0].text : '') || 'YouTube Shorts',
                    views: (v.shortViewCountText && v.shortViewCountText.simpleText) || (v.viewCountText && v.viewCountText.simpleText) || '',
                    published: (v.publishedTimeText && v.publishedTimeText.simpleText) || '',
                    thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
                });
            }
            return;
        }
        if (Array.isArray(node)) {
            for (const item of node) walk(item);
        } else {
            for (const key of Object.keys(node)) walk(node[key]);
        }
    }

    walk(data);
    return results;
}

function extractRelatedFromWatchHtml(html, limit = 20) {
    const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!m) return [];
    const data = JSON.parse(m[1]);
    const secRoot = data && data.contents && data.contents.twoColumnWatchNextResults && data.contents.twoColumnWatchNextResults.secondaryResults && data.contents.twoColumnWatchNextResults.secondaryResults.secondaryResults;
    if (!secRoot) return [];
    const results = [];
    const seen = new Set();

    function walk(node) {
        if (!node || typeof node !== 'object' || results.length >= limit) return;
        if (node.compactVideoRenderer && node.compactVideoRenderer.videoId) {
            const v = node.compactVideoRenderer;
            if (!seen.has(v.videoId)) {
                seen.add(v.videoId);
                results.push({
                    isPlaylist: false,
                    videoId: v.videoId,
                    title: (v.title && (v.title.simpleText || (v.title.runs && v.title.runs.map(r => r.text).join('')))) || `YouTube Video (${v.videoId})`,
                    channel: (v.longBylineText && v.longBylineText.runs && v.longBylineText.runs[0] ? v.longBylineText.runs[0].text : '') || 'YouTube',
                    views: (v.shortViewCountText && v.shortViewCountText.simpleText) || (v.viewCountText && v.viewCountText.simpleText) || '',
                    published: (v.publishedTimeText && v.publishedTimeText.simpleText) || '',
                    duration: (v.lengthText && v.lengthText.simpleText) || '',
                    thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
                });
            }
            return;
        }
        if (node.lockupViewModel) {
            const item = extractLockupItem(node.lockupViewModel);
            if (item) {
                const key = item.isPlaylist ? `pl:${item.playlistId}` : item.videoId;
                if (!seen.has(key)) {
                    seen.add(key);
                    results.push(item);
                }
            }
            return;
        }
        if (Array.isArray(node)) {
            for (const item of node) walk(item);
        } else {
            for (const key of Object.keys(node)) walk(node[key]);
        }
    }

    walk(secRoot);
    return results;
}

function extractPlaylistItemsFromHtml(html, playlistId, limit = 100) {
    const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!m) return { title: '', totalVideos: 0, items: [] };
    const data = JSON.parse(m[1]);
    const pl = data && data.contents && data.contents.twoColumnWatchNextResults && data.contents.twoColumnWatchNextResults.playlist && data.contents.twoColumnWatchNextResults.playlist.playlist;
    const items = [];
    const seen = new Set();
    let title = (pl && pl.title) || '';
    let totalVideos = (pl && pl.totalVideos) || 0;

    if (pl && Array.isArray(pl.contents)) {
        pl.contents.forEach((c, idx) => {
            if (items.length >= limit) return;
            const v = c && c.playlistPanelVideoRenderer;
            if (!v || !v.videoId || seen.has(v.videoId)) return;
            seen.add(v.videoId);
            items.push({
                index: idx + 1,
                videoId: v.videoId,
                playlistId,
                title: (v.title && (v.title.simpleText || (v.title.runs && v.title.runs.map(r => r.text).join('')))) || `Video ${idx + 1}`,
                channel: (v.longBylineText && v.longBylineText.runs && v.longBylineText.runs[0] ? v.longBylineText.runs[0].text : '')
                    || (v.shortBylineText && v.shortBylineText.runs && v.shortBylineText.runs[0] ? v.shortBylineText.runs[0].text : '')
                    || 'YouTube',
                duration: (v.lengthText && v.lengthText.simpleText) || '',
                thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
            });
        });
    } else {
        // Fallback for /playlist?list=... page structure
        function walk(node) {
            if (!node || typeof node !== 'object' || items.length >= limit) return;
            if (node.playlistVideoRenderer && node.playlistVideoRenderer.videoId) {
                const v = node.playlistVideoRenderer;
                if (!seen.has(v.videoId)) {
                    seen.add(v.videoId);
                    items.push({
                        index: items.length + 1,
                        videoId: v.videoId,
                        playlistId,
                        title: (v.title && v.title.runs ? v.title.runs.map(r => r.text).join('') : '') || `Video ${items.length + 1}`,
                        channel: (v.shortBylineText && v.shortBylineText.runs && v.shortBylineText.runs[0] ? v.shortBylineText.runs[0].text : '') || 'YouTube',
                        duration: (v.lengthText && v.lengthText.simpleText) || '',
                        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
                    });
                }
                return;
            }
            if (Array.isArray(node)) node.forEach(walk);
            else Object.values(node).forEach(walk);
        }
        walk(data);
    }

    return { title, totalVideos: totalVideos || items.length, items };
}

const TRENDING_TTL_MS = 60 * 60 * 1000; // 1 hour cache
const trendingCache = new Map();
const feedCache = new Map();

const CATEGORY_QUERIES = {
    trending: 'trending videos india 2026',
    music: 'latest bollywood punjabi hit songs 2026',
    movies: 'new bollywood hollywood movie trailers scenes 2026',
    sports: 'cricket highlights ipl sports trending 2026',
    news: 'india breaking news today live updates',
    ai: 'artificial intelligence ai tools tech review 2026',
    education: 'science coding knowledge explainer education videos',
    world_news: 'international world news geopolitics today',
    stock_market: 'indian stock market nifty sensex investing analysis',
    business: 'business startup case study entrepreneurship finance',
    fitness: 'home gym workout fitness transformation tips',
    health: 'health nutrition doctor wellness tips india',
    yoga: 'morning yoga pranayama guided meditation',
    ayurveda: 'ayurveda natural health remedies wellness tips',
    podcast: 'best hindi english podcasts interviews 2026',
    comedy: 'stand up comedy india funny videos 2026',
    live: 'lofi music live stream india news live',
    subs: 'T-Series Sony Music India Tips Official latest songs 2026'
};

// Ordered by YouTube global & India search/view popularity
const HOME_MIX_TOPICS = [
    { key: 'music', tag: 'Music' },
    { key: 'movies', tag: 'Movies' },
    { key: 'sports', tag: 'Sports' },
    { key: 'news', tag: 'News' },
    { key: 'ai', tag: 'AI & Tech' },
    { key: 'education', tag: 'Education' },
    { key: 'world_news', tag: 'World News' },
    { key: 'stock_market', tag: 'Stock Market' },
    { key: 'business', tag: 'Business' },
    { key: 'fitness', tag: 'Fitness' },
    { key: 'health', tag: 'Health' },
    { key: 'yoga', tag: 'Yoga' },
    { key: 'ayurveda', tag: 'Ayurveda' }
];

const CATEGORY_PAGE_QUERIES = {
    music: [
        'latest bollywood punjabi hit songs 2026',
        'arijit singh shreya ghoshal romantic hindi songs',
        'trending indie pop acoustic english hits 2026',
        'evergreen retro bollywood lofi chill songs'
    ],
    live: [
        'lofi music live stream india news live',
        'india breaking news live tv 24x7 stream',
        'chill lofi hip hop study beats radio live',
        'live music concert acoustic gaming stream india'
    ],
    podcast: [
        'best hindi english podcasts interviews 2026',
        'business startup tech podcast india full episode',
        'comedy storytelling talk show podcast hindi',
        'health psychology mindset podcast interviews'
    ],
    subs: [
        'T-Series Sony Music India Tips Official latest songs 2026',
        'top indian youtube creators tech comedy vlogs latest',
        'popular science finance education channels india 2026',
        'trending music labels indie artists new releases'
    ]
};

const SHORTS_PAGE_QUERIES = [
    'trending shorts india 2026 #shorts',
    'viral music songs dance #shorts india',
    'comedy funny stand up #shorts india 2026',
    'cricket sports highlights #shorts trending',
    'ai tech gadgets facts #shorts 2026',
    'bollywood movie scenes dialogues #shorts',
    'fitness workout yoga health tips #shorts',
    'business stock market motivation facts #shorts'
];

async function fetchShortsItems(region, page = 1, topic = '', limit = 24) {
    const safePage = Math.max(1, Math.min(8, page || 1));
    const cleanTopic = String(topic || '').replace(/[^a-zA-Z0-9 &\-\u0900-\u097F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
    const cacheKey = `shorts:${region}:${cleanTopic.toLowerCase() || 'mix'}:p${safePage}`;
    const cached = feedCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < TRENDING_TTL_MS) {
        return cached.items;
    }

    const suffixes = ['#shorts', '#shorts trending', '#shorts viral 2026', '#shorts latest', '#shorts highlights', '#shorts best', '#shorts top', '#shorts clips'];
    const primaryQ = cleanTopic
        ? `${cleanTopic} ${suffixes[(safePage - 1) % suffixes.length]}`
        : SHORTS_PAGE_QUERIES[(safePage - 1) % SHORTS_PAGE_QUERIES.length];

    let items = [];
    try {
        const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(primaryQ)}`, { headers: HEADERS });
        const html = await ytRes.text();
        items = extractShortsFromHtml(html, limit, cleanTopic || 'Shorts');
    } catch {}

    if (items.length < 10) {
        try {
            const fallbackQ = SHORTS_PAGE_QUERIES[(safePage + 1) % SHORTS_PAGE_QUERIES.length];
            const ytRes2 = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackQ)}`, { headers: HEADERS });
            const html2 = await ytRes2.text();
            const extra = extractShortsFromHtml(html2, limit, cleanTopic || 'Shorts');
            const seen = new Set(items.map(x => x.videoId));
            for (const x of extra) {
                if (!seen.has(x.videoId)) {
                    seen.add(x.videoId);
                    items.push(x);
                    if (items.length >= limit) break;
                }
            }
        } catch {}
    }

    feedCache.set(cacheKey, { ts: Date.now(), items });
    return items;
}

function getCategoryQueryForPage(category, page = 1) {
    const list = CATEGORY_PAGE_QUERIES[category];
    if (Array.isArray(list) && list.length) {
        return list[(Math.max(1, page) - 1) % list.length];
    }
    const base = CATEGORY_QUERIES[category] || CATEGORY_QUERIES.trending;
    if (page <= 1) return base;
    const suffixes = ['', ' latest', ' top hits', ' popular'];
    return `${base}${suffixes[(page - 1) % suffixes.length]}`;
}

async function fetchCategoryItems(category, region, limit = 14, page = 1) {
    const safePage = Math.max(1, Math.min(4, page || 1));
    const cacheKey = `${category}:${region}:p${safePage}`;
    const cached = feedCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < TRENDING_TTL_MS) {
        return cached.items;
    }
    let items = null;
    if (safePage === 1 && process.env.YT_API_KEY && (category === 'trending' || category === 'music')) {
        items = await fetchTrendingFromYouTubeApi(process.env.YT_API_KEY, region);
    }
    if (!items || !items.length) {
        const q = getCategoryQueryForPage(category, safePage);
        const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { headers: HEADERS });
        const html = await ytRes.text();
        items = extractVideosFromHtml(html, limit);
    }
    feedCache.set(cacheKey, { ts: Date.now(), items });
    return items;
}

function formatIsoDuration(iso) {
    if (!iso || typeof iso !== 'string') return '';
    const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if (!m) return '';
    const h = parseInt(m[1] || '0', 10);
    const min = parseInt(m[2] || '0', 10);
    const sec = parseInt(m[3] || '0', 10);
    const ss = String(sec).padStart(2, '0');
    if (h > 0) return `${h}:${String(min).padStart(2, '0')}:${ss}`;
    return `${min}:${ss}`;
}

async function fetchTrendingFromYouTubeApi(apiKey, region) {
    const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&chart=mostPopular&videoCategoryId=10&regionCode=${encodeURIComponent(region)}&maxResults=20&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(apiUrl);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.items)) return null;
    return data.items
        .filter(v => v && v.id && (!v.status || v.status.embeddable !== false))
        .map(v => ({
            videoId: v.id,
            title: (v.snippet && v.snippet.title) || `YouTube Video (${v.id})`,
            channel: (v.snippet && v.snippet.channelTitle) || 'YouTube',
            duration: formatIsoDuration(v.contentDetails && v.contentDetails.duration),
            thumbnail: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`
        }));
}

const videoMetaCache = new Map();
const VIDEO_META_TTL_MS = 6 * 60 * 60 * 1000;

function formatSecBadge(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    if (!s) return '';
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

function parseTimestampToken(tok) {
    const parts = String(tok || '').trim().split(':').map(n => parseInt(n, 10));
    if (parts.some(n => !Number.isFinite(n) || n < 0)) return -1;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return -1;
}

function parseChaptersFromDescription(desc, totalDurationSec = 0) {
    if (!desc || typeof desc !== 'string') return [];
    const lines = desc.split(/\r?\n/);
    const raw = [];
    const tsRegex = /(?:^|[\s(\[-])((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[\s)\]-]|$)/;
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.length > 240) continue;
        const m = line.match(tsRegex);
        if (!m) continue;
        const sec = parseTimestampToken(m[1]);
        if (sec < 0) continue;
        if (totalDurationSec > 0 && sec >= totalDurationSec) continue;
        let title = line.replace(m[1], '').replace(/^[\s\-–—:|•·()\[\]]+|[\s\-–—:|•·]+$/g, '').trim();
        if (!title) title = `Chapter ${raw.length + 1}`;
        raw.push({ startSec: sec, title: title.slice(0, 120) });
    }
    if (raw.length < 2) return [];
    raw.sort((a, b) => a.startSec - b.startSec);
    const dedup = [];
    for (const ch of raw) {
        if (!dedup.length || ch.startSec > dedup[dedup.length - 1].startSec) {
            dedup.push(ch);
        }
    }
    if (dedup.length < 2) return [];
    return dedup.map((ch, idx) => {
        const nextStart = dedup[idx + 1] ? dedup[idx + 1].startSec : (totalDurationSec > ch.startSec ? totalDurationSec : ch.startSec + 600);
        return {
            title: ch.title,
            startSec: ch.startSec,
            endSec: Math.max(ch.startSec + 10, nextStart)
        };
    });
}

async function fetchLocalVideoMeta(videoId) {
    const cached = videoMetaCache.get(videoId);
    if (cached && (Date.now() - cached.ts) < VIDEO_META_TTL_MS) {
        return { ...cached.payload, cached: true };
    }
    const ytUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`;
    const r = await fetch(ytUrl, { headers: HEADERS });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const html = await r.text();

    let title = '';
    let channel = 'YouTube';
    let durationSec = 0;
    let description = '';
    let embeddable = true;

    const prMatch = html.match(/var ytInitialPlayerResponse = (\{[\s\S]*?\});(?:var |<\/script>)/);
    if (prMatch) {
        try {
            const pr = JSON.parse(prMatch[1]);
            const vd = pr && pr.videoDetails ? pr.videoDetails : {};
            const ps = pr && pr.playabilityStatus ? pr.playabilityStatus : {};
            title = String(vd.title || '').trim();
            channel = String(vd.author || 'YouTube').trim();
            durationSec = Math.max(0, parseInt(vd.lengthSeconds || '0', 10) || 0);
            description = String(vd.shortDescription || '');
            if (ps.playableInEmbed === false) embeddable = false;
        } catch {}
    }

    if (!title) {
        const tm = html.match(/<title>([^<]+)<\/title>/i);
        if (tm) title = tm[1].replace(/\s*-\s*YouTube\s*$/i, '').trim();
    }

    const chapters = parseChaptersFromDescription(description, durationSec);
    const payload = {
        videoId,
        title: title || `YouTube Video (${videoId})`,
        channel: channel || 'YouTube',
        durationSec,
        duration: formatSecBadge(durationSec),
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        embeddable,
        chapters
    };
    videoMetaCache.set(videoId, { ts: Date.now(), payload });
    return { ...payload, cached: false };
}

const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    try {
        const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
        if (reqUrl.pathname === '/search') {
            const q = (reqUrl.searchParams.get('q') || '').trim();
            const page = Math.max(1, parseInt(reqUrl.searchParams.get('page') || '1', 10) || 1);
            const sort = (reqUrl.searchParams.get('sort') || '').toLowerCase();
            const filter = (reqUrl.searchParams.get('filter') || '').toLowerCase();
            if (!q) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Missing query parameter q' }));
                return;
            }
            const wantsPlaylistBoost = !filter && !sort && page === 1 && /\b(playlist|course|series|lectures?|full\s+course|tutorials?)\b/i.test(q);
            let queries = [];
            if (sort === 'date' || filter === 'latest') {
                queries = [`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=CAI%253D`];
            } else if (filter === 'playlists') {
                queries = [`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAw%253D%253D`];
            } else if (filter === 'videos') {
                queries = [`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%253D%253D`];
            } else if (page === 1) {
                queries = wantsPlaylistBoost
                    ? [
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAw%253D%253D`,
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%253D%253D`
                    ]
                    : [
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%253D%253D`
                    ];
            } else {
                queries = [
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(q + (page === 2 ? ' official' : ' latest'))}&sp=EgIQAQ%253D%253D`,
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(q + (page === 2 ? ' full' : ' hits'))}`
                ];
            }
            const htmlList = await Promise.all(
                queries.map(u => fetch(u, { headers: HEADERS }).then(r => r.text()).catch(() => ''))
            );
            const seen = new Set();
            const items = [];
            htmlList.forEach((html, idx) => {
                if (!html || items.length >= 40) return;
                const isPlOnlyQuery = filter === 'playlists' || (wantsPlaylistBoost && idx === 0);
                const includePlaylists = filter !== 'videos' && sort !== 'date' && filter !== 'latest' && (isPlOnlyQuery || (page === 1 && idx <= (wantsPlaylistBoost ? 1 : 0)));
                const extracted = extractVideosFromHtml(html, isPlOnlyQuery ? 25 : 30, includePlaylists);
                for (const v of extracted) {
                    if (filter === 'playlists' && !v.isPlaylist) continue;
                    if (wantsPlaylistBoost && idx === 0 && !v.isPlaylist) continue;
                    const key = v && (v.isPlaylist ? `pl:${v.playlistId}` : v.videoId);
                    if (key && !seen.has(key)) {
                        seen.add(key);
                        items.push(v);
                        if (wantsPlaylistBoost && idx === 0 && items.length >= 8) break;
                        if (items.length >= 40) break;
                    }
                }
            });
            const shorts = [];
            if (page === 1 && (!filter || filter === 'all')) {
                const seenShorts = new Set();
                for (const html of htmlList) {
                    if (!html || shorts.length >= 14) break;
                    const foundShorts = extractShortsFromHtml(html, 14, q);
                    for (const s of foundShorts) {
                        if (s && s.videoId && !seenShorts.has(s.videoId)) {
                            seenShorts.add(s.videoId);
                            shorts.push(s);
                            if (shorts.length >= 14) break;
                        }
                    }
                }
            }
            res.writeHead(200);
            res.end(JSON.stringify({ query: q, page, filter: filter || 'all', items, shorts }));
            return;
        }

        if (reqUrl.pathname === '/related') {
            const vid = (reqUrl.searchParams.get('v') || '').trim();
            const page = Math.max(1, Math.min(5, parseInt(reqUrl.searchParams.get('page') || '1', 10) || 1));
            const rawSeed = (reqUrl.searchParams.get('seed') || '').trim();
            const seedVid = /^[a-zA-Z0-9_-]{11}$/.test(rawSeed) ? rawSeed : '';
            const fallbackQ = (reqUrl.searchParams.get('q') || '').trim();
            if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Invalid or missing video id v' }));
                return;
            }
            let items = [];
            if (page === 1) {
                const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`, { headers: HEADERS });
                const html = await ytRes.text();
                items = extractRelatedFromWatchHtml(html, 26);
            } else {
                const targetVid = seedVid || vid;
                try {
                    const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(targetVid)}`, { headers: HEADERS });
                    const html = await ytRes.text();
                    items = extractRelatedFromWatchHtml(html, 26).filter(x => x && x.videoId !== vid && x.videoId !== targetVid);
                } catch {}
                if (items.length < 6 && fallbackQ) {
                    const suffix = page === 2 ? ' related' : (page === 3 ? ' similar' : ' more');
                    const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackQ + suffix)}`, { headers: HEADERS });
                    const html = await ytRes.text();
                    const extra = extractVideosFromHtml(html, 18).filter(x => x && x.videoId !== vid);
                    const seen = new Set(items.map(x => x.videoId));
                    extra.forEach(x => { if (!seen.has(x.videoId)) { seen.add(x.videoId); items.push(x); } });
                }
            }
            const hasMore = page < 5 && items.length > 0;
            res.writeHead(200, { 'Cache-Control': 'public, max-age=600' });
            res.end(JSON.stringify({ videoId: vid, page, hasMore, items }));
            return;
        }

        if (reqUrl.pathname === '/playlist') {
            const listId = (reqUrl.searchParams.get('list') || '').trim();
            const rawFirst = (reqUrl.searchParams.get('v') || '').trim();
            const rawAfter = (reqUrl.searchParams.get('after') || '').trim();
            const firstVid = /^[a-zA-Z0-9_-]{11}$/.test(rawFirst) ? rawFirst : '';
            const afterVid = /^[a-zA-Z0-9_-]{11}$/.test(rawAfter) ? rawAfter : '';
            const startIndex = Math.max(0, parseInt(reqUrl.searchParams.get('startIndex') || '0', 10) || 0);
            const pageSize = 100;
            if (!/^[a-zA-Z0-9_-]{10,64}$/.test(listId)) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Invalid or missing playlist id list' }));
                return;
            }
            const anchorVid = afterVid || firstVid;
            let data = { title: '', totalVideos: 0, items: [] };
            if (anchorVid) {
                const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(anchorVid)}&list=${encodeURIComponent(listId)}`, { headers: HEADERS });
                const html = await ytRes.text();
                data = extractPlaylistItemsFromHtml(html, listId, 400);
            }
            if (!data.items.length) {
                const ytRes = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`, { headers: HEADERS });
                const html = await ytRes.text();
                data = extractPlaylistItemsFromHtml(html, listId, 400);
            }
            let slice = data.items;
            if (afterVid) {
                const pos = slice.findIndex(x => x && x.videoId === afterVid);
                slice = pos >= 0 ? slice.slice(pos + 1) : [];
            }
            const pageItems = slice.slice(0, pageSize).map((item, idx) => ({
                ...item,
                index: startIndex + idx + 1
            }));
            const loadedCount = startIndex + pageItems.length;
            const totalVideos = Math.max(data.totalVideos || 0, loadedCount);
            const hasMore = pageItems.length > 0 && (slice.length > pageSize || loadedCount < totalVideos);
            res.writeHead(200, { 'Cache-Control': 'public, max-age=1800' });
            res.end(JSON.stringify({
                playlistId: listId,
                title: data.title,
                totalVideos,
                hasMore,
                nextCursorVideoId: pageItems.length ? pageItems[pageItems.length - 1].videoId : '',
                items: pageItems
            }));
            return;
        }

        if (reqUrl.pathname === '/trending') {
            const rawRegion = (reqUrl.searchParams.get('region') || 'IN').toUpperCase();
            const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'IN';
            const forceRefresh = reqUrl.searchParams.get('refresh') === '1';
            const cached = trendingCache.get(region);
            if (!forceRefresh && cached && (Date.now() - cached.ts) < TRENDING_TTL_MS) {
                res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
                res.end(JSON.stringify({ ...cached.payload, cached: true }));
                return;
            }

            let items = null;
            let source = 'fallback';
            if (process.env.YT_API_KEY) {
                items = await fetchTrendingFromYouTubeApi(process.env.YT_API_KEY, region);
                if (items && items.length) source = 'youtube-api';
            }
            if (!items || !items.length) {
                const ytRes = await fetch('https://www.youtube.com/results?search_query=trending+music+videos+2026', { headers: HEADERS });
                const html = await ytRes.text();
                items = extractVideosFromHtml(html, 16);
            }

            const payload = {
                region,
                source,
                updatedAt: new Date().toISOString(),
                items
            };
            trendingCache.set(region, { ts: Date.now(), payload });
            res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
            res.end(JSON.stringify({ ...payload, cached: false }));
            return;
        }

        if (reqUrl.pathname === '/feed') {
            const category = (reqUrl.searchParams.get('category') || 'home').toLowerCase();
            const rawRegion = (reqUrl.searchParams.get('region') || 'IN').toUpperCase();
            const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'IN';
            const forceRefresh = reqUrl.searchParams.get('refresh') === '1';

            const page = Math.max(1, parseInt(reqUrl.searchParams.get('page') || '1', 10) || 1);
            if (forceRefresh) {
                feedCache.delete(`${category}:${region}:p${page}`);
            }

            if (category === 'home') {
                const pageSize = 56;
                const homeKey = `home_pool:${region}`;
                let cachedPool = feedCache.get(homeKey);
                if (forceRefresh || !cachedPool || (Date.now() - cachedPool.ts) >= TRENDING_TTL_MS) {
                    const [trending, ...topicLists] = await Promise.all([
                        fetchCategoryItems('trending', region, 18),
                        ...HOME_MIX_TOPICS.map(t => fetchCategoryItems(t.key, region, 18))
                    ]);

                    const seen = new Set();
                    const allMixed = [];
                    const maxLen = Math.max(0, ...topicLists.map(l => (l || []).length));
                    for (let i = 0; i < maxLen; i++) {
                        for (let tIdx = 0; tIdx < HOME_MIX_TOPICS.length; tIdx++) {
                            const v = topicLists[tIdx] && topicLists[tIdx][i];
                            if (v && v.videoId && !seen.has(v.videoId)) {
                                seen.add(v.videoId);
                                allMixed.push({ ...v, category: HOME_MIX_TOPICS[tIdx].tag });
                            }
                        }
                    }

                    cachedPool = {
                        ts: Date.now(),
                        updatedAt: new Date().toISOString(),
                        trending: (trending || []).slice(0, 12),
                        allItems: allMixed
                    };
                    feedCache.set(homeKey, cachedPool);
                }

                const start = (page - 1) * pageSize;
                const slice = cachedPool.allItems.slice(start, start + pageSize);
                const hasMore = (start + pageSize) < cachedPool.allItems.length;
                res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
                res.end(JSON.stringify({
                    category: 'home',
                    region,
                    page,
                    total: cachedPool.allItems.length,
                    hasMore,
                    updatedAt: cachedPool.updatedAt,
                    trending: page === 1 ? cachedPool.trending : [],
                    items: slice
                }));
                return;
            }

            if (category === 'shorts') {
                const topic = (reqUrl.searchParams.get('topic') || '').trim();
                const safeShortsPage = Math.max(1, Math.min(8, page));
                if (forceRefresh) {
                    const cleanTopic = topic.replace(/[^a-zA-Z0-9 &\-\u0900-\u097F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
                    feedCache.delete(`shorts:${region}:${cleanTopic.toLowerCase() || 'mix'}:p${safeShortsPage}`);
                }
                const items = await fetchShortsItems(region, safeShortsPage, topic, 30);
                const hasMore = safeShortsPage < 8 && items.length > 0;
                res.writeHead(200, { 'Cache-Control': 'public, max-age=1800' });
                res.end(JSON.stringify({
                    category: 'shorts',
                    region,
                    topic,
                    page: safeShortsPage,
                    hasMore,
                    updatedAt: new Date().toISOString(),
                    items
                }));
                return;
            }

            const safeCatPage = Math.max(1, Math.min(4, page));
            const items = await fetchCategoryItems(category, region, 30, safeCatPage);
            const hasMore = safeCatPage < 4 && items.length > 0;
            res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
            res.end(JSON.stringify({
                category,
                region,
                page: safeCatPage,
                hasMore,
                updatedAt: new Date().toISOString(),
                items
            }));
            return;
        }

        if (reqUrl.pathname === '/video-meta') {
            const vid = (reqUrl.searchParams.get('id') || '').trim();
            if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Invalid videoId' }));
                return;
            }
            const meta = await fetchLocalVideoMeta(vid);
            res.writeHead(200, { 'Cache-Control': 'public, max-age=21600' });
            res.end(JSON.stringify(meta));
            return;
        }

        res.writeHead(404);
        res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: err.message || 'Search failed' }));
    }
});

server.listen(PORT, () => {
    console.log(`Sonora Local YT Search API running at http://localhost:${PORT}`);
});
