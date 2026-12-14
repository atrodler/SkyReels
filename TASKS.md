# SkyReels — Tasks

> Only what is **still to do**, by category, most important first inside each one. Each task says in plain words what it means for the app, then a short technical note.
> Numbers in brackets are the old task numbers (details and everything already done: `docs/history/tasks-archive.md`).
> When a task is done, delete it here and add one line to *Recently done*. Last cleaned: 2026-12-09.

---

## Handoff (read first)

- **State:** branch `testing` (`atrodler/SkyReels`), `npx tsc --noEmit` at 0 errors, build passes. The related tests pass after each change; the full suite (~28 min, 280 tests) only runs when the owner confirms it — last full run 2026-12-08: all passed except one flaky test.
- **How to work:** `CLAUDE.md` (rules + which spec to read) and `docs/specs/` (one file per part of the app).
- **Last session (9, 2026-12-06 → 12-09):** redesigns of navigation, Share, Explore, Feeds, feed details, Messages, Trends, dock, Profile (+ Videos / Starter packs tabs), Library, Comments; feeds now get "seen" feedback so they keep sending new posts; CLAUDE.md split into `docs/specs/`.

---

## 0. Moving to `main` for version 1.0 (owner's decisions 2026-12-14)

**Nothing of this is done yet: no change to the app or the file tree until the owner says so.** First a detailed cleaning and reorganisation plan (in `docs/plans/`), shown to the owner, then the work.

- **`main` gets only what the app needs.** Everything unnecessary is deleted there: **no tests, no screenshots** (`tests/`, `tests/__screenshots__/`, Playwright / Vitest config and their dependencies), no old mockups or the scripts that drew them, no plans or history notes.
- **`testing` stays as it is and private:** tests, screenshots, design rounds and work notes live only there.
- **Every Gemini reference removed** (code, comments, `.env.example`, `metadata.json`, docs).
- **All folders reorganised** as clean and tidy as possible (e.g. the app's code under `src/`, `components/` in subfolders by area), checking that **every import and every path in configs points to the right file** (Vite, TypeScript, Capacitor, Cloudflare `wrangler.jsonc`, the service worker, the manifest, the APK workflow).
- **A new set of mockups, screenshot-like,** with only the final design and behaviour specs of version 1.0 (one per screen / drawer / state), replacing the design rounds.
- **The documentation rewritten in detail** together with those mockups (`README.md`, `DOCUMENTATION.md`, the specs; `CLAUDE.md` for working on it).
- Input for the plan (what is unused today, found 2026-12-14): `metadata.json` (AI Studio leftover); `scripts/convert-icons.js` + `npm run icons` and `scripts/patch_tags.mjs` (one-shot scripts, already used); `lint-staged` (no longer called by the pre-commit hook); the Gemini lines in `.env.example`; the two Capacitor template tests in `android/app/src/*/java/com/getcapacitor/myapp/`; `docs/design/` (87 MB: 141 PNGs + 76 drawing scripts); `docs/plans/` and `docs/history/`; `DOCUMENTATION.md` out of date since 2026-12-03. The Stories button stays for now (owner, item 1.0 below).

## 1. Waiting for the owner

0. **The Stories button (⚡ in the Home pill) stays for now** (owner 2026-12-14). Bluesky has no stories, so its menu is always empty and its feed shows nothing; `FeedItem` still carries the story mode. Revisit later: remove it, or give it real content.
1. **Try a video reply with a real account.** Replies with a video can't be checked in the tests (Bluesky's video service can't be faked).
2. **Put the app online with HTTPS, so it can be installed on phones.** [82] Owner 2026-12-09: wanted. A phone only installs the app from a real `https://` address (a self-signed certificate on the dev server is not enough — tried before, the app couldn't be installed). The repository is private, so GitHub Pages needs a paid plan; free options: Cloudflare Pages or Netlify connected to the repository (`npm run build`, folder `dist`). Needs the owner to create the site (an account + connecting GitHub), or to allow Claude to set up GitHub Pages. 2026-12-10: owner chose Cloudflare; its new "Workers & Pages" flow deploys with `npx wrangler deploy`, configured by `wrangler.jsonc` (serves `dist/`). Settings: build `npm run build`, variable `NODE_VERSION=22`, production branch `testing` until `main` also has `wrangler.jsonc`. Waiting for the first deploy / the address.
3. **Update `DOCUMENTATION.md` when the app reaches version 1.0.** It is out of date since 2026-12-03 (owner's decision 2026-12-09: leave it until then).

## 2. Bugs and things that may be wrong

1. **A suspected bug around accounts.** [87] Suspected from the code, not seen — check it first: the notifications panel may stay open over a profile opened from it. (A failed "Add account" login no longer touches the current account since 2026-12-14: the login uses its own session. Switching accounts several times works, owner 2026-12-09.)
2. **Moderation everywhere, like Bluesky (owner 2026-12-09).** [84] Applies in Home, Explore, search (posts and people), comments, profile grids and notifications. Still to check: saved posts and the History in Library, quoted posts inside a post, a labelled profile's header (avatar / banner covered), Followers / Following lists.
3. **During development the app can show old code.** [80] The service worker also runs with `npm run dev`; register it only in production builds (`index.tsx`).
4. **Three tests sometimes fail for no real reason.** [91] `share.spec.ts` "See more" (reads the list mid-animation; ~1 in 2 runs on 2026-12-14), `settings.spec.ts` "coming back from a settings page" and `profile.spec.ts` "the description keeps its links…" (the hashtag click in Links; ~1 in 6, also before the modernization).
5. **A deactivated, suspended or taken-down account just shows an empty app.** The AT Protocol docs ask apps to say so (the session comes back with `active: false` and a `status`). Needs a small screen or notice: mockup first.
6. **"Sign in with Bluesky" accounts can't use a few Settings pages.** Bluesky doesn't let apps signed in this way change the email, two-factor sign-in, app passwords or delete the account (`transition:generic` excludes them): those pages should say "Do this in Bluesky" for such accounts (`oauth: true` in the account list).

## 3. Missing features

0. **App icon that icon packs (Icon Pack Studio) and Android themed icons can restyle — later (owner 2026-12-13).** Installed from Chrome it can't be done: Chrome builds the app's icon only from PNGs (background and cloud in one picture) and, so far, ignores the manifest's monochrome icon (owner reinstalled: still the PNG). The native Android app (Capacitor) already has the right icon (vector cloud + monochrome layer, `scripts/make-icons.mjs`). Owner's decision: not now, because changes must show at once (the native app needs a new APK for each change). The APK can now be built on GitHub (Actions → *Android APK*, 2026-12-14).
1. **Add image descriptions (ALT) when creating a post.** [78] Replies have it; the main "Create post" screen (`CreatePostModal`) still sends empty ALT. After it, Settings' "require alt text" can work [84].
2. **Muted words: expiry date and "exclude people I follow".** [84] Bluesky has both; our add form doesn't.
3. **Mouse wheel / keyboard in the feeds** (optional, computers only). [88] They use the browser's own snap instead of the touch swipe's feel.

## 4. Speed

1. **Long lists (followers, following, search) render every row.** [27] Very long lists could make the phone slow or crash; only the main feed renders a few posts at a time.
2. **The whole app redraws on some changes** (e.g. entering full screen has one heavy frame). [20, 21, 22] Group `App.tsx`'s many states and memoize the big pages (`ProfileTab`, `SearchTab`).
3. **The main code file is over 500 kB.** Split more of it so the app opens faster (build warning).
4. **Measure speed automatically** (bundle size, load time) so a slowdown is noticed. [62]

## 5. Code health (invisible for users, fewer future bugs)

1. ~~Move Tailwind from the CDN into the build~~ — done 2026-12-14 with Tailwind v4 keeping v3's look (modernization plan, phase 3).
2. **Stricter types.** [13, 51] `@types/react` and `@types/react-dom` are installed and every error they showed is fixed (2026-12-14, modernization phase 6). Still `"strict": false`, so many values are `any`; turning strict on is a later, separate job.
3. **Split `App.tsx` further** (~1,320 lines). [15] Started 2026-12-14 (modernization phase 7): the feed pill and the drawers' back steps are out. Next candidates: the global Escape handler, the Home feed (posts, infinite scroll, resume) as a hook, the dock taps.
4. **Fewer props passed through many layers** (`ProfileTab`, `SearchTab`, `isAuthenticated`): move shared state to the store. [54, 25]
5. **One way for drawers to close** (some handle Escape themselves, some rely on the parent). [28]
6. **Consistent names for props** (`handleX` / `onX` / `setX`). [52]

7. **→ Now planned in `docs/plans/modernization-1.0.md` (2026-12-14), which absorbs Speed 1–4 and Code health 1–4.** Big plan for 1.0: a light, modern, secure and well-organised app (owner 2026-12-09, to plan soon, together): one plan joining these tasks —
   - **audit the whole code for old and unused code** and remove it;
   - **make the app lighter without losing any feature, animation or texture** (bundle size, dependencies, CSS; ties in with *Speed* and Tailwind above);
   - **modern dependencies without known security problems** (`npm audit`, upgrades);
   - **reorganise the code for the 1.0 release** (folders, names, `App.tsx` split, shared state);
   - **a full set of mockups of the app as it is at that moment**, in the style of the design mockups, as a visual guide / design system.

## 6. Tests

1. ~~Unit tests for `services/mappers.ts` and `utils/richtext.tsx`~~ — done 2026-12-14 (`npm run test:unit`, Vitest, `tests/unit/`; also `imageSize` and notification grouping). More pure helpers can get theirs (`feedRules`, `moderation`, `share`).
2. ~~Make the full suite faster~~ — 2026-12-14: `PW_WORKERS=3 npm run test:ui` in the cloud, ~12 min instead of ~30 (the owner's PC keeps 1). Timing tests (animations measured mid-way) can fail under that load: rerun one alone before believing it.
3. **Test that a failed like / follow / repost undoes itself correctly.** [59]
4. **Test with a real account:** login, like, repost (today only the fake server). [60]
5. **Automatic accessibility check** (axe-core). [61]

## 7. Accessibility (keyboard and screen readers)

1. **Keep keyboard focus inside an open drawer.** [39] Today Tab can move to the page behind it.
2. **"Skip to content" link** so keyboard users don't tab through the header and dock first. [45]

---

## Lessons learned (keep in mind)

- **Reproduce before fixing, and check that a test can fail.** Several "confirmed" bugs and passing tests turned out to be test mistakes. Look at the screenshots, not only pass/fail.
- **CommentDrawer uses mock comments when the post URI contains "mock"** — keep that word out of test data.
- **A busy computer delivers synthetic touch events late** (up to seconds); `tests/swipe.spec.ts` measures real timing and retries. CDP `Input.dispatchTouchEvent` ignores the `timestamp` you pass.
- **Browsers don't let you change scroll-snap speed**; `useSwipePager` turns it off during a touch gesture and animates the settle.
- **`will-change: transform` drawers can keep text rasterized mid-animation**: transitions are disabled in tests for stable screenshots.
- **Chrome only installs PWAs from HTTPS or localhost.**
- **Long press needs a still finger**: cancel the hold timer on movement, not only on `pointerleave`.
- **z-index:** absolute siblings compare directly; fix the lower element's level rather than the panel's.
- **Use `isAnyDrawerOpen` for blur/fade conditions**, never a list of individual flags.
- **`npm run build` passing says nothing about how the app looks**: check it in the browser / screenshots. Hard refresh (`Ctrl+Shift+R`) after changes to `index.html`.
- **When updating `sw.js`, bump `CACHE_NAME`.**
- **`javascript:` URIs bypass React's escaping**: use `safeHref()` for any address that comes from the API.
- **Feed position must be saved synchronously in the event handler** (`feedScrollPositions.current.set(...)` in `doSwitchFeed()`), not in an effect.
- **`activeFeedUri` is null on Following**: use `lastForYouUriRef.current` to go back to a custom feed. **Never write "Following" into `selectedFeedTitle`.**
- **Don't infer an embed's shape from already-mapped `Post` fields**: stamp derived facts (like `quoterHasOwnMedia`) in the mapper, where the raw `$type` is visible.
- **A catch that returns an empty result breaks things** (no cursor → infinite scroll stops; `[]` gets cached as "nothing"). Let errors throw.
- **IntersectionObserver must not be recreated on fetch state changes**: use refs for `hasNextPage` / `isFetchingNextPage` / `fetchNextPage`.

## Recently done

- 2026-12-09: Search redesign (history, suggestions, results, filters, grid / list); glass header on Feeds / Trends / Search; no "+" in chats until Bluesky messages can carry media; adding an account shows only the login and an X; moderation in profile grids, notifications and people search. Dropped: Library round 2 (owner: no more changes needed), Stories (they don't exist in Bluesky).
- 2026-12-09: Profile tabs Videos and Starter packs; 25 px profile margins; feed feedback ("seen", likes, more/less) so feeds keep sending new posts; CLAUDE.md split into `docs/specs/`; this list cleaned (old one in `docs/history/tasks-archive.md`).
