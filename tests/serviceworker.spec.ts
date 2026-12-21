import { test, expect } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Owner 2026-12-21: after an update the country flags still didn't show until the app's data was deleted. The
// service worker kept the old fonts.css (a file whose name never changes) and never asked the server again.
test.use({ serviceWorkers: 'allow' });

test('a file whose name stays the same (fonts.css) comes new from the server after an update; offline the kept one is used', async ({ page, context }) => {
  await mockBluesky(page);
  let version = 'old';
  await context.route(/\/fonts\/fonts\.css$/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: `/* ${version} */` }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the service worker answers this page's requests
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const css = () => page.evaluate(() => fetch('/fonts/fonts.css').then((r) => r.text()));
  expect(await css()).toContain('old');
  version = 'new';
  expect(await css()).toContain('new');
  // Offline: the copy it kept.
  await context.setOffline(true);
  expect(await css()).toContain('new');
  await context.setOffline(false);
});
