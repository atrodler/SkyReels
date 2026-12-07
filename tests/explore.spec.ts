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

const MOVIES_FEED = 'at://did:plc:2hwwem55ce6djnk6bn62cstr/app.bsky.feed.generator/aaaotdzmoni2q';
const openSheet = async (page: Page) => {
  await bar(page).getByRole('button', { name: 'Choose topics' }).click();
  const sheet = page.getByRole('dialog', { name: 'Explore topics' });
  await expect(sheet).toBeVisible();
  return sheet;
};

// Design K4 (docs/design/explore/options-5.png): pin = in the bar, switch = in Mix.
test('the topics list pins topics to the bar and chooses what Mix reads; back closes it', async ({ page }) => {
  const asked = await openExplore(page);
  const sheet = await openSheet(page);
  // Unpinning takes it off the bar only.
  await sheet.getByRole('button', { name: 'Pin Food to the bar' }).click();
  await expect(sheet.getByRole('button', { name: 'Pin Food to the bar' })).toHaveAttribute('aria-pressed', 'false');
  await expect(bar(page).getByRole('tab', { name: 'Food' })).toHaveCount(0);
  await expect(sheet.getByRole('switch', { name: 'Food in Mix' })).toHaveAttribute('aria-checked', 'true');
  // A new topic in Mix (not pinned): Mix reloads with its feeds.
  asked.length = 0;
  await sheet.getByRole('switch', { name: 'Movies in Mix' }).click();
  await expect(sheet.getByRole('switch', { name: 'Movies in Mix' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => asked).toContain(MOVIES_FEED);
  await expect(bar(page).getByRole('tab', { name: 'Movies' })).toHaveCount(0);
  // Out of Mix: Mix no longer reads it.
  asked.length = 0;
  await sheet.getByRole('switch', { name: 'Nature in Mix' }).click();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked).not.toContain(NATURE_FEED);
  await page.evaluate(() => { history.back(); });
  await expect(sheet).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test('only as many topics as fit can be pinned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openExplore(page);
  const sheet = await openSheet(page);
  // 7 fit on a 390 px phone, and the 7 first topics come pinned.
  await expect(sheet.locator('[data-pin-count]')).toHaveText('Bar 7/7');
  await expect(sheet.getByRole('button', { name: 'Pin Movies to the bar' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Pin Science to the bar' }).click();
  await sheet.getByRole('button', { name: 'Pin Movies to the bar' }).click();
  await expect(bar(page).getByRole('tab', { name: 'Movies' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  // The bar never scrolls: a long name that doesn't fit shows only its icon.
  await bar(page).getByRole('tab', { name: 'Photography' }).click();
  const fits = await bar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
});

test('the first photos glow behind the header, and the content starts below it', async ({ page }) => {
  await openExplore(page);
  await expect(page.locator('[data-explore-glow] img').first()).toBeAttached();
  const top = await page.locator('[data-explore-grid] [role="button"]').first().evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(52);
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
