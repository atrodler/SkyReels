# What `main` keeps, and what stays only in `testing`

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
├── tests/ ................... everything for testing, in one folder:
│   ├── playwright.config.ts   screen tests' setup
│   ├── vitest.config.ts       unit tests' setup
│   ├── knip.json              unused code finder's setup
│   ├── mockBluesky.ts         the fake Bluesky the tests talk to
│   ├── *.spec.ts              screen and behaviour tests
│   ├── unit/                  unit tests
│   ├── fixtures/              test videos
│   └── __screenshots__/       approved screenshots
└── docs/
    ├── plans/ ............... plans (this file included)
    ├── history/ ............. done tasks, old session notes
    └── design/ .............. design rounds and mockups
```

`docs/specs/` **stays in `main`**: it is what another person or AI reads to keep the app consistent.

## What else changes in `main` when those are deleted

Deleting the files is not enough: these places point at them and must be changed in the same step, or the build,
`npm install` or the app breaks.

- **`src/services/demoChat.ts`** is used by `src/services/chat.ts` (every chat action asks `isDemoId` first),
  `src/components/messages/ActivityTab.tsx` and `src/components/messages/ChatView.tsx` (`isDemoId`), and the setting in
  `src/utils/deviceSettings.ts` (`demoMessages`) shown in Settings → Advanced. In `main`: chat actions call Bluesky
  directly, the setting and its row go, and nothing else in the chat changes.
- **`package.json`**: remove the scripts `test`, `test:unit`, `test:ui`, `test:ui:update`, `perf`, `knip` and
  `prepare` (husky); remove the devDependencies used only for testing: `@playwright/test`, `vitest`, `husky`,
  `sharp` (only `tests/perf.spec.ts` and `scripts/make-icons.mjs` use it; keep it if the icon script stays).
  Then `npm install` to rewrite `package-lock.json`.
- **`.gitignore`**: the lines for `tests/results`, `tests/report`, `test-results`, `playwright-report`, and the Claude
  lines, can go.
- **`README.md` / `DOCUMENTATION.md`**: the `main` versions don't mention tests, `CLAUDE.md`, `TASKS.md` or the
  design rounds.
- **`docs/specs/`**: links to `docs/design/`, `docs/plans/` or `tests/` become plain text (or are removed).
- **Cloudflare**: it builds `testing` today; `main` needs its own build set up (same `wrangler.jsonc`).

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
