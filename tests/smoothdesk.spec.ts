import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, BOB } from './mockBluesky';

// Big screens (docs/specs/desktop.md, *Drawers* and *Pages*; owner 2026-12-31): a drawer that changes its view or its height stays
// in the middle of the window, and Discover's section being left is drawn until it has gone.

test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false });

const NATURE = 'at://did:plc:bobmock/app.bsky.feed.generator/nature';
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const openApp = async (page: Page) => {
  await mockBluesky(page, { runningClock: true });
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
  const answer = (re: RegExp, body: unknown) => page.route(re, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(body) }));
  const feed = { $type: 'app.bsky.feed.defs#generatorView', uri: NATURE, cid: CID, did: 'did:web:skyfeed.me', creator: BOB, displayName: 'Nature Pics', description: 'Nature.', likeCount: 41, indexedAt: '2024-01-10T00:00:00.000Z', labels: [], viewer: {} };
  await answer(/getPopularFeedGenerators/, { feeds: [feed] });
  await answer(/app\.bsky\.feed\.getFeedGenerator\?/, { view: feed, isOnline: true, isValid: true });
  await answer(/com\.atproto\.repo\.getRecord\?.*generator/, { uri: NATURE, cid: CID, value: {
    $type: 'app.bsky.feed.generator', did: 'did:web:skyfeed.me', displayName: 'Nature Pics', createdAt: '2024-01-05T00:00:00.000Z',
    skyfeedBuilder: { blocks: [{ type: 'input', inputType: 'firehose' }, { type: 'regex', value: 'tree|flower|bird', target: 'text' }, { type: 'remove', subject: 'item', value: 'reply' }, { type: 'sort', sortType: 'created_at', sortDirection: 'desc' }] },
  } });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
};

/** What `read` (a function, as text) says on every frame, from now until `ms` later. */
const everyFrame = (page: Page, read: string, ms = 1200): Promise<number[][]> => page.evaluate(([read, ms]) => new Promise((done) => {
  const look = new Function(`return (${read})()`), seen: number[][] = [], from = performance.now();
  const step = () => { seen.push(look()); if (performance.now() - from < Number(ms)) requestAnimationFrame(step); else done(seen); };
  requestAnimationFrame(step);
}), [read, ms] as const) as Promise<number[][]>;

test('a drawer that changes its view or its height stays in the middle, growing little by little', async ({ page }) => {
  await openApp(page);
  await page.locator('[data-side-row="feeds"]').first().click();
  await page.locator('div', { hasText: /^Nature Pics/ }).getByTitle('Feed Info').first().click();
  const sheet = page.getByRole('dialog', { name: 'Feed details' });
  await expect(sheet.locator('[data-feed-stats]')).toContainText('Jan 2024');
  await page.waitForTimeout(700);
  const place = `() => { const b = document.querySelector('[role="dialog"][aria-label="Feed details"]').getBoundingClientRect(); return [b.top + b.height / 2, b.height]; }`;
  const goesSmoothly = async (what: string, act: () => Promise<void>) => {
    const watching = everyFrame(page, place);
    await act();
    const frames = await watching;
    const heights = frames.map((f) => f[1]);
    expect(Math.abs(heights.at(-1)! - heights[0]), `${what} changes its height: ${heights.map(Math.round).join(" ")}`).toBeGreaterThan(20);
    expect(Math.max(...frames.map((f) => Math.abs(f[0] - 400))), `${what}: off the middle`).toBeLessThan(1.5);
    expect(new Set(heights.map(Math.round)).size, `${what}: the heights it goes through`).toBeGreaterThan(4);
  };
  await goesSmoothly('Show details', () => sheet.getByRole('button', { name: /Show details/ }).click());
  await goesSmoothly('a rule', () => sheet.locator('[data-feed-words="only"]').click());
  await goesSmoothly('back', () => sheet.getByRole('button', { name: 'Back' }).click());
});

test('Discover: some section fills the page at every instant, also when another tab is chosen half way, on a slow computer', async ({ page }) => {
  await openApp(page);
  await page.locator('[data-side-row="explore"]').first().click();
  await expect(page.locator('[data-explore-grid] img').first()).toBeVisible();
  await page.waitForTimeout(900);
  const slow = await page.context().newCDPSession(page);
  await slow.send('Emulation.setCPUThrottlingRate', { rate: 3 });
  // How much of the page's width no drawn section covers (0 to 1), and where the first section is.
  const uncovered = `() => { const all = [...document.querySelector('[data-people-pane]').parentElement.children].filter((e) => e.matches('[data-pull-pane]'));
    const page = all[0].parentElement.getBoundingClientRect(); let bare = 0;
    const spans = all.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.getBoundingClientRect().left);
    for (let x = page.left + 12; x < page.right; x += 24) if (!spans.some((left) => left <= x + 4 && left + page.width >= x - 4)) bare += 24;
    return [bare / page.width, all[0].getBoundingClientRect().left]; }`;
  const watching = everyFrame(page, uncovered, 5200);
  // Of all paces: done, half way, just begun.
  await page.evaluate(async () => {
    const tab = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((e) => e.textContent?.trim() === name)!;
    for (const [name, wait] of [['Feeds', 700], ['Trends', 150], ['Explore', 80], ['People', 200], ['Explore', 40], ['Feeds', 120], ['People', 700], ['Explore', 700], ['Trends', 60], ['People', 250], ['Feeds', 700]] as const) {
      tab(name).click();
      await new Promise((go) => setTimeout(go, wait));
    }
  });
  const frames = await watching;
  expect(new Set(frames.map((f) => Math.round(f[1]))).size, 'places the strip goes through').toBeGreaterThan(10);
  expect(Math.max(...frames.map((f) => f[0])), 'part of the page with no section').toBeLessThan(0.03);
  // At rest: only the section chosen can be reached, and the loading signs of the others are still.
  expect(await page.locator('[data-people-pane]').evaluate((e) => [...e.parentElement!.children].filter((p) => p.matches('[data-pull-pane]')).map((p) => (p as HTMLElement).inert))).toEqual([true, false, true, true]);
  await expect(page.locator('[data-pane-resting]')).toHaveCount(3);
});

// Owner 2026-12-31: "the tabs of Discover go black at random". The light behind the app was given up when Home was left before
// it was painted, and nothing painted it again.
for (const [when, wait] of [['before the feed is there', 900], ['as soon as its first post is there', 0]] as const) {
  test(`the light behind the app comes also when Home is left ${when}`, async ({ page }) => {
    if (wait) await page.route(/app\.bsky\.feed\.get(Timeline|Feed)\b/, async (route) => { await new Promise((go) => setTimeout(go, wait)); await route.fallback(); });
    await page.addInitScript((soon) => {
      const look = () => {
        const row = document.querySelector<HTMLElement>('[data-side-row="feeds"]');
        if (row && (!soon || document.querySelector('[data-active]'))) row.click(); else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }, !wait);
    // How bright a corner of the page is, under everything.
    const light = async () => {
      const shot = (await page.screenshot({ clip: { x: 1180, y: 500, width: 8, height: 8 } })).toString('base64');
      return page.evaluate(async (png) => {
        const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
        return Math.max(...g.getImageData(4, 4, 1, 1).data.slice(0, 3));
      }, shot);
    };
    await mockBluesky(page, { runningClock: true });
    await page.goto('/');
    await expect(page.getByRole('tab', { name: 'Feeds', exact: true }).first()).toBeVisible();
    await expect.poll(light).toBeGreaterThan(12);
  });
}
