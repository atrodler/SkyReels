import { test, expect } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Phones reload a page that sat in the background: the app must come back to the same post.
test('after a reload the feed comes back to the same post', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');

  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await feed.evaluate((el) => el.scrollTo({ top: 2 * el.clientHeight }));
  await expect(page.getByText('A gallery with three images.').first()).toBeInViewport();
  await page.waitForTimeout(1500); // let the cache be saved on the device

  await page.reload();
  await expect(page.getByText('A gallery with three images.').first()).toBeInViewport();
  await expect(page.getByText('A portrait photo with a caption').first()).not.toBeInViewport();
});

test('a new tab starts at the top of the feed', async ({ page, context }) => {
  await mockBluesky(page, { runningClock: true });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await feed.evaluate((el) => el.scrollTo({ top: 2 * el.clientHeight }));
  await expect(page.getByText('A gallery with three images.').first()).toBeInViewport();
  await page.waitForTimeout(1500);

  const other = await context.newPage();
  await mockBluesky(other, { runningClock: true });
  await other.goto('/');
  await expect(other.getByText('A portrait photo with a caption').first()).toBeInViewport();
});
