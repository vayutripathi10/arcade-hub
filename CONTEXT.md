# CONTEXT.md — Arcade Hub & Sonora

> Concise, factual repository handoff for AI coding agents. All paths, symbols, and commands are verified directly from this workspace.

---

## 1. Project Overview
**Arcade Hub & Sonora** (`arcadehubplay.com`) is a zero-build, static Progressive Web App (PWA) deployed on Cloudflare Pages that bundles:
- **26+ browser arcade & retro games** (desktop keyboard + mobile touch, offline-capable),
- **Sonora** (`/sonora`), an ad-free YouTube video & background audio player using Google's privacy-enhanced embed (`youtube-nocookie.com`) with a YouTube-parity Desktop dark UI and Mobile Watch Mode,
- **PDF Tools** (`/pdf-tools`, 10 client-side PDF modules) and **Utility Hub** (`/utility-hub`, 7 client-side utilities including background removal and traffic tools).

Target platforms: modern desktop and mobile browsers (Android Chrome PWA, iOS Safari Home Screen PWA, Windows/macOS). Current state: production-live on `main` (through PR #30), active feature branch `sameer`.

---

## 2. Tech Stack & Key Dependencies
- **Frontend**: Pure HTML5, CSS3 (custom properties, glassmorphism), vanilla ES6+ JavaScript — **zero frameworks or bundlers** (no React/Vue/Vite/Tailwind).
- **PWA / Offline**: Service Worker (`sw.js`), Web App Manifests (`manifest.json`, `sonora-manifest.json`), `localStorage` + `IndexedDB` (`sonora-music-db`, `offline-analytics`).
- **Node Tooling (`package.json`)**:
  - `serve`: `^14.2.4` (local static server with `serve.json` clean URLs)
  - Node built-in `http` / `fetch` for `sonora-local-api.js` (no external npm runtime deps)
- **Cloudflare Workers (ESM)**:
  - `workers/sonora-yt-search.js` — stateless YouTube search, feed, trending, watch-page related, and ordered playlist API
  - `cloudflare-worker/trivia-worker.js` — trivia backend worker
- **Client-side libraries in `shared/`**: `pdf-lib.min.js`, `pdf.min.js`, `pdf.worker.min.js`, `fontkit.umd.js`, `regenerator-runtime.js`, `shared/background-removal/` (ONNX/WASM chunks).
- **Legacy / Ancillary**: `pom.xml` (Spring Boot `4.0.0`, Java `17`, `com.openai:openai-java`) exists in root; no `src/` Java tree was found in the repo root (purpose/usage: Unknown). Root also contains ad-hoc Python maintenance scripts (`*.py`) and Python tests in `tests/`.

---

## 3. Directory & File Map
```text
arcade-hub/
├── index.html                  # Arcade Hub landing page (games, tools, Sonora spotlight)
├── sonora.html                 # Sonora PWA shell (inline splash, Premium YouTube UI + Audio Deck)
├── sonora-manifest.json        # Separate installable PWA manifest & Android Web Share Target for /sonora
├── manifest.json               # Main Arcade Hub PWA manifest
├── hub-style.css               # Shared Arcade Hub dark neon glassmorphism stylesheet
├── sw.js                       # Service Worker (12-file lean CORE_ASSETS, timeout-guarded fetch, offline GA queue)
├── _headers                    # Cloudflare Pages security headers (CSP <2000 chars, Permissions-Policy, Cache-Control)
├── serve.json                  # Local `serve` clean URLs & rewrites
├── sonora-local-api.js         # Local Node mirror of Cloudflare Worker on :3001 (/search, /feed, /trending, /related, /playlist)
├── pdf-tools.html              # 10 client-side PDF tools (merge, split, compress, PDF->Word, etc.)
├── utility-hub.html            # 7 client-side utilities (image compressor, BG remover, etc.)
├── contact.html                # Formspree contact form with client-side spam/injection filter
├── retro-hub.html              # Retro games hub launcher
├── about.html, achievements.html, blog.html, privacy.html, tos.html, updates.html, 404.html
├── play-*.html                 # 26 top-level game wrappers (HUD + iframe launcher)
├── *-frontend/                 # Per-game self-contained folders (index.html, script.js, style.css, thumbnail.jpg)
├── sonora-frontend/
│   ├── sonora.js               # Core Sonora engine (~6,755 lines): player, queue, playlists, Up Next, Mobile/Desktop UI
│   └── sonora.css              # Sonora styles (~6,790 lines): Audio deck, Desktop YouTube Dark UI, Mobile Watch Mode
├── shared/
│   ├── pwa-setup.js            # SW registration & PWA install prompt wiring
│   ├── global-sonora.js        # Navigation shield preserving background Sonora audio across hub pages
│   ├── ambient-geo.js          # Time-of-day vibe & city spotlight (skips ipwho.is on /sonora)
│   ├── device-experience.js    # Device/input mode detection
│   ├── achievements.js, audio-fx.js, live-widgets.js
│   └── background-removal/     # Local WASM/model chunks bypassed by sw.js
├── workers/
│   └── sonora-yt-search.js     # Production Cloudflare Worker (must be manually deployed to Cloudflare Dashboard)
├── cloudflare-worker/
│   └── trivia-worker.js        # Trivia Cloudflare Worker
├── blog/                       # Static HTML blog/guide articles
├── tests/                      # Python test scripts for select games (test_*.py, solve_verify.py)
└── DEVELOPMENT_GUIDELINES.md   # Mandatory repo rules (design tokens, mobile, Sonora single-stream, caching)
```

---

## 4. Architecture & Data Flow
- **Routing**: Static clean URLs via Cloudflare Pages (`/` → `index.html`, `/sonora` → `sonora.html`, `/pdf-tools` → `pdf-tools.html`, `/play-*` → `play-*.html`) mirrored locally by `serve.json`.
- **Sonora Dual-Mode UI (`sonora-frontend/sonora.js`)**:
  - Defaults to **Premium Mode** (`initYouTubeMobileUI()` / `#ytm-shell`, class `body.is-yt-mobile-ui`) on both Desktop (`>= 901px`) and Mobile (`<= 900px`), with a top-bar dropdown to switch to **Audio Only Mode** (`#audio-only-deck`).
  - **Desktop (`>= 901px`)**: Full-width 3-column Home grid + `224px` ↔ `72px` collapsible left sidebar (`#ytm-bottom-nav`, toggled via `#ytm-sidebar-toggle-btn`). Clicking any video enters 2-column Watch Mode (`.is-watch-mode`: large rounded 16:9 player left + `402px` Up Next right).
  - **Mobile (`<= 900px`)**: Top bar + sub-tabs (`Home`, `Subs`, `Music`, `Live`, `Podcast`, `Privacy`, `More`) + bottom nav (`Home`, `Liked`, `Watch Later`). Selecting a video activates `.is-watch-mode` (hides top bar/tabs, enlarges player). Scrolling down `#ytm-feed` hides top/bottom panels (`.is-scroll-chrome-hidden`) when `maxScroll >= 240`.
- **Player & Background Audio**:
  - Single sandboxed iframe `#sonora-active-iframe` (`sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"`, no `allow-popups`) embedded via `getPlayerSrc()` (`youtube-nocookie.com/embed/{id}?autoplay=1&rel=0&playsinline=1&iv_load_policy=3&fs=1&enablejsapi=1`).
  - `postMessage` telemetry validates exact origins (`ALLOWED_YT_ORIGINS`) and `event.source === activeFrame.contentWindow`.
  - Floating Prev/Next (`#fs-side-prev-btn`, `#fs-side-next-btn`) and all Next triggers share unified `playNext()` → `window._sonoraPlayYtmNext()` priority: **Queue (`STATE.queue`) → Active Ordered Playlist (`ytmActivePlaylist`) → Up Next / Related (`ytmWatchNextState`) → Library fallback**. `playPrevious()` walks backward through `STATE.history`.
  - Unavailable video (`onError`) displays `#player-unavailable-overlay` and never auto-skips to library tracks.
- **Worker / Local API Contract (`SONORA_YT_API_BASE` = `http://localhost:3001` locally, `https://sonora-yt-search.vayutripathi.workers.dev` in prod)**:
  - `GET /search?q=...&page=1&sort=date&filter=playlists|videos|latest` — YouTube search preserving `videoRenderer` + `lockupViewModel`/`playlistRenderer` playlists (auto-boosts playlists when query contains playlist/course/series).
  - `GET /playlist?list=...&v=...&after=...&startIndex=0` — ordered playlist items (`100`/page, cursor-paginated up to 300+).
  - `GET /related?v=...` — real YouTube watch-page `secondaryResults` in order.
  - `GET /feed?category=home|music|live|podcast|subs&region=IN&page=1` — 1-hour edge-cached 13-topic Home pool (40/page) & category feeds.
  - `GET /trending?region=IN` — 1-hour cached trending (uses YouTube Data API v3 when `YT_API_KEY` is configured, else HTML fallback).
- **Client Persistence**: All user data stays on-device in `localStorage` (`sonora-*` keys, `sonora-ytm-home-cache-v1`, `sonora-ytm-hidden-channels-v1`, etc.) and IndexedDB (`sonora-music-db`). No user auth or server DB.

---

## 5. Setup & Commands
- **Install**: `npm install` (installs `serve`)
- **Run local static server (port 3000)**: `npm start` or `npm run dev` (or `node node_modules/serve/build/main.js . -l 3000`)
- **Run local YouTube API mirror (port 3001)**: `node sonora-local-api.js` (required for local Sonora live search, playlists, Up Next, and feeds)
- **Syntax check JS (no build/lint script configured)**: `node --check sonora-frontend/sonora.js`, `node --check sonora-local-api.js`, `node --check sw.js`
- **Tests**: No npm test runner configured (`package.json` has no `test` script). Python game tests exist in `tests/test_*.py` (run individually with `python tests/<file>.py`; exact test prerequisites: Unknown).
- **Environment Variables** (never commit values):
  - `YT_API_KEY` (optional, Cloudflare Worker secret on `sonora-yt-search` and optional env var for `sonora-local-api.js`): YouTube Data API v3 key for regional `/trending` & music chart fetching.

---

## 6. Conventions & Constraints
- **No Frameworks / No Build Step**: Pure HTML/CSS/vanilla JS only. Never add React/Tailwind/bundlers (`DEVELOPMENT_GUIDELINES.md`).
- **Cache Busting (Mandatory on every edit)**:
  1. Bump query string on modified CSS/JS tags in HTML (e.g., `sonora.css?v=92`, `sonora.js?v=96`, `ambient-geo.js?v=5`).
  2. Increment `CACHE_NAME` on line 1 of `sw.js` (currently `arcade-hub-cache-v439`).
- **Cloudflare `_headers` Hard Limit**: Keep every header line (especially `Content-Security-Policy`) strictly **under 2,000 characters** or Cloudflare Pages deployment fails (`code: 100324`). Keep `Permissions-Policy` and `max-age=0, must-revalidate` on HTML & `/shared/*.js`.
- **Single Audio Stream**: Never spawn a second YouTube iframe or floating mini-player outside `sonora.html` (`shared/global-sonora.js` is strictly a navigation shield).
- **Security & Privacy**:
  - Always sanitize dynamic DOM strings with `escapeHtml()` and wrap `localStorage` calls in `try...catch`.
  - Never display `youtube-nocookie.com` in user-facing UI text (refer to it as "YouTube's official privacy-enhanced embedded player").
  - Do not call external IP geolocation (`ipwho.is`) on `/sonora`.
- **Theme Tokens**: Arcade Hub uses `#070a13`/`#0b0f19` + neon violet `#8b5cf6` / cyan `#00f5ff` / emerald `#10b981`; Sonora Premium uses YouTube Dark `#0f0f0f` / `#212124` + purple accent `#7c3aed`/`#a855f7` + monochrome outline SVGs.
- **Git Hygiene**: Never run `git add .`; stage specific files only. Uncommitted local-only files `neon-ghat-drift-frontend/script.js` and `neon-ghat-drift-frontend/car-sprite.svg` are intentionally kept out of commits.

---

## 7. Current Status & Known Gaps
- **Working & Verified**: Arcade Hub Home, Games (`play-*`, `retro-hub`), PDF Tools (10 modules), Utility Hub (7 modules), Contact Us, and Sonora (Desktop 3-col Home + Watch Mode, Mobile Watch Mode + scroll hide/show, playlists + pagination >100, real watch-page Up Next, floating Prev/Next, Next in Queue box, Undo/Blocked manager, solid-black inline splash, iOS safe-area top bar).
- **Known Platform Limitations**:
  - YouTube's cross-origin iframe pause-screen "More videos" thumbnail pill cannot be disabled (`rel=0` is YouTube's strictest allowed parameter).
  - On mobile touch, tapping the center of the YouTube iframe is captured by the iframe itself; floating Prev/Next controls appear automatically on pause, track start, or side tap.
- **Pending Production Sync**:
  - `workers/sonora-yt-search.js` is **not auto-deployed** by Cloudflare Pages; after merging to `main`, it must be manually pasted & deployed in Cloudflare Dashboard → Workers → `sonora-yt-search`.

---

## 8. Handoff Notes
- **Most Frequently Edited Files**: `sonora-frontend/sonora.js`, `sonora-frontend/sonora.css`, `sonora.html`, `sw.js`, `workers/sonora-yt-search.js`, `sonora-local-api.js`.
- **Tightly Coupled / Watch Out For**:
  - **`sonora-local-api.js` ↔ `workers/sonora-yt-search.js`**: Keep endpoints, response shapes, and YouTube `ytInitialData` parsers (`extractLockupItem`, `extractVideosFromHtml`, `extractRelatedFromWatchHtml`, `extractPlaylistItemsFromHtml`) mirrored in both files.
  - **CSS Specificity in `sonora.css`**: `#ytm-player-slot .video-player-container` rules must keep `:not(.is-fullscreen)` so Watch Mode height clamps never shrink fullscreen on mobile.
  - **Scroll-Hide Flicker Guard**: In `sonora.js`, `.is-scroll-chrome-hidden` requires `maxScroll >= 240`, `currentSection !== 'more'`, and a `320ms` `chromeLockUntil` cooldown — removing these reintroduces layout-clamping flicker on short screens.
  - **Worker CORS Allowlist**: `getCorsHeaders()` in `workers/sonora-yt-search.js` allows `arcadehubplay.com`, `www.arcadehubplay.com`, `*.pages.dev`, and `localhost`/`127.0.0.1` — update it if adding a new custom domain.
  - **Windows PowerShell 5.1 Environment**: Shell commands should use `;` (not `&&`) and avoid POSIX flags (`rm -rf`, `grep`).
