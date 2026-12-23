# What `main` keeps, and what stays only in `testing`

> **Current rule (owner, 2026-12-23): `main` = `testing` minus some files and folders. No code is changed for `main`.**
> The owner updates `main` from `testing` regularly and wants it that simple. One command does it, and holds the list:
> `bash scripts/update-main.sh` (shows what it would do), `… --push` (does it). To keep something else out of `main`,
> add it to the list there, after checking that nothing that stays needs it or links to it.
> So the `husky` lines of `package.json`, `.gitignore` and the names of old mockups in comments
> **stay as they are in `main`**. (Demo Messages was removed from `testing` itself on 2026-12-20.)
> Everything below is the earlier plan (2026-12-19), kept as a record; it is no longer followed.

Owner's decisions, 2026-12-19. `testing` keeps everything (it is the working branch, private). When version 1.0 moves
to `main`, the items below are **deleted in `main` only**. This file is itself deleted there (it lives in
`docs/plans/`).

## Deleted in `main` (kept in `testing`)

```
SkyReels/
├── CLAUDE.md ................ guide for Claude (rules, commands, architecture notes)
├── TASKS.md ................. pending work and lessons learned
├── .claude/ ................. Claude's launch settings (dev server, preview)
├── .husky/ .................. git hook: type check + unit tests before each commit
├── src/services/
│   └── demoChat.ts .......... demo conversations (Settings → Advanced); not real data
└── docs/
    ├── plans/ ............... plans (this file included)
    ├── history/ ............. done tasks, old session notes, finished plans
    └── design/ .............. mockups and the scripts that draw them (see *Mockups* below)
```

**Kept in `main` too** (owner 2026-12-19): `docs/specs/` (what another person or AI reads to keep the app consistent)
and **`tests/`** (the automatic checks that every behaviour in the specs still works: specs, fake Bluesky, unit tests,
fixtures, screenshots and their three configs). Both stay where they are, as two separate folders
(owner 2026-12-19); each spec's *Behaviour checklist* names the tests that check it.

## What else changes in `main` (not just deleting files)

Deleting the files is not enough: these places use or point at them and must be changed in the same step, or the
build, `npm install`, the tests or the documentation break. Everything marked *(done in testing)* was already fixed
in `testing` on 2026-12-19, so `main` needs nothing more for it.

**1. Demo Messages (`src/services/demoChat.ts`)** — the only deletion that changes the app's code:
- `src/services/chat.ts`: every chat action asks `isDemoId` first; it calls Bluesky directly instead.
- `src/components/messages/ActivityTab.tsx` and `ChatView.tsx`: their `isDemoId` checks go.
- `src/utils/deviceSettings.ts`: the `demoMessages` setting goes; `src/components/settings/SettingsDrawer.tsx`: its
  row in Settings → Advanced goes.
- `src/App.tsx` + `src/hooks/useQueries.ts`: `useUnreadChatsQuery(…, withDemo)` and `countUnreadChats(withDemo)` lose
  their demo argument (the dock's red dot).
- `tests/messages.spec.ts`: the two Demo Messages tests go (and their lines in `docs/specs/messages.md`'s checklist).
- `DOCUMENTATION.md`: the `demoChat.ts` row; "Demo conversations are answered locally" in the `chat.ts` row (§7);
  "demo messages" in the `deviceSettings.ts` row (§10); "Demo Messages is an explicit, labelled setting" (§19).
- `docs/specs/messages.md`: the *Demo conversations* section; `docs/specs/README.md`: "The one exception, Demo
  Messages, is an explicit setting".
- Then: type check, unit tests, the Messages and Settings tests, and a look at Messages and Settings → Advanced.

**2. The git hook (`.husky/`)**:
- `package.json`: the `prepare` script (`husky`) and the `husky` devDependency go; `npm install` rewrites
  `package-lock.json` (never edited by hand). The test scripts and their devDependencies (`@playwright/test`,
  `vitest`, `sharp`) **stay**, because `tests/` stays.

**3. `.gitignore`**: the old lines `test-results` and `playwright-report` and the Claude lines go;
`tests/results` and `tests/report` stay.

**4. `README.md`**: the marked block at the end (`<!-- Development branch only (removed in main): -->` and the note
under it, which points to `CLAUDE.md` and `TASKS.md`).

**5. Knowledge that lives only in files `main` deletes** — move it before deleting, or it is lost:
- `CLAUDE.md`: how to run the tests (commands, `PW_WORKERS`, screenshots only for Linux, never re-approving a
  screenshot without reviewing it), development tips (the service worker in development, Vite reloading on a phone)
  → `DOCUMENTATION.md` (a *Development* section). The pull-to-refresh description *(done in testing: copied into
  `docs/specs/navigation.md`)*.
- `TASKS.md` → *Lessons learned*: the technical lessons (scroll-snap speed, long press, z-index, `safeHref`, feed
  position, IntersectionObserver, image limits, tests that wait for a state, …) → `DOCUMENTATION.md`.
  Pending work and history stay out of `main`.

**6. References to deleted files inside kept files**:
- To `CLAUDE.md`, `TASKS.md`, `docs/plans/`, `docs/history/` in code comments, tests and specs *(done in testing)*.
- To `docs/history/design/…` (about 180 mentions: code comments in ~55 files under `src/`, `scripts/make-icons.mjs`, tests and
  every spec): they name the mockup a decision came from. They depend on the *Mockups* decision below: if `main`
  keeps the new final mockups, the mentions are updated to them; if not, they become plain text (the design's name
  and date, no path).

**7. Cloudflare**: it builds `testing` today; `main` needs its own build set up (same `wrangler.jsonc`).

## Mockups (owner 2026-12-19)

- **The design rounds** (233 pictures and their 103 drawing scripts `.cjs`) moved to `docs/history/design/` (done
  2026-12-19); the scripts are **kept** (in `testing`): they redraw the rounds, for the app's consistency in later work
  and in possible forks.
- **The final design of 1.0** is redrawn by hand in `docs/design/` (done 2026-12-19, owner: "redibujarlas a mano"):
  one sheet per area (feed, composer, explore-feeds, profile, messages, drawers, settings, navigation), a shared kit
  (`docs/design/kit.cjs`) and a `final.cjs` per area; invented content, only in the drawings (`docs/design/README.md`).
  Whether `docs/design/` goes to `main` is still open (point 6 above).

## Already done in `testing` (2026-12-19)

- Deleted: `.env.example` (no variable is needed; optional ones are described in `src/services/env.ts`), `metadata.json`
  (AI Studio leftover), `scripts/convert-icons.js` and `scripts/patch_tags.mjs` (one-shot scripts, already used),
  `lint-staged` (no longer used), the unused Gemini key in `src/services/env.ts`.
- Everything for testing moved into `tests/`: `playwright.config.ts`, `vitest.config.ts`, `knip.json`; Playwright's
  output now goes to `tests/results` and `tests/report` (not committed).
- The app's code moved into `src/`, and `src/components/` into folders by part of the app (owner's approval,
  2026-12-19; layout in `CLAUDE.md`, *Folder layout*). The built app is the same, byte for byte in size.
- The Android template tests (`android/app/src/test/…/ExampleUnitTest.java`,
  `android/app/src/androidTest/…/ExampleInstrumentedTest.java`, Capacitor's examples that tested nothing of the app)
  and their test dependencies in `android/app/build.gradle` deleted (owner, 2026-12-19).
- `docs/plans/modernization-1.0.md` moved to `docs/history/` (the plan is finished; owner, 2026-12-19).

**Added 2026-12-23:** `docs/demo/` (how the demo video is made) uses `tests/mockBluesky.ts`: it stays on `testing` only.
