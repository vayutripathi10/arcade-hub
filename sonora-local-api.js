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
            const ytRes = await fetch('https://www.youtube.com/results?search_query=trending+music+videos+2026', { headers: HEADERS });
            const html = await ytRes.text();
            const items = extractVideosFromHtml(html, 16);
            res.writeHead(200);
            res.end(JSON.stringify({ items }));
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
