// Local YouTube Search & Trending API for testing Sonora Live Search
// Mirrors the Cloudflare Worker API: GET /search?q=... and GET /trending
const http = require('http');
const { URL } = require('url');

const PORT = 3001;
const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9'
};

function extractVideosFromHtml(html, limit = 15) {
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
                    videoId: v.videoId,
                    title: (v.title && v.title.runs ? v.title.runs.map(r => r.text).join('') : '') || `YouTube Video (${v.videoId})`,
                    channel: (v.ownerText && v.ownerText.runs && v.ownerText.runs[0] ? v.ownerText.runs[0].text : '') || 'YouTube',
                    duration: (v.lengthText && v.lengthText.simpleText) || '',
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

const TRENDING_TTL_MS = 60 * 60 * 1000; // 1 hour cache
const trendingCache = new Map();
const feedCache = new Map();

const CATEGORY_QUERIES = {
    trending: 'trending videos india music entertainment 2026',
    music: 'latest bollywood punjabi hit songs 2026',
    podcast: 'best hindi english podcasts interviews 2026',
    comedy: 'stand up comedy india funny videos 2026',
    live: 'lofi music live stream india news live',
    subs: 'T-Series Sony Music India Tips Official latest songs 2026',
    trailers: 'new bollywood hollywood movie trailers 2026'
};

async function fetchCategoryItems(category, region, limit = 14) {
    const cacheKey = `${category}:${region}`;
    const cached = feedCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < TRENDING_TTL_MS) {
        return cached.items;
    }
    let items = null;
    if (process.env.YT_API_KEY && (category === 'trending' || category === 'music')) {
        items = await fetchTrendingFromYouTubeApi(process.env.YT_API_KEY, region);
    }
    if (!items || !items.length) {
        const q = CATEGORY_QUERIES[category] || CATEGORY_QUERIES.trending;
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
            if (!q) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Missing query parameter q' }));
                return;
            }
            const queries = page === 1
                ? [
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%253D%253D`
                ]
                : [
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(q + (page === 2 ? ' official' : ' latest'))}&sp=EgIQAQ%253D%253D`,
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(q + (page === 2 ? ' full' : ' hits'))}`
                ];
            const htmlList = await Promise.all(
                queries.map(u => fetch(u, { headers: HEADERS }).then(r => r.text()).catch(() => ''))
            );
            const seen = new Set();
            const items = [];
            for (const html of htmlList) {
                if (!html) continue;
                for (const v of extractVideosFromHtml(html, 30)) {
                    if (v && v.videoId && !seen.has(v.videoId)) {
                        seen.add(v.videoId);
                        items.push(v);
                        if (items.length >= 40) break;
                    }
                }
                if (items.length >= 40) break;
            }
            res.writeHead(200);
            res.end(JSON.stringify({ query: q, page, items }));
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

            if (forceRefresh) {
                feedCache.delete(`${category}:${region}`);
            }

            if (category === 'home') {
                const homeKey = `home:${region}`;
                const cachedHome = feedCache.get(homeKey);
                if (!forceRefresh && cachedHome && (Date.now() - cachedHome.ts) < TRENDING_TTL_MS) {
                    res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
                    res.end(JSON.stringify({ ...cachedHome.payload, cached: true }));
                    return;
                }

                const [trending, music, podcast, comedy] = await Promise.all([
                    fetchCategoryItems('trending', region, 10),
                    fetchCategoryItems('music', region, 10),
                    fetchCategoryItems('podcast', region, 8),
                    fetchCategoryItems('comedy', region, 8)
                ]);

                // Build a clean YouTube-style interleaved mix (deduplicated)
                const seen = new Set();
                const mixed = [];
                const pools = [
                    { list: trending, tag: 'Trending' },
                    { list: music, tag: 'Music' },
                    { list: podcast, tag: 'Podcast' },
                    { list: comedy, tag: 'Comedy' }
                ];
                const maxLen = Math.max(...pools.map(p => p.list.length));
                for (let i = 0; i < maxLen; i++) {
                    for (const p of pools) {
                        const v = p.list[i];
                        if (v && v.videoId && !seen.has(v.videoId)) {
                            seen.add(v.videoId);
                            mixed.push({ ...v, category: p.tag });
                        }
                    }
                }

                const payload = {
                    category: 'home',
                    region,
                    updatedAt: new Date().toISOString(),
                    trending: trending.slice(0, 12),
                    items: mixed
                };
                feedCache.set(homeKey, { ts: Date.now(), payload });
                res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
                res.end(JSON.stringify({ ...payload, cached: false }));
                return;
            }

            const items = await fetchCategoryItems(category, region, 16);
            res.writeHead(200, { 'Cache-Control': 'public, max-age=3600' });
            res.end(JSON.stringify({
                category,
                region,
                updatedAt: new Date().toISOString(),
                items
            }));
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
