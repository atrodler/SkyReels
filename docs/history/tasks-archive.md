# SkyReels — Full Improvement Task List

> **Archive (2026-12-09).** The old task list, kept as it was for reference: done tasks, session notes 1–9. The current list is `TASKS.md` at the project root.

> **How to use this file**: Paste it back into any new Claude session to restore the full task list.
> Status legend: `[ ]` pending · `[x]` done · `[~]` in progress · `[!]` blocked
> Difficulty: tasks marked **[DIFFICULT]** require significant architectural work or large rewrites.

---

## 📋 SESSION HANDOFF NOTES — read this first if you are a new session

**Last session: Claude Code (cloud session) · 2026-12-06 → 2026-12-08 · Session 9**

### Session 9 (cloud) — 2026-12-06 → 2026-12-08
Every redesign below went through rounds of mockups first (`docs/history/design/<area>/options-*.png`); details in CLAUDE.md under each area's section.
- **Navigation:** sideways swipes change only the tabs of the page on screen; pages change only with the dock (the pager is `overflow-x-hidden`). Tapping the dock icon of the page on screen goes up one level inside it, then top → refresh → first tab. Back stays inside the page on screen. **Chrome on Android:** a `CloseWatcher` answers the phone's back, so Chrome no longer plays its page-change animation.
- **Share drawer** (finished): post-menu look (S2), See more (M1), sub views in the same sheet, above the keyboard. **App icon suite.**
- **Notifications:** the photo opens the person's card; likes/replies open the thread at the reply's level.
- **Double tap to like** no longer pauses the video for a moment.
- **Explore V3:** photos/videos from hand-picked community feeds per topic (19 topics, Mix), E6 mosaic, topic bar above the dock, topics list (pin / Mix / reorder), glow behind the header, loads by itself on the first visit.
- **Feeds tab:** topic island above the dock + topic grid; Popular sorted by subscribers; tapping a feed opens it on Home.
- **Feed details drawer** (H2): like, facts, the full rules as a flow (sources → includes → excludes → order) with views for words, lists and explanations; Save / Pin / Share / Report.
- **Messages:** chat look (fixed blue/violet glow, gradient bubbles), single emoji big, smaller list text; the dock's red dot and the menu badge count only real unread messages (never requests).
- **Trends:** only real numbers (live actions/s, 24 h chart from Jetstream, servers/accounts from the relay) + richer trend rows.
- **Dock icons** (S1): thin when inactive, solid when active.
- **Profile:** compact header (name and handle pill take turns), real bio only, pinned post first (fixed: pinning used to overwrite the avatar), Followers / Following drawers, sliding tab pill (tabs are not back steps), lists and feeds open from a profile, Replies tab design B (the post answered above each reply).
- **Library drawer:** Saved = Bluesky's real bookmarks (**Task 76 done**), Likes, Lists (create, edit, add/remove people — **Task 74 done**), History (this device only), manage per tab, filters that search everything.
- **Comments drawer round 2** (arrow B): photos/video/GIF/link/quote in replies, media viewer, new button order, "Author" tag, muted/hidden replies folded, a reply menu where every option works (mute conversation, hide for me / for everyone, pin, quote settings, delete), replying with photos + ALT or a video. `tests/comments.spec.ts`.
- **Tests:** last full suite 2026-12-08: 276 passed, 2 skipped, 2 failed — the desktop comments screenshot (intended change, reviewed and updated) and `share.spec.ts` "See more" (passed when run again; looks flaky). The full suite now takes ~28 min in the cloud (280 tests), no longer ~8.5.
- **Not verified:** video replies (Bluesky's video service can't be faked in tests) — the owner should try one with a real account.

**Previous session: Claude Code (cloud session) · 2026-12-03 → 2026-12-05 · Session 8**

### Session 8 (cloud) — 2026-12-03 → 2026-12-05
- **Settings (Tasks 73/83/84):** every AT Protocol / Bluesky option is in Settings and really works (see CLAUDE.md → *Settings*); `@atproto/api` 0.18 → 0.32. Moderation via `moderatePost` with a content-warning cover.
- **Post menu redesign (R2, X3, S2)** with playback settings (speed, quality, repeat/next, fit, full screen) — CLAUDE.md → *Post menu*. **Task 75 done:** block user / mute thread write real records. **Task 77 done.**
- **Messages redesign (Task 85, all 4 stages)** + header (design H4 · A: centred inbox pill, "New message" next to the menu, search next to the bell; counts design B4: blue icon + glowing line, number in the active tab), swiping between the inboxes All → Unread → Requests, demo conversations, reliable list loading. `tests/messages.spec.ts`.
- **Pull to refresh look P1 (Task 86)** on every screen.
- **No more reload when coming back to the app** in `npm run dev` (Vite reloaded the page after the phone dropped its live connection; `index.tsx`). **Full screen no longer glitches:** the photo pan pauses instead of restarting, and the 1 px top edge is a black strip instead of `clip-path`.
- **Chat look S6 · Mono + background G3** (owner chose it after several rounds of mockups in `docs/history/design/chat-bg/`; rejected: soft blurred backgrounds F1–F6, minimal backgrounds M1–M6).
- **Report drawer (R1 compact)** for posts, replies, accounts and chat messages: Bluesky's categories + reasons, choice of moderation service, details (CLAUDE.md → *Report drawer*, `tests/report.spec.ts`). Fixes the old reports: the post menu sent no reason, a reply was sent without its cid, "Report account" only showed a toast.
- **Sideways swipes only change tabs of the page on screen (2026-12-06, owner's choice "option 2", like Instagram/X):** pages change with the dock; past the first/last tab the side menu / notifications open (on Home: right = menu, left = notifications). Before, Home → last profile tab took 11 swipes. `tests/tabswipe.spec.ts`.
- **Tapping the dock icon of the page on screen goes one level up inside that page** (2026-12-06): e.g. another account's profile → my profile → Posts; a search opened from Trends → Trends → Explore; a chat → its inbox → All. It used to return to the previous page. Then, per tap: back to the top → refresh the tab → the first tab → refresh (`utils/dockTap.ts`). `tests/docktap.spec.ts`. Still pending: a post opened from search *results* opens on the Profile page (`onPostClick` in `App.tsx`), not inside Explore.
- **Back stays inside the page on screen (2026-12-06):** changing page with the dock rebuilds the history (Home's steps + this page's steps), so back no longer replays the pages visited; Home, then the exit warning. In an open chat a sideways swipe opens the menu / notifications (the pager used to pan natively to Explore / Profile while swipes were off). Someone else's profile: the dock first scrolls it to the top. `tests/back.spec.ts`, `docktap.spec.ts`, `messages.spec.ts`.
- **Share drawer rebuilt and really working (2026-12-06):** after 6 rounds of mockups (`docs/history/design/share/`): DMs with the post embedded (or a profile's link) to several people, Copy link, Share to (web share links + recents + system menu), QR card in the post's colors with Download / Share image. CLAUDE.md → *Share drawer*, `tests/share.spec.ts`. New deps: `qrcode`, `@capacitor/share`, `@capacitor/filesystem` (`npx cap sync android` done).
- **Share drawer round 7 (2026-12-06):** Share to / QR / See more are views of the same sheet (slide sideways, height follows), the sheet rises above the keyboard, "See more" opens a long list to pick many, and people who can't get my messages are hidden. `tests/share.spec.ts` (8).
- Flaky seen 2026-12-06: `settings.spec.ts` "coming back from a settings page keeps the list where it was" failed 1 of 4 runs (scroll position 77 instead of 0); not related to the share drawer, to look into.
- **New app icon suite (2026-12-06):** gradient tile + outline cloud as the main logo (login page, favicon, PWA and Android icons), plus black / white / cloud-only variants (`components/AppLogo.tsx`, `scripts/make-icons.mjs`). Login screenshots updated after review (only the logo changed).
- Open question for the owner: what "+" in a chat should do (Bluesky DMs can't carry photos/videos; today it explains it).

**Previous session: Claude Code (cloud session) · 2026-12-03 · Session 7**

### Session 7 (cloud) — 2026-12-03
- From now on development happens mainly in a **cloud session**; the owner pulls `testing` on the PC to try changes. Push to `testing` after each verified change so nothing is lost.
- **Task 81 done:** `playwright.config.ts` uses Chromium on Linux (`/opt/pw-browsers/chromium` when present) and Chrome on Windows/macOS; a reviewed `linux/` screenshot set was added (same layout as Windows, only font smoothing differs, <1.3% of pixels). Then the owner chose to **keep Linux screenshots only**: the Windows set was removed and `visual.spec.ts` is skipped off Linux.
- **Top controls layer (owner's request):** menu/notifications buttons moved from `z-[9999]` to a `z-[68]` bar below every menu and drawer; the feed pill, the back buttons and the header buttons share `OUT_OF_FOCUS_CLASS` (`config.ts`) so they blur the same; only the X of the open side menu/notifications is drawn above (`MainHeader`, `isOtherDrawerOpen` in `App.tsx`, which now also counts the profile card and feed info). Fixed: buttons over an expanded comments drawer, menu button over the Notifications title, pill not blurred under comments, Task 79. New `tests/layers.spec.ts` (fails on the old code, checked); 5 screenshots updated after review (create post, comments, notifications).
- **Layout grid + full screen (owner's request):** top grid 12/40/8 px (see `CLAUDE.md` → *Top controls layer*): back buttons `left-[55px]` → `left-[60px]`; the profile's three-dots button moved from under the bell to its left (`aria-label="Profile options"`); paused video play/mute aligned under the menu (x=12, y=55/103, now with aria-labels). Entering/leaving full screen: the dock no longer animates its height (it resized the feed every frame) → with a 4× slower CPU, janky frames 11–15 → 3–6 and the like button/caption no longer move. Still one heavy frame (~200 ms at 4× CPU) at the start because the whole `App` re-renders (App, SearchTab, ProfileTab, SideMenu) — follow-up: memoize tabs / stable callbacks (related to Task 15).
- **Notifications + back gesture (bug):** the phone's back gesture over the notifications panel / side menu cancels the touch (touchcancel, no touchend) → the panel stayed "held" on screen with no X and the next back acted underneath. Fixed in `NotificationsTab`/`SideMenu` (reset drag on touchcancel and on close); 2 tests in `back.spec.ts`.
- **Horizontal navigation (owner's request):** before, a horizontal swipe on Home did nothing at all (the feed's `touch-action: none`). New `hooks/useTabSwipe.ts`: menu ← Home → Explore → Feeds → Trends → Messages → Profile, following the finger; Search sections now slide instead of fading. `tests/tabswipe.spec.ts` (5). Full suite 104/104. Not done: a gallery's photos keep the swipe even on the first/last photo; the side menu's buttons aren't blurred while it is dragged in. One flaky run seen once in `layers.spec.ts` ("back arrow" test, passed 5/5 on repeat).
- **Open chat header:** an open chat counted as a drawer (`isOtherDrawerOpen`), so menu/bell blurred and stayed blurred on other tabs. Removed; chat header now on the top grid (Back at x=60, styled like the menu button), no "New message" button. Test in `layers.spec.ts`.
- **Drawer opening animation:** all 16 drawers waited two frames (double rAF) before sliding; on a slow phone they appeared late and the first step jumped. New `hooks/useOpeningSlide.ts` (forced style recalc + start before paint). Verified with real screencast frames at 4× CPU. First opening of `ShareDrawer` still popped in because the Tailwind CDN had not generated `translate-y-full` yet → pre-generated in `index.html`. `drawer-context-menu` screenshot updated (same layout, text ~0.5 px different rasterization; reviewed).
- **Saved feeds missing on first load:** `getSavedFeeds` returned `[]` on any error (or before the session was ready), and that was cached (and persisted) as "no feeds". It now throws; `useSavedFeedsQuery` retries 5× with backoff. `tests/feeds.spec.ts` (first getPreferences / getFeedGenerators call fails → feeds still appear; fails on the old code). Other `atp.ts` functions still swallow errors the same way (e.g. lists, likes): worth the same fix later.
- **Profile tab swipes:** on Profile, swiping goes Posts → Replies → Media → Feeds → Lists, then the notifications panel follows the finger from the right (`panelMover('right')` in `App.tsx`). Profile tabs are now in the back history (`profileSubTab`). Tests in `tabswipe.spec.ts`; full suite 108/108.
- **Two-finger tap:** counted as a double tap (sent a like) and left the first finger's hold timer running (full screen stuck). `FeedItem` now tracks fingers; a multi-finger touch cancels tap, double tap and hold. Test in `swipe.spec.ts` (fails on old code).
- **Drawers: scroll then drag to close (owner's request):** before, most drawers only dragged if the touch started with the content at the top (or from the header), and some moved the drawer AND scrolled at once. New `hooks/useSheetDrag.ts` for 12 drawers: when the content reaches its top and the finger keeps going down, the drawer follows it in the same gesture; >100 px or a flick closes. Comments and the profile card got the same handoff in their own handlers. `ManageFeedsDrawer`/`LinksDrawer` moved the drawer by `dragOffset%` (px used as %: 50 px dragged = half the drawer) → fixed. `tests/drawerdrag.spec.ts` (4).
- **Pull to refresh everywhere (owner's request):** Home's indicator was hidden behind the feed (only the dots showed), Explore's was drawn inside the list, and Profile, Trends, Messages and Notifications had none. Now one hook (`useGestures`: mid-gesture start, sideways lock, touchcancel) + one `RefreshIndicator` on all of them, incl. any user's profile (toolbar stays, the rest moves). "Release to refresh" now matches the real 70 px threshold (was 60). `tests/pullrefresh.spec.ts` (7).
- **Profile = profile card's layout (owner's request):** new `components/ProfileSummary.tsx` shared by `UserCardModal` and `ProfileTab`. The full profile lost the name/handle carousel in the top bar (name appears only after scrolling), and stats/avatar now sit like in the card. Card → profile transition: no more morph; measured frame by frame, the swap moves nothing (<1 px antialiasing). Found on the way: the card had `saturate-150` (a filter on its own content, so its avatar looked more saturated than on the profile) → `backdrop-saturate-150`. `profile.png` screenshots updated after review. `tests/profile.spec.ts` (2). Not done: the card's fake top bar has no unread dot on the bell.
- Linux-only flake found and handled: the feed header's "Following" label renders ~0.5 px apart at random (layout measured identical in 12 runs; `--disable-font-subpixel-positioning` and a retry did not fix it) → masked in the 4 feed screenshots on Linux. Full suite 92/92 twice.

**Previous session: Claude Code (Remote Control on the owner's PC) · 2026-11-30 → 2026-12-03 · Session 6**

### Current state of the codebase
- Branch `testing` on GitHub (`atrodler/SkyReels`), commit `3c5cd88` + the documentation commit after it. `main` is the stable branch.
- `npx tsc --noEmit` → 0 errors. Last full `npm run test:ui`: **92/92 twice** in the cloud (2026-12-03). Testing policy: related specs per change, full suite every few changes.
- The owner tested on their phone: back navigation works "muy bien"; the faster swipe and the still long press were delivered but not yet confirmed by them.
- How to work with the owner (Spanish, plain language, tests per change, full suite on request, local vs cloud sessions): see `CLAUDE.md` → *Working on this project*.

### Changes made (2026-11-30 → 2026-12-03) — Session 6
1. **Playwright UI tests** (`playwright.config.ts`, `tests/`): fake Bluesky backend, 34 screenshots (17 screens × mobile/desktop) + behaviour specs. Uses the installed Chrome (`channel: 'chrome'`); one worker (parallel runs timed out on the owner's PC); transitions disabled and a 4 s profile timer frozen in tests to make screenshots stable. `npm run test:ui` / `test:ui:update`.
2. **Task 30 — accounts** (`services/atp.ts`): `persistSession` stores renewed tokens; `resumeSession` never falls back to another account; `switchAccount` verifies on a separate agent; `logout` reloads into the next account. 4 real bugs reproduced first (the worst: after a failed switch the UI showed Alice but requests went out as Bob). `tests/session.spec.ts`.
3. **Dock** (`components/AppDock.tsx`): `z-[900]` → `z-[66]`. It covered Settings in the side menu, the comment box, "Report post", Create Post options. `tests/dock.spec.ts`.
4. **Back navigation** (`services/backNavigation.ts`, `hooks/useBackState.ts`, `components/ExitHint.tsx`, registrations in `App.tsx` and in SearchTab, ActivityTab, CommentDrawer, CreatePostModal, ProfileTab, FeedItem): the app never added history entries, so back closed the page. Also fixed Android: chat closing left the conversation open, and back on the root did nothing. `tests/back.spec.ts`.
5. **Swipe between posts** (`hooks/useSwipePager.ts`, `config.ts` `FEED_SWIPE_*`): custom touch swipe in home/profile/search feeds; stable `FeedItem` callbacks; Focus auras and photo panning paused when not visible; photo fade 800 → 200 ms; profile placeholders `h-[100dvh]` → `h-full`; gallery axis lock. Measured with a 4× slower CPU: settle 155–158 ms → 76–84 ms. `tests/swipe.spec.ts`.
6. **Focus mode = still long press** (`components/FeedItem.tsx`, `config.ts`): hold 250 → 400 ms; moving > 10 px (`LONG_PRESS_MOVE_TOLERANCE_PX`) cancels it or ends it; `pointercancel` handled.
7. **PWA icons** resized to 192/512 px (they were all 640×640); `sw.js` `CACHE_NAME` → `skyreels-20261201`.
8. **Docs:** `README.md` rewritten (was the AI Studio template); `CLAUDE.md`, `DOCUMENTATION.md` and this file updated; removed references to `geminiService.ts` and `useVisibility.ts`, which don't exist.

### Findings not fixed yet (now Tasks 75–84)
- Block user / mute thread **report success but do nothing**; save post does nothing; mute words only shows a toast.
- Profile back arrow covered by the menu button; images are posted without alt text.
- The service worker serves old code during development.
- PWA can't be installed on the phone over `http://<IP>`: it needs HTTPS hosting (the owner has not decided yet).

### Changes made (2026-05-17) — Session 5 (CLAUDE.md + docs + SearchTab + back button)
1. `CLAUDE.md` — Expanded with full architecture docs: `FeedItem` decomposition section, `useVideoPlayback` two-effect pattern, `@` path alias, virtual rendering note, focus lock details, key design decisions table updated.
2. `DOCUMENTATION.md` (NEW) — Full project reference doc: tech stack, data models, service layer, state management, custom hooks, component catalog, Android build steps.
3. `components/SearchTab.tsx` — Trends overhaul: `fetchProtocolTrends` now fetches `limit: 25` with `viewer` param; merges `topics` + `suggested` arrays deduped; displays `displayName || topic`. Network stats simplified: removed localStorage history persistence; replaced with in-memory rolling 40-sample `sparklineData` (normalized 0–100). Sparkline label changed from "24h" to "Session".
4. `App.tsx` — Back button for `QuotedPostViewer` raised from `z-[50]` to `z-[65]` so menu/notification panels (z-[70]) correctly paint over it.
5. `App.tsx` — Back button blur condition changed from `isMenuOpen || isNotificationsOpen` to `isAnyDrawerOpen` — now blurs/fades consistently when any drawer (comments, share, settings, etc.) opens.

### Changes made (2026-05-16) — Session 4 (bug fixes + quote post layout)
1. `services/atp.ts` — `getTimeline` and `getAuthorFeed`: removed silent try/catch that returned `{ posts: [] }` on error → feed now throws so TanStack Query can retry and `hasNextPage` is never prematurely set to false.
2. `hooks/useQueries.ts` — `useTimelineQuery` accepts `enabled: boolean` param; `staleTime: 30_000`, `refetchOnMount: true`.
3. `App.tsx` — `lastForYouUriRef` added; `activeFeedKey` derived correctly; `useTimelineQuery` disabled when `FOR_YOU` + no URI; `feedScrollPositions` Map ref for per-feed position memory; IntersectionObserver stabilized with refs (no longer recreated on fetch state change); removed `key` prop from scroll container; `doSwitchFeed()` saves position synchronously in event handler; Following tab never overwrites `selectedFeedTitle`; `savedFeedsData` effect auto-sets first pinned URI on load; `hideTextOnly` filter fixed to not drop quote posts (`&& !post.quotedPost`).
4. `types.ts` — added `quoterHasOwnMedia?: boolean` to `Post` interface.
5. `services/mappers.ts` — video extraction fixed for `recordWithMedia#view` (checks `embed.media.$type === 'video#view'`); `quoterHasOwnMedia` flag set to `true` only for `recordWithMedia#view` shape; `imageAlts` extraction added.
6. `components/FeedItem.tsx` — quote post layout redesigned: Scenario A (quoting user adds text only, quoted post has media) → promoted media shown full-size + quoted author context bubble above quoting text; Scenario B (quoting user has own media) → own media full-size + quoted post miniature thumbnail card; Scenario C (text-only quote) → fallback small card. Scenario detection uses `activePost.quoterHasOwnMedia` from mapper (not inferred from post fields).

### Changes made (2026-05-14 to 2026-05-16) — Session 2
7. `App.tsx:647` — `isChatOpen` added to `isAnyDrawerOpen` (Task 24)
8. `services/atp.ts:17` — `getStoredSessions()` wrapped in try/catch; clears corrupt data instead of crashing (Task 46)
9. `components/ErrorBoundary.tsx` — new class component; wired as outermost wrapper in `index.tsx` (Task 26)
10. `ContextMenuDrawer.tsx` — 7 async handlers (mute, block, report, delete, pin, etc.) wrapped in try/catch with user-facing toast on failure (Task 31)
11. `ProfileContextMenu.tsx` — 4 async handlers wrapped in try/catch with feedback on failure (Task 31)
12. `hooks/useVideoPlayback.ts` — both `hls.destroy()` call sites (re-init + cleanup) wrapped in try/catch (Task 32)
13. `FeedItem.tsx:317` — `handleInTextHandleClick` wrapped in try/catch (Task 33)
14. `ProfileTab.tsx:489` — `handleBioHandleClick` wrapped in try/catch (Task 33)
15. `index.html` — CSP meta tag added; covers script-src, style-src, font-src, img-src, media-src, connect-src, worker-src, object-src, frame-src (Task 47)
16. `components/LinksDrawer.tsx:61` — bio description capped at 2000 chars before regex runs (Task 49)
17. `public/sw.js` — `CACHE_NAME` bumped from `'skyreels-v1'` to `'skyreels-20260515'` (Task 50)
18. `utils/richtext.tsx` — `safeHref()` added; blocks `javascript:` / non-http URI injection in facet link `href` attributes (Task 48)

### Changes made (2026-05-16) — Session 3
19. `ShareDrawer.tsx` — `ContactItem` prop `user: any` → `user: User` (Task 14)
20. `MainHeader.tsx` — menu/back buttons given `aria-label` (Task 36)
21. `NotificationButton.tsx` — notification toggle button given `aria-label` (Task 36)
22. `CommentDrawer.tsx` — added `<label htmlFor="comment-input">` + `id="comment-input"` on textarea (Task 41)
23. `FeedItem.tsx` — single-image `alt` uses `imageAlts?.[0]` fallback; passes `alts` to `ImageGallery` (Task 43)
24. `ImageGallery.tsx` — accepts `alts?: string[]` prop; uses per-image alt text (Task 43)
25. `types.ts` — added `imageAlts?: string[]` to `Post` interface (Task 43)
26. `services/mappers.ts` — extracts `imageAlts` from embed images and adds to mapped Post (Task 43)
27. `hooks/useQueries.ts` — extracted `KEY_TIMELINE` and `KEY_AUTHOR_FEED` constants; all raw string literals in mutations replaced (Task 18)
28. `App.tsx` — `drawerTriggerRef` added; focus restored to opener on Escape for 5 drawers (Task 34/35)
29. `services/atp.ts` — `followUser`, `unfollowUser`, `createPost`, `sendChatMessage` all wrapped in try/catch + re-throw; `blockUser` and `muteThread` stubs documented with `// TODO:` (Task 16)
30. `hooks/queryKeys.ts` (NEW) — `KEY_TIMELINE`, `KEY_AUTHOR_FEED`, `KEY_LIKED_POSTS` exported as named constants (Task 29)
31. `utils/cacheUtils.ts` (NEW) — `updatePostInCache` extracted from `useQueries.ts` into typed, standalone utility (Task 29)
32. `hooks/useQueries.ts` — imports constants from `queryKeys.ts`, `updatePostInCache` from `cacheUtils.ts`; inline duplicates removed (Task 29)
33. `components/ShareDrawer.tsx` — `ContactItem`, `AppItem`, and two inline send-direct divs converted from `<div onClick>` to `<button>` with `aria-label` (Task 37)
34. `index.html` — global `:focus-visible` rule added; `:focus:not(:focus-visible)` suppression for buttons (Task 40)
35. `components/EmojiDrawer.tsx` — emoji buttons get `min-h-[44px]`; clear-search button gets `w-[44px] h-[44px]` hit area + `aria-label` (Task 42)
36. `components/CommentDrawer.tsx` — comment reply/like/more buttons get `px-2 py-2.5` expanded hit area + `aria-label` on each (Task 42)
37. `components/ShareDrawer.tsx` — Online indicator dot replaced with pulsing ring + `role="img"` + `aria-label="Online"` + `<span class="sr-only">Online</span>` (Task 44)
38. `App.tsx` — Feed selector dropdowns: ArrowDown/ArrowUp/Enter/Escape keyboard nav added via `keydown` useEffect; trigger buttons get `aria-haspopup="listbox"` + `aria-expanded`; list containers get `role="listbox"`; items get `role="option" aria-selected` (Task 38)
39. `services/logger.ts` (NEW) — Centralized logger: `logger.error/warn/info/report()`; remote transport hook ready (Task 53)
40. `services/atp.ts` — `likePost`, `unlikePost`, `repostPost`, `deleteRepost`, `followUser`, `unfollowUser`, `createPost`, `sendChatMessage` all use `logger.error` + re-throw (Task 53)
41. `components/ErrorBoundary.tsx` — `console.error` → `logger.error('[ErrorBoundary] Uncaught error', { error, componentStack })` (Task 53)
42. `services/atp.ts` — JSDoc added to `resumeSession`, `getTimeline`, `getPostAndIsReply`, `createPost`, `updateInteractionSettings`, `getSavedFeeds` (Task 55)
43. `services/mappers.ts` — JSDoc added to `mapPostToLocal` (Task 55)
44. `utils/richtext.tsx` — JSDoc added to `linkifyText` and `extractProfileLinks` (Task 55)
45. `services/env.ts` (NEW) — `validateEnv()` + typed `env` object; called at top of `index.tsx` before React renders (Task 56)
46. `index.tsx` — `validateEnv()` called on startup; `staleTime`/`gcTime` use `QUERY_STALE_MS`/`QUERY_GC_MS` from `config.ts`; removed stray `console.log` (Task 56)
47. `config.ts` (NEW) — 13 named constants: pull resistance, refresh thresholds, stale times, poll interval, scroll duration, intersection margin, virtual window, focus/lock hold timers (Task 17)
48. `hooks/useGestures.ts` — magic numbers replaced with `PULL_RESISTANCE_EXPONENT`, `PULL_REFRESH_THRESHOLD_PX`, `PULL_MAX_PX` (Task 17)
49. `App.tsx` — magic numbers replaced with `TAB_SCROLL_DURATION_MS`, `INFINITE_SCROLL_ROOT_MARGIN`, `FEED_VIRTUAL_WINDOW` (Task 17)
50. `components/FeedItem.tsx` — `250`/`3000` ms hold timers replaced with `FOCUS_HOLD_MS`/`FOCUS_LOCK_HOLD_MS` (Task 17)
51. `App.tsx` — `SearchTab`, `ActivityTab`, `ProfileTab`, `SideMenu`, `NotificationsMenu` converted to `React.lazy()` + `<Suspense>` (Task 64)
52. `scripts/convert-icons.js` (NEW) — Node ESM script using `sharp` to convert PNG icons to WebP at quality 90 (Task 65)
53. `public/manifest.webmanifest` — Icon entries changed to `.webp`; `sw.js` `PRECACHE_ASSETS` includes WebP icons (Task 65)
54. `package.json` — Added `"build:android": "vite build && npx cap sync android"` script (Task 66)
55. `.husky/pre-commit` (NEW) + `package.json` `lint-staged` config — `tsc --noEmit` runs on staged `*.ts`/`*.tsx` before commit (Task 67)
56. `public/manifest.webmanifest` (NEW) — PWA manifest with 3 shortcuts: Home Feed, Search, Notifications (Task 69)
57. `App.tsx` — reads `?tab=` query param on mount and calls `scrollToPage` to honor manifest shortcuts (Task 69)
58. `public/offline.html` (NEW) — Dark-themed offline fallback page with "Try again" reload button (Task 70)
59. `public/sw.js` — Complete rewrite: `PRECACHE_ASSETS` list, install/activate/fetch handlers, network-first + offline fallback, `CACHE_NAME` bumped to `skyreels-20260516` (Task 70)
60. `services/atp.ts` — `getDmAllowIncoming()` and `setDmAllowIncoming()` added using `com.atproto.repo.getRecord/putRecord`; settings load + save wired in `App.tsx` (Task 73)
61. `vite.config.ts` + `package.json` — `rollup-plugin-visualizer` added; `"analyze"` script added (Task 68)

### Scan findings (2026-05-14)
Tasks 1–12 and Task 19 were **verified already complete** before this session began:
- Dead props (Tasks 1–3), `geminiService.ts` (4), `getDiscoveryFeed` (5), `MOCK_EXTENDED_TRENDING` (6), duplicate SW (7), `useMemo` additions (8–10), `handleToggleBookmark` TODO (11), `TAB` constants (12), `React.memo(FeedItem)` (19) — all pre-existing.

### Hard-won lessons (carry forward from all sessions)

- **Reproduce before fixing, and check that a test can fail.** Several "confirmed" bugs and passing tests in session 6 turned out to be test mistakes (hidden menus not found by role queries, a mock DID containing "mock" that made CommentDrawer skip the API, a screenshot of the wrong post). Look at the screenshots, not only at the pass/fail.
- **CommentDrawer uses mock comments when the post URI contains "mock"** — keep that word out of test data.
- **A busy computer delivers synthetic touch events late** (up to seconds); a quick swipe then looks slow. `tests/swipe.spec.ts` measures real event timing and retries. CDP `Input.dispatchTouchEvent` ignores the `timestamp` you pass.
- **Browsers don't let you change scroll-snap speed**; `useSwipePager` turns it off during a touch gesture and animates the settle.
- **`will-change: transform` drawers can keep text rasterized mid-animation**: screenshots varied by ~900 px until transitions were disabled in tests (not `will-change`, which affects stacking).
- **Chrome only installs PWAs from HTTPS or localhost**; on Android the WebAPK step also needs a reachable HTTPS site.
- **Long press needs a still finger**: a hold timer must be cancelled by movement itself, not only by `pointerleave`.

- **CSS stacking contexts — z-index gaps matter.** When a button at `z-[50]` still appeared on top of a panel at `z-[70]`, the fix was moving the button to `z-[65]` (not manipulating the panel). Both were absolute siblings, so z-index compared directly; the button just needed to be below 70.
- **Use `isAnyDrawerOpen` for blur/fade conditions, not individual flags.** Listing `isMenuOpen || isNotificationsOpen` misses future drawers. `isAnyDrawerOpen` is the centralized OR-expression in `App.tsx` that covers all drawer/modal flags — always use it.
- ~~DO NOT use Tailwind v4 for this codebase.~~ Superseded 2026-12-14: v4 is used with a v3-compatibility layer (`index.css`, `scripts/tailwind-v3-compat.ts`), verified class by class and with every screenshot (owner chose the latest stable).
- **`npm run build` succeeding tells you nothing about whether the app renders.** Always visually verify in the browser after a styling change.
- **Hard-refresh with `Ctrl+Shift+R`** after changes to `index.html` or the CSS pipeline.
- **The codebase is on GitHub** (`atrodler/SkyReels`, branch `testing`); commit before risky changes.
- **A dev server started by Claude stops after 2 hours** (and with the session). The owner can run `npm run dev` themselves.
- **Always scan before acting.** Tasks 1–12 and Task 19 were pre-existing — verifying saved wasted effort.
- **When updating `sw.js`**, bump `CACHE_NAME` date string so users get fresh assets on next deploy.
- **`javascript:` URIs bypass React JSX escaping** — always use `safeHref()` (or equivalent) before putting API-supplied strings into `href` attributes.
- **Feed position save must be synchronous in the event handler** — `useEffect` with `[activeFeedKey]` fires after render and reads stale `activeFeedItemIndex`. Always use `feedScrollPositions.current.set(...)` inside `doSwitchFeed()`.
- **`activeFeedUri` is null when Following is active** — use `lastForYouUriRef.current` (not `activeFeedUri`) when switching back to a custom feed.
- **`selectedFeedTitle` must never be written when switching to Following** — it is the central tab label only; writing "Following" to it corrupts the label permanently.
- **Do not infer embed shape from already-mapped Post fields** — media promotion in `mapPostToLocal` erases the distinction between "quoting user's own media" and "promoted from quoted post". Stamp derived facts (like `quoterHasOwnMedia`) at the mapper level where the raw `$type` is visible.
- **Silent catch returning empty array kills infinite scroll** — `catch { return { posts: [], cursor: undefined } }` makes TanStack Query see no cursor → `hasNextPage = false` forever. Let errors throw; let `retry: 1` handle recovery.
- **IntersectionObserver must not be recreated on fetch state changes** — use refs for `hasNextPage`/`isFetchingNextPage`/`fetchNextPage`; tie the observer's `useEffect` only to the DOM node refs.

### Recommended starting point for next session
1. **Task 63** — Tailwind v3 build step, now verifiable with the screenshots.
2. **Tasks 57–58** — unit tests for `mappers.ts` and `richtext.tsx`.
3. **Task 78** — alt text when posting (replies have it since 2026-12-08; the main composer `CreatePostModal` still sends `alt: ''`).
4. Then Tasks 27, 13/51, 15 (owner's priority order), the UI items 39, 45, 28, 71, and the open follow-ups 89–93.

---

## Priority Order (recommended)
1. Bug Risks (30–35) — correctness before polish
2. Security (46–50) — prevent data/user harm
3. Architecture (24–29) — structural health
4. Performance (19–23) — measurable gains
5. Code Quality (13–18) — maintainability
6. UX / Accessibility (36–45) — inclusivity
7. Developer Experience (51–56) — team ergonomics
8. Testing (57–62) — coverage
9. Build / Tooling (63–70) — infrastructure

---

## KNOWN PLAN ITEMS

- [x] **1.** Remove dead props from `ProfileTab.tsx` — verified not present.
- [x] **2.** Remove dead props from `ActivityTab.tsx` — verified not present.
- [x] **3.** Remove dead props from `MainHeader.tsx` — verified not present.
- [x] **4.** Delete `services/geminiService.ts` — file does not exist.
- [x] **5.** Remove `getDiscoveryFeed()` passthrough — not found in any source file.
- [x] **6.** Remove `MOCK_EXTENDED_TRENDING` constant — not found in `constants.tsx`.
- [x] **7.** Fix duplicate service worker registration — only `index.tsx` registers SW; `index.html` has none.
- [x] **8.** Add `useMemo` to `ShareDrawer.tsx` — already present at line 87.
- [x] **9.** Add `useMemo` to `LinksDrawer.tsx` — already present at line 60.
- [x] **10.** Add `useMemo` to `TextPostThumbnail.tsx` — already present at line 10.
- [x] **11.** Document `handleToggleBookmark` stub — `// TODO:` comment already at `App.tsx:600`.
- [x] **12.** Add `TAB` index constants to `App.tsx` — `const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 }` at `App.tsx:88`.

---

## CODE QUALITY

- [ ] **13.** Reduce `any` usage throughout — 2,844+ instances defeat TypeScript's safety guarantees; especially critical in `App.tsx`, `FeedItem.tsx`, and `types.ts` where `facets: any[]` should be `Facet[]`.
- [x] **14.** Type `ContactItem` props in `ShareDrawer.tsx` — `user: any` changed to `user: User`.
- [ ] **15.** **[DIFFICULT]** Split `App.tsx` — At ~996 lines it is too large for a single component; tab rendering, feed logic, and drawer handlers should be extracted into focused modules.
- [x] **16.** Consistent error handling in `atp.ts` — `followUser`, `unfollowUser`, `createPost`, `sendChatMessage` wrapped in try/catch + re-throw. `blockUser` and `muteThread` stubs documented. All 8 interaction functions now log + re-throw consistently.
- [x] **17.** Replace magic numbers with constants — `config.ts` created at project root with 12 named constants. Wired into `useGestures.ts` (pull thresholds), `useQueries.ts` (stale/poll times), `index.tsx` (query gc/stale), `App.tsx` (scroll duration, virtual window, intersection margin), `FeedItem.tsx` (focus/lock hold timers).
- [x] **18.** Replace hardcoded query key strings with factory — `KEY_TIMELINE` and `KEY_AUTHOR_FEED` constants extracted; all raw string literals in mutations replaced with prefix constants. Cache invalidation is now consistent with query registration.

---

## PERFORMANCE

- [x] **19.** Wrap `FeedItem` in `React.memo` — already done at `FeedItem.tsx:620`.
- [ ] **20.** **[DIFFICULT]** Consolidate `App.tsx` state variables — 40+ separate `useState` calls; grouping related flags into objects reduces re-render cascades.
- [ ] **21.** **[DIFFICULT]** Extract and memoize `ProfileTab` sub-components — At 804 lines, inline components like `EmptyStateCTA` and `PostGrid` are recreated on every render.
- [ ] **22.** **[DIFFICULT]** Split `SearchTab` into focused sub-components — At 1,204 lines with three distinct modes (EXPLORE, FEEDS, TRENDS), each should be its own memoized component.
- [x] **23.** Memoize `IntersectionObserver` setup in `useVisibility` — verified already stabilized inside `useEffect` with correct deps; no duplicate observer creation occurs.

---

## ARCHITECTURE

- [x] **24.** Add `isChatOpen` to `isAnyDrawerOpen` — Fixed in `App.tsx:647`; video now pauses and gestures are suppressed when chat is open.
- [ ] **25.** **[DIFFICULT]** Thread `isAuthenticated` via context, not props — Currently passed as a prop through many layers; inconsistent with the project's pattern of using `useAppStore` for shared UI state.
- [x] **26.** Add a root `ErrorBoundary` — `components/ErrorBoundary.tsx` created; wired as outermost wrapper in `index.tsx`. Unblocks Task 64.
- [ ] **27.** **[DIFFICULT]** Virtualize long lists — Followers, following, and search results lists have no virtual rendering; only the main feed uses ±2 virtual rendering. Long lists risk OOM.
- [ ] **28.** **[DIFFICULT]** Centralize drawer close behavior — Some drawers close on Escape internally, others rely on the parent; adopt a single consistent pattern across all drawers.
- [x] **29.** Extract cache update logic from `useQueries` — `updatePostInCache` moved to `utils/cacheUtils.ts`; key constants extracted to `hooks/queryKeys.ts` and imported by both `useQueries.ts` and `cacheUtils.ts`.

---

## BUG RISKS

- [x] **30.** Fix wrong-account bugs in session handling — `services/atp.ts` now stores renewed tokens (`persistSession`), never falls back to another account when resuming fails, checks the target account on a separate agent in `switchAccount`, and reloads on logout. Covered by `tests/session.spec.ts`.
- [x] **31.** Add missing error UI in mutations — `ContextMenuDrawer` (7 handlers) and `ProfileContextMenu` (4 handlers) wrapped in try/catch with user-facing toast on every failure path.
- [x] **32.** Fix incomplete HLS cleanup — both `hls.destroy()` call sites in `useVideoPlayback.ts` (re-init + effect cleanup) wrapped in try/catch.
- [x] **33.** Add null guard in `handleNavigateToProfile` — audited all 5 `getProfile` call sites; all had null guards. Added missing try/catch to `FeedItem.tsx:317` and `ProfileTab.tsx:489` for throw-on-network-error path.
- [x] **34.** Restore keyboard focus after drawer close — `drawerTriggerRef` added in `App.tsx`; captures opener before each drawer opens; Escape handler restores focus for Comments, Share, ContextMenu, Identity, Links drawers.
- [x] **35.** Handle `getProfile` null at all call sites — All 5 `getProfile` call sites audited. `handleInTextHandleClick` in `FeedItem`, `ProfileTab`, `CommentDrawer`, `UserCardModal`, and `SearchTab` all guard for null return and wrap in try/catch.

---

## UX / ACCESSIBILITY

- [x] **36.** Add `aria-label` to icon-only buttons — Menu/back buttons in `MainHeader` and notification toggle in `NotificationButton` given dynamic `aria-label` reflecting open/closed state.
- [x] **37.** Add `role="button"` to interactive `<div>`s — `ContactItem`, `AppItem`, and two inline divs in `ShareDrawer` converted to `<button>` elements with `aria-label`; keyboard and AT accessible.
- [x] **38.** Implement keyboard navigation in custom dropdowns — Feed/sort selectors use custom rendering; arrow keys don't work.
- [ ] **39.** **[DIFFICULT]** Implement focus trapping in drawers/modals — When any drawer opens, focus can escape to the background; WCAG requires focus to be trapped and restored on close.
- [x] **40.** Add visible `:focus-visible` styles — Global `:focus-visible` rule added to `index.html`; shows a blue glow outline only during keyboard navigation. `:focus:not(:focus-visible)` suppresses it for mouse/touch on buttons.
- [x] **41.** Replace placeholder-as-label pattern — `CommentDrawer` textarea now has `id="comment-input"` and a visually-hidden `<label htmlFor="comment-input">` using `sr-only`.
- [x] **42.** Increase touch target sizes — Emoji picker buttons get `min-h-[44px]`; clear-search button gets explicit `w-[44px] h-[44px]`; comment action buttons (reply/like/more) get `px-2 py-2.5` padding to expand hit area without changing visual size.
- [x] **43.** Add meaningful `alt` text to post images — `mappers.ts` now extracts `imageAlts` from AT Proto embed; `types.ts` has `imageAlts?: string[]`; `FeedItem` and `ImageGallery` use per-image alt text with author fallback.
- [x] **44.** Add a non-color indicator for online status — Online dot in `ShareDrawer` now has a pulsing ring (shape cue), `role="img"`, `aria-label="Online"`, and `<span class="sr-only">Online</span>` for screen readers.
- [ ] **45.** **[DIFFICULT]** Add skip links — Keyboard users must tab through the entire header and dock to reach the main feed.

---

## SECURITY

- [x] **46.** Validate `localStorage` session data on parse — `getStoredSessions()` in `atp.ts` now wrapped in try/catch; corrupted JSON clears the bad key and returns `[]` instead of crashing.
- [x] **47.** Add a Content Security Policy — CSP meta tag added to `index.html`; covers 9 directives including `object-src 'none'` and `frame-src 'none'`. `unsafe-inline` for scripts remains until Task 63 removes the Tailwind CDN.
- [x] **48.** Audit richtext rendering for XSS — `extractProfileLinks` and string rendering are safe (React JSX escapes automatically). Real risk was `feature.uri` passed raw into `href`; fixed by adding `safeHref()` to `utils/richtext.tsx` blocking non-http(s) schemes.
- [x] **49.** Add input length limits to mention parsing regex — bio description capped at 2000 chars via `.slice(0, 2000)` before regex runs in `LinksDrawer.tsx:61`.
- [x] **50.** Add versioning/cache-busting to `sw.js` — `CACHE_NAME` changed from `'skyreels-v1'` to `'skyreels-20260515'`; bump this date string on each significant deployment.

---

## DEVELOPER EXPERIENCE

- [ ] **51.** **[DIFFICULT]** Add strict TypeScript types to `types.ts` — `facets: any[]`, `embed: any`, and other loose types should be replaced with proper interfaces.
- [ ] **52.** **[DIFFICULT]** Standardize prop naming conventions — Mix of `handleOpenMenu`, `setIsMenuOpen`, `onOpenNotifications` with no consistent pattern; pick one and apply it everywhere.
- [x] **53.** Add centralized error logging — `services/logger.ts` created with `logger.error/warn/info`; all `console.error/warn` in `atp.ts` (24 sites), `useAppInitialization.ts`, and `ErrorBoundary.tsx` migrated. Remote transport hook in `report()` ready for Sentry/Datadog.
- [ ] **54.** **[DIFFICULT]** Reduce prop drilling in `ProfileTab` and `SearchTab` — 47-prop component signatures indicate state that should live in context, not be threaded as props.
- [x] **55.** Add JSDoc to complex functions — `resumeSession`, `getTimeline`, `getPostAndIsReply`, `createPost`, `updateInteractionSettings`, `getSavedFeeds` in `atp.ts`; `mapPostToLocal` in `mappers.ts`; `linkifyText`, `extractProfileLinks` in `richtext.tsx`. Only non-obvious WHY docs added, not WHAT.
- [x] **56.** Add environment variable validation on startup — `services/env.ts` created with `validateEnv()` (throws on missing required vars) and typed `env` object. Called at top of `index.tsx` before React renders. Currently no required vars; infrastructure ready for future keys.

---

## TESTING

- [ ] **57.** Add unit tests for `mappers.ts` — Pure transformation functions are the easiest and highest-value things to test; zero coverage today.
- [ ] **58.** Add unit tests for `utils/richtext.tsx` — `linkifyText` with facets/byte offsets is complex and easy to regress.
- [ ] **59.** **[DIFFICULT]** Add integration tests for TanStack Query mutations — Optimistic update rollback paths are untested; a bug here silently corrupts the feed cache.
- [~] **60.** **[DIFFICULT]** Add E2E tests for critical paths — *partly done in sessions 6–8: Playwright covers drawers, back, swipe, tab swipe, sessions, settings, profile, pull to refresh, messages and screenshots with a fake backend; login with a real account and like/repost are not covered.* Original: — Login, feed scroll, like/repost, and drawer open/close have no automated verification.
- [ ] **61.** Add accessibility testing with axe-core — No automated a11y scanning; WCAG violations go undetected.
- [~] **62.** Add performance baseline testing — *session 6 measured swipe cost by hand with CDP (4× CPU throttling); not automated.* Original: — Bundle size and Core Web Vitals are never measured; no alert exists for regressions.

---

## BUILD / TOOLING

- [ ] **63.** **[DIFFICULT]** Move Tailwind from CDN to build step — CDN loading skips purging (unused classes shipped), adds a network dependency, and is a single point of failure. *(Must use Tailwind v3 — v4 has breaking syntax changes. Previous v4 attempt on 2026-05-06 reverted.)*
- [x] **64.** Add code splitting — `SearchTab`, `ActivityTab`, `ProfileTab`, `SideMenu`, `NotificationsMenu` converted to `React.lazy()` imports in `App.tsx`. Each is wrapped in `<Suspense fallback={<div className="w-full h-full bg-black" />}>`. Vite now emits separate chunks per lazy boundary. No App.tsx TypeScript errors introduced.
- [x] **65.** Add asset optimization — PWA icon PNGs are unoptimized; WebP with PNG fallback would reduce size.
- [x] **66.** Automate `npx cap sync android` — Currently a manual step after every build; easy to forget, causing Android builds to run stale web assets.
- [x] **67.** Add pre-commit hooks (husky + lint-staged) — No gate exists before push; broken TypeScript and build errors reach the repo.
- [x] **68.** Add bundle analysis — `rollup-plugin-visualizer` added to `vite.config.ts`; `"analyze": "ANALYZE=true vite build"` script added to `package.json`. Run `npm run analyze` to open `dist/stats.html` treemap.
- [x] **69.** Add `shortcuts` to PWA manifest — Three shortcuts added: Home Feed, Search (`?tab=search`), Notifications (`?tab=activity`). `App.tsx` reads `?tab=` on mount and calls `scrollToPage` to honor deep links.
- [x] **70.** Define an offline fallback strategy in `sw.js` — `public/offline.html` created (dark-themed, "Try again" button). SW precaches it and serves it when both network and `/index.html` cache miss. `CACHE_NAME` bumped to `skyreels-20260516`.

---

## ADDITIONAL ITEMS

- [ ] **71.** Build out `StoriesTab` — Currently a placeholder component. `StoryGroup` and `StoryMeta` types already exist in `types.ts`; the data model is ready but the UI was never built.
- [x] **72.** Audit `NotificationsTab` vs `NotificationsMenu` — Verified: only one file (`NotificationsTab.tsx`) which exports `NotificationsMenu` (slide-in panel). `ActivityTab.tsx` handles DMs/chat — a different surface. No dead code. Filename/export name mismatch is cosmetic; rename deferred to avoid import churn.
- [x] **73.** Wire remaining `SettingsDrawer` AT Proto mappings — Settings use `MOCK_SETTINGS_STRUCTURE` with `isFunctional` flags; not all settings with `atpKey`/`atpType` mappings actually persist to AT Protocol preferences.
- [x] **74.** *(Done 2026-12-08, session 9: the Library's Lists tab and `ListInfoDrawer` show a list's accounts; my lists can be edited, people added/removed; moderation lists can be muted/blocked.)* Add List viewer for lists created in `LibraryDrawer` — Full CRUD was added in v0.6.2 but there is no component to view the contents (posts/accounts) of a created list.

---

## NEW ITEMS (session 6, 2026-12)

- [x] **75.** *(Done 2026-12-04, session 8: real `app.bsky.graph.block` record and `muteThread`.)* Block user and mute thread report success but do nothing — `blockUser` / `muteThread` in `services/atp.ts` are stubs returning `true`; the UI says "blocked"/"Thread muted". Implement (`app.bsky.graph.block` record; thread mute via `app.bsky.graph.muteThread`) or show they are unavailable. **High: user safety.**
- [x] **76.** *(Done 2026-12-08, session 9: Save uses Bluesky's own bookmarks, shown in the Library's Saved tab.)* Save post does nothing — `handleToggleBookmark` in `App.tsx` is empty; bookmark functions in `atp.ts` are mocks.
- [x] **77.** *(Done 2026-12-03, session 8: it opens Settings → Muted Words & Tags, which really mutes.)* "Mute words & tags" in `ContextMenuDrawer` only shows "Opened filter settings".
- [~] **78.** *(Partly done 2026-12-08: replies can carry ALT text; the main composer `CreatePostModal` still sends `alt: ''`.)* Images are posted without alt text (`alt: ''` in `createPost`, `services/atp.ts`); Task 43 only covered viewing.
- [x] **79.** *(Done 2026-12-03, session 7: back arrow moved right of the menu button, `left-[60px]` like the other back buttons.)* On another user's profile, the back arrow (`ProfileTab` `onBack`) is covered by the menu button: a tap opens the menu. The phone's back button works.
- [ ] **80.** The service worker (`public/sw.js`, cache-first for scripts) also runs with `npm run dev` and serves old code; register it only in production builds.
- [x] **81.** *(Done 2026-12-03, session 7: Chromium on Linux; screenshots kept for Linux only.)* Make `npm run test:ui` work in a cloud/Linux session: `channel: 'chrome'` → bundled Chromium where Chrome is missing; per-platform screenshots (`{platform}` in `snapshotPathTemplate`), generated on unchanged code and reviewed. Needs network access to the Tailwind CDN and Google Fonts.
- [x] **83.** *(Done 2026-12-03, session 8.)* Every Settings option works (stored on Bluesky, on the device, or a clear bsky.app link) and is applied: moderation via `moderatePost` (labels, adult content, muted words, hidden posts) with a content warning cover in `FeedItem`, Following feed options, reply order, hide badges, default who-can-reply/quotes, notification filters (V2), chat declaration incl. group chat invites. `@atproto/api` 0.18 → 0.32. See CLAUDE.md → *Settings*.
- [~] **84.** Settings follow-ups. *Done 2026-12-04:* every remaining AT Protocol / Bluesky option is in Settings (push toggles, chat alerts, labelers, muted/blocked accounts, mod lists, post subscriptions + who can subscribe, logged-out visibility, replies by likes, live events, interests, languages, birthday, email 2FA, data export, autoplay, haptics). *Still open:* apply moderation to search/profile grids too (home feeds, Explore and — since 2026-12-08 — comments have it); mute-word expiry and "exclude people I follow" in the add form; "require alt text" needs alt text in the composer first (Task 78); subscribing to a moderation list: done from a profile's Lists tab (`ListInfoDrawer`, 2026-12-08).
- [ ] **82.** Publish over HTTPS (e.g. Cloudflare Pages / Netlify, build `npm run build`, output `dist`, at the root of the domain) so the PWA can be installed on phones. Owner's decision pending.
- [ ] **87.** *(was a second "83")* To verify (suspected from the code, not reproduced): the persisted query cache (IndexedDB) has no per-account keys, so another account's data may show after switching; a failed "Add account" login clears the current session (`agent.login`); the notifications panel may stay open over a profile opened from it.
- [x] **85.** Messages redesign — built 2026-12-05 (list, chat, long press, requests, "New message"), see `docs/history/design/messages/README.md` and `final.png`. Also: demo conversations (Settings → Advanced → Demo Messages), the list no longer shows up empty after a failed load, the chat's emoji drawer covers the whole app. Header (H4 · A + counts B4) and swiping between inboxes added the same day. Open question for the owner: Bluesky DMs can't carry photos/videos — what should "+" do (today it explains it)? A "share a post" picker is possible.
- [x] **86.** Pull to refresh look — owner chose P1 (rounded gap), applied to every screen in `RefreshIndicator` (2026-12-05); `docs/history/design/pull-refresh/`.
- [ ] **88.** *(was a second "84")* Optional: mouse wheel / keyboard scrolling in the feeds still uses native scroll-snap (only touch uses `useSwipePager`).

## NEW ITEMS (session 9, 2026-12-06 → 12-08)

- [ ] **89.** Fix sending a photo/video in a chat — Bluesky DMs can't carry media (only a post or a link); decide with the owner what "+" should do (today it explains it). A "share a post" picker is possible.
- [ ] **90.** Library round 2 follow-ups — wait for the owner's feedback on the Library drawer after trying it on the phone.
- [ ] **91.** Flaky tests to look into: `share.spec.ts` "See more" (the list's position read mid-animation, 1 failure in the 2026-12-08 full run) and `settings.spec.ts` "coming back from a settings page" (seen 2026-12-06).
- [ ] **92.** The full suite takes ~28 min in the cloud now (280 tests); consider running specs in parallel workers in the cloud, or splitting slow specs.
- [ ] **93.** A post opened from search *results* opens on the Profile page (`onPostClick` in `App.tsx`), not inside Explore.

---

*Last updated: 2026-12-09 — 93 items total · 61 done · 28 pending · 4 partly done (60, 62, 78, 84)*
*Session 9: Tasks 74, 76; part of 78 and 84; new Tasks 89–93. Plus the redesigns listed in the handoff (navigation, Share, Explore, Feeds, Feed details, Messages, Trends, Dock, Profile, Library, Comments).*
*Session 8: Tasks 73 (finished), 75, 77, 83, 85, 86; most of 84.*
*Completed session 2: Tasks 24, 26, 31, 32, 33, 46, 47, 48, 49, 50. Verified already-done: Tasks 1–12, 19.*
*Completed session 3: Tasks 14, 16, 17, 18, 23, 29, 34, 35, 36, 37, 38, 40, 41, 42, 43, 44, 53, 55, 56, 64, 65, 66, 67, 68, 69, 70, 72, 73.*
*Session 4: Bug fixes (feed infinite scroll, feed switching position memory, quote post visibility) + quote post layout redesign. No task numbers — these were untracked bugs. Added `quoterHasOwnMedia` to `Post` type and mapper.*
*Session 6: Playwright tests; Task 30; dock z-index; back navigation; faster swipe; still long press; PWA icons; README/docs rewrite. New Tasks 75–84.*
*Session 5: CLAUDE.md expanded; DOCUMENTATION.md created; SearchTab Trends + Network stats overhauled; QuotedPostViewer back button z-index fixed (z-[65]) and blur condition updated to isAnyDrawerOpen.*
