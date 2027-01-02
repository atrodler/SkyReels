# Drawers

The drawer contract (how every drawer looks, opens, closes and joins back history), how to add one, and every drawer except Settings and the composer.

**Code:** `src/components/drawers/` (`ShareDrawer`, `ReportDrawer`, `LibraryDrawer`, `EmojiDrawer` + `emojiData`, `HashtagMenu`, `ViewsDrawer`, `AiDrawer`), `src/components/comments/` (`CommentDrawer`, `ReplyMenu`, `ReplyMedia`), `src/components/app/GlobalModals.tsx`, `src/hooks/useSheetDrag.ts`, `useExpandableSheet.ts`, `useOpeningSlide.ts`, `src/utils/lazyOnOpen.tsx`, `src/utils/share.ts`, `src/utils/qrCard.ts`, `src/utils/reportReasons.ts`, `src/utils/viewHistory.ts`.
**Without an account** it changes: [`signed-out.md`](signed-out.md).
**Final design (1.0):** `docs/design/drawers/` (`drawers.png`, `library.png`). **Design rounds:** `docs/history/design/share/`, `docs/history/design/comments/`, `docs/history/design/report/`, `docs/history/design/library/`.

## Drawer UI pattern

**One glass for every drawer, phones too** (owner 2026-12-28, first on big screens): `#0a0a0a` at 70 % with a 40 px blur, a white 10 % border, and what is behind darkened 60 %. One rule in `src/index.css` (`.sheet`, `.sheet-place`), which wins over a drawer's own classes: a new drawer needs only `sheet`. Not the composer nor its own sheets. The comments and the profile card set it in their files; the card turns solid once it is pulled up (it becomes the full profile).

All drawers follow this interaction contract: backdrop blur → slide-up (`cubic-bezier(0.32, 0.72, 0, 1)`) → swipe-to-close → Escape key → back history (`docs/specs/navigation.md`, *Back navigation*). Opening a drawer sets `isPaused = true` in the store to pause video — every one of them (owner 2026-12-31): an effect in `src/App.tsx` (`keepsPaused`) holds it while `isAnyDrawerOpen`, and lets it go when the last one closes unless the user had paused it. A drawer or prompt that lives inside its own component (repost or quote, a reply's menu and its photos, emojis, the Messages ones) says it is open with `useInFront(isOpen)` (`src/hooks/useInFront.ts`). A column beside the page on big screens is not over the post: it goes on playing.

Swipe-to-close uses `src/hooks/useSheetDrag.ts` (`useSheetDrag(drawerRef, isRendered, onClose)`): the drag starts only while everything under the finger is scrolled to its top, so a scrolled list first scrolls back up and then, in the same gesture, the drawer follows the finger and closes (>100 px or a flick). Touches on `.no-drag`, `[data-no-sheet-drag]` and inputs never drag. Don't put the drawer's `transform`/`transition` in a React `style` (the hook sets them inline); open/close with the `translate-y-0`/`translate-y-full` classes. `CommentDrawer` (header drag also maximizes) and `UserCardModal` (drag up opens the profile) have their own handlers with the same scroll handoff. Covered by `tests/drawerdrag.spec.ts`.

**The line at the top** (owner 2026-12-29): the same in every drawer, `src/components/shared/SheetGrip.tsx`: 40 × 4 px, white 20 %, centred, **8 px under the drawer's top edge** (first proposed at 12 px, the owner wanted it nearer the edge; before, five sizes and heights). `space` is the room it takes, so what is under it stays where it was; `from`, its parent's top padding; with neither it is drawn over the header. A new drawer uses it, never a line of its own. Not the composer, its first screen and its panels, which keep theirs (the owner wants the composer as it is); no line on big screens. `tests/sheetgrip.spec.ts`.

Opening starts with `useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating)` (`src/hooks/useOpeningSlide.ts`), never a double `requestAnimationFrame`: that made the opening late and jumpy on phones.

---

## Adding a new drawer

1. Add `isXxxOpen` flag + `setIsXxxOpen` to `useAppStore.tsx`
2. Add it to the `isAnyDrawerOpen` OR-expression in `src/App.tsx`
3. Render `<XxxDrawer>` inside `GlobalModals.tsx` (it takes no props: read flags from `useAppStore`, what App can do from `useAppActions` and App's values from `useAppData`, `src/store/appContext.tsx`; a new action or value goes there and into `appActions` / `appData` in `src/App.tsx`)
4. Add it to the back history in `src/hooks/useAppBackHistory.ts` (App's own state) or `src/hooks/useDrawerBackHistory.ts` (store flags) with `useBackOverlay` (or `useBackState` if it shows an item), **or back will skip it**
5. Close it in `closeOverlays` (`src/App.tsx`), **or it stays on top of a profile/chat opened from it**

**A small drawer opened by a store value** (a hashtag, a post's views, a report, someone's lists): `src/hooks/useTargetSheet.ts` does the opening slide, the drag to close, Escape and the back step, and keeps showing its target while it slides away (2026-12-31; before, each one had its own copy).

Big screens show it in the middle of the window: give its boxes the classes `sheet-place`, `sheet` and `sheet-grip` (`docs/specs/desktop.md`, *Drawers*).

## The keyboard inside a drawer (owner 2027-01-02)

Tab and Shift+Tab go round inside what is open on top, never to the page behind; closed, they go on from where they were (`src/hooks/useTabInside.ts`). It finds drawers by their `role="dialog"`; one without it carries `data-keeps-tab`. On big screens a column beside the page doesn't keep Tab: both are in use. Nothing changes in how anything looks.

## Share drawer (`src/components/drawers/ShareDrawer.tsx`)

Design: owner 2026-12-06, `docs/history/design/share/options-5.png` (main + Share to), `options-6.png` Q1 (QR) and `options-7.png` (views, keyboard, See more). Opened from a post's share button (`label="Share"`) or a profile's Share. Look: design "S2" (owner 2026-12-06, `docs/history/design/share/options-9.png`): the post menu's style — its glass (`bg-[#0a0a0a]/60`, `rounded-t-[35px]`, small handle), `rounded-xl bg-white/5 border-white/5` cards, small bold text, grey icons, no title on the main view (sub views have a small ← title ×); the search (dark `bg-black/25` field) and the people grid share one card (grid avatars 56 px, `GRID_AVATAR`; See more's rows keep 34 px); See more's rounded list card scrolls inside itself (`[data-share-list]`) so its corners stay; app tiles are the menu's 60 px tiles. One glass sheet: what is shared → search people → 8 px → a 4 × 2 grid of people (whom I chat with, then whom I follow; typing searches Bluesky; multi-select); **people who don't take messages from me are never shown** (owner 2026-12-06; `shareLock` / `messageLock`); with more than 8 the 8th place is "See more" (design "M1", owner 2026-12-06, `docs/history/design/share/options-10.png`: the next 3 people's faces stacked in a grey circle + a white "+n" badge) → Copy link (turns green "Link copied" for 2 s) → "Share to… / Other apps" and "QR code" → message + Send (grey while nobody is picked, "Send (n)", then "Sent" and it closes). **Send is a real DM** to each person (`sendDirectMessage` in `src/services/atp.ts`: `getConvoForMembers` + `sendMessage`): a post goes as `app.bsky.embed.record` (the message text may be empty), a profile as its link with a link facet (DMs can only embed posts); people it failed for stay picked with a notice. Links are bsky.app (`src/utils/share.ts` `postLink`/`profileLink`). **"Share to", "QR code" and "See more" are views of the same sheet, never a second sheet** (owner 2026-12-06, `View` + `goTo`): the content slides sideways (`share-from-right/left` keyframes) and the body's height animates to the new one (`useLayoutEffect` on `view`); each is a back step (`shareSub`); back, Escape, the ← and pulling the sheet down return to the main view (`useSheetDrag(..., stay = true)` springs it back instead of closing). See more = a long list (`PersonRow`, round checks) with the search on top, the picked people as removable chips, and message + Send; picks are kept going back. **Keyboard:** `src/hooks/useKeyboardInset.ts` (visual viewport) lifts the whole sheet above the on-screen keyboard (padding on the root) and the preview folds away while the search has focus. Share to = post preview, Recent (the last 2 apps used, this device, hidden the first time), All (WhatsApp, Telegram, X, Facebook, Threads, Reddit, LinkedIn, Email, SMS — `SHARE_APPS`; Messenger left out, its web share needs an app id). **Only the link is shared, never the post's text** (owner 2026-12-06, also in the system menu). In an Android browser WhatsApp/Telegram/X open with an `intent://` address (`androidIntent`: the installed app opens directly, otherwise the web page); the others open their web share page (a web page can't list the installed apps; Chrome incognito always asks before leaving to an app), "All apps" = the system share menu (`navigator.share`, `@capacitor/share` in the Android app; hidden where neither exists). QR (`src/utils/qrCard.ts`): card over the photo out of focus (below; made as the drawer opens, and the card stays invisible until it is ready, `useQrBackground`, so it never shows another one first), classic black squares (`qrcode` package), laid out as described below; Download / Share image draw the same card on a canvas (3×, `drawQrCard`; browser download / `navigator.share` with a file, Android app: `@capacitor/filesystem` Documents/SkyReels + share). `tests/share.spec.ts` (fake server: `getConvoForMembers`, `sendMessage` recorded in `writes`).

**The QR card's layout** (owner 2027-01-01, option "C", `docs/design/drawers/qr-mix.png`; before: photo, name, username, code and logo one under the other, 420 px tall, now about 390, or 405 with a name in two lines): the code first and bigger (240 instead of 200), with the author's photo in its middle; under it the name in big capitals, centred (owner 2027-01-01; to the left in the mockup) (Inter 900, letters pulled together, the letter "D" of `qr-fonts.png`), then the username in a pill and the cloud + SKYREELS at the other end. The name is as big as it fits, in two lines only when one would be under 24 px; a long username gets smaller (cut with "…" only under 7.5 px) and, when it would be under 12 px, leaves "SKYREELS" out and only the cloud stays. `layoutQrCard` (`src/utils/qrCard.ts`) works this out once for the card on screen and the saved image. The code keeps its correction level "M": measured with two readers, small, turned and blurred, its bigger squares with the photo on top read as well or better than the denser "H". The saved image is 6 times the card (1800 px wide; 3 times until 2027-01-01, owner: the author's photo was blurry when enlarged), its photo reduced with the canvas' best quality; on screen the browser already shows all the detail that fits. So the photo is 60 px (owner 2027-01-01; 50 before): **no bigger**, 60 different links were all read at 60 and 62, the first failures come at 64 and at 70 some codes are hardly ever read. **A post's card says "POST BY"** (owner 2027-01-01, option 3 of `docs/design/drawers/qr-post-tag.png`; with only its author's photo and name it read as a profile's): a small black pill in the middle of the white box's top edge, in the margin that is already there (the card is no taller), with the symbol of what the post is: ▶ a video, a picture, or lines for text only. A profile's and a feed's card have none. Other ways seen before: `qr-post.png`.

**The QR card's background** (owner 2027-01-01, option "B", `docs/design/drawers/qr-colors.png`; before, one colour of the photo forced to be strong plus a second one: neon cards, grey photos in mustard, words hard to read): the photo itself (the post's, the profile's or the feed's), enlarged, out of focus and darkened until the white words have a 6:1 contrast against the brightest spot behind them, behind all the words under the code; above them it clears little by little. `src/utils/qrBackground.ts` makes it once, small (150 × 195), when the drawer opens; the card on screen and the saved image stretch that same picture (the card undoes the drawer's `saturate-150`, which made it more colourful than the saved image). The photos are read from their author's server (`loadPhoto`, `src/services/originalFile.ts`), also the author's own in the saved image: Bluesky's picture address shows its copies but doesn't let a page read them, so until 2027-01-01 every photo post got the plain colour and only videos worked. A photo that can't be read (or takes over 10 s): a calm plain colour, asked again a minute later. `tests/unit/qrBackground.unit.ts`.

**Also checked by the tests (share):** Send stays off until someone is picked; typing in the search narrows the people list, whose rounded box scrolls inside itself (its top edge stays under the search); back from the full list returns to the main view with the picks kept. "Share to" shows no "Recent" the first time, shares only the link (never the post's text), and back or Escape closes only "Share to". Translate sends the post's text along and also copies it.

## Comments drawer (`src/components/comments/CommentDrawer.tsx`)

**Height (owner 2026-12-13):** small = 80dvh, full = the composer's full height (`calc(100% - 52px - safe area)`, under the top pill). **Keyboard (owner 2026-12-20):** while it is up, the app shrinks to the part of the screen still visible (`useKeyboardFrame` in `App.tsx`, as in a chat), the drawer takes the full height of what is left and the reply bar sits right on the keys (`[data-reply-bar]`, its 32 px bottom space drops to 8 px); the page never scrolls, only the comments do. Dragging the header up stretches the sheet from its top and dragging it down from full shrinks it: the height follows the finger and the reply bar never moves (`sizesRef`, measured when a drag starts); only a drag past the small height slides the whole sheet down to close it (`tests/drawerdrag.spec.ts`). The "Author" tag sits 6 px after the name (the name is shrunk with `zoom`, not `scale`, which left a gap as wide as a fifth of the name). Round 2, arrow "B" (owner 2026-12-08, `docs/history/design/comments/options-2.png`): the layout and the handle pills stay as they were. Each reply (`CommentItem`): name pill, an "Author" tag on replies by the thread's first post's author (`[data-author-tag]`), short time ("2h", `shortTime` in `src/services/mappers.ts`); buttons in this order: likes count · ♥ · 💬 (no number) · ⋯ (`[data-comment-actions]`). "View n replies" keeps its blue uppercase 9.5 px look, with a thin blue curve from under the avatar ending in a chevron (`ViewRepliesCurve`, `[data-replies-arrow]`). Double tap likes (never unlikes, heart burst), long press 450 ms or right click opens the menu. **Media** (`src/components/comments/ReplyMedia.tsx`; `mapComment` reads the embed: `Comment.media`, `external`, `quote`): text + media → a 56 px thumbnail on the right (`[data-reply-thumb]`, badges 1/n, GIF, ALT, ▶); media without text → bigger, lined up with the text (`[data-reply-media]`; several photos → a small row); link card (`[data-reply-link]`), quoted post (`[data-reply-quote]`, a tap closes the drawer and opens it on the Profile page, `onOpenPost`; back returns), Tenor GIFs; a content warning blurs the media (`moderateReply` in `src/utils/moderation.ts`). `MediaViewer` (`[data-media-viewer]`, back step `commentMedia`; videos and GIFs loop, also the ones that freeze at their end, see *GIFs keep looping* in `feed.md`; its player uses hls.js first and the browser's own HLS only where hls.js can't run (iPhone), like the full view — Chrome for Android says it "maybe" plays HLS and its own player often stayed on the first frame (owner 2026-12-17); it starts once the video is ready (`MANIFEST_PARSED`)): swipe / arrows, "1 / 3" + dots, ALT, pinch / double tap zoom, ♥ / Save / Share. Muted accounts' replies fold into one line with "Show" (`[data-folded]`); replies hidden by the root's author fold at the end of their level (`[data-hidden-replies]`, the threadgate's `hiddenReplies`). **⋯ menu** (`src/components/comments/ReplyMenu.tsx`, `[data-reply-menu]`, back step `replyMenu`): someone's reply → Save, Translate, Copy text, Share, Mute conversation (`setThreadMuted` = Bluesky's mute thread), Mute words & tags, Hide reply for me, Mute @, Block @, Report reply — plus "Hide reply for everyone" on my thread (`setReplyHiddenForEveryone`); no Follow / Add to list (owner). My reply → Pin to profile, Edit interaction settings (sub view `replyInteraction`: who can reply is locked, it belongs to the first post; quote posts Allow / Don't allow → postgate, `setQuotesAllowed`), Mute conversation, Delete (asks first). The composer can attach a **GIF** (owner 2026-12-13: the green GIF button between photos — the composer's own blue `ImagePlay` button since 2026-12-17, owner — and emoji, `[data-reply-gif-button]`, opens the composer's KLIPY picker in a `SubDrawer` `replyGif`, back step `commentGif`; its ALT starts as its title; posted as the composer posts it, `gifExternal`; GIF and photos exclude each other), or photos (with ALT) or one video (`createPost(..., media)`; videos go through Bluesky's video service, `uploadVideo`, not covered by the fake server); the reply shows at once and is swapped for the real one. Settings opened from the menu is raised above the drawer (`z-[280]`). **Round 3 (owner 2026-12-09):** the chevron's tip is level with the middle of "View n replies" (the line keeps its 14 px height), and the whole line opens the level, up to the right edge, and so does a tap on the arrow itself (`ViewRepliesCurve`'s `onOpen`; a wider invisible tap area broke dragging the drawer closed). A link that is a picture shows as one (`externalImageOf` in `src/services/mappers.ts`): Tenor and GIPHY GIFs (GIPHY page links too) and direct .gif/.png/.jpg/.webp links; GIFs play in the reply (their file; the still picture if it can't load); other links keep the card. **The comments of a reply** (saved, from a profile…) open its whole thread as if from the first post: `getReplyContext` finds the path and the drawer opens straight on the reply's own replies (no slide through the levels), the reply highlighted in the level above. Levels opened this way (also from a notification) are not back steps (`baseDepth`): the drawer's ← ("Up one level") goes up through them, the system back closes the drawer (owner 2026-12-09); levels opened by hand afterwards are back steps; every new opening of the reply's comments goes back to its level, wherever they were left (`openingLevelsRef`, owner 2026-12-09); a reply with no one chosen answers the first post (`threadPostRef`). The old "n parent posts" box only shows when the chain can't be read. **No missing replies:** the order (Settings → Thread Sort Order) only reorders, never filters. The first load reads 6 levels; a reply at the bottom shows "View n replies" from its `replyCount` and reads them when opened (`getReplyReplies`, `hasUnloadedReplies`). Opening the drawer again on the same post reads the replies again (it used to keep the first load until another post was opened, so new replies never showed). `tests/comments.spec.ts`.

**Also checked by the tests (comments):**
- A reply's buttons, in order: likes count + ♥ · reply · ⋯. With text and photos, the thumbnail sits on the right with "1/2" and ALT; a reply that is only a photo shows it bigger, lined up with the text. The post's author has the "Author" tag.
- A reply from a muted account folds into one line with "Show"; replies the author hid are folded at the end.
- Escape on the photo viewer closes only the viewer, never the drawer under it.
- The ⋯ menu remembers what was done (e.g. "Mute conversation" becomes "Unmute conversation"); back inside it returns to its main view.
- "View n replies": the chevron and the words share one centre line (±1.5 px); a tap on the arrow opens the level too, and reads replies Bluesky counted but didn't send.
- Bluesky's own GIFs (Tenor) play (the .gif, not its still picture). A link to a picture without text shows the big picture; any other link keeps its card.
- A reply written with no one chosen answers the first post.

## Hashtag menu (`src/components/drawers/HashtagMenu.tsx`)

What a tap on a #hashtag opens (owner 2026-12-25, design **"B"**, `docs/history/design/hashtag-menu/options-1.png`, made a bit more compact: rows 43 px, 13 px text, 6 px between boxes). The words on the left with the hashtag in blue, a one-colour icon on the right, four boxes in this order:

1. **See #x posts** (Search, straight on its Posts results) and **See #x posts by @user** (the same with `from:handle #x`; on my own text "See my #x posts"; missing when the author isn't known).
2. **Post with #x**: the composer in text mode with the hashtag already written (`composerText` in the store → the composer's `initialText`; emptied when it closes). A post still being written gets the hashtag at its end.
3. **Copy #x**: the row says "Copied" for 0.8 s and the menu closes.
4. **Mute #x** / **Unmute #x**: Bluesky's own muted words, for the hashtag only (`targets: ['tag']`, `src/utils/tagMutes.ts`): posts with the plain word still show. Posts with it leave the lists at once; it is listed in Settings → Muted Words & Tags.

**Where:** posts, replies, descriptions, Search's results and the Links drawer, always through `openHashtag(tag, author?)` (`useAppActions()`); the drawer it was tapped in stays open behind it (`z-[955]`, above all of them). Not from it: Trends and Search's own rows (they already are searches) and a profile's "Search posts" (`openTag`). It pauses the video while open, closes by itself with back or Escape, and is `transient` in the back history: one back from the search returns to where the hashtag was tapped. `tests/hashtag.spec.ts`, `tests/unit/tagMutes.unit.ts`.

## Post views (`src/components/drawers/ViewsDrawer.tsx`)

What a tap on my post's "1.8K views" opens (owner 2026-12-26, design "E", `docs/history/design/post-views/options-2.png`): the whole number, what it means ("About how many times people saw this post on Bluesky. Only you can see this number.") and the switch **Show views on my posts** (Bluesky's own setting; also Settings → Display → *Views on My Posts*, the way back once it is off). `viewsPost` in the store; pauses the video; closes with a swipe, a tap outside, Escape or back. `tests/views.spec.ts` (listed in `feed.md`).

## Made with AI (`src/components/drawers/AiDrawer.tsx`)

Why a post has the "AI" tag, and what "Check for AI" found (owner 2027-01-01, `docs/design/feed/ai-labels-details.png`, `ai-check.png`): "Made with AI" / "Parts made with AI" (tool, signer, date, how many pictures), "The author says it's AI" (the hashtag), "It says AI, without proof", "No sign of AI found" (always with "That doesn't mean it's real"). After any of them, from "Check for AI" (not from a tap on the tag): the estimate (`GuessBody`), offered, downloading, looking, and its three steps, dashed. `aiAnswer` in the store; `useTargetSheet`. How it is decided: `feed.md`, *Made with AI*. `tests/aimarks.spec.ts` (listed in `feed.md`), `tests/unit/aiMarks.unit.ts`.

## Report drawer (`src/components/drawers/ReportDrawer.tsx`)

Every "Report" in the app (post menu, a reply's menu in the comments, an account's menu, a chat message's long-press menu) calls `setReportTarget({ kind, subject, collection?, preview, onReported? })` from the store and closes its own menu. Design "R1 compact" (owner 2026-12-05, `docs/history/design/report/options.png`): one glass sheet, steps fold into a line with "Change": 1 category → 2 reason (Bluesky's own lists, `src/utils/reportReasons.ts`, the `tools.ozone.report.defs#reason…` types; "Other" skips it) → 3 moderation service (Bluesky + labelers subscribed in Settings that take this kind of report, `serviceAccepts`; chosen automatically when only one; messages always go to Bluesky) → 4 details (300 chars) + Send. `submitReport` in `src/services/atp.ts` sends it, through `withProxy('atproto_labeler', did)` for other services, with the older `com.atproto.moderation.defs` reason when a service doesn't list the new one (`reasonForService`); a missing cid is looked up. A reported post leaves the feed (`onReported`). `tests/report.spec.ts` (+ the message case in `messages.spec.ts`); the fake server records `createReport` with its `atproto-proxy` header (`state.writes[].proxy`).

**Also checked by the tests (report):** "Change" goes back a step; the services offered are Bluesky's own and the ones subscribed to in Settings; back and Escape close the drawer without sending anything. Messages always go to Bluesky's moderators.

## Accounts drawer (`src/components/app/AccountsDrawer.tsx`)

From the side menu's account card; see `docs/specs/navigation.md` (*Accounts drawer*).

## Lists / starter packs drawer (`src/components/profile/MembershipDrawer.tsx`)

From a profile's ⋯ menu; see `docs/specs/profile.md` (*Profile ⋯ menu*). Same pattern as the Report drawer: opened from the store (`setMembershipTarget`), a portal at `z-[940]`, back step `membership`. `tests/profilemenu.spec.ts`.

## Library drawer (`src/components/drawers/LibraryDrawer.tsx`)

Owner 2026-12-08 (`docs/history/design/library/options-1.png`: "A · Tiles" for Saved / Likes / Lists, "B · Rows" for History). Opened from the side menu's Saved / Likes / Lists / History rows (that order, owner 2026-12-08) (`handleLibrarySelect` → `libraryInitialTab` + `libraryOpenId`). One glass sheet like Settings (`bg-[#0a0a0a]/75`, `rounded-t-[35px]`); top: manage (left, `aria-label "Manage"`), the tabs (`LibraryTabs`, role tab: icons in a glass capsule, only the active one named, the white pill slides — changing tab is **not** a back step), close (right). Tabs:
- **Saved** = Bluesky's own bookmarks (`app.bsky.bookmark.*`: private, the same as in the official app; `getBookmarks` / `createBookmark` / `deleteBookmark` in `src/services/atp.ts`). The post menu's Save tile uses them (`handleToggleBookmark` in `src/hooks/useBookmarks.ts`, optimistic; `Post.isBookmarked` from `viewer.bookmarked`, overridden in this session by `bookmarkedPosts`).
- **Likes** = `getActorLikes` (only your own).
- Both are a 3-column grid of rounded tiles, which load as every grid does (owner 2026-12-31, `explore-feeds.md`, *How thumbnails load*) (`[data-library-tile]`; text posts as the profile grid's paper cards, `AuthorPaperText`, the quote mark in the author's colour and the author at the bottom — owner 2026-12-18, `docs/history/design/text-posts/paper-library-built.png`; History's rows show a small paper card for a text post, `paper-history-built.png`), loading more as you scroll. All / Photos / Videos / Text is a glass pill floating at the bottom, text only (`FilterPill`, radiogroup "Show", like Explore's topic bar; hidden in manage). A filter covers **everything** saved/liked, not only what is loaded: while it has fewer than `FILTER_ENOUGH` (15) matches, older pages are read one after another (at most `FILTER_SEARCH_PAGES` = 20 at a time, "Looking further back for …"; scrolling on lets it look further) (owner 2026-12-08).
- **Lists** = My lists (`getMyLists`, + "New list" inline) and Saved lists (other people's lists in `savedFeedsPrefV2`, `getSavedLists`); a list opens its accounts in the same sheet (`openList`, a back step `libraryList`; `getListMembers` gives each account's listitem uri). **A list of mine can be edited there** (owner 2026-12-08): the pencil edits name + description (`updateListDetails`: rewrites only those in the list record), "Add people" searches accounts (Add / Added, `addToList` writes a listitem), each account has Remove (`removeFromList`). A new list opens at once, to add people. Others' lists are read only. **New starter pack** (owner 2026-12-21, under "New list", pink ✦ `Sparkles`, `[data-new-starter-pack]`): a name, Create → `createStarterPack` (`src/services/atp.ts`) writes what Bluesky's app writes — a `referencelist`, an `app.bsky.graph.starterpack` record pointing at it, and me in it — and opens it to add people (adding / removing = its list's records). A starter pack shows as "Starter pack · n people" with the ✦ tile; renaming it also renames the starter pack record (`updateListDetails`), and deleting it ("Delete starter pack") deletes the starter pack record and then its list (`deleteList(uri, { starterPack: true })`).
- **History** = rows grouped by day (Today / Yesterday / weekday / date), **kept only on this device** (`src/utils/viewHistory.ts`, localStorage `skyreels_view_history`, last `HISTORY_MAX` = 500, a light summary per post): `FeedItem` records a post after `HISTORY_SEEN_MS` (1.5 s) on screen; "Keep history" switches it off (`skyreels_history_off`). A row opens the post fresh (`getPostByUri`).

**Manage** removes something different in each tab and says it: Saved → only the bookmark goes; Likes → unlike (deletes the like record); Lists → − on my list asks first (`Confirm`) and deletes it from my profile (+ its member records, as Bluesky does), − on a saved list just un-saves it; History → remove the selected, or "Clear all history" (asks first). Layout (owner 2026-12-08): a sideways swipe on the content changes tab (not in manage / an open list), and the content slides like a tab change; the content scrolls inside a `rounded-xl` box (`[data-library-scroll]`, children never shrink) so its corners stay round; entering manage moves nothing (the note stays) and its header is a 3-column grid so "Select" is centred. Opening a post (tile or row) closes the Library and shows the post on the Profile page's viewer (`handleOpenLibraryPost`); back returns to the Library on the same tab (the drawer remembers its tab unless `libraryOpenId` changed). With a post open, the Profile page's `subTabMover` answers `'edge'`, so side swipes still open the menu / notifications. `tests/library.spec.ts` (fake server: `mockBluesky(page, { library: true })` adds 2 bookmarks, 2 likes, 2 lists of mine and `SAVED_LIST`).

### Comments: a reply to a deleted post (owner 2026-12-12)

A reply whose post was deleted (or is from a blocked account) has nowhere to hang in its thread. Opened from a notification, it is read by itself and shown first under the thread's first post, marked, with a note above it: "Reply to a deleted post" / "Reply to a post from a blocked account" (`Comment.parentGone`, `[data-parent-gone]`), so the post behind doesn't look like what it answered. Real case: a reply to the owner's deleted reply in someone else's thread.

### Library: also checked by the tests

- The filter pill (All / Photos / Videos / Text) covers everything saved or liked; a quote with a photo counts as a photo.
- Someone else's list can't be edited; a new list of mine opens at once, to add people.
- Text posts look like the profile grid's paper cards everywhere (tiles and History rows).

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`comments.spec.ts`**

- Every drawer has the same line at its top, 8 px under its edge (the composer keeps its own)
- Replies show their photos, video, GIF, link and quote; the buttons and the arrow
- The viewer: swipe between a reply’s photos, “1 / 2”, the ALT text
- Someone’s reply: its menu (no Follow / lists), mute the conversation, hide it for me
- Long press opens the menu; double tap likes
- A reply on MY post: hide it for everyone (the threadgate), it moves to the hidden ones
- My reply: pin, interaction settings (quotes; who can reply is the first post’s), delete
- Reply with a photo and its ALT text
- "View n replies": the arrow points at the words, the whole line opens the level; deep replies load then
- A GIF or picture from another site shows in the reply, not as a link
- The comments of a reply open its whole thread, from the first post down to it
- Opening the comments again reads the replies again
- A reply can be a GIF from KLIPY: picker from the GIF button, shown at once, posted as a GIF link
- With the keyboard up the comments fill the space above it: the reply bar right on the keys, the page does not scroll, the comments still do

**`replies.spec.ts`**

- Only replies, each under the post it answers: its author, text, thumbnail, thread and deleted posts
- A tap on a reply opens the post and the comments at its level, the reply highlighted; back closes them
- A tap on the post answered opens that post, without the comments
- A photo in a row opens that person's card
- A reply: handle pill and time, likes / ⋯ at the top right; ♥ likes it; the post answered has its own
- A reply with no text shows its picture, its GIF or its link instead of an empty row

**`drawerdrag.spec.ts`**

- Scrolled content goes back to the top, then the drawer follows the finger and closes
- A drag that only scrolls the content leaves the drawer open
- A short pull from the top springs back
- nothing in the list of comments is frosted by itself (`comments.spec.ts`)
- Comments: dragging down on the comments (not only the header) closes the drawer
- Comments: stretching the drawer up or shrinking it down keeps the reply bar at the bottom; full height = the composer's

**`share.spec.ts`**

- Picked people get the post as a message, with the note; then it closes
- People who take no messages from me are not shown
- With many people the 8th place is "See more": a long list in the same drawer, picks are kept
- Share to, QR and the list are views of the same drawer (no second sheet)
- Copy link copies the bsky.app link and says so for 2 seconds
- Share to opens the app with the link, remembers it as recent; back returns to the drawer
- QR code shows the author and a code, and Download saves the card as an image, with the same background, 1800 px wide
- A profile is shared as its link (a DM can only embed posts)
- On an Android phone, Share to opens the app itself (falls back to the web page), with only the link
- The QR card of a photo post has the photo behind, and the saved one the author's too: read from their server
- The QR card with a long name and username, one endless word, emojis and no photo, or Arabic: nothing is cut, and the saved one is the same
- The QR card of a post (video, photo or text) says "Post by" on its top edge, and so does the saved one
- The QR card of a profile has no "Post by"
- The QR card shows its final background from the first frame
- The post menu's Translate opens Google Translate with the post's text, and copies it

**`hashtag.spec.ts`**

- Four boxes, in order; words on the left, icons on the right, all of one colour
- "See posts" opens the search on Posts; back returns to the post
- "by @user" searches only that account's posts with the hashtag
- On my own post it says "See my … posts"
- "Post with" opens the composer in text mode with the hashtag written; the next post starts empty
- "Copy" copies it, says so and closes
- "Mute" mutes the hashtag on Bluesky and its posts leave the feed; then it offers "Unmute"
- Back and Escape close only the menu
- In a post opened inside Search: the results take its place, and it is searched there
- In a post opened in a profile: the search is what shows, back returns to the post; the dock leaves it too

**`report.spec.ts`**

- A post is reported with the chosen reason to the chosen moderation service, and leaves the feed
- "Other" needs no reason; Bluesky is chosen when it is the only service; back closes it
- A reply is reported from its menu in the comments (its cid is looked up)

**`library.spec.ts`**

- Tabs: Saved shows the bookmarks, Likes the likes; only the active tab is named
- The post menu's Save really saves (Bluesky bookmark) and the Library shows it
- Manage Saved: the selected bookmarks go, the posts stay
- Manage Likes: unlike takes the like back
- Lists: mine and saved; a list opens its accounts; deleting mine asks first, a saved one is just un-saved
- A new list is created from the Lists tab
- A new starter pack is created from the Lists tab: add people, rename it, delete it
- A list of mine: rename it, change its description, remove an account
- A sideways swipe changes tab; manage keeps the content in place with a centred title
- History scrolls inside its rounded box
- History: the posts seen on this device, newest first; can be cleared and switched off
- A tile opens its post; back returns to the Library on the same tab
- A post opened from the Library still opens the side menu with a sideways swipe
- A text notice shows at the top right under the top buttons, then rises and fades away
- A text post is the profile grid's paper card in Likes and in History

<!-- behaviour-checklist:end -->

`tests/phonelook.spec.ts`:

- every drawer is the same glass: share, comments, emojis
- the composer keeps its own glass

`tests/tabinside.spec.ts`:

- the post menu, Share, comments, the side menu, the composer: Tab and Shift+Tab go round inside, never to the page behind
- Settings, Library, My Feeds, Notifications: Tab stays inside
- on a big screen a menu keeps Tab and gives it back where it was; a column beside the page doesn't keep it
