# SkyReels — Tasks

> Only what is **still to do**, by category, most important first inside each one. Each task says in plain words what it means for the app, then a short technical note.
> Numbers in brackets are the old task numbers (details and everything already done: `docs/history/tasks-archive.md`).
> When a task is done, delete it here and add one line to *Recently done*. Last cleaned: 2026-12-18.

---

## Handoff (read first)

- **State (2026-12-20):** last full suite 2026-12-20 (503 passed, 1 timing failure in messages "swiping a conversation left" that passed 3 of 3 alone, 2 skipped). **Before:** branch `testing` (`atrodler/SkyReels`), all pushed; Cloudflare publishes it on every push. `npx tsc --noEmit` 0 errors, `npm run test:unit` 48 passed, `npx knip` clean. Last full suite 2026-12-15 (since then only the related specs per change: run the full one before `main`). `npm audit`: only zod via `@atproto/*` (see 2.6).
- **Owner 2026-12-18: "en términos generales la app ya está lista".** Remaining work is mostly section 0 (moving to `main`) and checks on the phone; the rest is optional polish.
- **The modernisation plan for 1.0 is finished** (`docs/history/modernization-1.0.md`, phases 0–8): latest versions (React 19.3, Vite 8, TypeScript 7, Tailwind 4 in the build, `@atproto/api` 0.34, lucide 1.x), Sign in with Bluesky, much lighter start (first JS −51 %, start ~3× faster, memory −14 % / −36 %), unused code and sample data removed, unit tests, APK built on GitHub. No UI change: every screenshot identical.
- **Session 12 (2026-12-15): the owner's design rounds** (`docs/history/design/round-12-15/`, rounds 1–5, each picked by the owner before building): chat glows, profile glow and bar, Replies tab, carousel and thread pills, Links drawer, empty tabs, social pill, Explore People and starter packs, grid badges (see *Recently done*). **The owner should check these on the phone** (section 1).
- **Next big job (owner 2026-12-19):** section 0 (moving to `main`) is **postponed**. First the code optimizations of section 5 and round 1.1 (`docs/history/modernization-1.0.md`): fewer hand-passed props, smaller store, strict types, one way for drawers to close, consistent prop names, and splitting the big files (`SearchTab`, `ProfileTab`, `CommentDrawer`, `CreatePostModal`, the emoji list). The composer may be optimized too, **only with no change at all in its look or behaviour** (its two bottom rows and the thread design stay exactly as they are). Rule for all of it: the app must not change in UI/UX or behaviour.
- **How to work:** `CLAUDE.md` (rules, commands, which spec to read) and `docs/specs/` (one file per part of the app). Unit tests `npm run test:unit`; screens `npm run test:ui` (in the cloud `PW_WORKERS=3`); weight `npm run perf`; unused code `npx knip`.

---

## 0. Moving to `main` for version 1.0 (owner's decisions 2026-12-14)

**The owner's list (2026-12-19) is in `docs/plans/main-branch.md`:** what `main` deletes (kept in `testing`) and what else changes with it. Already done in `testing` 2026-12-19: `.env.example`, `metadata.json`, `scripts/convert-icons.js`, `scripts/patch_tags.mjs`, `lint-staged` deleted; every testing file in `tests/`; `package.json` rewritten. Also done 2026-12-19 (owner approved): the app's code in `src/`, `src/components/` in folders by part of the app (*Folder layout* in `CLAUDE.md`). Also done 2026-12-19: `README.md` and `DOCUMENTATION.md` rewritten from the current code (README's development note is one marked block, easy to drop in `main`); `docs/specs/` improved: `README.md` index and how a spec is written, a Code / Designs header on each spec, `messages.md` and `settings.md` split into sections, and a *Behaviour checklist* at the end of each spec from the test names (regenerate by hand when tests change). The Android template tests (`ExampleUnitTest`, `ExampleInstrumentedTest`) and their test dependencies in `android/app/build.gradle` deleted too (owner 2026-12-19).

- **`main` gets only what the app needs.** Everything unnecessary is deleted there (list in `docs/plans/main-branch.md`). **Changed 2026-12-19 (owner): `tests/` stays in `main` too** (the automatic checks of the specs). `docs/specs/` and `tests/` stay as they are, two separate folders (owner 2026-12-19).
- **`testing` stays as it is and private:** tests, screenshots, design rounds and work notes live only there.
- **Every Gemini reference removed** (code, comments, `.env.example`, `metadata.json`, docs).
- **All folders reorganised** as clean and tidy as possible (e.g. the app's code under `src/`, `src/components/` in subfolders by area), checking that **every import and every path in configs points to the right file** (Vite, TypeScript, Capacitor, Cloudflare `wrangler.jsonc`, the service worker, the manifest, the APK workflow).
- **A new set of mockups** with only the final design of version 1.0 *(done 2026-12-19)*: redrawn by hand (owner: "redibujarlas a mano") in `docs/design/` — 8 sheets (feed, composer, explore-feeds, profile, messages, drawers, settings, navigation), `node docs/design/<area>/final.cjs` redraws one (`docs/design/README.md`). The design rounds moved with their scripts to `docs/history/design/`. Open: whether `docs/design/` goes to `main` (`docs/plans/main-branch.md`).
- **The documentation rewritten in detail** together with those mockups (`README.md`, `DOCUMENTATION.md`, the specs; `CLAUDE.md` for working on it).
- Still unused (checked 2026-12-19): `docs/history/design/` (131 MB: 233 PNGs + 103 drawing scripts `.cjs`, the design rounds) and `docs/design/` (the final mockups); `docs/plans/` and `docs/history/`. The Stories button stays for now (owner, item 1.0 below).

## 1. Waiting for the owner

0. **The Stories button (⚡ in the Home pill) stays for now** (owner 2026-12-14). Bluesky has no stories, so its menu is always empty and its feed shows nothing; `FeedItem` still carries the story mode. Revisit later: remove it, or give it real content.
1. **Try a video reply with a real account.** Replies with a video can't be checked in the tests (Bluesky's video service can't be faked).
2. **Desktop layout: the owner's answer on round 3** (`docs/history/design/desktop/round3-home.png`, `round3-profile.png`, 2026-12-18): floating glass panels with the app's own elements. Not built; a big job (same code, the app must not get heavier).
3. **Check the app on the phone after the modernisation and the design rounds of 12-15 → 12-18.** Everything from the modernisation should look and work as before, only lighter and faster. New on 12-15, worth a look on a real phone: the chat header staying in place with the keyboard open (`src/hooks/useKeyboardFrame.ts`, only tested with a fake keyboard in the browser), the thread / carousel pills on top of a post, the social pill, Follow all in a starter pack. Anything odd → section 2.
4. **First APK from GitHub.** Actions → *Android APK* → *Run workflow* (branch `testing`); download `SkyReels-debug-apk`. It has never run yet (Claude can't start GitHub Actions from a cloud session): if it fails, give Claude the error.
(`DOCUMENTATION.md` moved to section 0: rewritten with the 1.0 mockups.)

## 2. Bugs and things that may be wrong

1. **A suspected bug around accounts.** [87] Suspected from the code, not seen — check it first: the notifications panel may stay open over a profile opened from it. (A failed "Add account" login no longer touches the current account since 2026-12-14: the login uses its own session. Switching accounts several times works, owner 2026-12-09.)
2. **Moderation everywhere, like Bluesky (owner 2026-12-09).** [84] Applies in Home, Explore, search (posts and people), comments, profile grids and notifications. Still to check: saved posts and the History in Library, quoted posts inside a post, a labelled profile's header (avatar / banner covered), Followers / Following lists.
3. **During development the app can show old code.** [80] The service worker also runs with `npm run dev`; register it only in production builds (`src/index.tsx`).
4. **An account deactivated or suspended elsewhere while signed in here just shows an empty app.** Signing in to a deactivated account already offers Reactivate (2026-12-19); still missing: noticing it for an account that is already signed in (the session comes back with `active: false` and a `status`). Mockup first.
6. **`npm audit` shows 16 "high" entries, all one cause:** zod 3 inside `@atproto/api` / `@atproto/oauth-client-browser` (a crafted, oversized input could make validation use a lot of memory). Only fixed in zod 4, which atproto doesn't use yet; the app only validates Bluesky's own answers, so low real risk. Update `@atproto/*` when a release moves to zod 4.
7. (done 2026-12-18: the generic picture, `src/utils/defaultAvatar.ts`)
8. **Sign in with Bluesky is hidden in the Android app** (and on `localhost` / a LAN address). Android needs the app to receive the sign-in return (a custom URL scheme or app link, plus native client metadata). The app password works everywhere.
9. **Capacitor 9 when Cloudflare builds with Node 24.** Its command-line tool needs Node 24; Cloudflare uses 22 (`NODE_VERSION=22`). Nothing needs it today. Then also `@types/node` 24.

10. **Very fast taps right after closing a back step.** Seen in a test (2026-12-15): closing the composer's draft question and opening it again within a few milliseconds, then closing it, closed the whole composer (the first close's history step is still on its way). A person can't tap that fast; worth a look in `src/services/backNavigation.ts` some day.
11. **"Video" (and one other feed) stuck on the same posts in one browser only (owner 2026-12-15).** Chrome on the phone, where SkyReels is installed as an app, and its normal tab: every refresh returned exactly the same posts; incognito on the same phone, and desktop, were fine. Clearing Chrome's browsing data didn't help (installed apps keep their data); *Site settings → All sites → SkyReels → Clear & reset* fixed it, so something SkyReels had stored was the cause, but that data is gone and it's unknown which. Stored things that change what feeds get: Settings → Languages (`skyreels_device_settings.contentLanguages`), the saved place (`skyreels_bsky_geolocation`), the stored session (`SKYREELS_SESSIONS`), the saved query cache (IndexedDB). Same day, before the fix: a failed refresh now says why (it didn't show), and requests carry the device/session ids Bluesky's app sends (`src/services/deviceIds.ts`). If it happens again, find which stored value before clearing. A "clear this device's data" option in Settings was proposed (`docs/history/design/settings/clear-device.png`) and rejected by the owner (2026-12-15): don't add it.
12. (done 2026-12-18: the app's fonts are inside it, `public/fonts`; a chosen text-post font is kept on the device)

## 3. Missing features

0. **App icon that icon packs (Icon Pack Studio) and Android themed icons can restyle — later (owner 2026-12-13).** Installed from Chrome it can't be done: Chrome builds the app's icon only from PNGs (background and cloud in one picture) and, so far, ignores the manifest's monochrome icon (owner reinstalled: still the PNG). The native Android app (Capacitor) already has the right icon (vector cloud + monochrome layer, `scripts/make-icons.mjs`). Owner's decision: not now, because changes must show at once (the native app needs a new APK for each change). The APK can now be built on GitHub (Actions → *Android APK*, 2026-12-14).
1. **Mouse wheel / keyboard in the feeds** (optional, computers only). [88] They use the browser's own snap instead of the touch swipe's feel.

## 4. Speed

Measured by `npm run perf` (budgets that fail if it gets heavier; numbers per phase in `docs/history/modernization-1.0.md`).

1. **Long lists (followers, following, search) render every row.** [27] Very long lists could make the phone slow or crash; only the main feed renders a few posts at a time.
2. **The whole app redraws on some changes** (e.g. entering full screen has one heavy frame). [20, 21, 22] The store is split since 2026-12-19 (phase C: posts no longer draw again when a drawer opens or closes); left: group `src/App.tsx`'s many states and memoize the big pages (`ProfileTab`, `SearchTab`).
3. **The Stories mode costs a little even unused:** `FeedItem` sets its progress state on every animation frame while a story plays. Goes away with the Stories decision (1.0).

## 5. Code health (invisible for users, fewer future bugs)

Planned as **round 1.1** in `docs/history/modernization-1.0.md` (owner 2026-12-16: do it when convenient). Done 2026-12-19: phase A (`FeedItem.tsx` split), E (`src/App.tsx` split), B (App's actions and data in `src/store/appContext.tsx`) C (the store in four parts) and D (`"strict": true`).

1. **Stricter types.** [13, 51] `@types/react` and `@types/react-dom` are installed and every error they showed is fixed (2026-12-14). `"strict": true` since 2026-12-19 (37 errors fixed, no change in the app). `src/services/` done 2026-12-19 (about 200 `any` replaced; 2 left on purpose in `backNavigation.ts`). `src/hooks/` and `src/store/` done 2026-12-19 too (left on purpose: `useStableActions` in `appContext.tsx`). Components, utils, `src/types.ts`, `src/constants.tsx` and `src/index.tsx` done 2026-12-19: no `any` left in the app's code except those 2 on purpose. Left (optional): `scripts/tailwind-v3-compat.ts` (build step; PostCSS types would need `postcss` as a direct dependency).
2. **`src/App.tsx` split** (done 2026-12-19: 1,366 → ~640 lines, see CLAUDE.md *Key files*). What is left there is the frame; the ~90 props for `GlobalModals` are gone (5.3, phase B).
3. **Fewer props passed through many layers** — mostly done 2026-12-19 (phase B: `GlobalModals` takes none, `ProfileTab` / `SearchTab` read actions and store values). Left: `isAuthenticated` and the pages' own props. [54, 25]
4. **One way for drawers to close** (some handle Escape themselves, some rely on the parent). [28]

## 6. Tests

1. **More unit tests** for other pure helpers: `src/utils/feedRules.ts`, `src/utils/moderation.ts`, `src/utils/share.ts`, `src/utils/drafts.ts`, `src/utils/resumeState.ts` (Vitest, `tests/unit/*.unit.ts`; mappers, richtext, image size and notification grouping have theirs since 2026-12-14).
2. **Watch for tests that fail only when the machine is busy.** With `PW_WORKERS=3` a test that reads a position, an order or a short phase once can catch it half-way. Five were fixed 2026-12-15 (library notice, profile Followers / Following and Links, share See more, settings scroll): wait for the state (`expect.poll`, a position read twice that agrees, a `MutationObserver` that records short phases) instead of a fixed time. Still a fixed wait: `explore.spec.ts` glow fade.
3. **Test that a failed like / follow / repost undoes itself correctly.** [59]
4. **Test with a real account:** login, like, repost (today only the fake server). [60]
5. **Automatic accessibility check** (axe-core). [61]

## 7. Accessibility (keyboard and screen readers)

1. **Keep keyboard focus inside an open drawer.** [39] Today Tab can move to the page behind it.
2. **"Skip to content" link** so keyboard users don't tab through the header and dock first. [45]

---

## Lessons learned (keep in mind)

- **Reproduce before fixing, and check that a test can fail.** Several "confirmed" bugs and passing tests turned out to be test mistakes. Look at the screenshots, not only pass/fail.
- **Files without a hash in their name must not be served cache-first** by `public/sw.js`: a new version would never reach the phone.
- **A colour font can "load" and still draw nothing**: Chrome doesn't draw OpenType-SVG colour fonts (only COLR/CBDT). `document.fonts.check` says yes anyway: check the pixels.
- **CommentDrawer loads nothing when the post URI contains "mock"** (an old guard; it shows an empty thread, never invented comments) — keep that word out of test data.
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
- **A library's major version can change the look without any error.** lucide 1.x redrew 27 of the app's icons; found by rendering every icon with both versions and by the screenshots. Old drawings kept in `src/components/icons/legacyLucide.ts`.
- **`strict` is on** (2026-12-19): a ref from `useRef<T>(null)` is `RefObject<T | null>`. `lazyOnOpen` drawers keep their props' types since 2026-12-19. An icon picked from data is `Icons[name]` (may be undefined); a thrown error is read through `ErrorLike` (`src/types.ts`); a Bluesky record's extra fields through `RawPostRecord` / `AppBskyFeedPost.Record` casts.
- **Bluesky's CDN serves each photo twice** (`feed_thumbnail` ≤ 1000 px, `feed_fullsize` up to 4000 px, checked live): `src/utils/imageSize.ts` picks the small one only when it looks the same.
- **Bluesky refuses pictures over its limits** (2 MB post images, 1 MB link thumbnails and avatars): `src/utils/fitImage.ts` shrinks them before upload.
- **Fixed waits in tests break when the machine is busy** (e.g. 3 workers): wait for the state with `expect.poll` / `toBeVisible` instead of `waitForTimeout`.
- **`npm run perf`'s saved-cache size needs a running clock** (`runningClock: true`); a frozen clock stops the saver after its first write.
- **Sign in with Bluesky only works on `https://` or `http://127.0.0.1`** (not `localhost` or a LAN address): test it there.
- **Capacitor 9's command-line tool needs Node 24**: keep 8 while Cloudflare builds with Node 22.
- **Read where something is only after it stops moving**: a drawer or list that slides in gives a different position each read; poll until two reads agree (`tests/share.spec.ts` See more).
- **`@atproto/api` checks the server's answers against the lexicon**: a faked reply missing a required field (e.g. `uri` in `getLikes`) throws in the app, so the test fails for a reason unrelated to the screen.
- **After a scripted edit, read the diff**: a text that appears twice in a file can be replaced in the wrong place.

## Recently done
- 2026-12-21: The service worker kept files with a fixed name (`fonts/fonts.css`, icons, manifest) forever: the new flags didn't show until the owner deleted the app's data. Now only `/assets/` (hashed names) come from the kept copy first; the rest from the server first, the copy only offline. `tests/serviceworker.spec.ts` (fails with the old one).
- 2026-12-21: Country flags show again (owner: "no se ven las banderas"). The app's flags font (Noto) was an SVG colour font, which Chrome loads but draws empty; replaced by Twemoji's flags (COLR, every browser; also England, Scotland, Wales; MIT + CC-BY 4.0, credited in `public/fonts/fonts.css`). New test draws three flags and checks they have colour (it fails with the old font).
- 2026-12-20: `main` = `testing` (owner: "pasá todo lo que está en testing a main"; a fast-forward to `fc3c210`, the whole branch as it is — the list of what `main` would leave out, `docs/plans/main-branch.md`, was not applied). Work goes on in `testing`. The "Android APK" workflow now shows in GitHub → Actions (it has to be on `main`).
- 2026-12-20: Emoji drawer: the whole Unicode list up to 15.1 (1,898; ~320 were missing: people at work, gestures, clocks, shoes…). Links drawer: profile links green, the automatic rows on one line (34 px), a thin top like Share, stretches by dragging up anywhere once the list is at its end.
- 2026-12-20: Comments with the keyboard up: the app shrinks to the visible part, the drawer fills it and the reply bar sits right on the keys (no page scroll, only the comments scroll). GIF picker: a 10 px space between the categories and the GIFs. The categories as white round icons (option A, `docs/history/design/gif-picker/options-1.png`).
- 2026-12-20: Edit Profile design A (compact, owner): the photo can be changed (choose / take / remove, then move and scale in a circle; uploaded on Save as a square JPEG ≤ 1000 px, ≤ 1 MB), labels inside the boxes, the description grows with its text, smaller rows; the drawer is as tall as what it holds. 3 new tests.
- 2026-12-20: Edit Profile with the keyboard up: the app shrinks to the visible part, the drawer fits above the keys and the field being typed stays in sight (no page scroll).
- 2026-12-20: Bluesky **profile links** (`@atproto/api` 0.34.2, run `npm install`): chips under the bio on the profile and card (payment pages green, long press shows the address); the Links drawer lists them first ("Profile links"), then "From the description" (no pin any more), then "From recent posts"; Edit Profile adds up to 10 links with an optional title, drag to reorder, edit and remove, saved as Bluesky link records (the description untouched). Links added from SkyReels show a generic icon (Bluesky's app uploads site icons). Spec `profile.md`, 4 new tests.
- 2026-12-20: a post's "Quoting @x" / "Reposted by @x" / "@x reposted" show the whole handle (cut with … only if it doesn't fit); the quoted post viewer puts a carousel's / thread's pill inside the header; text posts: leaving full screen no longer leaves the words smaller and off-centre, and they no longer flicker during the animation (post-sized words frame); Settings: Edit Profile is the first row of Account & Security.
- 2026-12-20: side menu "People" (under Trends, opens Explore on People); back from a page's tab returns to its first tab (Search, Messages inboxes, profile tabs), then the page before; Settings: Demo Messages and its whole system removed (`demoChat.ts`), swipe-tutorial reset and the duplicate Show Adult Content removed (it stays in Content Filters), Notifications start with "In-app Notifications" (a page with every kind + a switch that turns them all on/off, push untouched), "Text Posts Style" with shorter names and a new Line Spacing (Tight/Normal/Relaxed/Loose). Specs, tests, mockups and 4 screenshots updated.
- 2026-12-19: real types in components, utils, `src/types.ts`, `src/constants.tsx`, `src/index.tsx` (TASKS 5.1): about 235 `any` replaced (feeds are `Feed` / `FeedCard`, lists `LibraryList`, icons `IconType` / `IconName`, errors `ErrorLike`, posts' raw data Bluesky's `PostView`). Only types changed: the app works the same.
- 2026-12-19: real types in `src/hooks/` and `src/store/` (TASKS 5.1): a feed is `Feed` (`src/types.ts`), the app's settings `AppSettings`, the back-history states take their type from their value; about 60 `any` fewer. Only types changed.
- 2026-12-19: real types in `src/services/` (TASKS 5.1): about 200 `any` replaced by Bluesky's own types or short local ones (what a post, profile, thread, notification or stored account holds). Only types changed: the app works the same.
- 2026-12-19: strict TypeScript (round 1.1 phase D, TASKS 5.1): `"strict": true` in `tsconfig.json`; the 37 errors it showed are fixed (ref types, typed callback parameters, values that can be empty). Only types changed: the app works exactly the same.
- 2026-12-19: big files split (no change): `ProfileTab.tsx` 1,271 → 768 lines (`src/components/profile/`, `src/hooks/useProfilePosts.ts`), `SearchTab.tsx` 1,328 → ~1,070 (`src/components/search/`, `src/hooks/useNetworkPulse.ts`), `EmojiDrawer.tsx` 2,163 → 218 (its data in `src/components/drawers/emojiData.ts`). Left as they are on purpose (owner 2026-12-19): `CreatePostModal.tsx` (the composer) and, for now, `CommentDrawer.tsx`.
- 2026-12-19: consistent prop names (TASKS 5.5): every callback prop is `onX` (no more `handleX` / `setX` / `doX` props: `HomeFeedSelector`, `MainHeader`, `PostActions`, `ManageFeedsDrawer`, Settings pages), one name per meaning (`onUserClick`, `onTagClick`, `onHandleClick`, `isOpen`); the dock and its buttons read the store instead of 9 props, and lost 9 they never used. No visible change.
- 2026-12-19: smaller store (round 1.1 phase C): `useAppStore` is four contexts (setters, drawers / menus, playback, settings and accounts); posts, drawers and pages read only their part, so opening a drawer no longer makes every post on screen draw again. No visible change.
- 2026-12-19: fewer hand-passed props (round 1.1 phase B): App's actions (open a profile, a tag, a post, a menu…) and data (saved feeds, the feed / list being looked at, the Followers drawer) are in `src/store/appContext.tsx`; `GlobalModals` takes no props (was ~90) and `ProfileTab` / `SearchTab` lost 30 props (some were never used). No visible change.
- 2026-12-19: `FeedItem.tsx` split (round 1.1 phase A): 1,066 lines, many of them hundreds of characters long → ~650 readable lines + its parts in `src/components/feed/` and five hooks (see `docs/specs/feed.md`). Full suite 495 passed, every screenshot identical, perf within budget.
- 2026-12-19: full suite (3 workers, 13.5 min): 495 passed, 2 skipped. `src/App.tsx` split from 1,366 to ~640 lines (round 1.1 phase E: the Home feed, back history, Escape, sideways swipes, dock taps, post openers, bookmarks, Followers drawer, settings, each in its own file); every screenshot identical, `npm run perf` within budget. The 5 desktop screenshots of the ⋯ pill (12-18) and the account rows in Settings were updated after review.
- 2026-12-19: Settings has every account option in the app (handle with own domain, email, password, app passwords, deactivate, delete, chat data, Hide From Algorithmic Feeds); what the way of signing in doesn't allow is grey with an arrow that opens bsky.app (`src/services/accountAccess.ts`); sign-in asks for the emailed code (2FA) and offers Reactivate for a deactivated account.
- 2026-12-19: profiles say when an account is deactivated, suspended, blocked (either way) or muted, with Unblock / Unmute right there (`src/components/profile/ProfileStatus.tsx`); the app's fonts are inside it, and the chosen text-post font is kept for offline use (only that one); the same generic picture for every profile without a photo.
- 2026-12-18: profile card opens complete (the author is read after 1.5 s on a post; the card waits up to 0.9 s for an unknown one); feed details show the creator at once; Feeds tab topics grid closes from anywhere and really slides away; "Explore more feeds" opens Discover's Feeds tab; text posts are the paper card everywhere (Library, History, Search); the ⋯ button in a small glass pill; desktop mockups rounds 1–3.
- 2026-12-18: done earlier and found still listed here: the app online on Cloudflare (was 1.2), ALT when creating a post (was 3.1), muted words' expiry and "exclude people I follow" (was 3.2).
- 2026-12-17: accounts: everything stored on the device and the saved cache are per account, the page reloads when the account changes; Accounts drawer in the side menu; the app reloads itself after a new version is published; text posts: sober colours, the same bottom shade and white counts as every post; videos play by themselves; thread photos no longer blink; lighter pull to refresh; notifications panel closes with a shorter swipe; profile Replies with no text show their media.
- 2026-12-16: a smaller saved cache (per-post data no longer saved); Following first in My Feeds; feed pill dropdown as wide as its names.
- 2026-12-15: full suite (3 workers, 11.7 min): 415 passed, 2 skipped, 1 failed: a replies test whose helper found the thread post's new sliding layer instead of the comments drawer's strip (test selector fixed, also in notifications.spec; not an app bug).
- 2026-12-15: text posts: no more profile glow; Settings → Text Posts → Background (7 dark + 7 light colours), the words black or white by contrast.
- 2026-12-15: the text post options together in Settings → Text Posts (style, size and alignment always open; the font a row); Settings reopens there after a change until you go back.
- 2026-12-15: text posts: Text Post Font (a page with only the style's kind of fonts: 12 sans, 11 serif, 8 mono, each shown in itself; kept per style) and Text Post Size (Fill, Large, Medium, Small).
- 2026-12-15: text-only posts in three styles chosen in Settings (Text Post Style: Sans = Inter on the author's profile glow, Serif = Newsreader with a big quote mark on graphite, Mono = JetBrains Mono on graphite; Text Post Alignment: left, centred, right, justified); the words are as big as fit and no longer repeated under the author (`src/components/feed/TextPostCard.tsx`, `tests/textposts.spec.ts`).
- 2026-12-15: New post: a first screen (upload video or photos, record video, take picture, Skip to text) before the composer, which is unchanged; a video shows its length, red over 3 minutes.
- 2026-12-15: the five tests that failed only under load fixed (they wait for the state now); `knip` clean again (an unused icon alias and two settings written as copies of others).
- 2026-12-15: full suite (3 workers, 11.9 min): 398 passed, 2 skipped, 1 timing failure (the notice test above, passes alone).
- 2026-12-15 (round 4): profile grid shows a thread's post count bottom right (carousel stays top right); open carousel pill D1 (dots, number in the active one); back into a thread post starts on its last photo; starter pack drawer scrolls under a fixed header and Follow all asks first (F1); pinned links amber (C1); name before the handle in Replies; darker profile bar; empty chat centred; chat header stays with the keyboard (browser); social pill loads ahead; up to 25 suggested starter packs.
- 2026-12-15: social pill instead of "Original Sound": liked by people I follow → followed by people I follow → the author's followers; a tap opens the people (new "Liked by people you follow" drawer).
- 2026-12-15: threads as a carousel (same author only; dots-only pill; swipe changes the post and its counts; comments at that post's level). Fixed a flaky Feeds island test (Playwright's scroll-into-view hit the sticky header).
- 2026-12-15: Explore People section (X1): suggested accounts + starter packs, Follow all in a starter pack.
- 2026-12-15: empty profile tabs E3 without the glow (glass card: icon, 18 px white title, one short grey line; first name on someone else's profile; no Discover button).

- 2026-12-15: Owner's picks from `docs/history/design/round-12-15/` built: chat M3 (both people's glows from corners, my bubbles in my colour, theirs solid dark grey with a ring in their colour), profile glow fixed at 420 px into the grid, Replies tab in the comments drawer's layout (R1), carousel counter pill always centred (K2 under Home's header, K2b inside the viewers' header), Links drawer with the description's pinned first (L1).

- 2026-12-15: Following feed orders fixed (Time newest first, each page sorted on its own); notifications' text a little smaller; the full profile's Message button connected, and a notice when someone doesn't accept messages.

- 2026-12-14: `CLAUDE.md` stale lines fixed (`@atproto/api` 0.34 and the `Agent`, Node 22+, test list and times, `src/constants.tsx`, `src/types.ts`, `EMOJI_TAGS`).
- 2026-12-14: **Modernisation plan for 1.0, phases 0–8** (`docs/history/modernization-1.0.md`): weight measurement with budgets (`npm run perf`); same-major updates and audit fixes; lighter start (icons by name, hls.js and closed drawers on demand, vendor files); Tailwind 4 compiled in the build (no CDN), keeping v3's look; less memory (the photo copy that fits the screen, lists saved with their first page, neighbour videos buffer less); `@atproto/api` 0.34 with one `Agent`, Sign in with Bluesky (option C, the butterfly), pictures fitted to Bluesky's limits, waiting for rate-limit resets; Vite 8, TypeScript 7, React types, lucide 1.x (old drawings kept); APK workflow on GitHub; unused code and sample data ("Sky Walker") removed, `knip`; `src/App.tsx` split started; unit tests (Vitest); full suite in ~12 min with `PW_WORKERS=3`. Done from the old list: Tailwind out of the CDN (5.1), React types (5.2, errors fixed), main file under 500 kB (4.3), speed measured automatically (4.4), unit tests for mappers / richtext (6.1), faster suite (6.2).
- 2026-12-14: Profile round 10 (paper text tiles, rounded spaced grid, glow from the photo and first posts, handle pill in the top bar); the feeds dropdown grows with pinned feeds; notices pop in and out.
- 2026-12-13: Profile rounds 6–9 (glow header as an aura, dark glass numbers, floating bottom tabs, Reposts tab, card → profile transition); profile menu (lists / starter packs really work, search their posts, mute / block show the real state); post menu mute / block clear the screen; text notices like desktop notifications; GIFs from KLIPY (also in comments); composer header pills; volume up unmutes; full screen photo fixes; My Feeds pins / order stored on Bluesky; Bluesky's own feeds asked like Bluesky's app; Android themed / monochrome app icon.
- 2026-12-12 → 12-11: Notifications redesign (one row per post, a layout per kind, details drawer by kind, filters at the bottom, time titles, endless loading, deleted posts explained); the post viewer's back arrow.
- 2026-12-10: Composer redesign (drafts, threads, ALT, crop, GIFs, labels, language, who can interact); pull to refresh round 2 everywhere; search results round 7; full width on phones wider than 448 px; Cloudflare hosting config.
- 2026-12-09: Search redesign (history, suggestions, results, filters, grid / list); glass header on Feeds / Trends / Search; no "+" in chats until Bluesky messages can carry media; adding an account shows only the login and an X; moderation in profile grids, notifications and people search. Dropped: Library round 2 (owner: no more changes needed), Stories (they don't exist in Bluesky).
- 2026-12-09: Profile tabs Videos and Starter packs; 25 px profile margins; feed feedback ("seen", likes, more/less) so feeds keep sending new posts; CLAUDE.md split into `docs/specs/`; this list cleaned (old one in `docs/history/tasks-archive.md`).
