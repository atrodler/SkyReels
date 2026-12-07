import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Tapping the dock icon of the page already on screen goes one level up inside
// that page, never to another page (handleDockSameTap in App.tsx, utils/dockTap.ts):
// closes what is open → back to the top → refresh → first tab → refresh...
// Messages: see messages.spec.ts.

/** Counts the calls to one XRPC method from now on. */
const countCalls = (page: Page, method: string) => {
  const calls = { n: 0 };
  page.on('request', (r) => { if (r.url().includes(`/xrpc/${method}`)) calls.n++; });
  return calls;
};

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const currentTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
const searchSection = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button')]
  .map((b) => b.textContent?.trim()).find((t) => ['explore', 'feeds', 'trends'].includes(t ?? '')));
const profileTab = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button.bg-white.text-black')]
  .map((b) => b.textContent?.trim()).find((t) => ['Posts', 'Replies', 'Media', 'Feeds', 'Lists'].includes(t ?? '')));

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
};
const tapDock = async (page: Page, position: number) => {
  await dock(page, position).click();
  await page.waitForTimeout(900);
};

test('Explore: a search opened from Trends → Trends → Explore; a post → the grid', async ({ page }) => {
  await openApp(page);
  await tapDock(page, 1);
  await page.getByRole('button', { name: 'trends', exact: true }).click();
  await page.waitForTimeout(600);
  expect(await searchSection(page)).toBe('trends');

  const search = page.getByPlaceholder('Search protocol...');
  await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).first().click();
  await expect(search).toBeVisible();
  await search.fill('cats');

  await tapDock(page, 1);
  await expect(search).toHaveCount(0);
  expect(await searchSection(page)).toBe('trends');
  expect(await currentTab(page)).toBe(1);

  // At the top of Trends: first a refresh, then the first section.
  const trends = countCalls(page, 'app.bsky.unspecced.getTrendingTopics');
  await tapDock(page, 1);
  expect(await searchSection(page)).toBe('trends');
  await expect.poll(() => trends.n).toBeGreaterThan(0);
  await tapDock(page, 1);
  expect(await searchSection(page)).toBe('explore');
  expect(await currentTab(page)).toBe(1);

  // A post opened from Explore's grid closes back to the grid.
  await page.getByLabel('A landscape photo.').first().click();
  const viewer = page.locator('div.absolute.inset-0.bg-black.animate-slide-up');
  await expect(viewer.first()).toBeVisible();
  await tapDock(page, 1);
  await expect(viewer).toHaveCount(0);
  expect(await currentTab(page)).toBe(1);
  expect(await searchSection(page)).toBe('explore');
});

test("Profile: another account's profile → its top → refresh it → my profile → Posts; never another page", async ({ page }) => {
  await openApp(page);
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await page.getByText('bob.mock.test').first().click();
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(700);
  await cardPhoto.click();
  await expect.poll(() => currentTab(page)).toBe(3);
  await page.waitForTimeout(1200);
  await expect(page.getByRole('heading', { name: 'Bob Mock' }).first()).toBeAttached();

  // Scrolled down on Bob's profile: first its top, then a refresh of Bob's profile, then my own profile.
  const bobScroller = page.locator('div.overflow-y-auto.overflow-x-hidden').filter({ visible: true }).first();
  await bobScroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 300; });
  const bobFeed = countCalls(page, 'app.bsky.feed.getAuthorFeed');
  await tapDock(page, 4);
  await expect.poll(() => bobScroller.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(page.getByRole('heading', { name: 'Bob Mock' }).first()).toBeAttached();
  expect(bobFeed.n).toBe(0);
  await tapDock(page, 4);
  await expect.poll(() => bobFeed.n).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: 'Bob Mock' }).first()).toBeAttached();

  await tapDock(page, 4);
  expect(await currentTab(page)).toBe(3);
  await expect(page.getByRole('heading', { name: 'Alice Mock' }).first()).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Bob Mock' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Media', exact: true }).click();
  await page.waitForTimeout(500);
  expect(await profileTab(page)).toBe('Media');
  // Scrolled down → top → refresh → Posts → refresh.
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').filter({ visible: true }).first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 300; });
  const feed = countCalls(page, 'app.bsky.feed.getAuthorFeed');
  await tapDock(page, 4);
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
  expect(await profileTab(page)).toBe('Media');
  expect(feed.n).toBe(0);
  await tapDock(page, 4);
  await expect.poll(() => feed.n).toBeGreaterThan(0);
  expect(await profileTab(page)).toBe('Media');
  await tapDock(page, 4);
  expect(await profileTab(page)).toBe('Posts');
  expect(await currentTab(page)).toBe(3);
  const before = feed.n;
  await tapDock(page, 4);
  await expect.poll(() => feed.n).toBeGreaterThan(before);
  expect(await profileTab(page)).toBe('Posts');
});

test('Home: scrolled down → the first post; at the top → refresh', async ({ page }) => {
  await openApp(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await feed.evaluate((el) => el.scrollTo({ top: el.clientHeight, behavior: 'instant' }));
  await page.waitForTimeout(600);
  const homeFeed = countCalls(page, 'app.bsky.feed.getFeed?'); // the fake account's home feed
  await tapDock(page, 0);
  await expect.poll(() => feed.evaluate((el) => el.scrollTop)).toBe(0);
  expect(homeFeed.n).toBe(0);
  await tapDock(page, 0);
  await expect.poll(() => homeFeed.n).toBeGreaterThan(0);
  expect(await currentTab(page)).toBe(0);
});

test("a post opened from Explore follows the post menu's Picture choice (Fill / Fit)", async ({ page }) => {
  await openApp(page);
  await tapDock(page, 1);
  const viewer = page.locator('div.absolute.inset-0.bg-black.animate-slide-up');
  const picture = () => viewer.locator('img.animate-pan-image').first().evaluate((el) => getComputedStyle(el).objectFit);
  await page.getByLabel('A landscape photo.').first().click();
  await expect(viewer.first()).toBeVisible();
  await expect.poll(picture).toBe('cover'); // Fill, the default
  await page.evaluate(() => localStorage.setItem('skyreels_device_settings', JSON.stringify({ videoFit: 'contain' })));
  await page.reload();
  await page.waitForTimeout(1500);
  await tapDock(page, 1);
  await page.getByLabel('A landscape photo.').first().click();
  await expect(viewer.first()).toBeVisible();
  await expect.poll(picture).toBe('contain');
});
