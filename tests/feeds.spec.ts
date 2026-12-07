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

// Design "H2" (owner 2026-12-07, docs/design/feed-info/options-3.png): the feed details
// drawer — creator, ❤️ with its likes (tap = like), Status · Created · Made with, "How it
// works" closed until Show details (SkyFeed rules as Sources → Keeps → Order), Pin to Home
// and Report really work.
test('feed details drawer: like, rules shown on demand, pin to Home, report', async ({ page }) => {
  const NATURE = 'at://did:plc:bobmock/app.bsky.feed.generator/nature';
  const BIRDS = 'at://did:plc:bobmock/app.bsky.feed.generator/birds';
  const { state } = await mockBluesky(page);
  const gen = (uri: string, name: string, did = 'did:web:skyfeed.me') => ({
    $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did,
    creator: BOB, displayName: name, description: `${name}.`, likeCount: 41, indexedAt: '2024-01-10T00:00:00.000Z', labels: [], viewer: {},
  });
  const json = (route: any, body: unknown) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/getPopularFeedGenerators/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : json(route, { feeds: [gen(NATURE, 'Nature Pics')] }));
  await page.route(/app\.bsky\.feed\.getFeedGenerator\?/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : json(route, { view: gen(NATURE, 'Nature Pics'), isOnline: true, isValid: true }));
  await page.route(/app\.bsky\.feed\.getFeedGenerators\?.*birds/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : json(route, { feeds: [gen(BIRDS, 'Birds!')] }));
  await page.route(/com\.atproto\.repo\.getRecord\?.*generator/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : json(route, {
    uri: NATURE, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', value: {
      $type: 'app.bsky.feed.generator', did: 'did:web:skyfeed.me', displayName: 'Nature Pics', createdAt: '2024-01-05T00:00:00.000Z',
      skyfeedBuilder: { blocks: [
        { type: 'input', inputType: 'feed', feedUri: BIRDS },
        { type: 'remove', subject: 'like_count', value: 15 },
        { type: 'input', inputType: 'tags', tags: ['nature'] },
        { type: 'remove', subject: 'image_count', value: 0 },
        { type: 'sort', sortType: 'created_at', sortDirection: 'desc' },
      ] },
    },
  }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await page.locator('div', { hasText: /^Nature Pics/ }).getByTitle('Feed Info').first().click();

  const sheet = page.getByRole('dialog', { name: 'Feed details' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-feed-stats]')).toContainText('Online');
  await expect(sheet.locator('[data-feed-stats]')).toContainText('Jan 2024');
  await expect(sheet.locator('[data-feed-stats]')).toContainText('SkyFeed');
  // closed by default; opened, everything at once
  await expect(sheet.locator('[data-feed-details]')).toHaveCount(0);
  await sheet.getByRole('button', { name: /Show details/ }).click();
  const details = sheet.locator('[data-feed-details]');
  await expect(details).toContainText('Photos from 1 feed and the #nature tag, newest first.');
  await expect(details).toContainText('Birds!');
  await expect(details).toContainText('Likes · 15');
  await expect(details).toContainText('Posts with photos');
  await expect(details).toContainText('Doesn\'t take “show more / less”');
  await sheet.getByRole('button', { name: 'Hide' }).click();
  await expect(details).toHaveCount(0);

  // like: count goes up, a like record is written
  await sheet.locator('[data-feed-like]').click();
  await expect(sheet.locator('[data-feed-likes]')).toHaveText('42');
  await expect.poll(() => state.writes.some((w) => w.body?.collection === 'app.bsky.feed.like' && w.body?.record?.subject?.uri === NATURE)).toBe(true);

  // pin to Home: saved + pinned on Bluesky
  await sheet.getByRole('button', { name: 'Pin to Home' }).click();
  await expect(sheet.getByRole('button', { name: 'Pinned' })).toBeVisible();
  await expect.poll(() => state.preferences.find((p: any) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2')?.items.find((i: any) => i.value === NATURE)?.pinned).toBe(true);

  // ⋯ → Report feed opens the report drawer and closes this one
  await sheet.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Report feed' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('Nature Pics').last()).toBeVisible();
});
