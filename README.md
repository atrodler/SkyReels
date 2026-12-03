# SkyReels

A TikTok/Reels-style client for [Bluesky](https://bsky.app) (AT Protocol): a vertical, full-screen feed of photos and videos. It runs as a PWA and can be packaged for Android with Capacitor.

> **Working on this project (people or Claude):** start with [`CLAUDE.md`](CLAUDE.md) (how the code works and how to work on it) and the handoff at the top of [`TASKS.md`](TASKS.md) (what was done last and what is next). [`DOCUMENTATION.md`](DOCUMENTATION.md) is the detailed reference.

## Features

- Sign in with a Bluesky **App Password**; several accounts can be saved and switched.
- Home feed (Following or any pinned custom feed), Explore/Feeds/Trends, chat, notifications, profiles.
- Swipe between posts; videos (HLS) and multi-image galleries; double tap to like; hold still to view full screen.
- Comments with nested replies, quotes and reposts, threads, lists, settings synced to Bluesky.
- The back button/gesture steps back through what you opened, and warns before leaving.

## Run it

Requirements: Node.js 20+ (developed on Node 24 / npm 11).

```bash
npm install
npm run dev      # http://localhost:3000 (also reachable from other devices on the network)
```

No environment variable is needed. Gemini/AI Studio is no longer used.

## Check changes

```bash
npx tsc --noEmit   # type check (also runs before every commit)
npm run test:ui    # Playwright: screenshots of the main screens + behaviour tests, with a fake Bluesky
```

See `CLAUDE.md` → *Commands* for details, including how to run the tests outside Windows.

## Install as an app

- **Browser (PWA):** Chrome only offers "Install" from `https://` or `localhost`. On a phone, opening `http://<computer IP>:3000` only allows a shortcut, so the app must be published over HTTPS (at the root of the domain) to be installed there.
- **Android (APK):** `npm run build:android`, then open `android/` in Android Studio (needs JDK 21 + Android SDK).

## Branches

Work happens on `testing`; `main` is the stable branch.
