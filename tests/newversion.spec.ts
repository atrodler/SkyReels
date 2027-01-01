import { test, expect, type Page } from '@playwright/test';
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

// Owner 2027-01-01: the first click on a photo's magnifier sometimes left everything black, with no way back. Its code came
// with that click; with the connection lost just then the page reloaded into nothing.
test.describe('the connection is lost for a moment (big screens)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  const magnifier = (page: Page) => page.locator('[data-zoom-button]').first();

  test('what a click opens is already there: the magnifier works with no connection', async ({ page, context }) => {
    await mockBluesky(page);
    const came = page.waitForResponse(/\/assets\/PhotoZoom-[^/]+\.js$/);
    await page.goto('/');
    await expect(magnifier(page)).toBeAttached();
    await came;
    await page.waitForTimeout(500);
    await context.setOffline(true);
    await magnifier(page).click({ force: true });
    await expect(page.locator('[data-photo-zoom]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-photo-zoom]')).toHaveCount(0);
    await context.setOffline(false);
  });

  test('a part that can’t come yet: the page stays, never reloads, and the part opens when the connection is back', async ({ page }) => {
    await mockBluesky(page);
    let lost = true, loads = 0;
    page.on('load', () => { loads++; });
    await page.route(/\/assets\/PhotoZoom-[^/]+\.js$/, (route) => lost ? route.abort() : route.fallback());
    await page.route((url) => url.pathname === '/', (route) => lost && route.request().method() === 'HEAD' ? route.abort() : route.fallback());
    await page.goto('/');
    await expect(magnifier(page)).toBeAttached();
    await page.waitForTimeout(500);
    await magnifier(page).click({ force: true });
    await page.waitForTimeout(2500);
    await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
    await expect(page.locator('[data-photo-zoom]')).toHaveCount(0);
    lost = false;
    await expect(page.locator('[data-photo-zoom]')).toBeVisible({ timeout: 8000 });
    expect(loads).toBe(1);
  });
});
