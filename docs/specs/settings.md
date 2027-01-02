# Settings

The Settings drawer: the account's Bluesky preferences, moderation, this device's settings and the account itself.

**Code:** `src/components/settings/` (`SettingsDrawer.tsx` the drawer and main list, `SettingsPages.tsx` sub pages, `SettingsAccountPages.tsx` the account pages, `SettingsParts.tsx` rows and sections), `src/services/preferences.ts`, `src/hooks/usePreferences.ts`, `src/services/account.ts`, `src/services/accountAccess.ts`, `src/utils/deviceSettings.ts`, `src/utils/moderation.ts`.
**Without an account** it changes: [`signed-out.md`](signed-out.md).

**Final design:** the order and pages, `docs/history/design/settings/order-1.png` and `order-1-desktop.png` (below); rows and controls, `docs/design/settings/settings.png` (1.0; its long list is gone).

## How it is ordered

Design "A" (owner 2026-12-31, `docs/history/design/settings/order-1.png`, `order-1-desktop.png`, `order-1-index.png`; one long list of seven sections before). **A new option goes in the category where someone would look for it, in one of its groups; nothing is loose in the first page.**

- **First page:** the search, my card (photo, name, handle and only an arrow, no "Edit Profile" words: owner 2026-12-31; opens Edit Profile, which has no row of its own; from the floating window it opens over Settings, which is there again on Cancel or Save), six categories in cards — Account · Feeds, Display, Notifications · Privacy, Moderation —, Network Status, About This App and Log Out. It fits in a phone without scrolling.
- **A category** (`categories` in `SettingsDrawer.tsx`): its rows in cards under small titles (*Titles*, below). Account: You, Signing in, Your data, Leaving. Feeds: Following feed, Every feed. Display: Text, Posts. Notifications. Privacy: Who can reach you, Who can see you. Moderation: What you see, People.
- **Names in "Who can reach you"** go on from it: Reply to Your Posts, Quote Your Posts, Send You Messages, Add You to Groups, Subscribe to Your Posts (before: Who Can Reply, Allow Quote Posts, Allow DMs From, Group Chat Invites, Who Can Subscribe). The search still finds the old ones (`SettingItem.keywords`).
- **Search:** in every category and in the kinds of in-app notifications; what is found is grouped by category and changed right there; back from a page found returns to what was found.
- **Steps back:** page → its category → first page → out (`PARENTS`); each comes back where it was scrolled. "Mute words & tags" (post menu) opens its page directly: the arrow goes to Moderation, back closes it.
- **Big screens, floating window:** 940 px wide, 840 px high at most (16 px from the window's edges), **the same on every page, Network Status too** (owner 2027-01-02; on phones too: it was shorter on tall ones); categories, search and Log Out stay at the left (320 px, lower rows, so that all fits in a 730 px window) and what they hold at the right, Account at first. **Its header is as low as My feeds' (60 px)**, on phones and as a side column too (owner 2027-01-01; there the search is under the header, always in sight, no longer inside it), and its name a bit bigger (18 px; owner 2027-01-01): "Settings", or the page's name while inside one, with the back arrow at the left, right after the side mode button; nothing is named again at the right (owner 2026-12-31). Going between categories leaves no steps back. Network Status takes the whole window. As a side column it is the phone's.
- **Titles** (owner 2027-01-01, phones too): every small title, in categories, pages, fields and Network Status' cards, is `SectionTitle` (`SettingsParts.tsx`): a 10 px blue icon and the name in capitals, not fully white. **None repeats what the header says:** a page with one card has no title (Push, In-app Notifications, Two-Factor, Chat Data), a list says how many there are ("3 accounts"), and the rest say only what the header doesn't (Languages: Your posts, What you see; App Passwords: New, In use).
- **About This App:** the version (from `package.json`; a tap copies it), drawing speed and the stored preferences (Internal App State before).

## Settings (account preferences)

Everything in `src/components/settings/SettingsDrawer.tsx` really works; nothing is "Unavailable". Look (design "T2", owner 2026-12-05): the post menu's see-through glass, a bit darker (`bg-[#0a0a0a]/75 backdrop-blur-3xl`, header without its own background), cards and inputs `bg-white/5`, choice boxes `bg-black/70` (owner 2026-12-05: almost black, not solid); never opaque greys like `#121212`. Each row is one of:
- **Stored on Bluesky** (shared with the official app): `src/services/preferences.ts` (calls, all throw on failure) + `src/hooks/usePreferences.ts` (queries/mutations per account, optimistic, "Couldn't save" toast on error). Actor preferences (`agent.getPreferences()`), notification filters (`app.bsky.notification.putPreferencesV2`), chat declaration record (who can DM you / add you to group chats).
- **This app's own** (`onUpdateSetting` in `src/App.tsx`): Hide Text-Only Posts (localStorage `skyreels_hide_text_only`), Edit Profile (my card on the first page), Manage Saved Feeds, and the device settings in `src/utils/deviceSettings.ts` (`onUpdateSetting('device', changes)`, localStorage `skyreels_device_settings`, merged into the store's `settings`): Autoplay Videos (off → `FeedItem` pauses each video until tapped), Haptic Feedback (`src/services/capacitor.ts`), content languages (`Accept-Language` header on the agent) and post language (`langs` in `createPost`).
- **The account itself** (owner 2026-12-19, see *The account* below): handle, email, password, app passwords, two-factor, deactivate, delete, chat data — done in the app when the way you signed in allows it, otherwise greyed with an arrow to bsky.app.

## Goal: everything Bluesky offers (owner 2026-12-04)

**Every option AT Protocol / Bluesky offers must be in Settings.** When `@atproto/api` adds a preference, notification kind or setting record, add it. Besides actor prefs/notification filters/chat declaration it covers: chat alerts (`chat.bsky.notification` chat/chatRequest), push toggles per kind (Push Notifications page; the Android app's alerts follow them), who can subscribe to your posts (`app.bsky.notification.declaration` record) and your post subscriptions, moderation services (labelers: add by handle, per-label settings, `applyLabelers` sends their DIDs in `atproto-accept-labelers`), muted/blocked accounts, moderation lists, hide-from-logged-out (`!no-unauthenticated` self-label on the profile record), replies by like count, live events, interests, birthday, email two-factor and data export (`com.atproto.sync.getRepo`).

**Network Status** (owner 2026-12-31, phones and big screens; on the first page; design "4B", `docs/history/design/network-status/status-4.png`; `src/components/settings/NetworkPage.tsx`, `src/hooks/useNetworkPulse.ts`, `src/services/networkPulse.ts`): how the network has been in the last 24 hours. Owner's rules: only real numbers, **each thing said once but nothing left out** ("condensar información no es quitar"), no charts that keep moving.

- **Nothing is loaded or asked until the page is opened** (its code comes then too); leaving stops what is being read (`AbortSignal`) and frees everything. Read once, then still: "Read at 5:45 PM" with a button to read again.
- **Top line:** a service that doesn't answer, else an open problem or what Bluesky's status page says, else "Everything is working".
- **The day:** a column per hour made of likes, posts, reposts, follows and the rest. **The last hour is chosen at first**; a tap or a finger along the chart chooses another: its actions per second, vs yesterday at this moment (the last hour) or vs now (the others), and its kinds. "Last 24 hours" is **estimated** from the seconds read (it says so) and shows once 20 hours are there. Under the columns, the hours with a problem in amber.
- **Services:** your server, AppView, relay, `plc.directory`, Jetstream: a line up to how long each took to answer (amber over 1.5 s, "No answer" in red). The line is always 0 to 2 seconds, written under the last one, with a mark on each where "slow" begins (option A, owner 2027-01-01, `docs/history/design/network-status/services-1.png`: before, it ended a little past the slowest answer and read as a percentage); a longer answer fills it and the end says "over 2 s". All five lines are as thick as each other on any screen (owner 2027-01-01): `--line` and `--dot` are a whole number of the screen's own pixels, rounded up, worked out from the screen's scale and the page's zoom (`NetworkPage.tsx`).
- **Problems:** a square per day of the last 14, with how many problems touched it, and all of them with their length; from `status.bsky.app` (`history.rss`), planned works left out.
- **Biggest independent servers** (relay's `listHosts`, not `bsky.network` / `bsky.social`; kept 6 h), **what people posted** and **in which language** (as the posts say).
- **What it reads:** 1 s per hour of Jetstream's replay, kept on the device (`skyreels_network_hours`; ~6 MB the first time, then only new hours) + 3 s of now and 3 s of yesterday (~1.5 MB) each time.
- **Big screens:** the window of Settings is wider on this page only, so that everything is seen without scrolling (owner 2026-12-31): always **two columns, 940 px, with these cards** (owner 2026-12-31, chosen from a picture after trying three columns and pairs): left, the state line, the day, Problems, What people posted; right, Services, Biggest independent servers, In which language. The window is as tall as the browser's minus 32 px (840 px at most). Under 700 px of room (`LOW`) rows and chart are lower, and what still doesn't fit is drawn a little smaller (CSS `zoom`, never under 75 %), whatever the number of problems. As a side column it is the phone's.

**Removed** (owner 2026-12-20): Demo Messages (Advanced), Show Swipe Tutorial Again, and the Show Adult Content switch of Privacy & Safety — adult content is set only in **Content Filters**, where it already was.

**Notifications** (owner 2026-12-20): the section starts with **In-app Notifications ›** — a page row with its own switch at the right (`SettingItem.toggle`, `SettingRow` draws two buttons: the name with a small › opens the page; the switch, "Turn In-app Notifications on or off", is separate). The page holds every kind as before: the 12 Bluesky kinds (Likes … Verification Removed), New Messages, Message Requests and Chat Alerts. The switch is on while any Bluesky kind shows in the list (`list !== false`); turning it off/on writes `list` for all 12 kinds in one `putPreferencesV2` (each kind keeps its `include` and `push`). **Push Notifications ›** is the same kind of row since 2027-01-01 (owner): its switch writes `push` for its 12 kinds (`PUSH_ROWS`) in one call and keeps their `list` and `include`, and for Chats and Message Requests (`PUSH_CHAT_ROWS`; since 2027-01-02 in the chat service's own preferences, the ones Bluesky uses); its page holds each kind. In the Android app **Alerts on This Phone** comes before it: a switch of this device (`navigation.md`, *Alerts on the phone*). Post Subscriptions stays below it. On a big screen, **System Notices** comes next: the computer's own notices while the app is open behind (`desktop.md`, *Round of the ten ideas*). A search in Settings finds the kinds too (an extra "In-app Notifications" section while searching).

New pages live in `src/components/settings/SettingsPages.tsx`; rows/sections in `src/components/settings/SettingsParts.tsx`.

## Where the settings are applied

Moderation (labels, adult content, muted words, hidden posts, muted/blocked accounts) goes through Bluesky's own `moderatePost` in `src/utils/moderation.ts`, used by `currentFeedPosts` in `src/hooks/useHomeFeed.ts`, Explore and search posts (`SearchTab`), comments (`moderateReply`), profile grids (`ProfileTab`, `{ onProfile: true }`: a muted account's own profile still shows its posts; warned tiles are blurred with the reason, `[data-tile-warning]`), notifications (`isNotificationFiltered`, Bluesky's `moderateNotification`) and people found by search (`isProfileFiltered`, `moderateProfile` 'profileList'; `User.labels` kept for it) — owner 2026-12-09: everywhere, like Bluesky (`tests/moderation.spec.ts`) — "hide" removes the post, "warn" sets `post.contentWarning` and `FeedItem` covers it (video paused) until "Show". It needs `post.raw` (the original `PostView`, kept by `mapPostToLocal`). Bluesky's rules: graphic media counts as adult content (hidden while adult content is off), and your own posts are never removed, only covered.

Following feed options (`feedViewPrefs.home`) use `post.feedReply`/`repostedBy`/`quotedPost`. Reply order → `sortThreadReplies` (`getPostComments`). Hide badges → `UserHandle`. Who can reply / allow quotes → a threadgate/postgate record written after each new top-level post (`createPost`).

## App Text Size

Owner 2026-12-29: the Android app follows the phone's own size of letters, and this is on top of it. Display → **App Text Size** (first row) opens a page with a sample and a slider, 80 % to 130 % in steps of 5; the sample follows the finger and the app changes on letting go (or the slider would move from under it); "Back to 100 %" undoes it. Device setting `textScale`. Every size of letters in the app is `calc(N px * var(--text-scale, 1))`, written by `scripts/tailwind-v3-compat.ts` from the usual classes (`text-[13px]`, `leading-5`), so a new class needs nothing. `applyTextScale` sets the variable on `<html>`. The bars at the top (`data-tight-text`: feed pill, Explore's tabs, the profile's bar) stop at 110 %, or they would run into the menu and the bell. The words of text-only posts don't follow it (they fit their card).

## Choice rows and pages

Choice rows open a segmented box under the header (design "L1", 2026-12-04): every option shows its icon, the chosen one grows and adds its short name, and a line below explains it; each `Option` needs `label` (pill + accessible name), `short`, `icon`, `caption`. Picking keeps it open; tapping the header closes it. A choice with `alwaysOpen` is shown open, without chevron or pill, and its header does nothing (the **Text Posts Style** page, owner 2026-12-15, names shortened 2026-12-20: Style, Text Size, Text Alignment and Line Spacing open, without the line with the blue tick under them, nor under the background colours: the names say it all, owner 2027-01-01; Text Font a row to its own list; after a change there Settings reopens on that page until the user goes back to the main list — `resumeTextPage` in `SettingsDrawer.tsx`, `docs/specs/feed.md` *Text-only posts*).

Subpages (`settingsPage` in the store) are back steps; the post menu's "Mute words & tags" opens that page. `tests/settings.spec.ts`.

## Notes for tests

Labels in tests: `mockBluesky(page, { postLabels: { portrait: ['!warn'] } })`. The fake server freezes the page clock at `NOW`; with a frozen clock the app saves its cached data on the device only once (the saver waits for time to pass), so a test that changes something and then reloads needs `mockBluesky(page, { runningClock: true })` and a ~1.5 s wait before `reload()`.

## The account (owner 2026-12-19)

Every account option AT Protocol offers works inside SkyReels (`src/components/settings/SettingsAccountPages.tsx`, calls in `src/services/account.ts`), as far as the way you signed in allows. What each kind of sign-in may do was read from Bluesky's own server code and is kept in one table, `src/services/accountAccess.ts` (`canDo`, unit-tested in `tests/unit/accountAccess.unit.ts`): the session's kind comes from the stored account (`oauth: true` → Sign in with Bluesky) or from the password session's token (`scope`: `com.atproto.access` = main password, `appPassPrivileged`, `appPass`; `sessionAccess()` in `atp.ts`).

| Row | main password | app password | Sign in with Bluesky |
|---|---|---|---|
| Change Handle (a `.bsky.social` name, or an own domain with the DNS / `.well-known` steps shown) | page | page | greyed |
| Email (confirm; change with a code sent to the old one) | page | page, "Change Email" greyed inside | greyed |
| Change Password (reset code by email, needs no session) | page | page | page |
| App Passwords (list, delete with a second tap, create — shown once, with "Allow access to your direct messages") | page | page, "Create App Password" greyed inside | greyed |
| Two-Factor Authentication | page | greyed | greyed |
| Deactivate Account (second tap; signs out) / Delete Account (code by email + main password + second tap; signs out) | page | greyed | greyed |
| Chat Data (export `.jsonl`, delete all with a second tap), New Messages, Message Requests | normal | greyed (an app password with DM access: normal) | normal |

**Greyed rows** (owner 2026-12-19: no notice at the top, the rows say it): `SettingItem.elsewhere` = the bsky.app page. The row is at 40 % opacity, its line reads "On bsky.app", a small arrow (`ArrowUpRight`) replaces its control, and a tap opens that page instead of doing anything here (`[data-elsewhere]`).

**Also new:** Privacy → *Hide From Algorithmic Feeds* (`app.bsky.actor.contentVisibilityDeclaration` record, `hideFromAlgorithmicRecommendations`). **Signing in**: with two-factor on, Bluesky answers `AuthFactorTokenRequired` and the login shows a code field (before 2026-12-19 turning two-factor on here locked you out of SkyReels with the main password); a deactivated account (`active: false`) gets a "Reactivate" screen (`activateAccount`, main password only; "Not now" signs out). Covered by `tests/settingsaccount.spec.ts` (the fake server's `access` option picks the kind of password; its emailed codes are always `ABCDE-12345`).

**Not in Settings, on purpose:** age assurance (`app.bsky.ageassurance`: done by an outside service, only in some countries), finding friends by phone contacts (`app.bsky.contact`: phone verification), server drafts (`app.bsky.draft`: the composer, which the owner asked not to change) and live status (`app.bsky.actor.status`: a feature, not a setting).

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`settings.spec.ts`**

- A toggle is saved on Bluesky and read back after a reload
- A muted word removes matching posts from the feed
- Back goes from a settings page to its category, to the list and out
- Content filters: adult labels stay hidden until adult content is on
- Chat, notification, reply and feed choices are saved
- Hide Text-Only Posts is remembered on this device
- Hiding a post from its menu is saved and can be undone in Settings
- "Mute words & tags" in a post menu opens the muted words page
- A labelled post is covered by a warning until "Show"; adult labels are hidden
- Subscriptions, logged-out visibility, few-likes replies and live events are saved
- Chat alerts, new notification kinds and push are saved
- In-app Notifications' switch turns every kind's list off and on at once, and keeps push
- Push Notifications' switch turns every kind's push off and on at once, and keeps the in-app list
- On a phone, Settings' header is as low as My feeds', on the first page and inside; the search is under it; Text Posts Style has no line under its choices
- Settings has no Demo Messages, swipe tutorial or second adult content switch
- Muted and blocked accounts, lists and post subscriptions can be undone
- A moderation service can be added, configured and removed
- Interests, birthday and two-factor sign-in are saved
- Device settings: languages, autoplay and haptics are remembered
- Export My Data downloads the account repository
- A muted word can expire and skip people I follow
- Coming back from a settings page keeps the list where it was
- A post hidden from its menu comes back in the feed after "Unhide"
- The post menu adapts to the post: someone else's photo
- The post menu adapts to the post: my own post
- Playback choices in the post menu are remembered on this device
- Mute thread, mute and block from a post menu are sent to Bluesky
- Muting someone from a post menu takes all their posts off the feed at once
- Full screen from the post menu works like holding a finger on the post, and auto scroll keeps going
- "Show more / less like this" answers with a face at the top, then the menu closes
- A birthday survives the app being reloaded (dates kept in the saved cache)
- The video behind Settings stays paused while it is open, and plays again when it closes
- App Text Size: the slider shows a sample, changes every letter on letting go and is remembered
- The first page fits: me, six categories, Network Status, About and Log Out; every option is in its category
- Settings' header is as low as My feeds' on a big screen; every title looks the same and none repeats the header
- The search finds in every category, by the old names too; changed right there, and back returns to what was found
- Big screens: the categories stay at the left, what they hold at the right; as a side column it is the phone's
- Big screens: Edit Profile opens over Settings, which is there again after Cancel, back, Escape or Save

**`settingsaccount.spec.ts`**

- Main password: everything is in the app, nothing greyed
- Change the handle: a bsky.social name, or an own domain once it is verified
- Email: change it with the code sent to the old one, then confirm the new one
- Password: a code by email, then the new password
- App passwords: listed, a new one shown once, one deleted after a second tap
- Hide from algorithmic feeds is a record on Bluesky
- Chat data: export downloads the chats; delete asks a second tap
- Deactivate signs out; signing in again offers to reactivate it
- Delete the account: a code by email and the main password, then a second tap
- With two-factor sign-in on, signing in asks for the emailed code
- App password: what it can't do is greyed with an arrow and opens bsky.app
- An app password allowed to read messages keeps the chat settings
- Network Status is in Settings: real numbers, asked only when it is opened (`trends.spec.ts`)
- Network Status: leaving stops what is being read, and a service that does not answer is said (`trends.spec.ts`)
- Network Status on a big screen: columns in a wider window, with nothing to scroll (`trends.spec.ts`)
- Opening Network Status doesn't change the size of Settings, on a tall phone or a big screen (`trends.spec.ts`)

<!-- behaviour-checklist:end -->
