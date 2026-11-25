# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **📋 Before starting work**: Read `TASKS.md` — the top of that file contains a session handoff with the current task backlog (74 items), priority order, and lessons from previous sessions (including what NOT to do).

## Setup

Requirements: Node.js 20+ (developed on Node 24 / npm 11). Android builds additionally need JDK 21 + Android SDK (`ANDROID_HOME`, or `android/local.properties` with `sdk.dir=`).

```bash
npm install                 # also runs `prepare` → installs husky git hooks
cp .env.example .env.local  # optional — no env var is required today
```

Never copy `node_modules/` between machines/OSes — `esbuild`, `rollup` and `sharp` ship native binaries; always reinstall.

## Commands

```bash
npm run dev            # Start dev server at http://localhost:3000 (strictPort, host 0.0.0.0)
npm run build          # Production build → dist/
npm run preview        # Preview production build locally (port 4173)
npm run build:android  # vite build + npx cap sync android
npm run analyze        # Bundle treemap → dist/stats.html (POSIX env syntax: works on Linux/macOS/Git Bash, not cmd/PowerShell)
npm run icons          # One-shot: public/icon-*.png → .webp (uses sharp)
npx tsc --noEmit       # Type check — the only "test" available
```

No test runner or linter is configured. Verification = `npx tsc --noEmit` + `npm run build` + manual check in the browser.

### Git hooks

`.husky/pre-commit` runs `lint-staged`, which runs `tsc --noEmit` (whole project, not just staged files). **Any type error anywhere blocks commits** — keep `npx tsc --noEmit` at zero errors.

## Current status (2026-11-25)

- App runs: login (Bluesky App Password), feed, quote posts, drawers, multi-account all work per last session notes in `TASKS.md`.
- `npx tsc --noEmit` → 0 errors; `npm run build` passes (warning: main chunk > 500 kB).
- **`@types/react` / `@types/react-dom` are NOT installed** → all React APIs are typed as `any`, so TS gives little protection in components. `ErrorBoundary` uses `declare readonly props` as a workaround. Installing the types is the proper fix but will surface many new errors (see Task 13/51).
- `EMOJI_TAGS` must have unique keys (duplicates silently drop tags — the last one wins). Keep `scripts/patch_tags.mjs` in sync if you edit it.
- Repo was initialised with no commits and no remote yet.

## Pending work

Full backlog with priorities lives in `TASKS.md` (read the handoff section first). Highlights:
- Install `@types/react` + `@types/react-dom` and work through the resulting errors.
- Testing: none exists — start with unit tests for `services/mappers.ts` and `utils/richtext.tsx` (Tasks 57–58).
- Move Tailwind from CDN to a build step — **must be Tailwind v3**, a v4 attempt was reverted (Task 63).
- Split `App.tsx` / `SearchTab` / `ProfileTab`; reduce `any` (Tasks 13, 15, 20–22, 51).
- Build `StoriesTab` (placeholder) and a List viewer (Tasks 71, 74).
- `README.md` is still the Google AI Studio template and is out of date.

### Android (Capacitor)

```bash
npm run build
npx cap sync android   # Sync web assets to Android project
# Then open android/ in Android Studio
```

For live reload during Android development, uncomment the `server.url` block in `capacitor.config.ts` and set your machine's local IP.

## Architecture

SkyReels is a TikTok/Reels-style Bluesky (AT Protocol) client — a PWA with optional Android packaging via Capacitor.

**Tech stack**: React 19, TypeScript, Vite, TanStack Query, React Router (HashRouter), Capacitor for native Android.

**Tailwind** is loaded via CDN `<script>` in `index.html` — there is no `tailwind.config.js`. All custom theme extensions (colors, animations, keyframes) are defined inline in `index.html`.

### Provider nesting (`index.tsx`)

```
PersistQueryClientProvider  (IndexedDB-backed TanStack Query cache)
  └── AppStoreProvider      (global UI state context)
        └── App             (root component)
```

### Data flow

```
AT Proto API (bsky.social)
    ↓  services/atp.ts       (raw @atproto/api calls)
    ↓  services/mappers.ts   (raw → Post/User/Comment types)
    ↓  hooks/useQueries.ts   (TanStack Query hooks)
    ↓  Components
```

### Key files

| File | Role |
|---|---|
| `App.tsx` | Root component (~850 lines). Manages five tabs, vertical feed snap-scroll, selected feed/algorithm, Capacitor init, `isAnyDrawerOpen` (OR of all drawer flags). |
| `store/useAppStore.tsx` | React Context — all drawer/modal flags, context objects (selected post, viewing user, etc.), playback state (`isPaused`, `isUserPaused`, `isScrubbing`, `isGlobalMuted`, `isFocusLocked`), and `settings` (default: `{ hideTextOnly: true }`). |
| `services/atp.ts` | Single `BskyAgent` → `bsky.social`. All AT Proto API calls. Multi-account sessions in `localStorage`: `SKYREELS_SESSIONS` (array) + `SKYREELS_ACTIVE_DID`. Old single-session key auto-migrates. |
| `services/mappers.ts` | Pure transformers: AT Proto → `Post`/`User`/`Comment`. `aspectRatio` is extracted here so the UI can pre-size containers before media loads (zero layout shift). |
| `services/capacitor.ts` | Native bridge wrappers (StatusBar, SplashScreen, Haptics, back button). All functions are safe no-ops in a browser. |
| `services/geminiService.ts` | Stub — Gemini integration removed; exports return `null`/`[]`. |
| `hooks/useQueries.ts` | All TanStack Query hooks + centralized `queryKeys` factory. Mutations (like/unlike, follow/unfollow, repost, feed toggle) with optimistic updates live here. `updatePostInCache` walks all infinite caches to update posts in-place. |
| `hooks/useVideoPlayback.ts` | HLS lifecycle (via `hls.js`). **Two separate effects**: (1) HLS init on `videoUrl`/mount change; (2) play/pause on `isActive`/`isPaused`/`isScrubbing` change. This split prevents HLS re-init on every play/pause toggle. |
| `hooks/useAppInitialization.ts` | Session resume, old-format migration, multi-account profile loading. `switchAccount` reloads the page to flush the query cache. |
| `hooks/useGestures.ts` | Pull-to-refresh with logarithmic resistance: `Math.pow(diff, 0.85)`, 70 px trigger threshold. |
| `hooks/useVisibility.ts` | `IntersectionObserver` (`rootMargin: '100% 0px'`) used by `FeedItem` to lazy-mount `<video>` elements. |
| `hooks/useImagePreload.ts` | Preloads cover images for the next N posts to prevent black flashes. |
| `types.ts` | Canonical types: `User`, `Post`, `Comment`, `Notification`, `Conversation`, `StoryGroup`, `Tab` enum. |
| `constants.tsx` | Lucide icon re-exports, mock/fallback data, `MOCK_SETTINGS_STRUCTURE` (6 declarative categories, `isFunctional` flag, `atpType`/`atpKey` for AT Proto preference mapping). |
| `utils/richtext.tsx` | `linkifyText(text, onHandleClick?, facets?, onTagClick?)` — facet-aware (byte offsets via TextEncoder) or regex fallback. `extractProfileLinks(description)` → `{ cleanBio, links }` for the Links drawer. |

### FeedItem decomposition

`components/FeedItem.tsx` delegates to three focused sub-components:

- `components/ActionButton.tsx` — single interaction button (memoized) with haptic feedback
- `components/PostActions.tsx` — full right-side action bar, composes `ActionButton`
- `components/ImageGallery.tsx` — touch-swipe multi-image viewer with dot indicators

### Virtual rendering

The vertical feed renders only **±2 posts** around `activeFeedItemIndex` (max 5 `FeedItem` nodes mounted at once). Do not bypass this — it prevents OOM crashes on long scroll sessions.

### Fullscreen / Focus Lock

Hold 250 ms → Focus mode (headers/dock hide). Hold 3 s → Focus Lock (locked until explicit exit). Uses `aspectRatio` from `Post` for container sizing with `object-cover`. Managed via `isFullScreenHeld` / `isFocusLocked` in `useAppStore`.

### State management pattern

- **Server state**: TanStack Query (`staleTime` 5 min, `gcTime` 24 h, `retry: 1`, no `refetchOnWindowFocus`). Persisted to IndexedDB via `idb-keyval`.
- **Global UI state**: `useAppStore` context.
- **Local component state**: `useState` inside components.

### Routing

`HashRouter` is required — Capacitor loads the app via `file://`, so `BrowserRouter` won't work.

### Authentication / Multi-account

```
localStorage
├── SKYREELS_SESSIONS     → [{ did, accessJwt, refreshJwt, handle, ... }, ...]
└── SKYREELS_ACTIVE_DID   → "did:plc:abc123..."
```

Switching accounts calls `switchAccount(did)` → re-auths the agent → `location.reload()` to flush all cached queries cleanly.

### Path alias

`@` resolves to the project root (`vite.config.ts` + `tsconfig.json`). Use `@/components/Foo` for cross-directory imports.

---

## Development Patterns

### Adding a new drawer

1. Add `isXxxOpen` flag + `setIsXxxOpen` to `useAppStore.tsx`
2. Add it to the `isAnyDrawerOpen` OR-expression in `App.tsx`
3. Render `<XxxDrawer>` inside `GlobalModals.tsx`

### Adding a new API call

1. Add the function to `services/atp.ts`
2. Add a mapper in `services/mappers.ts` if a new type is needed
3. Add a `useXxxQuery` / `useXxxMutation` hook in `hooks/useQueries.ts`

### Drawer UI pattern

All drawers follow this interaction contract: backdrop blur → slide-up (`cubic-bezier(0.32, 0.72, 0, 1)`) → swipe-to-close → Escape key → Android back button chain. Opening a drawer sets `isPaused = true` in the store to pause video.

---

## CSS Conventions

| Pattern | Classes |
|---|---|
| Dark base | `bg-black text-white` |
| Glassmorphism | `backdrop-blur-xl bg-white/5 border border-white/10` |
| Easing | `cubic-bezier(0.32, 0.72, 0, 1)` |
| Native feel | `-webkit-touch-callout: none`, `user-select: none`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent` |
| Safe area | `viewport-fit=cover` + `env(safe-area-inset-*)` |

### Z-index stack

| Level | Usage |
|---|---|
| `z-10–20` | Feed container, page layers |
| `z-50` | Tab headers, feed selector |
| `z-[60]` | Dropdowns |
| `z-[70]` | Side menu, notifications panel |
| `z-[200]` | Add-account login overlay |
| `z-[250]` | Initial login overlay |
| `z-[500]` | Focus lock exit button |
| `z-[9999]` | `MainHeader` wrapper |

---

## Key Design Decisions

| Decision | Reason |
|---|---|
| `HashRouter` over `BrowserRouter` | Capacitor `file://` protocol requires hash-based routing |
| React Context over Zustand | State is mostly boolean flags; low re-render risk |
| Full page reload on account switch | Clean cache isolation without per-account query key namespacing |
| `aspectRatio` extracted in mappers | Pre-sizes containers before media loads — eliminates layout shift |
| Two-effect pattern in `useVideoPlayback` | Prevents HLS re-init on every play/pause state change |
| ±2 virtual rendering in feed | Caps mounted `FeedItem` nodes at 5; prevents OOM on long scroll sessions |
| Logarithmic pull resistance | `Math.pow(diff, 0.85)` reproduces iOS rubber-band feel |
| Optimistic mutations | Zero-latency UI; automatic rollback on error via TanStack Query `onMutate`/`onError` |
