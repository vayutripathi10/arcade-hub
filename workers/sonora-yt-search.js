// Cloudflare Worker: Sonora Live YouTube Search & Trending API
// Deploy on Cloudflare Workers (Free Tier: 100,000 req/day)
// Suggested worker name: sonora-yt-search -> https://sonora-yt-search.<your-subdomain>.workers.dev

const YT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9'
};

function getCorsHeaders(request) {
    const origin = (request && request.headers && request.headers.get('Origin')) || '';
    const isAllowed = !origin ||
        origin === 'https://arcadehubplay.com' ||
        origin === 'https://www.arcadehubplay.com' ||
        /^https:\/\/[a-z0-9-]+\.pages\.dev$/i.test(origin) ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    return {
        'Access-Control-Allow-Origin': isAllowed ? (origin || 'https://arcadehubplay.com') : 'https://arcadehubplay.com',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Vary': 'Origin',
        'Content-Type': 'application/json; charset=utf-8'
    };
}

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': 'https://arcadehubplay.com',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    'Content-Type': 'application/json; charset=utf-8'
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

function extractVideosFromHtml(html, limit = 18, includePlaylists = false) {
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!match) return [];
    const data = JSON.parse(match[1]);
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
        if (includePlaylists && node.lockupViewModel) {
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

    walk(data);
    return results;
}

function extractRelatedFromWatchHtml(html, limit = 20) {
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!match) return [];
    const data = JSON.parse(match[1]);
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
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!match) return { title: '', totalVideos: 0, items: [] };
    const data = JSON.parse(match[1]);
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

const WORKER_CATEGORY_QUERIES = {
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

const WORKER_HOME_TOPICS = [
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

async function fetchWorkerCategoryItems(category, env, region, limit = 14) {
    let items = null;
    if (env && env.YT_API_KEY && (category === 'trending' || category === 'music')) {
        items = await fetchTrendingFromYouTubeApi(env.YT_API_KEY, region);
    }
    if (!items || !items.length) {
        const q = WORKER_CATEGORY_QUERIES[category] || WORKER_CATEGORY_QUERIES.trending;
        const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { headers: YT_HEADERS });
        const html = await ytRes.text();
        items = extractVideosFromHtml(html, limit);
    }
    return items;
}

export default {
    async fetch(request, env, ctx) {
        const corsHeaders = getCorsHeaders(request);
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders });
        }

        try {
            const url = new URL(request.url);

            if (url.pathname === '/search') {
                const q = (url.searchParams.get('q') || '').trim().slice(0, 150);
                const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
                const sort = (url.searchParams.get('sort') || '').toLowerCase();
                const filter = (url.searchParams.get('filter') || '').toLowerCase();
                if (!q) {
                    return new Response(JSON.stringify({ error: 'Missing query parameter q' }), {
                        status: 400,
                        headers: corsHeaders
                    });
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
                    queries.map(u => fetch(u, { headers: YT_HEADERS }).then(r => r.text()).catch(() => ''))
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

                return new Response(JSON.stringify({ query: q, page, filter: filter || 'all', items }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=300'
                    }
                });
            }

            if (url.pathname === '/related') {
                const vid = (url.searchParams.get('v') || '').trim();
                if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
                    return new Response(JSON.stringify({ error: 'Invalid or missing video id v' }), {
                        status: 400,
                        headers: corsHeaders
                    });
                }
                const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`, { headers: YT_HEADERS });
                const html = await ytRes.text();
                const items = extractRelatedFromWatchHtml(html, 20);
                return new Response(JSON.stringify({ videoId: vid, items }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=600'
                    }
                });
            }

            if (url.pathname === '/playlist') {
                const listId = (url.searchParams.get('list') || '').trim();
                const rawFirst = (url.searchParams.get('v') || '').trim();
                const rawAfter = (url.searchParams.get('after') || '').trim();
                const firstVid = /^[a-zA-Z0-9_-]{11}$/.test(rawFirst) ? rawFirst : '';
                const afterVid = /^[a-zA-Z0-9_-]{11}$/.test(rawAfter) ? rawAfter : '';
                const startIndex = Math.max(0, parseInt(url.searchParams.get('startIndex') || '0', 10) || 0);
                const pageSize = 100;
                if (!/^[a-zA-Z0-9_-]{10,64}$/.test(listId)) {
                    return new Response(JSON.stringify({ error: 'Invalid or missing playlist id list' }), {
                        status: 400,
                        headers: corsHeaders
                    });
                }
                const anchorVid = afterVid || firstVid;
                let data = { title: '', totalVideos: 0, items: [] };
                if (anchorVid) {
                    const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(anchorVid)}&list=${encodeURIComponent(listId)}`, { headers: YT_HEADERS });
                    const html = await ytRes.text();
                    data = extractPlaylistItemsFromHtml(html, listId, 400);
                }
                if (!data.items.length) {
                    const ytRes = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`, { headers: YT_HEADERS });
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
                return new Response(JSON.stringify({
                    playlistId: listId,
                    title: data.title,
                    totalVideos,
                    hasMore,
                    nextCursorVideoId: pageItems.length ? pageItems[pageItems.length - 1].videoId : '',
                    items: pageItems
                }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=1800'
                    }
                });
            }

            if (url.pathname === '/trending') {
                const rawRegion = (url.searchParams.get('region') || (request.cf && request.cf.country) || 'IN').toUpperCase();
                const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'IN';
                const cache = caches.default;
                const cacheKey = new Request(`https://sonora-trending.internal/trending?region=${region}`, { method: 'GET' });
                const cached = await cache.match(cacheKey);
                if (cached) {
                    return cached;
                }

                let items = null;
                let source = 'fallback';
                if (env && env.YT_API_KEY) {
                    items = await fetchTrendingFromYouTubeApi(env.YT_API_KEY, region);
                    if (items && items.length) source = 'youtube-api';
                }
                if (!items || !items.length) {
                    const ytRes = await fetch('https://www.youtube.com/results?search_query=trending+music+videos+2026', {
                        headers: YT_HEADERS
                    });
                    const html = await ytRes.text();
                    items = extractVideosFromHtml(html, 18);
                }

                const response = new Response(JSON.stringify({
                    region,
                    source,
                    updatedAt: new Date().toISOString(),
                    items
                }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=3600'
                    }
                });
                if (ctx && typeof ctx.waitUntil === 'function') {
                    ctx.waitUntil(cache.put(cacheKey, response.clone()));
                }
                return response;
            }

            if (url.pathname === '/feed') {
                const category = (url.searchParams.get('category') || 'home').toLowerCase();
                const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
                const rawRegion = (url.searchParams.get('region') || (request.cf && request.cf.country) || 'IN').toUpperCase();
                const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'IN';
                const cache = caches.default;
                const cacheKey = new Request(`https://sonora-feed.internal/feed?category=${category}&region=${region}&page=${page}`, { method: 'GET' });
                const cached = await cache.match(cacheKey);
                if (cached) return cached;

                let body;
                if (category === 'home') {
                    const pageSize = 40;
                    const poolKey = new Request(`https://sonora-feed.internal/home_pool?region=${region}`, { method: 'GET' });
                    let poolData = null;
                    const cachedPoolRes = await cache.match(poolKey);
                    if (cachedPoolRes) {
                        poolData = await cachedPoolRes.json();
                    }
                    if (!poolData) {
                        const [trending, ...topicLists] = await Promise.all([
                            fetchWorkerCategoryItems('trending', env, region, 12),
                            ...WORKER_HOME_TOPICS.map(t => fetchWorkerCategoryItems(t.key, env, region, 12))
                        ]);
                        const seen = new Set();
                        const allMixed = [];
                        const maxLen = Math.max(0, ...topicLists.map(l => (l || []).length));
                        for (let i = 0; i < maxLen; i++) {
                            for (let tIdx = 0; tIdx < WORKER_HOME_TOPICS.length; tIdx++) {
                                const v = topicLists[tIdx] && topicLists[tIdx][i];
                                if (v && v.videoId && !seen.has(v.videoId)) {
                                    seen.add(v.videoId);
                                    allMixed.push({ ...v, category: WORKER_HOME_TOPICS[tIdx].tag });
                                }
                            }
                        }
                        poolData = {
                            updatedAt: new Date().toISOString(),
                            trending: (trending || []).slice(0, 12),
                            allItems: allMixed
                        };
                        if (ctx && typeof ctx.waitUntil === 'function') {
                            ctx.waitUntil(cache.put(poolKey, new Response(JSON.stringify(poolData), {
                                status: 200,
                                headers: { ...corsHeaders, 'Cache-Control': 'public, max-age=3600' }
                            })));
                        }
                    }
                    const start = (page - 1) * pageSize;
                    const slice = (poolData.allItems || []).slice(start, start + pageSize);
                    const hasMore = (start + pageSize) < (poolData.allItems || []).length;
                    body = {
                        category: 'home',
                        region,
                        page,
                        total: (poolData.allItems || []).length,
                        hasMore,
                        updatedAt: poolData.updatedAt,
                        trending: page === 1 ? (poolData.trending || []) : [],
                        items: slice
                    };
                } else {
                    const items = await fetchWorkerCategoryItems(category, env, region, 16);
                    body = {
                        category,
                        region,
                        updatedAt: new Date().toISOString(),
                        items
                    };
                }

                const response = new Response(JSON.stringify(body), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=3600'
                    }
                });
                if (ctx && typeof ctx.waitUntil === 'function') {
                    ctx.waitUntil(cache.put(cacheKey, response.clone()));
                }
                return response;
            }

            return new Response(JSON.stringify({ ok: true, endpoints: ['/search?q=...', '/trending?region=IN', '/feed?category=home'] }), {
                status: 200,
                headers: corsHeaders
            });
        } catch (err) {
            return new Response(JSON.stringify({ error: err.message || 'Search failed' }), {
                status: 500,
                headers: corsHeaders
            });
        }
    }
};
