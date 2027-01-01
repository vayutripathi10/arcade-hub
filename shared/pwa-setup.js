// Resolve paths dynamically for subfolders and error pages
const isSubfolder = window.location.pathname.includes('/retro-racer-frontend/') || 
                    window.location.pathname.includes('/cyber-survivor-frontend/') || 
                    window.location.pathname.includes('/dino-frontend/') ||
                    window.location.pathname.includes('/blog/');

const swPath = window.location.pathname.endsWith('/404.html') ? '/sw.js' : (isSubfolder ? '../sw.js' : 'sw.js');

// Automatic Release Cache Cleaner: detects any new deploy via ETag/Last-Modified on sw.js & index.html
// and purges all previous Service Worker caches automatically on every push!
async function checkAndCleanDeployCache(reg) {
    try {
        if (!navigator.onLine) return;
        const [swHead, idxHead] = await Promise.all([
            fetch('/sw.js', { method: 'HEAD', cache: 'no-store' }).catch(() => null),
            fetch('/index.html', { method: 'HEAD', cache: 'no-store' }).catch(() => null)
        ]);
        const part = (res) => {
            if (!res || !res.ok) return '';
            return [
                res.headers.get('etag') || '',
                res.headers.get('last-modified') || '',
                res.headers.get('content-length') || ''
            ].join(':');
        };
        const deploySig = `${part(swHead)}|${part(idxHead)}`;
        if (!deploySig || deploySig === '::|::') return;

        let prevSig = null;
        try { prevSig = localStorage.getItem('arcade_hub_deploy_sig'); } catch {}

        if (!prevSig) {
            try { localStorage.setItem('arcade_hub_deploy_sig', deploySig); } catch {}
            return;
        }

        if (prevSig !== deploySig) {
            console.log('[Cache Cleaner] New deployment detected — purging previous caches...');
            try { localStorage.setItem('arcade_hub_deploy_sig', deploySig); } catch {}

            if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map((k) => caches.delete(k)));
            }
            if (reg) {
                await reg.update().catch(() => {});
                if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }

            let alreadyReloaded = null;
            try { alreadyReloaded = sessionStorage.getItem('arcade_hub_reloaded_sig'); } catch {}
            if (alreadyReloaded !== deploySig) {
                try { sessionStorage.setItem('arcade_hub_reloaded_sig', deploySig); } catch {}
                window.location.reload();
            }
        }
    } catch (err) {
        console.warn('[Cache Cleaner] Check skipped:', err);
    }
}

if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloadPending = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || swReloadPending) return;
        swReloadPending = true;
        try {
            const key = 'arcade_hub_sw_ctrl_reloaded';
            if (sessionStorage.getItem(key) === '1') return;
            sessionStorage.setItem(key, '1');
        } catch {}
        window.location.reload();
    });

    window.addEventListener('load', () => {
        navigator.serviceWorker.register(swPath, { updateViaCache: 'none' })
            .then((reg) => {
                console.log('Service Worker registered successfully with scope:', reg.scope);
                reg.update().catch(() => {});
                checkAndCleanDeployCache(reg);
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible') {
                        reg.update().catch(() => {});
                        checkAndCleanDeployCache(reg);
                    }
                });
            })
            .catch((err) => console.warn('Service Worker registration failed:', err));
    });
}

// Check iOS and stand-alone states
const isiOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
const isStandalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
const isiOSChrome = navigator.userAgent.includes('CriOS');

// PWA Installation Trigger Logic
let deferredPrompt;
const installBtn = document.getElementById('pwa-install-btn');

window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent Chrome from automatically showing the prompt
    e.preventDefault();
    // Stash the event so it can be triggered later.
    deferredPrompt = e;
    // Update UI to show the install button for non-iOS devices
    if (installBtn && !isiOS) {
        installBtn.classList.remove('hidden');
    }
});

// If the player is on iOS and not yet running in standalone mode, reveal the Install App button!
if (isiOS && !isStandalone) {
    if (installBtn) {
        installBtn.classList.remove('hidden');
    }
}

if (installBtn) {
    installBtn.addEventListener('click', (e) => {
        if (isiOS) {
            // Trigger iOS instruction modal instead of browser prompt
            showIOSInstallModal();
            return;
        }

        // Standard dynamic prompt for compatible browsers (Android / Desktop)
        installBtn.classList.add('hidden');
        if (deferredPrompt) {
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then((choiceResult) => {
                if (choiceResult.outcome === 'accepted') {
                    console.log('Player accepted the PWA install prompt');
                } else {
                    console.log('Player dismissed the PWA install prompt');
                    installBtn.classList.remove('hidden');
                }
                deferredPrompt = null;
            });
        }
    });
}

window.addEventListener('appinstalled', (evt) => {
    console.log('Arcade Hub PWA was installed successfully!');
    if (installBtn) {
        installBtn.classList.add('hidden');
    }
});

// High-quality dark-neon overlay modal for iPhone instructions
function showIOSInstallModal() {
    let modal = document.getElementById('ios-install-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ios-install-modal';
        
        // CSS Style Injections
        modal.style.position = 'fixed';
        modal.style.inset = '0';
        modal.style.zIndex = '99999';
        modal.style.background = 'rgba(0, 0, 0, 0.85)';
        modal.style.backdropFilter = 'blur(10px)';
        modal.style.display = 'flex';
        modal.style.alignItems = 'center';
        modal.style.justifyContent = 'center';
        modal.style.padding = '20px';
        modal.style.fontFamily = "'Outfit', sans-serif";
        modal.style.color = '#fff';
        
        const modalContent = document.createElement('div');
        modalContent.style.background = 'rgba(15, 23, 42, 0.95)';
        modalContent.style.border = '2px solid #00ffcc';
        modalContent.style.boxShadow = '0 0 25px rgba(0, 255, 204, 0.4)';
        modalContent.style.borderRadius = '24px';
        modalContent.style.padding = '30px';
        modalContent.style.maxWidth = '420px';
        modalContent.style.width = '100%';
        modalContent.style.textAlign = 'center';
        modalContent.style.position = 'relative';
        
        // Close Button
        const closeBtn = document.createElement('button');
        closeBtn.innerHTML = '✕';
        closeBtn.style.position = 'absolute';
        closeBtn.style.top = '15px';
        closeBtn.style.right = '15px';
        closeBtn.style.background = 'transparent';
        closeBtn.style.border = 'none';
        closeBtn.style.color = '#888';
        closeBtn.style.fontSize = '20px';
        closeBtn.style.cursor = 'pointer';
        closeBtn.onclick = () => modal.style.display = 'none';
        modalContent.appendChild(closeBtn);
        
        // Title
        const title = document.createElement('h3');
        title.innerHTML = '📲 Install Arcade Hub';
        title.style.color = '#00ffcc';
        title.style.fontSize = '1.6rem';
        title.style.marginBottom = '15px';
        title.style.textTransform = 'uppercase';
        title.style.letterSpacing = '1px';
        modalContent.appendChild(title);
        
        // Instructions container
        const instructions = document.createElement('div');
        instructions.style.textAlign = 'left';
        instructions.style.fontSize = '1.05rem';
        instructions.style.lineHeight = '1.6';
        
        if (isiOSChrome) {
            instructions.innerHTML = `
                <p style="margin-bottom: 15px; color: #ffd700; text-align: center; font-weight: bold; font-size: 1.1rem; border: 1px solid #ffd700; padding: 8px; border-radius: 8px; background: rgba(255, 215, 0, 0.05);">
                    ⚠️ iOS Chrome Restriction
                </p>
                <p style="margin-bottom: 12px; font-weight: 500;">
                    Apple restricts programmatic home-screen installs to the <b>Safari</b> browser on iOS.
                </p>
                <ol style="padding-left: 20px; margin-bottom: 15px;">
                    <li style="margin-bottom: 8px;"><b>Copy</b> this site URL.</li>
                    <li style="margin-bottom: 8px;">Open Apple <b>Safari</b> browser.</li>
                    <li style="margin-bottom: 8px;"><b>Paste</b> the URL and load the site.</li>
                    <li style="margin-bottom: 8px;">Tap the <b>Share icon (📤)</b> and select <b>"Add to Home Screen"</b>.</li>
                </ol>
            `;
        } else {
            instructions.innerHTML = `
                <p style="margin-bottom: 15px; text-align: center;">
                    Add Arcade Hub to your iPhone Home Screen for standalone fullscreen gameplay!
                </p>
                <ol style="padding-left: 20px; margin-bottom: 15px;">
                    <li style="margin-bottom: 8px;">Tap the <b>Share icon (📤)</b> in Safari's bottom toolbar.</li>
                    <li style="margin-bottom: 8px;">Scroll down the menu and tap <b>"Add to Home Screen"</b>.</li>
                    <li style="margin-bottom: 8px;">Tap <b>"Add"</b> in the top right to complete installation.</li>
                </ol>
            `;
        }
        modalContent.appendChild(instructions);
        
        // Close overlay button
        const gotItBtn = document.createElement('button');
        gotItBtn.innerHTML = 'GOT IT';
        gotItBtn.style.width = '100%';
        gotItBtn.style.padding = '12px';
        gotItBtn.style.background = '#00ffcc';
        gotItBtn.style.color = '#000';
        gotItBtn.style.border = 'none';
        gotItBtn.style.borderRadius = '12px';
        gotItBtn.style.fontWeight = '700';
        gotItBtn.style.fontSize = '1.1rem';
        gotItBtn.style.cursor = 'pointer';
        gotItBtn.style.marginTop = '15px';
        gotItBtn.onclick = () => modal.style.display = 'none';
        modalContent.appendChild(gotItBtn);
        
        modal.appendChild(modalContent);
        document.body.appendChild(modal);
    } else {
        // Just refresh text dynamically in case user switched browsers
        const instructions = modal.querySelector('ol').parentElement;
        if (isiOSChrome) {
            instructions.innerHTML = `
                <p style="margin-bottom: 15px; color: #ffd700; text-align: center; font-weight: bold; font-size: 1.1rem; border: 1px solid #ffd700; padding: 8px; border-radius: 8px; background: rgba(255, 215, 0, 0.05);">
                    ⚠️ iOS Chrome Restriction
                </p>
                <p style="margin-bottom: 12px; font-weight: 500;">
                    Apple restricts programmatic home-screen installs to the <b>Safari</b> browser on iOS.
                </p>
                <ol style="padding-left: 20px; margin-bottom: 15px;">
                    <li style="margin-bottom: 8px;"><b>Copy</b> this site URL.</li>
                    <li style="margin-bottom: 8px;">Open Apple <b>Safari</b> browser.</li>
                    <li style="margin-bottom: 8px;"><b>Paste</b> the URL and load the site.</li>
                    <li style="margin-bottom: 8px;">Tap the <b>Share icon (📤)</b> and select <b>"Add to Home Screen"</b>.</li>
                </ol>
            `;
        } else {
            instructions.innerHTML = `
                <p style="margin-bottom: 15px; text-align: center;">
                    Add Arcade Hub to your iPhone Home Screen for standalone fullscreen gameplay!
                </p>
                <ol style="padding-left: 20px; margin-bottom: 15px;">
                    <li style="margin-bottom: 8px;">Tap the <b>Share icon (📤)</b> in Safari's bottom toolbar.</li>
                    <li style="margin-bottom: 8px;">Scroll down the menu and tap <b>"Add to Home Screen"</b>.</li>
                    <li style="margin-bottom: 8px;">Tap <b>"Add"</b> in the top right to complete installation.</li>
                </ol>
            `;
        }
        modal.style.display = 'flex';
    }
}


// Automatically load Persistent Global Sonora Mini Player across Arcade Hub
(function() {
    if (!document.getElementById('global-sonora-script')) {
        const isSub = window.location.pathname.includes('-frontend/') || 
                      window.location.pathname.includes('/blog/');
        const script = document.createElement('script');
        script.id = 'global-sonora-script';
        script.src = isSub ? '../shared/global-sonora.js?v=26' : 'shared/global-sonora.js?v=26';
        script.defer = true;
        document.head.appendChild(script);
    }
})();

// Shining Home <-> Games Icon Beacon across all non-landing routes (Sonora, PDF Tools, Utility Hub, ClipDeck, Games, etc.)
(function initArcadeHubHomeBeacon() {
    const path = (window.location.pathname || '/').toLowerCase();
    // Skip ArcadeHub landing page itself and embedded game iframes
    if (path === '/' || path === '/index.html' || path.includes('-frontend/')) return;
    if (window.self !== window.top) return;

    const HOME_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/></svg>';
    const GAME_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="5"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="15.5" cy="11" r="0.9" fill="currentColor" stroke="none"/><circle cx="17.8" cy="13" r="0.9" fill="currentColor" stroke="none"/></svg>';

    const injectBeaconStyles = () => {
        if (document.getElementById('ah-home-beacon-style')) return;
        const style = document.createElement('style');
        style.id = 'ah-home-beacon-style';
        style.textContent = `
            .ah-home-beacon {
                position: relative !important;
                overflow: hidden !important;
                border: 1.5px solid rgba(52, 211, 153, 0.58) !important;
                box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.45), 0 0 14px rgba(139, 92, 246, 0.32) !important;
                animation: ahHomeGlow 3.6s ease-in-out infinite !important;
            }
            .ah-home-beacon::after {
                content: '';
                position: absolute;
                top: -20%;
                left: -130%;
                width: 65%;
                height: 140%;
                background: linear-gradient(110deg, transparent 0%, rgba(255, 255, 255, 0.55) 50%, transparent 100%);
                transform: skewX(-22deg);
                pointer-events: none;
                animation: ahHomeShine 4.2s ease-in-out infinite;
            }
            .ah-beacon-stack {
                position: relative;
                width: 18px;
                height: 18px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                pointer-events: none;
            }
            .ah-beacon-ico {
                position: absolute;
                inset: 0;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                will-change: opacity, transform;
            }
            .ah-beacon-ico.is-home {
                color: #34d399;
                animation: ahMorphHome 5.2s ease-in-out infinite;
            }
            .ah-beacon-ico.is-game {
                color: #c084fc;
                animation: ahMorphGame 5.2s ease-in-out infinite;
            }
            .ah-floating-home-btn {
                position: fixed !important;
                top: 20px !important;
                left: 20px !important;
                z-index: 9500 !important;
                width: 44px;
                height: 44px;
                border-radius: 12px;
                background: rgba(14, 12, 26, 0.9);
                backdrop-filter: blur(10px);
                -webkit-backdrop-filter: blur(10px);
                color: #34d399;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                text-decoration: none;
                transition: transform 0.16s ease, background 0.16s ease;
            }
            .ah-floating-home-btn.has-menu-offset {
                left: 78px !important;
            }
            .ah-floating-home-btn:hover {
                transform: scale(1.07);
                background: rgba(30, 22, 56, 0.96);
            }
            @keyframes ahHomeShine {
                0%, 62% { left: -130%; }
                82%, 100% { left: 165%; }
            }
            @keyframes ahHomeGlow {
                0%, 100% {
                    box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.42), 0 0 12px rgba(139, 92, 246, 0.28);
                    border-color: rgba(52, 211, 153, 0.58);
                }
                50% {
                    box-shadow: 0 0 0 5px rgba(168, 85, 247, 0), 0 0 18px rgba(168, 85, 247, 0.55);
                    border-color: rgba(192, 132, 252, 0.85);
                }
            }
            @keyframes ahMorphHome {
                0%, 42% { opacity: 1; transform: scale(1) rotate(0deg); }
                50%, 92% { opacity: 0; transform: scale(0.62) rotate(-14deg); }
                100% { opacity: 1; transform: scale(1) rotate(0deg); }
            }
            @keyframes ahMorphGame {
                0%, 42% { opacity: 0; transform: scale(0.62) rotate(14deg); }
                50%, 92% { opacity: 1; transform: scale(1) rotate(0deg); }
                100% { opacity: 0; transform: scale(0.62) rotate(14deg); }
            }
            @media (prefers-reduced-motion: reduce) {
                .ah-home-beacon, .ah-home-beacon::after, .ah-beacon-ico { animation: none !important; }
                .ah-beacon-ico.is-home { opacity: 1; }
                .ah-beacon-ico.is-game { opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    };

    const enhanceButton = (btn) => {
        if (!btn || btn.dataset.ahBeaconApplied === '1') return;
        btn.dataset.ahBeaconApplied = '1';
        btn.classList.add('ah-home-beacon');
        btn.setAttribute('title', 'Arcade Hub — Play Games & Tools');
        btn.setAttribute('aria-label', 'Go to Arcade Hub Games & Tools');
        btn.innerHTML = `<span class="ah-beacon-stack"><span class="ah-beacon-ico is-home">${HOME_SVG}</span><span class="ah-beacon-ico is-game">${GAME_SVG}</span></span>`;
    };

    const applyBeacon = () => {
        injectBeaconStyles();
        const existingBtns = document.querySelectorAll('.home-icon-btn, .home-hub-btn, #btn-arcade-home');
        if (existingBtns.length > 0) {
            existingBtns.forEach(enhanceButton);
            return;
        }
        // On routes without a dedicated top Home icon button (e.g. /pdf-tools, /utility-hub, /retro-hub, /play-*),
        // add a sleek floating shining Home <-> Games button in the top-left corner.
        if (document.getElementById('ah-floating-home-btn')) return;
        const a = document.createElement('a');
        a.id = 'ah-floating-home-btn';
        a.href = '/';
        const hasLeftMenu = Boolean(document.querySelector('.menu-toggle, #menu-toggle, .hamburger-btn'));
        a.className = `ah-floating-home-btn ah-home-beacon${hasLeftMenu ? ' has-menu-offset' : ''}`;
        a.setAttribute('title', 'Arcade Hub — Play Games & Tools');
        a.setAttribute('aria-label', 'Go to Arcade Hub Games & Tools');
        a.innerHTML = `<span class="ah-beacon-stack"><span class="ah-beacon-ico is-home">${HOME_SVG}</span><span class="ah-beacon-ico is-game">${GAME_SVG}</span></span>`;
        document.body.appendChild(a);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyBeacon);
    } else {
        applyBeacon();
    }
})();
