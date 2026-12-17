import { test, expect } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Owner 2026-12-17: "Something went wrong — Failed to fetch dynamically imported module …/ProfileTab-….js". A new
// version had been published while the app was open: the open page asked for a part of the old version, which is
// no longer on the server (Cloudflare answers with the app's page instead). The page now reloads once by itself and
// gets the new version (utils/newVersion.ts); the error screen only shows if it fails again right away.

test('a part of the app that is gone after an update: the page reloads by itself, no error screen', async ({ page }) => {
  await mockBluesky(page);
  let served = 0;
  // The first time, the server gives the app's page in place of the Profile file, as after an update.
  await page.route(/\/assets\/ProfileTab-[^/]+\.js$/, (route) => {
    served++;
    if (served === 1) return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' });
    return route.fallback();
  });
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect.poll(() => loads).toBeGreaterThanOrEqual(2);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await page.waitForTimeout(1000);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await expect(page.locator('[data-profile-tabs]').first()).toBeAttached();
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
});

test('if it is still missing after that reload, the error screen offers to reload (never a reload loop)', async ({ page }) => {
  await mockBluesky(page);
  await page.route(/\/assets\/ProfileTab-[^/]+\.js$/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' }));
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.goto('/');
  await expect(page.getByText('Something went wrong')).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Reload app' })).toBeVisible();
  const settled = loads;
  await page.waitForTimeout(2000);
  expect(loads).toBe(settled);
  expect(loads).toBeLessThanOrEqual(2);
});
