---
description: ArcadeHub & Sonora Git workflow, multi-conversation safety, UI/icon standards, and QA guardrails
---

# ArcadeHub Workspace Rules

## 1. Git Branching & Deployment Safety
- **Always compare before pushing:** Run `git fetch origin` and compare `sameer` against `origin/main` before committing or pushing.
- **Respect deployment intent:** `origin/main` auto-deploys to `https://arcadehubplay.com` via Cloudflare Pages.
  - If asked to **"push to sameer + raise PR"**, push only to `sameer` and open a PR into `main` via `gh pr create`.
  - If asked to **"sync main and sameer"**, fast-forward/merge cleanly so `main`, `sameer`, `origin/main`, and `origin/sameer` point to the same commit.
- **Multi-conversation isolation:** Never stage, modify, or commit unrelated WIP files from other projects (e.g. `goa-ride-frontend/`, `neon-ghat-drift-frontend/`, `sunset-coast-moto-frontend/`) unless explicitly requested.
- **Cloudflare Worker reminder:** Changes to `workers/sonora-yt-search.js` are NOT auto-deployed by Cloudflare Pages — always remind the user to deploy it in the Cloudflare Workers Dashboard.

## 2. Sonora Engineering & UI Standards
- **Icons:** Match Sonora's default `1.9px` monochrome stroke SVG icons (`stroke="currentColor"`, rounded caps/joins) instead of OS emojis in UI navigation, tabs, stats, and buttons.
- **Performance:** Keep new Sonora features lazy-loaded via `scripts/build-sonora.mjs` (`sonora-frontend/dist/*.min.js` & `.min.css`) so initial page load stays lightweight.
- **Privacy wording:** Never mention `youtube-nocookie.com` in user-facing UI text, promotional Reels, or user replies.
- **Mobile responsiveness:** Hide bulky native scrollbars on mobile viewports (`<= 900px`), ensure zero horizontal overflow down to `360px`, and keep mobile bottom navigation uncluttered.

## 3. Verification Before Pushing
- Run `node scripts/build-sonora.mjs` after any Sonora CSS/JS edit and bump cache-busting query params (`?v=`) in `sonora.html` / `sonora.js`.
- Verify changes locally in the browser on both **Desktop (`1280x800`)** and **Mobile (`390x844`)** viewports before pushing.
