// Sonora Lazy-Loaded Vertical Shorts Player Engine (loaded on demand when entering Shorts Mode)
export function createShortsEngine(ctx) {
    const {
        STATE,
        SONORA_YT_API_BASE,
        YTM_HOME_TOPICS,
        ytmShortsState,
        ytmHomeShortsState,
        shell,
        playerWrap,
        topTabsEl,
        bottomNavEl,
        getIsYtmActive,
        setCurrentSection,
        clearSearchQuery,
        setSection,
        exitWatchMode,
        destroyActivePlayerIframe,
        syncYtmMiniPlayer,
        getHiddenVideos,
        getFollowedChannels,
        getRelatedHomeShortsTopic,
        loadYtmHomeShorts,
        fetchLiveYouTubeShorts,
        getShortsPlayerSrc,
        escapeHtml,
        attachThumbnailFallback,
        saveState,
        showToast,
        toggleFavorite,
        toggleSaveTrack,
        shareSonoraTrack,
        toggleFollowChannel,
        hideVideoId,
        hideChannelName,
        markVideoUnavailableSilently
    } = ctx;

    let consecutiveErrorSkips = 0;

    const shortsStageEl = document.getElementById('ytm-shorts-stage');
    const shortsViewportEl = document.getElementById('ytm-shorts-viewport');
    const shortsStageInnerEl = document.getElementById('ytm-shorts-stage-inner');
    const shortsVolBtn = document.getElementById('ytm-shorts-vol-btn');
    const shortsMoreBtn = document.getElementById('ytm-shorts-more-btn');
    const shortsSheetOverlayEl = document.getElementById('ytm-shorts-sheet-overlay');
    const shortsSheetBackdropEl = document.getElementById('ytm-shorts-sheet-backdrop');
    const shortsSheetListEl = document.getElementById('ytm-shorts-sheet-list');
    const shortsHairlineFillEl = document.getElementById('ytm-shorts-hairline-fill');
    const shortsPlayerMountEl = document.getElementById('ytm-shorts-player-mount');
    const shortsGestureLayerEl = document.getElementById('ytm-shorts-gesture-layer');
    const shortsTapFeedbackEl = document.getElementById('ytm-shorts-tap-feedback');
    const shortsBackdropImgEl = document.getElementById('ytm-shorts-backdrop-img');
    const shortsLoadingEl = document.getElementById('ytm-shorts-loading');
    const shortsUnavailEl = document.getElementById('ytm-shorts-unavail');
    const shortsSkipBtn = document.getElementById('ytm-shorts-skip-btn');
    const shortsCounterEl = document.getElementById('ytm-shorts-counter');
    const shortsAvatarEl = document.getElementById('ytm-shorts-avatar');
    const shortsChannelEl = document.getElementById('ytm-shorts-channel');
    const shortsFollowBtn = document.getElementById('ytm-shorts-follow-btn');
    const shortsTitleEl = document.getElementById('ytm-shorts-title');
    const shortsMetaSubEl = document.getElementById('ytm-shorts-meta-sub');
    const shortsLikeBtn = document.getElementById('ytm-shorts-like-btn');
    const shortsSaveBtn = document.getElementById('ytm-shorts-save-btn');
    const shortsShareBtn = document.getElementById('ytm-shorts-share-btn');
    const shortsLoopBtn = document.getElementById('ytm-shorts-loop-btn');
    const shortsLoopLabelEl = document.getElementById('ytm-shorts-loop-label');
    const shortsHideBtn = document.getElementById('ytm-shorts-hide-btn');
    const shortsPrevBtn = document.getElementById('ytm-shorts-prev-btn');
    const shortsNextBtn = document.getElementById('ytm-shorts-next-btn');
    const shortsMobPrevBtn = document.getElementById('ytm-shorts-mob-prev');
    const shortsMobNextBtn = document.getElementById('ytm-shorts-mob-next');
    const shortsNextPeekBtn = document.getElementById('ytm-shorts-next-peek');
    const shortsPeekThumbEl = document.getElementById('ytm-shorts-peek-thumb');
    const shortsPeekTitleEl = document.getElementById('ytm-shorts-peek-title');

    const SHORTS_VOL_ON_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
    const SHORTS_VOL_OFF_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

    const syncShortsMuteBtn = () => {
        if (!shortsVolBtn) return;
        shortsVolBtn.classList.toggle('is-muted', Boolean(ytmShortsState.isMuted));
        shortsVolBtn.innerHTML = ytmShortsState.isMuted ? SHORTS_VOL_OFF_SVG : SHORTS_VOL_ON_SVG;
        shortsVolBtn.title = ytmShortsState.isMuted ? 'Unmute' : 'Mute';
        shortsVolBtn.setAttribute('aria-label', ytmShortsState.isMuted ? 'Unmute Short' : 'Mute Short');
    };

    const sendShortsIframeCommand = (func, args = []) => {
        const f = document.getElementById('sonora-shorts-iframe');
        if (!f || !f.contentWindow) return;
        try {
            f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
        } catch {}
    };

    const stopShortsIframe = () => {
        ytmShortsState.iframeReady = false;
        ytmShortsState.currentVideoId = '';
        if (!shortsPlayerMountEl) return;
        const existing = shortsPlayerMountEl.querySelectorAll('iframe');
        existing.forEach(f => {
            try {
                if (f.contentWindow) {
                    f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'stopVideo', args: [] }), '*');
                }
                f.src = 'about:blank';
                f.remove();
            } catch {}
        });
        shortsPlayerMountEl.innerHTML = '';
    };

    const getActiveShortItem = () => {
        if (!ytmShortsState.items.length) return null;
        const idx = Math.max(0, Math.min(ytmShortsState.items.length - 1, ytmShortsState.index));
        return ytmShortsState.items[idx] || null;
    };

    const syncShortsActionButtons = () => {
        const item = getActiveShortItem();
        if (!item) return;
        const isFav = STATE.favorites.includes(item.videoId);
        const isSaved = STATE.items.some(i => i && i.videoId === item.videoId);
        const chName = (item.channel && item.channel !== 'YouTube Shorts') ? item.channel : '';
        const isFollowing = chName ? getFollowedChannels().some(c => c.toLowerCase() === chName.toLowerCase()) : false;

        if (shortsLikeBtn) {
            shortsLikeBtn.classList.toggle('is-liked', isFav);
            const svg = shortsLikeBtn.querySelector('svg');
            if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
        }
        if (shortsSaveBtn) {
            shortsSaveBtn.classList.toggle('is-saved', isSaved);
        }
        if (shortsFollowBtn) {
            if (!chName) {
                shortsFollowBtn.hidden = true;
            } else {
                shortsFollowBtn.hidden = false;
                shortsFollowBtn.classList.toggle('is-following', isFollowing);
                shortsFollowBtn.textContent = isFollowing ? 'Following ✓' : '+ Follow';
            }
        }
        if (shortsLoopBtn) {
            shortsLoopBtn.classList.toggle('is-loop', !ytmShortsState.autoNext);
            if (shortsLoopLabelEl) shortsLoopLabelEl.textContent = ytmShortsState.autoNext ? 'Auto' : 'Loop';
        }
        syncShortsMuteBtn();
        const atStart = ytmShortsState.index <= 0;
        const atEnd = ytmShortsState.index >= ytmShortsState.items.length - 1 && !ytmShortsState.hasMore;
        if (shortsPrevBtn) shortsPrevBtn.disabled = atStart;
        if (shortsMobPrevBtn) shortsMobPrevBtn.disabled = atStart;
        if (shortsNextBtn) shortsNextBtn.disabled = atEnd;
        if (shortsMobNextBtn) shortsMobNextBtn.disabled = atEnd;
    };

    const mountOrLoadShortVideo = (item) => {
        if (!shortsPlayerMountEl || !item || !item.videoId) return;
        if (shortsUnavailEl) shortsUnavailEl.setAttribute('hidden', '');
        const vid = item.videoId;
        ytmShortsState.currentVideoId = vid;
        ytmShortsState.lastEndedVid = '';
        ytmShortsState.shortDuration = 0;
        ytmShortsState.isPlaying = true;
        if (shortsHairlineFillEl) shortsHairlineFillEl.style.width = '0%';

        const existingFrame = document.getElementById('sonora-shorts-iframe');
        if (existingFrame && ytmShortsState.iframeReady) {
            sendShortsIframeCommand('loadVideoById', [vid]);
            sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
            if (ytmShortsState.playbackRate !== 1) {
                sendShortsIframeCommand('setPlaybackRate', [ytmShortsState.playbackRate]);
            }
            sendShortsIframeCommand('playVideo');
            return;
        }

        stopShortsIframe();
        ytmShortsState.currentVideoId = vid;
        ytmShortsState.isPlaying = true;
        const src = getShortsPlayerSrc(STATE.mode, vid);
        shortsPlayerMountEl.innerHTML = `
            <iframe
                id="sonora-shorts-iframe"
                src="${src}"
                title="${escapeHtml(item.title || 'Sonora Short')}"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowfullscreen
                webkitallowfullscreen
                mozallowfullscreen
                referrerpolicy="strict-origin-when-cross-origin">
            </iframe>
        `;
        const mounted = document.getElementById('sonora-shorts-iframe');
        if (mounted) {
            const targetOrigin = STATE.mode === 'official' ? 'https://www.youtube.com' : 'https://www.youtube-nocookie.com';
            const registerShortsTelemetry = () => {
                try {
                    if (mounted.contentWindow) {
                        mounted.contentWindow.postMessage(JSON.stringify({
                            event: 'listening',
                            id: 2,
                            channel: 'widget'
                        }), targetOrigin);
                        sendShortsIframeCommand('addEventListener', ['onStateChange']);
                        sendShortsIframeCommand('addEventListener', ['onError']);
                    }
                } catch {}
            };
            mounted.addEventListener('load', () => {
                registerShortsTelemetry();
                setTimeout(registerShortsTelemetry, 350);
                setTimeout(registerShortsTelemetry, 950);
            });
        }
    };

    const loadMoreShortsIfNeeded = async (force = false) => {
        if (!SONORA_YT_API_BASE) return;
        const remaining = ytmShortsState.items.length - 1 - ytmShortsState.index;
        if (!force && (remaining > 4 || !ytmShortsState.hasMore || ytmShortsState.loadingMore)) return;
        if (ytmShortsState.loadingMore) return;

        const isInitial = ytmShortsState.items.length === 0;
        let nextPage = isInitial ? 1 : (ytmShortsState.page + 1);
        let fetchTopic = ytmShortsState.topic;
        if (!isInitial && nextPage > 8) {
            const rotateTopics = ['', ...YTM_HOME_TOPICS.slice(1)];
            fetchTopic = rotateTopics[ytmShortsState.fallbackTopicIdx % rotateTopics.length];
            ytmShortsState.fallbackTopicIdx += 1;
            ytmShortsState.topic = fetchTopic;
            nextPage = 1;
        }
        if (isInitial) {
            ytmShortsState.loading = true;
            if (shortsLoadingEl) shortsLoadingEl.removeAttribute('hidden');
        } else {
            ytmShortsState.loadingMore = true;
        }

        const res = await fetchLiveYouTubeShorts(nextPage, fetchTopic, false);
        ytmShortsState.loading = false;
        ytmShortsState.loadingMore = false;
        if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');

        if (res && Array.isArray(res.items) && res.items.length) {
            const hiddenSet = getHiddenVideos();
            const existingIds = new Set(ytmShortsState.items.map(x => x && x.videoId));
            const freshItems = res.items.filter(x => x && x.videoId && !existingIds.has(x.videoId) && !hiddenSet.has(x.videoId));
            ytmShortsState.items = [...ytmShortsState.items, ...freshItems];
            ytmShortsState.page = res.page || nextPage;
            ytmShortsState.hasMore = true;
            ytmShortsState.fetchedAt = Date.now();
            if (isInitial && ytmShortsState.active && ytmShortsState.items.length) {
                ytmShortsState.index = 0;
                ytmShortsState.pendingAdvanceAfterLoad = false;
                renderCurrentShort(0);
            } else if (ytmShortsState.active) {
                if (ytmShortsState.pendingAdvanceAfterLoad && ytmShortsState.index + 1 < ytmShortsState.items.length) {
                    ytmShortsState.pendingAdvanceAfterLoad = false;
                    ytmShortsState.index += 1;
                    renderCurrentShort(1);
                } else {
                    ytmShortsState.pendingAdvanceAfterLoad = false;
                    renderShortsPeekAndCounter();
                    syncShortsActionButtons();
                }
            }
        } else {
            const rotateTopics = ['', ...YTM_HOME_TOPICS.slice(1)];
            ytmShortsState.topic = rotateTopics[ytmShortsState.fallbackTopicIdx % rotateTopics.length];
            ytmShortsState.fallbackTopicIdx += 1;
            ytmShortsState.page = 0;
            ytmShortsState.hasMore = ytmShortsState.fallbackTopicIdx < rotateTopics.length + 2;
            ytmShortsState.pendingAdvanceAfterLoad = false;
            syncShortsActionButtons();
        }
    };

    const renderShortsPeekAndCounter = () => {
        const total = ytmShortsState.items.length;
        if (shortsCounterEl) {
            shortsCounterEl.textContent = total ? `${ytmShortsState.index + 1} / ${total}${ytmShortsState.hasMore ? '+' : ''}` : '0 / 0';
        }
        const nextItem = ytmShortsState.items[ytmShortsState.index + 1] || null;
        if (shortsNextPeekBtn) {
            if (nextItem) {
                shortsNextPeekBtn.removeAttribute('hidden');
                if (shortsPeekThumbEl) {
                    shortsPeekThumbEl.src = nextItem.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(nextItem.videoId)}/hqdefault.jpg`;
                    attachThumbnailFallback(shortsPeekThumbEl, nextItem.videoId);
                }
                if (shortsPeekTitleEl) {
                    shortsPeekTitleEl.textContent = `Next: ${nextItem.title || 'Short'}`;
                }
            } else {
                shortsNextPeekBtn.setAttribute('hidden', '');
            }
        }
        // Pre-warm next Short's backdrop image so swipe feels instant
        if (nextItem && nextItem.videoId) {
            const preImg = new Image();
            preImg.referrerPolicy = 'no-referrer';
            preImg.src = nextItem.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(nextItem.videoId)}/hqdefault.jpg`;
        }
    };

    const closeShortsOptionsSheet = () => {
        if (shortsSheetOverlayEl) shortsSheetOverlayEl.setAttribute('hidden', '');
    };

    const setShortsClearScreen = (enabled) => {
        ytmShortsState.clearScreen = Boolean(enabled);
        if (shortsStageEl) shortsStageEl.classList.toggle('is-clear-screen', ytmShortsState.clearScreen);
    };

    const openShortsOptionsSheet = () => {
        if (!shortsSheetOverlayEl || !shortsSheetListEl) return;
        const item = getActiveShortItem();
        if (!item) return;

        const speedSteps = [0.5, 0.75, 1, 1.25, 1.5, 2];
        const qualitySteps = [
            { key: 'default', label: 'Auto' },
            { key: 'hd1080', label: '1080p HD' },
            { key: 'hd720', label: '720p HD' },
            { key: 'large', label: '480p' },
            { key: 'medium', label: '360p' }
        ];
        const curQualityObj = qualitySteps.find(q => q.key === ytmShortsState.quality) || qualitySteps[0];
        const chName = (item.channel && item.channel !== 'YouTube Shorts') ? item.channel : '';

        const rows = [
            {
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
                label: 'Clear screen',
                value: ytmShortsState.clearScreen ? 'On' : 'Off',
                action: () => {
                    setShortsClearScreen(!ytmShortsState.clearScreen);
                    closeShortsOptionsSheet();
                    if (ytmShortsState.clearScreen) showToast('Clear screen — tap anywhere to show controls');
                }
            },
            {
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M9 10H7a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2"/><path d="M17 10h-2a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2"/></svg>',
                label: 'Captions',
                value: ytmShortsState.captionsOn ? 'On ›' : 'Off ›',
                action: () => {
                    ytmShortsState.captionsOn = !ytmShortsState.captionsOn;
                    sendShortsIframeCommand(ytmShortsState.captionsOn ? 'loadModule' : 'unloadModule', ['captions']);
                    showToast(ytmShortsState.captionsOn ? 'Captions enabled' : 'Captions turned off');
                    openShortsOptionsSheet();
                }
            },
            {
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
                label: 'Playback speed',
                value: `${ytmShortsState.playbackRate === 1 ? 'Normal' : `${ytmShortsState.playbackRate}x`} ›`,
                action: () => {
                    const idx = speedSteps.indexOf(ytmShortsState.playbackRate);
                    const nextRate = speedSteps[(idx + 1) % speedSteps.length];
                    ytmShortsState.playbackRate = nextRate;
                    sendShortsIframeCommand('setPlaybackRate', [nextRate]);
                    showToast(`Playback speed: ${nextRate === 1 ? 'Normal (1x)' : `${nextRate}x`}`);
                    openShortsOptionsSheet();
                }
            },
            {
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
                label: 'Quality',
                value: `${curQualityObj.label} ›`,
                action: () => {
                    const qIdx = qualitySteps.findIndex(q => q.key === ytmShortsState.quality);
                    const nextQ = qualitySteps[(qIdx + 1) % qualitySteps.length];
                    ytmShortsState.quality = nextQ.key;
                    sendShortsIframeCommand('setPlaybackQuality', [nextQ.key]);
                    showToast(`Quality: ${nextQ.label}`);
                    openShortsOptionsSheet();
                }
            },
            {
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
                label: 'After Short ends',
                value: ytmShortsState.autoNext ? 'Auto-Next ↓' : 'Loop 🔁',
                action: () => {
                    ytmShortsState.autoNext = !ytmShortsState.autoNext;
                    syncShortsActionButtons();
                    showToast(ytmShortsState.autoNext ? 'Auto-Next Short enabled ↓' : 'Loop current Short enabled 🔁');
                    openShortsOptionsSheet();
                }
            },
            { divider: true },
            {
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/></svg>',
                label: 'Not interested',
                value: '',
                action: () => {
                    closeShortsOptionsSheet();
                    hideVideoId(item.videoId, item.title);
                    ytmShortsState.items.splice(ytmShortsState.index, 1);
                    if (ytmShortsState.index >= ytmShortsState.items.length) {
                        ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
                    }
                    renderCurrentShort(1);
                }
            }
        ];

        if (chName) {
            rows.push({
                icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
                label: `Don't recommend ${chName}`,
                value: '',
                action: () => {
                    closeShortsOptionsSheet();
                    hideChannelName(chName);
                    ytmShortsState.items = ytmShortsState.items.filter(s => !s || String(s.channel || '').toLowerCase() !== chName.toLowerCase());
                    if (ytmShortsState.index >= ytmShortsState.items.length) {
                        ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
                    }
                    renderCurrentShort(1);
                }
            });
        }

        rows.push({
            icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
            label: 'Share Short',
            value: '',
            action: () => {
                closeShortsOptionsSheet();
                shareSonoraTrack({ videoId: item.videoId, title: item.title || 'Sonora Short' });
            }
        });

        shortsSheetListEl.innerHTML = '';
        const frag = document.createDocumentFragment();
        rows.forEach(r => {
            if (r.divider) {
                const div = document.createElement('div');
                div.className = 'ytm-shorts-sheet-divider';
                frag.appendChild(div);
                return;
            }
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ytm-shorts-sheet-row';
            btn.innerHTML = `
                <span class="ytm-shorts-sheet-left">
                    <span class="ytm-shorts-sheet-icon">${r.icon}</span>
                    <span>${escapeHtml(r.label)}</span>
                </span>
                ${r.value ? `<span class="ytm-shorts-sheet-val">${escapeHtml(r.value)}</span>` : ''}
            `;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                r.action();
            });
            frag.appendChild(btn);
        });
        shortsSheetListEl.appendChild(frag);
        shortsSheetOverlayEl.removeAttribute('hidden');
    };

    const renderCurrentShort = (animDir = 0) => {
        if (!ytmShortsState.active) return;
        closeShortsOptionsSheet();
        setShortsClearScreen(false);
        if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');
        const item = getActiveShortItem();
        if (!item) {
            if (!ytmShortsState.loading) loadMoreShortsIfNeeded(true);
            return;
        }

        if (shortsStageInnerEl && animDir !== 0) {
            const cls = animDir > 0 ? 'is-slide-up' : 'is-slide-down';
            shortsStageInnerEl.classList.add(cls);
            setTimeout(() => {
                if (shortsStageInnerEl) shortsStageInnerEl.classList.remove('is-slide-up', 'is-slide-down');
            }, 180);
        }

        const chName = item.channel || 'YouTube Shorts';
        const initial = (chName.replace(/[^\w\u0900-\u097F]/g, '').charAt(0) || 'S').toUpperCase();
        if (shortsAvatarEl) shortsAvatarEl.textContent = initial;
        if (shortsChannelEl) shortsChannelEl.textContent = chName;
        if (shortsTitleEl) shortsTitleEl.textContent = item.title || 'YouTube Short';
        const metaParts = [];
        if (item.views) metaParts.push(item.views);
        if (item.published) metaParts.push(item.published);
        if (item.category && item.category !== 'Shorts') metaParts.push(item.category);
        if (shortsMetaSubEl) shortsMetaSubEl.textContent = metaParts.join(' · ');

        if (shortsBackdropImgEl) {
            shortsBackdropImgEl.src = item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`;
            attachThumbnailFallback(shortsBackdropImgEl, item.videoId);
        }

        const histIdx = STATE.history.findIndex(h => h && h.videoId === item.videoId);
        if (histIdx > -1) STATE.history.splice(histIdx, 1);
        STATE.history.unshift({
            id: `yt-${item.videoId}`,
            videoId: item.videoId,
            title: item.title || item.videoId,
            channel: chName,
            category: item.category || 'Shorts',
            views: item.views || '',
            published: item.published || '',
            duration: 'Shorts',
            isShort: true,
            thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`,
            playedAt: Date.now()
        });
        if (STATE.history.length > 50) STATE.history.pop();
        saveState();

        renderShortsPeekAndCounter();
        syncShortsActionButtons();
        mountOrLoadShortVideo(item);
        loadMoreShortsIfNeeded(false);
    };

    const goToShortDelta = (delta) => {
        if (!ytmShortsState.active || !ytmShortsState.items.length) return;
        const now = Date.now();
        if ((now - ytmShortsState.lastNavAt) < 220) return;
        const nextIdx = ytmShortsState.index + delta;
        if (nextIdx < 0) return;
        if (nextIdx >= ytmShortsState.items.length) {
            if (ytmShortsState.hasMore) {
                ytmShortsState.pendingAdvanceAfterLoad = true;
                loadMoreShortsIfNeeded(true);
                showToast('Loading more Shorts…');
            } else {
                showToast('You reached the end of Shorts');
            }
            return;
        }
        ytmShortsState.lastNavAt = now;
        ytmShortsState.index = nextIdx;
        renderCurrentShort(delta);
    };

    const openShortsMode = (seedItems = null, startIndex = 0, topic = '') => {
        exitWatchMode();
        destroyActivePlayerIframe();
        STATE.isPlaying = false;
        if (STATE.bgAudio) {
            try { STATE.bgAudio.pause(); } catch {}
        }
        shell.classList.remove('has-active-player', 'has-mini-player', 'is-scroll-chrome-hidden', 'is-sidebar-drawer-open');
        if (playerWrap) playerWrap.setAttribute('hidden', '');
        syncYtmMiniPlayer();

        clearSearchQuery();
        setCurrentSection('shorts');
        ytmShortsState.active = true;
        shell.classList.add('is-shorts-mode');
        if (shortsStageEl) shortsStageEl.removeAttribute('hidden');

        if (topTabsEl) {
            topTabsEl.querySelectorAll('.ytm-top-tab').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.ytmTab === 'shorts');
            });
        }
        if (bottomNavEl) {
            bottomNavEl.querySelectorAll('.ytm-nav-item').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.ytmNav === 'shorts');
            });
        }

        if (Array.isArray(seedItems) && seedItems.length) {
            const hiddenSet = getHiddenVideos();
            const cleanSeed = seedItems.filter(x => x && x.videoId && !hiddenSet.has(x.videoId));
            if (cleanSeed.length) {
                ytmShortsState.items = cleanSeed.slice();
                ytmShortsState.index = Math.max(0, Math.min(cleanSeed.length - 1, startIndex || 0));
                ytmShortsState.topic = String(topic || '').trim();
                ytmShortsState.page = 1;
                ytmShortsState.hasMore = true;
                ytmShortsState.fetchedAt = Date.now();
                renderCurrentShort(0);
                return;
            }
        }

        if (!ytmShortsState.items.length && ytmHomeShortsState.items.length) {
            const hiddenSet = getHiddenVideos();
            ytmShortsState.items = ytmHomeShortsState.items.filter(x => x && x.videoId && !hiddenSet.has(x.videoId));
            ytmShortsState.index = 0;
            ytmShortsState.topic = ytmHomeShortsState.topic || '';
            ytmShortsState.page = 1;
            ytmShortsState.hasMore = true;
            ytmShortsState.fetchedAt = Date.now();
        }

        if (ytmShortsState.items.length) {
            renderCurrentShort(0);
        } else {
            ytmShortsState.topic = '';
            ytmShortsState.page = 1;
            ytmShortsState.hasMore = true;
            const personalForShorts = window.SonoraKeywordStore
                ? window.SonoraKeywordStore.getPersonalKeywords({ maxSearch: 6, maxInterest: 6 })
                : [];
            if (personalForShorts.length) {
                if (shortsLoadingEl) shortsLoadingEl.removeAttribute('hidden');
                loadYtmHomeShorts(getRelatedHomeShortsTopic(), false).then(() => {
                    if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');
                    if (!ytmShortsState.active) return;
                    const hiddenSet = getHiddenVideos();
                    const seeded = (ytmHomeShortsState.items || []).filter(x => x && x.videoId && !hiddenSet.has(x.videoId));
                    if (seeded.length) {
                        ytmShortsState.items = seeded;
                        ytmShortsState.index = 0;
                        ytmShortsState.page = 1;
                        ytmShortsState.hasMore = true;
                        renderCurrentShort(0);
                    } else {
                        loadMoreShortsIfNeeded(true);
                    }
                });
            } else {
                loadMoreShortsIfNeeded(true);
            }
        }
    };

    const exitShortsMode = (targetSection = 'home', skipRender = false) => {
        if (!ytmShortsState.active && !shell.classList.contains('is-shorts-mode')) return;
        closeShortsOptionsSheet();
        setShortsClearScreen(false);
        stopShortsIframe();
        ytmShortsState.active = false;
        shell.classList.remove('is-shorts-mode');
        if (shortsStageEl) shortsStageEl.setAttribute('hidden', '');
        if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');
        if (shortsUnavailEl) shortsUnavailEl.setAttribute('hidden', '');
        if (!skipRender) {
            setSection(targetSection || 'home');
        }
    };

    // Wire Controls, Gestures, Keyboard & Scoped postMessage Listener once on module boot
    if (shortsVolBtn) {
        shortsVolBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            ytmShortsState.isMuted = !ytmShortsState.isMuted;
            sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
            syncShortsMuteBtn();
        });
    }
    if (shortsMoreBtn) {
        shortsMoreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openShortsOptionsSheet();
        });
    }
    if (shortsSheetBackdropEl) {
        shortsSheetBackdropEl.addEventListener('click', closeShortsOptionsSheet);
    }
    if (shortsPrevBtn) shortsPrevBtn.addEventListener('click', () => goToShortDelta(-1));
    if (shortsNextBtn) shortsNextBtn.addEventListener('click', () => goToShortDelta(1));
    if (shortsMobPrevBtn) shortsMobPrevBtn.addEventListener('click', () => goToShortDelta(-1));
    if (shortsMobNextBtn) shortsMobNextBtn.addEventListener('click', () => goToShortDelta(1));
    if (shortsNextPeekBtn) shortsNextPeekBtn.addEventListener('click', () => goToShortDelta(1));
    if (shortsSkipBtn) shortsSkipBtn.addEventListener('click', () => goToShortDelta(1));

    if (shortsLikeBtn) {
        shortsLikeBtn.addEventListener('click', () => {
            const item = getActiveShortItem();
            if (!item) return;
            toggleFavorite({
                id: `yt-${item.videoId}`,
                videoId: item.videoId,
                title: item.title || item.videoId,
                channel: item.channel || 'YouTube Shorts',
                category: 'Shorts',
                thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`
            });
            syncShortsActionButtons();
        });
    }
    if (shortsSaveBtn) {
        shortsSaveBtn.addEventListener('click', () => {
            const item = getActiveShortItem();
            if (!item) return;
            toggleSaveTrack({
                id: `yt-${item.videoId}`,
                videoId: item.videoId,
                title: item.title || item.videoId,
                channel: item.channel || 'YouTube Shorts',
                category: 'Shorts',
                duration: 'Shorts',
                thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`
            });
            syncShortsActionButtons();
        });
    }
    if (shortsShareBtn) {
        shortsShareBtn.addEventListener('click', () => {
            const item = getActiveShortItem();
            if (!item) return;
            shareSonoraTrack({
                videoId: item.videoId,
                title: item.title || 'Sonora Short'
            });
        });
    }
    if (shortsFollowBtn) {
        shortsFollowBtn.addEventListener('click', () => {
            const item = getActiveShortItem();
            if (!item || !item.channel || item.channel === 'YouTube Shorts') return;
            toggleFollowChannel(item.channel);
            syncShortsActionButtons();
        });
    }
    if (shortsLoopBtn) {
        shortsLoopBtn.addEventListener('click', () => {
            ytmShortsState.autoNext = !ytmShortsState.autoNext;
            syncShortsActionButtons();
            showToast(ytmShortsState.autoNext ? 'Auto-Next Short enabled ↓' : 'Loop current Short enabled 🔁');
        });
    }
    if (shortsHideBtn) {
        shortsHideBtn.addEventListener('click', () => {
            const item = getActiveShortItem();
            if (!item) return;
            hideVideoId(item.videoId, item.title);
            ytmShortsState.items.splice(ytmShortsState.index, 1);
            if (ytmShortsState.index >= ytmShortsState.items.length) {
                ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
            }
            renderCurrentShort(1);
        });
    }

    if (shortsViewportEl) {
        let shortsWheelLockUntil = 0;
        shortsViewportEl.addEventListener('wheel', (e) => {
            if (!ytmShortsState.active) return;
            e.preventDefault();
            const now = Date.now();
            if (now < shortsWheelLockUntil) return;
            if (Math.abs(e.deltaY) < 24) return;
            shortsWheelLockUntil = now + 420;
            goToShortDelta(e.deltaY > 0 ? 1 : -1);
        }, { passive: false });

        let touchStartY = 0;
        let touchStartX = 0;
        let touchDragging = false;
        let touchMoved = false;
        let touchDeltaY = 0;
        let touchStartTarget = null;
        let lastShortTapAt = 0;
        let singleTapTimer = null;
        let feedbackTimer = null;

        const pulseShortFeedback = (symbol) => {
            if (!shortsTapFeedbackEl) return;
            clearTimeout(feedbackTimer);
            shortsTapFeedbackEl.textContent = symbol;
            shortsTapFeedbackEl.classList.add('is-showing');
            feedbackTimer = setTimeout(() => {
                if (shortsTapFeedbackEl) shortsTapFeedbackEl.classList.remove('is-showing');
            }, 520);
        };

        const toggleShortPlayPause = () => {
            if (ytmShortsState.clearScreen) {
                setShortsClearScreen(false);
                return;
            }
            if (!document.getElementById('sonora-shorts-iframe')) return;
            if (ytmShortsState.isPlaying) {
                sendShortsIframeCommand('pauseVideo');
                ytmShortsState.isPlaying = false;
                pulseShortFeedback('⏸');
            } else {
                if (!ytmShortsState.isMuted) sendShortsIframeCommand('unMute');
                sendShortsIframeCommand('playVideo');
                ytmShortsState.isPlaying = true;
                pulseShortFeedback('▶');
            }
        };

        if (shortsGestureLayerEl) {
            let desktopClickTimer = null;
            let lastDesktopClickAt = 0;
            shortsGestureLayerEl.addEventListener('click', (e) => {
                if (!ytmShortsState.active) return;
                if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
                e.stopPropagation();
                const now = Date.now();
                if ((now - lastDesktopClickAt) < 260) {
                    clearTimeout(desktopClickTimer);
                    lastDesktopClickAt = 0;
                    const cur = getActiveShortItem();
                    if (cur && !STATE.favorites.includes(cur.videoId)) {
                        toggleFavorite({
                            id: `yt-${cur.videoId}`,
                            videoId: cur.videoId,
                            title: cur.title || cur.videoId,
                            channel: cur.channel || 'YouTube Shorts',
                            category: 'Shorts',
                            thumbnail: cur.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(cur.videoId)}/hqdefault.jpg`
                        });
                        syncShortsActionButtons();
                    }
                    pulseShortFeedback('❤️');
                } else {
                    lastDesktopClickAt = now;
                    desktopClickTimer = setTimeout(() => {
                        toggleShortPlayPause();
                    }, 220);
                }
            });
        }

        shortsViewportEl.addEventListener('touchstart', (e) => {
            if (!ytmShortsState.active || e.touches.length !== 1) return;
            if (e.target.closest('button')) return;
            touchStartY = e.touches[0].clientY;
            touchStartX = e.touches[0].clientX;
            touchDeltaY = 0;
            touchMoved = false;
            touchDragging = true;
            touchStartTarget = e.target;
            if (shortsStageInnerEl) shortsStageInnerEl.style.transition = 'none';
        }, { passive: true });

        shortsViewportEl.addEventListener('touchmove', (e) => {
            if (!touchDragging || !ytmShortsState.active || e.touches.length !== 1) return;
            const dy = e.touches[0].clientY - touchStartY;
            const dx = e.touches[0].clientX - touchStartX;
            if (Math.abs(dy) > 8 || Math.abs(dx) > 8) {
                touchMoved = true;
            }
            if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
                if (e.cancelable) e.preventDefault();
                touchDeltaY = dy;
                const clamped = Math.max(-110, Math.min(110, dy * 0.48));
                if (shortsStageInnerEl) shortsStageInnerEl.style.transform = `translateY(${clamped}px)`;
            }
        }, { passive: false });

        const finishShortSwipe = () => {
            if (!touchDragging) return;
            touchDragging = false;
            if (shortsStageInnerEl) {
                shortsStageInnerEl.style.transition = '';
                shortsStageInnerEl.style.transform = '';
            }
            if (touchDeltaY <= -40) {
                goToShortDelta(1);
            } else if (touchDeltaY >= 40) {
                goToShortDelta(-1);
            } else if (!touchMoved && shortsGestureLayerEl && touchStartTarget === shortsGestureLayerEl) {
                const now = Date.now();
                if ((now - lastShortTapAt) < 280) {
                    clearTimeout(singleTapTimer);
                    lastShortTapAt = 0;
                    const cur = getActiveShortItem();
                    if (cur && !STATE.favorites.includes(cur.videoId)) {
                        toggleFavorite({
                            id: `yt-${cur.videoId}`,
                            videoId: cur.videoId,
                            title: cur.title || cur.videoId,
                            channel: cur.channel || 'YouTube Shorts',
                            category: 'Shorts',
                            thumbnail: cur.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(cur.videoId)}/hqdefault.jpg`
                        });
                        syncShortsActionButtons();
                    }
                    pulseShortFeedback('❤️');
                } else {
                    lastShortTapAt = now;
                    singleTapTimer = setTimeout(() => {
                        toggleShortPlayPause();
                    }, 240);
                }
            }
            touchDeltaY = 0;
            touchMoved = false;
            touchStartTarget = null;
        };
        shortsViewportEl.addEventListener('touchend', finishShortSwipe, { passive: true });
        shortsViewportEl.addEventListener('touchcancel', finishShortSwipe, { passive: true });
    }

    document.addEventListener('keydown', (e) => {
        if (!ytmShortsState.active || !getIsYtmActive()) return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
        if (e.key === 'ArrowDown' || e.key === 'PageDown') {
            e.preventDefault();
            goToShortDelta(1);
        } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
            e.preventDefault();
            goToShortDelta(-1);
        } else if (e.code === 'Space' || e.key === ' ') {
            e.preventDefault();
            if (ytmShortsState.isPlaying) {
                sendShortsIframeCommand('pauseVideo');
                ytmShortsState.isPlaying = false;
            } else {
                sendShortsIframeCommand('playVideo');
                ytmShortsState.isPlaying = true;
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            if (shortsSheetOverlayEl && !shortsSheetOverlayEl.hasAttribute('hidden')) {
                closeShortsOptionsSheet();
            } else if (ytmShortsState.clearScreen) {
                setShortsClearScreen(false);
            } else {
                exitShortsMode('home');
            }
        } else if (e.key === 'm' || e.key === 'M') {
            e.preventDefault();
            ytmShortsState.isMuted = !ytmShortsState.isMuted;
            sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
            syncShortsMuteBtn();
        }
    });

    const handleShortPlaybackEnded = () => {
        if (!ytmShortsState.active) return;
        const curVid = ytmShortsState.currentVideoId;
        if (!curVid || ytmShortsState.lastEndedVid === curVid) return;
        ytmShortsState.lastEndedVid = curVid;
        if (ytmShortsState.autoNext) {
            goToShortDelta(1);
        } else {
            ytmShortsState.lastEndedVid = '';
            sendShortsIframeCommand('seekTo', [0, true]);
            sendShortsIframeCommand('playVideo');
        }
    };

    const SHORTS_ALLOWED_ORIGINS = new Set(['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
    window.addEventListener('message', (event) => {
        if (!ytmShortsState.active) return;
        if (!event.origin || !SHORTS_ALLOWED_ORIGINS.has(event.origin)) return;
        const sFrame = document.getElementById('sonora-shorts-iframe');
        if (!sFrame || event.source !== sFrame.contentWindow) return;
        try {
            const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
            if (!data) return;
            if (data.event === 'onReady') {
                ytmShortsState.iframeReady = true;
                ytmShortsState.isPlaying = true;
                sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
                if (ytmShortsState.playbackRate !== 1) {
                    sendShortsIframeCommand('setPlaybackRate', [ytmShortsState.playbackRate]);
                }
                if (ytmShortsState.captionsOn) {
                    sendShortsIframeCommand('loadModule', ['captions']);
                }
                sendShortsIframeCommand('playVideo');
            } else if (data.event === 'onStateChange') {
                if (data.info === 1) {
                    ytmShortsState.isPlaying = true;
                    consecutiveErrorSkips = 0;
                } else if (data.info === 2) {
                    ytmShortsState.isPlaying = false;
                } else if (data.info === 0) {
                    handleShortPlaybackEnded();
                }
            } else if (data.event === 'infoDelivery' && data.info) {
                if (data.info.playerState === 1) {
                    ytmShortsState.isPlaying = true;
                    consecutiveErrorSkips = 0;
                } else if (data.info.playerState === 2) {
                    ytmShortsState.isPlaying = false;
                } else if (data.info.playerState === 0) {
                    handleShortPlaybackEnded();
                }
                if (typeof data.info.duration === 'number' && data.info.duration > 0) {
                    ytmShortsState.shortDuration = data.info.duration;
                }
                if (typeof data.info.currentTime === 'number' && ytmShortsState.shortDuration > 0 && shortsHairlineFillEl) {
                    const pct = Math.min(100, Math.max(0, (data.info.currentTime / ytmShortsState.shortDuration) * 100));
                    shortsHairlineFillEl.style.width = `${pct.toFixed(1)}%`;
                }
                if (
                    typeof data.info.currentTime === 'number' &&
                    ytmShortsState.shortDuration > 3 &&
                    data.info.currentTime >= ytmShortsState.shortDuration - 0.55
                ) {
                    handleShortPlaybackEnded();
                }
                if (data.info.videoData && data.info.videoData.author) {
                    const cur = getActiveShortItem();
                    if (cur && (!cur.channel || cur.channel === 'YouTube Shorts')) {
                        cur.channel = data.info.videoData.author;
                        if (shortsChannelEl) shortsChannelEl.textContent = cur.channel;
                        if (shortsAvatarEl) shortsAvatarEl.textContent = (cur.channel.replace(/[^\w\u0900-\u097F]/g, '').charAt(0) || 'S').toUpperCase();
                        syncShortsActionButtons();
                    }
                }
            } else if (data.event === 'onError' || (data.event === 'infoDelivery' && data.info && typeof data.info.errorCode === 'number')) {
                const code = data.event === 'onError' ? data.info : (data.info && data.info.errorCode);
                if ([2, 5, 100, 101, 150].includes(Number(code))) {
                    ytmShortsState.iframeReady = false;
                    const cur = getActiveShortItem();
                    if (cur && cur.videoId) {
                        if (typeof markVideoUnavailableSilently === 'function') {
                            markVideoUnavailableSilently(cur.videoId);
                        }
                        ytmShortsState.items = ytmShortsState.items.filter(s => s && s.videoId !== cur.videoId);
                    }
                    if (consecutiveErrorSkips < 3 && ytmShortsState.items.length > 0) {
                        consecutiveErrorSkips += 1;
                        if (ytmShortsState.index >= ytmShortsState.items.length) {
                            ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
                        }
                        showToast('Skipping unavailable Short…');
                        setTimeout(() => {
                            if (ytmShortsState.active) renderCurrentShort(1);
                        }, 550);
                    } else if (shortsUnavailEl) {
                        shortsUnavailEl.removeAttribute('hidden');
                    }
                }
            }
        } catch {}
    });

    return {
        openShortsMode,
        exitShortsMode,
        syncShortsActionButtons,
        goToShortDelta
    };
}
