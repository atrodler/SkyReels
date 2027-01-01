import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, BOB } from './mockBluesky';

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
  await expect(page.getByText('Mock Cats').filter({ visible: true }).first()).toBeVisible();
});

// Owner 2026-12-31: whatever feed is playing, the popup offers to pin it; one that isn't saved is saved too.
for (const saved of [false, true]) test(`the pinned feeds popup offers to pin the feed playing: ${saved ? 'saved, not pinned' : 'not saved'}`, async ({ page }) => {
  const at = (name: string) => `at://did:plc:bobmock/app.bsky.feed.generator/${name}`;
  const gen = (uri: string) => ({
    $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:cats.mock.test',
    creator: BOB, displayName: uri.endsWith('cats') ? 'Mock Cats' : 'Mock Art', description: 'A feed.', likeCount: 5, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
  });
  const { state } = await mockBluesky(page);
  const item = (name: string, pinned: boolean) => ({ id: name, type: 'feed', value: at(name), pinned });
  state.preferences = [{ $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: [item('art', true), ...(saved ? [item('cats', false)] : [])] }];
  const answer = (re: RegExp, body: (url: URL) => unknown) => page.route(re, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body(new URL(route.request().url()))) }));
  await answer(/getPopularFeedGenerators/, () => ({ feeds: [gen(at('cats'))] }));
  await answer(/app\.bsky\.feed\.getFeedGenerators\?/, (url) => ({ feeds: url.searchParams.getAll('feeds').map(gen) }));
  await page.goto('/');
  await expect(pill(page)).toContainText('Mock Art', { timeout: 15_000 });
  const menu = page.locator('[data-pinned-feeds-menu]');
  const open = () => pill(page).locator('button[aria-haspopup="listbox"]').nth(1).click();
  await open();
  await expect(menu.getByRole('option')).toHaveCount(1);
  await expect(menu.getByTitle('Pin Feed')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await page.getByText('Mock Cats').filter({ visible: true }).first().click();
  await expect(pill(page)).toContainText('Mock Cats');
  await open();
  const cats = menu.getByRole('option').filter({ hasText: 'Mock Cats' });
  await expect(cats).toHaveAttribute('aria-selected', 'true');
  await cats.getByTitle('Pin Feed').dblclick(); // a second tap doesn't take it out again
  await expect(menu.getByTitle('Pin Feed')).toHaveCount(0);
  await expect(menu.getByRole('option')).toHaveText(['Mock Art', 'Mock Cats']);
  const stored = () => (state.preferences as { $type: string; items?: { value: string; pinned: boolean }[] }[]).find((p) => p.$type.endsWith('savedFeedsPrefV2'))!.items!.map((i) => `${i.value.split('/').pop()} ${i.pinned}`);
  expect(stored()).toEqual(['art true', 'cats true']);
});

// Design "D3 · Island" (owner 2026-12-07, docs/history/design/feeds/options-3.png): a capsule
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
  // Every drawer's glass: the feeds behind don't mix with it (owner 2026-12-31).
  expect(await grid.evaluate((el) => { const s = getComputedStyle(el); return `${s.backdropFilter} ${s.backgroundColor}`; })).toBe('blur(40px) rgba(10, 10, 10, 0.7)');
  // It is part of the page: the menu and the bell stay sharp (owner 2026-12-08).
  const bell = page.getByRole('button', { name: 'Open notifications' }).first();
  await page.waitForTimeout(400);
  expect(await bell.evaluate((el) => getComputedStyle(el).filter)).toBe('none');
  // No feed count, no arrow and no shadow under the island.
  await expect(page.locator('[data-feeds-count]')).toHaveCount(0);
  expect(await island.locator('svg').count()).toBe(1);
  // Back closes the grid, the topic stays.
  await page.evaluate(() => { history.back(); });
  await expect(grid).toHaveAttribute('aria-hidden', 'true');
  await expect.poll(async () => (await grid.boundingBox())!.y).toBeGreaterThanOrEqual(await dockTop());
  await expect(island).toContainText('All');

  await island.click();
  await grid.locator('[data-feeds-topic="art"]').click();
  await expect(grid).toHaveAttribute('aria-hidden', 'true');
  await expect(island).toContainText('Art');
  await expect(page.getByText('Picked 1').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Found Art').first()).toBeVisible();
  const found = await page.getByText('Found Art').first().boundingBox();
  const small = await page.getByText('Small Art').first().boundingBox();
  expect(found!.y).toBeLessThan(small!.y);
  await expect(page.getByText('Everything Feed')).toHaveCount(0);
  expect(queries).toContain('Art');

  // Changing page closes the grid, and the top buttons are never left blurred.
  await island.click();
  await expect(grid).toHaveAttribute('aria-hidden', 'false');
  await page.locator('div[class*="z-[66]"] button').nth(0).click();
  await expect(grid).toHaveAttribute('aria-hidden', 'true');
  await page.waitForTimeout(400);
  expect(await bell.evaluate((el) => getComputedStyle(el).filter)).toBe('none');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(grid).toHaveAttribute('aria-hidden', 'true');

  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await expect(island).toContainText('Art');
  await expect(page.getByText('Found Art').first()).toBeVisible();

  // Back to All. The grid is open on screen, but Playwright's "scroll into view" can move the Feeds list under it
  // and then find the sticky Featured header in the way (a flaky timeout): tap the button directly.
  await island.click();
  await expect(grid).toHaveAttribute('aria-hidden', 'false');
  await grid.locator('[data-feeds-topic="all"]').dispatchEvent('click');
  await expect(page.getByText('Everything Feed').first()).toBeVisible();
});

// Design "H2" (owner 2026-12-07, docs/history/design/feed-info/options-3.png) + round 4's content: the
// feed details drawer — creator, ❤️ with its likes (tap = like), Status · Created · Made with,
// "How it works" closed until Show details (SkyFeed rules as Sources → Only if → Leaves out →
// Order, the words it looks for, lists that open their accounts), Pin to Home, Share, Report.
test('feed details drawer: like, rules shown on demand, a list opens, pin, share, report', async ({ page }) => {
  const NATURE = 'at://did:plc:bobmock/app.bsky.feed.generator/nature';
  const BIRDS = 'at://did:plc:bobmock/app.bsky.feed.generator/birds';
  const GARDENERS = 'at://did:plc:bobmock/app.bsky.graph.list/gardeners';
  const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
  const { state } = await mockBluesky(page);
  const gen = (uri: string, name: string, did = 'did:web:skyfeed.me') => ({
    $type: 'app.bsky.feed.defs#generatorView', uri, cid: CID, did,
    creator: BOB, displayName: name, description: `${name}.`, likeCount: 41, indexedAt: '2024-01-10T00:00:00.000Z', labels: [], viewer: {},
    acceptsInteractions: true,
  });
  const json = (route: any, body: unknown) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  const answer = (re: RegExp, body: (url: URL) => unknown) => page.route(re, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : json(route, body(new URL(route.request().url()))));
  await answer(/getPopularFeedGenerators/, () => ({ feeds: [gen(NATURE, 'Nature Pics')] }));
  await answer(/app\.bsky\.feed\.getFeedGenerator\?/, () => ({ view: gen(NATURE, 'Nature Pics'), isOnline: true, isValid: true }));
  await answer(/app\.bsky\.feed\.getFeedGenerators\?.*birds/, () => ({ feeds: [gen(BIRDS, 'Birds!')] }));
  const member = (n: number) => ({ $type: 'app.bsky.graph.defs#listItemView', uri: `at://did:plc:bobmock/app.bsky.graph.listitem/${n}`, subject: { ...BOB, did: `did:plc:member${n}`, handle: `gardener${n}.mock.test`, displayName: `Gardener ${n}` } });
  await answer(/app\.bsky\.graph\.getList\?/, (url) => url.searchParams.get('cursor') ? ({ list: { uri: GARDENERS, cid: CID, name: 'Gardeners', purpose: 'app.bsky.graph.defs#curatelist', creator: BOB, listItemCount: 4226, indexedAt: '2024-01-01T00:00:00.000Z' }, items: [] }) : ({
    cursor: 'next',
    list: { uri: GARDENERS, cid: CID, name: 'Gardeners', purpose: 'app.bsky.graph.defs#curatelist', description: 'People who grow things.', creator: BOB, listItemCount: 4226, indexedAt: '2024-01-01T00:00:00.000Z' },
    items: [member(1), member(2), member(3)],
  }));
  await answer(/com\.atproto\.repo\.getRecord\?.*generator/, () => ({
    uri: NATURE, cid: CID, value: {
      $type: 'app.bsky.feed.generator', did: 'did:web:skyfeed.me', displayName: 'Nature Pics', createdAt: '2024-01-05T00:00:00.000Z',
      skyfeedBuilder: { blocks: [
        { type: 'input', inputType: 'feed', feedUri: BIRDS },
        { type: 'input', inputType: 'list', listUri: GARDENERS, historySeconds: 604800 },
        { type: 'regex', value: '🌱|#gardeningfeed|\\bplants?\\b', target: 'text|alt_text', caseSensitive: false },
        { type: 'regex', value: 'onlyfans', invert: true },
        { type: 'remove', subject: 'item', value: 'reply' },
        { type: 'remove', subject: 'image_count' },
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
  await expect(details.locator('[data-feed-step="Sources · 2"]')).toContainText('Birds!');
  await expect(details.locator('[data-feed-step="Sources · 2"]')).toContainText('4,226');
  // one group of sources: nothing is marked as "only for one source"
  await expect(details.locator('[data-feed-mark]')).toHaveCount(0);
  await expect(details.locator('[data-feed-summary]')).toContainText('Photos from Birds! and “Gardeners” that mention one of 3 words, newest first.');
  const only = details.locator('[data-feed-step="Includes"]');
  await expect(only).toContainText('Has photos');
  await expect(only).toContainText('Matching words3');
  const out = details.locator('[data-feed-step="Excludes"]');
  await expect(out).toContainText('Replies');
  await expect(details.locator('[data-feed-also]')).toContainText('Listens to “Show more / less like this”');

  // the words open in the same sheet; back returns
  await only.locator('[data-feed-words="only"]').click();
  const words = sheet.locator('[data-feed-words-view="only"]');
  await expect(words).toContainText('Posts must say at least one of these. Looks in text · photo descriptions.');
  for (const w of ['🌱', '#gardeningfeed', 'plant']) await expect(words.getByText(w, { exact: true })).toBeVisible();
  await words.getByRole('button', { name: 'Back' }).click();
  await out.locator('[data-feed-words="out"]').click();
  await expect(sheet.locator('[data-feed-words-view="out"]').getByText('onlyfans', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet.locator('[data-feed-details]')).toBeVisible();

  // the list opens its accounts in the same sheet; back returns
  await details.locator('[data-feed-source="list"]').click();
  const listView = sheet.locator('[data-feed-list-view]');
  await expect(listView).toContainText('Gardeners');
  await expect(listView).toContainText('The feed reads the posts of every account in this list.');
  await expect(listView.locator('[data-feed-list-member]')).toHaveCount(3);
  await listView.getByRole('button', { name: 'Back' }).click();
  await expect(sheet.locator('[data-feed-details]')).toBeVisible();

  // a profile opened from the drawer, then back: the drawer as it was (list view, then details open)
  const sysBack = async () => {
    await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
    await page.waitForTimeout(900);
  };
  await details.locator('[data-feed-source="list"]').click();
  await listView.locator('[data-feed-list-member]').first().click();
  await expect(sheet).toHaveCount(0);
  // the card expanded to the full profile: nothing that was open stays on top of it
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(700);
  await cardPhoto.click();
  await page.waitForTimeout(900);
  await expect(page.getByRole('heading', { name: 'Bob Mock' }).first()).toBeInViewport();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await sysBack();
  await expect(cardPhoto).toBeInViewport();
  await sysBack();
  await expect(sheet.locator('[data-feed-list-view]')).toBeVisible();
  await sysBack();
  await expect(sheet.locator('[data-feed-details]')).toBeVisible();
  await sheet.locator('[data-feed-creator]').click();
  await expect(sheet).toHaveCount(0);
  await sysBack();
  await expect(sheet.locator('[data-feed-details]')).toBeVisible();
  await expect(sheet.locator('[data-feed-summary]')).toBeVisible();

  // like: count goes up, a like record is written
  await sheet.locator('[data-feed-like]').click();
  await expect(sheet.locator('[data-feed-likes]')).toHaveText('42');
  await expect.poll(() => state.writes.some((w) => w.body?.collection === 'app.bsky.feed.like' && w.body?.record?.subject?.uri === NATURE)).toBe(true);

  // pin to Home: saved + pinned on Bluesky
  await sheet.getByRole('button', { name: 'Pin to Home' }).click();
  await expect(sheet.getByRole('button', { name: 'Pinned' })).toBeVisible();
  await expect.poll(() => state.preferences.find((p: any) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2')?.items.find((i: any) => i.value === NATURE)?.pinned).toBe(true);

  // Share opens the same Share sheet as posts, with the feed on top
  await sheet.getByRole('button', { name: 'Share feed' }).click();
  await expect(page.locator('[data-share-preview]').first()).toContainText('Feed by @');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-share-preview]')).toHaveCount(0);
  await expect(sheet).toBeVisible();

  // Report: straight to the report drawer, this one closes
  await sheet.getByRole('button', { name: 'Report feed' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('Nature Pics').last()).toBeVisible();
});

test('feed rules: rules of one group of sources stay with it; an apostrophe is kept in words', async () => {
  const { describeFeed, emptyLookup } = await import('../src/utils/feedRules');
  const sep = '[^A-Za-z0-9]+';
  const r = describeFeed({ skyfeedBuilder: { blocks: [
    { type: 'input', inputType: 'firehose', firehoseSeconds: 604800 },
    { type: 'regex', value: `star trek|you${sep}ve${sep}seen`, target: 'text' },
    { type: 'remove', subject: 'item', value: 'reply' },
    { type: 'stash', key: 'a' },
    { type: 'input', inputType: 'list', listUri: 'at://did:plc:x/app.bsky.graph.list/fans' },
    { type: 'stash', key: 'a', action: 'pop' },
    { type: 'remove', subject: 'duplicates' },
    { type: 'sort', sortType: 'created_at' },
  ] } }, emptyLookup());
  expect(r.private).toBe(false);
  const all = r.branches.find((b) => b.sources[0].kind === 'everything')!;
  const list = r.branches.find((b) => b.sources[0].kind === 'list')!;
  expect(all.sources[0].label).toBe('All of Bluesky');
  expect(list.sources[0].label).toBe('A list of accounts');
  expect(all.only.map((x) => x.words)).toEqual([['star trek', "you've seen"]]);
  expect(all.out.map((x) => x.label)).toEqual(['Replies']);
  expect(list.only.length + list.out.length).toBe(0);
  expect(r.out.map((x) => x.label)).toEqual(['Repeats']);
});

// Owner 2026-12-22: "Popular Hoy (español)" has a text pattern block with nothing in it; its "Text pattern" opened an
// empty box. An empty pattern filters nothing, so it is not a rule; a real one is still shown as it is.
test('feed rules: an empty text pattern is not listed; a pattern that is not words is shown as it is', async () => {
  const { describeFeed, emptyLookup } = await import('../src/utils/feedRules');
  const r = describeFeed({ skyfeedBuilder: { blocks: [
    { type: 'input', inputType: 'firehose', firehoseSeconds: 86400 },
    { type: 'regex', value: '', caseSensitive: false },
    { type: 'regex', value: '   ', invert: true },
    { type: 'regex', value: '[ぁ-ん]{2,}', invert: true },
  ] } }, emptyLookup());
  const rules = [...r.only, ...r.out, ...r.branches.flatMap((b) => [...b.only, ...b.out])];
  expect(rules.map((x) => [x.label, x.pattern])).toEqual([['Text pattern', '[ぁ-ん]{2,}']]);
});

test('My Feeds: a feed unpinned there is stored on Bluesky and stays unpinned when the app opens again', async ({ page }) => {
  const { state } = await mockBluesky(page) as any;
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const openMyFeeds = async () => {
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.getByText('My Feeds', { exact: true }).first().click();
    await expect(page.getByText('Explore more feeds').first()).toBeVisible();
  };
  await openMyFeeds();
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  await page.getByRole('button', { name: 'Unpin Mock Photos' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('[data-my-feeds]').getByRole('button', { name: 'Close', exact: true }).click();
  await expect.poll(() => state.preferences.find((p: any) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2')?.items[0]?.pinned).toBe(false);
  await page.waitForTimeout(1500); // the device copy is written
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openMyFeeds();
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pin Mock Photos' })).toHaveAttribute('aria-pressed', 'false');
});

// Owner 2026-12-14: the pinned feeds dropdown is as long as its feeds: shorter with few, longer with many,
// limited only by the screen (it stops above the dock and scrolls inside itself).
test('the pinned feeds dropdown grows with the pinned feeds and stops above the dock', async ({ page }) => {
  // Each one starts with nothing kept on the device, as in the next test: now and then the list of the one before was still there.
  await page.addInitScript(() => { indexedDB.deleteDatabase('keyval-store'); });
  const heightWith = async (count: number) => {
    const uris = Array.from({ length: count }, (_, i) => `at://${BOB.did}/app.bsky.feed.generator/f${i}`);
    const { state } = await mockBluesky(page);
    state.preferences = [{ $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: uris.map((value, i) => ({ id: `f${i}`, type: 'feed', value, pinned: true })) }];
    await page.route(/app\.bsky\.feed\.getFeedGenerators\b/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      const feeds = uris.map((uri, i) => ({
        $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feed.mock.test',
        creator: BOB, displayName: `Feed ${i}`, description: '', likeCount: 1, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
      }));
      return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds }) });
    });
    await page.goto('/');
    await expect(pill(page)).toContainText('Feed 0', { timeout: 15_000 });
    await page.waitForTimeout(800);
    await pill(page).locator('button[aria-haspopup="listbox"]').nth(1).click();
    const list = page.locator('[data-pinned-feeds-list]');
    await expect(list.getByRole('option')).toHaveCount(count);
    await page.waitForTimeout(400);
    const box = (await list.boundingBox())!;
    const dockTop = (await page.locator('div[class*="z-[66]"]').first().boundingBox())!.y;
    return { height: box.height, bottom: box.y + box.height, dockTop, scrolls: await list.evaluate((el) => el.scrollHeight > el.clientHeight) };
  };
  const few = await heightWith(3);
  expect(few.scrolls).toBe(false);
  const some = await heightWith(9);
  expect(some.scrolls).toBe(false);
  expect(some.height).toBeGreaterThan(few.height * 2.5);
  const many = await heightWith(30);
  expect(many.scrolls).toBe(true);
  expect(many.height).toBeGreaterThan(some.height);
  expect(many.bottom).toBeLessThan(many.dockTop);
});

// Owner 2026-12-16: the pinned feeds dropdown is as wide as its longest feed name: never narrower than before
// (240 px), never wider than the screen minus a small margin on each side (a longer name ends in "…"); centred.
test('the pinned feeds dropdown is as wide as its longest name, 240 px at least, within the screen', async ({ page }) => {
  // Each one starts with nothing kept on the device: the saved list of the one before could still be there.
  await page.addInitScript(() => { indexedDB.deleteDatabase('keyval-store'); });
  const menuWith = async (names: string[]) => {
    const uris = names.map((_, i) => `at://${BOB.did}/app.bsky.feed.generator/w${i}`);
    const { state } = await mockBluesky(page);
    state.preferences = [{ $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: uris.map((value, i) => ({ id: `w${i}`, type: 'feed', value, pinned: true })) }];
    await page.unroute(/app\.bsky\.feed\.getFeedGenerators\b/);
    await page.route(/app\.bsky\.feed\.getFeedGenerators\b/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      const feeds = uris.map((uri, i) => ({
        $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feed.mock.test',
        creator: BOB, displayName: names[i], description: '', likeCount: 1, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
      }));
      return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds }) });
    });
    await page.goto('/');
    await expect(pill(page)).toContainText(names[0].slice(0, 3), { timeout: 15_000 });
    await page.waitForTimeout(800);
    await pill(page).locator('button[aria-haspopup="listbox"]').nth(1).click();
    const menu = page.locator('[data-pinned-feeds-menu]');
    await expect(menu.getByRole('option')).toHaveCount(names.length);
    await page.waitForTimeout(500);
    const box = (await menu.boundingBox())!;
    // Always the same gap under the pill (owner 2026-12-28).
    const under = (await pill(page).boundingBox())!;
    expect(Math.round(box.y - under.y - under.height)).toBe(8);
    const vw = page.viewportSize()!.width;
    const name = menu.getByRole('option').last().locator('div.truncate');
    return { width: box.width, centre: box.x + box.width / 2, vw, x: box.x, cut: await name.evaluate((el) => el.scrollWidth > el.clientWidth) };
  };
  const short = await menuWith(['Art', 'Cats']);
  expect(Math.round(short.width)).toBe(240);
  const long = await menuWith(['Art', 'Photography from around the world']);
  expect(long.width).toBeGreaterThan(260);
  expect(long.cut).toBe(false);
  expect(Math.abs(long.centre - long.vw / 2)).toBeLessThan(2);
  const huge = await menuWith(['Art', 'A feed with a really very long name that could never fit on any phone screen at all']);
  expect(huge.width).toBeLessThanOrEqual(Math.min(huge.vw - 24, 424) + 1);
  expect(huge.x).toBeGreaterThanOrEqual(huge.vw > 768 ? 0 : 11);
  expect(huge.cut).toBe(true);
  expect(Math.abs(huge.centre - huge.vw / 2)).toBeLessThan(2);
});

// Owner 2027-01-01: on big screens the tab grows to the feed's name; on phones a long one still slides.
test('the pill: a long feed name is whole and still on big screens, and slides on phones', async ({ page }) => {
  page.setDefaultTimeout(9000);
  const name = 'Photography Around World';
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getFeedGenerators\b/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const uris = new URL(route.request().url()).searchParams.getAll('feeds');
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds: uris.map((uri) => ({
      $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feed.mock.test',
      creator: BOB, displayName: name, description: '', likeCount: 1, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
    })) }) });
  });
  await page.goto('/');
  await expect(pill(page)).toContainText(name);
  await expect(pill(page).locator('.animate-marquee-tab')).toHaveCount(1);
  const label = pill(page).locator('[data-feed-name]');
  const isCut = () => label.evaluate((el) => el.scrollWidth > el.clientWidth);
  for (const [width, height] of [[1440, 900], [780, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(label).toHaveText(name);
    await expect(pill(page).locator('.animate-marquee-tab')).toHaveCount(0);
    expect(await isCut()).toBe(false);
    await label.click();
    await page.waitForTimeout(400);
    expect(await isCut()).toBe(false);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pill-${width}.png`, clip: { x: 0, y: 0, width, height: 300 } });
    await page.keyboard.press('Escape');
  }
  // One that can't fit ends in "…", inside the page.
  await page.evaluate(() => { document.querySelector('[data-feed-name]')!.textContent = 'A list with a really very long name that could never fit in this window at all'; });
  expect(await isCut()).toBe(true);
  const box = (await pill(page).boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(780);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pill-cut.png`, clip: { x: 0, y: 0, width: 780, height: 300 } });
});

// Owner 2026-12-16: My Feeds lists Home's Following first, above "Pinned": it opens and shows its info; it can't be
// selected, unpinned or moved in Manage.
test('My Feeds: Following first, above Pinned; opens it and shows its info, nothing to edit', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const openMyFeeds = async () => {
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.getByText('My Feeds', { exact: true }).first().click();
    await expect(page.getByText('Explore more feeds').first()).toBeVisible();
    await page.waitForTimeout(500);
  };
  await openMyFeeds();
  const following = page.locator('[data-following-feed]');
  await expect(following).toContainText('Following');
  const pinnedTitle = page.getByText('PINNED', { exact: true });
  expect((await following.boundingBox())!.y).toBeLessThan((await pinnedTitle.boundingBox())!.y);
  // Manage: locked, no pin and no handle; the feeds below keep theirs.
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  await expect(following.locator('button')).toHaveCount(0);
  await expect(following).toContainText('Main Tab');
  await expect(following).not.toHaveAttribute('draggable', 'true');
  await expect(page.getByRole('button', { name: 'Unpin Mock Photos' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  // Its info: what it is, nothing to like, save, pin or report.
  await following.getByRole('button', { name: 'Following info' }).click();
  const info = page.locator('[data-following-info]');
  await expect(info).toBeVisible();
  await expect(info).toContainText('People you follow');
  await expect(page.getByRole('dialog', { name: 'Feed details' }).getByRole('button', { name: /Pin to Home|Save|Report feed|Like feed/ })).toHaveCount(0);
  await page.goBack(); // back closes the info, My Feeds stays
  await expect(info).toHaveCount(0);
  await expect(following).toBeVisible();
  await page.waitForTimeout(400);
  // A tap opens it on Home.
  await expect(pill(page).getByRole('button').first()).not.toHaveClass(/bg-white text-black/);
  await following.click();
  await expect(page.locator('[data-following-feed]')).toHaveCount(0);
  await expect(pill(page).getByRole('button').first()).toHaveClass(/bg-white text-black/);
});

test('a feed chosen in My Feeds from another page opens on Home right away', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const page0 = () => page.locator('div.snap-x.snap-mandatory').first().evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
  const openMyFeedsFrom = async (dockButton: number) => {
    await page.locator('div[class*="z-[66]"] button').nth(dockButton).click();
    await page.waitForTimeout(800);
    expect(await page0()).not.toBe(0);
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.getByText('My Feeds', { exact: true }).first().click();
    await expect(page.getByText('Explore more feeds').first()).toBeVisible();
    await page.waitForTimeout(500);
  };
  // From the profile: Following.
  await openMyFeedsFrom(4);
  await page.locator('[data-following-feed]').click();
  await expect.poll(page0).toBe(0);
  await expect(pill(page).getByRole('button').first()).toHaveClass(/bg-white text-black/);
  // From Discover: a custom feed.
  await openMyFeedsFrom(1);
  await page.getByText('Mock Photos', { exact: true }).last().click();
  await expect.poll(page0).toBe(0);
  await expect(pill(page).getByRole('button').first()).not.toHaveClass(/bg-white text-black/);
});

// Owner 2026-12-18: the topics grid "no se cierra con nada". It closes with a tap anywhere
// outside it (the dimmed page, the header too) and a swipe down from anywhere.
test('the Feeds tab topics grid closes with a tap outside it or a swipe down from anywhere', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  const island = page.locator('[data-feeds-island]');
  const grid = page.locator('[aria-label="Feed topics"]');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  const swipeDown = async (x: number, y: number) => {
    await touch('touchStart', { x, y });
    for (let i = 1; i <= 12; i++) { await touch('touchMove', { x, y: y + i * 12 }); await page.waitForTimeout(16); }
    await touch('touchEnd');
  };
  const open = async () => {
    await island.click();
    await expect(grid).toHaveAttribute('aria-hidden', 'false');
    await page.waitForTimeout(500);
  };
  const box = async () => (await grid.boundingBox())!;
  // Closed for real: slid down behind the dock, not only marked closed (owner 2026-12-18: it stayed
  // on screen, undimmed, and taps on its topics went to the page under it).
  const dockTop = async () => (await page.locator('div[class*="z-[66]"]').first().boundingBox())!.y;
  const gone = async () => {
    await expect(grid).toHaveAttribute('aria-hidden', 'true');
    await expect.poll(async () => (await box()).y, { timeout: 3000 }).toBeGreaterThanOrEqual(await dockTop());
    await page.waitForTimeout(400);
    expect((await box()).y).toBeGreaterThanOrEqual(await dockTop());
    await expect(island).toBeInViewport();
  };

  // A tap on the dimmed page: closes, and the feed under it is not opened.
  await open();
  await page.touchscreen.tap(200, 300);
  await gone();
  await expect(page.locator('[aria-label="Feed topics"]')).toHaveCount(1);
  await expect(island).toContainText('All');
  await page.waitForTimeout(500);

  // A tap on the header, above the dimmed page.
  await open();
  await page.touchscreen.tap(200, 20);
  await gone();
  await page.waitForTimeout(500);

  // A swipe down on the dimmed page.
  await open();
  await swipeDown(200, 250);
  await gone();
  await page.waitForTimeout(500);

  // A swipe down that starts on a topic inside the grid: no topic is chosen.
  await open();
  const b = await box();
  await swipeDown(b.x + b.width / 2, b.y + 60);
  await page.waitForTimeout(300);
  await swipeDown(b.x + b.width / 2, b.y + 60);
  await gone();
  await expect(island).toContainText('All');
});

// Owner 2026-12-18: "Explore more feeds" goes straight to Discover's Feeds tab.
test('"Explore more feeds" in My Feeds opens the Feeds tab of the Discover page', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('My Feeds', { exact: true }).first().click();
  await expect(page.getByText('Explore more feeds').first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByText('Explore more feeds').first().click();
  await expect(page.locator('[data-feeds-island]')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'feeds', exact: true })).toContainText('feeds');
});

// Owner 2026-12-21: in Manage, the grip moves a feed at once (no long press), the moving row keeps its size, and pinning
// a feed far down the list sends it up to Pinned while the view stays where it was.
test('My Feeds → Manage: the grip drags at once, the row keeps its size and stays in its group; pinning keeps the view', async ({ page }) => {
  const uris = Array.from({ length: 16 }, (_, i) => `at://${BOB.did}/app.bsky.feed.generator/f${i}`);
  const { state } = await mockBluesky(page);
  state.preferences = [{ $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: uris.map((value, i) => ({ id: `f${i}`, type: 'feed', value, pinned: i < 4 })) }];
  await page.route(/app\.bsky\.feed\.getFeedGenerators\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const feeds = uris.map((uri, i) => ({
      $type: 'app.bsky.feed.defs#generatorView', uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feed.mock.test',
      creator: BOB, displayName: `Feed ${i}`, description: 'A feed', likeCount: 1, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
    }));
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds }) });
  });
  await page.goto('/');
  await expect(page.getByText('Feed 0').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('My Feeds', { exact: true }).first().click();
  await expect(page.getByText('Explore more feeds').first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  const order = () => page.locator('[data-feed-row]').evaluateAll((rows) => rows.map((r) => r.textContent!.match(/Feed \d+/)![0]));
  const row = (name: string) => page.locator('[data-feed-row]').filter({ hasText: new RegExp(`^${name}A feed`) });
  expect((await order()).slice(0, 4)).toEqual(['Feed 0', 'Feed 1', 'Feed 2', 'Feed 3']);

  // Drag Feed 0 down: it moves with the first finger movement, keeping its width and height.
  const before = (await row('Feed 0').boundingBox())!;
  const grip = (await page.getByRole('button', { name: 'Move Feed 0' }).boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 30);
  const moving = (await row('Feed 0').boundingBox())!;
  expect(moving.y - before.y).toBeGreaterThan(25);
  expect(Math.abs(moving.width - before.width)).toBeLessThan(1);
  expect(Math.abs(moving.height - before.height)).toBeLessThan(1);
  // Far down: it stops at the end of Pinned, never into More Feeds.
  for (let i = 1; i <= 12; i++) await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 30 + i * 30);
  const lastPinned = (await row('Feed 3').boundingBox())!;
  expect((await row('Feed 0').boundingBox())!.y).toBeLessThanOrEqual(lastPinned.y + before.height + 8);
  await page.mouse.up();
  await expect.poll(async () => (await order()).slice(0, 5)).toEqual(['Feed 1', 'Feed 2', 'Feed 3', 'Feed 0', 'Feed 4']);

  // Pin Feed 12, far down: it goes up to Pinned and the feeds around it stay where they were on the screen.
  await row('Feed 13').scrollIntoViewIfNeeded();
  const next = (await row('Feed 13').boundingBox())!.y;
  await page.getByRole('button', { name: 'Pin Feed 12' }).click();
  await expect(page.getByRole('button', { name: 'Unpin Feed 12' })).toBeVisible();
  expect((await order()).slice(0, 5)).toEqual(['Feed 1', 'Feed 2', 'Feed 3', 'Feed 0', 'Feed 12']);
  expect(Math.abs((await row('Feed 13').boundingBox())!.y - next)).toBeLessThan(2);
});

// Owner 2026-12-30: the Stories button stays; inside there is only a "Coming soon" (Bluesky has no stories). The feed waits behind.
test('Stories only says "Coming soon": no menu, the feed waits where it was; back or another tab of the pill return', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  const feed = page.locator('.snap-y').first();
  await feed.evaluate((el) => { el.scrollTop = el.clientHeight; });
  await page.waitForTimeout(600);
  const at = await feed.evaluate((el) => el.scrollTop);
  expect(at).toBeGreaterThan(0);
  const button = page.getByRole('button', { name: 'Stories' });
  const screen = page.locator('[data-stories]');
  await expect(screen).toHaveCount(0);
  await button.click();
  await expect(screen).toContainText('Coming soon');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-active]').filter({ visible: true })).toHaveCount(0);
  // Again, the dock's button and the arrows: nothing opens, nothing moves.
  await button.click();
  await page.locator('div[class*="z-[66]"] button').first().click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[role="listbox"]').filter({ visible: true })).toHaveCount(0);
  await expect(screen).toBeVisible();
  await page.evaluate(() => { history.back(); });
  await expect(screen).toHaveCount(0);
  await expect.poll(() => feed.evaluate((el) => el.scrollTop)).toBe(at);
  await expect(page.locator('[data-active]').filter({ visible: true })).toHaveCount(1);
  await button.click();
  await expect(screen).toBeVisible();
  await pill(page).getByRole('button', { name: /Mock Photos/ }).click();
  await expect(screen).toHaveCount(0);
  await expect.poll(() => feed.evaluate((el) => el.scrollTop)).toBe(at);
});

// Owner 2026-12-31: Popular from more to fewer likes. Bluesky's pages come in another order: the second had feeds with more likes.
test('Popular goes from more to fewer likes, whatever page they came in; more feeds never move what is on screen', async ({ page }) => {
  await mockBluesky(page);
  const gen = (i: number, likeCount: number) => ({
    $type: 'app.bsky.feed.defs#generatorView', uri: `at://did:plc:bobmock/app.bsky.feed.generator/f${i}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feeds.mock.test',
    creator: BOB, displayName: `Feed ${i}`, description: 'words', likeCount, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {},
  });
  const pages: Record<string, { feeds: unknown[]; cursor?: string }> = {
    '': { feeds: Array.from({ length: 30 }, (_, i) => gen(i, (i * 7) % 30 + 100)), cursor: 'p2' },
    p2: { feeds: [gen(100, 5000), ...Array.from({ length: 20 }, (_, i) => gen(101 + i, i))], cursor: 'p3' },
    p3: { feeds: [gen(200, 9000), gen(201, 50), gen(100, 5000)] },
  };
  let hold = true;
  await page.route(/getPopularFeedGenerators/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const cursor = new URL(route.request().url()).searchParams.get('cursor') ?? '';
    while (cursor === 'p3' && hold) await new Promise((r) => setTimeout(r, 50));
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(pages[cursor]) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  const cards = page.locator('[data-section-title="popular"] + div [data-feed-card]');
  const likes = () => cards.evaluateAll((all) => all.map((el) => Number(/(\d+) likes/i.exec(el.textContent ?? '')![1])));
  await expect(cards.first()).toContainText('Feed 100');
  const inOrder = async () => { const now = await likes(); expect(now).toEqual([...now].sort((a, b) => b - a)); return now.length; };
  expect(await inOrder()).toBe(47);
  // At the end of the list the next page comes; one of its feeds goes to the top, above what is being looked at.
  await cards.first().evaluate((el) => { const pane = el.closest('.overflow-y-auto')!; pane.scrollTop = pane.scrollHeight - pane.clientHeight - 300; });
  await page.waitForTimeout(400);
  const watched = page.locator('[data-feed-card]').filter({ hasText: 'Feed 112' });
  const before = (await watched.boundingBox())!.y;
  hold = false;
  await expect(cards).toHaveCount(49);
  expect(Math.abs((await watched.boundingBox())!.y - before)).toBeLessThan(1);
  await expect(cards.first()).toContainText('Feed 200');
  await inOrder();
});

// Owner 2026-12-31: three columns cut the creator's name and put the likes in two lines.
test('Discover → Feeds on a big screen: only as many columns as leave the creator whole and the likes in one line', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await mockBluesky(page);
  const names = ['skyfeed-maker.bsky.social', 'bob.mock.test', 'a.very.long.name.of.a.creator.that.never.ends.example-domain.com'];
  await page.route(/getPopularFeedGenerators/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds: Array.from({ length: 9 }, (_, i) => ({
      $type: 'app.bsky.feed.defs#generatorView', uri: `at://did:plc:bobmock/app.bsky.feed.generator/f${i}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:cats.mock.test',
      creator: { ...BOB, handle: names[i % 3] }, displayName: `Feed ${i}`, description: 'A mock feed.', likeCount: 12_345, indexedAt: '2026-01-10T00:00:00.000Z',
    })) }) });
  });
  await page.goto('/');
  await page.locator('[data-side-row="feeds"]').click();
  const cards = page.locator('[data-feed-card]');
  await expect(cards).toHaveCount(9);
  const look = () => cards.evaluateAll((all) => ({
    columns: new Set(all.map((el) => Math.round(el.getBoundingClientRect().x))).size,
    // The creator, then the likes.
    lines: all.map((el) => { const [who, , likes] = [...el.querySelectorAll('h3 ~ div span')] as HTMLElement[]; return { cut: who.scrollWidth > who.clientWidth, tall: likes.getBoundingClientRect().height, whole: likes.scrollWidth <= likes.clientWidth + 1 }; }),
  }));
  for (const [width, columns] of [[1536, 2], [1920, 3], [1280, 2]]) {
    await page.setViewportSize({ width, height: 730 });
    await expect.poll(async () => (await look()).columns, `${width}`).toBe(columns);
    const { lines } = await look();
    lines.forEach((l, i) => {
      expect(l.tall, `${width} likes`).toBeLessThan(18);
      expect(l.whole, `${width} likes`).toBe(true);
      // Only a name longer than any card ends in "…".
      if (i % 3 < 2) expect(l.cut, `${width} ${names[i % 3]}`).toBe(false);
    });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/feeds-${width}.png` });
  }
});

// Owner 2027-01-01: "This feed is empty", as in Bluesky's app, and only when it really is: never while it loads or when it failed.
for (const now of ['empty', 'failed', 'hidden'] as const) test(`a feed with nothing to show says why: ${now}`, async ({ page }) => {
  await mockBluesky(page);
  let answer: () => void = () => {}, works = false;
  const held = new Promise<void>((done) => { answer = done; });
  const words = mockPost('words', BOB, 'Only words');
  await page.route(/app\.bsky\.feed\.get(Feed|Timeline)\?/, async (route) => {
    if (route.request().method() === 'OPTIONS' || works) return route.fallback();
    await held;
    const reply = (status: number, body: unknown) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
    return now === 'failed' ? reply(502, { error: 'UpstreamFailure', message: 'feed unavailable' }) : reply(200, { feed: now === 'hidden' ? [{ post: words }] : [] });
  });
  await page.goto('/');
  const empty = page.locator('[data-feed-empty]');
  await page.waitForTimeout(1500);
  await expect(empty).toHaveCount(0); // still loading
  answer();
  if (now === 'failed') {
    await expect(page.getByText('Failed to load feed')).toBeVisible({ timeout: 15000 });
    await expect(empty).toHaveCount(0);
  } else {
    await expect(empty).toContainText(now === 'empty' ? 'This feed is empty' : 'Its posts are hidden by your settings');
    if (now === 'hidden') await expect(empty).not.toContainText('This feed is empty');
    await expect(page.getByText('Failed to load feed')).toHaveCount(0);
  }
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/feed-${now}.png` });
  if (now !== 'empty') return;
  // It has posts again: pulling down brings them.
  works = true;
  const box = (await empty.boundingBox())!, x = box.x + box.width / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] });
  await touch('touchStart', 250);
  for (let y = 270; y <= 560; y += 20) { await touch('touchMove', y); await page.waitForTimeout(16); }
  await touch('touchEnd');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect(empty).toHaveCount(0);
});
