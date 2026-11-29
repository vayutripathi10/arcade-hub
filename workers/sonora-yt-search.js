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

export default {
    async fetch(request) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        try {
            const url = new URL(request.url);

            if (url.pathname === '/search') {
                const q = (url.searchParams.get('q') || '').trim();
                if (!q) {
                    return new Response(JSON.stringify({ error: 'Missing query parameter q' }), {
                        status: 400,
                        headers: CORS_HEADERS
                    });
                }

                const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
                    headers: YT_HEADERS
                });
                const html = await ytRes.text();
                const items = extractVideosFromHtml(html, 18);

                return new Response(JSON.stringify({ query: q, items }), {
                    status: 200,
                    headers: {
                        ...CORS_HEADERS,
                        'Cache-Control': 'public, max-age=300'
                    }
                });
            }

            if (url.pathname === '/trending') {
                const ytRes = await fetch('https://www.youtube.com/results?search_query=trending+music+videos+2026', {
                    headers: YT_HEADERS
                });
                const html = await ytRes.text();
                const items = extractVideosFromHtml(html, 18);

                return new Response(JSON.stringify({ items }), {
                    status: 200,
                    headers: {
                        ...CORS_HEADERS,
                        'Cache-Control': 'public, max-age=1800'
                    }
                });
            }

            return new Response(JSON.stringify({ ok: true, endpoints: ['/search?q=...', '/trending'] }), {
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
