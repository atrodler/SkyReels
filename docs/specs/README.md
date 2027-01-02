# Specs

These files hold the **decided design and behaviour** of each part of SkyReels: sizes, colours, texts, gestures, what each button does, what was tried and rejected. They let another developer (a person or an AI) keep the app consistent without asking again what was already decided.

**Before changing a part of the app, read its spec. After changing it, update the spec.** Several parts often meet: a new drawer opened from the profile involves `drawers.md`, `navigation.md` and `profile.md`.

How the code is built (stack, folders, data flow, services, hooks) is in [`DOCUMENTATION.md`](../../DOCUMENTATION.md). These specs only say how things must look and behave, and where that lives in the code.

## Index

| Spec | Covers |
|---|---|
| [`feed.md`](feed.md) | Home and every vertical feed, one post on screen (`FeedItem`), swiping between posts, full screen, the post menu, threads, quotes, text-only posts, sound and video, feed feedback, resuming after a reload |
| [`composer.md`](composer.md) | The post composer (dock "+"): first screen, text, media, ALT, crop, GIFs, threads, labels, language, who can interact, drafts. **Protected: no changes in look or behaviour** |
| [`drawers.md`](drawers.md) | The drawer contract and how to add a drawer; Comments, Share, Report, Library, lists / starter packs |
| [`explore-feeds.md`](explore-feeds.md) | Explore, Feeds, Trends, People, Search (history, suggestions, results), the feed details drawer, Manage feeds |
| [`messages.md`](messages.md) | Conversation list, chat, the long-press menu, requests, New message |
| [`profile.md`](profile.md) | Profile card, full profile, tabs, ⋯ menu, Followers / Following, deactivated / blocked / muted profiles |
| [`navigation.md`](navigation.md) | Back, side swipes, the dock, the top controls, side menu and accounts, notifications, pull to refresh, text notices |
| [`desktop.md`](desktop.md) | Big screens (tablets, notebooks, PCs): the menu always in sight, the post as a card, panels at the sides, keyboard and mouse wheel |
| [`settings.md`](settings.md) | Settings: Bluesky preferences, moderation, device settings, the account itself |
| [`signed-out.md`](signed-out.md) | The app without an account: what is open, what asks to sign in, what isn't there |
| [`bluesky-platform.md`](bluesky-platform.md) | What Bluesky's official docs say about its services: addresses, limits, recommendations, and what the app follows |
| [`app-icons.md`](app-icons.md) | The logo, favicon, PWA and Android icons |

## How a spec is written

- **Each spec starts with** what it covers, a **Code** line (the files to look at) and a **Final design** line (the 1.0 mockups in `docs/design/<area>/`) and a **Design rounds** line (the earlier approved rounds in `docs/history/design/<area>/`, `testing` branch only).
- **Decisions carry their source and date**: "owner 2026-12-16" means the app's owner decided it that day. A design name in quotes ("M3", "Q1", "T2") refers to a mockup option the owner picked; the file is named next to it.
- **What was rejected is written down too**, so it isn't proposed again.
- **Exact values are kept** (px, colours, durations, texts), because they were tuned with the owner.
- **`[data-…]` attributes** named in a spec are hooks the tests use to find an element. Keep them when changing the element.
- **Text inside the app is in English.** Specs are in English.
- **Only real data**: nothing in the app is invented or faked (Demo Messages, the one exception, was removed 2026-12-20).
- **Show mockups before design changes**, save the approved one under `docs/history/design/<area>/`, and once it is built redraw that screen in `docs/design/<area>/final.cjs` (`docs/design/README.md`).

## Behaviour checklists

At the end of most specs, **Behaviour checklist** lists what the automated tests check for that part, one line per test. The lines are the test names in `tests/<name>.spec.ts` (`testing` branch). Each line is a behaviour that must keep working. When a behaviour changes on purpose, change its test and the line together.

Some tests cover the whole app and belong to no single spec:

| Test | Checks |
|---|---|
| `visual.spec.ts` | Screenshots of the main screens (login, feed, search, composer, Messages, profile, drawers, side menu, notifications, settings) on a phone and a desktop, compared with approved ones. Never update a screenshot without reviewing the difference |
| `fonts.spec.ts` | The app's fonts come from the app itself, never from Google Fonts; country flags are really drawn, in colour |
| `newversion.spec.ts` | A part of the app that is gone after an update reloads the page by itself, once; never a reload loop |
| `serviceworker.spec.ts` | After an update a file whose name stays the same (fonts.css) comes new from the server; offline, the kept copy |
| `perf.spec.ts` | How heavy the app is (download size, memory), against budgets |
| `speed.spec.ts` | How much work each gesture costs (`npm run speed`) |
| `tests/unit/` | Pure functions: account access per sign-in kind, feed rules, notification groups, and others |
