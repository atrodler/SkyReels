# SkyReels

A full-screen, swipe-through client for [Bluesky](https://bsky.app) (the AT Protocol). One post fills the screen at a time: photos, videos, galleries and text posts, swiped up and down. It runs in the browser as an installable app (PWA) and is also packaged for Android with Capacitor.

Everything shown comes from the signed-in account's real Bluesky data. Settings, saved posts, muted words, blocks and so on are stored by Bluesky, so they are the same in the official app.

## What it does

- **Sign in** with Bluesky's own sign-in page ("Sign in with Bluesky", OAuth) or with an App Password. Several accounts can be kept on one device and switched from the side menu. Each account's cache and local data stay separate.
- **Home:** the Following feed (sorted by time or relevance) or any pinned custom feed, one post per screen. Videos (HLS) start by themselves. Galleries swipe sideways. A thread written by one person opens as a carousel. Double tap likes. Holding a finger still shows the post full screen.
- **A post:** comments with nested replies, GIFs and pictures in replies, quotes, reposts, share (link, QR card, other apps), report, save, "show more / less like this" for custom feeds, translate, mute and block.
- **Explore:** topics built from community feeds, people to follow, the Feeds directory, trends and a network activity card. **Search** covers posts, people, feeds and tags, with history and suggestions.
- **Messages:** Bluesky chats with requests, reactions, replies and a new-message search.
- **Notifications:** grouped one row per post, with filters and details.
- **Profiles:** a header with a glow made from the person's photo and posts, and tabs for Posts, Reposts, Replies, Media, Videos, Feeds, Lists and Starter packs. Also followers / following, links, lists and starter packs, editing your own profile, and notices for deactivated, suspended, blocked or muted accounts.
- **Composer:** text, pictures with crop and ALT text, video, GIFs, threads, labels, language, who can reply or quote, and drafts.
- **Library:** saved posts, liked posts, history (kept on the device only), lists and feeds.
- **Settings:** the account's Bluesky preferences (content, moderation, muted words, notifications, privacy), the account itself (handle, email, password, app passwords), and device settings.
- **Back** (browser, phone gesture or Android button) steps back through whatever was opened, and warns before leaving the app.

## Requirements

- **Node.js 22 or newer.** `@atproto/api` needs it. The app is developed on Node 24 / npm 11.
- For Android builds only: JDK 21 and the Android SDK, or use the GitHub workflow below, which needs neither.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000, also reachable from other devices on the network
```

No environment variable is needed. The optional ones (`VITE_BSKY_SERVICE`, `VITE_KLIPY_API_KEY`, `ANALYZE`) are described in `src/services/env.ts`. Put them in `.env.local`, which git ignores.

Do not copy `node_modules/` between computers or systems: `esbuild`, `rollup` and `sharp` include native programs. Always run `npm install` again.

## Build

```bash
npm run build      # the finished app → dist/
npm run preview    # serve dist/ at http://localhost:4173
npx tsc --noEmit   # type check
npm run analyze    # bundle treemap → dist/stats.html
```

## Install as an app

- **Browser (PWA):** browsers only offer "Install" on `https://` or `localhost`. On a phone, `http://<computer IP>:3000` gives only a shortcut. The app must be published over HTTPS, at the root of the domain, to install it there.
- **Sign in with Bluesky** works only on `https://` or `http://127.0.0.1` (not `localhost`, a LAN address or Android yet). Elsewhere, sign in with an App Password.
- **Android:** on GitHub, open **Actions → Android APK → Run workflow**. When the run ends, download `SkyReels-debug-apk` from its *Artifacts* (`.github/workflows/android-apk.yml`). To build it by hand:

  ```bash
  npm run build:android    # build + copy dist/ into android/
  ```

  Then open `android/` in Android Studio.

## Publish online

Cloudflare *Workers & Pages* builds a branch on every push: `npm run build`, then `npx wrangler deploy`. `wrangler.jsonc` serves `dist/`. The small worker in `worker/index.ts` only answers `/oauth-client-metadata.json`, which "Sign in with Bluesky" needs. Without `wrangler.jsonc`, wrangler tries to configure the project by itself and fails.

## Where things are

```
index.html            the page that loads src/index.tsx
src/                  the app (React + TypeScript)
  App.tsx             the four pages side by side, header, dock, side menu
  components/         by part of the app: app/ feed/ comments/ composer/ profile/ messages/
                      notifications/ search/ feeds/ settings/ drawers/ shared/ icons/
  hooks/              behaviour shared by components (gestures, queries, back history…)
  services/           Bluesky calls (atp.ts), mappers, sign-in, chat, preferences…
  store/              the app's state (React Context)
  utils/              small pure helpers
public/               served as is: icons, fonts, manifest, service worker, offline page
worker/               Cloudflare worker (Sign in with Bluesky)
scripts/              build step (tailwind-v3-compat.ts) and the icon generator (make-icons.mjs)
android/              the Android app (Capacitor)
docs/specs/           how each part of the app must look and behave
```

## Read next

- [`DOCUMENTATION.md`](DOCUMENTATION.md): the technical reference (stack, architecture, data, state, services, hooks, components, sign-in, caching, Android, hosting).
- [`docs/specs/`](docs/specs/): the decided design and behaviour of each part of the app. Read the relevant spec before changing that part, and update it afterwards.

<!-- Development branch only (removed in main): -->
> **Development branch:** work happens on `testing`; `main` is the stable branch. Before working on the code, read [`CLAUDE.md`](CLAUDE.md) (how to work on it, and how the tests in `tests/` run) and the handoff at the top of [`TASKS.md`](TASKS.md).
