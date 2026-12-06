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
            if (!q) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Missing query parameter q' }));
                return;
            }
            const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { headers: HEADERS });
            const html = await ytRes.text();
            const items = extractVideosFromHtml(html, 16);
            res.writeHead(200);
            res.end(JSON.stringify({ query: q, items }));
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
