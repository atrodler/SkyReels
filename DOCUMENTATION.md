# SkyReels — Technical documentation

This is the technical reference for SkyReels: how the app is built, where each thing lives and how the parts work together. How each screen must **look and behave** (the decided design) is in [`docs/specs/`](docs/specs/). Read the relevant spec before changing a part of the app, and update it afterwards.

Last full revision: 2026-12-19. Checked for 1.0 beta: 2026-12-23.

## Contents

1. [Stack](#1-stack)
2. [Folder layout](#2-folder-layout)
3. [How the app starts](#3-how-the-app-starts)
4. [Screen structure](#4-screen-structure)
5. [Data flow](#5-data-flow)
6. [Data types](#6-data-types)
7. [Services](#7-services-srcservices)
8. [State](#8-state-srcstore)
9. [Hooks](#9-hooks-srchooks)
10. [Utils](#10-utils-srcutils)
11. [Components](#11-components-srccomponents)
12. [Sign-in and accounts](#12-sign-in-and-accounts)
13. [Caching, storage and offline](#13-caching-storage-and-offline)
14. [Back navigation](#14-back-navigation)
15. [Styling](#15-styling)
16. [Performance rules](#16-performance-rules)
17. [Android (Capacitor)](#17-android-capacitor)
18. [Hosting (Cloudflare)](#18-hosting-cloudflare)
19. [Rules for new code](#19-rules-for-new-code)

---

## 1. Stack

| Layer | Package | Version | Notes |
|---|---|---|---|
| UI | `react`, `react-dom` | 19.3 | Function components and hooks only |
| Language | `typescript` | 7.0 | The native compiler. `"strict": true`. `npx tsc --noEmit` takes about 1.5 s |
| Build | `vite` (Rolldown) + `@vitejs/plugin-react` | 8.4 | `npm run build` takes under 1 s |
| Styles | `tailwindcss` + `@tailwindcss/vite` | 4.3 | Compiled at build time from `src/index.css`, with Tailwind v3's meaning (§15) |
| Routing | `react-router-dom` | 7.18 | `HashRouter`, because Capacitor loads the app from `file://` |
| Server data | `@tanstack/react-query` + `react-query-persist-client` + `query-async-storage-persister` | 5.108 | Infinite queries, optimistic changes, cache saved to IndexedDB |
| Storage | `idb-keyval` | 6.3 | IndexedDB for the saved query cache |
| Bluesky | `@atproto/api` | 0.34 | One shared `Agent`. Needs Node 22+ |
| Sign in with Bluesky | `@atproto/oauth-client-browser` | 0.6 | OAuth in the browser |
| Video | `hls.js` | 1.7 | Downloaded only when the first HLS video needs it |
| Icons | `lucide-react` | 1.x | Imported by name in `src/constants.tsx` |
| QR codes | `qrcode` | 1.5 | The QR card in the Share drawer |
| Android | `@capacitor/core` + plugins | 8.7 | App, Haptics, StatusBar, SplashScreen |
| Hosting | Cloudflare Workers & Pages (`wrangler`) | — | Serves `dist/` plus a tiny worker |

**Requirements:** Node.js 22 or newer. Android builds also need JDK 21 and the Android SDK.

**Optional environment variables** go in `.env.local` and are read in `src/services/env.ts`:

| Variable | Default | Use |
|---|---|---|
| `VITE_KLIPY_API_KEY` | the app's own key | Replaces the KLIPY key for GIFs |
| `ANALYZE` | — | `npm run analyze` sets it to write `dist/stats.html` |

**Commands** (`npm install` first; never copy `node_modules/` between computers, some packages include programs made for one system):

| Command | What it does |
|---|---|
| `npm run dev` | The app at http://localhost:3000, also reachable from other devices on the network |
| `npm run build` | The finished app, in `dist/` |
| `npm run preview` | Serves `dist/` at http://localhost:4173 |
| `npx tsc --noEmit` | Checks the types |
| `npm run test:unit` | The quick tests, about a second |
| `npm run test:ui` | Every screen and behaviour, against a fake Bluesky (about 30 minutes) |
| `npm run build:android` | Builds and copies the app into `android/` |

---

## 2. Folder layout

```
index.html             loads /src/index.tsx; the viewport (viewport-fit=cover) and theme colour
package.json           scripts and dependencies (name "skyreels", Node >= 22)
vite.config.ts         React, Tailwind, the v3 compatibility step, the @ alias, chunks, dev server on port 3000
tsconfig.json          strict TypeScript, "@/*" → "./src/*"
capacitor.config.ts    the Android app (id com.skyreels.app, splash, status bar)
wrangler.jsonc         Cloudflare: serves dist/, runs worker/index.ts first for one address
src/
  index.tsx            start: query client, saved cache, providers, service worker, new-version reload
  App.tsx              the four pages side by side, header, dock, side menu, notifications panel
  index.css            Tailwind (v3 palette and scales), keyframes, app-wide CSS
  types.ts             the app's data types (User, Post, Comment, Feed, Notification, Conversation…)
  constants.tsx        the Icons the app uses, IconType / IconName, PUBLIC_SERVERS
  config.ts            named numbers shared by several files (swipe speeds, thresholds, OUT_OF_FOCUS_CLASS…)
  components/          the screens and pieces, one folder per part of the app (§11)
  hooks/               behaviour shared by components (§9)
  services/            Bluesky and the device: network calls, sign-in, chat, preferences (§7)
  store/               the app's state: four contexts + what App shares (§8)
  utils/               small helpers, most of them pure (§10)
public/                served as is: icons, fonts (fonts.css + woff2), manifest, sw.js, offline.html
worker/index.ts        Cloudflare worker: answers /oauth-client-metadata.json
scripts/
  tailwind-v3-compat.ts   PostCSS step that turns some Tailwind v4 output back into v3's CSS
  make-icons.mjs          makes every app icon from one drawing (sharp)
android/               the Android project (Capacitor)
docs/specs/            the decided design and behaviour of each part of the app
.github/workflows/     android-apk.yml: builds a debug APK on GitHub
```

Imports between folders are relative today. The alias `@` resolves to `src/` (in `vite.config.ts`, `tsconfig.json` and the unit-test config), so `@/components/feed/FeedItem` also works.

---

## 3. How the app starts

`src/index.tsx` does the following, in order:

1. Creates the `QueryClient`:
   - `staleTime` 5 min, `gcTime` 24 h, `retry: 1`, no refetch on window focus.
   - On a 429 (rate limit), the one retry waits until Bluesky's `ratelimit-reset`, at most 30 s.
   - Lists seen only while open (a profile's posts, search, comments, followers, a chat) leave memory 30 min after they were last shown.
   - The two small per-post queries (`selfThread`, `postSocial`) leave memory after 10 min.
2. Sets up the saved cache (§13): one IndexedDB entry per account. Lists are saved with their first page only, except the Home feed being resumed. Some queries are never saved. Dates survive the save.
3. Deletes caches that belong to no signed-in account (`forgetOtherCaches`).
4. Listens for `vite:preloadError`. When a part of an old version is gone, the page reloads once into the new version (`utils/newVersion.ts`).
5. Renders:
   ```
   React.StrictMode
     └── ErrorBoundary
           └── PersistQueryClientProvider   (cache saved per account)
                 └── AppStoreProvider       (src/store/useAppStore.tsx)
                       └── App              (src/App.tsx, which also provides src/store/appContext.tsx)
   ```
6. Registers `public/sw.js`, the service worker.

Inside App, `useAppInitialization` then does three things:
- resumes the saved session, or shows the login overlay;
- loads the profile of every saved account;
- moves the old single-session key to the current format.

---

## 4. Screen structure

`App.tsx` lays out **four pages side by side** in one horizontal scroller (`TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 }`):

| Page | Component | What it is |
|---|---|---|
| Home | `components/feed/HomeFeed.tsx` + `HomeFeedSelector.tsx` | One post per screen. The pill chooses Following or a pinned feed |
| Explore / Search | `components/search/SearchTab.tsx` | Explore (topics), Feeds, Trends, People; the search page |
| Messages | `components/messages/ActivityTab.tsx` | Conversations, requests, the open chat |
| Profile | `components/profile/ProfileTab.tsx` | Your own profile, or another one opened from anywhere |

Around the pages:

- **Header** (`components/app/MainHeader.tsx`): menu button on the left, notifications bell on the right.
- **Dock** (`components/app/AppDock.tsx`): Home, Explore, "+" (composer), Messages, Profile.
- **Side menu** (`SideMenu.tsx`) and **notifications panel** (`components/notifications/NotificationsTab.tsx`) slide in from the sides.
- **`GlobalModals.tsx`**: every drawer and modal (comments, share, report, post menu, settings, library, composer, profile card…). Most are not part of the first download. Their code loads when the app is idle or when they first open (`utils/lazyOnOpen.tsx`).

`App.tsx` itself keeps three things:
- `isAnyDrawerOpen`: the OR of every drawer flag, used to pause videos and dim the top controls;
- `closeOverlays`: closes everything;
- the actions it shares through `src/store/appContext.tsx`.

The rest of App's work lives in hooks: `useHomeFeed`, `useAppBackHistory`, `useDrawerBackHistory`, `useEscapeKey`, `usePageSwipes`, `useDockSameTap`, `usePostOpeners`, `useBookmarks`, `useFollowsDrawer`, `useUpdateSetting`.

**Sideways swipes:**
- move only between the tabs of the page on screen (Explore → Feeds → Trends; the profile's tabs);
- open the side menu or the notifications panel from the edge.

The dock changes page. Details: `docs/specs/navigation.md`.

---

## 5. Data flow

```
Bluesky (AT Protocol; bsky.social or the account's own server)
   ↓  src/services/atp.ts        every call, through the one shared `agent`
   ↓  src/services/mappers.ts    raw answers → Post / User / Comment / Notification
   ↓  src/hooks/useQueries.ts    TanStack Query hooks + queryKeys (plus useHomeFeed, useProfilePosts…)
   ↓  components
```

- **A failed call throws.** It never returns `[]` or `null` in place of an error. TanStack Query caches and saves whatever is returned, so an empty answer on error would mean "the user has nothing" until the next refetch.
- **Optimistic changes** (like, repost, follow, save, mute…):
  - `onMutate` cancels related queries, keeps a snapshot and updates the cache at once.
  - `onError` puts the snapshot back.
  - `updatePostInCache` (`utils/cacheUtils.ts`) changes one post in every infinite list that holds it.
- **Moderation** is applied when posts are read:
  - `utils/moderation.ts` runs `@atproto/api`'s `moderatePost` with the account's labelers, muted words and hidden posts.
  - `utils/sessionHides.ts` removes what was just muted or blocked from lists already on screen.
- **Request headers** match Bluesky's own app:
  - `atproto-accept-labelers` and `Accept-Language` (`applyLabelers`, `applyContentLanguages`);
  - its device and session ids (`services/deviceIds.ts`).

---

## 6. Data types

All app types are in `src/types.ts`. Most raw Bluesky types come from `@atproto/api` (for example `AppBskyFeedDefs.PostView`).

| Type | What it holds |
|---|---|
| `User` | DID (`id`), handle, name, avatar, banner, description, counts; `viewer` (following / followed by / muted / blocking, directly or by a list, known followers); `labels`; `chatAllowIncoming`; `accountStatus` (`deactivated` / `suspended`) |
| `Post` | AT URI (`id` = `uri`), `cid`, author, text + `facets`; media: `videoUrl` (HLS), `imageUrl`, `thumbUrl`, `images` / `imageThumbs` / `imageRatios` / `imageAlts` (galleries), `aspectRatio`; counts and my like / repost / bookmark; `repostedBy`; quotes (`quotedPost`, or `quoteTarget` for a gone post or a shared feed / list / pack); `threadRoot`, `replyParent`, `feedReply`; `langs`, `labels`, `contentWarning`; `raw` (Bluesky's own view, for moderation); `feedOrigin` (feed feedback); `exploreSource`; `isPinned` |
| `Comment` | One reply in the comments drawer: author, text, facets, nested `replies`, `media` (`CommentMedia`: image / video / GIF), link card (`external`), `quote`, `parentGone` |
| `Feed` | A custom feed: URI, name, avatar, creator, likes, the service that runs it, `viewerState` (liked, saved, pinned). `kind: 'following'` marks Home's Following tab in Manage feeds |
| `Notification` / `NotificationPost` | A notification (`LIKE`, `COMMENT`, `FOLLOW`, `REPOST`, `QUOTE`, `MENTION`, `POST`, `STARTERPACK`, `VERIFIED`, `OTHER`) and the post it is about |
| `Conversation` / `ChatMessage` | A chat and its messages (reactions, replies, read state) |
| `StoryGroup` | Posts grouped by person |
| `ErrorLike` | What the app reads from any thrown error (`message`, `name`, `error`, `status`) |

Types defined elsewhere:
- `IconType` and `IconName` (an icon and its name): `src/constants.tsx`.
- `AppSettings` (the app's settings): `src/store/useAppStore.tsx`.
- `LibraryList`: next to the Library drawer.

`mappers.ts` reads each picture's **`aspectRatio`**, so a post's frame has its final size before the picture arrives and nothing jumps.

---

## 7. Services (`src/services/`)

### `atp.ts`

`atp.ts` holds the shared `agent` (one `Agent` over `AccountSession`) and **every Bluesky call**, about 115 functions:

| Area | Functions |
|---|---|
| Sessions | `resumeSession`, `loginToBluesky`, `signInWithBluesky`, `switchAccount`, `logout`, `listSessions`, `getActiveDid`, `signedInUser` |
| Posts | `getTimeline`, `getAuthorFeed`, `getPostByUri`; `createPost` (text, pictures, video, GIF, quote, thread, labels, language, who can reply); `deletePost`; likes, reposts, bookmarks; `getPostComments`, `getSelfThread`; hidden replies, mute thread, interaction settings |
| People | Profiles, follow, mute, block, followers / following, known followers, suggestions |
| Feeds | Saved and pinned feeds, details, likes, layout, topic feeds, search |
| Lists and starter packs | Create, edit, members, save; mute / block lists |
| Notifications | List, count, mark seen |
| Chat | Conversations, messages, reactions, read state, requests |
| Reports | `submitReport` |

### The other services

| File | Role |
|---|---|
| `mappers.ts` | Pure functions: Bluesky's answers → `Post`, `User`, `Comment`, `Notification`. Also writes times in short form ("5m", "3d"). |
| `oauth.ts` | "Sign in with Bluesky" (OAuth): where it can work, starting it, coming back from it, restoring an OAuth session. |
| `oauthMetadata.ts` | The app's OAuth description. Its `client_id` is the URL of this JSON, built from the address it is served at. |
| `account.ts` | Managing the account from Settings: handle, email, password, app passwords, deactivate, delete. |
| `accountAccess.ts` | What the current session may do with the account. App Password and OAuth sessions differ, and Settings greys out what the session can't do. |
| `preferences.ts` | The account's Bluesky preferences: content and moderation, muted words, hidden posts, labelers, Following feed options, threads, interests. Also notification preferences and the chat declaration. |
| `chat.ts` | Chat actions for Messages. Demo conversations are answered locally. |
| `demoChat.ts` | Demo conversations (Settings → Advanced → Demo Messages): fake chats to try every part of Messages. Nothing is sent. This is a development aid. |
| `feedFeedback.ts` | Tells a custom feed what was seen and done with its posts, as Bluesky's app does (`app.bsky.feed.sendInteractions`), plus "Show more / less like this". |
| `exploreTopics.ts` | Explore's topics: curated community feeds per topic, mixed into one grid. |
| `networkPulse.ts` | The real numbers of the Trends tab's network card. |
| `gifs.ts` | GIFs from KLIPY (a Tenor-style API) for the composer and replies. |
| `searchHistory.ts` | What the account searched (words, people, feeds), per account. |
| `notices.ts` | Text notices ("Link copied"…), shown by `components/app/Notices.tsx`. |
| `backNavigation.ts` | The back history (§14). |
| `capacitor.ts` | Android bridge: status bar, splash screen, haptics, the hardware back button. Every function does nothing in a browser. |
| `deviceIds.ts` | The device and session ids that Bluesky's app sends with each request. |
| `env.ts` | The optional environment variable. |
| `identity.ts` | The Network identity drawer: the account's public record, whose the handle is, its server. |
| `logger.ts` | Errors in the browser's console. Nothing is sent anywhere. |

---

## 8. State (`src/store/`)

### `useAppStore.tsx`: four contexts

The global UI state is split into **four contexts**, so a component draws again only when the part it reads changes:

| Hook | Holds | Draws again when |
|---|---|---|
| `useStoreSetters()` | Only the setters (`setCommentDrawerOpen`, `setSelectedPost`…) | Never |
| `useUIState()` | Every drawer and menu flag, and what each shows: selected post, profile being viewed, report target, share target, quote, open chat… | A drawer or menu changes |
| `usePlayback()` | `isGlobalMuted`, `isPaused`, `isUserPaused`, `isFullScreenHeld`, `isFocusLocked`, `isScrubbing` | Playback changes |
| `useAccountState()` | `settings` (`AppSettings`), `accounts`, `switchAccount` | Settings or accounts change |

`useAppStore()` still returns everything, but it draws again on any change. Components drawn many times (a post, a row) must use the narrow hooks.

### `appContext.tsx`: what `App` shares

- `useAppActions()`: stable functions (open a profile, a tag, a post, a feed, a menu…), safe in memoized components.
- `useAppData()`: saved feeds, the feed or list being looked at, the Followers drawer.

`GlobalModals` takes no props; it reads both.

Local state stays in `useState` inside components.

---

## 9. Hooks (`src/hooks/`)

**Data**

| Hook | Role |
|---|---|
| `useQueries.ts` + `queryKeys.ts` | Every TanStack Query hook and mutation, and the `queryKeys` factory (timeline, author feed, saved feeds, comments, notifications, search, chat…). Optimistic like / repost / follow. |
| `useHomeFeed.ts` | The Home feed: which feed, its pages, Following's order (Time / Relevance), filters, hidden posts, resume after reload. |
| `useProfilePosts.ts` | The posts of a profile tab, moderated and filtered. |
| `usePreferences.ts` | Reading and saving Bluesky preferences, with optimistic updates. |
| `useAppInitialization.ts` | Session resume, old-format migration, loading every saved account's profile. |
| `useBookmarks.ts` | Saved posts (Bluesky's own bookmarks). |
| `useProfileLinks.ts` | Everything a profile's Links button gathers. |
| `useNetworkPulse.ts` | The numbers on the Trends network card. |

**Video and posts**

| Hook | Role |
|---|---|
| `useVideoPlayback.ts` | HLS life cycle in **two effects**: (1) load the source when the video or element changes; (2) play or pause when `isActive`, `isPaused` or `isScrubbing` changes. Keeping them apart avoids reloading HLS on every pause. |
| `useVideoScrub.ts` | The video time bar, and dragging along it. |
| `usePostPress.ts` | Fingers on a post: tap (play / pause), double tap (like), hold still (full screen). |
| `usePostEngagement.ts` | A post's like and repost, optimistic, with the repost confirmation. |
| `usePostOpeners.ts` | Opening one post (from a notification or a reply) in the profile page's viewer. |
| `useImagePreload.ts` | Downloads the pictures of the next posts ahead of time. |
| `useAvatarColor.ts` | The main colour of a profile photo, used for glows. |

**Gestures and navigation**

| Hook | Role |
|---|---|
| `useSwipePager.ts` | Touch swipes between posts in the vertical feeds (speed, distance and settle time come from `config.ts`). |
| `useTabSwipe.ts` / `usePageSwipes.ts` | Sideways swipes between tabs, sections and side panels. |
| `useThreadSwipe.ts` | A thread by one author, moved through sideways like a carousel. |
| `useGestures.ts` | Pull to refresh on every screen: resistance `Math.pow(diff, 0.85)`, 70 px threshold. It writes CSS variables, not React state. |
| `useBackState.ts` | Makes a piece of UI state part of the back history (§14). |
| `useAppBackHistory.ts` / `useDrawerBackHistory.ts` | Back history for App's own state and for the store's drawers. |
| `useEscapeKey.ts` | Escape closes the top thing that is open. |
| `useDockSameTap.ts` | A tap on the dock button of the page already on screen: close what is open, then go to its top. |

**Drawers and screen**

| Hook | Role |
|---|---|
| `useSheetDrag.ts` / `useExpandableSheet.ts` / `useOpeningSlide.ts` | Drawers: drag to close, stretch to full height, the opening slide. |
| `useFollowsDrawer.ts` | The Followers / Following / likes drawer. |
| `useUpdateSetting.ts` | The app's own settings, kept on the device. |
| `useKeyboardInset.ts` / `useKeyboardFrame.ts` | The on-screen keyboard: lift a sheet above it; shrink the app to the visible part while a chat is open. |

---

## 10. Utils (`src/utils/`)

| File | Role |
|---|---|
| `accountStorage.ts` | Device storage **per account** (`<name>:<did>`). An old shared value is taken by the first account that reads it. |
| `queryCache.ts` | The saved query cache's key for each account; deleting other accounts' caches. |
| `deviceSettings.ts` | Settings of this device: autoplay, haptics, content and post languages, playback speed, video fit and quality, auto-scroll, text-post style, demo messages. |
| `cacheUtils.ts` | `updatePostInCache` and related helpers. |
| `moderation.ts` | What the account's settings say to do with one post. |
| `sessionHides.ts` | What was just muted or blocked, removed from lists already on screen. |
| `feedRules.ts` | A custom feed's rules in plain words ("How it works" in the feed drawer). |
| `followingSort.ts` | The Following feed's order: Time or Relevance. |
| `notificationGroups.ts` | Groups notifications into one row per post. |
| `richtext.tsx` | `linkifyText`: links, mentions, tags and emails, from Bluesky's facets (byte offsets), with a fallback. |
| `share.ts` / `qrCard.ts` | Share drawer helpers; the QR card picture. |
| `drafts.ts` | Composer drafts: a whole thread, with media and ALT text. |
| `fitImage.ts` / `imageSize.ts` | Shrink a picture to Bluesky's limit before upload; choose which copy of a photo to load. |
| `textFonts.ts` | The fonts a text-only post can use, downloaded and kept on the device. |
| `viewHistory.ts` | History (posts looked at), kept only on this device. |
| `resumeState.ts` | Where the Home feed was, for this browser tab (resume after reload). |
| `newVersion.ts` | Reloads once into a newly published version. |
| `loadHls.ts` | Downloads hls.js only when needed. |
| `lazyOnOpen.tsx` | A drawer whose code loads when the app is idle or when it first opens. |
| `endStall.ts` | Makes videos that claim to be a bit longer than they are (GIFs above all) still end and loop. |
| `reportReasons.ts` | Report categories and reasons, as in Bluesky's app. |
| `translate.ts` | Opens a translation of a text. |
| `dockTap.ts`, `swipeClose.ts`, `followLabel.ts`, `defaultAvatar.ts` | Small helpers: dock taps, swipe-to-close speed, the Follow button's text, the picture for profiles without a photo. |

---

## 11. Components (`src/components/`)

There is one folder per part of the app. A new component goes in the folder of the part it belongs to; one used by several parts goes in `shared/`. Each folder's spec is in `docs/specs/`.

| Folder | Files | Spec |
|---|---|---|
| `app/` | `AppDock`, `NavButton`, `MainHeader`, `NotificationButton`, `SideMenu`, `AppLogo`, `LoginOverlay`, `AccountsDrawer`, `GlobalModals`, `ErrorBoundary`, `ExitHint`, `Notices` | `navigation.md`, `app-icons.md` |
| `feed/` | `FeedItem` (one post on screen), `HomeFeed`, `HomeFeedSelector`, `PostInfo`, `PostActions`, `ActionButton`, `PostOverlays`, `VideoTimeBar`, `ImageGallery`, `PeekPhoto`, `QuoteCard`, `TextPostCard`, `SocialPill`, `RepostConfirm`, `ContextMenuDrawer` (post menu), `reactionFaces`, `photoMemory`, `postLayout` | `feed.md` |
| `comments/` | `CommentDrawer`, `ReplyMenu`, `ReplyMedia` | `drawers.md` |
| `composer/` | `CreatePostModal`, `StartScreen`, `CropEditor`, `GifPicker`, `SubDrawer` | `composer.md` |
| `profile/` | `ProfileTab`, `ProfileSummary`, `ProfileTabsBar`, `ProfileGlow`, `ProfileStatus`, `PostGrid`, `ProfileRows`, `ReplyRow`, `AvatarLightbox`, `UserCardModal`, `ProfileContextMenu`, `EditProfileDrawer`, `FollowsDrawer`, `LinksDrawer`, `IdentityDetailsDrawer`, `MembershipDrawer` | `profile.md` |
| `messages/` | `ActivityTab`, `ConversationList`, `ChatView`, `MessageMenu`, `NewMessageDrawer` | `messages.md` |
| `notifications/` | `NotificationsTab`, `NotificationDetails`, `GroupTile`, `kinds` | `navigation.md` |
| `search/` | `SearchTab`, `SearchResults`, `ExploreTopics`, `ExploreGrid`, `ExplorePeople`, `FeedCard`, `TrendsPane`, `NetworkPulse`, `searchData` | `explore-feeds.md` |
| `feeds/` | `FeedInfoModal`, `ManageFeedsDrawer`, `ListInfoDrawer` | `explore-feeds.md` |
| `settings/` | `SettingsDrawer`, `SettingsPages`, `SettingsAccountPages`, `SettingsParts` | `settings.md` |
| `drawers/` | `ShareDrawer`, `ReportDrawer`, `LibraryDrawer`, `EmojiDrawer`, `emojiData` | `drawers.md` |
| `shared/` | `UserHandle`, `RefreshIndicator`, `AnimatedDropdown`, `TextPostThumbnail` | — |
| `icons/` | `legacyLucide` (icons that keep their lucide 0.555 drawing) | — |

**Largest files** (approximate line counts):

| File | Lines |
|---|---|
| `services/atp.ts` | 2,200 |
| `comments/CommentDrawer.tsx` | 1,270 |
| `search/SearchTab.tsx` | 1,070 |
| `composer/CreatePostModal.tsx` | 960 |
| `drawers/LibraryDrawer.tsx` | 930 |
| `settings/SettingsDrawer.tsx` | 890 |
| `profile/ProfileTab.tsx` | 770 |
| `feed/FeedItem.tsx` | 650 |
| `App.tsx` | 600 |

---

## 12. Sign-in and accounts

There are two ways to sign in. Both sit behind the one shared `agent`, and `agent.did` is the signed-in account.

- **App Password** (`loginToBluesky`): a `CredentialSession`. Bluesky replaces the refresh token on every renewal, so each new token is stored at once.
- **Sign in with Bluesky** (OAuth, `services/oauth.ts`): the butterfly button next to Sign In.
  - It shows only on `https://` or `http://127.0.0.1`, not on `localhost`, a LAN address or Android yet.
  - The OAuth library keeps its tokens in its own IndexedDB.
  - Cloudflare's worker serves `/oauth-client-metadata.json`.

Saved on the device:

```
localStorage
├── SKYREELS_SESSIONS     → [{ did, handle, accessJwt, refreshJwt, … } | { did, handle, oauth: true }, …]
└── SKYREELS_ACTIVE_DID   → "did:plc:…"
```

The old single-session key moves to this format at start.

**Whenever the app starts acting as another account** (switching, adding one, coming back from Sign in with Bluesky), the page loads again (`reloadForAccount`). This gives each account a clean cache. Expired sessions sign out cleanly, and no request is ever made as the wrong account.

---

## 13. Caching, storage and offline

### Query cache

The TanStack Query cache is saved to IndexedDB with `idb-keyval`.

- **One saved cache per account:** `skyreels_query_cache:<did>` (`utils/queryCache.ts`).
- Saved at most once a second.
- Lists are saved with their first page only. The Home feed being resumed keeps its pages up to the post on screen, plus one more.
- Never saved: per-post and per-search queries (`selfThread`, `postSocial`, `likedByFollows`, `identity`, `postComments`, `chatMessages`, `followers`, `following`, `search*`). When they were saved, the app got slower over time.
- Changing `PERSIST_BUSTER` in `index.tsx` discards every saved cache.

### Device storage

- **Per account** (`utils/accountStorage.ts`, keys `<name>:<did>`): History, drafts, recent emojis and post languages, Explore and Feeds topics, the search view, device settings, hide text-only, where the feed was. New stored data that belongs to a person goes through it too.
- **Device-wide on purpose:** sessions, device and session ids, share apps, location, the first-swipe hint.

### Service worker

`public/sw.js`, with the cache named `skyreels-<date>`:

- Pre-caches the app shell, icons and an offline page.
- **Pages:** network first, then the cached `index.html`, then `offline.html`.
- **Files with a hash in their name** (`/assets/`): the kept copy first. **Every other file** (fonts, icons, manifest): the network first, the kept copy only offline. An HTML answer is never stored in place of a missing file (a part of an old version).
- Bluesky's API is never cached.
- The text-post fonts have their own cache, managed by `utils/textFonts.ts`.

### A new version published while the app is open

The old version's lazy parts are gone from Cloudflare. `utils/newVersion.ts` reloads the page once by itself. A second failure within 20 s shows the error screen instead, so it never loops.

---

## 14. Back navigation

Back (the browser button, the phone gesture or the Android button) undoes one step at a time: the last drawer, chat, menu, tab or page opened. When nothing is left, it shows "Press back again to exit" (`components/app/ExitHint.tsx`).

- `services/backNavigation.ts` keeps **one browser history entry per step**. `hooks/useBackState.ts` makes a piece of UI state part of that history.
- **Never** call `history.pushState` or `history.back` anywhere else.
- On Android, `capacitor.ts` sends the hardware button to the same history. A handler that returns `false` closes the app.

Details and rules: `docs/specs/navigation.md`.

---

## 15. Styling

**Tailwind v4, compiled at build time** from `src/index.css`. There is no `tailwind.config.js` and no CDN. The `@source` lines in `index.css` tell Tailwind where the class names are.

**Classes keep Tailwind v3's meaning**, because the app was designed with v3:
- `index.css` uses v3's palette and scales.
- `scripts/tailwind-v3-compat.ts` (a PostCSS step in `vite.config.ts`) turns v4's translate / scale / rotate, `space-*` / `divide-*`, transitions and drop shadows back into v3's CSS.
- When two classes on one element set the same thing, keep only one: their order in the CSS is not guaranteed.

**Fonts** are bundled in `public/fonts/fonts.css`: Inter, JetBrains Mono, Newsreader and the country flags of Twemoji (licenses in `public/fonts/LICENSES.txt`). Text-post styles download their own fonts once.

### Conventions

| Pattern | Classes |
|---|---|
| Dark base | `bg-black text-white` |
| Glass | `backdrop-blur-xl bg-white/5 border border-white/10` |
| Easing | `cubic-bezier(0.32, 0.72, 0, 1)` |
| Native feel | `-webkit-touch-callout: none`, `user-select: none`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent` (inputs keep text selection) |
| Safe area | `viewport-fit=cover` + `env(safe-area-inset-*)` |
| Width | Full width on phones. From 768 px, the app and its drawers keep a 448 px column: `md:max-w-md`, never plain `max-w-md` |

### Layers (z-index)

| Level | Use |
|---|---|
| `z-10`–`z-20` | Feed, page layers |
| `z-50` | Tab headers, feed selector |
| `z-[60]` | Dropdowns, quoted-post viewer |
| `z-[66]` | Dock: above the feed, below every menu and drawer |
| `z-[68]` | Header bar (menu + bell): same rule as the dock |
| `z-[70]` | Side menu, notifications panel. New menus and drawers need `z-[70]` or more |
| `z-[150]`–`z-[950]` | Drawers and modals |
| `z-[200]` | Add-account login |
| `z-[250]` | First login |
| `z-[500]` | Focus-lock exit button |
| `z-[9999]` | Only the X of the open side menu or notifications panel |

The top controls (menu, bell, back buttons) dim with `OUT_OF_FOCUS_CLASS` (`config.ts`) while something is open, and they never move.

---

## 16. Performance rules

- **±2 virtual rendering** in every vertical feed: only the post on screen and two on each side are mounted, so there are at most 5 `FeedItem`s. Never bypass it; it prevents running out of memory on long sessions.
- **Stable `FeedItem` props:** memoized components must not get new functions or objects on every draw. Use `useAppActions()` and the narrow store hooks.
- **Lazy code:**
  - The Explore, Messages and Profile pages, the side menu and the notifications panel are separate chunks (`React.lazy` in `App.tsx`).
  - Most drawers load when the app is idle or when they first open (`lazyOnOpen`).
  - hls.js loads with the first HLS video.
- **Pictures** for the next posts are preloaded (`useImagePreload`). Containers get their size from `aspectRatio` before media arrives.
- **Pull to refresh** writes CSS variables on the scroller and the indicator only, never React state or `<html>`.
- `npm run analyze` writes a bundle treemap to `dist/stats.html`.

---

## 17. Android (Capacitor)

`capacitor.config.ts`:
- `appId: com.skyreels.app`, `webDir: dist`.
- The splash screen is hidden by hand after the feed loads.
- The status bar is transparent and drawn over the app.

| Feature | Plugin | Where |
|---|---|---|
| Status bar | `@capacitor/status-bar` | `services/capacitor.ts`, at start |
| Splash screen | `@capacitor/splash-screen` | Hidden after the first data load |
| Haptics | `@capacitor/haptics` | Likes, long presses (can be turned off in Settings) |
| Hardware back | `@capacitor/app` | The back history (§14) |
| Notifications, also with the app closed | `AlertsPlugin.java`, `AlertsJob.java` (the app's own) | `services/phoneAlerts.ts`, `alerts.html` (`docs/specs/navigation.md`, *Alerts on the phone*) |

**Build on GitHub** (no Android Studio needed):
1. Open **Actions → Android APK → Run workflow**.
2. When the run ends, download `SkyReels-apk` from its *Artifacts*.

The workflow (`.github/workflows/android-apk.yml`) uses Node 22 and JDK 21.

**The same signature in every APK** (so a new one installs over the one before, keeping the accounts): do this once.
1. `bash scripts/make-android-key.sh` (Git Bash on Windows). It makes `skyreels-android-key/` in your home folder.
2. GitHub → *Settings → Secrets and variables → Actions → New repository secret*: name `ANDROID_KEY`, value everything in `ANDROID_KEY.txt`.
3. Keep a copy of that folder in a safe place, never in the repository. With another key the app must be uninstalled again.

Without the secret the run warns, and signs with a test key that is new each time.

**Build by hand:**

```bash
npm run build:android    # vite build + npx cap sync android
```

Then open `android/` in Android Studio. For live reload, uncomment `server.url` in `capacitor.config.ts` and set the computer's local IP.

`HashRouter` is required, because Capacitor loads the app from `file://`.

---

## 18. Hosting (Cloudflare)

Cloudflare *Workers & Pages* builds a branch on every push: `npm run build`, then `npx wrangler deploy`.

`wrangler.jsonc`:
- Serves `dist/` as a single-page app; unknown addresses get `index.html`.
- Runs `worker/index.ts` first, for `/oauth-client-metadata.json` and for which domains a server of the network gives its people. The worker builds that JSON from the address it is asked at, so every deployment describes itself.

Without `wrangler.jsonc`, wrangler tries to configure the Vite project by itself and fails.

The app can be installed as a PWA only from `https://` (or `localhost`), at the root of the domain (`public/manifest.webmanifest`).

---

## 19. Rules for new code

- **A new API call:**
  1. Add the function to `services/atp.ts`.
  2. Add a mapper to `mappers.ts` if it needs a new type.
  3. Add a hook to `hooks/useQueries.ts`.
  4. It throws on failure; it never returns empty.
- **A new drawer** follows the five steps in `docs/specs/drawers.md`: store flag, `isAnyDrawerOpen`, `GlobalModals`, back history, `closeOverlays`.
- **Only real data:** nothing invented or faked in the app. Demo Messages is an explicit, labelled setting.
- **Text inside the app is in English.**
- **Names:**
  - A callback prop is `onX` (`onClose`, `onUserClick`; a changed value is `onXChange`), never `handleX` or `setX`.
  - Open flags are `isOpen`.
  - Store setters come from `useStoreSetters()` and are not passed down as props.
- **Types:** strict TypeScript. Use Bluesky's own types (`@atproto/api`) or a short local type for what the code reads. No new `any`.
- **New icons:** import them by name from `lucide-react` in `src/constants.tsx`. Never use `import *`, which would ship every icon.
- **`EMOJI_TAGS` keys must be unique** (`components/drawers/emojiData.ts`): a duplicate silently drops tags.
- **Design changes:** check the part's spec in `docs/specs/` first, and update it afterwards.
