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

// This file lives in tests/ with the rest of the testing setup (2026-12-19): paths are relative to tests/.
export default defineConfig({
  testDir: '.',
  outputDir: './results',
  // Screenshots are kept for Linux only (see tests/visual.spec.ts).
  snapshotPathTemplate: '{testDir}/__screenshots__/linux/{projectName}/{arg}{ext}',
  fullyParallel: false,
  // One browser at a time by default: parallel runs time out on low-end machines (the owner's PC).
  // Cloud sessions can run several: PW_WORKERS=3 npm run test:ui.
  workers: Number(process.env.PW_WORKERS) || 1,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: './report' }]],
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
    { name: 'mobile', testIgnore: /(perf|speed)\.spec/, use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    // How heavy the app is (`npm run perf`); not part of the normal suite.
    { name: 'perf', testMatch: /(perf|speed)\.spec/, use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    // Session logic doesn't depend on the screen size: mobile is enough for it.
    { name: 'desktop', testMatch: /visual/, use: { viewport: { width: 1280, height: 800 } } },
    // Chrome on Android: back is answered by a CloseWatcher, not history entries
    // (services/backNavigation.ts), so the back tests run there too.
    {
      name: 'android', testMatch: /(back|notifications|address)\.spec/,
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' },
    },
  ],
  // Tests the production build: that is what users get.
  webServer: {
    // PROFILE=1 (speed.spec.ts): readable function names.
    command: `npm run build${process.env.PROFILE ? ' -- --minify false' : ''} && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    // The app's folder (one up from tests/).
    cwd: '..',
    // As the APK is built (only the Android app reads it).
    env: { VITE_APP_HOST: 'app.skyreels-mock.com' },
  },
});
