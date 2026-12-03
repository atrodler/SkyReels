import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Own port, so it never collides with `npm run dev` on 3000.
const PORT = 4317;

// Which browser runs the tests:
// - Windows/macOS (the owner's PC): the Chrome already installed there, no download.
// - Linux (cloud sessions): Chromium. Cloud containers ship one at this path,
//   which may be a different build than the one this Playwright version
//   expects; elsewhere Playwright's own Chromium is used (`npx playwright install chromium`).
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const browser =
  process.platform === 'linux'
    ? existsSync(CLOUD_CHROMIUM) ? { executablePath: CLOUD_CHROMIUM } : {}
    : { channel: 'chrome' };

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  // One set per OS: fonts render differently on Windows and Linux.
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{projectName}/{arg}{ext}',
  fullyParallel: false,
  // One browser at a time: parallel runs time out on low-end machines.
  workers: 1,
  // Linux only: the "Following" label in the feed header is sometimes drawn
  // ~0.5 px apart depending on what the browser drew in earlier tests (same
  // layout, measured), failing feed screenshots at random. A failed test runs
  // once more in a fresh browser; a real UI change still fails both times, and
  // a pass on retry is reported as "flaky", not hidden.
  retries: process.platform === 'linux' ? 1 : 0,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 60 },
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...('channel' in browser ? { channel: browser.channel } : {}),
    // Chrome otherwise switches text smoothing between runs on blurred layers.
    launchOptions: {
      args: ['--disable-lcd-text', '--font-render-hinting=none'],
      ...('executablePath' in browser ? { executablePath: browser.executablePath } : {}),
    },
    // A cached service worker response would hide the change under test.
    serviceWorkers: 'block',
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'off',
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    // Session logic doesn't depend on the screen size: mobile is enough for it.
    { name: 'desktop', testMatch: /visual/, use: { viewport: { width: 1280, height: 800 } } },
  ],
  // Tests the production build: that is what users get.
  webServer: {
    command: `npm run build && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
