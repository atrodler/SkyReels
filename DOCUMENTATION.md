# SkyReels — Project Documentation

> Single reference for architecture, version history, component catalog, API surface, and Android build process.

---

## Table of Contents

0. [Testing](#0-testing)
1. [Technology Stack](#1-technology-stack)
2. [Data Models](#2-data-models)
3. [Service Layer](#3-service-layer)
4. [State Management](#4-state-management)
5. [Custom Hooks](#5-custom-hooks)
6. [Component Catalog](#6-component-catalog)
7. [UI Patterns & CSS Conventions](#7-ui-patterns--css-conventions)
8. [Auth & Multi-Account](#8-auth--multi-account)
9. [Caching & Offline](#9-caching--offline)
10. [Android / Capacitor Build](#10-android--capacitor-build)
11. [Version Changelog](#11-version-changelog)

---

## 0. Testing

`npm run test:ui` (Playwright, `playwright.config.ts`) builds the app and tests it on port 4317 against a fake Bluesky (`tests/mockBluesky.ts`): no real account or data is used.

| Spec | Covers |
|---|---|
| `visual.spec.ts` | 17 screens × mobile and desktop, compared with approved screenshots (`tests/__screenshots__/linux/`; skipped on Windows/macOS, where fonts render differently) |
| `dock.spec.ts` | The bottom bar receives taps on normal screens and never covers menus or drawers |
| `session.spec.ts` | Token renewal, expired sessions, account switching and logout never act as the wrong account |
| `back.spec.ts` | Back/forward through tabs, drawers, chats, replies and feeds; exit warning |
| `swipe.spec.ts` | Swipes between posts and the gestures they must not break (double tap, long press, galleries, pull to refresh) |

Not covered: animations, video playback, open chats with messages, populated lists, the phone's real back button.

## 1. Technology Stack

| Layer | Technology | Version | Notes |
|---|---|---|---|
| Runtime | React | 19.2 | Functional components, hooks only |
| Build | Vite | 6.2 | `@vitejs/plugin-react` |
| Language | TypeScript | 5.8 | `ES2022` target, `bundler` module resolution |
| Routing | react-router-dom | 7.9 | `HashRouter` required for Capacitor `file://` |
| Icons | lucide-react | 0.555 | Re-exported via `constants.tsx` with safe fallbacks |
| Video | hls.js | 1.5 | HLS adaptive streaming for Bluesky video embeds |
| Data Fetching | @tanstack/react-query | 5.90 | Infinite queries, optimistic mutations |
| Offline Cache | query-async-storage-persister + idb-keyval | 5.90 / 6.2 | IndexedDB-backed persistence, 24 h gcTime |
| API | @atproto/api | 0.18 | `BskyAgent` for all Bluesky API calls |
| Native Bridge | @capacitor/core + plugins | 8.2 | Haptics, StatusBar, SplashScreen, back button |
| State | React Context (`useAppStore`) | — | Single context provider wrapping the entire tree |

---

## 2. Data Models

### `User`
```typescript
interface User {
  id: string;           // DID (did:plc:...)
  handle: string;       // e.g. "alice.bsky.social"
  displayName: string;
  avatarUrl: string;
  followers: number;
  following: number;
  postsCount?: number;
  bannerUrl?: string;
  description?: string;
  cannotMessage?: boolean;
  viewer?: {
    following?: string;   // Follow record URI if current user follows them
    followedBy?: string;
    muted?: boolean;
    blockedBy?: boolean;
    blocking?: string;
  };
}
```

### `Post`
```typescript
interface Post {
  id: string;           // AT URI (at://did:plc:.../app.bsky.feed.post/...)
  uri: string;          // Same as id, explicit for API calls
  cid: string;          // Content hash / version
  author: User;
  text: string;
  facets?: any[];       // Rich text — links, mentions, tags
  videoUrl?: string;    // HLS playlist (.m3u8) or direct video URL
  imageUrl: string;     // Primary image or video poster
  thumbUrl?: string;
  images?: string[];    // Only present when post has >1 image (gallery mode)
  aspectRatio?: number; // width/height — extracted in mapper for pre-sizing
  likesCount: number;
  commentsCount: number;
  sharesCount: number;  // Reposts
  isLiked: boolean;
  likeUri?: string;
  isReposted?: boolean;
  repostUri?: string;
  repostedBy?: User;
  quotedPost?: Post;
  tags: string[];
  labels?: string[];    // Content moderation labels
  storyMeta?: StoryMeta;
}
```

### Other Models

| Model | Key Fields |
|---|---|
| `Comment` | `id`, `uri`, `cid`, `author`, `text`, `facets`, `replies: Comment[]`, `likesCount`, `likeUri`, `imageUrl`, `videoUrl` |
| `Notification` | `id`, `type` (`LIKE\|COMMENT\|FOLLOW\|REPOST\|QUOTE`), `user`, `subjectUri` |
| `Conversation` | `id`, `peer: User`, `lastMessage`, `unreadCount`, `rev` |
| `ChatMessage` | `id`, `text`, `sender.did`, `sentAt`, `isSelf` |
| `StoryGroup` | `user`, `stories: Post[]`, `totalCount`, `lastUpdated` |

---

## 3. Service Layer

### `services/atp.ts` — Bluesky API Client

One shared `BskyAgent` (`agent`, made by `createAgent()`) → `https://bsky.social`. All functions guard on `agent.session`. Renewed tokens are written back to storage (`persistSession`), only for accounts that are still stored.

#### Session Management
- **Storage**: `SKYREELS_SESSIONS` (JSON array) + `SKYREELS_ACTIVE_DID` in `localStorage`
- Old single-key `SKYREELS_SESSION` auto-migrates to array format on startup

| Function | Behaviour |
|---|---|
| `loginToBluesky(id, pw)` | Appends session to array, sets active DID |
| `resumeSession()` | Resumes the active account (or the first stored one if the active one is missing). **Never falls back to another account after a failure**: returns `false` and the login screen shows |
| `switchAccount(did)` | Checks the target session on a **separate** agent, then sets the active DID; the caller reloads. The shared agent never changes account mid-session |
| `logout(did?)` | Removes the session; if it was the active one, makes the next one active and reloads (or reloads to the login screen if none is left) |
| `listSessions()` | Returns stored session array |

#### API Surface

| Category | Functions |
|---|---|
| Profiles | `getProfile`, `getCurrentUserProfile`, `updateProfile` |
| Timeline | `getTimeline` (supports feed URIs via `getFeed`), `getAuthorFeed` |
| Posts | `getPostByUri`, `createPost` (text, images, quotes, facets) |
| Interactions | `likePost`, `unlikePost`, `repostPost`, `deleteRepost`, `followUser`, `unfollowUser` |
| Search | `searchUsers`, `searchPosts`, `searchFeeds` |
| Feeds | `getSavedFeeds`, `toggleSaveFeed`, `getPopularFeeds`, `getActorFeeds` |
| Notifications | `getNotifications`, `markNotificationsSeen` |
| Chat | `getConversations`, `getChatMessages`, `sendChatMessage`, `startConversation`, `updateReadStatus` |
| Moderation | `muteUser`, `blockUser`, `reportPost`, `deletePost`, `pinPost`, `updateInteractionSettings` |
| Lists | Full CRUD via `$type: 'app.bsky.graph.list'` |

### `services/mappers.ts` — Data Transformers

| Function | Output | Notes |
|---|---|---|
| `mapProfileToUser(profile)` | `User` | Fallback avatar via ui-avatars.com |
| `mapPostToLocal(postView)` | `Post` | Handles HLS video, multi-image, quoted posts including `recordWithMedia`, **extracts `aspectRatio` at map time** so the UI can pre-size containers before media loads |
| `mapComment(threadView)` | `Comment` | Recursive for nested replies |

### `services/capacitor.ts` — Native Bridge

All functions are no-ops in a browser (`Capacitor.isNativePlatform()` guard):

| Function | Purpose |
|---|---|
| `initStatusBar()` | Dark, transparent, overlays WebView |
| `hideSplash()` | Called after first data load |
| `hapticLight/Medium/Heavy()` | Tactile feedback |
| `onHardwareBack(handler)` | Returns a cleanup function. If the handler returns `false`, the app closes (`CapApp.exitApp()`) |

### `services/backNavigation.ts` — Back History

One real browser history entry per step (tab, feed, menu, drawer, chat, reply level…), shared by the browser and the Android back button. UI state registers itself with `useBackState` / `useBackOverlay` (`hooks/useBackState.ts`). Closing something from the UI removes its step; on the first screen, back shows `ExitHint` and only a second back leaves. Steps are lost on reload. Never re-add an entry on every back: Chrome skips entries added without user interaction.


---

## 4. State Management

`store/useAppStore.tsx` — React Context, single `AppStoreProvider`. Access via `useAppStore()`.

| Category | State keys |
|---|---|
| Drawer flags | `isMenuOpen`, `isNotificationsOpen`, `isCreateModalOpen`, `isCommentDrawerOpen`, `isShareDrawerOpen`, `isContextMenuOpen`, `isEditProfileOpen`, `isIdentityDetailsOpen`, `isLinksDrawerOpen`, `isManageFeedsOpen`, `isSettingsOpen`, `isLibraryDrawerOpen`, `isProfileMenuOpen` |
| Context objects | `viewingUser`, `profileUser`, `profileMenuUser`, `identityUser`, `activeLinksUser`, `profileSelectedPost`, `selectedPost`, `quotePost`, `shareTarget` |
| Chat | `isChatOpen`, `activeChatConvo`, `pendingChatUser` |
| Playback | `isGlobalMuted`, `isPaused`, `isUserPaused`, `isFullScreenHeld`, `isFocusLocked`, `isScrubbing` |
| Settings | `settings` — `Record<string, any>`, default `{ hideTextOnly: true }` |
| Multi-account | `accounts: User[]`, `switchAccount(did)`, `setSwitchAccount` |

`isAnyDrawerOpen` is computed in `App.tsx` by OR-ing all drawer flags. Opening any drawer sets `isPaused = true` to pause video.

---

## 5. Custom Hooks

### `useAppInitialization`
Session resume, old-format migration, multi-account profile loading. Returns auth state + `switchAccount` (triggers `location.reload()` to flush the query cache).

### `useQueries` — TanStack Query Layer

| Hook | Type | Cache Key |
|---|---|---|
| `useTimelineQuery(feedUri?)` | Infinite | `['timeline', feedUri]` |
| `useAuthorFeedQuery(actor, filter)` | Infinite | `['authorFeed', actor, filter]` |
| `useSavedFeedsQuery()` | Query | `['savedFeeds']` |
| `useProfileQuery(handle)` | Query | `['profile', handle]` — 5 min stale |
| `useFollowersQuery(actor)` | Infinite | `['followers', actor]` |
| `useFollowingQuery(actor)` | Infinite | `['following', actor]` |
| `useSearchUsersQuery(term)` | Infinite | `['searchUsers', term]` |
| `useSearchPostsQuery(term)` | Infinite | `['searchPosts', term]` |
| `useSearchFeedsQuery(term)` | Infinite | `['searchFeeds', term]` |
| `usePostCommentsQuery(uri)` | Query | `['postComments', uri]` |
| `useLikedPostsQuery()` | Infinite | `['likedPosts']` |
| `useNotificationsQuery()` | Infinite | `['notifications']` |
| `useConversationsQuery()` | Infinite | `['conversations']` |
| `useChatMessagesQuery(convoId)` | Query | `['chatMessages', id]` — 5 s poll |

**Optimistic mutations**: `useFollowMutation`, `useLikeMutation`, `useUnlikeMutation`, `useRepostMutation`, `useDeleteRepostMutation`, `useToggleSaveFeedMutation`. `updatePostInCache` walks all infinite caches to update posts in-place.

### `useVideoPlayback`
Manages HLS lifecycle via `hls.js`. **Two separate effects by design:**
1. HLS init — runs on `videoUrl` / mount change
2. Play/pause — runs on `isActive` / `isPaused` / `isScrubbing` change

Splitting them prevents HLS re-initialization on every play/pause toggle. HLS config: `startLevel: 1`, `maxBufferLength: 15`, `capLevelToPlayerSize: true`.

### `useGestures`
Pull-to-refresh with logarithmic resistance: `Math.pow(diff, 0.85)`. Trigger threshold: 70 px.

### `useSwipePager`
Touch swipes in the three vertical feeds (home, profile post viewer, search post viewer). Turns scroll-snap off during the gesture and animates the settle itself (browsers don't allow changing scroll-snap's speed): a short quick swipe moves one post, swipes can be chained, decisions follow the finger. Values in `config.ts` (`FEED_SWIPE_*`). Mouse wheel and keyboard keep native scroll-snap.

### `useBackState` / `useBackOverlay`
Register a piece of UI state in the back history (see `services/backNavigation.ts`).

### `useImagePreload`
Creates `new Image()` for the next N post covers to prevent black flashes when scrolling.

---

## 6. Component Catalog

| Component | Purpose |
|---|---|
| `FeedItem` | Core post renderer — HLS video, image gallery, text, double-tap like, fullscreen hold, haptics |
| `ActionButton` | Single memoized interaction button with haptic feedback (sub-component of `FeedItem`) |
| `PostActions` | Full right-side action bar; composes `ActionButton` (sub-component of `FeedItem`) |
| `ImageGallery` | Touch-swipe multi-image viewer with dot indicators (sub-component of `FeedItem`) |
| `SideMenu` | Left slide-in — account switcher, navigation links, swipe-to-close |
| `SearchTab` | Explore / Feeds / Trends tabs; Jetstream firehose data, search users/posts/feeds |
| `ProfileTab` | User profile — Posts / Replies / Media / Feeds / Lists tabs, banner, edit profile |
| `ActivityTab` | Chat — conversation list, message thread, emoji composer |
| `CommentDrawer` | Bottom-sheet comment thread with parent chain, nested replies, rich text, emoji |
| `CreatePostModal` | Post creation — text, images, quote embedding, thread builder, emoji |
| `EmojiDrawer` | Global glassmorphism emoji picker with category tabs and sticky search bar |
| `GlobalModals` | Orchestrates all drawers/modals in a single Suspense boundary |
| `LoginOverlay` | Auth screen — App Password guide; close button in add-account mode (`z-[200]`) |
| `MainHeader` | Floating top header (`z-[9999]`) — menu + notification buttons |
| `AppDock` | Bottom nav — 5 tabs, go-back logic, scroll-to-top imperative handle |
| `NotificationsMenu` | Slide-in right panel — notification list with routing |
| `ContextMenuDrawer` | Post 3-dot actions — hide, save, report, delete, pin (duplicates removed in v0.6.2) |
| `ProfileContextMenu` | User actions — mute, block, report |
| `ShareDrawer` | Share sheet — real followers via `useFollowingQuery`, Copy Link, System Share |
| `EditProfileDrawer` | Profile editor — display name, bio, avatar |
| `IdentityDetailsDrawer` | DID / PDS / handle details |
| `LinksDrawer` | Links extracted from profile bio via `extractProfileLinks` |
| `ManageFeedsDrawer` | Pin/unpin/discover feeds |
| `SettingsDrawer` | Declarative settings from `MOCK_SETTINGS_STRUCTURE` in `constants.tsx` |
| `LibraryDrawer` | Likes tab + Lists CRUD (Saved/History tabs removed — unsupported by AT Protocol) |
| `FollowsDrawer` | Followers / Following list |
| `UserCardModal` | Compact user popup with follow/message actions |
| `FeedInfoModal` | Feed detail popup |
| `AnimatedDropdown` | CSS scale + opacity transition wrapper |
| `TextPostThumbnail` | Gradient card for text-only posts |
| `NavButton` | Gesture navigation touch targets |
| `UserHandle` | Formatted `@handle` display |
| `StoriesTab` | Stories placeholder with mock data; not mounted anywhere |
| `ExitHint` | "Press back again to exit" message (above everything, never takes taps) |

---

## 7. UI Patterns & CSS Conventions

### Scroll Architecture

- **Horizontal**: 4 pages (`min-w-full snap-start snap-stop-always`). Custom `scrollToPage()` with a linear 250 ms `requestAnimationFrame` animation.
- **Vertical feed**: `snap-y snap-mandatory`, `overscroll-behavior-y: contain`; touch swipes are handled by `useSwipePager`. Virtual rendering — only ±2 posts around `activeFeedItemIndex` are mounted (max 5 `FeedItem` nodes). **Do not bypass this** — it prevents OOM on long scroll sessions.

### Fullscreen / Focus Lock

Hold the finger **still** 400 ms → Focus mode (headers/dock hide); moving more than 10 px cancels it, or ends it if it had started. Hold 3 s → Focus Lock (explicit exit required). Container sizing uses `aspectRatio` from `Post` with `object-cover`.

### Drawer Interaction Contract

All drawers follow: backdrop blur → slide-up `cubic-bezier(0.32, 0.72, 0, 1)` → swipe-to-close → Escape key → back history (browser and Android back button).

### Z-Index Stack

| Level | Usage |
|---|---|
| `z-10–20` | Feed container, page layers |
| `z-50` | Tab headers, feed selector |
| `z-[60]` | Dropdowns, quoted post viewer |
| `z-[66]` | `AppDock` — below every menu and drawer |
| `z-[70]` | Side menu, notifications panel |
| `z-[150]`–`z-[950]` | Drawers and modals |
| `z-[200]` | Add-account login overlay |
| `z-[250]` | Initial login overlay |
| `z-[500]` | Focus lock exit button |
| `z-[9999]` | `MainHeader` wrapper |

### CSS Class Conventions

| Pattern | Classes |
|---|---|
| Dark base | `bg-black text-white` |
| Glassmorphism | `backdrop-blur-xl bg-white/5 border border-white/10` |
| Easing | `cubic-bezier(0.32, 0.72, 0, 1)` |
| Native feel | `-webkit-touch-callout: none`, `user-select: none`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent` |
| Safe area | `viewport-fit=cover` + `env(safe-area-inset-*)` |

---

## 8. Auth & Multi-Account

```
localStorage
├── SKYREELS_SESSIONS     → [{ did, accessJwt, refreshJwt, handle, ... }, ...]
└── SKYREELS_ACTIVE_DID   → "did:plc:abc123..."
```

Flow:
1. `useAppInitialization` loads sessions → fetches all profiles
2. `SideMenu` renders account dropdown from `useAppStore().accounts`
3. Switch → `switchAccount(did)` → re-auths agent → `location.reload()` (flushes query cache cleanly)
4. Add account → `LoginOverlay` rendered at `z-[200]` with a close button

---

## 9. Caching & Offline

```
QueryClient: staleTime 5 min | gcTime 24 h | retry 1 | refetchOnWindowFocus false
Persister:   IndexedDB via idb-keyval (createAsyncStoragePersister)
Provider:    PersistQueryClientProvider → AppStoreProvider → App
```

Optimistic update flow: `onMutate` → cancel related queries → snapshot + update cache → `onError` rollback.

---

## 10. Android / Capacitor Build

### Build Pipeline

```bash
npm run build          # Compile web app → dist/
npx cap sync android   # Copy dist/ into the Android project
npx cap open android   # Open Android Studio
```

For live reload during development, set `server.url` in `capacitor.config.ts` to your machine's local IP (`http://192.168.x.x:3000`) and uncomment the block.

### Plugin Map

| Feature | Plugin | Initialized in |
|---|---|---|
| Status bar (transparent, overlay) | `@capacitor/status-bar` | `App.tsx` |
| Splash screen (manual hide) | `@capacitor/splash-screen` | After first data load |
| Haptic feedback | `@capacitor/haptics` | `FeedItem.tsx` (likes, interactions) |
| Hardware back button | `@capacitor/app` | `App.tsx` → `goBack()` of the back history |

### Capacitor Config (`capacitor.config.ts`)

```typescript
{
  appId: 'com.skyreels.app',
  appName: 'SkyReels',
  webDir: 'dist',
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: '#000000' },
    StatusBar: { style: 'DARK', backgroundColor: '#00000000', overlaysWebView: true },
  }
}
```

### Native CSS Requirements

These must be applied globally to eliminate web artifacts on Android:

```css
body {
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  overscroll-behavior-y: none;
}
input, textarea {
  -webkit-user-select: auto;
  user-select: auto;
}
```

---

## 11. Version Changelog

### 2026-11-30 → 2026-12-03 — Accounts, dock, back, swipe, UI tests (commit `3c5cd88` and later)
- **Accounts:** renewed tokens are stored; a failed resume no longer switches account silently; account switch is verified on a separate agent; logout reloads into the next account.
- **Dock:** lowered to `z-[66]`, so it no longer covers Settings, the comment box, "Report post" or Create Post options.
- **Back navigation:** real step-by-step history for web and Android; closing something doesn't reopen it; exit warning on the first screen.
- **Swipe:** custom touch swipe in the three vertical feeds (settles in ~80 ms vs ~155 ms with a 4× slower CPU); fewer re-renders and paused off-screen animations; photos fade in over 200 ms instead of 800 ms.
- **Focus mode:** needs a still finger (400 ms, 10 px tolerance); moving cancels or ends it.
- **PWA icons** resized to their declared 192/512 px.
- **Tests:** Playwright suite (88 tests) with screenshots of the main screens.

### v0.6.1 — Critical Feed & Video Fixes
- **Sequential HLS Loading**: `useVideoPlayback` now correctly re-initializes HLS when `shouldRenderVideo` changes, preventing playback freezes on remount.
- **NaN Duration Fix**: Video scrubbing tooltip displays `--:--` instead of `NaN:NaN` when duration metadata is unavailable.
- **Settings Drawer**: All settings categories enabled with real AT Protocol mappings (Account & Security, Privacy & Safety, Notifications, Advanced/Danger Zone).
- **Unified Profile Header**: Profile page now uses the global `MainHeader` (hamburger + notifications), consistent with all other tabs.
- **Notification Swipe**: Panel now closes only on right-swipe — vertical scroll no longer accidentally dismisses it.
- **Pull-to-Refresh**: Added to Explore and Feeds tabs in `SearchTab`.
- **Pinned Feeds Submenu**: Auto-closes on click-outside.
- **Feed Init Stability**: Saved feeds query synced to auth state, fixing empty pinned feeds on first load.

### v0.6.2 — Feed, Menus & Library Overhaul

**Video**
- Replaced flaky `IntersectionObserver` with deterministic index-based visibility to control HLS init order — prevents playback deadlocks on rapid swipe.
- Removed duplicate `video.play()` calls between `useVideoPlayback` and `FeedItem` — scrub bar now shows correct time.

**Menus & Drawers**
- `ContextMenuDrawer`: Removed Repost, Quote, Copy Link, Share via (these are in dedicated UI elsewhere).
- `ShareDrawer`: Real AT Protocol followers via `useFollowingQuery` replace mock contacts. Copy Link and System Share migrated here.
- Quote Repost: `onQuoteClick` in `FeedItem` → `setCreateModalOpen` pre-fills `CreatePostModal` with the quoted post.

**Library Drawer**
- Removed Saved and History tabs (unsupported by AT Protocol). Default tab is now Likes.
- Full list CRUD via `app.bsky.graph.list` records in `atp.ts`.
- Header opacity reduced (`bg-black/50`) for glassmorphism bleed.
- Liked posts are now tappable (passes `setProfileSelectedPost` into the grid).

**Discover (SearchTab)**
- Explore tab switched to `app.bsky.feed.generator/whats-hot` (official Bluesky Discover algorithm) — previously used a broken manual query.
- Feeds tab now loads real network feeds on mount instead of `MOCK_ALL_FEEDS`.

**Trends Tab**
- Network Load Graph: removed `generateDayCurve` mock; chart now traces the live Jetstream firehose ops/sec in real time.
- Trending Topics: renders raw `app.bsky.unspecced.getTrendingTopics` payload — no mock enrichment.

**Upload Drawer**
- Emoji icon opens a glassmorphism slide-up drawer; selected emoji appends to text state.
- "Add Thread" now works: queues draft posts and dispatches them sequentially via AT Protocol `reply` headers. "AI Polish" button removed.

### v0.6.3 — Emoji Drawer & Thread Builder

**EmojiDrawer** (`components/EmojiDrawer.tsx`)
- New bottom-sheet component with categorized emojis, sticky search bar, pull-down-to-close gesture.
- Style matches `ShareDrawer` / `ContextMenu` glassmorphism exactly.
- Integrated into: `CreatePostModal`, `CommentDrawer`, `ActivityTab` chat input.

**Thread Builder in `CreatePostModal`**
- "Add Thread" forces the modal to maximum height.
- Previously queued thread posts render above the active textarea with faded avatars, connecting thread lines, and image previews.
- **Bug fixed**: post sequencer was writing to `quoteRef` instead of `replyRef` — threads now follow correct AT Protocol root/parent topology.
- **Resilience**: if a post in a multi-post thread fails (network error, blob timeout), the engine halts, injects the failed post back into the composer, and keeps remaining posts queued — no content is lost.

**Explore Tab Fix**
- Corrected feed URI from `…/discover` to `…/whats-hot` (the actual Bluesky Discover namespace).

### v0.6.4 — Profile & Discover Polish

- **Profile scroll**: Fixed `overflow` regression in `ProfileTab` that prevented scrolling through posts/grids.
- **Profile header opacity**: Header now correctly sits under the global `MainHeader` without an opaque block.
- **Trending Topics**: API call was decoupled from the React lifecycle — now correctly bound to the `TRENDS` tab activation.
- **Discover dock icon**: Tapping the Search icon in `AppDock` while a post is maximized now dismisses the overlay before returning to the grid, via an imperative handle from `AppDock` → `SearchTab`.
