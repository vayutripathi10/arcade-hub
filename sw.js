const CACHE_NAME = 'arcade-hub-cache-v491';
const CORE_ASSETS = [
    'index.html',
    'retro-hub.html',
    'play-pixel-kingdom.html',
    'pixel-kingdom-frontend/index.html',
    'pixel-kingdom-frontend/style.css',
    'pixel-kingdom-frontend/script.js',
    'hub-style.css',
    'play-goa-ride.html',
    'goa-ride-frontend/thumbnail.jpg',
    'goa-ride-frontend/index.html',
    'goa-ride-frontend/style.css',
    'goa-ride-frontend/assets/vehicle-royal-enfield.png',
    'goa-ride-frontend/assets/vehicle-midnight-911.png',
    'goa-ride-frontend/assets/vehicle-vespa.png',
    'goa-ride-frontend/assets/vehicle-beach-jeep.png',
    'goa-ride-frontend/assets/vehicle-goa-taxi.png',
    'goa-ride-frontend/assets/vehicle-tourist-bus.png',
    'goa-ride-frontend/assets/char-ananya.png',
    'goa-ride-frontend/assets/char-maya.png',
    'goa-ride-frontend/assets/char-rohan.png',
    'goa-ride-frontend/assets/char-kabir.png',
    'goa-ride-frontend/assets/avatar-ananya.png',
    'goa-ride-frontend/assets/avatar-maya.png',
    'goa-ride-frontend/assets/avatar-rohan.png',
    'goa-ride-frontend/assets/avatar-kabir.png',
    'goa-ride-frontend/assets/face-ananya.png',
    'goa-ride-frontend/assets/face-maya.png',
    'goa-ride-frontend/assets/face-rohan.png',
    'goa-ride-frontend/assets/face-kabir.png',
    'goa-ride-frontend/assets/models/manifest.json',
    'sonora.html',
    'sonora-frontend/dist/sonora.min.css',
    'sonora-frontend/dist/keyword-store.min.js',
    'sonora-frontend/dist/sonora.min.js',
    'sonora-frontend/dist/shorts-engine.min.js',
    'sonora-frontend/dist/audio-catalog.min.js',
    'clipdeck.html',
    'clipdeck-manifest.json',
    'clipdeck-frontend/icons/icon-192.png',
    'contact.html',
    'favicon.png',
    'icon-192.png',
    'sonora-icon-192.png',
    'manifest.json',
    'sonora-manifest.json',
    'shared/pwa-setup.js'
];

const DB_NAME = 'offline-analytics';
const STORE_NAME = 'requests';

// IndexedDB Helper Functions
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { autoIncrement: true });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

function saveRequest(requestData) {
    return openDB().then((db) => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.add(requestData);
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e.target.error);
        });
    });
}

function getQueuedRequests() {
    return openDB().then((db) => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.getAll();
            request.onsuccess = (e) => resolve(e.target.result);
            request.onerror = (e) => reject(e.target.error);
        });
    });
}

function clearQueuedRequests() {
    return openDB().then((db) => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.clear();
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e.target.error);
        });
    });
}

// Upload queued offline hits to Google Analytics with backdated queue time (qt) offsets
async function sendQueuedAnalytics() {
    try {
        const requests = await getQueuedRequests();
        if (requests.length === 0) return;
        
        console.log(`[Service Worker] Sending ${requests.length} queued offline Google Analytics hits...`);
        
        for (const req of requests) {
            // Append time difference in ms (qt parameter) to backdate the event timestamp in GA4/UA
            const timeDiff = Date.now() - req.timestamp;
            let targetUrl = req.url;
            
            if (targetUrl.includes('?')) {
                targetUrl += `&qt=${timeDiff}`;
            } else {
                targetUrl += `?qt=${timeDiff}`;
            }
            
            const fetchOptions = {
                method: req.method,
                headers: new Headers(req.headers),
                mode: 'no-cors'
            };
            if (req.method === 'POST' && req.body) {
                fetchOptions.body = req.body;
            }
            
            await fetch(targetUrl, fetchOptions);
        }
        
        await clearQueuedRequests();
        console.log('[Service Worker] Successfully sent and cleared all queued offline Google Analytics hits!');
    } catch (err) {
        console.warn('[Service Worker] Failed to send queued analytics:', err);
    }
}

// Install Event - Pre-cache core shell using cache:'reload' so stale HTTP cache never leaks into new SW
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('[Service Worker] Pre-caching fresh core assets for', CACHE_NAME);
            return Promise.allSettled(
                CORE_ASSETS.map((asset) => {
                    const freshReq = new Request(asset, { cache: 'reload' });
                    return fetch(freshReq)
                        .then((res) => {
                            if (res && res.ok) return cache.put(asset, res);
                        })
                        .catch((err) => {
                            console.warn(`[Service Worker] Failed to pre-cache asset: ${asset}`, err);
                        });
                })
            );
        }).then(() => self.skipWaiting())
    );
});

// Activate Event - Clean up ALL previous caches & notify open clients
self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME) {
                        console.log('[Service Worker] Removing old cache:', key);
                        return caches.delete(key);
                    }
                })
            );
        }).then(async () => {
            await self.clients.claim();
            const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
            for (const client of allClients) {
                client.postMessage({ type: 'SW_CACHE_CLEANED', cacheName: CACHE_NAME });
            }
            // Try to sync any queued offline analytics on Service Worker activation
            return sendQueuedAnalytics().catch(() => {});
        })
    );
});

// Message listener for on-demand cache cleanup and immediate SW activation
self.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    } else if (e.data.type === 'CLEAN_ALL_CACHES') {
        e.waitUntil(
            caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        );
    }
});

// Sync Event - Standard background sync API fallback
self.addEventListener('sync', (e) => {
    if (e.tag === 'sync-analytics') {
        e.waitUntil(sendQueuedAnalytics());
    }
});

// Clean URL helper to map routes to physical .html files in cache
function matchCache(request) {
    // 1. Try EXACT match first (respects ?v= cache-busting query params!)
    return caches.match(request).then((exactRes) => {
        if (exactRes) return exactRes;
        // 2. Fallback to ignoreSearch only when exact versioned entry is absent offline
        return caches.match(request, { ignoreSearch: true });
    }).then((res) => {
        if (res) return res;

        const url = new URL(request.url);
        if (url.origin === self.location.origin) {
            let path = url.pathname;
            // Clean trailing slash
            if (path.endsWith('/') && path.length > 1) {
                path = path.slice(0, -1);
            }
            if (path === '/' || path === '') {
                return caches.match('index.html');
            }
            // Strip leading slash for mapping
            const page = path.substring(1);
            
            // Direct file match check (e.g. page path without query params)
            const directFileMatch = caches.match(page, { ignoreSearch: true });
            return directFileMatch.then((fileRes) => {
                if (fileRes) return fileRes;

                // Check for direct clean URL routes
                const cleanRoots = ['about', 'achievements', 'contact', 'privacy', 'tos', 'updates', 'retro-hub', 'blog', 'pdf-tools', 'utility-hub', 'sonora', 'clipdeck'];
                if (cleanRoots.includes(page)) {
                    return caches.match(page + '.html');
                }
                if (page.startsWith('play-') && !page.endsWith('.html')) {
                    return caches.match(page + '.html');
                }
                if (page.startsWith('blog/') && !page.endsWith('.html')) {
                    return caches.match(page + '.html');
                }
                // Check if requesting an index page inside a folder (e.g. 'neon-arrows-frontend' or 'dino-frontend')
                if (!page.includes('.')) {
                    return caches.match(page + '/index.html', { ignoreSearch: true });
                }
                return null;
            });
        }
        return null;
    });
}

// Fetch Event - Serve with appropriate strategies & capture offline analytics
self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);

    // Only handle HTTP/HTTPS (ignore blob:, data:, chrome-extension, file://, etc.)
    if (!url.protocol.startsWith('http')) return;

    // Never intercept byte-range or local video/audio media streams (needed for ClipDeck/Sonora)
    if (e.request.headers.has('range') || e.request.destination === 'video' || e.request.destination === 'audio') return;

    // Bypass service worker for CDN assets and local background remover model chunks
    if (
        url.hostname === 'youtube-transcript-proxy.vayutripathi.workers.dev' ||
        url.hostname.includes('jsdelivr.net') ||
        url.hostname.includes('esm.sh') ||
        url.hostname.includes('unpkg.com') ||
        url.hostname.includes('staticimgly.com') ||
        url.pathname.includes('/shared/background-removal/')
    ) {
        return;
    }

    // Handle Google Analytics offline queueing
    const isAnalyticsRequest = url.hostname.includes('google-analytics.com') || 
                               url.hostname.includes('analytics.google.com') || 
                               url.pathname.includes('/collect');

    // Never intercept cross-origin requests (YouTube embeds, i.ytimg.com thumbnails, noembed, fonts, CDNs)
    // except Google Analytics offline queueing handled below.
    if (url.origin !== self.location.origin && !isAnalyticsRequest) {
        return;
    }

    // Never intercept non-GET requests (like HEAD deploy cache-cleaner probes) except analytics
    if (e.request.method !== 'GET' && !isAnalyticsRequest) {
        return;
    }

    if (isAnalyticsRequest) {
        e.respondWith(
            fetch(e.request.clone())
                .then((response) => {
                    // Fetch succeeded (online) -> Asynchronously upload any queued hits in background
                    e.waitUntil(sendQueuedAnalytics());
                    return response;
                })
                .catch(async () => {
                    // Fetch failed (offline) -> Extract payload and save to IndexedDB database
                    try {
                        const requestData = {
                            url: e.request.url,
                            method: e.request.method,
                            timestamp: Date.now(),
                            headers: Array.from(e.request.headers.entries()),
                            body: e.request.method === 'POST' ? await e.request.clone().text() : null
                        };
                        await saveRequest(requestData);
                        console.log('[Service Worker] Queued offline Google Analytics hit successfully');
                    } catch (err) {
                        console.warn('[Service Worker] Failed to queue offline GA request:', err);
                    }
                    // Return a fake successful 200 response to prevent client-side JS runtime exceptions
                    return new Response('', { status: 200, statusText: 'OK' });
                })
        );
        return;
    }

    // Fast timeout helper so slow mobile data falls back to instant cache instead of hanging
    const fetchWithTimeout = (req, ms = 1800) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), ms);
        return fetch(req, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
    };

    // Network-First (1.8s fast timeout -> cache fallback) for stylesheets & scripts
    const isCodeAsset =
        e.request.destination === 'style' ||
        e.request.destination === 'script';

    if (isCodeAsset) {
        e.respondWith(
            fetchWithTimeout(e.request, 1800).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200) {
                    const responseToCache = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(e.request, responseToCache));
                }
                sendQueuedAnalytics().catch(() => {});
                return networkResponse;
            }).catch(() => {
                return matchCache(e.request).then((cachedResponse) => {
                    return cachedResponse || new Response('Offline resource not found', { status: 404, statusText: 'Offline' });
                });
            })
        );
        return;
    }

    // Network-First (1.8s fast timeout -> cache fallback) for versioned images & game cover thumbnails
    // so updated cover artwork always appears immediately on deploy!
    const isFreshMediaAsset =
        e.request.destination === 'image' &&
        (url.search.includes('v=') || url.pathname.includes('thumbnail.'));

    if (isFreshMediaAsset) {
        e.respondWith(
            fetchWithTimeout(new Request(e.request, { cache: 'no-cache' }), 1800).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200) {
                    const responseToCache = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(e.request, responseToCache.clone());
                        // Also refresh unversioned pathname entry so offline fallback stays fresh
                        cache.put(url.pathname.replace(/^\//, ''), responseToCache);
                    });
                }
                return networkResponse;
            }).catch(() => {
                return matchCache(e.request).then((cachedResponse) => {
                    return cachedResponse || new Response('Offline resource not found', { status: 404, statusText: 'Offline' });
                });
            })
        );
        return;
    }

    // Stale-While-Revalidate for other static images, audio, video, and fonts
    const isStaticAsset = 
        e.request.destination === 'image' ||
        e.request.destination === 'font' ||
        e.request.destination === 'video' ||
        e.request.destination === 'audio';

    if (isStaticAsset) {
        e.respondWith(
            matchCache(e.request).then((cachedResponse) => {
                if (cachedResponse) {
                    // Fetch in background to update cache (Stale-While-Revalidate)
                    fetch(e.request).then((networkResponse) => {
                        if (networkResponse.status === 200) {
                            caches.open(CACHE_NAME).then((cache) => cache.put(e.request, networkResponse));
                        }
                        // Periodically check/sync queued analytics when online static loads succeed
                        sendQueuedAnalytics().catch(() => {});
                    }).catch(() => {/* Ignore network update failures offline */});
                    return cachedResponse;
                }

                // If not in cache, fetch from network and cache dynamically
                return fetch(e.request).then((networkResponse) => {
                    if (!networkResponse || networkResponse.status !== 200) {
                        return networkResponse;
                    }
                    const responseToCache = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(e.request, responseToCache);
                    });
                    // Trigger sync check
                    sendQueuedAnalytics().catch(() => {});
                    return networkResponse;
                }).catch(() => {
                    return new Response('Offline resource not found', { status: 404, statusText: 'Offline' });
                });
            })
        );
    } else {
        // Ensure HTML responses never carry an outdated Content-Security-Policy blocking YouTube/Sonora
        const ensureUpdatedCSP = (res) => {
            if (!res || !res.headers) return res;
            const csp = res.headers.get('content-security-policy');
            if (!csp || csp.includes('youtube-nocookie.com')) return res;
            const headers = new Headers(res.headers);
            headers.set(
                'content-security-policy',
                csp
                    .replace(/frame-src\s+([^;]+)/i, "frame-src $1 https://www.youtube.com https://*.youtube.com https://www.youtube-nocookie.com https://*.youtube-nocookie.com")
                    .replace(/img-src\s+([^;]+)/i, "img-src $1 https://i.ytimg.com https://*.ytimg.com https://img.youtube.com https://*.youtube.com https://*.ggpht.com https://*.googleusercontent.com")
                    .replace(/connect-src\s+([^;]+)/i, "connect-src $1 https://noembed.com https://www.youtube.com https://*.youtube.com https://*.youtube-nocookie.com")
                    .replace(/child-src\s+([^;]+)/i, "child-src $1 https://www.youtube.com https://*.youtube.com https://www.youtube-nocookie.com https://*.youtube-nocookie.com")
            );
            return new Response(res.body, {
                status: res.status,
                statusText: res.statusText,
                headers
            });
        };

        // Network-First (2s fast timeout -> instant cache fallback on slow mobile data) for HTML pages
        e.respondWith(
            fetchWithTimeout(e.request, 2000).then((networkResponse) => {
                const cleanResponse = ensureUpdatedCSP(networkResponse);
                if (cleanResponse.status === 200) {
                    const responseToCache = cleanResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(e.request, responseToCache));
                }
                // Trigger sync check
                e.waitUntil(sendQueuedAnalytics().catch(() => {}));
                return cleanResponse;
            }).catch(() => {
                // On offline network error, fallback to cache
                return matchCache(e.request).then((cachedResponse) => {
                    if (cachedResponse) return ensureUpdatedCSP(cachedResponse);
                    if (e.request.mode === 'navigate') {
                        return caches.match('index.html').then(ensureUpdatedCSP);
                    }
                });
            })
        );
    }
});
