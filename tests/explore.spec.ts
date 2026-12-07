import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Explore (design V3, docs/design/explore/options-3.png): photos and videos mixed
// from community feeds per topic (services/exploreTopics.ts), a topic bar over the
// content above the dock, each tile saying which feed it came from.

const NATURE_FEED = 'at://did:plc:cngpbn4gngkf7oenuzysanng/app.bsky.feed.generator/aaaeu3w7ci7aw';
const ART_FEED = 'at://did:plc:2gx2noukxzwmj6dkxbmh3qt5/app.bsky.feed.generator/aaahcxau33dt4';

const feedsAsked = (page: Page) => {
  const uris: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('app.bsky.feed.getFeed?')) uris.push(new URL(r.url()).searchParams.get('feed') ?? '');
  });
  return uris;
};
const openExplore = async (page: Page, options = {}) => {
  await mockBluesky(page, options);
  const asked = feedsAsked(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(page.locator('[data-explore-grid] [role="button"]').first()).toBeVisible();
  return asked;
};
const bar = (page: Page) => page.getByRole('tablist', { name: 'Explore topics' });

test('Mix reads feeds from every topic; a topic reads only its own; the choice is remembered', async ({ page }) => {
  const asked = await openExplore(page, { runningClock: true });
  await expect(bar(page).getByRole('tab', { name: 'Mix' })).toHaveAttribute('aria-selected', 'true');
  expect(asked).toContain(NATURE_FEED);
  expect(asked).toContain(ART_FEED);
  expect(asked.some((u) => u.endsWith('/whats-hot'))).toBe(false);
  // Each tile says where it came from.
  await expect(page.locator('[data-explore-source]').first()).toBeVisible();

  asked.length = 0;
  await bar(page).getByRole('tab', { name: 'Art' }).click();
  await expect(bar(page).getByRole('tab', { name: 'Art' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked).toContain(ART_FEED);
  expect(asked).not.toContain(NATURE_FEED);

  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(bar(page).getByRole('tab', { name: 'Art' })).toHaveAttribute('aria-selected', 'true');
});

test('the topics sheet chooses which topics show; back closes it', async ({ page }) => {
  await openExplore(page);
  await bar(page).getByRole('button', { name: 'Choose topics' }).click();
  const sheet = page.getByRole('dialog', { name: 'Explore topics' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('checkbox', { name: /Food/ }).click();
  await expect(sheet.getByRole('checkbox', { name: /Food/ })).toHaveAttribute('aria-checked', 'false');
  await expect(bar(page).getByRole('tab', { name: 'Food' })).toHaveCount(0);
  await page.evaluate(() => { history.back(); });
  await expect(sheet).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test("a tile's feed label opens that feed's details", async ({ page }) => {
  await openExplore(page);
  await page.locator('[data-explore-source]').nth(2).click();
  await expect(page.getByText('Mock Photos').first()).toBeVisible();
});

test('posts the account would hide or cover are left out of Explore', async ({ page }) => {
  await openExplore(page, { postLabels: { portrait: ['!warn'] } });
  await expect(page.locator('[data-explore-grid] [aria-label^="A landscape photo"]').first()).toBeVisible();
  await expect(page.locator('[data-explore-grid] [aria-label^="A portrait photo"]')).toHaveCount(0);
});
