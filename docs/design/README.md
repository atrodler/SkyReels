# Final design of SkyReels 1.0

The approved, final look of every part of the app, redrawn by hand (owner 2026-12-19). The design rounds that led
here, with the options the owner picked from and their scripts, are in `docs/history/design/`.

| Area | Sheets | Spec |
|---|---|---|
| `feed/` | `posts.png` (photo, video, time bar, several photos), `posts-2.png` (thread, quote, text-only), `menus.png` (post ⋯ menu, Repost, pinned feeds, Following order) | `docs/specs/feed.md` |
| `composer/` | `composer.png` (first screen, empty, writing), `composer-2.png` (a thread, who can interact) | `docs/specs/composer.md` |
| `explore-feeds/` | `explore.png` (Explore, Feeds, Trends), `search.png` (recent searches, results) | `docs/specs/explore-feeds.md` |
| `profile/` | `profile.png` (mine, someone else's, the profile card), `profile-2.png` (Replies tab, Followers) | `docs/specs/profile.md` |
| `messages/` | `messages.png` (All, Requests, New message), `chat.png` (a chat, long press) | `docs/specs/messages.md` |
| `drawers/` | `drawers.png` (Comments, Share, Report), `library.png` (Saved, Lists, History) | `docs/specs/drawers.md` |
| `settings/` | `settings.png` | `docs/specs/settings.md` |
| `navigation/` | `navigation.png` (side menu, accounts, notifications, sign in) | `docs/specs/navigation.md` |

**Redrawing a sheet:** `node docs/design/<area>/final.cjs` (needs `npm install`, Playwright's Chromium and access to
`cdn.tailwindcss.com`). Every area uses the shared pieces in `kit.cjs` (top bar, dock, post buttons, drawers, Settings
rows…): change a piece there and every sheet that uses it follows.

**Content is invented** (people, photos, numbers): it exists only in these drawings, never in the app. When a part
of the app changes on purpose, change its `final.cjs` the same way and redraw it.
