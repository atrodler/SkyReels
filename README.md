<img src="public/favicon.svg" width="72" alt="SkyReels logo">

# SkyReels

**A full-screen, swipe-through client for [Bluesky](https://bsky.app).** One post fills the screen at a time: photos, videos, galleries and text, swiped up and down. It runs in the browser, installs as an app, and is also packaged for Android.

**Version 1.0 beta.** The app is complete enough for daily use and still being tested: see [Known limits](#known-limits).

SkyReels is an independent project. It is not made or endorsed by Bluesky.

## What it does

| | |
|---|---|
| **Home** | The Following feed (by time or relevance) or any pinned feed, one post per screen. Videos start by themselves, galleries swipe sideways, a thread by one person opens as a carousel, double tap likes, and holding a finger still shows the post full screen. |
| **Posts** | Nested replies with pictures, videos and GIFs, quotes, reposts, sharing (link, QR card, other apps), saving, translating, reporting, and "show more / less like this" in the feeds that support it. |
| **Explore and search** | Topics made from community feeds, people to follow, the feeds directory and trends. Search covers posts, people, feeds and tags. |
| **Messages** | Bluesky's chats: requests, reactions, replies and sending posts. |
| **Notifications** | Grouped by post, with filters. |
| **Profiles** | Posts, reposts, replies, media, videos, feeds, lists and starter packs. A short card says what connects you with that person, and *Network identity* checks their handle and their server. |
| **Composer** | Text, photos with crop and ALT text, video, GIFs, threads, content labels, languages, who can reply or quote, and drafts. |
| **Library** | Saved and liked posts, lists, starter packs and the history of what you saw. |
| **Settings** | Your Bluesky preferences (content, moderation, muted words, notifications, privacy), your account, and this device's options. |

You can keep several accounts on one device; each one's data stays separate.

## Your data

- **There is no SkyReels server with your data.** The app talks to Bluesky directly from your device. Settings, saved posts, muted words and blocks are kept by Bluesky, so they are the same in its official app.
- **On your device only:** the sign-in, drafts, the history of posts you saw, recent searches and a copy of what was loaded, to open faster.
- **Other services** are asked only when they are needed: [KLIPY](https://klipy.com) when you search GIFs, [plc.directory](https://plc.directory) (the network's public register) when you open *Network identity*, and Google Fonts when you look at or choose a text style whose font is not in the app. GIFs inside posts load from the site that hosts them.
- No ads and no analytics.

## Known limits

- **Sign in with Bluesky** works on `https://` and `http://127.0.0.1`, not in the Android app yet. An [App Password](https://bsky.app/settings/app-passwords) works everywhere.
- **Signing in with an App Password** is for accounts hosted by Bluesky, not on independent servers.
- **On a computer** the app keeps its phone width; there is no wide layout yet.
- **There is no iOS package.** On an iPhone, use *Share → Add to Home Screen* in Safari.

## Install it

- **From the browser:** open the published address and choose *Install* or *Add to Home Screen*. Browsers offer it only on `https://` or `localhost`.
- **Android (APK):** on GitHub, open **Actions → Android APK → Run workflow**. When it ends, download `SkyReels-debug-apk` from the run's *Artifacts*. It is a test build, not one signed for a store.

## Run it on your computer

You need **Node.js 22 or newer**.

```bash
npm install
npm run dev        # http://localhost:3000, also reachable from other devices on your network
```

Nothing has to be configured. To use your own GIF key, put `VITE_KLIPY_API_KEY=…` in `.env.local`.

Don't copy `node_modules/` between computers: some packages include programs made for one system. Run `npm install` again.

| Command | What it does |
|---|---|
| `npm run build` | The finished app, in `dist/` |
| `npm run preview` | Serves `dist/` at http://localhost:4173 |
| `npx tsc --noEmit` | Checks the types |
| `npm run test:unit` | The quick tests, about a second |
| `npm run test:ui` | Every screen and behaviour, against a fake Bluesky (about 30 minutes) |
| `npm run build:android` | Builds and copies the app into `android/` (needs JDK 21 and the Android SDK to go on) |

## Publish it

Cloudflare *Workers & Pages* builds a branch on every push: `npm run build`, then `npx wrangler deploy`, configured in `wrangler.jsonc`. The small worker in `worker/` only answers the file that *Sign in with Bluesky* asks for.

## What is in each folder

| Folder or file | What it is |
|---|---|
| `src/` | The app: screens, components and logic |
| `public/` | Icons, fonts, and what makes it installable and usable offline |
| `worker/` | Cloudflare's worker, for *Sign in with Bluesky* |
| `android/` | The Android app (Capacitor) |
| `scripts/` | A build step for the styles, and the icon generator |
| `tests/` | The automatic tests |
| `docs/specs/` | How each part of the app must look and behave |
| `DOCUMENTATION.md` | The technical reference |

Built with React, TypeScript, Vite, Tailwind CSS, TanStack Query, hls.js, Capacitor and Bluesky's own `@atproto` libraries.

**To change something,** read [`DOCUMENTATION.md`](DOCUMENTATION.md) and the matching file in [`docs/specs/`](docs/specs/) first, and update the spec afterwards.

## Credits

The fonts and the flag drawings are the work of others; their licenses are in [`public/fonts/LICENSES.txt`](public/fonts/LICENSES.txt).

<!-- Development branch only (removed in main): -->
> **Development branch:** work happens on `testing`; `main` is the stable branch. Before working on the code, read [`CLAUDE.md`](CLAUDE.md) (how to work on it, and how the tests in `tests/` run) and the handoff at the top of [`TASKS.md`](TASKS.md).
