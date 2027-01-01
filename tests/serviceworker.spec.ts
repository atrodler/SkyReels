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

// Owner 2027-01-01: reloaded with no connection, the kept page asked for parts that weren't kept: all black for good.
test('reloaded with no connection and without its parts kept: it says so, and comes back by itself', async ({ page, context }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.evaluate(async () => { for (const name of await caches.keys()) { const cache = await caches.open(name); for (const r of await cache.keys()) if (r.url.includes('/assets/')) await cache.delete(r); } });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("You're offline")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  // Seen once with the service worker, everything it needs is kept: it opens with no connection.
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#root > *').first()).toBeAttached();
  await expect(page.getByText("You're offline")).toHaveCount(0);
  await context.setOffline(false);
});
