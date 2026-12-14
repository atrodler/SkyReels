# Plan: modern, light and clean SkyReels (1.0)

Owner's request (2026-12-14): read all the code; update every technology to its latest version (TASKS.md and beyond);
find why the app is heavy and uses so much RAM and make it substantially lighter; follow the latest official AT Protocol
docs (https://atproto.com, source `bluesky-social/atproto-website`); leave clean code with nothing old or unused.
**Nothing may break: no feature, animation or look changes** (the screenshots and behaviour specs are the safety net).

This replaces TASKS.md 5.7 and absorbs 4.1–4.4, 5.1–5.4, 2.3.

## What was measured (2026-12-14, before any change)

| | Now | Why it matters |
|---|---|---|
| Main JS file | **3.3 MB** (800 kB gzipped), one chunk | Downloaded, parsed and kept in memory on every start |
| — `@atproto/api` | 1.67 MB (unminified) | Ships the schemas of every Bluesky/atproto/Ozone method, the app uses ~100 |
| — `hls.js` | 1.27 MB | Loaded at start even if no video is played |
| — `lucide-react` | 0.91 MB | `import * as LucideIcons` in `constants.tsx` ships all ~1,600 icons; the app uses a few dozen |
| — our components | 1.1 MB | Emoji data (`EmojiDrawer`, 2,160 lines), composer, drawers: all in the first file |
| Tailwind | **CDN script compiling CSS in the phone** | Watches every DOM change and regenerates CSS at runtime (CPU + RAM); 43 kB `<style>` rebuilt as the app runs; external dependency; blocks a strict CSP |
| Blur effects on the first screen | **63 elements** with `backdrop-filter`/`filter: blur` | Each is a GPU layer re-drawn when anything behind it moves: the main RAM/GPU cost on phones |
| Query cache | every query kept **24 h** in memory and the **whole cache** written to IndexedDB as one JSON string after changes | Long sessions grow without limit; each save serialises everything (RAM spikes, jank) |
| `Post.raw` | the full Bluesky post view kept next to the mapped post | Roughly doubles the memory of every post in every list, and it is persisted |
| `npm audit` | 8 vulnerabilities (1 critical: Capacitor Android; React Router; zod via `@atproto/api`) | |
| Outdated | React 19.2→19.3, Vite 6→8, TypeScript 5.8→7.0, lucide 0.555→1.91, Capacitor 8.2→9.2, TanStack 5.90→5.108, `@atproto/api` 0.32→0.34, React Router 7.13→7.18 | |

## What the official AT Protocol docs say that affects us

- **Login:** apps with an end-user login flow should use **OAuth** (`@atproto/oauth-client-browser` for a SPA); password /
  app-password sessions are for bots and CLIs (`guides/auth`, `guides/sdk-auth`). OAuth needs the app online at a fixed
  HTTPS address (its `client_id` is a URL to a metadata JSON), DPoP/PKCE/PAR (handled by the SDK). A browser-only app is a
  "public client": sessions last **at most 2 weeks**, then the user logs in again; longer sessions need a small backend
  (BFF). DMs need the `transition:chat.bsky` scope (+ `transition:generic`). Android needs its own redirect setup.
- **SDK:** `BskyAgent` is deprecated → `AtpAgent` to create, `Agent` everywhere else (an OAuth session is also an `Agent`).
  The new official TypeScript SDK is `@atproto/lex` (+ `lex install` / `lex build`: only the lexicons the app uses → much
  smaller), but the moderation helpers (`moderatePost`…) and `RichText` still live in `@atproto/api`.
- Videos go through Bluesky's video service before the post (`guides/video-handling`); blobs need `blob:*/*` with OAuth;
  labels/moderation through subscribed labelers (`guides/labels`, `guides/subscriptions`).

## Phases

Every phase: small commits; `npx tsc --noEmit` + the related specs + screenshots after each change; the **full suite at
the end of each phase** (with the owner's OK); push to `testing`; the owner tries it on the phone. Screenshots are never
re-approved without reviewing the diff.

0. **Measure first** — a repeatable script (bundle size per chunk, start time, JS heap and DOM nodes after scrolling 200
   generated posts, number of blur layers) run before/after every phase, with budgets that fail if they get worse
   (TASKS 4.4).
1. **Safe updates and security** (same major versions): React 19.3, React Router 7.18, Capacitor 8.7 (critical fix),
   TanStack 5.108, hls.js 1.7, idb-keyval, Vite 6.4 latest, Playwright 1.66. `npm audit` clean except what only
   `@atproto/api` can fix.
2. **Lighter start, nothing visible changes**: icons by name (no `import *`); hls.js loaded only when the first video plays;
   emoji data, composer, QR, Settings and every drawer loaded when first opened; Vite chunks for vendors. Target: first
   file under ~600 kB (from 3.3 MB).
3. **Tailwind in the build** (TASKS 5.1): CSS generated once at build time, only the classes used; no runtime compiler, no
   CDN, strict CSP. Decide v3 or v4 (below). Checked with every screenshot.
4. **Less RAM**:
   - cache: infinite feeds keep a limited number of pages (`maxPages`), shorter `gcTime` for lists, only small things
     persisted (settings, saved feeds, profile, resume point), not whole feeds; persisting throttled;
   - drop `Post.raw` from lists (keep only the fields moderation needs, or moderate at map time);
   - images: thumbnails in grids/previews, the right size in the feed, fewer preloads, release pictures far away;
   - videos: only the active post holds an HLS player, smaller buffers;
   - blur: keep the exact look but stop re-drawing it — semi-opaque backgrounds where a live blur shows nothing behind it,
     no `will-change` left on idle layers, the huge blurs (80/120 px) only while visible (each change checked with screenshots);
   - re-renders: split `App.tsx` state, memoise the big pages, virtualise long lists (TASKS 4.1, 4.2).
5. **AT Protocol up to date**: `@atproto/api` 0.34; `BskyAgent` → `AtpAgent`/`Agent`; OAuth login (decision below);
   review each area against the docs (identity/handle resolution, account states — deactivated / taken down, labels and
   labeler headers, rate-limit errors with retry, video upload service, blob limits); evaluate `@atproto/lex` for the
   request layer once the moderation helpers allow it.
6. **Tooling to the latest majors**: Vite 8 + plugin-react 6, TypeScript 7, `@types/react` + `@types/react-dom` and fix
   every error they show (TASKS 5.2), lucide 1.x, Node 22+, Capacitor 9 (decision below).
7. **Clean code**: find unused files/exports/dependencies (e.g. `knip`) and remove them; remove leftover mock data from
   the app (`MOCK_*`, `CURRENT_USER` with picsum images — only real data); split `App.tsx` (TASKS 5.3), shared state in
   the store (5.4), consistent names (5.6), one way to close drawers (5.5); update CLAUDE.md, specs and `DOCUMENTATION.md`.
8. **Tests and close**: unit tests for mappers and richtext (TASKS 6.1), faster full suite (6.2), final full run, final
   measurements compared with phase 0, owner's check on the phone.

## Decisions for the owner

1. **Login with OAuth?** Recommended by the docs. Changes the login screen (handle → Bluesky's own page → back) and,
   without a backend, sessions end after 2 weeks. Options: OAuth only / OAuth + keep app passwords as an option / later.
2. **Tailwind v4 or v3?** An old note says v3 (a v4 try was undone in May, before the screenshot tests existed). v4 is the
   current version and works directly with Vite 8; with the screenshots it can be checked safely.
3. **Capacitor 9 (Android app)?** Needs an updated Android Studio/JDK on the owner's PC to build the APK; the app on the
   phone today is the web/PWA one.
4. **Full test suite at the end of each phase** (about 8 phases) — OK to run it each time without asking?
