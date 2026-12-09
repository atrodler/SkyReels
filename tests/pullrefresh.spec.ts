import { test, expect, type CDPSession, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Pull to refresh (hooks/useGestures.ts + components/RefreshIndicator.tsx):
// the same gesture and the same indicator on every screen.

type Point = { x: number; y: number };

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  return page.context().newCDPSession(page);
};

const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', point?: Point) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });

/** Counts the app's calls to the fake Bluesky (optionally only one method). */
const countCalls = (page: Page, method?: string) => {
  const calls = { n: 0 };
  page.on('request', (r) => {
    const m = new URL(r.url()).pathname.match(/^\/xrpc\/(.+)$/)?.[1];
    if (m && (!method || m === method)) calls.n++;
  });
  return calls;
};

/** Pulls down `distance` px; checks the indicator says "Release" before letting go. */
const pull = async (cdp: CDPSession, page: Page, from: Point, distance = 200, steps = 20) => {
  await touch(cdp, 'touchStart', from);
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', { x: from.x, y: from.y + (distance * i) / steps });
    await page.waitForTimeout(16);
  }
  await expect(page.getByText('Release to refresh')).toBeVisible();
  await touch(cdp, 'touchEnd');
};

for (const [name, method, open, from] of [
  ['home', 'app.bsky.feed.getFeed', async (_page: Page) => {}, { x: 195, y: 300 }],
  ['explore', undefined, async (page: Page) => { await dock(page, 1).click(); }, { x: 195, y: 300 }],
  ['profile', 'app.bsky.feed.getAuthorFeed', async (page: Page) => { await dock(page, 4).click(); }, { x: 195, y: 400 }],
  ['messages', 'chat.bsky.convo.listConvos', async (page: Page) => { await dock(page, 3).click(); }, { x: 195, y: 300 }],
  ['search results', 'app.bsky.feed.searchPosts', async (page: Page) => {
    await dock(page, 1).click();
    await page.getByLabel('Search', { exact: true }).click();
    await page.getByRole('textbox', { name: 'Search' }).fill('mock');
    await page.getByRole('textbox', { name: 'Search' }).press('Enter');
    await expect(page.locator('[data-search-result]').first()).toBeVisible();
  }, { x: 195, y: 300 }],
  ['notifications', 'app.bsky.notification.listNotifications', async (page: Page) => {
    await page.getByRole('button', { name: 'Open notifications' }).first().click();
  }, { x: 195, y: 300 }],
] as const) {
  test(`pull to refresh reloads ${name}`, async ({ page }) => {
    const cdp = await openApp(page);
    await open(page);
    await page.waitForTimeout(1500);
    const calls = countCalls(page, method);
    await pull(cdp, page, from);
    await expect.poll(() => calls.n).toBeGreaterThan(0);
    // The indicator goes away once done.
    await expect(page.getByText(/Release to refresh|Refreshing\.\.\./)).toHaveCount(0);
  });
}

test('profile: scroll back up and keep going down → it pulls, in the same gesture', async ({ page }) => {
  const cdp = await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(1500);
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 100; });
  const calls = countCalls(page, 'app.bsky.feed.getAuthorFeed');
  // 100 px of scrolling back, then the pull.
  await pull(cdp, page, { x: 195, y: 300 }, 330, 30);
  await expect.poll(() => calls.n).toBeGreaterThan(0);
});

test('a sideways swipe does not pull', async ({ page }) => {
  const cdp = await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(1500);
  await touch(cdp, 'touchStart', { x: 300, y: 400 });
  for (let i = 1; i <= 15; i++) {
    await touch(cdp, 'touchMove', { x: 300 - i * 12, y: 400 + i * 6 });
    await page.waitForTimeout(16);
  }
  await expect(page.getByText(/Release to refresh|Pull to refresh/)).toHaveCount(0);
  await touch(cdp, 'touchEnd');
});
