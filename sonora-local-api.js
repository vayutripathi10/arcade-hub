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
                const page = Math.max(1, parseInt(reqUrl.searchParams.get('page') || '1', 10) || 1);
                const pageSize = 40;
                const homeKey = `home_pool:${region}`;
                let cachedPool = feedCache.get(homeKey);
                if (forceRefresh || !cachedPool || (Date.now() - cachedPool.ts) >= TRENDING_TTL_MS) {
                    const [trending, ...topicLists] = await Promise.all([
                        fetchCategoryItems('trending', region, 12),
                        ...HOME_MIX_TOPICS.map(t => fetchCategoryItems(t.key, region, 12))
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
