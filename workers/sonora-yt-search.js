// Cloudflare Worker: Sonora Live YouTube Search & Trending API
// Deploy on Cloudflare Workers (Free Tier: 100,000 req/day)
// Suggested worker name: sonora-yt-search -> https://sonora-yt-search.<your-subdomain>.workers.dev

const YT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9'
};

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8'
};

function extractVideosFromHtml(html, limit = 18) {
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
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        try {
            const url = new URL(request.url);

            if (url.pathname === '/search') {
                const q = (url.searchParams.get('q') || '').trim();
                const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
                if (!q) {
                    return new Response(JSON.stringify({ error: 'Missing query parameter q' }), {
                        status: 400,
                        headers: CORS_HEADERS
                    });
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
                    queries.map(u => fetch(u, { headers: YT_HEADERS }).then(r => r.text()).catch(() => ''))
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

                return new Response(JSON.stringify({ query: q, page, items }), {
                    status: 200,
                    headers: {
                        ...CORS_HEADERS,
                        'Cache-Control': 'public, max-age=300'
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
                        ...CORS_HEADERS,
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
                                headers: { ...CORS_HEADERS, 'Cache-Control': 'public, max-age=3600' }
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
                        ...CORS_HEADERS,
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
                headers: CORS_HEADERS
            });
        } catch (err) {
            return new Response(JSON.stringify({ error: err.message || 'Search failed' }), {
                status: 500,
                headers: CORS_HEADERS
            });
        }
    }
};
