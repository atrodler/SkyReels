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
npx tsc --noEmit       # Type check
npm run test:ui        # Playwright: screenshots of the main screens + session, dock, back and swipe tests (~12-20 min)
npm run test:ui:update # Re-approve screenshots — ONLY after reviewing an intentional UI change
```

Verification = `npx tsc --noEmit` + `npm run test:ui` (it builds first) + a manual check in the browser. No linter is configured.

`npm run test:ui` uses port 4317 and a fake Bluesky backend (`tests/mockBluesky.ts`): no real account is involved. Browser: the installed Chrome on Windows/macOS, Chromium on Linux/cloud (`/opt/pw-browsers/chromium` when present). Run it before and after every change; failures are shown with `npx playwright show-report`. **Never update screenshots or raise `maxDiffPixels` just to get a pass.** Screenshots are kept **for Linux only** (`tests/__screenshots__/linux/`, decided 2026-12-03): fonts render differently on Windows, so `visual.spec.ts` is skipped there and only the behaviour specs run. Create/update screenshots in a cloud session, after reviewing the diff. Tests need the network (Tailwind CDN, Google Fonts). Not covered: animations, video playback, open chats, populated lists.

### Git hooks

`.husky/pre-commit` runs `lint-staged`, which runs `tsc --noEmit` (whole project, not just staged files). **Any type error anywhere blocks commits** — keep `npx tsc --noEmit` at zero errors.

## Current status (2026-12-03)

- Branch `testing` on GitHub (`atrodler/SkyReels`); `main` is the stable branch. Last big commit: `3c5cd88` (accounts, dock, back navigation, swipe, UI tests).
- `npx tsc --noEmit` → 0 errors; `npm run build` passes (warning: main chunk > 500 kB).
- Last full `npm run test:ui`: 136/138 in a cloud session (2026-12-04, all Settings options); the 2 Settings screenshots were reviewed and updated (new rows only).
- **`@types/react` / `@types/react-dom` are NOT installed** → all React APIs are typed as `any`, so TS gives little protection in components. `ErrorBoundary` uses `declare readonly props` as a workaround. Installing the types is the proper fix but will surface many new errors (see Task 13/51).
- `EMOJI_TAGS` must have unique keys (duplicates silently drop tags — the last one wins). Keep `scripts/patch_tags.mjs` in sync if you edit it.
- "Save post" really saves since 2026-12-08 (Bluesky's own bookmarks, see *Library drawer*). Block user, mute user and mute thread really work since 2026-12-04 (Task 75); Mute words and Hide Post since 2026-12-03.
- `@atproto/api` 0.32 (upgraded 2026-12-03 from 0.18): needs **Node 22+**; after pulling run `npm install`.

## Working on this project

The owner writes in Spanish: answer in Spanish, in plain language (they are not a developer).

- **Tests per change, full suite periodically** (owner's decision 2026-12-03). After each change run `npx tsc --noEmit` + only the related spec(s) and screenshots, e.g. `npx playwright test swipe` or `npx playwright test visual -g "settings"`. Run the full `npm run test:ui` every few changes (and before anything goes to `main`) to check stability, and when the owner asks. Their PC is slow (full suite 11–20 min there); in the cloud it takes ~8.5 min.
- **They care most about the UI not breaking.** Check the related screenshots/tests before and after; never update screenshots without reviewing the diff.
- **Git:** work and push on `testing` only; `main` only when the owner asks. **Never lose work:** in a cloud session, commit and push to `testing` after each finished, verified change without asking (the container is deleted after inactivity) and tell the owner to `git pull origin testing`. End every finished task with one short line confirming it, e.g. "✅ Subido a `testing` (commit `abc1234`)" — the owner wants that confirmation every time. In a local session, remind them to push before leaving.
- **Two ways of working** (decided 2026-12-03):
  - *Local (Remote Control session on their PC):* git, `npm install`, `npm run dev`. They test on their phone at `http://<PC IP>:3000` (was `192.168.1.37`). A dev server started by Claude stops after 2 hours: say so, and give them `npm run dev` to run themselves.
  - *Cloud session (Anthropic servers):* code changes and tests, then push to `testing`; the owner runs `git pull origin testing` (+ `npm install` if dependencies changed) on the PC to try it. Don't work in both places at once.
- **Tests in the cloud work** (Task 81, 2026-12-03): Chromium + the `linux` screenshot set; full suite 92/92 twice in a row, ~8.5 min. On Linux the header's "Following" label is drawn in one of two ways at random (~0.5 px), so it is masked in the 4 feed screenshots only (`linuxMask` in `tests/visual.spec.ts`); a mask paints over covered elements too, so never apply it to other screens.
- **Coming back to the app in development:** a phone drops Vite's live connection in the background, and Vite then reloads the page; `index.tsx` skips that reload when the disconnect happens while hidden or within 5 s of showing again (that page stops getting live updates: reload by hand for new code). Restarting the dev server while the page is on screen still reloads it.
- **Service worker in development:** `public/sw.js` is also active with `npm run dev` and can serve old code. To test changes in a browser: DevTools → Application → Service workers → *Bypass for network*, then `Ctrl+Shift+R` (Task 80).

## Pending work

Full backlog with priorities lives in `TASKS.md` (read the handoff section first). Next, in the owner's order:
1. Save post is done (Library drawer, 2026-12-08). Block/mute thread are done (Task 75).
2. Move Tailwind from CDN to a build step — **must be Tailwind v3**, a v4 attempt was reverted (Task 63). The screenshots now make this safe to verify.
3. Unit tests for `services/mappers.ts` and `utils/richtext.tsx` (Tasks 57–58).
4. Virtualize long lists (Task 27); stricter types (Tasks 13, 51 — install `@types/react` first); split `App.tsx` (Task 15).
- UI/UX backlog: focus trapping (39), skip links (45), drawer closing (28), Stories (71), list viewer (74), alt text when posting (78).
- Publishing over HTTPS so the PWA can be installed on phones (Task 82).
- **Messages redesign (Task 85):** the owner approved a main option (`docs/design/messages/README.md` + `final.png`: Settings-style glass list grouped by day, swipe → Read/Mute/Delete, chat in fixed blue/violet colors, double tap ❤️, long-press reactions + glass menu, requests as cards, glass "New message" drawer) confirmed 2026-12-05 (alternatives rejected). Built in 4 stages, all done: 1 list (`components/ConversationList.tsx`; rows: name 13.5 px, preview 12 px, time 10.5 px — owner 2026-12-07: smaller; swiped left, Read/Mute/Delete have the same room on both sides (`ACTIONS_PAD`) and the slid row keeps 18 px round corners, `[data-moved]`), 2 chat look (`components/ChatView.tsx`; owner 2026-12-07, `docs/design/chat-style/options-4.png` + `implemented.png`: the same fixed colors in every chat, never the peer's photo colors — background "F1" (`GLOW`: blue glow from the top left, violet from the bottom right, near-black), my messages "G1" (filled with the blue → violet `GRADIENT`), theirs see-through glass `bg-white/10` with "G6"'s 1.5 px gradient border (`RING_STYLE`, a masked ring so the glass stays see-through); Inter 13.5 px, `rounded-[20px]`, the last of a group with a 6 px corner on its side; a message that is a single emoji shows on its own at 56 px, without a bubble, `isSingleEmoji` / `[data-big-emoji]`, owner 2026-12-07), 3 long press on a message (`components/MessageMenu.tsx`: reactions bar — tapping one I already sent takes it back, as does tapping my chip under a message —, "+" = emoji drawer as a reaction, Copy / Translate / Delete for me / Report with a reason), 4 requests as cards (`RequestCards`: Accept / Delete / Block with a confirmation sheet) + "New message" sheet (`components/NewMessageDrawer.tsx`: Frequent = my chats, Following, people search, a lock for who doesn't take messages from me via `User.chatAllowIncoming`; only the Following/People list scrolls, inside its own rounded box `[data-new-message-list]`, so its corners stay). Header (design "H4 · A", owner 2026-12-05, `docs/design/messages/header-h4-spacing.png`): the inbox pill (`ConversationFilterSegment`: active white with its name and its count, others an icon; counts design "B4", owner 2026-12-05, `docs/design/messages/header-badges.png`: an inbox with something new has a blue icon and a glowing blue line under it, `[data-new]`) is centred on the screen; "New message" at `left-[60px]` next to the menu, search at `right-[60px]` next to the bell — it opens a field between them (`left/right-[108px]`), the lupa becomes an X, closing (X or back, `messagesSearch`) clears it. The pill is roomier than Explore's (`px-1.5 gap-2`, 40 px per icon); when the active tab's name would make it touch the side buttons (measured from hidden copies, `PILL_SIDE_ROOM`), the active tab drops its name (icon + count), and if even that doesn't fit (narrow phones) the icons come closer (`tight`: `px-1 gap-1`, 34 px) — on a 390 px phone no inbox keeps its name (`tests/messages.spec.ts` checks 390 and 360 px). Swiping sideways changes inbox All → Unread → Requests like Explore's sections (`MessagesSwipeHandle.subTabMover`, the list slides out and the next slides in); swipes that start on a conversation row still open its Read/Mute/Delete (`data-no-tab-swipe`). The chat sticks to the bottom while the reader is there (`stickToBottom`; content growing never unsticks it, only scrolling up), otherwise new messages raise "↓ N new". **Bluesky DMs can't carry photos or videos** (the lexicon allows only a post or a join link), so "+" in the composer explains that. Components call `services/chat.ts`, which sends demo conversations (`services/demoChat.ts`, ids `demo-…`, Settings → Advanced → Demo Messages, in memory only) away from Bluesky. The list never shows a failed load as empty: `getConversations`/`getChatMessages` throw, the list retries 3 times then offers "Try again", and it reloads when you come back after a minute. `tests/messages.spec.ts`.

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
| `App.tsx` | Root component (~1,260 lines). Manages five tabs, vertical feed snap-scroll, selected feed/algorithm, Capacitor init, `isAnyDrawerOpen` (OR of all drawer flags). |
| `store/useAppStore.tsx` | React Context — all drawer/modal flags, context objects (selected post, viewing user, etc.), playback state (`isPaused`, `isUserPaused`, `isScrubbing`, `isGlobalMuted`, `isFocusLocked`), and `settings` (default: `{ hideTextOnly: true }`). |
| `services/atp.ts` | Shared `BskyAgent` → `bsky.social` (created by `createAgent()`, which also stores renewed tokens via `persistSession`). All AT Proto API calls. Multi-account sessions in `localStorage`: `SKYREELS_SESSIONS` (array) + `SKYREELS_ACTIVE_DID`. Old single-session key auto-migrates. |
| `services/mappers.ts` | Pure transformers: AT Proto → `Post`/`User`/`Comment`. `aspectRatio` is extracted here so the UI can pre-size containers before media loads (zero layout shift). |
| `services/capacitor.ts` | Native bridge wrappers (StatusBar, SplashScreen, Haptics, back button). All functions are safe no-ops in a browser. `onHardwareBack` handler returning `false` closes the app. |
| `services/backNavigation.ts` + `hooks/useBackState.ts` | Back history: one browser history entry per step (see *Back navigation*). `components/ExitHint.tsx` shows "Press back again to exit". |
| `hooks/useSwipePager.ts` | Touch swipes between posts in the three vertical feeds (see *Swiping between posts*). |
| `hooks/useTabSwipe.ts` | Horizontal touch swipes between the menu, tabs and Search sections (see *Swiping between posts*). |
| `hooks/useQueries.ts` | All TanStack Query hooks + centralized `queryKeys` factory. Mutations (like/unlike, follow/unfollow, repost, feed toggle) with optimistic updates live here. `updatePostInCache` walks all infinite caches to update posts in-place. |
| `hooks/useVideoPlayback.ts` | HLS lifecycle (via `hls.js`). **Two separate effects**: (1) HLS init on `videoUrl`/mount change; (2) play/pause on `isActive`/`isPaused`/`isScrubbing` change. This split prevents HLS re-init on every play/pause toggle. |
| `hooks/useAppInitialization.ts` | Session resume, old-format migration, multi-account profile loading. `switchAccount` reloads the page to flush the query cache. |
| `hooks/useGestures.ts` + `components/RefreshIndicator.tsx` | Pull to refresh, the same on every screen (Home, Explore/Feeds/Trends, search results, Profile, Messages, Notifications): logarithmic resistance `Math.pow(diff, 0.85)`, 70 px threshold. Starts when the list is at its top and the finger goes down, also mid-gesture (scroll back up, keep going); sideways swipes are ignored. Spread `pullHandlers` on the scroller, move the content with `pullContentStyle` (or `pullY` + `pullTransition`), and put one `RefreshIndicator` next to it, above the content and below any header (`top`, `pillMinY`). Look: design "P1" (owner 2026-12-05, `docs/design/pull-refresh/`): a dotted gap whose edges get 24 px round corners as you pull — dotted `Corner` pieces cover the corners of the content below and of the header above, so no screen needs its own rounding. Covered by `tests/pullrefresh.spec.ts`. |
| `tests/` | Playwright tests with a fake Bluesky (`mockBluesky.ts`): `visual` (screenshots), `dock`, `docktap`, `layers`, `session`, `back`, `swipe`, `tabswipe`, `feeds`, `drawerdrag`, `pullrefresh`, `profile`, `settings`, `share`, `notifications`. The fake server keeps the preferences/settings the app writes (`mockBluesky(page)` returns `{ state }`: `preferences`, `notificationPreferences`, `declaration`, `writes`). |
| `hooks/useImagePreload.ts` | Preloads cover images for the next N posts to prevent black flashes. |
| `types.ts` | Canonical types: `User`, `Post`, `Comment`, `Notification`, `Conversation`, `StoryGroup`, `Tab` enum. |
| `constants.tsx` | Lucide icon re-exports, mock/fallback data, `MOCK_SETTINGS_STRUCTURE` (6 declarative categories, `isFunctional` flag, `atpType`/`atpKey` for AT Proto preference mapping). |
| `utils/richtext.tsx` | `linkifyText(text, onHandleClick?, facets?, onTagClick?)` — facet-aware (byte offsets via TextEncoder) or regex fallback. `extractProfileLinks(description)` → `{ cleanBio, links }` for the Links drawer. |

### Profile card → full profile

Header design round 4 "A · Tight" (owner 2026-12-08, `docs/design/profile/options-4.png`; no glow, no "followed by"; owner's adjustments 2026-12-08: side margins 18 px (`px-[18px]` in both the card and the profile), name 22 px, stats box 48 px, photo 80 px): on the left line 1 is the name (22 px; the pill keeps the app's size) and the standard handle pill (`UserHandle`) **taking turns in the same 24 px line**, sliding up every 5 s (`animate-name-turn` / `animate-pill-turn`, keyframes `nameTurn`/`pillTurn` in `index.html`; without the animation only the name shows); a tap on either opens the identity drawer (`[data-profile-name-row]`, aria-label "Identity details"); 8 px below, the stats box, 48 px (`[data-profile-stats]`, numbers 14 px, labels 8 px, each a button: Posts → the Posts tab, Followers / Following → their drawers); the photo on the right exactly as tall as both (80 px, 16 px from the stats, `[data-profile-avatar]`); the action row, 32 px tall (`PROFILE_ACTION_BUTTON` squares + `profileMainButton`); then the bio **only if there is one — never a made-up one** (`[data-profile-bio]`, 11.5 px, 3 lines ending in "…"; a tap anywhere opens it whole, a link / @handle / #tag opens that instead; links are also in the Links button). Tabs (`components/ProfileTabsBar.tsx`): all show their icon, only the active one its name (`aria-pressed`); changing tab slides the white pill (`[data-tab-pill]`) to the new one while the names fold/open on the same curve (every width set by hand from hidden copies, 380 ms); **changing tab is not a back step** (owner 2026-12-08: back returns to what was before, never to the previous tab); scrolled, the tabs join the top bar's glass. **Another tab always starts at its top** (owner 2026-12-08): past the header, changing tab scrolls back to where the tabs just join the top bar (`tabsJoinAt`, measured from the header above them — the sticky tabs' own `offsetTop` follows the scroll once stuck); above that nothing moves. **Feeds / Lists tabs** (owner 2026-12-08): a feed opens its details (`onFeedInfo` → FeedInfoModal: Save, Pin, like, share); a list opens `components/ListInfoDrawer.tsx` (`selectedListInfo` in `App.tsx`, back step `listInfo`, in `closeOverlays` and `isOtherDrawerOpen`): the Library's `ListView` (details + accounts; mine editable) with Save / Pin to Home for a curated list (`setListSaved`, `savedFeedsPrefV2` type `list`) or Mute accounts / Block accounts for a moderation list (`setModListMuted` / `setModListBlocked`). **Pinned post:** the Posts tab asks `getAuthorFeed` with `includePins` and Bluesky sends the pinned post first (`reasonPin` → `post.isPinned`, a "Pinned" badge, `[data-pinned]`; its second copy further down is dropped). The post menu's Pin / Unpin (`setPinnedPost` in `services/atp.ts`) changes only the profile record's `pinnedPost` and writes the rest back as it is (an older version wrote the profile view's image addresses over the avatar/banner blobs). **Followers / Following** (`components/FollowsDrawer.tsx`, owner 2026-12-08): two separate drawers with a title, no tabs, in the "New message" look (search field; the people in one rounded box that scrolls inside itself, `[data-follows-list]`); people I follow come first (Followers: `getKnownFollowers`, complete; Following: moved up as pages load). `tests/profile.spec.ts`.

`components/ProfileSummary.tsx` (name + handle pill, avatar, stats, action row, bio) is used by both the profile card (`UserCardModal`) and the full profile (`ProfileTab`), so dragging the card up / tapping its avatar only stretches it to full screen: nothing moves (checked frame by frame; under 1 px). Keep both in sync: the card's content top while navigating (`pt-[35px]` + 24 px handle + 1 px border) = the profile's (52 px bar + 8 px). The card's "more" button folds away (on the profile it is in the top bar, 48 px left of the bell). DID / PDS host appear only in the card and in the identity drawer the handle pill opens. The profile's top bar shows the name only after scrolling past the big one. Under the card a solid filler in the card's black (`[data-card-underlay]`, `#0a0a0a`, pure black while it becomes the profile) covers the gap while it is dragged up / grows (owner 2026-12-08: it was see-through). `tests/profile.spec.ts`.

### FeedItem decomposition

`components/FeedItem.tsx` delegates to three focused sub-components:

- `components/ActionButton.tsx` — single interaction button (memoized) with haptic feedback
- `components/PostActions.tsx` — full right-side action bar, composes `ActionButton`
- `components/ImageGallery.tsx` — touch-swipe multi-image viewer with dot indicators

### Swiping between posts

`hooks/useSwipePager.ts` handles TOUCH swipes in the three vertical feeds (home, profile post viewer, search post viewer): it turns scroll-snap off during the gesture and animates the settle itself, because browsers don't allow changing scroll-snap's speed. Mouse wheel, keyboard and `scrollTo` still use native scroll-snap. Tuning values are in `config.ts` (`FEED_SWIPE_*`). Decisions use the finger's movement, not the scroll position (a swipe can interrupt the previous animation). Elements that must not start a swipe: `.progress-bar-container` or `data-no-swipe`.

**Horizontal swipes** (`hooks/useTabSwipe.ts`, wired in `App.tsx`) move **only between the tabs of the page on screen**, never between pages (owner, 2026-12-06: Home → last profile tab took 11 swipes; pages change with the dock): Explore → Feeds → Trends, Messages All → Unread → Requests, Profile Posts → Replies → Media → Feeds → Lists (via `ProfileTab`'s `swipeRef`: only one tab's content exists, so it slides out and the next slides in). Past the first tab the side menu opens, past the last one the notifications panel; Home has no tabs, so right = menu, left = notifications. Each page's `subTabMover` returns a mover, `'edge'` (no tab that way → the panel) or null (swipes off there, e.g. a post viewer or the Messages search is open). The browser can't do it alone (the feed takes every touch with `touch-action: none`, and the Search sections and the menu are not pager pages), so the hook follows the finger and a "mover" settles it: the Search sections (`SearchTab.subTabMover`, panes slide with the CSS `translate` property), the Messages/Profile content, or the side menu / notifications panel (`panelMover`). It sets `touch-action: pan-y` on everything inside the pager except horizontal strips (`.overflow-x-auto/-scroll`), which keep their own swipe, as do `[data-no-tab-swipe]` (multi-photo galleries) and `IGNORED` elements. In an open chat there are no tabs, so a swipe opens the menu / notifications. Off in focus mode and with the menu/notifications open; even then the pager keeps `touch-action: pan-y`, so the browser never pans it to another page by itself. **The pager is `overflow-x-hidden`** (owner 2026-12-07: a swipe sometimes still changed page): a finger or a sideways wheel can't scroll it, only the app (`scrollLeft` in `scrollToPage`). Before, a sideways swipe on a strip that couldn't scroll (e.g. Explore's topic bar) was passed on by the browser to the pager (`tabswipe.spec.ts` "never moves to another page"). Covered by `tests/tabswipe.spec.ts` (+ the chat case in `messages.spec.ts`).

**Tapping the dock icon of the page on screen** (`handleDockSameTap` in `App.tsx`; owner, 2026-12-06) first closes any open drawer, then whatever is open inside the page (Explore: post viewer / search; Messages: chat, then its search; Profile: post, then someone else's profile → its top → refresh it → mine), **never going to another page**. After that, one step per tap (`utils/dockTap.ts`): scrolled down → back to the top → refresh this tab (with the pull-to-refresh look, `useGestures().refresh`) → the page's first tab (Explore / All / Posts) → top if it was scrolled → refresh → refresh... Each page gives its `dock: DockLevels` (tab, isAtTop, scrollToTop, refresh, goFirstTab); Home has one tab (the feed, top = first post). Changing page starts the steps again. The back button/gesture still returns to the previous page. `tests/docktap.spec.ts` + the dock case in `messages.spec.ts`.

Keep `FeedItem` props stable (`useCallback`): otherwise every mounted post re-renders mid-swipe. Off-screen posts pause their animations (`animationPlayState`). `tests/swipe.spec.ts` covers it; on a busy computer quick swipes can arrive late, so its `quickSwipes` helper checks their real timing and retries.

### Feed post edges

On phones the feed's height is rarely a whole number of screen pixels (e.g. 783 css px × 2.625 = 2055.375), so the next post's first pixel row used to show as a line under the active one, near the timeline. Each `FeedItem` covers its own top 1 px with a black strip (`[data-edge]`, `z-[80]`); keep it (a black shadow/z-index on the active post did not cover it). Don't use `clip-path` for it: phones repainted the whole post on every frame of the full screen animation and it flickered (owner, 2026-12-05). The photo's slow pan (`animate-pan-image`) is paused in full screen, never removed: removing it made the photo jump in and out. Likewise the horizontal pager (`mainScrollRef` in `App.tsx`) never switches its overflow in full screen: switching `overflow-x-auto` ⇄ `overflow-x-hidden` made phones redraw every tab, and photos/text posts flickered when leaving full screen. It is always `overflow-x-hidden snap-x snap-mandatory` (2026-12-07, see *Swiping between posts*). Check with `devices['Pixel 7']` and the bottom rows of a screenshot.

### Coming back after a reload

Phones often reload a page that sat in the background. `utils/resumeState.ts` keeps the home feed (type, URI, title) and the post on screen in `sessionStorage` (this tab only; a new tab starts at the top). On start `App.tsx` reads it, shows the saved feed without refetching (`useTimelineQuery(..., refetchOnMount = !isResuming)`) and scrolls back to the post once the feed is on screen. The saved query cache keeps dates as dates (`serialize`/`deserialize` in `index.tsx`); change `PERSIST_BUSTER` to discard every saved cache. `tests/resume.spec.ts`.

### Virtual rendering

The vertical feed renders only **±2 posts** around `activeFeedItemIndex` (max 5 `FeedItem` nodes mounted at once). Do not bypass this — it prevents OOM crashes on long scroll sessions.

### Fullscreen / Focus Lock

A single tap on a video (or text post) plays/pauses only after `DOUBLE_TAP_MS` (280 ms, `config.ts`), so a double tap likes without cutting the video; the pause icon shows at once (`pendingPause` in `FeedItem`), owner 2026-12-06 (`tests/swipe.spec.ts`). Hold the finger **still** 400 ms → Focus mode (headers/dock hide). The dock hides with `transform`/`opacity` only and keeps its 56 px height (`data-hidden` is set while hidden): animating its height resized the feed every frame and made the like button and caption flicker. Moving more than `LONG_PRESS_MOVE_TOLERANCE_PX` (10 px) cancels it, or ends it if it had started, so it never mixes with swipes or pull to refresh. Hold 3 s → Focus Lock (locked until explicit exit). Uses `aspectRatio` from `Post` for container sizing with `object-cover`. Managed via `isFullScreenHeld` / `isFocusLocked` in `useAppStore`.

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

### Post menu (three dots, `components/ContextMenuDrawer.tsx`)

Design "R2 without titles" (owner, 2026-12-04), top to bottom: 4 quick tiles (Save, Translate, Copy text, Hide) → playback card → for **someone else's post**: more/less like this, rows (mute thread, mute words & tags, mute @handle) and a red group (block, report); for **my own post** (`post.author.id === agent.session.did`): Pin to profile + Who can reply (L1 choice, writes a threadgate), then Delete. Rows reuse Settings' `SettingRow` with `plain: true`. The playback card (design "X3", owner 2026-12-04) is a 2-column grid of categories, each a small name over an L1-style segment (`Segment`/`Category`): **video** = Speed (0.5×/1×/1.5×/2×) · Quality (Auto/HD/SD, always one chosen) · When it ends (Repeat/Next) · Picture (Fill/Fit + a separate square Full screen button); **photo** = After 6 seconds (Stay/Next) · Picture + Full screen; **text** = After 6 seconds · Screen (Full screen). Repeat and Next are one setting (`autoScroll`), never two switches. Playback choices are device settings (`utils/deviceSettings.ts`: `playbackRate`, `videoFit`, `autoScroll`, `videoQuality`) applied to every post by `FeedItem`/`useVideoPlayback` (no speed badge on the post: the owner didn't want it); Next moves on when a video ends or after `AUTO_SCROLL_STILL_MS` on a photo/text, Repeat loops videos. Full screen is exactly the long-press focus lock (`setIsFullScreenHeld` + `setIsFocusLocked`), started while the menu slides away; no browser full screen (`requestFullscreen` resized the page and made it jump). Auto scroll keeps working in focus mode. "Show more / less like this" answers with only a reaction face picked at random from 8 per answer (design "S2", owner 2026-12-05: eyes, brows and mouth only, no circle, glowing blue for more / light gray for less, 96 px, 24 px above the menu's top edge, the like heart's `animate-heart-beat`; `FeedbackFace` + `components/reactionFaces.ts`, generated from the approved mockups), then the menu closes; "less" hides the post only after the animation. Hidden posts come only from Bluesky's `hiddenPostsPref` (`useHiddenPostUris`, also in profiles and search), so Unhide in Settings brings them back at once. Bluesky settings are re-read on every app start (`isSettingQuery` in `index.tsx`). `tests/settings.spec.ts`.

### Share drawer (`components/ShareDrawer.tsx`)

Design: owner 2026-12-06, `docs/design/share/options-5.png` (main + Share to), `options-6.png` Q1 (QR) and `options-7.png` (views, keyboard, See more). Opened from a post's share button (`label="Share"`) or a profile's Share. Look: design "S2" (owner 2026-12-06, `docs/design/share/options-9.png`): the post menu's style — its glass (`bg-[#0a0a0a]/60`, `rounded-t-[35px]`, small handle), `rounded-xl bg-white/5 border-white/5` cards, small bold text, grey icons, no title on the main view (sub views have a small ← title ×); the search (dark `bg-black/25` field) and the people grid share one card (grid avatars 56 px, `GRID_AVATAR`; See more's rows keep 34 px); See more's rounded list card scrolls inside itself (`[data-share-list]`) so its corners stay; app tiles are the menu's 60 px tiles. One glass sheet: what is shared → search people → 8 px → a 4 × 2 grid of people (whom I chat with, then whom I follow; typing searches Bluesky; multi-select); **people who don't take messages from me are never shown** (owner 2026-12-06; `shareLock` / `messageLock`); with more than 8 the 8th place is "See more" (design "M1", owner 2026-12-06, `docs/design/share/options-10.png`: the next 3 people's faces stacked in a grey circle + a white "+n" badge) → Copy link (turns green "Link copied" for 2 s) → "Share to… / Other apps" and "QR code" → message + Send (grey while nobody is picked, "Send (n)", then "Sent" and it closes). **Send is a real DM** to each person (`sendDirectMessage` in `services/atp.ts`: `getConvoForMembers` + `sendMessage`): a post goes as `app.bsky.embed.record` (the message text may be empty), a profile as its link with a link facet (DMs can only embed posts); people it failed for stay picked with a notice. Links are bsky.app (`utils/share.ts` `postLink`/`profileLink`). **"Share to", "QR code" and "See more" are views of the same sheet, never a second sheet** (owner 2026-12-06, `View` + `goTo`): the content slides sideways (`share-from-right/left` keyframes) and the body's height animates to the new one (`useLayoutEffect` on `view`); each is a back step (`shareSub`); back, Escape, the ← and pulling the sheet down return to the main view (`useSheetDrag(..., stay = true)` springs it back instead of closing). See more = a long list (`PersonRow`, round checks) with the search on top, the picked people as removable chips, and message + Send; picks are kept going back. **Keyboard:** `hooks/useKeyboardInset.ts` (visual viewport) lifts the whole sheet above the on-screen keyboard (padding on the root) and the preview folds away while the search has focus. Share to = post preview, Recent (the last 2 apps used, this device, hidden the first time), All (WhatsApp, Telegram, X, Facebook, Threads, Reddit, LinkedIn, Email, SMS — `SHARE_APPS`; Messenger left out, its web share needs an app id). **Only the link is shared, never the post's text** (owner 2026-12-06, also in the system menu). In an Android browser WhatsApp/Telegram/X open with an `intent://` address (`androidIntent`: the installed app opens directly, otherwise the web page); the others open their web share page (a web page can't list the installed apps; Chrome incognito always asks before leaving to an app), "All apps" = the system share menu (`navigator.share`, `@capacitor/share` in the Android app; hidden where neither exists). QR (`utils/qrCard.ts`): card in the post photo's colors (`cardColors`; the color is read as the drawer opens and the card stays invisible until it is ready, `useAvatarColorState`, so it never shows another color first), author centred, classic black squares (`qrcode` package), the solid SkyReels cloud + name below; Download / Share image draw the same card on a canvas (3×, `drawQrCard`; browser download / `navigator.share` with a file, Android app: `@capacitor/filesystem` Documents/SkyReels + share). `tests/share.spec.ts` (fake server: `getConvoForMembers`, `sendMessage` recorded in `writes`).

### App icon suite (`components/AppLogo.tsx`)

Owner 2026-12-06 (`docs/design/share/logos-2.png`), all from the login page's cloud (lucide "cloud" path, `CLOUD_PATH`): **main** = blue → violet gradient tile (`#3b82f6` → `#7c3aed`) with the cloud as a white outline (login page, app icon, favicon); for small places **black** / **white** tiles and the **cloud** alone (`currentColor`), each solid or outline (`<AppLogo variant outline />`, `<Cloud />`). The outline gets thicker below 30 px. `scripts/make-icons.mjs` writes `public/favicon.svg`, `icon-192/512` (.png/.webp), `icon-maskable-*`, `apple-touch-icon.png` and the Android launcher icons (adaptive background = the gradient in `drawable/ic_launcher_background.xml`); rerun it after changing the logo, and bump `CACHE_NAME` in `public/sw.js`.

### Notifications (tapping one, `onNotificationClick` in `App.tsx`)

Owner 2026-12-06. A notification's **photo** always opens that person's card (`onUserClick`, `[data-notif-avatar]`). **Follow** → that person's card over the notifications panel; expanding a card (`handleNavigateToProfile`) hides the panel, the comments drawer and a post open on the Profile page too (they covered the profile), so back returns to the page it was opened from with the card over the panel. **Like** on my root post → the post (Profile page viewer). **Like on one of my replies / a reply to me** → `getReplyContext(uri)` (`services/atp.ts`) finds the thread's root and the path of replies; the root opens behind (Profile page viewer) and the comments drawer in front at that reply's level: `commentFocus` (store) → `CommentDrawer` loads with `getPostCommentsAt` (reads deeper levels when needed) and slides in one level at a time, each its own back step (`markNewStep` in `services/backNavigation.ts`); the reply is marked (`[data-focused]`) and centred. Back: level by level → root level → drawer closed → post closed → the notifications panel. The panel closes in the same render as what opens, so back returns to it. `tests/notifications.spec.ts`.

### Explore (`SearchTab` Explore section, `services/exploreTopics.ts`, `components/ExploreTopics.tsx`)

Owner 2026-12-07 (`docs/design/explore/`: layout "E6" options-1, topics "C2" options-2, bar "V3" options-3, header "H2" options-4, topics list "K4" options-5). **Content:** not Bluesky's "Discover" feed any more (it was mostly the most liked posts, like "catch up"): photos and videos from community feeds, hand-picked per topic in `EXPLORE_TOPICS` (19 topics: Nature, Photography, Art, Animals, Food, Science, Travel, Architecture, Fashion, Movies, Books, Gaming, Space, Music, Society, Politics, News, Technology, Sports; chosen 2026-12-07 from `getPopularFeedGenerators` searches checked against real data: mostly media, mostly few likes — a keyword search alone brought wrong feeds. Text-heavy topics lead with their most visual feeds (political cartoons, concert photos, protest videos...); News, Technology and Sports still bring few photos and say so, `fewMedia`). "Mix" (default) reads the first 2 feeds of every topic in Mix (1 each above 8 topics). `loadExplorePage` reads the next page of each feed in parallel (per-feed cursors; a failing feed is skipped, all failing throws), keeps photos/videos, and takes them in turns (one per feed) so no feed fills the screen; each post keeps `exploreSource`. **Loading (owner 2026-12-07: the first visit showed nothing until pulled down):** each feed may take `FEED_TIMEOUT_MS` (8 s) — a slower one is skipped and asked again on the next page; no session yet throws; a first page that comes back empty is asked again by itself (`EXPLORE_EMPTY_RETRY_MS`), and opening Explore while it is empty starts a fresh load (`isOnScreen` prop). `tests/explore.spec.ts` "fills in by itself". The account's moderation applies, and posts it would cover with a warning are left out. **Look:** the E6 mosaic — rounded `rounded-xl` tiles with 6 px gaps, a 2 × 2 tile every 12 (left at 0, right at 7, `exploreTileSpan`), the author + likes on each and the feed's name as a small label on top (`[data-explore-source]`: opens that feed's details, `getFeedInfo`). **Header ("H2"):** the grid starts below the header (`pt-[52px]`) and the first photos' colors glow, blurred, behind it (`ExploreGlow`, `[data-explore-glow]`, a layer of its own behind the Explore pane, moved with its scroll and pull) so the glass buttons never sit on black; it scrolls away with the content, then the content passes under the buttons — no glass band across the header (owner). It fades out (300 ms, like the header's background) when leaving Explore for Feeds/Trends or the search, and back in; during a finger swipe from Explore it fades with the finger (gone by 40% of the way, `subTabMover`). **Topic bar** (`ExploreTopicBar`): glass, floating over the content right above the dock — **the dock is never changed** (owner) — shaped like the top tabs pill: the chosen topic with its name, the others only an icon, then "Choose topics". The bar holds Mix + the **pinned** topics; when the chosen topic's name doesn't fit, it shows only its icon (the bar never scrolls). **Topics list ("K4", `ExploreTopicsSheet`, a back step; `isExploreTopicsOpen` in the store so it counts in `isOtherDrawerOpen` and blurs the menu/bell; drawn through a portal on `document.body`, over the dock):** no title or description (it explains itself); two rounded cards 8 px apart (owner 2026-12-07): pinned topics, then the rest, each group in the list's `order` (alphabetical until changed; the bar follows it too); every **pinned** row has a drag handle on the left (owner: only pinned topics are reordered; always there, no edit mode; pointer events, `[data-no-sheet-drag]`); the list scrolls inside a `rounded-xl` box so the cut edges stay rounded while scrolling (owner 2026-12-07); unpinned rows keep the same empty room (`HANDLE`, 4 px closer to the icon) so icons and names line up; column titles are centred over their buttons. One row per topic with a pin (in the bar; at most `pinLimit(screen width)`, 7 on a 390 px phone, counted as "Bar n/7") and a switch (in Mix; at least one stays) — independent. Unpinning the topic on screen goes back to Mix. Stored on this device (`skyreels_explore_topic_choices` `{pinned, mix, order}`; the older `skyreels_explore_topics` list is read once as both). `tests/explore.spec.ts`.

### Trends tab (`components/NetworkPulse.tsx`, `services/networkPulse.ts`)

Design "A" (owner 2026-12-08, `docs/design/trends/options-1.png`): the old look, **only real numbers** (the old Capacity 42% / Health 99.9% / "814 PDS" were invented and are gone). Network card: actions per second now (records created, counted from Jetstream's live stream over 3 s, only while Trends is on screen), "vs 24h avg", and a 24 h chart — Jetstream keeps about a day and replays it from a `cursor`: one 1 s slice per hour (`sampleAt`, `loadNetworkDay`), kept on this device (`skyreels_network_day`), so a later visit only reads the new hour (~5 MB the first time). Below, three smaller signal cards (owner: icon on the right, the bottom line in the icon's color, `[data-network-signal]`): Latency (to your server), Servers (active PDS) and Accounts, both from the relay's `com.atproto.sync.listHosts` (kept 6 h). Trends come from `app.bsky.unspecced.getTrends` (`TrendRow`): status chip (Hot / Rising / Peaking / Cooling / Fading), posts, category, age and the faces of who is posting; tapping one searches it. `tests/trends.spec.ts` (a fake Jetstream through `page.routeWebSocket`).

### Dock icons (`components/NavButton.tsx`)

Design "S1" (owner 2026-12-08, `docs/design/dock/options-4.png`; the dock's shape never changes): thin outlines (`strokeWidth` 1.75, grey) on the pages you're not on, solid white on the page on screen (`SOLID`: lucide's shapes filled, since lucide draws outlines only), no glow; the grey square stays; Create's plus is 22 px / 2.75. **The red dot on Messages** and the side menu's Messages badge (the number) count only unread messages in accepted conversations that aren't muted — **never requests** (owner 2026-12-08); the dot shows also when Messages is the page on screen (`[data-dock-dot]`): `useUnreadChatsQuery` (a number: `countUnreadChats` in `services/chat.ts` → `listConvos({ readState: 'unread', status: 'accepted' })`, + demo chats when on; `countUnread` is the shared rule), asked again every minute and when the app comes back; `ActivityTab` sets it at once from its list (opening a chat marks it read) and asks again 3 s later; a message arriving in the open chat is marked read too. `tests/messages.spec.ts` "red dot".

### Feeds tab topics (`FeedsTopicIsland` in `components/ExploreTopics.tsx`)

Design "D3 · Island" (owner 2026-12-07, `docs/design/feeds/options-3.png`): the Feeds tab keeps its Featured / Popular layout; above the dock (never changed) floats a small glass capsule with only the chosen topic's icon and name (`[data-feeds-island]`; owner 2026-12-08: no feed count, no arrow, no black fade under it). Tapping it or dragging it up slides it down behind the dock and slides up a 4-column grid from behind the dock like a drawer (owner 2026-12-07: the island's wrapper clips at the dock's top edge, `overflow-hidden`; the grid drags down with `useSheetDrag`; `aria-label "Feed topics"`): All + the 19 Explore topics (`EXPLORE_TOPICS`); choosing one, tapping outside, dragging the grid down, Escape or back shrinks it. The grid is a back step (`useBackOverlay('feedsTopics')`); `isFeedsTopicsOpen` (store) is **not** in `isOtherDrawerOpen`: it is part of the page, so the menu/bell and the header stay sharp (owner 2026-12-08). It closes by itself when the tab, the search or the page changes (`isOnScreen`). Popular is sorted by subscribers, most first (owner 2026-12-07). **All** = Bluesky's popular feeds (as before: first 4 Featured, the rest Popular); **a topic** = its hand-picked Explore feeds as Featured + `getPopularFeedGenerators` searched by its name as Popular (`getTopicFeeds` in `services/atp.ts`, throws; pages with its cursor). The topic is kept on this device (`skyreels_feeds_topic`), separate from Explore's. `tests/feeds.spec.ts`.

### Feed details drawer (`components/FeedInfoModal.tsx`)

Design "H2" (owner 2026-12-07, `docs/design/feed-info/options-3.png`) with round 4's content (`options-4.png`; the owner kept H2's minimal flow look), opened by every feed's info button (`setSelectedFeedInfo`). Top: photo, name, the creator (avatar, name, @handle → their card, `handleCreatorClickFromFeed`) and a round ❤️ with the likes (tap = like/unlike the feed, `likeFeed`/`unlikeFeed`, optimistic). Description (13 px). One row of facts, no long phrases (owner): **Status** (`isOnline`/`isValid`: Online / Offline / Broken) · **Created** (record `createdAt`, else `indexedAt`) · **Made with** (`feedServiceName`: SkyFeed, Graze, Bluesky or the host). Bluesky gives no subscriber count, only likes (on the heart). **"How it works"** is closed until "Show details", then everything at once (owner): the flow **Sources ↓ Includes ↓ Excludes ↓ Order**, then the summary sentence under it, small and grey (`[data-feed-summary]`, owner) (design round 8 "B · M3", owner 2026-12-07, `options-8.png`): each a `bg-black/20` box with its small title outside, top left, and the down arrow centred between boxes (both ways: horizontally, and in the gap between the two boxes); inside, chips only, packed so no row keeps room another chip fits in (`Packed`: first fit, only CSS `order` changes, never a size — owner). The rules come from `describeFeed` in `utils/feedRules.ts`, which holds **every piece of information the rules have** (owner): SkyFeed's `skyfeedBuilder.blocks` are run like SkyFeed does (input adds posts, regex/remove filter everything so far, `stash` sets the list aside and starts an empty one, `pop` adds it back, sort) so a feed can have groups of sources with their own conditions; what all groups share is said once. A group with rules of its own gets a colour (`SOURCE_COLORS`): the same 2 px line on the left of its source chips and of its rules (`[data-feed-mark]`, owner: one look for both; never numbers or a legend — the owner didn't understand them). A rule with a colour applies only to the source of that colour; one without colour, to all. Groups that differ only by their words are merged; posts added one by one are "Pinned post" sources. Wording: "All of Bluesky" (SkyFeed's firehose: every new post on the network, any server), a list = its name or "A list of accounts", "Matching words n", "Labels n", "Text pattern" (a regex that can't be read as words; SkyFeed turns an apostrophe into a separator, `regexWords` puts it back: "you've"). **Anything with more to say has a › and opens a view of the same sheet** (`SubView`, a back step `feedSub`; the content slides 16 % sideways in 260 ms, and any change of the sheet's height — a view, a list loading, Show details — moves only its top edge with a transform on a wrapper (`sheetRef`, `RESIZE_MS`), never by animating `height`, which made the views feel slow (owner 2026-12-07)). Each view starts with the same card: picture, name, how many (accounts / words), "by @creator" — no description (owner): words (`WordsPane`, where it looks, a "Find a word" search above 12), a list's accounts (`ListPane`, `getListPage`, "Find an account"), an explanation (`InfoPane`: All of Bluesky, a pinned post, the facts below); long words / accounts scroll inside their own rounded box (`[data-feed-scroll-box]`) under a search that stays put, with Share's bottom room (owner); accounts open their card, a source feed opens its details. Names come from `getFeedDetails` (`feedRuleRefs` → lists, profiles, posts, feeds). A list of up to 100 is read whole and counted by the accounts it really shows (Bluesky's `listItemCount` also counts deleted/deactivated/blocked ones: "5" for a list showing 1); `getListPage` does the same when the list fits in one page. **Leaving the drawer** for a profile, another feed or the report sheet keeps how it looked (`leaving()`: details open, the view, its scroll, the like) on the feed object the back history holds (`__feedInfoUi`), and details are cached per feed, so back shows the drawer exactly as it was. Graze publishes only its order (`social.graze.feed.order`), other services nothing → a lock line. Under it, only when true, rows that open their explanation: "Listens to Show more / less like this" (`acceptsInteractions`), videos only (`contentMode`), labels on the feed. Actions: Save (grey like Pin, white once saved — owner 2026-12-07) · Pin to Home (`togglePinFeed`, blue once pinned) · Share (the Share drawer with the feed on top: `shareTarget` type `FEED`, `feed` prop, sent as a link) · Report (red flag, straight to the report drawer). Bottom room = Share's (`16px + safe area`) in every view (owner: no empty space at the bottom). `tests/feeds.spec.ts` "feed details drawer".

### Library drawer (`components/LibraryDrawer.tsx`)

Owner 2026-12-08 (`docs/design/library/options-1.png`: "A · Tiles" for Saved / Likes / Lists, "B · Rows" for History). Opened from the side menu's Saved / Likes / Lists / History rows (that order, owner 2026-12-08) (`handleLibrarySelect` → `libraryInitialTab` + `libraryOpenId`). One glass sheet like Settings (`bg-[#0a0a0a]/75`, `rounded-t-[35px]`); top: manage (left, `aria-label "Manage"`), the tabs (`LibraryTabs`, role tab: icons in a glass capsule, only the active one named, the white pill slides — changing tab is **not** a back step), close (right). Tabs:
- **Saved** = Bluesky's own bookmarks (`app.bsky.bookmark.*`: private, the same as in the official app; `getBookmarks` / `createBookmark` / `deleteBookmark` in `services/atp.ts`). The post menu's Save tile uses them (`handleToggleBookmark` in `App.tsx`, optimistic; `Post.isBookmarked` from `viewer.bookmarked`, overridden in this session by `bookmarkedPosts`).
- **Likes** = `getActorLikes` (only your own).
- Both are a 3-column grid of rounded tiles (`[data-library-tile]`; text posts as small glass cards), loading more as you scroll. All / Photos / Videos / Text is a glass pill floating at the bottom, text only (`FilterPill`, radiogroup "Show", like Explore's topic bar; hidden in manage). A filter covers **everything** saved/liked, not only what is loaded: while it has fewer than `FILTER_ENOUGH` (15) matches, older pages are read one after another (at most `FILTER_SEARCH_PAGES` = 20 at a time, "Looking further back for …"; scrolling on lets it look further) (owner 2026-12-08).
- **Lists** = My lists (`getMyLists`, + "New list" inline) and Saved lists (other people's lists in `savedFeedsPrefV2`, `getSavedLists`); a list opens its accounts in the same sheet (`openList`, a back step `libraryList`; `getListMembers` gives each account's listitem uri). **A list of mine can be edited there** (owner 2026-12-08): the pencil edits name + description (`updateListDetails`: rewrites only those in the list record), "Add people" searches accounts (Add / Added, `addToList` writes a listitem), each account has Remove (`removeFromList`). A new list opens at once, to add people. Others' lists are read only.
- **History** = rows grouped by day (Today / Yesterday / weekday / date), **kept only on this device** (`utils/viewHistory.ts`, localStorage `skyreels_view_history`, last `HISTORY_MAX` = 500, a light summary per post): `FeedItem` records a post after `HISTORY_SEEN_MS` (1.5 s) on screen; "Keep history" switches it off (`skyreels_history_off`). A row opens the post fresh (`getPostByUri`).

**Manage** removes something different in each tab and says it: Saved → only the bookmark goes; Likes → unlike (deletes the like record); Lists → − on my list asks first (`Confirm`) and deletes it from my profile (+ its member records, as Bluesky does), − on a saved list just un-saves it; History → remove the selected, or "Clear all history" (asks first). Layout (owner 2026-12-08): a sideways swipe on the content changes tab (not in manage / an open list), and the content slides like a tab change; the content scrolls inside a `rounded-xl` box (`[data-library-scroll]`, children never shrink) so its corners stay round; entering manage moves nothing (the note stays) and its header is a 3-column grid so "Select" is centred. Opening a post (tile or row) closes the Library and shows the post on the Profile page's viewer (`handleOpenLibraryPost`); back returns to the Library on the same tab (the drawer remembers its tab unless `libraryOpenId` changed). With a post open, the Profile page's `subTabMover` answers `'edge'`, so side swipes still open the menu / notifications. `tests/library.spec.ts` (fake server: `mockBluesky(page, { library: true })` adds 2 bookmarks, 2 likes, 2 lists of mine and `SAVED_LIST`).

### Report drawer (`components/ReportDrawer.tsx`)

Every "Report" in the app (post menu, a reply's menu in the comments, an account's menu, a chat message's long-press menu) calls `setReportTarget({ kind, subject, collection?, preview, demo?, onReported? })` from the store and closes its own menu. Design "R1 compact" (owner 2026-12-05, `docs/design/report/options.png`): one glass sheet, steps fold into a line with "Change": 1 category → 2 reason (Bluesky's own lists, `utils/reportReasons.ts`, the `tools.ozone.report.defs#reason…` types; "Other" skips it) → 3 moderation service (Bluesky + labelers subscribed in Settings that take this kind of report, `serviceAccepts`; chosen automatically when only one; messages always go to Bluesky) → 4 details (300 chars) + Send. `submitReport` in `services/atp.ts` sends it, through `withProxy('atproto_labeler', did)` for other services, with the older `com.atproto.moderation.defs` reason when a service doesn't list the new one (`reasonForService`); a missing cid is looked up. A reported post leaves the feed (`onReported`). `tests/report.spec.ts` (+ the message case in `messages.spec.ts`); the fake server records `createReport` with its `atproto-proxy` header (`state.writes[].proxy`).

### Adding a new drawer

1. Add `isXxxOpen` flag + `setIsXxxOpen` to `useAppStore.tsx`
2. Add it to the `isAnyDrawerOpen` OR-expression in `App.tsx`
3. Render `<XxxDrawer>` inside `GlobalModals.tsx`
4. Add it to the back history in `App.tsx` with `useBackOverlay` (or `useBackState` if it shows an item), **or back will skip it**
5. Close it in `closeOverlays` (`App.tsx`), **or it stays on top of a profile/chat opened from it**

### Settings (account preferences)

Everything in `components/SettingsDrawer.tsx` really works; nothing is "Unavailable". Look (design "T2", owner 2026-12-05): the post menu's see-through glass, a bit darker (`bg-[#0a0a0a]/75 backdrop-blur-3xl`, header without its own background), cards and inputs `bg-white/5`, choice boxes `bg-black/70` (owner 2026-12-05: almost black, not solid); never opaque greys like `#121212`. Each row is one of:
- **Stored on Bluesky** (shared with the official app): `services/preferences.ts` (calls, all throw on failure) + `hooks/usePreferences.ts` (queries/mutations per account, optimistic, "Couldn't save" toast on error). Actor preferences (`agent.getPreferences()`), notification filters (`app.bsky.notification.putPreferencesV2`), chat declaration record (who can DM you / add you to group chats).
- **This app's own** (`onUpdateSetting` in `App.tsx`): Hide Text-Only Posts (localStorage `skyreels_hide_text_only`), swipe tutorial, Edit Profile, Manage Saved Feeds, and the device settings in `utils/deviceSettings.ts` (`onUpdateSetting('device', changes)`, localStorage `skyreels_device_settings`, merged into the store's `settings`): Autoplay Videos (off → `FeedItem` pauses each video until tapped), Haptic Feedback (`services/capacitor.ts`), content languages (`Accept-Language` header on the agent) and post language (`langs` in `createPost`).
- **Links to bsky.app** (handle, email, password, app passwords, deactivate/delete): marked with an external-link icon.

Goal (owner, 2026-12-04): **every option AT Protocol / Bluesky offers must be in Settings.** When `@atproto/api` adds a preference, notification kind or setting record, add it. Besides actor prefs/notification filters/chat declaration it covers: chat alerts (`chat.bsky.notification` chat/chatRequest), push toggles per kind (Push Notifications page; SkyReels itself has no push yet), who can subscribe to your posts (`app.bsky.notification.declaration` record) and your post subscriptions, moderation services (labelers: add by handle, per-label settings, `applyLabelers` sends their DIDs in `atproto-accept-labelers`), muted/blocked accounts, moderation lists, hide-from-logged-out (`!no-unauthenticated` self-label on the profile record), replies by like count, live events, interests, birthday, email two-factor and data export (`com.atproto.sync.getRepo`). New pages live in `components/SettingsPages.tsx`; rows/sections in `components/SettingsParts.tsx`. Handle, email, password, app passwords, deactivate and delete still open bsky.app. Where they are applied: moderation (labels, adult content, muted words, hidden posts, muted/blocked accounts) goes through Bluesky's own `moderatePost` in `utils/moderation.ts`, used by `currentFeedPosts` in `App.tsx` — "hide" removes the post, "warn" sets `post.contentWarning` and `FeedItem` covers it (video paused) until "Show". It needs `post.raw` (the original `PostView`, kept by `mapPostToLocal`). Bluesky's rules: graphic media counts as adult content (hidden while adult content is off), and your own posts are never removed, only covered. Labels in tests: `mockBluesky(page, { postLabels: { portrait: ['!warn'] } })`. The fake server freezes the page clock at `NOW`; with a frozen clock the app saves its cached data on the device only once (the saver waits for time to pass), so a test that changes something and then reloads needs `mockBluesky(page, { runningClock: true })` and a ~1.5 s wait before `reload()`. Following feed options (`feedViewPrefs.home`) use `post.feedReply`/`repostedBy`/`quotedPost`. Reply order → `sortThreadReplies` (`getPostComments`). Hide badges → `UserHandle`. Who can reply / allow quotes → a threadgate/postgate record written after each new top-level post (`createPost`). Choice rows open a segmented box under the header (design "L1", 2026-12-04): every option shows its icon, the chosen one grows and adds its short name, and a line below explains it; each `Option` needs `label` (pill + accessible name), `short`, `icon`, `caption`. Picking keeps it open; tapping the header closes it. Subpages (`settingsPage` in the store) are back steps; the post menu's "Mute words & tags" opens that page. `tests/settings.spec.ts`.

### Adding a new API call

A failed call must throw, never return an empty result: TanStack Query caches (and persists) whatever is returned, so `[]` on error becomes "the user has nothing" until a later refetch (this hid the saved feeds, see `getSavedFeeds`).

1. Add the function to `services/atp.ts`
2. Add a mapper in `services/mappers.ts` if a new type is needed
3. Add a `useXxxQuery` / `useXxxMutation` hook in `hooks/useQueries.ts`

### Back navigation

`services/backNavigation.ts` keeps one real browser history entry per step (tab, feed, menu, drawer, chat, reply level...). The browser and the Android back button share it. State is registered with `hooks/useBackState.ts`: global state in `App.tsx`, local state in its own component.

- Closing something from the UI removes its step. On the root, back shows `ExitHint`; a second back exits. Steps are lost on reload.
- **Pages (owner, 2026-12-06):** changing page with the dock or the side menu (`switchToPage` in `App.tsx` → `markPageSwitch()`) adds no step: the history is rebuilt as Home's steps + the steps of the page now on screen, as it was left (`switchPage`). So back goes up inside the page (e.g. an open post, then its sections), then to Home, then the exit warning — it never replays the pages visited. Restoring a step never touches another page's own state (entries with `tab`), except someone else's profile / a post opened on the Profile page from elsewhere (`CLOSE_ON_LEAVE`), which close as back leaves them. Steps with a drawer or card open are dropped when the history is rebuilt. Page changes made by an action (opening a profile, a tag) are still normal steps: back returns to where they came from.
- **Never re-add an entry on every back** (the usual "popstate trap"): Chrome skips entries added without user interaction, so the app would close.
- **Chrome on Android (owner, 2026-12-06):** going back through history entries made Chrome play its own "previous page" animation (the whole page slid away) even when back only closed a drawer. There (`useWatcher`: `CloseWatcher` exists, Android user agent, not the Capacitor app) the steps are kept in the app, not in the history: one `CloseWatcher` receives the phone's back without moving the history, so Chrome animates nothing; the history holds only the app's own entry, and while "Press back again to exit" shows there is no watcher, so that back leaves. An Escape key also closes a CloseWatcher: it's ignored there (the drawers handle Escape themselves). No forward there. Desktop, the Android app and other browsers keep the history entries. Tests: the `android` Playwright project runs `back` + `notifications` with an Android user agent; they press back with `window.__skyBack` (only under `navigator.webdriver`).
- **An action that takes the user to another page** (a card expanded to the full profile, Message, a tag) first closes everything drawn over pages (`closeOverlays` in `App.tsx`: card, panels, menu, every drawer except the composer); each is a back step, so back reopens them as they were (owner 2026-12-07: My Feeds → feed details → list → account → full profile showed My Feeds on top). Add any new drawer there too.
- Don't call `history.pushState`/`history.back` elsewhere. Covered by `tests/back.spec.ts`, except the phone's real button/gesture, which must be checked by hand.

### Top controls layer

Menu button, notifications button, the feed pill and the back buttons next to the menu are one layer. While anything is open (`isAnyDrawerOpen`) they all use `OUT_OF_FOCUS_CLASS` (`config.ts`) — use it for any new top control, never an ad-hoc blur. They sit below every menu/drawer; only the X of the side menu / notifications panel is drawn above its panel (`isOtherDrawerOpen` decides). **Top grid:** 12 px from the screen edge, 40 px buttons, 8 px between them. Menu at x=12, y=7; back buttons next to it at `left-[60px]`; controls stacked under the menu at y=55, 103 (e.g. the paused video's play/mute in `FeedItem`); on the right the bell is at the edge and the next button (e.g. the profile's three dots) sits 48 px to its left. Never move the menu or bell to fit something. New drawers/modals must be added to `isOtherDrawerOpen` in `App.tsx`. Covered by `tests/layers.spec.ts`.

### Drawer UI pattern

All drawers follow this interaction contract: backdrop blur → slide-up (`cubic-bezier(0.32, 0.72, 0, 1)`) → swipe-to-close → Escape key → back history (see above). Opening a drawer sets `isPaused = true` in the store to pause video (Settings keeps it paused with an effect in `App.tsx`, because the menus that open it resume the video as they close).

Swipe-to-close uses `hooks/useSheetDrag.ts` (`useSheetDrag(drawerRef, isRendered, onClose)`): the drag starts only while everything under the finger is scrolled to its top, so a scrolled list first scrolls back up and then, in the same gesture, the drawer follows the finger and closes (>100 px or a flick). Touches on `.no-drag`, `[data-no-sheet-drag]` and inputs never drag. Don't put the drawer's `transform`/`transition` in a React `style` (the hook sets them inline); open/close with the `translate-y-0`/`translate-y-full` classes. `CommentDrawer` (header drag also maximizes) and `UserCardModal` (drag up opens the profile) have their own handlers with the same scroll handoff. Covered by `tests/drawerdrag.spec.ts`.

Opening starts with `useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating)` (`hooks/useOpeningSlide.ts`), never a double `requestAnimationFrame`: that made the opening late and jumpy on phones. The closed/open classes it slides between must be pre-generated for the Tailwind CDN in `index.html` (`#tailwind-drawer-classes`), or the first opening pops in.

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
| `z-[66]` | `AppDock` — above the feed and quoted post viewer (`z-[60]`), **below every menu and drawer**. New menus/drawers need `z-[70]` or more (`tests/dock.spec.ts`) |
| `z-[68]` | `MainHeader` bar (menu + notifications buttons) — same rule as the dock: below every menu and drawer (`tests/layers.spec.ts`) |
| `z-[70]` | Side menu, notifications panel |
| `z-[150]`–`z-[950]` | Drawers and modals |
| `z-[200]` | Add-account login overlay |
| `z-[250]` | Initial login overlay |
| `z-[500]` | Focus lock exit button |
| `z-[9999]` | `MainHeader` close button only: the X of the open side menu / notifications panel, while nothing else is open on top |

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
