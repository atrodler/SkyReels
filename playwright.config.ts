import { defineConfig } from '@playwright/test';

// Uses the Chrome already installed on this machine (no browser download) and
// its own port, so it never collides with `npm run dev` on 3000.
const PORT = 4317;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  fullyParallel: false,
  // One browser at a time: parallel runs time out on low-end machines.
  workers: 1,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 60 },
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: 'chrome',
    // Chrome otherwise switches text smoothing between runs on blurred layers.
    launchOptions: { args: ['--disable-lcd-text', '--font-render-hinting=none'] },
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
