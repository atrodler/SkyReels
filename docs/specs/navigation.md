# Navigation

How you move around the app: back, side swipes, the dock, the top controls (menu and bell), the side menu and accounts, the notifications panel and tapping a notification, pull to refresh, text notices.

**Code:** `src/services/backNavigation.ts`, `src/hooks/useBackState.ts`, `useAppBackHistory.ts`, `useDrawerBackHistory.ts`, `usePageSwipes.ts`, `useTabSwipe.ts`, `useDockSameTap.ts`, `useGestures.ts`, `src/components/app/` (`AppDock`, `NavButton`, `MainHeader`, `SideMenu`, `AccountsDrawer`, `LoginOverlay`, `ExitHint`, `Notices`), `src/components/notifications/`, `src/components/shared/RefreshIndicator.tsx`, `src/utils/notificationGroups.ts`, `src/services/notices.ts`.
**Without an account** it changes: [`signed-out.md`](signed-out.md).
**Final design (1.0):** `docs/design/navigation/navigation.png`. **Design rounds:** `docs/history/design/notifications/`, `docs/history/design/pull-refresh/`, `docs/history/design/accounts/`, `docs/history/design/toasts/`.

## Back navigation

`src/services/backNavigation.ts` keeps one real browser history entry per step (tab, feed, menu, drawer, chat, reply level...). The browser and the Android back button share it. State is registered with `src/hooks/useBackState.ts`: global state in `src/hooks/useAppBackHistory.ts` (App's) and `src/hooks/useDrawerBackHistory.ts` (the store's drawers), local state in its own component.

- Closing something from the UI removes its step. On the root, back shows `ExitHint`; a second back exits. Steps are lost on reload (what was open opens again by its address, below).
- **Pages (owner, 2026-12-06):** changing page with the dock or the side menu (`switchToPage` in `src/App.tsx` → `markPageSwitch()`) adds no step: the history is rebuilt as Home's steps + the steps of the page now on screen, as it was left (`switchPage`). So back goes up inside the page (e.g. an open post, then its sections), then to Home, then the exit warning — it never replays the pages visited. Restoring a step never touches another page's own state (entries with `tab`), except someone else's profile / a post opened on the Profile page from elsewhere (`CLOSE_ON_LEAVE`), which close as back leaves them. Steps with a drawer or card open are dropped when the history is rebuilt. Page changes made by an action (opening a profile, a tag) are still normal steps: back returns to where they came from.
- **Never re-add an entry on every back** (the usual "popstate trap"): Chrome skips entries added without user interaction, so the app would close.
- **Chrome on Android (owner, 2026-12-06):** going back through history entries made Chrome play its own "previous page" animation (the whole page slid away) even when back only closed a drawer. There (`useWatcher`: `CloseWatcher` exists, Android user agent, not the Capacitor app) the steps are kept in the app, not in the history: one `CloseWatcher` receives the phone's back without moving the history, so Chrome animates nothing; the history holds only the app's own entry, and while "Press back again to exit" shows there is no watcher, so that back leaves. An Escape key also closes a CloseWatcher: it's ignored there (the drawers handle Escape themselves). No forward there. Desktop, the Android app and other browsers keep the history entries. Tests: the `android` Playwright project runs `back` + `notifications` with an Android user agent; they press back with `window.__skyBack` (only under `navigator.webdriver`).
- **An action that takes the user to another page** (a card expanded to the full profile, Message, a tag) first closes everything drawn over pages (`closeOverlays` in `src/App.tsx`: card, panels, menu, every drawer except the composer); each is a back step, so back reopens them as they were (owner 2026-12-07: My Feeds → feed details → list → account → full profile showed My Feeds on top). Add any new drawer there too.
- **The ← arrow on a post opened on the profile page's viewer** (`ProfileTab`) is the same as the system back (`goBack()`, owner 2026-12-12): it returns to wherever the post was opened from (notifications panel, search, Library…), not always to the profile.
- **Back from a page's tab returns to its first tab** (owner 2026-12-20; before, 2026-12-08, changing tab was not a step at all): on any tab but the first — Explore's sections (Feeds, Trends, People → Explore), the inboxes (Unread, Requests → All), a profile's tabs (→ Posts) — back first goes to the first tab, never to the tab before; one more back returns to what was before the page. Moving between the other tabs is the same single step (an overlay state with key `away`, `''` on the first tab: `searchTab` in `useAppBackHistory.ts`, `messagesInbox` in `ActivityTab`, `profileSubTab` in `ProfileTab`, whose key is the profile's id; its tab is kept with the profile it was chosen on, so another profile starts on Posts and back to the first one shows its tab again). A section opened from the side menu (e.g. People) replaces that step: back returns to where you were. Each page keeps its own state (Explore's open post is still there after a visit to Messages).
- **The phone's back gesture over an open panel** (side menu, notifications): the gesture starts on the screen edge, over the panel, and the browser cancels the touch (no `touchend`). The panel must close and not stay "held" on screen.
- **The exit warning expires** after a moment; the page is protected again, and navigating still works normally after it.
- Don't call `history.pushState`/`history.back` elsewhere. Covered by `tests/back.spec.ts`, except the phone's real button/gesture, which must be checked by hand.

## Addresses

Every place has its own address in the browser's bar, on phones and big screens (owner 2027-01-02; only posts and profiles, on big screens, before). Code: `src/utils/address.ts` (writes and reads them; no `#`, the words of bsky.app where it has one), `src/hooks/useAddress.ts` (follows what is on screen), `setAddress` in `backNavigation.ts` (the only place that writes them), `read` / `openAddress` in `src/App.tsx`.

| Address | Place |
|---|---|
| `/` | Home on the feed it starts with |
| `/following`, `/stories`, `/profile/{who}/feed/{id}` | Home on another feed, **on its first post** |
| `/profile/{who}/post/{id}` | the post on screen: further down in Home's feed, in a profile, in Discover, a quoted post |
| `/profile/{who}` | a profile (also my own) |
| `/explore`, `/feeds`, `/trends`, `/people` | Discover's tabs |
| `/search?q=…`, `/hashtag/{tag}` | a search |
| `/messages` | Messages; **never which chat**: who is talked to stays out of the browser's history |
| `/notifications`, `/my-feeds`, `/library/{saved,likes,lists,history}`, `/settings`, `/settings/{page}` | the drawers (`textPosts` → `text-posts`) |

- **It never adds a step**: the address is written on the entry the browser is on. A post waits 400 ms, so the ones swiped past quickly stay out of the browser's history.
- **A reload opens the same place**, one step over Home. On Home it goes back to its feed and post (`resumeState.ts`): the history entry carries `skyHome`; the same address in another tab opens the post on its own.
- **Big screens:** a column beside the page counts from when it opens until something moves on the page. A drawer in the middle always counts.
- Other drawers (share, comments, a card…) have none: the address stays the one of what is behind.
- An address opened without an account opens (one that needs it asks to sign in), and signing in stays there (`docs/specs/signed-out.md`); changing account starts on Home.
- The addresses of before (`/#/profile/…`, `/?tab=…`) still open. One typed in the bar with `#` is taken off the history and opened as a step of the app.
- **Not in the Android app**: it has no bar, and its own server doesn't find an address with a dot. Cloudflare answers every address with the app's page (`not_found_handling` in `wrangler.jsonc`), and so does `public/sw.js` with no connection.
- "Copy link" and the QR codes stay on bsky.app: anyone can open those without an account.

## Horizontal swipes

**Horizontal swipes** (`src/hooks/useTabSwipe.ts`, wired in `src/App.tsx`) move **only between the tabs of the page on screen**, never between pages (owner, 2026-12-06: Home → last profile tab took 11 swipes; pages change with the dock): Explore → Feeds → Trends, Messages All → Unread → Requests, Profile Posts → Replies → Media → Feeds → Lists (via `ProfileTab`'s `swipeRef`: only one tab's content exists, so it slides out and the next slides in). Past the first tab the side menu opens, past the last one the notifications panel; Home has no tabs, so right = menu, left = notifications. Each page's `subTabMover` returns a mover, `'edge'` (no tab that way → the panel) or null (swipes off there, e.g. a post viewer or the Messages search is open). The browser can't do it alone (the feed takes every touch with `touch-action: none`, and the Search sections and the menu are not pager pages), so the hook follows the finger and a "mover" settles it: the Search sections (`SearchTab.subTabMover`, panes slide with the CSS `translate` property), the Messages/Profile content, or the side menu / notifications panel (`panelMover`). It sets `touch-action: pan-y` on everything inside the pager except horizontal strips (`.overflow-x-auto/-scroll`), which keep their own swipe, as do `[data-no-tab-swipe]` (multi-photo galleries) and `IGNORED` elements. In an open chat there are no tabs, so a swipe opens the menu / notifications — only while Messages is the page on screen: a chat stays open behind when the dock goes to another page, and it used to take that page's swipes too (owner 2026-12-17: the profile's tabs stopped changing and the menu / notifications opened instead, until the app restarted; `messages.spec.ts` "does not take the swipes of another page"). Off in focus mode and with the menu/notifications open; even then the pager keeps `touch-action: pan-y`, so the browser never pans it to another page by itself. **The pager is `overflow-x-hidden`** (owner 2026-12-07: a swipe sometimes still changed page): a finger or a sideways wheel can't scroll it, only the app (`scrollLeft` in `scrollToPage`). Before, a sideways swipe on a strip that couldn't scroll (e.g. Explore's topic bar) was passed on by the browser to the pager (`tabswipe.spec.ts` "never moves to another page"). Covered by `tests/tabswipe.spec.ts` (+ the chat case in `messages.spec.ts`).

**The side menu's and the notifications panel's dimmed veil** (`backdrop-blur-[2px]`, full screen) is `invisible` while closed, once its fade has ended (`transition-[opacity,visibility]`); the finger-follow in `panelMover` (`src/App.tsx`) makes it visible while it drags. Transparent but still there, it asked for the whole screen to be blurred again on every frame under the always-moving photo (owner 2026-12-17: the app felt slow).

## Tapping the dock icon of the page on screen

**Tapping the dock icon of the page on screen** (`src/hooks/useDockSameTap.ts`; owner, 2026-12-06) first closes any open drawer, then whatever is open inside the page (Explore: post viewer / search; Messages: chat, then its search; Profile: post, then someone else's profile → its top → refresh it → mine), **never going to another page**. After that, one step per tap (`src/utils/dockTap.ts`): scrolled down → back to the top → refresh this tab (with the pull-to-refresh look, `useGestures().refresh`) → the page's first tab (Explore / All / Posts) → top if it was scrolled → refresh → refresh... Each page gives its `dock: DockLevels` (tab, isAtTop, scrollToTop, refresh, goFirstTab); Home has one tab (the feed, top = first post). Changing page starts the steps again. The back button/gesture still returns to the previous page. `tests/docktap.spec.ts` + the dock case in `messages.spec.ts`.

## Dock icons (`src/components/app/NavButton.tsx`)

Design "S1" (owner 2026-12-08, `docs/history/design/dock/options-4.png`; the dock's shape never changes): thin outlines (`strokeWidth` 1.75, grey) on the pages you're not on, solid white on the page on screen (`SOLID`: lucide's shapes filled, since lucide draws outlines only), no glow; the grey square stays; Create's plus is 22 px / 2.75. **The red dot on Messages** and the side menu's Messages badge (the number) count only unread messages in accepted conversations that aren't muted — **never requests** (owner 2026-12-08); the dot shows also when Messages is the page on screen (`[data-dock-dot]`): `useUnreadChatsQuery` (a number: `countUnreadChats` in `src/services/chat.ts` → `listConvos({ readState: 'unread', status: 'accepted' })`; `countUnread` is the shared rule), asked again every minute and when the app comes back; `ActivityTab` sets it at once from its list (opening a chat marks it read) and asks again 3 s later; a message arriving in the open chat is marked read too. `tests/messages.spec.ts` "red dot".

## Top controls layer

Menu button, notifications button, the feed pill and the back buttons next to the menu are one layer. While anything is open (`isAnyDrawerOpen`) they all use `OUT_OF_FOCUS_CLASS` (`src/config.ts`) — use it for any new top control, never an ad-hoc blur. What floats at the top of the post itself (a paused video's Play and Mute, the dots of a carousel or thread) gets the same look in `src/index.css` (`[data-drawer-open]` on App's root; phones only): the comments drawer darkens the post but doesn't blur it (owner 2026-12-29: Play and Mute stayed sharp). They sit below every menu/drawer; only the X of the side menu / notifications panel is drawn above its panel (`isOtherDrawerOpen` decides). **Top grid:** 12 px from the screen edge, 40 px buttons, 8 px between them. Menu at x=12, y=7; back buttons next to it at `left-[60px]`; controls stacked under the menu at y=55, 103 (e.g. the paused video's play/mute in `FeedItem`); on the right the bell is at the edge and the next button (e.g. the profile's three dots) sits 48 px to its left. Never move the menu or bell to fit something. New drawers/modals must be added to `isOtherDrawerOpen` in `src/App.tsx`. Covered by `tests/layers.spec.ts`.

**One look for every round button** (owner 2026-12-31): `TOP_BUTTON_CLASS` (`src/config.ts`), the notifications button's: black at 60 %, a white line at 20 %, white icon, frosted glass (also in the Android app). Menu, notifications, back, a paused video's Play and Mute, and the others beside them (a profile's options, Messages' New message and Search). Before, Play and Mute were lighter (40 %), back was a flat tint in the Android app, and a button just touched stayed lighter on a phone (its "hover"). A new one uses the class, never its own colours. On big screens the volume pill has the same colours.

## Accounts drawer (side menu → account card)

Design "C2", button look "c" (owner 2026-12-17, `docs/history/design/accounts/round2-flow.png`, `round2-button.png`; built: `built.png`). The side menu's account card sits **at the top, right of the X** (owner 2026-12-17, after trying it at the bottom above Settings): a 50 px pill centred on the X's line (y 27), its 40 px photo the X's size so the two line up; name and the whole `@handle` as text (no pill, no "online" dot: it was invented); no ⇅ mark (removed 2026-12-18 so the name and @handle have room). "Personal" follows right under it (8 px). A tap opens `src/components/app/AccountsDrawer.tsx` (`isAccountsOpen` in the store, a portal at `z-[940]`, back step `accounts`: back closes it and leaves the menu open; in `isOtherDrawerOpen` and `closeOverlays`). Rows (64 px): the active account first with an "Active" tag and a blue border, the others with a white "Switch" tag — a tap anywhere on their row switches (owner 2026-12-17; `switchAccount`, reloads); ⋯ (the only other target on a row) on each → View profile (mine: the Profile tab; another: its full profile) / Sign out (`logout(did)`: the active one reloads into the next account, another just leaves the list). Below, one glass "Add another account" button → the login screen (below); after signing in the page loads again for the new account with the login screen left as it is (closing it stepped back in history and now and then cancelled that reload, 2026-12-18). Handles are @text, never pills, here and on the card. `tests/session.spec.ts`.

## Adding an account (side menu → account card → Accounts drawer → Add another account)

Owner 2026-12-09: only the login shows. The app goes to Home (`switchToPage(0)`, the login overlay lives there), the dock and Home's top header hide (`shouldHideBottomNav` / `shouldHideTopHeader` include `isAddingAccount`), and `MainHeader` shows neither the menu nor the bell: only a round X in the bell's place (`onCancelAddAccount`, "Cancel adding account", same glass as the top buttons) that cancels, as back does (`useBackOverlay('addAccount')`). `tests/session.spec.ts`.

## Notifications (tapping one, `onNotificationClick` in `src/App.tsx`)

Owner 2026-12-06 (the rows changed 2026-12-11, see *Notifications panel* below: what follows is what a single notification opens). In the details drawer a **photo** opens that person's card (`onUserClick`). **Follow** → that person's card over the notifications panel; expanding a card (`handleNavigateToProfile`) hides the panel, the comments drawer and a post open on the Profile page too (they covered the profile), so back returns to the page it was opened from with the card over the panel. **Like** on my root post → the post (Profile page viewer). **Like on one of my replies / a reply to me** → `getReplyContext(uri)` (`src/services/atp.ts`) finds the thread's root and the path of replies; the root opens behind (Profile page viewer) and the comments drawer in front at that reply's level: `commentFocus` (store) → `CommentDrawer` loads with `getPostCommentsAt` (reads deeper levels when needed) and opens straight at that level, with no slide through the levels above (owner 2026-12-09); the reply is marked (`[data-focused]`) and centred. Those levels are not back steps: the drawer's ← goes up through them; the system back: drawer closed → post closed → the notifications panel. The panel closes in the same render as what opens, so back returns to it. `tests/notifications.spec.ts`.

## Notifications panel (look, owner 2026-12-11)

**Closing with a swipe to the right** (owner 2026-12-17: it needed too long a swipe): past 60 px, or a quick flick past 20 px (`src/utils/swipeClose.ts`, unit test `tests/unit/swipeClose.unit.ts`); a shorter, slow drag puts it back. The panel follows the finger by setting its `transform` directly, without re-drawing the list on every move (`tests/notifications.spec.ts`, "a short swipe to the right…").

Design: `docs/history/design/notifications/options-5.png` (rounds 1–5 in the same folder). **Unchanged on purpose:** the panel's width, how it opens, the close button, the bell, swipe right to close (no swipe on rows: that gesture is the panel's).

- **Data** (`getNotifications(cursor)` in `src/services/atp.ts`): batches of 50; older ones load while scrolling down, with no limit (owner 2026-12-11: every notification Bluesky has; a list too short to scroll keeps loading by itself); every Bluesky reason has its own type (`like`/`like-via-repost` LIKE, `repost`/`repost-via-repost` REPOST, `reply` COMMENT, `quote` QUOTE, `mention` MENTION, `follow` FOLLOW, `subscribed-post` POST, `starterpack-joined`, `verified`/`unverified`; before, mentions and starter packs showed as "followed you"). `postUri` = the post it is about (the liked / reposted / replied-to / quoted one; a mention or a new post is its own); the posts are read with `getPosts` (25 at a time) for the picture, text and counts (`post`, `own`). Those reads are optional: if they fail the rows have no picture.
- **Grouping (owner 2026-12-12, `groupNotifications`)**: new followers — one row per day; likes (also on my reposts) — one row per post and day; one person's likes on several of my posts the same day (each the only like on its post that day) — one row for that person showing the newest ("Leo liked your post", the post in grey) and "And n more ›", whose details list each post (tap opens it); reposts of my post — one row per post and day; reposts of my repost — one row each ("… reposted your repost", repost icon); replies, quotes, mentions, new posts — one row each, never grouped with anything.
- **Row look (owner 2026-12-12)**: the picture 52 px, centred in the row with the same 12 px margin around it, its kind's circle 20 px; the text 12/16 px (the grey lines 11/15 px; a little smaller since owner 2026-12-15, was 13/17 and 12/16) in San Francisco on Apple devices, Inter elsewhere (`NOTIF_FONT`); the faces' dark border 3 px. The time sits on the line above each row (owner 2026-12-12): the line, then "↓ 2h" at 9 px on the right with a short piece of line after it (moved right, owner 2026-12-12), drawn over the row's edge so rows are no taller (`[data-notif-row-time]`); no other line between rows. Its format (`notifTime`, also in the details): now, m, h, days under 7, weeks up to 4, months up to 11, then "Feb 2024". With the time gone from the right, the faces are 44 px (overlap −20 px). The faces column is only as wide as its faces, so the text in the middle takes all the rest, always 12 px from the faces whether there are 1 or 3 (owner 2026-12-12). Opening a repost notification opens the post that was reposted: a Bluesky repost has no text, replies or likes of its own.
- **One row per post** (round 5; grouping now as above) (`src/utils/notificationGroups.ts`, list "A"): everything a post got (likes, replies, reposts, quotes) in one row that keeps updating; new followers in one row; anything else one row each. Left: the post's picture; a reply without one shows the picture of the post that started its thread, however deep it is (`record.reply.root`, read with `getPosts`, owner 2026-12-12), so you see where it comes from; a text icon when neither has one (owner 2026-12-11; an icon for followers and the rest, `GroupTile`). Middle, by kind (round 7, owner 2026-12-12, `docs/history/design/notifications/options-7.png`, `rowLines` in `src/utils/notificationGroups.ts`), 3 lines at most, 12/16 px with the grey line at 11/15 px (Inter): **reply / quote** — who (+ @handle when one person) → "↳ Replied to / Quoted: “…”" grey → their words white; **mention / new post** — "Mika mentioned you" → the text, white, 2 lines; **likes / reposts** — one sentence ("Leo and Pat liked your reply", up to 2 lines) → the post grey; **follows** and the rest — one sentence; **a post with more than one kind** — who "and n others" → the counts in words "on “…”" grey → the newest reply white. The kind's coloured circle sits on the corner of the picture (`KindBadge`, the newest item's kind; option 1); a tile that isn't a post shows a grey icon (people for followers). Right, always in the same place: the time and up to 3 faces, 36 px, overlapping (no "+n more": bigger faces instead, owner 2026-12-11; 36 px owner 2026-12-12). A row with one person: their photo opens their card (`[data-notif-avatar]`); the rest of the row opens the post. New rows (anything unread) get a lighter background — no line on the left — and go under "New", the rest under "Earlier".
- **What each kind opens** (`onNotificationClick`, owner 2026-12-12, all covered by `tests/notifkinds.spec.ts`): every kind opens its post the same way — the post on the profile page's viewer; when that post is a reply, its thread behind with the comments in front at it, marked (`openNotificationThread`). A reply / quote / mention / new post: that post itself; a like / repost (also on my repost): the post it was on. Follows, starter pack joins, verifications: the person's card. (Before, reposts and quotes opened the comments drawer over the current screen.)
- **Reading the posts**: `getPosts` in groups of 25 (a failed group is read one by one); a post it doesn't give back is read through its thread like opening does (for a reply, its parent as Bluesky has it), so a post that opens never shows "Post unavailable" (owner 2026-12-12). The console says which posts needed it ("posts read through their thread").
- **A tap**: a row with one thing opens it as before (`onNotificationClick`); with more, the **details drawer** (`src/components/notifications/NotificationDetails.tsx`, store `isNotifDetailsOpen`, back step `notifDetails`, a portal at `z-[300]`; it closes with the panel, and back from what it opened returns to it over the panel). By kind — replies, quotes, mentions, new posts, reposts, likes, followers — newest first inside each, with time titles inside each kind (Today · This week · This month · This year · the year, `timeBucket`; each row keeps its own "2h"), new ones on a lighter background; it scrolls and each kind's title stays on top while its rows pass. Replies / quotes / mentions show their text, replies and likes; a tap opens them like a single notification. Reposts: "See it" opens that person's profile (a plain repost has no text or replies of its own on Bluesky; the quote is what has them). Likes / followers: Follow · Follow back · Following (`[data-notif-follow]`); a tap on the row or a photo opens the person's card. "Open post" on top, and a tap on the preview (picture + title, `[data-post-preview]`): the post itself, no comments drawer (`openNotificationPost`; for a reply, the post that started its thread — the one its picture shows; owner 2026-12-12: the details below are for a specific reply). A post that can't be read says what happened — "Deleted post", "Post from a blocked account", else "Post unavailable" (`postGone`, owner 2026-12-12); a reply to a gone post still names the post that started its thread, so the row shows that post's picture and says "Your deleted reply on X’s post" (the gone post's address says whose it was), and "Open post" opens that first post (`goneRoot`, `goneMine`) with a crossed-eye picture and has no "Open post"; its replies open by themselves when their thread can't be read. Opening a reply always finds it: a reply Bluesky left out of the thread (it happens with first-level replies on long threads) is read alone and put first in its level (`getPostCommentsAt`), marked, and centred again for a moment while the rows settle.
- **Filters** at the bottom, centred (`[data-notif-filters]`): Explore's glass bar, icons only, the chosen one white with its name: All · Likes · Replies · Reposts · Quotes · Mentions · Follows. A filter keeps only that kind in rows and counters. No settings button in the header (owner).
- **The bell's red dot** (`NotificationButton`): only when Bluesky says there are unseen notifications (`countUnreadNotifications`, `useUnreadNotificationsQuery`, every minute and when the app comes back); opening the panel marks them seen and the dot goes away. Before it was always on.
- `tests/notifications.spec.ts`.

## Pull to refresh

**How it works** (`src/hooks/useGestures.ts` + `src/components/shared/RefreshIndicator.tsx`): Pull to refresh, the same on every screen (Home, Explore/Feeds/Trends, search results, Profile, Messages, Notifications): logarithmic resistance `Math.pow(diff, 0.85)`, 70 px threshold. Starts when the list is at its top and the finger goes down, also mid-gesture (scroll back up, keep going); sideways swipes are ignored. Spread `pullHandlers` on the scroller, move the content with `pullContentStyle` (or `pullTransform(rest)` + `pullTransitionCss`: CSS variables, the pull is not React state) **and spread `pullTarget` on that same element** (the variables are written only there and on the indicator, never on `<html>`: that restyled the whole app on every finger move), and put one `RefreshIndicator pull={pull}` next to it, above the content and below any header (`top`, `pillFrom`; round 2 in `docs/specs/navigation.md`). Look: design "P1" (owner 2026-12-05, `docs/history/design/pull-refresh/`): a dotted gap whose edges get 24 px round corners as you pull — dotted `Corner` pieces cover the corners of the content below and of the header above, so no screen needs its own rounding. Covered by `tests/pullrefresh.spec.ts`.

**Round 2 (owner 2026-12-10, `docs/history/design/pull-refresh/options-2.png`):**
- **Smooth:** the pull is not React state any more (every move redrew the whole page — on Home the whole app). `useGestures` keeps it in a small store (`pull`) that writes CSS variables **only on what moves**: the content (`pullTarget` → `[data-pull]`) and the indicator (`[data-pull-indicator]`). Until 2026-12-17 they were written on `<html>`, and every change restyled every element of the app — ~50-95 ms per finger move on a phone-speed CPU, so the pull dragged even on a fresh app (owner); now ~15× less style work for the same pull. The content's two variables are registered as not inherited (`CSS.registerProperty`, `inherits: false`), so they restyle only the moved element, not the feed inside it. The content uses `pullTransform(rest)` + `pullTransitionCss` (or `pullContentStyle`) and spreads `pullTarget`, and `RefreshIndicator pull={pull}` draws its gap and edge from the same variables (`yVar`, `durVar`), so they move exactly with the content, also while settling back. Only the indicator re-renders (via `usePullState`). Since 2026-12-16 (owner: the gap showed black for a moment at the start of a pull) the indicator is **always mounted** and every moving part — the dotted gap, the round corners (`--r`), the edge's shadow (`--k`), the header band's fade, the pill's path (an ease-out written in CSS `calc`) and the ring — follows the CSS variables (`yVar`, plus `nVar`, the same pull as a plain number), which change in the same frame as the content. At rest everything has no size, so nothing shows. **Keep every always-mounted part small** (owner 2026-12-16, `npm run perf`): the pill's clip box used to reach the screen's bottom (`bottom: -100vh`) on each of the 5 screens and cost ~40 MB of memory at start (438 → 394 MB); now its height follows the pull (the gap + the pill + 24 px), with no change on screen (checked with before/after pictures at 30, 80 and 200 px on Home, Profile and Messages). React re-renders it only when the pull starts, passes the threshold or ends (`usePullState(pull, select)`), never on each finger move. `tests/pullrefresh.spec.ts` checks the gap is there before the pull and dotted from the first move, and that a pull writes nothing on the page's root.
- **Room in Messages and Profile, like Feeds / Trends** (owner 2026-12-10, after first trying dots behind a see-through header, which still looked too short): the gap opens from the screen's top under the header, so the moving layer's rounded edge keeps the header's height (52 px) of room above the first item, as Feeds' pane does with its top padding. Profile: indicator at `top=0` below the sticky toolbar (`z-[100]` < `z-[160]`); Messages: `top={-52}` below its header buttons (`z-20` < `z-30`); both `pillFrom={52}`.
- **Shadow 2:** the content's edge casts a soft shadow up onto the dots plus a thin light line (`data-refresh-edge`), besides the round corners.
- **The pill:** a 36 px round pill, the same colours all along: a blue ring that fills with the pull; full (letting go refreshes) the refresh sign fades in inside it; refreshing, a spinning arc. It comes out from under the header line (`pillFrom`, 52 on Home / Explore / search) and quickly (first 36 px of pull) settles in the middle of the gap, drawn above the content so nothing covers it (`data-refresh-pill` = pulling / ready / refreshing). The state words stay as screen-reader text.

**Round 3 (owner 2026-12-29: "que no se alentice cuando inicio el pull"), same look:**
- **Everything only slides.** The gap, the corners, the shadow and the pill keep a fixed size (`TALL`, 480 px) and move with `transform`; before, the gap grew and the page was arranged and painted again on every finger move (63 times in a pull → 7). The dots move against the strip, so they stay still on the screen.
- **Ready before the first move:** when the finger lands with the list at its top (`arm`, `useGestures.ts`), the pieces that will move (`[data-pull]`, `[data-pull-slide]`) get their own layer (`[data-pull-armed]`), and lose it once settled. A scroller that is itself the moved element is marked `data-pull-pane`: it is armed only when it is the one touched.
- The pill is plain dark glass (no blur of its own). The phone's bars are measured with one permanent probe (`safeArea.ts`), not a new one each time.
- A new piece of the indicator moves with `transform`, never with `top` / `height`.

## Pages that aren't on screen (2026-12-28, phones and big screens)

The four pages stay made, but only the one on screen may cost anything (owner: "que no se sienta pesada", losing no function, animation or effect).

- **They rest**: `content-visibility: hidden` + `inert` (`offScreen`, `RESTING_PAGE` in `App.tsx`). A page that is a column on big screens doesn't.
- **Their animations stop** (`src/hooks/useRestingAnimations.ts`) and go on when the page is back. One spinner out of sight, even paused, made the browser work 60 times a second on the page on screen. Now Home at rest costs nothing: measure with `npm run speed` (*idle*).
- **Discover, Messages and Profile are made after the first post** (`src/hooks/useLaterPages.ts`): one at a time, in free moments; at once if one is chosen before. Their code is still downloaded at start.
- **Discover's sections out of sight** (`SearchTab.tsx`, phones and big screens): one strip, side by side, **always drawn**; only their loading signs stop (`data-pane-resting`, `src/index.css`; before, 28 endless animations went on, unseen, over Explore) and they are `inert`. Not hidden (2026-12-29 to 31): a tab chosen while the page was still sliding left black gaps (owner, twice).
- **The app isn't drawn for nothing** (2026-12-31): `useDesktopFrame` set the same value after every drawing, and on big screens React sometimes never stopped (the processor at 100 % with Explore at rest). An effect without a dependency list never sets state unless the value is new.
- In a test, a text of a resting page is not visible any more: `getByText(x).filter({ visible: true }).first()`.
- The emoji drawer opens with its first two categories and fills the others right after, on phones too (`EmojiDrawer.tsx`; the space of each is kept, so nothing moves).

## Alerts on the phone (the Android app, owner 2027-01-02)

The phone's own notifications, also with the app closed, without a server of ours (Bluesky's push only serves its own app). Off until **Settings → Notifications → Alerts on This Phone** is turned on, which is when Android asks for permission (`docs/specs/settings.md`). Only in the APK.

- **When:** Android runs `AlertsJob` every 15 minutes at the earliest, only with a connection, also after a restart of the phone; with the phone asleep or saving battery it waits longer. They are never instant.
- **Who looks:** always the app's own code, so the session (also "Sign in with Bluesky") and the rules are one. App closed: `AlertsJob.java` opens `alerts.html` (`src/alerts.ts`) in a page out of sight, 90 s at most. App open behind others: its own page is asked (`check`), never a second one, so two don't renew the same session. App in front: nothing is told.
- **What** (`src/services/alertCheck.ts`): what arrived since the last time and isn't read, once each, for the active account. The kinds and "people I follow" are the account's (Push Notifications; chats, `chat.bsky.notification`). Muted chats, hidden people and muted words are left out. Likes, reposts of one post, and followers, go together ("Ana and 2 others liked your post"), and a newer one takes the place of the one before. At most 8 + 8. A list that couldn't be read is asked again the next time.
- **What counts as seen:** everything there was when the switch was turned on and each time the app is left. Opening the notifications panel, or a chat, takes its alerts away; changing account or signing out, all of them.
- **A tap** (`openAlert` in `src/App.tsx`): what the same row of the panel opens; one person's follow, their profile; a chat with someone, that chat (a group or a request: Messages). One of another account opens nothing.
- **Drawn by** `Alerts.java`: the person's picture, round; the app's cloud in the status bar (`ic_alert.xml`); three categories (Messages · Replies, mentions and quotes · Likes, followers and the rest), each with its sound in the phone's settings. `AlertsPlugin.java` is the bridge (`src/services/phoneAlerts.ts`).

## The Android app's start (2026-12-28)

The Android app opens with a splash, a black page over everything, that the app itself takes away (`hideSplash`, `src/hooks/useHomeFeed.ts`) when there is something to see: the login page (a session that ended), the feed's first posts, or that the feed has none or failed. As a safety net it goes by itself after 5 s (`launchAutoHide` / `launchShowDuration` in `capacitor.config.ts`). Before, only the first posts took it away: the owner's first APK, with no account signed in, stayed black forever. Tested with Capacitor's own bridge script and a stand-in for the phone's side, not on a real Android.

## The phone's bars (Android app, owner 2026-12-29)

In the Android app the page is drawn **behind** the phone's own bars: the status bar (clock, battery) and the navigation bar. On the web and installed from Chrome there is nothing to be behind of, and nothing changes.

- **A page with a header goes up behind the status bar, seen through its frosted glass** (owner 2026-12-29): the header's own glass goes on up behind the clock. Always there in Feeds, Trends, People, Search and a chat (at rest, plain: the page's black or dark grey); on Explore, a profile and the conversations only once something is scrolled, so at rest the glow or the cover is seen as it is.
- **It ends in a straight line that stands out a little** (`[data-bar-edge='on']`, `src/index.css`): a thin lit edge, a touch of light just above it and a soft shadow below. Not on Trends, where a band touches the header. Phones only.
- **The blur of every header is a piece of its own** (`<div data-bar-blur />`, 2026-12-31: Discover's, the conversations, a chat, a profile): it goes on 40 px below the header and is cut there. On screens with small points Chrome fades a blur out near its edge and the words under the last ~25 px were read. A header without glass for now has `data-bar-off`, never an opacity of its own (its blur would have nothing to blur while it fades).
- **One height for every header** (owner 2026-12-29, fifth round): the buttons, pills and tabs of all the pages (Discover, Messages, a chat, profiles, the side menu's and the notifications' X) are exactly as high as over a post in Home; before, the other pages had them up to 7 px lower and the menu and bell moved between pages. `--sat` is that height everywhere. The X of the side menu and of the notifications is exactly over the button that opened it.
- **"Post view"** (the owner's name for Home and any post opened from anywhere; fourth round, 2026-12-29): **the status bar is plain black and its black curves down around the post's top corners** (24 px). The post and the buttons over it start **as high as they can, a bit over the bar**: `--post-top` (`src/index.css`), right under the clock, which is in the middle of the bar (half the bar + 8 px, at least the bar − 14 px so a tall bar's camera hole stays off the buttons); the buttons keep their 7 px from there. Nothing of the post is covered. `.post-view` on the page (its `::after` paints the black corners, hidden in full screen by `[data-bare]`), `.post-stage` on what holds the posts.
- **The clock is always read**: behind it a header is a bit darker, with or without glass (`[data-clock-shade]`), also over a white photo.
- **Tried and left**, the same day: the picture sharp behind the clock; the app starting under the bar with a separate strip that had the light of the picture ("looks odd": too wide, and it stayed bright with a drawer open); headers whose glass curved down at both sides; real glass over the post (`docs/history/design/status-bar/round2-*.png`); the post under the bar with a strip above painted with the colours of its picture.
- **Two CSS variables**, `--sat` (top) and `--sab` (bottom), in `src/index.css`: the room each bar takes, 0 outside the Android app. The sizes come from the phone itself (`env(safe-area-inset-*)`), never a fixed number (owner 2026-12-29: a notch, a thin gesture line or three buttons), and follow a change with the app open. In code: `safeTopPx()` / `safeBottomPx()` (`src/utils/safeArea.ts`).
- **`--sat` is less than the bar**: half the bar + 8 px, at least the bar − 14 px (45 px → 31, 24 px → 20). `--post-top` is the same, for where `--sat` is put back to 0 (`.post-stage`). `--bar-room` is what `--sat` was before: only the composer's greatest height uses it, so it stays as it was.
- **A new header** adds `var(--sat)` to its height and to what is above its buttons; what scrolls under it adds it to its top space; what is placed by hand uses `safeTopPx()`.
- **The dock** ends right above the navigation bar (`var(--sab)` of padding; plain black behind the bar).
- **Drawers**: their glass goes down to the edge, their last button or row stays above the navigation bar; a tall drawer leaves `var(--sat)` more free at the top. The composer only gets that room below its two rows, and none with the keyboard open.
- **Pull to refresh**: the dots show from the screen's very top; the content moves the status bar's height more, little by little, so the gap below the header is the same as on the web (Home's posts already start under the bar: nothing to add).
- **A new bottom bar or drawer** adds `--sab` the same way.
- **Native side** (`SystemBars` in `capacitor.config.ts`): light icons whatever the phone's theme; black where the page doesn't reach (`windowBackground` in `styles.xml`: a WebView older than 140, where the app stays between the bars).
- **Tablets** have the big-screen layout, which stays between the bars: `public/android-app.js` takes `viewport-fit=cover` away there, only in the Android app.
- Tested in Chromium with pretended bars, not on a real phone.

## Speed of the Android app (owner 2026-12-29: "drawn with fewer frames")

The Android app shows the page inside Android's own web viewer (WebView), which draws the **whole** page again at every step of any animation; Chrome draws only what changed. And each piece of frosted glass blurs what is behind it again each time (Home had 11, Explore 12 or more).

- `public/android-app.js` marks `<html data-android-app>` before the first drawing; the rules are at the end of `src/index.css`. They never touch the web page or the app installed from Chrome.
- **Small round buttons, pills and badges** are plain tinted glass there (72 % dark, no blur); the headers, the floating bars at the bottom, the drawers and the menus keep the real one. **What lies over a post keeps it too** (owner 2026-12-30: like, comments…, whose tint is only 20 %, and the username pill were too see-through without it): everything on a post, the feed tabs, the menu and the bell, a profile's username pill in its bar (`data-real-glass` on it or on what holds it). The three at the top blur 20 px instead of the web's 64 (same look, lighter). Measured with `npm run speed`, graphics work without it → with it: next post 190 → 290–360 ms, comments 350 → 470–500, post menu 400 → 440–500. To check on a real phone, above all over a video.
- **The unread dot** on the bell pulses 3 times and stays still, on the web too since 2026-12-30 (`.pulse-thrice`, also Trends' badge): pulsing forever, it kept the whole page being drawn on every screen, also at rest. A new endless animation costs the same: avoid it.
- **The screen's fastest mode** (90 / 120 Hz): `MainActivity.useFastestScreenMode()` asks for it; many phones give an app like this one 60.
- **The APK is a release build** (signed with the test key): Android runs a debug one slower.
- **To check on a phone:** Settings → About This App shows how many times a second the app is being drawn (`[data-drawing-speed]`).
- **Camera:** `CAMERA` in the manifest makes Capacitor ask with Android's own question ("While using the app / Only this time / Don't allow") before "Take picture" or "Record video"; `<queries>` lets the app find the camera (without it the file picker opened instead). `RECORD_AUDIO` / `MODIFY_AUDIO_SETTINGS`: the microphone of the app's own camera (the composer's camera button), asked when Video is chosen. Photos and files need no permission: Android's own picker gives the app only what is picked, and has no question of its own.

## Text notices (owner 2026-12-13, design "N2", `docs/history/design/toasts/options-1.png`, smaller)

Every text notice ("Saved to your library", "Link copied", "Muted @x", "Couldn't save…") goes through `notify(text, icon?)` (`src/services/notices.ts`) and shows in `src/components/app/Notices.tsx`, mounted once in `src/App.tsx` above every drawer (`z-[1000]`, `[data-notices]`): a small glass white pill (26 px, `bg-white/70` + blur, black 11 px bold text) with an icon picked from the words (`iconFor`), at the top right just under the top buttons (`top: 56px + safe area`). It pops in quickly from the right (0.18 s: fade + 18 px slide + growing from 85 %), stays about 2 s, then leaves the same way back, a little slower (0.35 s), while rising 8 px, gone before it reaches the top buttons (owner 2026-12-14). Up to 5 at once, the newest on top (the others slide down); a sixth makes the oldest leave. A menu that shows one closes at once (the notice stays on its own). Not notices: the like heart, "Show more / less like this" faces, the "Press back again to exit" hint. Never add a notice of its own inside a component: call `notify`. `tests/library.spec.ts` ("a text notice shows…").

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`address.spec.ts`** (also as Chrome on Android)
- Home: a feed on its first post shows its own address, then the post's; swiping adds no step; a reload comes back to the feed and the post
- The same post in another tab opens on its own
- Each page and drawer says its address; back returns to the one before
- Every kind of address opens what it says, also after a reload
- A feed's address plays it on Home
- An address that says nothing is Home
- A link opened signed out opens, and is still there after signing in
- Changing account starts on Home
- Big screens: a column beside the page counts until something moves on the page

**`androidbars.spec.ts`**
- Every page's header has its buttons, tabs and pills at the height they have in Home; the X of the menu and of the notifications is exactly where its button was
- A paused video's Play and Mute are out of focus while a drawer is open over the post
- The header is under the status bar and the dock above the navigation bar, on every page
- The header and the dock follow the size of the bars of each phone, also when it changes with the app open
- What hangs from the header stays as close to it as on the web: the pinned feeds and the carousel dots
- Over a post the status bar is plain black and curves down; the post and its buttons start as high as they can
- The pills of Explore, Messages and the username pill are at the height of the menu button, under the clock
- The last thing in the drawers is above the navigation bar
- With no bars (the web page, or installed from Chrome) nothing moves
- On a tablet the Android app stays between the bars; a phone and the web page go behind them

**`topbuttons.spec.ts`**
- Menu, notifications, Play, Mute and Back are the same colour, line, opacity and glass, on a phone and in the Android app, also right after being touched

**`back.spec.ts`**

- Back never replays the pages visited with the dock: it goes to Home, then warns
- Back goes up inside the page on screen, even after visiting other pages
- Back from Explore's sections returns to Explore, then Home
- Swiping to another tab can be undone
- Back undoes a mix of tabs, menus and drawers step by step
- Something closed with its own button is not reopened by back
- Closing and opening something right away keeps the history in order
- Back from a user card returns to notifications, then to the feed
- Back leaves a search post, then the tab
- Back from a full profile returns to the card; its arrow skips both
- Back goes up one level of replies at a time
- Several quick backs undo several steps and never leave
- Back leaves an open chat and returns to the conversation list
- Back restores the previous feed
- Back keeps the draft of a post
- Forward reopens what back closed
- On the first screen, back warns instead of closing, every time
- Back twice in a row on the first screen does leave
- After reloading with something open it opens again; back closes it, then warns, and does not close the page
- On Chrome for Android, back never moves the browser history (no page-change animation)

**`tabswipe.spec.ts`**

- Swipes change only the tabs of the page on screen; past its ends the menu or notifications open
- Swiping right on Home opens the side menu
- A short slow swipe stays where it was
- Back after swipes returns to the first section, then Home
- Swiping sideways on a photo gallery changes photo, not tab
- Back from a profile tab returns to Posts, then to the page before
- A sideways swipe on a strip never moves to another page

**`dock.spec.ts`**

- The dock receives taps on every tab
- The dock stays above the quoted post viewer
- A quoted post's author opens their card
- The dock does not cover: notifications
- Side menu: Settings can be tapped
- Comments: the whole input can be tapped
- Settings: Log Out can be tapped

**`docktap.spec.ts`**

- Explore: a search opened from Trends → Trends → Explore; a post → the grid
- Profile: another account's profile → its top → refresh it → my profile → Posts; never another page
- Home: scrolled down → the first post; at the top → refresh
- A post opened from Explore follows the post menu's Picture choice (Fill / Fit)

**`layers.spec.ts`**

- An expanded comments drawer covers the top controls
- Menu, notifications and feed pill blur the same way when a drawer is open
- The notifications panel covers the menu button; its X stays on top
- The side menu X stays on top and closes it
- Another user's profile: the back arrow is not under the menu button
- An open chat keeps the top buttons normal, also after changing tab

**`pullrefresh.spec.ts`**

- Profile: scroll back up and keep going down → it pulls, in the same gesture
- A sideways swipe does not pull
- The dotted gap is ready before the pull: the first move already shows dots, never black
- A pull writes its values only on what it moves, never on the whole page
- A pull never arranges the page again while the finger moves

**`notifications.spec.ts`**

- A follow opens their card over the panel; expanding hides the panel; back returns to both
- A like on my own post opens that post
- A row with more than one like opens the details; "Open post" and the preview open the post itself, no comments
- A first-level reply Bluesky left out of the thread still opens, marked and on screen
- A reply to me opens the comments at that reply, with my reply above it
- A level opened by hand after that is a back step; the next back closes the comments
- From those comments, a card expanded to the full profile shows it; back returns to the card over the comments
- In the details, a photo opens that person's card; back closes it, then the details
- Rows: likes on one post together, replies alone, newest first; the details by kind
- A row with one person: the photo opens their card, the rest of the row the post
- The bell's red dot only while there are unseen notifications
- Filters at the bottom: only that kind; the chosen one shows its name
- No red dot when everything was seen
- A short swipe to the right closes the notifications panel

**`notifkinds.spec.ts`**

- A like on my post: its picture and text; opens the post
- A like on a text post: the text icon; opens the post
- A repost of my post: its counter; opens the post (not the comments)
- A reply on my post: the reply in the row; opens the thread at the reply
- A quote of my post: the quote in the row; opens the quote (not the comments)
- A mention in a post: "Bob’s post"; opens it
- A mention in a reply: opens its thread at that reply
- A new post from someone I get notified about: opens it
- A follow: the person’s card
- A starter pack join and a verification: their own rows; open the card
- A post getPosts leaves out is read through its thread: its picture, its text, it opens
- A reply to a deleted post: "Deleted post", no "Open post"; the reply still opens
- One post with everything: a row each (replies, quotes and reposts never join likes), each opens what it should
- Likes: only the same day together; a person’s likes on several posts the same day: one row, "And n more", its details list the posts
- Followers: one row per day
- A repost of my repost: its own row, "reposted your repost"
- A reply to my deleted reply: the thread’s first post in the row; it opens under that post, saying what it answered
- Two replies to my deleted reply: a row each (replies never group)
- The post’s ← arrow goes back like the system back: to the notifications, not the profile
- Times: on the line above each row — days, weeks, months, then "Feb 2024"

**`androidstart.spec.ts`**
- The Android app opens with no account on a new install: the splash goes with the first posts
- With an account, the splash goes with the first posts, and also when the feed fails
- In the Android app small buttons are plain glass, but what lies over a post (its buttons and pills, the feed tabs, the menu, the bell) keeps the frosted one; the web page keeps its own; the red dot beats three times on both
- The Android app signs in with Bluesky: it asks as itself, and the answer that comes back is used once

**`resting.spec.ts`**
- Nothing moves in a page that is not on screen, and it moves again when it is back
- An endless animation stopped with its page goes on with it
- A page chosen while the app is still starting is there at once
- Discover's sections out of sight stay drawn, with nothing moving in them, also during a swipe
- At rest, the app is not drawn again and again

**`session.spec.ts`**

- Saves renewed credentials and uses them on the next launch
- An expired active account asks for login instead of switching accounts
- A failed account switch keeps using the account on screen
- A successful account switch loads the other account
- Logging out with another account saved shows that other account
- Adding an account: no dock, menu or bell, only an X where the bell is; the X cancels
- Coming back from a cancelled Bluesky sign-in keeps the account on screen and cleans the address
- The Sign in with Bluesky button shows only where Bluesky can come back to the app
- The Accounts drawer lists the accounts, signs one out and goes back to the menu
- After switching, the feed is the new account's own, never the one saved for the other
- After adding an account, the feed is the new account's own, never the one on screen before
- What is kept on the device (History, device settings) is separate for each account
- Phone alerts: with the app closed: what arrived is told once, several likes of a post together
- Phone alerts: only the kinds of Push Notifications, from whom they say, and not what the account mutes
- Phone alerts: the chats that can't be read leave the rest; the first time nothing old is told; nor without an account
- Phone alerts: the switch in Settings turns them on and off, and says so when the phone refuses
- Phone alerts: behind other apps, the app itself looks for news when the phone asks
- Phone alerts: a tap on an alert opens its post, a person or their chat; one of another account opens nothing
- Phone alerts: what is seen in the app leaves the phone's list
- Phone alerts: in a browser there is no such switch

<!-- behaviour-checklist:end -->
