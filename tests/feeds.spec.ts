import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, BOB } from './mockBluesky';

// The user's saved feeds (feed pill, side menu, Manage Feeds...) must appear on
// the first load even if the first request for them fails: before, a failure
// was stored as "no feeds" and only a few reloads brought them back.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };

/** Makes the first `failures` calls to `method` fail, then lets the mock answer. */
const failFirst = async (page: Page, method: string, failures = 1) => {
  let calls = 0;
  await page.route(new RegExp(`/xrpc/${method.replace(/\./g, '\\.')}`), (route) => {
    if (route.request().method() === 'OPTIONS' || ++calls > failures) return route.fallback();
    return route.fulfill({ status: 500, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: 'InternalServerError' }) });
  });
};

/** The feed pill on Home: Following, the selected custom feed, Stories. */
const pill = (page: Page) => page.locator('div.rounded-full', { has: page.locator('button[aria-haspopup="listbox"]') }).first();

for (const method of ['app.bsky.actor.getPreferences', 'app.bsky.feed.getFeedGenerators']) {
  test(`saved feeds appear on first load when ${method.split('.').pop()} fails once`, async ({ page }) => {
    await mockBluesky(page);
    await failFirst(page, method);
    await page.goto('/');
    await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
    await expect(pill(page)).toContainText('Mock Photos', { timeout: 15_000 });
  });
}

// Owner 2026-12-07: tapping a feed in Search → Feeds did nothing. It now plays on Home;
// back returns to the Feeds list.
test('tapping a feed in the Feeds tab opens it on Home; back returns to the list', async ({ page }) => {
  const CATS = 'at://did:plc:bobmock/app.bsky.feed.generator/cats';
  await mockBluesky(page);
  await page.route(/getPopularFeedGenerators/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const cats = {
      $type: 'app.bsky.feed.defs#generatorView', uri: CATS, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:cats.mock.test',
      creator: BOB,
      displayName: 'Mock Cats', description: 'Cats.', likeCount: 5, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
    };
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds: [cats] }) });
  });
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('app.bsky.feed.getFeed?')) asked.push(new URL(r.url()).searchParams.get('feed') ?? ''); });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await page.getByText('Mock Cats').first().click();
  const pager = page.locator('div.snap-x.snap-mandatory').first();
  await expect.poll(() => pager.evaluate((el) => Math.round(el.scrollLeft / el.clientWidth))).toBe(0);
  await expect(pill(page)).toContainText('Mock Cats');
  await expect.poll(() => asked).toContain(CATS);
  await page.evaluate(() => { history.back(); });
  await expect.poll(() => pager.evaluate((el) => Math.round(el.scrollLeft / el.clientWidth))).toBe(1);
  await expect(page.getByText('Mock Cats').first()).toBeVisible();
});
