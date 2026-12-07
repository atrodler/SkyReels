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

// Design "D3 · Island" (owner 2026-12-07, docs/design/feeds/options-3.png): a capsule
// above the dock with the topic; tapping it opens a grid of every topic, choosing one
// lists that topic's hand-picked feeds (Featured) + the popular feeds found by its name.
test('the Feeds tab island chooses a topic: its feeds, kept after a reload; back closes the grid', async ({ page }) => {
  await mockBluesky(page);
  const gen = (uri: string, name: string) => ({
    $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feeds.mock.test',
    creator: BOB, displayName: name, description: `${name}.`, likeCount: 5, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
  });
  const queries: string[] = [];
  await page.route(/getPopularFeedGenerators/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const query = new URL(route.request().url()).searchParams.get('query') ?? '';
    queries.push(query);
    // Bluesky's order is not by subscribers: Popular sorts them (most first).
    const feeds = query
      ? [{ ...gen(`at://did:plc:bobmock/app.bsky.feed.generator/q2-${query}`, `Small ${query}`), likeCount: 3 }, { ...gen(`at://did:plc:bobmock/app.bsky.feed.generator/q-${query}`, `Found ${query}`), likeCount: 900 }]
      : [gen('at://did:plc:bobmock/app.bsky.feed.generator/any', 'Everything Feed')];
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds }) });
  });
  await page.route(/getFeedGenerators\?/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const uris = new URL(route.request().url()).searchParams.getAll('feeds');
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds: uris.map((u, i) => gen(u, `Picked ${i + 1}`)) }) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();

  const island = page.locator('[data-feeds-island]');
  await expect(island).toContainText('All');
  await expect(page.getByText('Everything Feed').first()).toBeVisible();
  const grid = page.locator('[aria-label="Feed topics"]');
  // Closed, the grid waits behind the dock; open, it sits above it.
  const dockTop = async () => (await page.locator('div[class*="z-[66]"]').first().boundingBox())!.y;
  expect((await grid.boundingBox())!.y).toBeGreaterThanOrEqual(await dockTop());
  await island.click();
  await expect(grid).toHaveAttribute('aria-hidden', 'false');
  await expect.poll(async () => (await grid.boundingBox())!.y + (await grid.boundingBox())!.height).toBeLessThan(await dockTop());
  // Blurs the menu and the bell like every drawer.
  await expect.poll(() => page.getByRole('button', { name: 'Open notifications' }).first().evaluate((el) => getComputedStyle(el).filter)).not.toBe('none');
  // Back closes the grid, the topic stays.
  await page.evaluate(() => { history.back(); });
  await expect(grid).toHaveAttribute('aria-hidden', 'true');
  await expect(island).toContainText('All');

  await island.click();
  await grid.locator('[data-feeds-topic="art"]').click();
  await expect(grid).toHaveAttribute('aria-hidden', 'true');
  await expect(island).toContainText('Art');
  await expect(page.getByText('Picked 1').first()).toBeVisible();
  await expect(page.getByText('Found Art').first()).toBeVisible();
  const found = await page.getByText('Found Art').first().boundingBox();
  const small = await page.getByText('Small Art').first().boundingBox();
  expect(found!.y).toBeLessThan(small!.y);
  await expect(page.getByText('Everything Feed')).toHaveCount(0);
  expect(queries).toContain('Art');
  const count = await page.locator('[data-feeds-count]').textContent();
  expect(count).toMatch(/· \d+ feeds/);

  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await expect(island).toContainText('Art');
  await expect(page.getByText('Found Art').first()).toBeVisible();

  // Back to All.
  await island.click();
  await grid.locator('[data-feeds-topic="all"]').click();
  await expect(page.getByText('Everything Feed').first()).toBeVisible();
});
