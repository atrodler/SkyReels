# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. It is an index: general rules here, the details of each part of the app in `docs/specs/` (see *Specs* below).

> **📋 Before starting work**: Read `TASKS.md` — a short handoff, the pending tasks by category (most important first) and lessons learned (including what NOT to do).

## Specs: read before touching a part of the app

Each part of the app has a spec with the owner's decisions (designs, sizes, behaviours, what was tried and rejected). **Before changing a part, read its spec; after changing it, update the spec** (not this file, unless a general rule changes). They keep the app consistent and prevent regressions. `docs/specs/README.md` says how a spec is written; each spec ends with a *Behaviour checklist* (one line per test in `tests/`): when a behaviour changes on purpose, change its test and that line together.

| If you touch… | Read |
|---|---|
| Profile card, full profile, profile tabs, Followers / Following | `docs/specs/profile.md` |
| Messages: conversation list, chat, message menu, requests, New message | `docs/specs/messages.md` |
| Home feed, a post (`FeedItem`), swiping between posts, full screen, the post menu, feed feedback, resume after reload | `docs/specs/feed.md` |
| The post composer (dock "+"): text, media, ALT, crop, GIFs, thread, labels, language, who can interact, drafts | `docs/specs/composer.md` |
| Explore, Feeds tab, Trends, Search (history, suggestions, results), feed details drawer | `docs/specs/explore-feeds.md` |
| Any drawer (contract, adding one), Share, Comments, Report, Library, the hashtag menu | `docs/specs/drawers.md` |
| Settings, account preferences, moderation | `docs/specs/settings.md` |
| Back button, side swipes, dock, top buttons, the notifications panel and tapping a notification | `docs/specs/navigation.md` |
| Big screens (tablet, notebook, PC): the fixed menu, panels, `desk:` classes. **Any change to a page must look right there too** | `docs/specs/desktop.md` |
| The phone's notifications with the app closed (`alerts.html`, `android/.../Alerts*.java`) | `docs/specs/navigation.md`, *Alerts on the phone* |
| Anything that writes, reads something of mine or shows my account (**every new action**: what it does without an account) | `docs/specs/signed-out.md` |
| Anything that asks Bluesky for data in a new way (addresses, limits, dates, visibility) | `docs/specs/bluesky-platform.md` |
| Logo, favicon, app icons | `docs/specs/app-icons.md` |
| Visual mockups: the final design of 1.0 / the design rounds before it | `docs/design/<area>/` / `docs/history/design/<area>/` |

Several areas often meet (e.g. a new drawer opened from the profile = `drawers.md` + `navigation.md` + `profile.md`): read each one involved.

## Rules that apply everywhere

- **A new drawer** follows the 5 steps in `docs/specs/drawers.md` (*Adding a new drawer*): store flag, `isAnyDrawerOpen`, `GlobalModals`, back history, `closeOverlays` — or back skips it / it stays on top.
- **Back history** only through `src/services/backNavigation.ts` / `src/hooks/useBackState.ts`; never `history.pushState`/`history.back` elsewhere (`docs/specs/navigation.md`).
- **A new page or drawer with a place of its own** gets its address in `src/utils/address.ts` and App's `read` / `openAddress` (`docs/specs/navigation.md`, *Addresses*).
- **Top controls** (menu, bell, back buttons) use `OUT_OF_FOCUS_CLASS` while something is open; never move the menu or bell (`docs/specs/navigation.md`, *Top controls layer*). Respect the z-index stack below.
- **The phone's bars** (Android app): pages go up behind the status bar and a post starts under it (`.post-stage`): a header adds `var(--sat)` at its top; a bottom bar or a drawer's end adds `var(--sab)`, a height in `100dvh` takes away `var(--sat)` (`docs/specs/navigation.md`, *The phone's bars*); both are 0 on the web.
- **Feed:** keep the ±2 virtual rendering and stable `FeedItem` props (`docs/specs/feed.md`).
- **The app works without an account** (2027-01-02): a new action starts with `requireAccount(…)` (`src/services/signIn.ts`), a new call must work without one or not be made (`docs/specs/signed-out.md`).
- **A failed API call throws**, never returns empty (*Adding a new API call* below).
- **Only real data**: the owner wants nothing invented or faked in the app.
- **Show mockups before design changes**; text inside the app is in English.
- **Prop names** (2026-12-19): a callback prop is always `onX` (`onClose`, `onUserClick`, `onTagClick`, `onHandleClick`, `onFeedInfo`; a changed value `onXChange`), never `handleX` / `setX` (those are the names of the functions inside a component); open flags are `isOpen`; a store setter is read from `useStoreSetters()`, not passed down.

## Setup

Requirements: Node.js 22+ (`@atproto/api` needs it; developed on Node 24 / npm 11, Cloudflare builds with 22). Android builds additionally need JDK 21 + Android SDK (`ANDROID_HOME`, or `android/local.properties` with `sdk.dir=`).

```bash
npm install                 # also runs `prepare` → installs husky git hooks
```

No environment variable is needed. Optional ones: `VITE_KLIPY_API_KEY`, `VITE_APP_HOST` (`src/services/env.ts`; the second only for an APK) and `ANALYZE`; put them in `.env.local` (git-ignored).

Never copy `node_modules/` between machines/OSes — `esbuild`, `rollup` and `sharp` ship native binaries; always reinstall.

## Commands

```bash
npm run dev            # Start dev server at http://localhost:3000 (strictPort, host 0.0.0.0)
npm run build          # Production build → dist/
npm run preview        # Preview production build locally (port 4173)
npm run build:android  # vite build + npx cap sync android
npm run analyze        # Bundle treemap → dist/stats.html (POSIX env syntax: works on Linux/macOS/Git Bash, not cmd/PowerShell)
npx tsc --noEmit       # Type check
npm run test:unit      # Unit tests (Vitest, tests/unit/*.unit.ts, < 1 s; also run by the pre-commit hook)
npm run knip           # Unused files, exports and dependencies (tests/knip.json); keep it clean
npm run perf           # Memory/size measurement with budgets (tests/perf.spec.ts → tests/results/perf.json)
npm run speed          # What each gesture costs with a slow processor (tests/speed.spec.ts); PROFILE=1 says in which functions
npm test -- swipe --project=mobile   # Some Playwright specs only (any Playwright arguments after --)
npm run test:ui        # Playwright: screenshots of the main screens + behaviour tests (~30 min in the cloud, ~12 with PW_WORKERS=3)
npm run test:ui:update # Re-approve screenshots — ONLY after reviewing an intentional UI change
```

**Everything for testing lives in `tests/`** (2026-12-19): the specs, `mockBluesky.ts`, unit tests, fixtures, screenshots and the three configs (`tests/playwright.config.ts`, `tests/vitest.config.ts`, `tests/knip.json`). A bare `npx playwright test` from the root no longer finds the config: use `npm test -- …` or `npx playwright test --config tests/playwright.config.ts …`. Playwright's output goes to `tests/results` and `tests/report` (`npx playwright show-report tests/report`). What `main` will not have: `docs/plans/main-branch.md`.

**Online (HTTPS):** Cloudflare "Workers & Pages" builds the `testing` branch on every push (`npm run build`, then `npx wrangler deploy`, configured by `wrangler.jsonc`, which serves `dist/`). Without `wrangler.jsonc` in a branch, wrangler tries to auto-configure the Vite project and fails.

**A new file the app imports must be in git** (2027-01-01: `.gitignore` left out a `.pem`, everything passed here and Cloudflare's build failed): after adding one, `git status --short --ignored` must not list it; if in doubt, build a fresh clone. After each push, check that the online build passed: `gh api repos/{owner}/{repo}/commits/<sha>/check-runs` (*Workers Builds*, under a minute).

Verification = `npx tsc --noEmit` + `npm run test:unit` + `npm run test:ui` (it builds first) + a manual check in the browser. No linter is configured.

`npm run test:ui` uses port 4317 and a fake Bluesky backend (`tests/mockBluesky.ts`): no real account is involved. Browser: the installed Chrome on Windows/macOS, Chromium on Linux/cloud (`/opt/pw-browsers/chromium` when present). Run it before and after every change; failures are shown with `npx playwright show-report tests/report`. **Never update screenshots or raise `maxDiffPixels` just to get a pass.** Screenshots are kept **for Linux only** (`tests/__screenshots__/linux/`, decided 2026-12-03): fonts render differently on Windows, so `visual.spec.ts` is skipped there and only the behaviour specs run. Create/update screenshots in a cloud session, after reviewing the diff. The app's fonts are inside it (`public/fonts/fonts.css`, `tests/fonts.spec.ts`). Not covered: animations, video playback, open chats, populated lists.

### Git hooks

`.husky/pre-commit` runs `tsc --noEmit` (whole project) and the unit tests. **Any type error or failing unit test blocks commits** — keep both at zero.

## Known issues

- Branch `testing` on GitHub; `main` is the stable branch.
- `npx tsc --noEmit` → 0 errors (TypeScript 7, the native compiler: ~1.5 s); `npm run build` passes (Vite 8 / Rolldown, under 1 s).
- `@types/react` / `@types/react-dom` are installed since 2026-12-14 (phase 6). `tsconfig.json` has `"noUnusedLocals"` / `"noUnusedParameters"` since 2026-12-23 (an unused name is an error; one kept on purpose starts with `_`) and `"strict": true` since 2026-12-19 (round 1.1 phase D): new code must pass it (the pre-commit hook checks). `src/services/` has real types since 2026-12-19 (Bluesky's own `@atproto/api` types, or a short local type saying what the code reads, e.g. `RawPost` / `RawProfile` in `mappers.ts`); `src/hooks/` and `src/store/` since 2026-12-19 too (a feed is `Feed` in `src/types.ts`, a list `LibraryList`, the app's settings `AppSettings` in `src/store/useAppStore.tsx`); components, utils, `src/types.ts` and `src/index.tsx` since 2026-12-19 as well (an icon is `IconType`, a name `IconName`, both in `src/constants.tsx`; a thrown error is read as `ErrorLike` from `src/types.ts`). Only 2 `any` are left on purpose (`src/services/backNavigation.ts` registry, `useStableActions` in `src/store/appContext.tsx`): new code uses real types. A `useRef<T>(null)` is a `RefObject<T | null>`: hooks that take a ref accept that type.
- **Icons:** lucide-react 1.x redrew some icons; the 0.555 drawings are kept in `src/components/icons/legacyLucide.ts` (no UI change). A new icon: import it from `lucide-react` in `src/constants.tsx`.
- `EMOJI_TAGS` (`src/components/drawers/emojiData.ts`, the emoji drawer's data, moved out of `EmojiDrawer.tsx` 2026-12-19) must have unique keys (duplicates silently drop tags — the last one wins). Edit `emojiData.ts` directly.
- "Save post" really saves since 2026-12-08 (Bluesky's own bookmarks, see *Library drawer*). Block user, mute user and mute thread really work since 2026-12-04 (Task 75); Mute words and Hide Post since 2026-12-03.
- **A new version published while the app is open** (owner 2026-12-17, "Failed to fetch dynamically imported module"): the lazy parts (`React.lazy` tabs) of the old version are gone from Cloudflare, which answers with `index.html` instead. `src/utils/newVersion.ts` reloads the page once by itself (`vite:preloadError` in `src/index.tsx` + `ErrorBoundary`); a second failure within 20 s shows the error screen, so it never loops. `public/sw.js` never caches an HTML answer for a file. `tests/newversion.spec.ts`. **Never with the connection lost** (owner 2027-01-01: reloading then left an empty black page with no way out): it reloads only once the server answers, and every lazy part goes through `loadPart` (`src/utils/newVersion.ts`), which waits for the connection and asks again; a new `React.lazy` must use it (or `desktopPart` / `lazyOnOpen`). With no connection `public/sw.js` gives the kept page only if all its parts are kept too, else `offline.html`, which comes back by itself. Since 2026-12-21 `public/sw.js` serves its kept copy first only for `/assets/` (names with a hash); every other file (`fonts/fonts.css`, icons, manifest) is asked from the server first and the kept copy is only for offline use — before, an old `fonts.css` stayed until the app's data was deleted (`tests/serviceworker.spec.ts`).
- `@atproto/api` 0.34 (2026-12-14) and `@atproto/oauth-client-browser` 0.6: need **Node 22+**; after pulling run `npm install`. `npm audit` lists zod 3 inside them (TASKS 2.6).

## Working on this project

The owner writes in Spanish: answer in Spanish, in plain language (they are not a developer).

- **Tests per change, full suite periodically** (owner's decision 2026-12-03). After each change run `npx tsc --noEmit` + only the related spec(s) and screenshots, e.g. `npm test -- swipe --project=mobile` or `npm test -- visual -g "settings" --project=mobile`. Run the full `npm run test:ui` **only when the owner confirms it** (owner 2026-12-09: it takes long and uses a lot of the usage limit); suggest it every several changes and before anything goes to `main`, but ask first. (The modernization plan's exception, a full run after each phase without asking, ended with the plan: `docs/history/modernization-1.0.md`, finished 2026-12-19.) Their PC is slow (full suite 11–20 min there); in the cloud the whole `test:ui` takes ~30 min, or ~12 min with `PW_WORKERS=3` (rerun a failed timing test alone).
- **They care most about the UI not breaking.** Check the related screenshots/tests before and after; never update screenshots without reviewing the diff.
- **Git:** work and push on `testing` only; `main` only when the owner asks. To update `main`: `bash scripts/update-main.sh --push` (owner 2026-12-23: `main` is `testing` minus the files and folders listed in that script, never with code changes of its own; without `--push` it only shows what it would do). **Never lose work:** in a cloud session, commit and push to `testing` after each finished, verified change without asking (the container is deleted after inactivity) and tell the owner to `git pull origin testing`. End every finished task with one short line confirming it, e.g. "✅ Subido a `testing` (commit `abc1234`)" — the owner wants that confirmation every time. In a local session, remind them to push before leaving.
- **Two ways of working** (decided 2026-12-03):
  - *Local (Remote Control session on their PC):* git, `npm install`, `npm run dev`. They test on their phone at `http://<PC IP>:3000`. A dev server started by Claude stops after 2 hours: say so, and give them `npm run dev` to run themselves.
  - *Cloud session (Anthropic servers):* code changes and tests, then push to `testing`; the owner runs `git pull origin testing` (+ `npm install` if dependencies changed) on the PC to try it. Don't work in both places at once.
- **Tests in the cloud work** (Task 81, 2026-12-03): Chromium + the `linux` screenshot set; full suite ~30 min, ~12 min with `PW_WORKERS=3`. On Linux the header's "Following" label is drawn in one of two ways at random (~0.5 px), so it is masked in the 4 feed screenshots only (`linuxMask` in `tests/visual.spec.ts`); a mask paints over covered elements too, so never apply it to other screens.
- **Coming back to the app in development:** a phone drops Vite's live connection in the background, and Vite then reloads the page; `src/index.tsx` skips that reload when the disconnect happens while hidden or within 5 s of showing again (that page stops getting live updates: reload by hand for new code). Restarting the dev server while the page is on screen still reloads it.
- **Service worker in development:** `public/sw.js` is also active with `npm run dev` and can serve old code. To test changes in a browser: DevTools → Application → Service workers → *Bypass for network*, then `Ctrl+Shift+R` (Task 80).

## Pending work

Everything still to do lives in `TASKS.md`, by category and most important first (read its handoff first). Done tasks and old session notes: `docs/history/tasks-archive.md`.

### Android (Capacitor)

The APK is built on GitHub (no Android Studio needed): GitHub → Actions → *Android APK* → *Run workflow*, then download `SkyReels-apk` from the run's Artifacts (`.github/workflows/android-apk.yml`). Its signature is always the same once the secret `ANDROID_KEY` exists (`scripts/make-android-key.sh`, `DOCUMENTATION.md`); never commit that key. By hand:

```bash
npm run build
npx cap sync android   # Sync web assets to Android project
# Then open android/ in Android Studio
```

For live reload during Android development, uncomment the `server.url` block in `capacitor.config.ts` and set your machine's local IP.

## Architecture

SkyReels is a TikTok/Reels-style Bluesky (AT Protocol) client — a PWA with optional Android packaging via Capacitor.

**Tech stack**: React 19, TypeScript, Vite, TanStack Query, React Router (HashRouter), Capacitor for native Android.

**Tailwind v4** is compiled at build time by `@tailwindcss/vite` from `src/index.css` (theme, keyframes and the app-wide CSS; no `tailwind.config.js`, no CDN). Classes keep **Tailwind v3's meaning** (the app was designed with v3): `src/index.css` uses v3's palette and scales, and `scripts/tailwind-v3-compat.ts` (a PostCSS step in `vite.config.ts`) turns v4's translate/scale/rotate, `space-*`/`divide-*`, transitions and drop-shadows back into v3's CSS (checked class by class against v3 and with every screenshot, 2026-12-14). When two classes on one element set the same thing, keep only one (their order in the CSS is not guaranteed). Classes that did nothing in v3 but exist in v4 (`translate-z-0`, `backface-hidden`, `duration-400`) were removed.

### Provider nesting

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
| `src/App.tsx` | Root component (~640 lines): the four pages side by side, header, dock, side menu / notifications panel, `isAnyDrawerOpen` (OR of all drawer flags), `closeOverlays`, the actions and data it shares through `src/store/appContext.tsx`. Its parts live in their own files (split 2026-12-19, no change in behaviour): the Home feed's state `src/hooks/useHomeFeed.ts` and its posts `src/components/feed/HomeFeed.tsx`; the feed pill `src/components/feed/HomeFeedSelector.tsx`; back history `src/hooks/useAppBackHistory.ts` (App's state) + `src/hooks/useDrawerBackHistory.ts` (store drawers); Escape `src/hooks/useEscapeKey.ts`; sideways swipes `src/hooks/usePageSwipes.ts`; same-page dock taps `src/hooks/useDockSameTap.ts`; opening a post from a notification / Replies `src/hooks/usePostOpeners.ts`; saved posts `src/hooks/useBookmarks.ts`; Followers / Following drawer `src/hooks/useFollowsDrawer.ts`; app-only settings `src/hooks/useUpdateSetting.ts`. |
| `src/components/feed/FeedItem.tsx` | One post filling the screen (~650 lines): its middle (video, photo, carousel, text card), full screen, a thread's slide. Its parts (split 2026-12-19): `src/components/feed/` (`PostInfo`, `PostOverlays`, `VideoTimeBar`, `RepostConfirm`, `SocialPill`, `PhotoFrame`, `FullBox`, `postLayout`, `photoMemory`) and the hooks `usePostEngagement`, `usePostPress`, `useThreadSwipe`, `useVideoScrub` (list in `docs/specs/feed.md`). |
| `src/store/useAppStore.tsx` | React Context — all drawer/modal flags, context objects (selected post, viewing user, etc.), playback state (`isPaused`, `isUserPaused`, `isScrubbing`, `isGlobalMuted`, `isFocusLocked`), and `settings` (default: `{ hideTextOnly: true }`). Four contexts since 2026-12-19 (round 1.1 phase C): `useStoreSetters()` (only the setters, never draws again), `useUIState()` (drawers, menus, what they show, the chat), `usePlayback()` (sound, pause, full screen, focus lock, scrubbing), `useAccountState()` (settings, accounts); `useAppStore()` still returns everything but draws again on any change — use the narrow hooks in components drawn many times (a post, a row). |
| `src/services/atp.ts` | The shared `agent`: one `Agent` (`BskyAgent` is deprecated) over `AccountSession`, which holds the signed-in account's session — an app-password `CredentialSession` (renewed tokens are stored as they change) or a Sign in with Bluesky one (`src/services/oauth.ts`). `agent.did` is the signed-in account; `signedInUser()` stands in while its profile loads. All AT Proto API calls. Multi-account sessions in `localStorage`: `SKYREELS_SESSIONS` (array) + `SKYREELS_ACTIVE_DID`. Old single-session key auto-migrates. |
| `src/services/mappers.ts` | Pure transformers: AT Proto → `Post`/`User`/`Comment`. `aspectRatio` is extracted here so the UI can pre-size containers before media loads (zero layout shift). |
| `src/services/capacitor.ts` | Native bridge wrappers (StatusBar, SplashScreen, Haptics, back button). All functions are safe no-ops in a browser. `onHardwareBack` handler returning `false` closes the app. |
| `src/services/backNavigation.ts` + `src/hooks/useBackState.ts` | Back history: one browser history entry per step (see *Back navigation*). `src/components/app/ExitHint.tsx` shows "Press back again to exit". |
| `src/utils/desktop.ts` + `src/hooks/useDesktopFrame.ts` + `src/components/desktop/` | Big screens (≥ 768 × 560 px): `useDesktop()`, the frame (menu, right panel), the post's stage. The same condition as the `desk:` variant in `src/index.css`. |
| `src/hooks/useSwipePager.ts` | Touch swipes between posts in the three vertical feeds (see *Swiping between posts*). |
| `src/hooks/useTabSwipe.ts` | Horizontal touch swipes between the menu, tabs and Search sections (see *Swiping between posts*). |
| `src/hooks/useQueries.ts` | All TanStack Query hooks + centralized `queryKeys` factory. Likes, reposts and follows are in `src/hooks/useMarks.ts` (`docs/specs/feed.md`). `updatePostInCache` walks all infinite caches to update posts in-place. |
| `src/hooks/useVideoPlayback.ts` | HLS lifecycle (via `hls.js`). **Two separate effects**: (1) HLS init on `videoUrl`/mount change; (2) play/pause on `isActive`/`isPaused`/`isScrubbing` change. This split prevents HLS re-init on every play/pause toggle. |
| `src/hooks/useAppInitialization.ts` | Session resume, old-format migration, multi-account profile loading. `switchAccount` reloads the page to flush the query cache. |
| `src/hooks/useGestures.ts` + `src/components/shared/RefreshIndicator.tsx` | Pull to refresh, the same on every screen (Home, Explore/Feeds/Trends, search results, Profile, Messages, Notifications): logarithmic resistance `Math.pow(diff, 0.85)`, 70 px threshold. Starts when the list is at its top and the finger goes down, also mid-gesture (scroll back up, keep going); sideways swipes are ignored. Spread `pullHandlers` on the scroller, move the content with `pullContentStyle` (or `pullTransform(rest)` + `pullTransitionCss`: CSS variables, the pull is not React state) **and spread `pullTarget` on that same element** (the variables are written only there and on the indicator, never on `<html>`: that restyled the whole app on every finger move), and put one `RefreshIndicator pull={pull}` next to it, above the content and below any header (`top`, `pillFrom`; its pieces only slide, `transform`; rounds 2 and 3 in `docs/specs/navigation.md`). Look: design "P1" (owner 2026-12-05, `docs/history/design/pull-refresh/`): a dotted gap whose edges get 24 px round corners as you pull — dotted `Corner` pieces cover the corners of the content below and of the header above, so no screen needs its own rounding. Covered by `tests/pullrefresh.spec.ts`. |
| `tests/` | Playwright tests with a fake Bluesky (`mockBluesky.ts`): `visual` (screenshots), `back`, `comments`, `composer`, `desktop` (big screens), `desktopmedia` (their volume, time bar picture, magnifier, small video, tiles), `desktopbrowser` (address, tab title, palette, dropped photos, two columns), `address` (every place's address in the bar, and opening it), `sidebars` (pages as columns on big screens), `sheets` (their drawers in the middle of the window), `dock`, `docktap`, `drawerdrag`, `explore`, `feedfeedback`, `feeds`, `layers`, `library`, `messages`, `moderation`, `notifications`, `notifkinds` (every kind of notification), `profile`, `profilecard` (the box at the bottom of the card), `identity` (the Network identity drawer), `verification` (who has the blue tick), `handleserver` (name and server in the username pill), `profilemenu`, `profilestatus`, `pullrefresh`, `replies`, `report`, `resume`, `search`, `session`, `settings`, `share`, `socialpill` (the pill under a post's text), `views` (views on my own posts), `aimarks` (the "AI" tag and "Check for AI", with really signed files), `swipe`, `tabswipe`, `threads` (a thread by one author as a carousel), `trends`, `quotes`, `textposts` (text-only posts), `mentions` (an @mention opens the account), `autoplay`, `groups` (group chats), `galleries` (posts of up to 10 pictures), `gifloop` (GIFs keep looping), `hashtag` (the menu of a #hashtag), `preload`, `fonts` (fonts come from the app), `phonelook` (drawers' glass, covers and borders on phones), `newversion` (reload into a new version), `serviceworker` (files with a fixed name come new after an update), `settingsaccount` (the account pages); `androidstart` (the Android app's splash goes away), `phonealerts` (the phone's notifications, also with the app closed), `androidbars` (nothing under the phone's status and navigation bars), `resting` (pages not on screen cost nothing), `thumbnails` (how a grid's pictures load, and that lists have none of it), `smoothdesk` (big screens: drawers stay in the middle, Discover's tabs slide without gaps), `followingback` (going back to Following is never black), `signedout` (the app without an account), `accountoff` (my account deactivated or suspended elsewhere), `buttonnames` (big screens: an icon button's name and key), `marks` (likes, reposts and follows that fail or are tapped twice), `tabinside` (Tab stays in the open drawer), `topbuttons` (the round buttons at the top look the same), `perf` (weight and memory, `npm run perf`), `sheetgrip` (the line at the top of every drawer), `speed` (work per gesture, `npm run speed`). `tests/fixtures/` holds two tiny test videos (42 s and 3 min 24 s, made with ffmpeg). `tests/unit/` holds the Vitest unit tests (`npm run test:unit`). The fake server keeps the preferences/settings the app writes (`mockBluesky(page)` returns `{ state }`: `preferences`, `notificationPreferences`, `declaration`, `writes`). |
| `src/hooks/useKeyboardInset.ts` + `src/hooks/useKeyboardFrame.ts` | The on-screen keyboard, via `visualViewport`. `useKeyboardInset` lifts a sheet above it (composer, Share); `useKeyboardFrame` shrinks the whole app to the visible part while a chat is open, so the chat's header stays in sight (`docs/specs/messages.md`). |
| `src/hooks/useImagePreload.ts` | Preloads cover images for the next N posts to prevent black flashes. |
| `src/types.ts` | Canonical types: `User`, `Post`, `Comment`, `Notification`, `Conversation`, `StoryGroup`. |
| `src/constants.tsx` | The `Icons` the app uses, imported by name from lucide-react (an `import *` would ship all of them); the ones lucide 1.x redrew come from `src/components/icons/legacyLucide.ts`. Also the `linkifyText` re-export. No sample data (removed 2026-12-14). |
| `src/utils/richtext.tsx` | `linkifyText(text, onHandleClick?, facets?, onTagClick?)` — facet-aware (byte offsets via TextEncoder) or regex fallback. |

### State management pattern

- **Server state**: TanStack Query (`staleTime` 5 min, `gcTime` 24 h, `retry: 1`, no `refetchOnWindowFocus`). Persisted to IndexedDB via `idb-keyval`, **one saved cache per account** (`skyreels_query_cache:<did>`, `src/utils/queryCache.ts`, owner 2026-12-17: with two accounts one saw the other's feeds). Whenever the app ends up acting as another account (switch, adding one, back from Sign in with Bluesky) the page loads again (`reloadForAccount`); the shared cache of before and signed-out accounts' caches are deleted at start.
- **Kept on the device, per account** (owner 2026-12-17: "todo separado por cuenta"): History, drafts, recent emojis and post languages, Explore/Feeds topics, the search view, device settings, hide text-only, where the feed was — through `src/utils/accountStorage.ts` (`<name>:<did>`; an old shared value is taken over by the first account that reads it). New stored data that belongs to a person goes through it too. Device-wide on purpose: sessions, device/session ids, share apps, location, the first-swipe hint.
- **Global UI state**: `src/store/useAppStore.tsx` (four contexts; read only the part you need, see *Key files*). What App owns is shared through `src/store/appContext.tsx`: `useAppActions()` (open a profile, a tag, a post, a menu… — stable functions, safe in memoized components) and `useAppData()` (saved feeds, the feed / list being looked at, the Followers drawer). `GlobalModals` takes no props.
- **Local component state**: `useState` inside components.

### Routing

The app moves between pages by itself, not with routes: what the browser's bar says is written and read by `src/utils/address.ts` + `src/hooks/useAddress.ts` (`docs/specs/navigation.md`, *Addresses*). `HashRouter` only wraps the app.

### Authentication / Multi-account

```
localStorage
├── SKYREELS_SESSIONS     → [{ did, accessJwt, refreshJwt, handle, ... }, ...]
└── SKYREELS_ACTIVE_DID   → "did:plc:abc123..."
```

Switching accounts calls `switchAccount(did)` → re-auths the agent → `location.reload()` to flush all cached queries cleanly. Adding an account (app password) reloads too (`handleLoginSuccess`); before 2026-12-17 it didn't, and the previous account's feeds stayed on screen as the new one's.

With no account the same `agent` reads Bluesky's public API (`publicSession`, `isSignedOut()`, `docs/specs/signed-out.md`): no login wall.

Two ways to sign in (2026-12-14): the app password (`loginToBluesky`, a `CredentialSession`) and **Sign in with Bluesky** (OAuth, `src/services/oauth.ts`, the butterfly beside Sign In — option C in `docs/history/design/login/`). Both sit behind the one shared `agent` (`Agent` over `AccountSession` in `src/services/atp.ts`; `agent.did` is the signed-in account). OAuth accounts are stored as `{ did, handle, oauth: true }`; their tokens live in the OAuth library's IndexedDB. The button shows only on `https://` or `http://127.0.0.1` (not `localhost` or a LAN address) and, since 2026-12-29, in the Android app: Bluesky's page opens in the phone's browser and comes back through the publishing host backwards (`com.example.app:/oauth`, an intent filter). The APK is told that host when it is built (`VITE_APP_HOST`, worked out and checked in `.github/workflows/android-apk.yml`; the repository variable `APP_HOST` replaces it); without it the button is hidden. On Cloudflare, `worker/index.ts` serves `/oauth-client-metadata.json` and `/oauth-client-metadata-android.json` (built from `src/services/oauthMetadata.ts`).

### Path alias

`@` resolves to `src/` (`vite.config.ts` + `tsconfig.json`, and `tests/vitest.config.ts`). Use `@/components/feed/Foo` for cross-directory imports.

### Folder layout (2026-12-19)

```
index.html, package.json, vite.config.ts, tsconfig.json, capacitor.config.ts, wrangler.jsonc
src/            the app: App.tsx, index.tsx, index.css, types.ts, constants.tsx, config.ts
  components/   desktop/ (big screens only: the menu, the post's frame) · app/ (dock, header, side menu, login, GlobalModals) · feed/ (a post, Home) · comments/ · composer/
                profile/ · messages/ · notifications/ · search/ (Search, Explore, Trends) · feeds/ (feed and list
                details, Manage feeds) · settings/ · drawers/ (Share, Report, Library, Emoji) · shared/ (small
                pieces used in many places) · icons/
  hooks/ · services/ · store/ · utils/
public/         served as is (icons, fonts, manifest, service worker)
worker/         Cloudflare's worker (Sign in with Bluesky metadata, which domains a server gives)
scripts/        build steps (tailwind-v3-compat.ts, trim-lexicons.ts) and the icon generator
android/        the Android app (Capacitor)
tests/          everything for testing (testing branch only)
docs/           specs/ · design/ · plans/, history/, demo/ (testing only: scripts/update-main.sh)
```

A new component goes in the folder of the part of the app it belongs to; one used by several parts goes in `shared/`.

---

### Adding a new API call

A failed call must throw, never return an empty result: TanStack Query caches (and persists) whatever is returned, so `[]` on error becomes "the user has nothing" until a later refetch (this hid the saved feeds, see `getSavedFeeds`).

1. Add the function to `src/services/atp.ts`
2. Add a mapper in `src/services/mappers.ts` if a new type is needed
3. Add a `useXxxQuery` / `useXxxMutation` hook in `src/hooks/useQueries.ts`

---

## CSS Conventions

| Pattern | Classes |
|---|---|
| Dark base | `bg-black text-white` |
| Glassmorphism | `backdrop-blur-xl bg-white/5 border border-white/10` |
| Easing | `cubic-bezier(0.32, 0.72, 0, 1)` |
| Native feel | `-webkit-touch-callout: none`, `user-select: none`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent` |
| Safe area | `viewport-fit=cover` + `env(safe-area-inset-*)` |
| Width | Full width on phones; from 768 px a drawer keeps a 448 px column: `md:max-w-md`, never plain `max-w-md` (owner 2026-12-10: phones wider than 448 px showed black side bars). The app itself fills big screens since 2026-12-25 (`desk:` classes, `docs/specs/desktop.md`) |

### Z-index stack

| Level | Usage |
|---|---|
| `z-10–20` | Feed container, page layers |
| `z-50` | Tab headers, feed selector |
| `z-[60]` | Dropdowns |
| `z-[66]` | `AppDock` — above the feed and quoted post viewer (`z-[60]`), **below every menu and drawer**. New menus/drawers need `z-[70]` or more (`tests/dock.spec.ts`) |
| `z-[68]` | `MainHeader` bar (menu + notifications buttons) — same rule as the dock: below every menu and drawer (`tests/layers.spec.ts`) |
| `z-[70]` | Side menu, notifications panel |
| `z-[150]`–`z-[950]` | Drawers and modals |
| `z-[200]` | Add-account login overlay |
| `z-[250]` | Initial login overlay |
| `z-[500]` | Focus lock exit button |
| `z-[9999]` | `MainHeader` close button only: the X of the open side menu / notifications panel, while nothing else is open on top |

---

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
