# Home feed and posts

The Home feed and every vertical feed of posts, one post on screen (`FeedItem`), swiping between posts, full screen, the post menu, threads, quotes, text-only posts, sound and video, feed feedback, resuming after a reload.

**Code:** `src/components/feed/` (`FeedItem` and its parts, `HomeFeed`, `HomeFeedSelector`, `ContextMenuDrawer` the post menu, `QuoteCard`, `TextPostCard`, `ImageGallery`, `SocialPill`), `src/hooks/useHomeFeed.ts`, `useSwipePager.ts`, `useThreadSwipe.ts`, `usePostPress.ts`, `usePostEngagement.ts`, `useVideoPlayback.ts`, `useVideoScrub.ts`, `useImagePreload.ts`, `src/services/feedFeedback.ts`, `src/utils/resumeState.ts`, `src/utils/textFonts.ts`, `src/utils/followingSort.ts`, `src/utils/endStall.ts`.
**Without an account** it changes: [`signed-out.md`](signed-out.md).
**Final design (1.0):** `docs/design/feed/` (`posts.png`, `posts-2.png`, `menus.png`). **Design rounds:** `docs/history/design/quotes/`, `docs/history/design/text-posts/`, `docs/history/design/threads/` and the round folders named below.

## FeedItem decomposition

`src/components/feed/FeedItem.tsx` is the post's frame: its middle (video, photo, carousel or text card), full screen and the thread's slide. Split on 2026-12-19 (round 1.1 phase A, no change in behaviour: every screenshot identical) into:

- `src/components/feed/PostActions.tsx` (+ `ActionButton.tsx`) — the right-side buttons
- `src/components/feed/ImageGallery.tsx` — touch-swipe multi-image viewer with dot indicators
- `src/components/feed/TextPostCard.tsx` — a text post's middle
- `src/components/feed/PostInfo.tsx` — bottom left: "@x reposted", author line, what is quoted, the words, the social pill (`feed/SocialPill.tsx`, its query lives here)
- `src/components/feed/PostOverlays.tsx` — swipe hint, full screen auras; `CounterPill.tsx` — the thread and carousel pill, content-warning cover, double-tap heart, a paused video's Play / Mute
- `src/components/feed/VideoTimeBar.tsx` + `src/hooks/useVideoScrub.ts` — the time bar and dragging it
- `src/components/feed/RepostConfirm.tsx` + `src/hooks/usePostEngagement.ts` — like / repost (optimistic) and "Repost or Quote"
- `src/hooks/usePostPress.ts` — tap, double tap, hold for full screen, lock
- `src/hooks/useThreadSwipe.ts` — a thread moved through sideways (which post shows, the slide, the pan kept per post)
- `src/components/feed/PhotoFrame.tsx` (one photo, drawn the same everywhere), `feed/FullBox.tsx` (full screen's box and light), `feed/photoMemory.ts` (photos already loaded and their shapes), `feed/postLayout.ts` (shared sizes, `quoteRoom`, `quotesWordsOnly`)

## Swiping between posts

`src/hooks/useSwipePager.ts` handles TOUCH swipes in the three vertical feeds (home, profile post viewer, search post viewer): it turns scroll-snap off during the gesture and animates the settle itself, because browsers don't allow changing scroll-snap's speed. Mouse wheel, keyboard and `scrollTo` still use native scroll-snap. Tuning values are in `src/config.ts` (`FEED_SWIPE_*`). Decisions use the finger's movement, not the scroll position (a swipe can interrupt the previous animation). Elements that must not start a swipe: `.progress-bar-container` or `data-no-swipe`.

Keep `FeedItem` props stable (`useCallback`): otherwise every mounted post re-renders mid-swipe. Off-screen posts pause their animations (`animationPlayState`). `tests/swipe.spec.ts` covers it; on a busy computer quick swipes can arrive late, so its `quickSwipes` helper checks their real timing and retries.

## Virtual rendering

The vertical feed renders only **±2 posts** around `activeFeedItemIndex` (max 5 `FeedItem` nodes mounted at once). Do not bypass this — it prevents OOM crashes on long scroll sessions.

**Which copy of a photo (2026-12-14, modernization phase 4).** Bluesky serves each photo as a thumbnail (fits inside
1000×1000) and the original. A post loads `feedImageSrc()` (`src/utils/imageSize.ts`): the thumbnail when it has at least
as many pixels as the screen shows for that photo (shape, Fill/Fit, device pixels), else the original — the same
look with much less memory on desktop; phones keep the original. Galleries do it per photo (`imageThumbs`,
`imageRatios` from the mapper), `useImagePreload` preloads the same copy, and quoted-post previews and the profile
grid use the thumbnail. Full-size viewers (zoom, lightbox) keep the original.

**The post on screen and the scroll always say the same** (owner 2026-12-31: Following often came up black until a scroll, and pulling to refresh changed nothing). Two causes, both fixed in `src/hooks/useHomeFeed.ts`:

- *New posts going in above.* The browser's scroll-snap went after the post it was on and stopped anywhere. Now, each time the list changes, the app decides where it stays: at the top, on what is new; further down, on the same post (or the same place, if that post is gone). It holds that place for two frames with the snap off. More posts at the end move nothing. Another feed of the pill opens where it was left once its list is drawn; if nothing was loaded, at its top.
- *A page with nothing to show* (all text-only posts, hidden by default): the list stayed empty and the next page was never asked for. Now it goes on, up to `MAX_EMPTY_PAGES` pages.
- **"This feed is empty"** (owner 2027-01-01, as in Bluesky's app; `emptyBecause` in `useHomeFeed.ts`, `[data-feed-empty]` in `HomeFeed.tsx`): only when the feed answered, sent no posts and has no more pages. Never while it loads, with no connection or when it failed (that keeps its own "Failed to load feed"). If it did send posts but my settings hide them all (text-only, filters, muted…) it says "Nothing to show here. Its posts are hidden by your settings". Pulling down asks again.

## Feed post edges

On phones the feed's height is rarely a whole number of screen pixels (e.g. 783 css px × 2.625 = 2055.375), so the next post's first pixel row used to show as a line under the active one, near the timeline. Each `FeedItem` covers its own top 1 px with a black strip (`[data-edge]`, `z-[80]`); keep it (a black shadow/z-index on the active post did not cover it). Don't use `clip-path` for it: phones repainted the whole post on every frame of the full screen animation and it flickered (owner, 2026-12-05). **Photos never change size in the full screen animation** (owner 2026-12-13, photos still flickered): a layer that changes size is drawn again on every frame and phones can't keep up. A single photo sits in `[data-photo-frame]`, a box with the photo's own shape covering the post (or inside it with Fit), sized by CSS against the post (`container-type: size` on the post, `cqw`/`cqh`; the whole post while its shape is unknown); full screen only scales that box (`photoFrame.scale`), the black rounded box around it is the only thing that resizes. Both auras keep the full screen box's size and are never resized: out of full screen they are scaled up to the whole post (`focusBoxStyle`, a transform), so they shrink with the black box on the same 600 ms curve while fading in, and grow back with it while fading out (owner 2026-12-14: the coloured border appeared at its final size before the photo got there). The photo's shape is the loaded picture's (a cached picture keeps it) before the post's own `aspectRatio`. The slow pan is a transform (`.photo-pan`, `@keyframes photo-pan` in `index.html`, `--pan` = the hidden width / 2), not `object-position` (redrawn every frame); in full screen it glides back to the middle from where it was (stopping it at once made the photo jump) and restarts from the middle afterwards. In a thread the sliding middle (`[data-thread-slide]`) clips at its edges (owner 2026-12-16: sliding to the next post showed the rest of a panning photo, moving on its own over the next one; `docs/history/design/threads/pan-clip-before-after.png`, `tests/threads.spec.ts`). **Carousel photos pan too** (owner 2026-12-16; they were always still before): in `ImageGallery` each photo sits in its own clipped slot (`[data-gallery-slot]`, `container-type: size`); with Fill and a known shape it is as wide as its shape needs (`max(100cqw, 100cqh × shape)`) and carries `.photo-pan` (`--pan` = hidden width / 2), running only for the photo on screen while the post is active and not in full screen; the others wait at their start, so a swipe never shows a photo jump or its hidden sides over the next one. In full screen the box takes the photo's shape, so the pan has no room and the photo shows whole (`tests/threads.spec.ts`, "carousel photos wider…"). **A thread's photos pan like a carousel's** (owner 2026-12-16: the next post's photo came in centred and still, then jumped once the post settled — the posts shared one pan): each thread post's photo is its own element (`key` = the post) with its own pan; where it was left is kept per post (`panTimesRef`, read from the running animation when the slide ends) and the photo starts again from there (`animation-delay`). While sliding, the neighbour (`PhotoFrame`) is drawn the same size (the loaded picture's shape, `srcShapes`) at that same point of its pan, held still — a post not seen yet at its start, like an unseen carousel photo — so nothing jumps (`tests/threads.spec.ts`, "a thread's photos each keep their own pan…"). Likewise the horizontal pager (`mainScrollRef` in `src/App.tsx`) never switches its overflow in full screen: switching `overflow-x-auto` ⇄ `overflow-x-hidden` made phones redraw every tab, and photos/text posts flickered when leaving full screen. It is always `overflow-x-hidden snap-x snap-mandatory` (2026-12-07, see *Swiping between posts*). Check with `devices['Pixel 7']` and the bottom rows of a screenshot. **Since 2026-12-29** (owner, Android app: slow and the photo flickered): the move takes 420 ms (`FOCUS_MS`; it was 600); a single photo of a known shape has no box that resizes at all — its frame, scaled, is exactly the full screen's box and has its round corners (`scalesWhole`); videos, carousels and text posts keep the box. The turning light (`FocusAura`) is a 128 px picture stretched to the box's diagonal, with soft edges made by a mask: before, two layers four times the box each, one with a 120 px blur on every frame, filled a phone's graphics memory. A **carousel** in full screen takes the shape of the photo on screen, not the first one's (`ImageGallery onActiveShape` → the post's `aspectRatio`), so every photo shows whole there; since later on 2026-12-29 each photo has its own box (next paragraph; owner 2026-12-15: photos were cut in full screen; `tests/swipe.spec.ts`).

**Only the post being looked at pans** (owner 2026-12-30): the photos around it wait at their place, and so does the one on screen while a drawer or a quoted post covers it (`[data-drawer-open]` / `[data-quote-open]` rule beside `.photo-pan` in `src/index.css`); it goes on from there. Measured: 3 s with the comments open cost 1,780 ms of graphics work, now 0 (the drawer's glass blurred the moving photo again on every frame).

**Stories** (owner 2026-12-30): the ⚡ button of the Home pill stays; inside there is only `StoriesSoon` ("Coming soon"), no menu. It is a state of its own (`isStoriesOpen` in `useHomeFeed.ts`), over the feed, which waits hidden and still at its post; any other tab of the pill, or back, returns to it. The old story mode of `FeedItem`, its menu and its types were deleted.

**Moving through a carousel or a thread in full screen** (owner 2026-12-29: the next photo came in out of full screen, moved to one side, and the way in was played again): nothing stays in the middle of the screen any more. Every photo of a carousel and every post of a thread, the neighbours too, has **its own box and light** (`FullBox.tsx`) in its own shape, and they slide in and out as they are. The way in or out is animated only when full screen itself turns on or off on that post (`FullScreen.moves`, `focusMoveRef`); a new post or a shape just learned is in its place at once. All photos are drawn by one component, `PhotoFrame.tsx` (the post's own, a carousel's, a thread's neighbours): one that arrives in full screen has no pan, so it is in the middle from its first frame. The lights turn in step (`animation-delay` from one clock). While the finger moves, only the `transform` of the strip (`ImageGallery`) or of the middle and its neighbours (`useThreadSwipe`, `slideAt`) is written, without React drawing the post at each step. `tests/threads.spec.ts`.

## Fullscreen / Focus Lock

A single tap on a video (or text post) plays/pauses only after `DOUBLE_TAP_MS` (280 ms, `src/config.ts`), so a double tap likes without cutting the video; the pause icon shows at once (`pendingPause` in `src/hooks/usePostPress.ts`), owner 2026-12-06 (`tests/swipe.spec.ts`). Hold the finger **still** 400 ms → Focus mode (headers/dock hide). The dock hides with `transform`/`opacity` only and keeps its 56 px height (`data-hidden` is set while hidden): animating its height resized the feed every frame and made the like button and caption flicker. Moving more than `LONG_PRESS_MOVE_TOLERANCE_PX` (10 px) cancels it, or ends it if it had started, so it never mixes with swipes or pull to refresh. Hold 3 s → Focus Lock (locked until explicit exit). Uses `aspectRatio` from `Post` for container sizing with `object-cover`. Managed via `isFullScreenHeld` / `isFocusLocked` in `useAppStore`.

## Coming back after a reload

Phones often reload a page that sat in the background. `src/utils/resumeState.ts` keeps the home feed (type, URI, title) and the post on screen in `sessionStorage` (this tab only; a new tab starts at the top). On start `src/hooks/useHomeFeed.ts` reads it, shows the saved feed without refetching (`useTimelineQuery(..., refetchOnMount = !isResuming)`) and scrolls back to the post once the feed is on screen. Lists are saved on the device with their first page only, except that feed: up to the post on screen and one more page (`trimForSaving` in `src/index.tsx`, 2026-12-14). **What belongs to one post, one search or one person is never saved** (owner 2026-12-16, the app got slow after a while): `NOT_SAVED` in `src/index.tsx` (social pill `postSocial`, same-author thread `selfThread`, comments, chats, followers, searches). Saved, they grew with every post seen (a real post weighs ~8 kB) and the whole cache is turned into text on every save (at most once a second), on the main thread, while posts slide; `selfThread` / `postSocial` also leave memory 10 min after they were shown (`tests/resume.spec.ts`, "what belongs to one post…"). The saved query cache keeps dates as dates (`serialize`/`deserialize` in `src/index.tsx`); change `PERSIST_BUSTER` to discard every saved cache. `tests/resume.spec.ts` (also a long feed: what is saved, and coming back to it).

## Post menu (three dots, `src/components/feed/ContextMenuDrawer.tsx`)

Design "R2 without titles" (owner, 2026-12-04), top to bottom: 4 quick tiles (Save, Translate, Copy text, Hide; **Translate** — also in the reply and message menus — goes through `src/utils/translate.ts`: it copies the text, and on Android in a browser sends it to Google's Translate app (`intent:` with `SEND`, the web page as fallback) because the app took the translate.google.com link and dropped its text, owner 2026-12-16; elsewhere the web page with the text, into the device's language) → playback card → for **someone else's post**: more/less like this, rows (mute thread, mute words & tags, mute @handle) and a red group (block, report); for **my own post** (`post.author.id === agent.session.did`): Pin to profile + Who can reply (L1 choice, writes a threadgate), then Delete. Rows reuse Settings' `SettingRow` with `plain: true`. The playback card (design "X3", owner 2026-12-04) is a 2-column grid of categories, each a small name over an L1-style segment (`Segment`/`Category`): **video** = Speed (0.5×/1×/1.5×/2×) · Quality (Auto/HD/SD, always one chosen) · When it ends (Repeat/Next) · Picture (Fill/Fit + a separate square Full screen button); **photo** = After 6 seconds (Stay/Next) · Picture + Full screen (Fill/Fit also applies to carousels, `ImageGallery fit`, owner 2026-12-09); **text** = After 6 seconds · Screen (Full screen). Repeat and Next are one setting (`autoScroll`), never two switches. Playback choices are device settings (`src/utils/deviceSettings.ts`: `playbackRate`, `videoFit`, `autoScroll`, `videoQuality`) applied to every post by `FeedItem`/`useVideoPlayback` (no speed badge on the post: the owner didn't want it); Next moves on when a video ends or after `AUTO_SCROLL_STILL_MS` on a photo/text, Repeat loops videos. Full screen is exactly the long-press focus lock (`setIsFullScreenHeld` + `setIsFocusLocked`), started while the menu slides away; no browser full screen (`requestFullscreen` resized the page and made it jump). Auto scroll keeps working in focus mode. "Show more / less like this" (only for posts from a feed that takes it, see *Feed feedback*) answers with only a reaction face picked at random from 8 per answer (design "S2", owner 2026-12-05: eyes, brows and mouth only, no circle, glowing blue for more / light gray for less, 96 px, 24 px above the menu's top edge, the like heart's `animate-heart-beat`; `FeedbackFace` + `src/components/feed/reactionFaces.ts`, generated from the approved mockups), then the menu closes; "less" hides the post only after the animation. **Mute thread / mute / block** (owner 2026-12-13: make sure they work): besides telling Bluesky, the whole thread or every post of that account leaves the lists already on screen at once (home feed, Explore, search; `src/utils/sessionHides.ts`, for this visit — Bluesky leaves them out of what it sends next), and Settings' muted / blocked lists are re-read. Hidden posts come only from Bluesky's `hiddenPostsPref` (`useHiddenPostUris`, also in profiles and search), so Unhide in Settings brings them back at once. Bluesky settings are re-read on every app start (`isSettingQuery` in `src/index.tsx`). `tests/settings.spec.ts`.

**What the post menu's mute / hide / block do on screen** (`src/utils/sessionHides.ts`; checked by `tests/settings.spec.ts`):
- **Hide** saves the post as hidden on Bluesky; it leaves the feed at once. Another post that quotes it still shows the quote. Settings → hidden posts → *Unhide* brings it back.
- **Mute thread** takes the thread off the feed until the next reload.
- **Mute @handle** and **Block** take all that person's posts off the feed at once, including ones already loaded further down.
- The menu offers only what fits the post: video-only controls are not shown for a photo; someone else's post and my own post get different rows (see above).
- In full screen, a photo with *Next* moves on by itself after 6 seconds.

## Feed feedback (`src/services/feedFeedback.ts`)

Owner 2026-12-09: Bluesky's feeds (e.g. "Video") kept showing the same posts in SkyReels, even after a refresh, while the official app got new ones. Like Bluesky's app (social-app `src/features/feedFeedback`), SkyReels now tells a custom feed what happened to the posts it served, with `app.bsky.feed.sendInteractions` sent **to the feed generator** (`atproto-proxy: <generator's service did>#bsky_fg`, from `getFeedGenerator`), batched every 10 s (`FEEDBACK_FLUSH_MS`) and at once when the app goes to the background or before a refresh: **seen** (the post on screen in the home feed, `src/App.tsx`), like / repost (`likePost` / `repostPost`), reply / quote (`createPost`), and "Show more / less like this" (`requestMore` / `requestLess`). Each post keeps where it came from (`Post.feedOrigin`: feed uri, the item's `feedContext`, the page's `reqId`, set in `getTimeline`). Bluesky's own ranked feeds (Discover `whats-hot`, Video `thevids`, …) get every event; other feeds only if they say `acceptsInteractions`, and only the events Bluesky sends them. **"Show more / less like this" shows only where it reaches the feed** (never on Following, profiles or search). Bluesky's own feeds also get its app's headers (`bskyFeedHeaders`, copied from social-app's `createBskyFeedHeaders` + `createBskyTopicsHeader`, owner 2026-12-13 "Video" still differed): the account's interests from Settings → Interests as `tags;updatedAt`, (not the place: `ip.bsky.app` answers only to bsky.app, checked 2026-12-26, so an old kept one was sent for ever; removed) platform `web`, the time zone. Which feeds count as Bluesky's own = social-app's `BSKY_FEED_OWNER_DIDS`. Every request also sends `Accept-Language`: the content languages chosen in Settings, or else the device's languages as plain codes (`deviceLanguageCodes`, like the official app's default), never empty. **Refresh** = a fresh first page: the loaded pages are dropped before refetching (`initializeRealData`), not every page asked again with its old cursor. Every request to Bluesky's services (`app.bsky.*`, `chat.bsky.*`) also carries the two random ids Bluesky's app sends (social-app `withDeviceSessionHeaders`, checked 2026-12-15): `x-atproto-device-id` (kept on the device, localStorage `skyreels_device_id`) and `x-atproto-session-id` (a new one after 5 minutes without use), added in `AccountSession.fetchHandler` (`src/services/deviceIds.ts`); owner 2026-12-15: "Video" and another feed returned exactly the same posts on every refresh while Bluesky's app got new ones. A refresh that fails keeps the posts on screen and says so with Bluesky's reason, as a notice "Couldn't refresh this feed: …" (owner 2026-12-15: "Video" kept the same first video with nothing saying why; before, the error only showed at the end of the feed). `tests/feedfeedback.spec.ts` (the fake server's `getFeed` gives `feedContext`/`reqId`, `sendInteractions` is recorded in `writes`).

**A refresh is what the feed answers** (owner 2026-12-26: nothing forced or reordered to look new): the first page asked again without a cursor, never from the browser's own copy (`cache: 'no-store'`), shown in the feed's order. A batch of feedback that fails is told again with the next one. `?feedcheck` after the app's address (`src/services/feedCheck.ts`, temporary) asks "Video" as the app does and then changing one thing at a time, and shows which one brings other posts (TASKS, "Video" stuck).


## Likes, reposts and follows (owner 2027-01-02)

One way for all of them, wherever they are tapped: `useToggleLike`, `useToggleRepost`, `useToggleFollow` (`src/hooks/useMarks.ts`, over `settle` in `src/utils/settle.ts`). Never call `likePost` / `followUser`… from a component.

- **Shown at once** in every list that holds the post, and kept there: a post left behind comes back with its heart.
- **If Bluesky doesn't take it, it is put back as it was and says so** ("Couldn't like it", "Couldn't follow"…). The feed isn't asked again: it would change under the finger.
- **One request at a time for each; the last tap wins**: two quick taps leave Bluesky as the screen says.

## Videos play by themselves (owner 2026-12-17)

A video never waits paused for a tap unless the user paused it (or Settings → Autoplay is off). A post opened on its own — profile grid, Search, the Library, a notification — and the next post of the Profile / Search viewers or of a thread's carousel reset the shared pause (`setIsPaused(false)` + `setIsUserPaused(false)`: `playOpenedPost` in `src/hooks/usePostOpeners.ts`, the `selectedPost` effect and `handleProfileFeedScroll` in `ProfileTab`, `playViewerPost` in `SearchTab`, `goThread` in `FeedItem`); a comments drawer opened in front of it (a reply's thread) pauses it again. The Profile and Search viewers count as active only while their page is on screen (`isOnScreen`), so unpausing never starts a video on a page behind. `useVideoPlayback` has a play guard: while a video should play it starts it again when data arrives (`loadeddata`/`canplay`) or when it is found paused (a refused or cut-short `play()`), and if its time sits still 2 s it steps over a gap before its first data or asks hls.js to load again (`tests/autoplay.spec.ts`).

## GIFs keep looping (owner 2026-12-16)

A GIF posted to Bluesky is a short silent video (`presentation: 'gif'`, HLS). Some of them say they last a little longer than their last frame (frames shifted by B-frames, no sound track): the player then waits at the end for a frame that never comes, without firing `ended`, so the GIF played once and froze. `src/utils/endStall.ts` (`watchEndStall`) watches every video in the full view (`src/hooks/useVideoPlayback.ts`) and in the comments' media viewer (`HlsVideo` in `src/components/comments/ReplyMedia.tsx`): when a playing video stays stuck within 1 s of its end with everything loaded, it starts again from 0 if it loops (Repeat), or fires `ended` so Next moves on. `tests/gifloop.spec.ts` (fixture `tests/fixtures/gif-hls/`, a GIF-like video made with ffmpeg that froze before the fix).

## Sound: volume up unmutes (owner 2026-12-13)

Videos start muted; turning the device's volume up turns the sound on (`useAppStore`). The Android app sends `skyreelsvolumeup` to the page (`MainActivity.dispatchKeyEvent`, the volume still changes); on a computer the `AudioVolumeUp` key does it. A phone's browser (and the PWA) never tells a web page about its volume keys, so there the sound is turned on with the speaker button. The app's root says the state in `data-sound` (`tests/swipe.spec.ts`).

**Following and its two orders** (owner 2026-12-15). Home's "Following" is Bluesky's own Following timeline (`agent.getTimeline`, the account's Following-feed settings applied by `passesHomeFeedPrefs`). Its menu has two orders (`followingSort` in `src/hooks/useHomeFeed.ts`, default Time): **Time** = newest first, by when each item reached the timeline (`Post.feedSortAt`: the repost's time for a repost, else the post's `indexedAt`); **Relevance** = most likes + reposts + replies first. Each loaded page is sorted on its own (`src/utils/followingSort.ts`), so loading more never moves posts already seen; ties keep Bluesky's order. `tests/unit/followingSort.unit.ts`.

**Up to 10 pictures** (2026-12-27): Bluesky sends 5 or more in another embed, `app.bsky.embed.gallery`; `picturesOf` in `mappers.ts` reads both kinds, so they are a carousel like any other everywhere (Home, grids, quotes, comments, Replies). Never read `embed.images` directly.

**An open carousel** (owner 2026-12-15, designs "K2" / "K2b", `docs/history/design/round-12-15/carousel.png`): `ImageGallery` shows one glass pill at the top, **always centred on the screen**: since 2026-12-15 (design "D1", owner, `docs/history/design/round-12-15/carousel-dots.png`) only dots — one per picture, the one on screen stretched into a small white pill with its number; no icon, no "1 / 3" (`[data-gallery-counter]`, `aria-label` "Photo n of N", `[data-gallery-dot="on"]`). A photo follows the finger exactly while dragged (until 2026-12-15 it moved 1/N as far, then jumped into place on release). In Home it sits just under the header (the feed pill takes the header: `top: 51px + safe area`, a little closer since 2026-12-15); in the viewers with room in their header (Profile page — also posts opened from notifications — and Search / Explore) it sits inside the header bar, between ← and the bell (`FeedItem galleryCounterInHeader`). The quoted post viewer (a quote opened from the post's words, `GlobalModals`) hides Home's feed pill, so its pill sits inside the header too (owner 2026-12-20). It fades out in focus mode. The old dots after the caption and the counter hidden under the bell are gone. `tests/swipe.spec.ts`, `tests/profile.spec.ts`.

**The social pill** (owner 2026-12-15, `docs/history/design/round-12-15/social-pill.png`; replaces the old made-up "Original Sound"): under the caption, a small glass pill with real information about the post on screen, the first that applies (`getPostSocial` in `src/services/atp.ts`, `usePostSocialQuery`, asked for the post on screen and the ones rendered around it — so it is ready when a swipe arrives (owner 2026-12-15: it appeared late) —, not for text-only posts): **P1** "Liked by Lucia, Kenji and 3 others you follow" — people I follow who liked it (the first 100 likes), up to 3 faces; **P2** "Followed by Lucia, Ana and 12 others you follow" — only when I don't follow the author and it isn't mine (Bluesky's `knownFollowers`); **P3** "2,468 followers", with "You follow · " before it when I do. A tap opens the people: P1 the "Liked by people you follow" drawer (`FollowsDrawer` type `likes`), P2/P3 the author's Followers (people I follow first). While it loads the line keeps its height; if Bluesky can't answer there is no pill. `tests/socialpill.spec.ts`.

**Views on my own posts** (owner 2026-12-26, design **"B"** + "E" + "F", `docs/history/design/post-views/`): a second pill beside the social one, eye + "1.8K views" (`ViewsPill` in `SocialPill.tsx`, `[data-views-pill]`). The number is Bluesky's estimate (`viewCount` on a post → `Post.viewsCount`): it is sent **only to the post's author**, only for posts made since Bluesky started counting, and never as 0; without it nothing is shown, never a made-up number. Like in Bluesky's app it also needs the account to be an adult's (`declaredAgePref`, or the birthday) and "show views" on (`hidePostViewCounts` in `bskyAppStatePref`, the same setting as Bluesky's app; `useShowsViews` in `src/hooks/usePreferences.ts`, asked only when there is a number). The social pill shortens to make room; both appear together. A text-only post has the views pill alone, with its words 30 px higher (`VIEWS_ROOM`). A tap opens the drawer (`docs/specs/drawers.md`, *Post views*); in the profile's grid: `docs/specs/profile.md`. `tests/views.spec.ts`.

**Made with AI** (owner 2027-01-01; tag "A" with only "AI", menu option "A"; `docs/design/feed/ai-*.png`): a violet "AI" tag beside the social pill (`AiPill`, `[data-ai-pill]`), the same colour always: a **shield**, the file's signed mark proves it; a **person**, the author says so. A tap opens why (`AiDrawer`, `docs/specs/drawers.md`). Never a guess from how it looks, and no tag without proof or the author's word (owner: no false positives).
- **By itself** (`usePostAi`, `src/services/aiMarks.ts`), for the post on screen for 0.7 s: (1) a clear hashtag (`AI_TAGS`: #aiart, #madewithai…; not #ai nor a tool's name; nothing if the post is against AI, e.g. #noai); (2) `firstLook`: about 16 kB of the original file on its author's server (Bluesky's own copies lose the mark), jumping through its structure to where Content Credentials (C2PA) go, also when that is at its end (WebP). Only its first picture or its video, each file once. Only if that place exists is the file read whole (up to 10 MB), and only if it says AI is the signature checked: the C2PA library (`aiProof.ts`, 3.4 MB to download, once) is a part of its own. With the phone's data saver on, only the hashtag.
- **"Check for AI"** in the ⋯ menu, a violet row above the mute ones (mine too; not on words, links or GIFs): every picture, whole (videos: up to 30 MB, or 200 MB when marked), and notes nobody signed. Meanwhile the row says "Checking the original file…"; the answer opens in the drawer and a mark found stays as the tag. A file that can't be read is a notice, never "nothing found".
- **Proved** = the signature holds and its maker is in the standard's public lists ("Trusted"). A broken signature, an unknown signer (anyone can make one) or a bare note gets no tag: "Check for AI" says "It says AI, without proof". **Parts** = AI used on something that began otherwise (`src/utils/aiStore.ts`); the mark doesn't say which parts.
- **Limits:** most AI pictures lose the mark before they are posted (2 of 130 had one in AI feeds, 0 of 25 videos, measured 2027-01-01), so most tags come from hashtags. Posting from SkyReels also takes it off (`photoMetadata.ts`). Accounts on a server of their own can't be checked: the security policy in `index.html` only allows Bluesky's servers and where they send the file (`*.r2.cloudflarestorage.com`); `wasm-unsafe-eval` is there for the library.
- **The estimate** (owner 2027-01-01, "B", `docs/design/feed/ai-estimate*.png`): after "Check for AI" the drawer offers to look at the picture or video itself, **whatever was found** (owner 2027-01-01: also with the tag already there; then the reason comes first, with a "Look at the picture too" button, and the estimate never takes the tag back nor looks without asking) (`src/services/aiGuess.ts`, `aiGuessWorker.ts`, `GuessBody` in `AiDrawer.tsx`). Three steps: "Nothing clear", "Some signs" (≥ 0.9961), "Strong signs" (≥ 0.999). Always with the dashed "Estimate" pill, **never a tag on the post, never by itself**.
  - It runs on the device, in a worker that ends with the answer (about 180 MB while it works). Nothing is downloaded until asked: 25 MB of detector (`public/models/ai-look-1.onnx`, kept in the cache `skyreels-ai-look`) + 4 MB of `onnxruntime-web`; once kept, the next check looks without asking. The APK doesn't carry it: it asks the published app (`public/_headers` lets it, `VITE_APP_HOST`).
  - Measured on 1,085 Bluesky pictures in two sets of different authors, the second measured to check the first ("strong" was made a little stricter after it, from 0.9986 to 0.999) (350 from AI feeds that say so / 353 human art / 382 photos): strong 41% / 1.4% / 0.8%; some or strong 72% / 7.1% / 1.8%. In the second set alone: strong 45% / 1.9% / 0.9%, some or strong 76% / 7.9% / 0.9%. So "some" is said of 1 in 14 human drawings: its text says not to take it as a yes. About 0.7 s a picture, 3 to 5 s with the processor slowed 4 to 6 times; not measured on a real phone.
  - `src/utils/detectorInput.ts` makes the picture smaller like Pillow does, as the detector learned it; a browser's own way changes the answer. 70 real pictures in Chromium: 63 at the same level as measured, the other 7 next to a limit.
  - A new detector: another file name (it is kept for a year), its size in `MODEL_SIZE`, under 25 MiB (Cloudflare's limit), levels measured again. This one was made from `commfor384_web_v13_fp32.onnx` (links and licence in `public/models/LICENSE.txt`) with onnxruntime's `quantize_dynamic` (int8 per channel, MatMul and Gemm only, after emptying the file's `value_info`).
- **The estimate of a video** (owner 2027-01-01: a clear AI video went through "Check for AI" and it only said that no mark was found): six moments spread evenly (`src/services/videoFrames.ts`, a player that is never on screen), each looked at like a picture. "Some signs": two moments ≥ 0.9961; "Strong signs": also an average of 6 or more over all of them, as log-odds (`videoLevel`). It reads the original file (up to 30 MB, the one just checked), because Bluesky's copy is compressed again and the owner's example fell to "Some signs" with it; the copy only when the original is bigger or this browser can't play it. Measured on two sets of 330 Bluesky videos each (110 whose posts say AI, 110 ordinary, 110 animation / 3D / games; 605 could be read; the limits were adjusted after seeing both): "Some" or "Strong" 55% of AI / 6.5% of ordinary / 12% of animation; "Strong" 28% / 0.5% / 3.3%. (Left out of the count: four ordinary and one animation that looked like AI nobody declared, judged by eye.) Real ones it flagged: a TV interview (average 5.7, why "Strong" starts at 6), a hand with a craft mask, a game: all "Some". So it still misses almost half. Tried and left out: looking at the sides of the picture too, and a second detector (commfor, detectra): no better. `tests/unit/aiGuess.unit.ts`.
- **Detectors that guess from the picture, measured** (2027-01-01; 437 Bluesky pictures: 131 from AI feeds that say so, 137 from human-art feeds, 169 from photography feeds; labels by feed, so a few "human" ones are undeclared AI). Free models that run on the device, share flagged as AI of AI / human art / photos: `angelhd25/ull-ai-image-detector` v13 (88 MB) at 0.99: 65% / 5.8% / 2.4%; `Vontra/detectra-v1` (44 MB) at 0.97: 46% / 6.6% / 0.6%; sieve int8 (24 MB) at 0.99: 74% / 24% / 4.1%; two agreeing (detectra + v13, 0.99): 34% / 2.2% / 0%. Human digital art is what they get wrong, so none is good enough for a tag by itself. The v13 one, made small, is the estimate above. Google's SynthID check has no open API; the community labeler `aimod.social` gave no label on any of the 437 through Bluesky's public API.
- **The list of known makers**, `src/assets/c2pa-trust-list.pem`, is a copy of two public lists: the official one (`c2pa-org/conformance-public`, `trust-list/C2PA-TRUST-LIST.pem`) and the closed earlier one (`contentauth/verify-site`, `static/trust/anchors.pem`). Refresh the first now and then, or new makers count as unknown.


**Quotes and reposts** (owner 2026-12-16, design "Q1", `docs/history/design/quotes/batch-1.png` and `batch-2.png`; `src/components/feed/QuoteCard.tsx`). Under the quoter's name pill an arrow line says what is quoted — "Quoting @x" with x's tiny avatar, "Quoting a post" (the quoted post is gone), "Sharing a feed / list / starter pack" — and under it a glass card with **only what the quoted post says** (its @handle is never repeated: the arrow line already names it), tappable (">", opens the quoted post). **The card always goes above the quoter's own words.** The quoted post's picture is the big one when the quoter added none (the mapper promotes it); when the quoter has their own photo or video, the card shows the quoted one small (44 px, with a ▶ for a video). Cases (`tests/quotes.spec.ts`):
- **Quoted post with only words, quoter added nothing**: the quoted words are the post (the big text card), and instead of a card a chip **"Open original post ›"** with the author's avatar (owner: not "Open @x's post", it repeated the name).
- **Quoted post is a reply**: the card's top line says "↩ Replying to @x" (the parent's author, looked up by its DID while the post is on screen: `Post.replyToDid`, `useProfileQuery`). No "thread 2/3" (owner: it made no sense there).
- **Quoted post quotes another**: the card's top line says "Quoting @x" (`quotedPost.quotedPost`).
- **Gone** (`record#viewNotFound` / `viewBlocked` / `viewDetached` → `Post.quoteTarget` `{ kind: 'gone' }`): a **thin** 28 px pill, not tappable: "Deleted post", "Post from a blocked account", "Removed by its author" (owner: much thinner than a card).
- **A feed, list or starter pack** (`generatorView`, `listView`, `starterPackViewBasic` → `quoteTarget`): its avatar (or an icon), its name, and "Feed by @x · 1.2k likes".
- **A plain repost**: unchanged, "↳ Reposted by @x" under the name.
- **The whole handle** (owner 2026-12-20): "Quoting @x", "Reposted by @x" and "⟲ @x reposted" show the full handle (`bob.bsky.social`, not `bob`), cut with … only when it doesn't fit the line.
- **A repost of a quote**: "⟲ @x reposted" **above** the name pill, lined up with the pill (not the avatar), then the quoter's pill, "Quoting @y", the card and the quoter's words.
- **A reposted reply**: "Reposted by @x" and a chip **"↩ Reply in @y's thread ›"** that opens the thread's first post (`Post.threadRoot`, from the feed item's `reply.root`, set by `withThreadRoot` in `src/services/atp.ts` for reposts only).

**My repost** (owner 2026-12-16): a post I reposted, opened from my profile (or any feed where the repost is mine: `repostedBy` is me and `repostUri` is set), has **"Delete repost"** in its ⋯ menu, **the last option of all** (below Block / Report, owner 2026-12-16), which removes the repost (`useDeleteRepostMutation`) and takes it off the list.

**Deleting asks first** (owner 2026-12-16): "Delete post" (my own post, whatever kind: a photo, a quote, a thread's post) and "Delete repost" open a small card in the middle of the screen, the menu dimmed behind it — the composer's "Save this post as draft?" look (red warning sign, title, one short line): "Delete this post?" / "It will be removed from Bluesky. This can't be undone." or "Delete this repost?" / "The original post stays. It just leaves your profile.", with **Cancel** (white) and **Delete** (red). Tapping outside or back closes only the card (`useBackOverlay` `postMenuDeleteConfirm`, transient). Replies in the comments already asked in their own menu ("Delete this reply?", `ReplyMenu`). `tests/quotes.spec.ts`.

**A thread as a carousel** (owner 2026-12-15): a thread one person wrote as several posts — each post answering **their own** previous one; other people's replies never count — is moved through sideways inside the post, like a carousel. Found with `getSelfThread` (`src/services/atp.ts`: `getPostThread` 30 levels up and down; the author's first answer to each post, oldest first) through `useSelfThreadQuery`, asked only for the post on screen and only when it has replies or is itself a reply. The grid and the feed don't change. Opened, a glass pill of dots (no icons; `[data-thread-dots]`, `aria-label` "Post n of N in this thread"); since 2026-12-15 (design "A", owner, `docs/history/design/round-12-15/thread-pill.png`) the post on screen is a small **blue** pill with its number, while a carousel's photo is a **white** one, so the two can be told apart in the same pill sits where the carousel pill goes (under Home's header, or inside the viewers' header); a post with several photos shows one pill: the thread's dots, a thin line, then the photos' counter (`ImageGallery threadDots`). A swipe right-to-left shows the next post (left-to-right the previous; nothing past the ends): its text, media, likes, replies and reposts, its menu and share (`FeedItem` `threadIndex` → `activePost`); in a post with photos the photos go first and a swipe past the last / first photo moves on (`ImageGallery onEdgeSwipe`); coming back from the next post it opens on its **last** photo (`startAtEnd`), so going back retraces the way forward. The post's container takes the swipe (`data-no-tab-swipe`), so the side menu / notifications don't open from it. **How it moves** (owner 2026-12-15, option "B"; before, the whole post faded and slid 48 px, and the pill flickered): only the post's middle — its photo, video or text card (`[data-thread-slide]`) — follows the finger, with the previous / next post's middle beside it (`[data-thread-peek]`, the same picture it will show, so it is already loaded and doesn't fade in from black: `loadedSrcs`, read while drawing — `photoShown` — and the post's own state reset in a layout effect, before the first paint; owner 2026-12-17: after a text post the settled photo was drawn hidden and faded in again, a "blink", `tests/threads.spec.ts` "never blinks"); past the first / last post it only gives a little. Let go past 60 px and it slides into place in 300 ms (`THREAD_SLIDE_MS`), then the post changes. **Two posts with the same video** (owner 2026-12-16, a real thread embeds one video twice): each post's `<video>` is a new element (keyed by the post), so `useVideoPlayback` loads the source again on `sourceKey` (the post id), not only when the URL changes; before, the second post's player never got the video (duration shown as `--:--`). **At rest nothing is transformed** (owner 2026-12-16, Android): the middle gets its `transform` only while it moves (`sliding` in `FeedItem`; the neighbours sit beside it with `left`/`right`), because on Android a video inside a transformed layer stopped drawing — a thread's second video, then the first one again, wouldn't play — and full screen flickered with see-through patches (`tests/fixtures/hls/` is a tiny HLS stream for this test). The pill, the buttons, the counts and the description never move: they just show the new post's when it settles. The pill is **one element** the post draws itself (`CounterPill`; `hideCounter`/`onIndexChange` on `ImageGallery`), for posts with or without several photos, so it is never drawn again. A gallery leaves the swipe past its first / last photo to the post (`passEdges`). **A long thread** (owner 2026-12-29: its pill went over the buttons and out of the screen): the pill keeps its place and shows only the dots around the post on screen, a smaller one at each side with more; how many depends on the room left by the header's buttons (or a paused video's, under it), shared between the thread's dots and the photos' (`src/components/feed/CounterPill.tsx`, `src/utils/dotWindow.ts`; the carousel's pill is the same piece). **Comments** of a post after the first open its own level of the thread, with ← going up level by level — the comments drawer already does that for any reply (`getReplyContext`). `tests/threads.spec.ts`.

## Text-only posts: three styles

Owner 2026-12-15, mockups in `docs/history/design/text-posts/` (rounds 2–7); built in `src/components/feed/TextPostCard.tsx` (used by `FeedItem`'s `textCard`, also for a thread's neighbour post), `tests/textposts.spec.ts`. A text-only post in the full post view is shown in one of three styles. The style chooses the font; the **background colour** is chosen apart (see *Background* below). All three are available; Settings → Display → **Text Posts Style** (one row, its description "Sans · Inter") opens a page of its own with **Style** (Sans · Serif · Mono), **Text Font**, **Text Size**, **Text Alignment** and **Line Spacing**, in that order, then a **Background** section; all but the font are always open (no chevron), the font is a row that opens its list (owner 2026-12-15, `docs/history/design/text-posts/settings-text-posts.png`; shorter names and Line Spacing owner 2026-12-20). Device settings `textStyle` / `textAlign` / `textFonts` / `textSize` / `textLineSpacing` in `src/utils/deviceSettings.ts`. **Line Spacing:** Tight · Normal (default, the style's own) · Relaxed · Loose = the style's line height × 0.92 / 1 / 1.18 / 1.36 (`TEXT_SPACING_FACTORS`); the words are fitted again with it. **Reopening:** after changing an option there, closing and opening Settings again shows the same page (Text Posts Style or the font list), until the user goes back to the main list (arrow or back); the font list's arrow goes to Text Posts. Kept in memory only (a reload opens the main list).

| Style (Settings) | Font | Details | Mockup |
|---|---|---|---|
| **Sans** | Inter, bold (owner 2026-12-15, was semibold) | — | `sans-fonts.png` (round 6) |
| **Serif** | Newsreader, medium | Big opening quote mark “ at the top left, in the words' colour at 45 % — always top left whatever the alignment, on its own layer under the words, which take the whole space and may sit over it (owner 2026-12-17) | `serif-charcoal.png` (round 4, C2) |
| **Mono** | JetBrains Mono, medium | — | `mono.png` (round 7, M3) |

**Background** (owner 2026-12-15, replaces the profile glow behind Sans and the fixed Graphite; `docs/history/design/text-posts/backgrounds.png`): Settings → Text Posts → Background, swatches in two rows. Since 2026-12-17 **sober colours** (owner: the first ones were too colourful; design "B · Stone", greys with only a hint of colour, `docs/history/design/text-posts/backgrounds-sober.png`, `round9.cjs`; option A "Muted" was not chosen). **Dark:** Graphite `#18191c` (default), Black, Steel `#1b1e23`, Olive `#1d201d`, Smoke `#201e22`, Clay `#231f1f`, Taupe `#221f1c`. **Light:** Paper `#f3efe6`, White, Fog `#eaecef`, Stone `#e8eae5`, Ash `#eae8ec`, Linen `#efeae7`, Bone `#efebe1` (`TEXT_BACKGROUNDS` in `src/utils/textFonts.ts`, device setting `textBackground`, an id; unknown = Graphite; a saved first-round id moves to the colour in its place — Navy → Steel, Butter → Bone…, `RENAMED`, `tests/unit/textBackgrounds.unit.ts`). The words turn black (`#141414`) or white (`#f4f5f7`) by themselves, whichever has more contrast (`textInkFor`, WCAG ratio); each swatch shows "Aa" in that colour. Every background has the faint paper grain (dark: lighter grain; light: darker grain). The counts and ⋯ of the actions column are white with their small shadow on every background, like every other post (owner 2026-12-17, once the bottom shade was back; the dark counts on light backgrounds were removed). The ⋯ sits in a small glass pill (34×22, the same glass as the round buttons, `data-more-pill`; option B in `docs/history/design/text-posts/dots-options.png`, owner 2026-12-18; A, a stronger shadow, and C, a full circle, were not chosen) on every post, so it reads above the shade on light backgrounds; the tap area stays 44×44. The author line has **the same bottom shade as every other post** (`[data-bottom-shade]`, `h-1/3`, owner 2026-12-17: leaving it out was why the author pill read badly there), so the author line, the time and the pill keep their usual colours, the server's name in the usual green (the darker green and the dark time of earlier that day were removed). `docs/history/design/text-posts/light-shade.png`. The round 8 mockups (`reading.png`: tweet card, post + replies, text pack, reading page) were all rejected.

**Grain** (owner 2026-12-27, phones too): a very fine, subtle photo grain over every text post's background, whatever its colour, and over the text cards of the grids (profile, Library, Search, Explore). `src/assets/grain-light.svg` (light specks, 12.5 %) on dark backgrounds and `grain-dark.svg` (10 %) on light ones, by the `.text-grain` / `.text-grain-dark` classes: a drawing, so it is made for each screen's own pixels. No blending, no filter on the page: the colours are the same without them. **Rejected:** a PNG tile, stronger (same day: "muy brusco, muy grueso", its repetition showed).

**@mentions** (owner 2026-12-27): in any text, they open the account's card through `openHandle` (`useAppActions()`), by its DID when the post says it (a handle can change); a notice says so when it can't be opened. An "@word" that isn't a whole handle is plain text. A new text with links gives `linkifyText` its handler, or its mentions look like links and do nothing (`tests/mentions.spec.ts`).

**Font and size** (owner 2026-12-15, `src/utils/textFonts.ts`): **Text Font** opens a page listing only the fonts of the chosen style's kind — sans fonts for Sans, serif for Serif, mono for Mono — each name written in its own font (only the names' letters are downloaded for that, Google Fonts' `text=`). The style's own font comes first ("the style's own"); the choice is kept per style (`textFonts: { sans, serif, mono }`), so changing style shows that style's choice. Lists: **Sans** Inter, Roboto Flex, Geist, DM Sans, Manrope, Plus Jakarta Sans, Figtree, Public Sans (the owner's list), Space Grotesk, Bricolage Grotesque, Outfit, Work Sans (bold); **Serif** Newsreader, Source Serif 4, Literata, Lora, Fraunces, Playfair Display, EB Garamond, Merriweather (medium), Libre Baskerville, DM Serif Display, Instrument Serif (regular: they have no medium); **Mono** JetBrains Mono, IBM Plex Mono, Geist Mono, Roboto Mono, DM Mono, Space Mono (regular), Fira Code, Source Code Pro (medium). All free (OFL / Apache 2.0). A chosen font loads from Google Fonts the first time it's needed and the words are fitted again once it can be drawn; Serif's quote mark uses the chosen font. **Text Post Size**: Fill (as big as fits, default), Large (up to 34 px), Medium (26), Small (20) — the words still shrink when they don't fit.

**Alignment** (a separate Settings choice, for whichever style): Left (default; the owner prefers it in every case), Right, Centred or Justified. Justified splits words with hyphens; on short posts it opens gaps between words (round 2).

Rules for all three:
- The words fill the free space under the top buttons (72 px + safe area), above the author line (`TEXT_POST_BOTTOM` 76 px + the dock's offset, + `quoteRoom(p)` for what sits between the author and the words: a quote card, a thin "gone" card, a chip, the "@x reposted" line; see *Quotes and reposts*), **the whole width** (18 px from each side, owner 2026-12-15); beside the actions column the lines get shorter (two floats in `TextPostCard`, measured from the "More options" button), so the words never pass under the buttons: the largest whole size that fits (binary search, `data-text-size`; up to 46 px Sans, 50 Serif, 38 Mono; at least 12), so a 300-character post (Bluesky's limit) still fits and a short one grows. Tight line spacing (owner 2026-12-15): 1.12 Sans, 1.1 Serif, 1.25 Mono. The post's own hashtags not already in the text follow it, dimmed. **Full screen** (owner 2026-12-20: after full screen the words were left smaller and off-centre, and flickered on the way): like the background, the words' frame is post-sized and centred (`[data-text-frame]`), so the 600 ms animation only trims them; they are fitted once for full screen (`focus`) and once back, never to a size halfway (`tests/textposts.spec.ts`).
- **The text is no longer repeated under the author** (only the author line, and the quoted post's card when there is one). The bottom shade is **the same as on photo and video posts** (a third of the post, fading out; owner 2026-12-17: the shorter one that covered only the author line ended in a hard edge).
- **Full screen:** the words are fitted again at once for the full screen box's final size (24 px from its edges); the background keeps the post's size and is only trimmed, like the other posts (no redraw per frame).
- The buttons, the author line and the dock keep their shape and place.
- Fonts: all free (SIL OFL / Apache 2.0). The three styles' own fonts (Inter, Newsreader, JetBrains Mono) are inside the app (`public/fonts/fonts.css`, 2026-12-18, the same offline); the other choices stay (owner 2026-12-18) and are downloaded from Google Fonts the first time they are drawn, then **kept on the device for offline use, only the chosen one of each style** (`loadTextFont`: Cache Storage `skyreels-text-fonts`, drawn with `FontFace`; choosing another deletes the previous one; `public/sw.js` leaves that cache and Google Fonts alone). Settings' previews of the names still come from Google (online only). `tests/textposts.spec.ts` ("kept on the device").

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`swipe.spec.ts`**
- Full screen: a photo is only scaled, and its light is small and never blurred

- A short quick swipe moves one post, in both directions
- Quick swipes in a row add up and never like a post
- A long swipe moves only one post
- A slow drag returns if short and moves if long
- Reversing a swipe before releasing stays on the post
- The last post does not scroll past the end
- Moving after full screen turned on leaves it and continues the gesture
- A long press still works when the finger trembles a little
- A slow swipe does not turn on focus mode, but holding does
- A double tap still likes the post
- Buttons work when tapped, but not when a swipe starts on them
- Galleries: sideways changes the image, a diagonal swipe changes the post
- Pulling down on the first post still refreshes
- A second finger ends the swipe cleanly
- A two-finger tap neither likes the post nor turns on full screen
- A tap on a video shows the pause icon at once, then pauses
- A double tap on a video likes it without pausing it, not even for a moment
- Videos start muted; turning the volume up turns the sound on (Android app event, or a volume key)
- A post with 10 pictures shows in Home as a carousel, up to the last one
- A carousel shows a centred pill of dots under Home's header, the active one with its number
- Full screen: a carousel box takes the shape of the photo on screen

**`threads.spec.ts`**

- A thread by one person: dots under the header, swipe moves through its posts with their own counts
- A thread post's comments open at its own level of the thread
- A post with no replies by its author is not a thread
- A grid tile of a thread shows two speech bubbles and its number of posts at the bottom right
- A thread slides only its middle; the pill and the buttons stay put
- Dragging a thread video's time bar moves the time, not the thread
- A thread of videos: each one plays when shown, there and back; at rest nothing is transformed
- A photo stops panning under a drawer and goes on from there when it closes
- Carousel photos wider than the post pan like a single photo: only the one on screen, clipped to its slot
- A thread's photos each keep their own pan: no jump when a post settles, and back carries on
- A thread's photo post never blinks when it settles, after a text post
- Full screen: the next photo of a thread comes in already in full screen, and stays put
- Full screen: the next photo of a carousel comes in already in full screen, and stays put
- A long thread's pill never touches the buttons or leaves the screen

**`quotes.spec.ts`**

- Full screen and back: the words never re-fit halfway, and come back exactly as before
- A quote of a photo: "Quoting @bob", a card with only his words, then the quoter's words below it
- A quote with its own photo: the card shows the quoted photo small
- Quoting words with no words added: the quoted words are the post, with "Open original post"
- Quoting a reply: "Replying to @x" on top of the card, no thread numbers
- A quote of a quote: "Quoting @x" on top of the card
- Sharing a feed: "Sharing a feed" and a card with its name, maker and likes
- A repost of a quote: "@bob reposted" above the name, lined up with the name pill
- A reposted reply: "Reposted by" and a chip to the start of its thread
- My repost: "Delete repost" in the ⋯ menu takes it back
- Someone else's repost: no "Delete repost"
- Deleting my own post asks first: Cancel keeps it, back closes the question, Delete removes it

**`textposts.spec.ts`**

- A text post: Sans by default, its words as big as fit, not repeated under the author
- Serif and Mono: their font, graphite, the quote mark only in Serif; the alignment applies
- Settings → Text Posts: every option open; Settings reopens there after a change, until back
- Settings → Text Posts Style → Line Spacing: more or less room between lines
- Settings: the font list follows the style (sans, serif or mono fonts) and the size caps the words
- Settings → Text Posts Style → Background: dark and light colours; the words turn black or white for contrast
- Serif's quote mark: top left with any alignment, the words may go over it
- On a light background the bottom shade is there; the author pill and the counts keep their colours
- The chosen text-post font is kept on the device, works offline, and the previous choice is removed

**`aimarks.spec.ts`**
- a signed mark: the tag comes by itself beside the social pill, a tap says who signed it, back closes
- parts of it made with AI: the same tag, the drawer says so
- no proof, no tag: a plain photo, a camera's signed one and an unknown signature; nothing heavy is read for the first two
- the author's hashtag: the same tag with a person, and the drawer says it is their word
- "Check for AI": every picture, whole; what it finds stays as the post's tag
- the estimate of a video: most moments, two or one of them; it reads the original, else Bluesky's copy; neither plays: it says so
- "Check for AI" finds nothing: it offers the estimate; an unproved note is told, without a tag
- "Check for AI" with the tag already there (hashtag, signed mark) or an unproved note: why first, then the picture itself can be looked at; the tag stays as it was
- the estimate: nothing is downloaded until asked; the real detector looks at the picture on the device, and is kept
- the estimate says strong signs / some signs / nothing clear: marked as an estimate, and the post gets no tag
- the estimate of several pictures says which one
- the estimate can't be made: it says so, "Try again" works
- a file that can't be read: a notice, never "nothing found"; a link has no option
- an account on a server of its own: it says it can't be checked

**`views.spec.ts`**

- My post: its views beside the social pill; a tap explains them, back closes; someone else's post has none
- A long social pill gets shorter: the views stay whole, left of the buttons
- No number from Bluesky, or an account that is not an adult's: nothing is shown
- "Show views on my posts" off hides them, is saved with the rest of Bluesky's app state, and Settings brings them back
- A text-only post of mine: the views under the author, the words end above them
- My profile's grid: views beside the likes, the thread badge on the same line, or above it when both don't fit; a post without them stays the same

**`socialpill.spec.ts`**

- Liked by people I follow: their faces and first names; a tap lists them
- Nobody I follow liked it, I don't follow the author: followed by people I follow; a tap opens Followers
- Otherwise: how many follow the author, "You follow ·" when I do

**`autoplay.spec.ts`**

- A video opened from a profile plays at once, even after pausing one in the feed
- A video whose first play() is refused still starts playing
- Any drawer or menu over a post pauses it, and closing it plays it again

**`gifloop.spec.ts`**

- A GIF in the full post view plays over and over
- A GIF in a reply, opened from the comments, plays over and over

**`preload.spec.ts`**

- After a moment on a post, its author's profile card opens complete at once
- A card whose profile is not read yet opens with it, never filling in after
- A saved feed's details show its creator's name and photo at once

**`followingback.spec.ts`**
- Coming back to Following with fewer posts than before, the post on screen is drawn at once
- Coming back to Following with a first page that has nothing to show, the next one is loaded and drawn
- New posts above while coming back to Following: at its top, the newest one; further down, the same post
- Coming back to Following with its posts still there: on the post it was on

**`resume.spec.ts`**

- After a reload the feed comes back to the same post
- A new tab starts at the top of the feed
- A long feed: only the pages needed to come back are saved, and it comes back
- What belongs to one post is not saved on the device, however many posts are seen

**`feedfeedback.spec.ts`**

- A post seen in a feed is told to that feed, through its generator, with its feedContext and reqId
- "Show more like this" really reaches the feed (requestMore)
- A feed that does not accept interactions gets nothing, and its posts have no "Show more / less"
- Bluesky's own feeds are asked like Bluesky's app asks them: languages, interests with their date, place and time zone
- A refresh that fails says why and keeps the posts
- A refresh asks for the first page again and shows what the feed answers, in its order; a "seen" that failed is told again
- `?feedcheck` compares the ways of asking for "Video", with nothing about the account
- Feeds are asked with the device and session ids, the same on a refresh

**`moderation.spec.ts`**

- A profile grid leaves out hidden posts and covers warned ones
- Notifications from a muted account are left out
- People with a "hide" label are left out of the search

**`marks.spec.ts`**
- A like Bluesky doesn't take is put back, says so, and the feed isn't asked again
- A like stays when its post is left behind and comes back, and can be taken away then
- Tapped twice quickly, Bluesky ends up as the screen: no like
- A like that can't be taken away stays, and says so
- A repost Bluesky doesn't take is put back and says so
- Follow on a profile: refused it comes back and says so; done and undone at once, it is undone on Bluesky

**`tests/unit/settle.unit.ts`**
- One request at a time and the last thing asked wins; refused, it answers how it was, and says it failed once; refused but no longer wanted, nothing failed

<!-- behaviour-checklist:end -->
