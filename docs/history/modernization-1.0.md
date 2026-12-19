# Plan: modern, light and clean SkyReels (1.0)

> **Finished 2026-12-19** (phases 0–8 and round 1.1). Kept as history: what was measured, decided and done. Moved from `docs/plans/` on 2026-12-19.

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
the end of each phase** (owner: without asking); push to `testing`; the owner tries it on the phone. Screenshots are never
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
   CDN, strict CSP. Latest stable (v4). Checked with every screenshot.
4. **Less RAM**:
   - cache: infinite feeds keep a limited number of pages (`maxPages`), shorter `gcTime` for lists, only small things
     persisted (settings, saved feeds, profile, resume point), not whole feeds; persisting throttled;
   - drop `Post.raw` from lists (keep only the fields moderation needs, or moderate at map time);
   - images: thumbnails in grids/previews, the right size in the feed, fewer preloads, release pictures far away;
   - videos: only the active post holds an HLS player, smaller buffers;
   - blur: keep the exact look but stop re-drawing it — semi-opaque backgrounds where a live blur shows nothing behind it,
     no `will-change` left on idle layers, the huge blurs (80/120 px) only while visible (each change checked with screenshots);
   - re-renders: split `App.tsx` state, memoise the big pages, virtualise long lists (TASKS 4.1, 4.2).
5. **AT Protocol up to date**: `@atproto/api` 0.34; `BskyAgent` → `AtpAgent`/`Agent`; OAuth login (owner's decisions above);
   review each area against the docs (identity/handle resolution, account states — deactivated / taken down, labels and
   labeler headers, rate-limit errors with retry, video upload service, blob limits); evaluate `@atproto/lex` for the
   request layer once the moderation helpers allow it.
6. **Tooling to the latest majors**: Vite 8 + plugin-react 6, TypeScript 7, `@types/react` + `@types/react-dom` and fix
   every error they show (TASKS 5.2), lucide 1.x, Node 22+, Capacitor 9 if needed + a GitHub Actions APK build (owner's decisions).
7. **Clean code**: find unused files/exports/dependencies (e.g. `knip`) and remove them; remove leftover mock data from
   the app (`MOCK_*`, `CURRENT_USER` with picsum images — only real data); split `App.tsx` (TASKS 5.3), shared state in
   the store (5.4), consistent names (5.6), one way to close drawers (5.5); update CLAUDE.md, specs and `DOCUMENTATION.md`.
8. **Tests and close**: unit tests for mappers and richtext (TASKS 6.1), faster full suite (6.2), final full run, final
   measurements compared with phase 0, owner's check on the phone.

## Baseline (phase 0, `npm run perf`, 2026-12-14)

`tests/perf.spec.ts` (project `perf`, not part of `test:ui`): 120 generated posts with real 1080×1350 photos (every
third a 3-photo carousel) on the fake Bluesky; measures at start, after scrolling 40 posts and after a tour (Explore,
Messages, Profile, Home, notifications, menu). Memory = the whole browser (PSS of every Chromium process, like the
owner's Task Manager). Results go to `test-results/perf.json`; budgets fail the run if things get worse.

| | Start | After 40 posts | After the tour |
|---|---|---|---|
| Browser memory | **437 MB** (page process 193) | 655 MB | **768 MB** (page process 511) |
| JS heap | 20 MB | 23 MB | 23 MB |
| DOM nodes | 1,513 | 1,730 | 1,764 |
| Blur elements | 79 | 96 | 96 |
| First JS file / all JS | 3,229 kB / 3,429 kB (14 files) | | |

Reading: the JS heap is small (20 MB); almost all the growth is in the page process outside JS — decoded pictures,
GPU layers (blur) and the CSS the Tailwind CDN keeps regenerating. So phases 2–4 aim first at pictures, blur layers and
the CDN, then at the cache.

## Owner's decisions (2026-12-14)

1. **OAuth: yes.** A small button with the Bluesky icon that sends the user to Bluesky's own sign-in page (like other
   atproto apps); the app-password login stays as it is now.
2. **Tailwind:** the latest stable (v4.3 today), checked with every screenshot.
3. **`@atproto/lex`: not yet**, until it covers moderation and the other helpers the app needs.
4. **Android:** no Android Studio on the owner's PC. A GitHub Actions workflow builds the APK on demand (button in
   GitHub → Actions); Capacitor 9 only if it is needed for that or for security.
5. **Full suite at the end of each phase: yes, without asking.**
6. **Clean and reorganise the file tree**: remove what is not used.
7. **Double-check every version** before changing it (latest stable, compatible with the rest), and re-read the code
   when needed.
8. Nothing in the UI/UX or the features may change; the app only has to feel lighter. Storing each post twice
   (`Post.raw`) is a priority.

## Progress

| Step | Start (MB) | After tour (MB) | First JS / all JS (kB) | Start (ms) |
|---|---|---|---|---|
| Baseline | 437 | 768 | 3,229 / 3,429 | 1,956 |
| Phase 1 + phase 2 part 1 (icons by name, hls.js on demand, emoji + closed drawers lazy, preloaded when idle) | 435 | 760 | 1,599 / 2,771 | 946 |
| Phase 2 done (vendor chunks) | 423 | 747 | 1,600 / 2,774 | 905 |
| Phase 3 (Tailwind v4 in the build, no CDN; page process 158 MB at start, was 193) | 402 | 737 | 1,600 / 2,774 + 21 kB CSS (gzip) | 557 |
| *Measurement changed: photos at Bluesky's real sizes (see below); phase 3 measured again* | *458* | *971* | | |
| Phase 4 part 1 (the photo copy that fits the screen; thumbnails in the profile grid and quoted posts) | 386 | 618 | 1,600 / 2,775 | ~550 |
| Phase 4 part 2 (lists saved with their first page; lists left behind freed after 30 min; neighbour videos buffer 6 s) | 389 | 621 | 1,601 / 2,776 | ~550 |
| Phase 5 (`@atproto/api` 0.34, `Agent`, Sign in with Bluesky loaded only when used) | 391 | 625 | 1,600 / 2,926 | ~630 |
| Phase 6 (Vite 8, TypeScript 7, React types, lucide 1.x) | 393 | 624 | 1,579 / 2,872 | ~650 |
| Phase 7 (unused code and sample data removed, `App.tsx` split started) | 389 | 626 | 1,578 / 2,871 | ~680 |
| **Phase 8, final** (3 runs) | 391–394 | 623–625 | 1,578 / 2,871 | 635–704 |

Phase 1 left in `npm audit`: zod via `@atproto/api` (phase 5) and glob via `@capacitor/cli` (dev only, phase 6).

Phase 3 notes: Tailwind 4.3.5 via `@tailwindcss/vite`; `index.css` + `scripts/tailwind-v3-compat.ts` keep v3's look.
Checked by rendering every class (and every class combination written in the code) with the v3 CDN and with the
new build and comparing computed styles, then with every screenshot. Where two classes on one element compete,
the screenshot is the reference (the comparison tool cannot always tell which one v3 applied). CSS is not
minified a second time (the minifier rounds `rgb(255 255 255 / 0.05)` to `#ffffff0d`): 21 kB gzip.

Phase 4 notes:
- The test now reports where the page's memory goes (Chrome's memory-infra dump). Almost all of it is decoded
  pictures (`cc/image_memory`); the JS heap is ~15 MB, so `Post.raw` costs little RAM (it still makes the saved cache
  bigger).
- Bluesky's CDN serves each photo twice (checked live 2026-12-14): `feed_thumbnail` fits inside 1000×1000,
  `feed_fullsize` is the original (seen up to 4000 px). The open-source preset says otherwise; production is what
  counts. The perf test serves both sizes (2400×3000 and 800×1000) and runs at 1 device pixel per CSS pixel, like
  a desktop screen. `utils/imageSize.ts` picks the thumbnail only when it has as many pixels as the screen shows,
  so nothing looks different; on phones (2–3 device pixels per CSS pixel) the original is still used.
- Saving on the device (`trimForSaving`, `index.tsx`): it ran after every change with every list whole (a long scroll
  rewrote hundreds of posts each second). Now lists keep their first page; the home feed being resumed keeps up to
  the post on screen plus one page. The perf test reports what is saved (`savedKB`); it needs a running clock.
- `Post.raw` was checked and kept: the mapped fields point to the same strings and objects as `raw` (no copy in
  memory), and moderation, the reply root, the thread gate, pins and links read it. It is only written twice when
  saved on the device, and now far less is saved. Not worth the risk of moderating at map time.
- Lists only seen while open (profile posts, search, comments, followers, chats) leave memory 30 min after last
  shown (`setQueryDefaults` in `index.tsx`), not 24 h.
- Videos: the posts next to the one on screen keep their player (instant start) but buffer 6 s, not 15–30 s
  (`bufferFor` in `hooks/useVideoPlayback.ts`). A single shared player would make the next video start later.
- What is left is mostly Chrome itself (browser, GPU and helper processes: ~250 MB in an empty tab of this app) and
  decoded photos, which on phones need the original size.

Phase 5 notes:
- `@atproto/api` 0.34.0 (checked: latest, 2026-12-11; its only breaking change, `fetchHandler` taking a path, does not
  touch the app). `BskyAgent` (deprecated) is gone: one `Agent` over `AccountSession` (`services/atp.ts`), whose
  session is a `CredentialSession` (app password) or an OAuth session; `agent.did` replaces `agent.session`.
- Sign in with Bluesky: `@atproto/oauth-client-browser` 0.6.0, loaded only when used (own 155 kB chunk);
  `services/oauth.ts`, `services/oauthMetadata.ts`, `worker/index.ts` (+ `wrangler.jsonc`: `main`,
  `run_worker_first` for the metadata only). Button: option C (`docs/history/design/login/`). Checked against Bluesky:
  the app reaches its real sign-in page, and Cancel comes back cleanly. Not on Android yet (phase 6).
- Checked against the docs: picture size limits (lexicon `maxSize`: 2 MB images, 1 MB link thumbnails — the app
  sent photos as they were, so phone photos would fail; now `utils/fitImage.ts`); rate limits (429 waits for
  `ratelimit-reset` before the retry, `index.tsx`); video upload already follows guides/video-handling (service
  auth for the PDS, `uploadVideo`, job status); labelers are sent with `configureLabelers`. Left for later
  (TASKS 2.5, 2.6): deactivated / taken-down accounts, Settings pages OAuth can't use.
- `npm audit`: zod 3 via `@atproto/*` (fixed only in zod 4, which atproto does not use yet; client-side, low risk);
  glob / minimatch via `@capacitor/cli` (phase 6).

Phase 6 notes:
- Vite 8.4 (Rolldown) + `@vitejs/plugin-react` 6.3: `vite.config.ts` uses `import.meta.dirname` and
  `rolldownOptions.output.codeSplitting.groups` (the same vendor chunks as before). Build under 1 s.
  `npm run analyze` still works.
- TypeScript 7.0 (native compiler, `tsc --noEmit` ~1.5 s). It turns `strict` on by default; `tsconfig.json` kept
  `"strict": false` until 2026-12-19 (round 1.1 phase D turned it on).
- `@types/react` 19.3 + `@types/react-dom` 19.3 installed (TASKS 5.2): 7 errors fixed (missing props in
  `SideMenu`/`CommentDrawer` types, the store's `setSwitchAccount` type, `useRef` initial values, a `videoFit` type);
  the `ErrorBoundary` workaround is gone.
- lucide-react 1.91: brand icons are gone (`Facebook` was imported but unused) and 27 of the app's icons were
  redrawn (link, send, trash, key, bookmark, smile…). To keep the UI the same, those keep their 0.555 drawing
  (`components/icons/legacyLucide.ts`, lucide's own data with lucide's `createLucideIcon`); checked by rendering all
  196 icons with both versions (identical, or identical pixels) and with every screenshot.
- Capacitor stays on 8.7: Capacitor 9's CLI needs Node 24 and Cloudflare builds with Node 22; nothing needs it
  (the glob / minimatch warning was fixed by updating `rimraf`). `@types/node` stays on 22 (the Node we build with).
- APK: `.github/workflows/android-apk.yml`, run by hand from GitHub's Actions tab (Node 22, JDK 21, `npm ci`,
  build, `cap sync`, `gradlew assembleDebug`, the APK as a downloadable artifact). Not run yet from this session
  (it has no access to GitHub Actions); the owner starts the first run.
- Sign in with Bluesky on Android: not yet. It needs the app to receive the sign-in return (a custom URL scheme
  and native client metadata); the button stays hidden there.
- `npm audit`: only zod 3 via `@atproto/*` is left (see phase 5).
- Full suite: mobile 321 passed + the known `share.spec.ts:67` flake (TASKS 2.4); desktop 17; android 41; perf passed.

Phase 7 notes:
- Unused code found with `knip` (now configured, `knip.json`) and `tsc --noUnusedLocals`, then removed: the unused
  `StoriesTab` component, 11 query hooks no screen used, a dozen helpers and constants, ~30 unused imports, state
  that was written but never read (`wasDrawerOpenBeforeProfile`, the comment text for the profile menu, scroll
  states for lists that no longer exist) and the `@tanstack/query-sync-storage-persister` dependency. Exports
  only used in their own file are no longer exported.
- Sample data gone from the app: `CURRENT_USER` ("Sky Walker" with a picsum photo), `MOCK_*`. While the signed-in
  account's profile hasn't loaded (or failed to), screens use `signedInUser()` (`services/atp.ts`): only the DID
  and handle the session knows. Demo Messages (Settings → Advanced) stays: the owner asked for it.
- `App.tsx` 1,515 → ~1,320 lines: the Home feed pill is `src/components/feed/HomeFeedSelector.tsx` and the store drawers'
  back steps `hooks/useDrawerBackHistory.ts` (moved as they were; App keeps the state, so Escape and back behave
  the same).
- Not done, for the owner (TASKS 1.0): the Stories button shows an always-empty menu; removing it changes the UI.
- Full suite: mobile 322, desktop 17, android 41, all passed; perf passed.
- Left for later (TASKS 5.3–5.6): more of `App.tsx`, shared state in the store, one way to close drawers, prop names.

Phase 8 notes:
- Unit tests with Vitest 5 (`npm run test:unit`, `tests/unit/*.unit.ts(x)`, ~0.3 s, also in the pre-commit hook):
  `mappers` (profiles; text, photo, gallery, video, link card and quote posts; replies with GIFs and photos; the
  times and short numbers), `richtext` (facets by UTF-8 bytes after emojis and accents, mentions and tags calling
  back, non-web links not clickable, links / domains / handles / tags without facets), `imageSize` and the
  notification grouping rules. 32 tests.
- Faster full suite (TASKS 6.2): `PW_WORKERS=3 npm run test:ui` in a cloud session runs everything (mobile,
  desktop, android) in ~12 min instead of ~30. The default stays 1 (the owner's PC). Under that load two timing
  tests can fail once: the resume test now waits for the saved cache instead of a fixed 1.5 s; the Explore glow
  test checks the fade 120 ms in (passes alone, 3 of 3) — run a failed one again on its own before believing it.
- Final full run (3 workers): 379 passed, 1 failed (the Explore glow timing test above, which passes alone).

**Result of the plan** (from the baseline, same machine and test):
- JS loaded at start: 3,229 → 1,578 kB (−51%); all JS: 3,429 → 2,871 kB (−16%), the rest loads only when used.
- Start: ~1,960 → ~660 ms (about 3× faster).
- Memory (the measurement with Bluesky's real photo sizes, from phase 3): at start 458 → ~393 MB (−14%), after the
  tour 971 → ~624 MB (−36%). With the first, lighter photos: 437 → 391 at start, 768 → 624 after the tour.
- Tailwind compiled at build time (no CDN, no runtime compiler), latest majors everywhere except Capacitor 8 (Node 22
  on Cloudflare), `@atproto/api` 0.34 with Sign in with Bluesky, React types on, no unused code (`npx knip`),
  no sample data, unit tests, an APK built on GitHub.
- Not changed, on purpose: every screen looks and behaves as before (screenshots identical).


## Next round: 1.1 — order the code inside (owner 2026-12-16, "when convenient")

Noted from a review of the code with the owner (2026-12-16). Nothing here changes what is seen on screen: it is
ordering the code so each future fix is faster and safer. Do it in phases like 1.0 (full `test:ui` at the end of
each phase, screenshots identical, `npm run perf` within budget), only when the owner says it is a good moment.

**Verdict of the review:** the choice of languages and tools is right and should stay (TypeScript + React 19, Vite,
TanStack Query, the official `@atproto/api`, Capacitor for the APK). Strong points to keep: the Playwright suite
with screenshots (~420 cases) + unit tests, the specs in `docs/specs/`, the ±2 virtual feed and video buffering
rules, the central back history, the perf budgets. Weak points, all "inside" the code:

| Measured 2026-12-16 | Value |
|---|---|
| `App.tsx` | 1,344 lines |
| `src/components/feed/FeedItem.tsx` | ~1,010 lines, many of them whole functions on one line of hundreds of characters |
| `any` (`: any` / `as any` in components, hooks, services, App) | ~340 |
| `GlobalModals` | receives ~90 props built by hand in `App.tsx` (`Object.assign({...})`) |
| JS at start | ~1.7 MB minified (~450 kB gzipped); biggest: `@atproto/api` 918 kB (can't shrink), hls.js 579 kB (loaded only with a video) |

Lessons from real bugs of 2026-12-16 that show why:
- **Quoted post viewer opened profiles with nothing** (fixed `72ed7e1`): `QuotedPostViewer` rendered a `FeedItem`
  without `onUserClick` / `onTagClick`. With props passed by hand through many layers, a missing one fails
  silently. → phase B.
- **A thread embedding the same video twice never loaded the second one** (fixed `09088fd`): the `<video>` was a new
  element (keyed by post) but `useVideoPlayback` only re-ran on a new URL. Video source, thread, gallery and text
  card all live in one file and their rules mix. → phase A.

Phases, most useful first:
- **A · Split `FeedItem.tsx`** (**done 2026-12-19**, see `docs/specs/feed.md` *FeedItem decomposition*) into its parts: the video player (+ time bar, scrubbing), the photo / gallery, the
  text card (already `TextPostCard`), the thread carousel (slide, peeks, touch), the overlay (author, caption,
  quote box) and the actions (already `PostActions`). Keep its props stable and the ±2 rendering (`docs/specs/feed.md`);
  one long line → readable functions. Biggest effect on future bugs.
- **B · Fewer hand-passed props** (TASKS 5.3, 5.5): **done 2026-12-19**. `GlobalModals` and the viewers read what they need from the
  store or one context of actions (open profile, open tag, open comments…), so a new viewer can't forget one:
  `store/appContext.tsx` (`useAppActions`, stable functions; `useAppData`, App's values). `GlobalModals` takes no props.
- **C · Smaller global store** (TASKS 4.2, **done 2026-12-19**: `useStoreSetters`, `useUIState`, `usePlayback`, `useAccountState`): split `useAppStore` into a few contexts (drawers/menus, playback,
  settings) so a change in one doesn't make everything that reads the store check again.
- **D · Strict TypeScript** (TASKS 5.1, **done 2026-12-19**: only 37 errors, fixed at once, `"strict": true` for the whole project; the explicit `any` are a later job). Original plan, file by file: start with `services/` (what talks to Bluesky) and
  `utils/`, then hooks, then components; `strict` per folder (e.g. a second tsconfig, or `// @ts-strict` style
  checks) until the whole project passes. Catches bugs before they reach the phone.
- **E · Continue splitting `App.tsx`** (TASKS 5.2): **done 2026-12-19** (1,366 → ~640 lines): the Home feed
  (`useHomeFeed` + `HomeFeed`), back history, Escape, sideways swipes, dock taps, post openers, bookmarks,
  Followers drawer, app-only settings, each in its own hook.
- **F · Fonts inside the app** (TASKS 2.12): ship the text-post fonts (OFL / Apache) instead of Google Fonts, so the
  APK keeps its look offline. The only phase that can move pixels (Inter from another file): review every screenshot.
