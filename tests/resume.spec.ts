import { test, expect } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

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

// The device keeps lists with their first page only, but the resumed feed up to the post on screen and one
// more page (index.tsx).
test('a long feed: only the pages needed to come back are saved, and it comes back', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  const PAGES = 4, SIZE = 10;
  await page.route(/app\.bsky\.feed\.(getFeed|getTimeline)\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const cursor = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
    const feed = Array.from({ length: SIZE }, (_, i) => {
      const n = cursor * SIZE + i;
      const embed = { $type: 'app.bsky.embed.images#view', images: [{ thumb: `https://img.mock.test/long-${n}.svg`, fullsize: `https://img.mock.test/long-${n}.svg`, alt: '', aspectRatio: { width: 4, height: 5 } }] };
      return { post: mockPost(`long${n}`, n % 2 ? BOB : ALICE, `Long feed post ${n}.`, embed, 10 + n) };
    });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ feed, cursor: cursor + 1 < PAGES ? String(cursor + 1) : undefined }) });
  });
  await page.goto('/');
  await expect(page.getByText('Long feed post 0.').first()).toBeVisible();
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  // Down to page 3 (so 3–4 pages are loaded), then back up to post 5, on page 1.
  for (let i = 1; i <= 25; i++) {
    await feed.evaluate((el, i) => el.scrollTo({ top: i * el.clientHeight }), i);
    await page.waitForTimeout(150);
  }
  await expect(page.getByText('Long feed post 25.').first()).toBeInViewport();
  await feed.evaluate((el) => el.scrollTo({ top: 5 * el.clientHeight }));
  await expect(page.getByText('Long feed post 5.').first()).toBeInViewport();
  // Saved on the device a moment later (throttled): wait for it, longer when the machine is busy.
  const saved = () => page.evaluate(() => new Promise<any>((resolve) => {
    const open = indexedDB.open('keyval-store');
    open.onsuccess = () => {
      const req = open.result.transaction('keyval').objectStore('keyval').get('skyreels_query_cache:' + localStorage.getItem('SKYREELS_ACTIVE_DID'));
      req.onsuccess = () => resolve(req.result ? JSON.parse(req.result).clientState.queries
        .filter((q: any) => Array.isArray(q.state?.data?.pages))
        .map((q: any) => ({ key: q.queryKey.join(' '), pages: q.state.data.pages.length })) : []);
    };
  }));
  // The feed on screen (Mock Photos): up to post 5's page and one more. Every other list: its first page.
  const expected = (q: any) => (q.key.endsWith('/photos') ? 2 : 1);
  await expect.poll(async () => {
    const list = await saved();
    return list.some((q: any) => q.key.endsWith('/photos')) && list.every((q: any) => q.pages === expected(q));
  }, { timeout: 10_000 }).toBe(true);
  for (const q of await saved()) expect(q.pages, q.key).toBe(expected(q));

  await page.reload();
  await expect(page.getByText('Long feed post 5.').first()).toBeInViewport();
});

// Owner 2026-12-16 (the app got slow after a while): what belongs to one post (its social pill, its same-author
// thread, its comments) is never saved on the device; saved, it grew with every post seen and made each save slow.
test('what belongs to one post is not saved on the device, however many posts are seen', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (let i = 1; i <= 4; i++) {
    await feed.evaluate((el, i) => el.scrollTo({ top: i * el.clientHeight }), i);
    await page.waitForTimeout(400);
  }
  const savedKinds = () => page.evaluate(() => new Promise<string[]>((resolve) => {
    const open = indexedDB.open('keyval-store');
    open.onsuccess = () => {
      const req = open.result.transaction('keyval').objectStore('keyval').get('skyreels_query_cache:' + localStorage.getItem('SKYREELS_ACTIVE_DID'));
      req.onsuccess = () => resolve(req.result ? [...new Set<string>(JSON.parse(req.result).clientState.queries.map((q: any) => String(q.queryKey[0])))] : []);
    };
  }));
  await expect.poll(async () => (await savedKinds()).includes('timeline'), { timeout: 10_000 }).toBe(true);
  await page.waitForTimeout(2000); // the next save (at most once a second)
  const kinds = await savedKinds();
  for (const kind of ['postSocial', 'selfThread', 'postComments']) expect(kinds, kind).not.toContain(kind);
});
