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

function getYouTubeApiKey(env) {
    if (!env) return '';
    return String(env.YOUTUBE_API_KEY || env.YT_API_KEY || '').trim();
}

// Option 2 (Zero-API-Key): Skip Members-Only, Upcoming/Premiere & Paid items right at HTML parse time
function isUnplayableVideoRenderer(v) {
    if (!v || typeof v !== 'object') return true;
    if (v.upcomingEventData) return true;
    const badges = Array.isArray(v.badges) ? v.badges : [];
    for (const b of badges) {
        const mr = b && b.metadataBadgeRenderer;
        if (!mr) continue;
        const style = String(mr.style || '').toUpperCase();
        const label = String(mr.label || '').toLowerCase();
        if (style.includes('MEMBERS_ONLY') || style.includes('COMMERCE')) return true;
        if (/\b(members?\s+only|upcoming|premiere|buy or rent)\b/i.test(label)) return true;
    }
    const overlays = Array.isArray(v.thumbnailOverlays) ? v.thumbnailOverlays : [];
    for (const ov of overlays) {
        const ts = ov && ov.thumbnailOverlayTimeStatusRenderer;
        if (ts && String(ts.style || '').toUpperCase() === 'UPCOMING') return true;
    }
    return false;
}

// Option 1 (1 unit = 50 videos): Batch-check official YouTube Data API v3 status.embeddable + privacyStatus
async function getBlockedEmbedIds(videoIds, apiKey, ctx) {
    const blocked = new Set();
    if (!apiKey || !Array.isArray(videoIds) || !videoIds.length) return blocked;

    const uniqueIds = [];
    const seen = new Set();
    for (const rawId of videoIds) {
        const id = typeof rawId === 'string' ? rawId.trim() : '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(id) && !seen.has(id)) {
            seen.add(id);
            uniqueIds.push(id);
        }
    }
    if (!uniqueIds.length) return blocked;

    // Split into chunks of 50 (YouTube Data API v3 max per 1-unit call)
    const chunks = [];
    for (let i = 0; i < uniqueIds.length; i += 50) {
        chunks.push(uniqueIds.slice(i, i + 50));
    }

    const edgeCache = (typeof caches !== 'undefined' && caches.default) ? caches.default : null;

    await Promise.allSettled(chunks.map(async (chunk) => {
        const sortedKey = chunk.slice().sort().join(',');
        const cacheReq = edgeCache
            ? new Request(`https://sonora-embed-status.internal/v1?ids=${encodeURIComponent(sortedKey)}`, { method: 'GET' })
            : null;

        if (edgeCache && cacheReq) {
            try {
                const hit = await edgeCache.match(cacheReq);
                if (hit) {
                    const cachedBlocked = await hit.json();
                    if (Array.isArray(cachedBlocked)) {
                        cachedBlocked.forEach(id => blocked.add(id));
                        return;
                    }
                }
            } catch {}
        }

        try {
            const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=status&fields=items(id,status(embeddable,privacyStatus))&id=${encodeURIComponent(chunk.join(','))}&key=${encodeURIComponent(apiKey)}`;
            const res = await fetch(apiUrl);
            if (!res.ok) return; // Fail-open safely on quotaExceeded or transient errors
            const data = await res.json();
            if (!data || !Array.isArray(data.items)) return;

            const statusById = new Map();
            for (const entry of data.items) {
                if (entry && entry.id) statusById.set(entry.id, entry.status || {});
            }

            const chunkBlocked = [];
            for (const id of chunk) {
                const st = statusById.get(id);
                // Missing from API response (deleted/private) OR embeddable === false OR non-public
                if (!st || st.embeddable === false || (st.privacyStatus && st.privacyStatus !== 'public')) {
                    blocked.add(id);
                    chunkBlocked.push(id);
                }
            }

            if (edgeCache && cacheReq && ctx && typeof ctx.waitUntil === 'function') {
                ctx.waitUntil(edgeCache.put(cacheReq, new Response(JSON.stringify(chunkBlocked), {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json; charset=utf-8',
                        'Cache-Control': 'public, max-age=21600'
                    }
                })));
            }
        } catch {
            // Fail-open safely on network errors
        }
    }));

    return blocked;
}

async function filterEmbeddableLists(lists, apiKey, ctx) {
    if (!apiKey || !Array.isArray(lists) || !lists.length) {
        return { lists, filteredCount: 0, active: false };
    }
    const allIds = [];
    for (const list of lists) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
            if (item && !item.isPlaylist && item.videoId) {
                allIds.push(item.videoId);
            }
        }
    }
    if (!allIds.length) return { lists, filteredCount: 0, active: true };

    const blocked = await getBlockedEmbedIds(allIds, apiKey, ctx);
    if (!blocked.size) return { lists, filteredCount: 0, active: true };

    let removed = 0;
    const filteredLists = lists.map(list => {
        if (!Array.isArray(list)) return list;
        return list.filter(item => {
            if (!item || item.isPlaylist) return true;
            if (blocked.has(item.videoId)) {
                removed++;
                return false;
            }
            return true;
        });
    });
    return { lists: filteredLists, filteredCount: removed, active: true };
}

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
    if (!isPlaylist && /\b(upcoming|premiere|members?\s+only)\b/i.test(badgeText)) return null;
    const metadataBadges = (meta && meta.metadata && meta.metadata.contentMetadataViewModel && Array.isArray(meta.metadata.contentMetadataViewModel.metadataRows))
        ? meta.metadata.contentMetadataViewModel.metadataRows
        : [];
    for (const row of metadataBadges) {
        if (!row || !Array.isArray(row.metadataParts)) continue;
        for (const p of row.metadataParts) {
            const txt = p && p.text && p.text.content ? String(p.text.content) : '';
            if (/\b(members?\s+only|buy or rent)\b/i.test(txt)) return null;
        }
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
            if (isUnplayableVideoRenderer(v)) return;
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
            if (isUnplayableVideoRenderer(v)) return;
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

const WORKER_CATEGORY_PAGE_QUERIES = {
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

const WORKER_SHORTS_PAGE_QUERIES = [
    'trending shorts india 2026 #shorts',
    'viral music songs dance #shorts india',
    'comedy funny stand up #shorts india 2026',
    'cricket sports highlights #shorts trending',
    'ai tech gadgets facts #shorts 2026',
    'bollywood movie scenes dialogues #shorts',
    'fitness workout yoga health tips #shorts',
    'business stock market motivation facts #shorts'
];

async function fetchWorkerShortsItems(region, page = 1, topic = '', limit = 24) {
    const safePage = Math.max(1, Math.min(8, page || 1));
    const cleanTopic = String(topic || '').replace(/[^a-zA-Z0-9 &\-\u0900-\u097F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
    const suffixes = ['#shorts', '#shorts trending', '#shorts viral 2026', '#shorts latest', '#shorts highlights', '#shorts best', '#shorts top', '#shorts clips'];
    const primaryQ = cleanTopic
        ? `${cleanTopic} ${suffixes[(safePage - 1) % suffixes.length]}`
        : WORKER_SHORTS_PAGE_QUERIES[(safePage - 1) % WORKER_SHORTS_PAGE_QUERIES.length];

    let items = [];
    try {
        const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(primaryQ)}`, { headers: YT_HEADERS });
        const html = await ytRes.text();
        items = extractShortsFromHtml(html, limit, cleanTopic || 'Shorts');
    } catch {}

    if (items.length < 10) {
        try {
            const fallbackQ = WORKER_SHORTS_PAGE_QUERIES[(safePage + 1) % WORKER_SHORTS_PAGE_QUERIES.length];
            const ytRes2 = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackQ)}`, { headers: YT_HEADERS });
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
    return items;
}

function getWorkerCategoryQueryForPage(category, page = 1) {
    const list = WORKER_CATEGORY_PAGE_QUERIES[category];
    if (Array.isArray(list) && list.length) {
        return list[(Math.max(1, page) - 1) % list.length];
    }
    const base = WORKER_CATEGORY_QUERIES[category] || WORKER_CATEGORY_QUERIES.trending;
    if (page <= 1) return base;
    const suffixes = ['', ' latest', ' top hits', ' popular'];
    return `${base}${suffixes[(page - 1) % suffixes.length]}`;
}

async function fetchWorkerCategoryItems(category, env, region, limit = 14, page = 1) {
    const safePage = Math.max(1, Math.min(4, page || 1));
    const apiKey = getYouTubeApiKey(env);
    let items = null;
    if (safePage === 1 && apiKey && (category === 'trending' || category === 'music')) {
        items = await fetchTrendingFromYouTubeApi(apiKey, region);
    }
    if (!items || !items.length) {
        const q = getWorkerCategoryQueryForPage(category, safePage);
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
            const apiKey = getYouTubeApiKey(env);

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

                const searchCache = caches.default;
                const searchCacheKey = new Request(`https://sonora-search.internal/v2/search?q=${encodeURIComponent(q.toLowerCase())}&page=${page}&sort=${encodeURIComponent(sort)}&filter=${encodeURIComponent(filter)}&ef=${apiKey ? 1 : 0}`, { method: 'GET' });
                const cachedSearch = await searchCache.match(searchCacheKey);
                if (cachedSearch) return cachedSearch;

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

                const filteredSearch = await filterEmbeddableLists([items, shorts], apiKey, ctx);
                const safeItems = filteredSearch.lists[0] || [];
                const safeShorts = filteredSearch.lists[1] || [];

                const searchRes = new Response(JSON.stringify({
                    query: q,
                    page,
                    filter: filter || 'all',
                    embedFiltered: filteredSearch.active,
                    items: safeItems,
                    shorts: safeShorts
                }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=600',
                        'X-Sonora-Embed-Filter': filteredSearch.active ? 'active' : 'off'
                    }
                });
                if (safeItems.length && ctx && typeof ctx.waitUntil === 'function') {
                    ctx.waitUntil(searchCache.put(searchCacheKey, searchRes.clone()));
                }
                return searchRes;
            }

            if (url.pathname === '/related') {
                const vid = (url.searchParams.get('v') || '').trim();
                const page = Math.max(1, Math.min(5, parseInt(url.searchParams.get('page') || '1', 10) || 1));
                const rawSeed = (url.searchParams.get('seed') || '').trim();
                const seedVid = /^[a-zA-Z0-9_-]{11}$/.test(rawSeed) ? rawSeed : '';
                const fallbackQ = (url.searchParams.get('q') || '').trim();
                if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
                    return new Response(JSON.stringify({ error: 'Invalid or missing video id v' }), {
                        status: 400,
                        headers: corsHeaders
                    });
                }
                let items = [];
                if (page === 1) {
                    const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`, { headers: YT_HEADERS });
                    const html = await ytRes.text();
                    items = extractRelatedFromWatchHtml(html, 26);
                } else {
                    const targetVid = seedVid || vid;
                    try {
                        const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(targetVid)}`, { headers: YT_HEADERS });
                        const html = await ytRes.text();
                        items = extractRelatedFromWatchHtml(html, 26).filter(x => x && x.videoId !== vid && x.videoId !== targetVid);
                    } catch {}
                    if (items.length < 6 && fallbackQ) {
                        const suffix = page === 2 ? ' related' : (page === 3 ? ' similar' : ' more');
                        const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackQ + suffix)}`, { headers: YT_HEADERS });
                        const html = await ytRes.text();
                        const extra = extractVideosFromHtml(html, 18).filter(x => x && x.videoId !== vid);
                        const seen = new Set(items.map(x => x.videoId));
                        extra.forEach(x => { if (!seen.has(x.videoId)) { seen.add(x.videoId); items.push(x); } });
                    }
                }
                const filteredRel = await filterEmbeddableLists([items], apiKey, ctx);
                const safeRelItems = filteredRel.lists[0] || [];
                const hasMore = page < 5 && safeRelItems.length > 0;
                return new Response(JSON.stringify({ videoId: vid, page, hasMore, embedFiltered: filteredRel.active, items: safeRelItems }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=600',
                        'X-Sonora-Embed-Filter': filteredRel.active ? 'active' : 'off'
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
                const rawPageItems = slice.slice(0, pageSize).map((item, idx) => ({
                    ...item,
                    index: startIndex + idx + 1
                }));
                const filteredPl = await filterEmbeddableLists([rawPageItems], apiKey, ctx);
                const pageItems = filteredPl.lists[0] || [];
                const loadedCount = startIndex + rawPageItems.length;
                const totalVideos = Math.max(data.totalVideos || 0, loadedCount);
                const hasMore = rawPageItems.length > 0 && (slice.length > pageSize || loadedCount < totalVideos);
                return new Response(JSON.stringify({
                    playlistId: listId,
                    title: data.title,
                    totalVideos,
                    hasMore,
                    embedFiltered: filteredPl.active,
                    nextCursorVideoId: rawPageItems.length ? rawPageItems[rawPageItems.length - 1].videoId : '',
                    items: pageItems
                }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=1800',
                        'X-Sonora-Embed-Filter': filteredPl.active ? 'active' : 'off'
                    }
                });
            }

            if (url.pathname === '/trending') {
                const rawRegion = (url.searchParams.get('region') || (request.cf && request.cf.country) || 'IN').toUpperCase();
                const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'IN';
                const cache = caches.default;
                const cacheKey = new Request(`https://sonora-trending.internal/v2/trending?region=${region}&ef=${apiKey ? 1 : 0}`, { method: 'GET' });
                const cached = await cache.match(cacheKey);
                if (cached) {
                    return cached;
                }

                let items = null;
                let source = 'fallback';
                if (apiKey) {
                    items = await fetchTrendingFromYouTubeApi(apiKey, region);
                    if (items && items.length) source = 'youtube-api';
                }
                if (!items || !items.length) {
                    const ytRes = await fetch('https://www.youtube.com/results?search_query=trending+music+videos+2026', {
                        headers: YT_HEADERS
                    });
                    const html = await ytRes.text();
                    const rawItems = extractVideosFromHtml(html, 18);
                    const filteredTr = await filterEmbeddableLists([rawItems], apiKey, ctx);
                    items = filteredTr.lists[0] || [];
                }

                const response = new Response(JSON.stringify({
                    region,
                    source,
                    embedFiltered: Boolean(apiKey),
                    updatedAt: new Date().toISOString(),
                    items
                }), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=3600',
                        'X-Sonora-Embed-Filter': apiKey ? 'active' : 'off'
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
                const topic = (url.searchParams.get('topic') || '').trim().slice(0, 48);
                const rawRegion = (url.searchParams.get('region') || (request.cf && request.cf.country) || 'IN').toUpperCase();
                const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'IN';
                const cache = caches.default;
                const cacheKey = new Request(`https://sonora-feed.internal/v2/feed?category=${category}&region=${region}&page=${page}&topic=${encodeURIComponent(topic.toLowerCase())}&ef=${apiKey ? 1 : 0}`, { method: 'GET' });
                const cached = await cache.match(cacheKey);
                if (cached) return cached;

                let body;
                if (category === 'home') {
                    const pageSize = 56;
                    const poolKey = new Request(`https://sonora-feed.internal/v2/home_pool?region=${region}&ef=${apiKey ? 1 : 0}`, { method: 'GET' });
                    let poolData = null;
                    const cachedPoolRes = await cache.match(poolKey);
                    if (cachedPoolRes) {
                        poolData = await cachedPoolRes.json();
                    }
                    if (!poolData) {
                        const [trending, ...topicLists] = await Promise.all([
                            fetchWorkerCategoryItems('trending', env, region, 18),
                            ...WORKER_HOME_TOPICS.map(t => fetchWorkerCategoryItems(t.key, env, region, 18))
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
                        const filteredHome = await filterEmbeddableLists([allMixed, trending || []], apiKey, ctx);
                        const safeMixed = filteredHome.lists[0] || [];
                        const safeTrending = (filteredHome.lists[1] || []).slice(0, 12);
                        poolData = {
                            updatedAt: new Date().toISOString(),
                            embedFiltered: filteredHome.active,
                            trending: safeTrending,
                            allItems: safeMixed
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
                        embedFiltered: Boolean(poolData.embedFiltered || apiKey),
                        updatedAt: poolData.updatedAt,
                        trending: page === 1 ? (poolData.trending || []) : [],
                        items: slice
                    };
                } else if (category === 'shorts') {
                    const safeShortsPage = Math.max(1, Math.min(8, page));
                    const rawItems = await fetchWorkerShortsItems(region, safeShortsPage, topic, 30);
                    const filteredShorts = await filterEmbeddableLists([rawItems], apiKey, ctx);
                    const items = filteredShorts.lists[0] || [];
                    const hasMore = safeShortsPage < 8 && items.length > 0;
                    body = {
                        category: 'shorts',
                        region,
                        topic,
                        page: safeShortsPage,
                        hasMore,
                        embedFiltered: filteredShorts.active,
                        updatedAt: new Date().toISOString(),
                        items
                    };
                } else {
                    const safeCatPage = Math.max(1, Math.min(4, page));
                    const rawItems = await fetchWorkerCategoryItems(category, env, region, 30, safeCatPage);
                    const filteredCat = await filterEmbeddableLists([rawItems], apiKey, ctx);
                    const items = filteredCat.lists[0] || [];
                    const hasMore = safeCatPage < 4 && items.length > 0;
                    body = {
                        category,
                        region,
                        page: safeCatPage,
                        hasMore,
                        embedFiltered: filteredCat.active,
                        updatedAt: new Date().toISOString(),
                        items
                    };
                }

                const response = new Response(JSON.stringify(body), {
                    status: 200,
                    headers: {
                        ...corsHeaders,
                        'Cache-Control': 'public, max-age=3600',
                        'X-Sonora-Embed-Filter': apiKey ? 'active' : 'off'
                    }
                });
                if (ctx && typeof ctx.waitUntil === 'function') {
                    ctx.waitUntil(cache.put(cacheKey, response.clone()));
                }
                return response;
            }

            if (url.pathname === '/video-meta') {
                const vid = (url.searchParams.get('id') || '').trim();
                if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
                    return new Response(JSON.stringify({ error: 'Invalid videoId' }), { status: 400, headers: corsHeaders });
                }
                const cache = caches.default;
                const cacheKey = new Request(`https://sonora-video-meta.internal/v1?id=${encodeURIComponent(vid)}&ef=${apiKey ? 1 : 0}`, { method: 'GET' });
                const cached = await cache.match(cacheKey);
                if (cached) return cached;

                const parseIsoDur = (iso) => {
                    const m = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
                    if (!m) return 0;
                    return (parseInt(m[1] || '0', 10) * 3600) + (parseInt(m[2] || '0', 10) * 60) + parseInt(m[3] || '0', 10);
                };
                const fmtSec = (sec) => {
                    const s = Math.max(0, Math.floor(Number(sec) || 0));
                    if (!s) return '';
                    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
                    const p = (n) => String(n).padStart(2, '0');
                    return h > 0 ? `${h}:${p(m)}:${p(r)}` : `${m}:${p(r)}`;
                };
                const parseDescChapters = (desc, totalDur) => {
                    if (!desc || typeof desc !== 'string') return [];
                    const raw = [];
                    const rx = /(?:^|[\s(\[-])((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[\s)\]-]|$)/;
                    for (const lineRaw of desc.split(/\r?\n/)) {
                        const line = lineRaw.trim();
                        if (!line || line.length > 240) continue;
                        const m = line.match(rx);
                        if (!m) continue;
                        const parts = m[1].split(':').map(n => parseInt(n, 10));
                        const sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
                        if (!Number.isFinite(sec) || sec < 0 || (totalDur > 0 && sec >= totalDur)) continue;
                        const title = line.replace(m[1], '').replace(/^[\s\-–—:|•·()\[\]]+|[\s\-–—:|•·]+$/g, '').trim() || `Chapter ${raw.length + 1}`;
                        raw.push({ startSec: sec, title: title.slice(0, 120) });
                    }
                    if (raw.length < 2) return [];
                    raw.sort((a, b) => a.startSec - b.startSec);
                    const dedup = raw.filter((ch, i) => i === 0 || ch.startSec > raw[i - 1].startSec);
                    if (dedup.length < 2) return [];
                    return dedup.map((ch, idx) => ({
                        title: ch.title,
                        startSec: ch.startSec,
                        endSec: Math.max(ch.startSec + 10, dedup[idx + 1] ? dedup[idx + 1].startSec : (totalDur > ch.startSec ? totalDur : ch.startSec + 600))
                    }));
                };

                let meta = null;
                if (apiKey) {
                    try {
                        const apiRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(apiKey)}`);
                        if (apiRes.ok) {
                            const apiJson = await apiRes.json();
                            const item = apiJson && Array.isArray(apiJson.items) ? apiJson.items[0] : null;
                            if (item) {
                                const durSec = parseIsoDur(item.contentDetails && item.contentDetails.duration);
                                const desc = (item.snippet && item.snippet.description) || '';
                                meta = {
                                    videoId: vid,
                                    title: (item.snippet && item.snippet.title) || `YouTube Video (${vid})`,
                                    channel: (item.snippet && item.snippet.channelTitle) || 'YouTube',
                                    durationSec: durSec,
                                    duration: fmtSec(durSec),
                                    thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                                    embeddable: !(item.status && item.status.embeddable === false),
                                    chapters: parseDescChapters(desc, durSec)
                                };
                            }
                        }
                    } catch {}
                }

                if (!meta) {
                    const ytRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}&hl=en`, { headers: YT_HEADERS });
                    const html = ytRes.ok ? await ytRes.text() : '';
                    let title = '', channel = 'YouTube', durSec = 0, desc = '', embeddable = true;
                    const prMatch = html.match(/var ytInitialPlayerResponse = (\{[\s\S]*?\});(?:var |<\/script>)/);
                    if (prMatch) {
                        try {
                            const pr = JSON.parse(prMatch[1]);
                            const vd = (pr && pr.videoDetails) || {};
                            const ps = (pr && pr.playabilityStatus) || {};
                            title = String(vd.title || '').trim();
                            channel = String(vd.author || 'YouTube').trim();
                            durSec = Math.max(0, parseInt(vd.lengthSeconds || '0', 10) || 0);
                            desc = String(vd.shortDescription || '');
                            if (ps.playableInEmbed === false) embeddable = false;
                        } catch {}
                    }
                    meta = {
                        videoId: vid,
                        title: title || `YouTube Video (${vid})`,
                        channel: channel || 'YouTube',
                        durationSec: durSec,
                        duration: fmtSec(durSec),
                        thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                        embeddable,
                        chapters: parseDescChapters(desc, durSec)
                    };
                }

                const response = new Response(JSON.stringify(meta), {
                    status: 200,
                    headers: { ...corsHeaders, 'Cache-Control': 'public, max-age=86400' }
                });
                if (ctx && typeof ctx.waitUntil === 'function') {
                    ctx.waitUntil(cache.put(cacheKey, response.clone()));
                }
                return response;
            }

            return new Response(JSON.stringify({ ok: true, endpoints: ['/search?q=...', '/trending?region=IN', '/feed?category=home', '/video-meta?id=...'] }), {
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
