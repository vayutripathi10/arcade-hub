// Cloudflare Pages Function: Dynamic Open Graph / Social Link Preview for /sonora?v=<videoId>
// When a Sonora video link is shared on WhatsApp, Telegram, Instagram, Discord, X, or iMessage,
// this injects the exact video title and YouTube HD thumbnail into og:title / og:image / twitter:image.
// Normal /sonora requests (without ?v=) pass straight through with zero overhead.

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function sanitizeMetaText(str, maxLen = 140) {
    return String(str || '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function isPlaceholderTitle(title, videoId) {
    const t = String(title || '').trim();
    if (!t || t === videoId) return true;
    return /^(YouTube\s+(Video|Tutorial|Track)|Video|Sonora\s+Video)\b/i.test(t);
}

async function fetchOEmbedMeta(videoId) {
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1600);
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
        const res = await fetch(oembedUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return null;
        const data = await res.json();
        return {
            title: sanitizeMetaText(data && data.title, 140),
            author: sanitizeMetaText(data && data.author_name, 80)
        };
    } catch {
        return null;
    }
}

export async function onRequestGet(context) {
    const { request, next } = context;
    const url = new URL(request.url);
    const rawId = (url.searchParams.get('v') || url.searchParams.get('video') || url.searchParams.get('id') || '').trim();

    // Fast path: no valid ?v= parameter -> serve static /sonora untouched
    if (!VIDEO_ID_RE.test(rawId)) {
        return next();
    }

    const assetResponse = await next();
    const contentType = assetResponse.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
        return assetResponse;
    }

    let videoTitle = sanitizeMetaText(url.searchParams.get('title') || '', 140);
    let authorName = '';

    if (isPlaceholderTitle(videoTitle, rawId)) {
        const fetched = await fetchOEmbedMeta(rawId);
        if (fetched && fetched.title) {
            videoTitle = fetched.title;
            authorName = fetched.author || '';
        }
    }

    const displayTitle = videoTitle || 'Watch on Sonora';
    const fullOgTitle = `${displayTitle} — Sonora`;
    const description = authorName
        ? `Watch "${displayTitle}" by ${authorName} ad-free on Sonora by Arcade Hub.`
        : `Watch "${displayTitle}" ad-free on Sonora by Arcade Hub — zero ads, zero login.`;
    const thumbUrl = `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`;
    const canonicalShareUrl = url.toString();

    const metaMap = {
        'og:title': fullOgTitle,
        'og:description': description,
        'og:image': thumbUrl,
        'og:url': canonicalShareUrl,
        'twitter:title': fullOgTitle,
        'twitter:description': description,
        'twitter:image': thumbUrl
    };

    const rewriter = new HTMLRewriter()
        .on('title', {
            element(el) {
                el.setInnerContent(fullOgTitle);
            }
        })
        .on('meta[property], meta[name]', {
            element(el) {
                const key = el.getAttribute('property') || el.getAttribute('name');
                if (key && metaMap[key]) {
                    el.setAttribute('content', metaMap[key]);
                }
            }
        });

    const transformed = rewriter.transform(assetResponse);
    const headers = new Headers(transformed.headers);
    headers.set('Cache-Control', 'public, max-age=300');
    return new Response(transformed.body, {
        status: transformed.status,
        statusText: transformed.statusText,
        headers
    });
}
