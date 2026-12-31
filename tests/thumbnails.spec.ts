import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

/** How a grid's thumbnails load (src/hooks/useTileReveal.ts): a wave over empty boxes, then the pictures in order. */

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PAGE = 30;
const picture = (id: string) => ({ $type: 'app.bsky.embed.images#view', images: [{ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}-full.svg`, alt: '', aspectRatio: { width: 900, height: 1200 } }] });
const posts = (author: typeof ALICE, from: number) => Array.from({ length: PAGE }, (_, i) => mockPost(`t${from + i}`, author, `Post ${from + i}`, picture(`t${from + i}`), from + i));

/** Pages of posts whose pictures take what `wait` says, and a diary of the tiles as each one starts to come in. */
const open = async (page: Page, wait: (n: number) => number, pageWait = 0) => {
  await mockBluesky(page, { runningClock: true });
  const answer = (key: 'feed' | 'posts', author: typeof ALICE) => async (route: any) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const at = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
    if (at) await new Promise((r) => setTimeout(r, pageWait));
    const list = posts(author, at * PAGE);
    await route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ [key]: key === 'feed' ? list.map((post) => ({ post })) : list, cursor: at < 2 ? String(at + 1) : undefined }) });
  };
  await page.route(/feed\.getAuthorFeed\?/, answer('feed', ALICE));
  await page.route(/feed\.searchPosts\?/, answer('posts', BOB));
  await page.route(/img\.mock\.test\/t\d+\.svg/, async (route) => {
    const n = Number(route.request().url().match(/t(\d+)\.svg/)![1]);
    const ms = wait(n);
    if (ms === Infinity) return;
    await new Promise((r) => setTimeout(r, ms));
    await route.fulfill({ headers: CORS, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="120"><rect width="90" height="120" fill="hsl(${n * 31} 60% 45%)"/></svg>` }).catch(() => {});
  });
  await page.addInitScript(() => {
    const w = window as any;
    w.diary = [];
    new MutationObserver((all) => { for (const m of all) {
      const el = m.target as HTMLElement;
      if (el.dataset.tileState !== 'in' || m.oldValue === 'in') continue;
      const grid = el.parentElement!;
      const seen = [...grid.children].filter((c) => { const b = c.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; });
      w.diary.push({ n: [...grid.children].indexOf(el), at: performance.now(), missing: seen.filter((c) => { const i = c.querySelector<HTMLImageElement>('img[data-tile-photo]'); return i && !i.naturalWidth; }).length });
    } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-tile-state'], attributeOldValue: true });
  });
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
};
const dock = (page: Page, n: number) => page.locator('div[class*="z-[66]"] button').nth(n);
const diary = (page: Page) => page.evaluate(() => (window as any).diary as { n: number; at: number; missing: number }[]);
const waiting = (page: Page, grid: string) => page.locator(`${grid} [data-tile-state="wait"][data-tile-on-screen]`);
const inOrder = (list: { n: number }[]) => expect(list.map((d) => d.n)).toEqual(list.map((d) => d.n).sort((a, b) => a - b));
const PROFILE = '[data-profile-tab-content]';

test('a profile: no picture comes in until all on screen are there, then one after another from the first', async ({ page }) => {
  // The first ones are the last to arrive.
  await open(page, (n) => Math.max(200, 1500 - n * 100));
  await dock(page, 4).click();
  await expect(waiting(page, PROFILE).first()).toBeAttached();
  await expect.poll(() => waiting(page, PROFILE).count(), { timeout: 10_000 }).toBe(0);
  const list = await diary(page);
  expect(list.length).toBeGreaterThan(5);
  expect(list[0].n).toBe(0);
  expect(list[0].missing).toBe(0);
  inOrder(list);
  expect(list[3].at - list[0].at).toBeGreaterThan(150);
  // Once in, a tile is as if nothing had happened.
  await expect(page.locator(`${PROFILE} [data-profile-tile]`).first()).not.toHaveAttribute('data-tile-state');
});

test('the boxes on screen carry the wave, later the further they are, and it goes on from the empty box to the tile', async ({ page }) => {
  await open(page, () => 2500);
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  await page.route(/feed\.getAuthorFeed\?/, async (route) => { await held; await route.fallback(); });
  await dock(page, 4).click();
  const wave = (el: string) => page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].slice(0, 5).map((e) => {
    const a = document.getAnimations().find((x) => (x.effect as KeyframeEffect).target === e && (x as CSSAnimation).animationName === 'tile-wave');
    return a ? (a.effect!.getComputedTiming().progress! + 0) - (performance.now() % 2400) / 2400 : null;
  }), el);
  const norm = (v: number) => ((v % 1) + 1) % 1;
  const apart = (a: number, b: number) => { const d = norm(a - b); return Math.min(d, 1 - d); };
  await expect(page.locator(`${PROFILE} [data-tile-box]`).first()).toBeVisible();
  const boxes = await wave(`${PROFILE} [data-tile-box]`);
  expect(boxes.every((b) => b !== null)).toBe(true);
  expect(apart(boxes[0]!, boxes[1]!)).toBeGreaterThan(0.03);
  go();
  await expect(waiting(page, PROFILE).first()).toBeAttached();
  const tiles = await wave(`${PROFILE} [data-tile-state="wait"]`);
  expect(apart(tiles[1]!, boxes[1]!)).toBeLessThan(0.06);
});

test('a picture that never arrives does not hold the others back for ever', async ({ page }) => {
  await open(page, (n) => n === 1 ? Infinity : 100);
  await dock(page, 4).click();
  await expect(waiting(page, PROFILE).first()).toBeAttached();
  await expect.poll(() => waiting(page, PROFILE).count(), { timeout: 10_000 }).toBe(1);
  const list = await diary(page);
  expect(list[0].n).toBe(0);
  inOrder(list);
});

test('going on down: boxes in place of a spinner, and the new posts also in order', async ({ page }) => {
  await open(page, (n) => n < PAGE ? 50 : 900 - (n % 9) * 80, 1200);
  await dock(page, 4).click();
  await expect.poll(async () => (await diary(page)).length, { timeout: 10_000 }).toBeGreaterThan(3);
  const last = page.locator(`${PROFILE} [data-profile-tile]`).nth(PAGE - 1);
  await last.scrollIntoViewIfNeeded();
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 3000);
  await expect(page.locator(`${PROFILE} [data-tile-box]`).first()).toBeVisible();
  await expect.poll(async () => (await diary(page)).filter((d) => d.n >= PAGE).length, { timeout: 10_000 }).toBeGreaterThan(2);
  await expect.poll(() => waiting(page, PROFILE).count(), { timeout: 10_000 }).toBe(0);
  inOrder((await diary(page)).filter((d) => d.n >= PAGE));
});

test('coming back to a profile, the pictures already seen are just there', async ({ page }) => {
  await open(page, () => 50);
  await dock(page, 4).click();
  await expect.poll(async () => (await diary(page)).length, { timeout: 10_000 }).toBeGreaterThan(5);
  await expect(page.locator(`${PROFILE} [data-tile-state="in"]`)).toHaveCount(0);
  const before = await diary(page);
  await dock(page, 0).click();
  await dock(page, 4).click();
  await page.waitForTimeout(600);
  expect((await diary(page)).length).toBe(before.length);
});

test("Search's gallery loads the same way", async ({ page }) => {
  await open(page, (n) => Math.max(100, 1200 - n * 80));
  await dock(page, 1).click();
  await page.getByLabel('Search', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Search' }).fill('photos');
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Posts' }).click();
  await page.evaluate(() => (window as any).diary.length = 0);
  await page.getByRole('button', { name: 'Show as grid' }).click();
  await expect(page.locator('[data-search-tile]').first()).toBeAttached();
  await expect.poll(async () => (await diary(page)).length, { timeout: 10_000 }).toBeGreaterThan(5);
  await expect.poll(() => waiting(page, '[data-search-grid]').count(), { timeout: 10_000 }).toBe(0);
  const list = await diary(page);
  expect(list[0].missing).toBe(0);
  inOrder(list);
});

test("the Library's Saved and Likes load the same way, with boxes before the posts are known", async ({ page }) => {
  await open(page, (n) => Math.max(100, 1300 - (n - 600) * 80));
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  const list = (from: number) => posts(BOB, from);
  await page.route(/bookmark\.getBookmarks/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await held;
    await route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ bookmarks: list(600).map((p) => ({ subject: { uri: p.uri, cid: p.cid }, createdAt: p.indexedAt, item: { ...p, viewer: { bookmarked: true } } })) }) });
  });
  await page.route(/feed\.getActorLikes/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ feed: list(640).map((post) => ({ post })) }) });
  });
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.waitForTimeout(400);
  await page.getByText('Saved', { exact: true }).first().click();
  const library = page.getByRole('dialog', { name: 'Library' });
  await expect(library.locator('[data-tile-box]')).toHaveCount(15);
  await page.waitForTimeout(600);
  go();
  for (const tab of ['Saved', 'Likes']) {
    if (tab === 'Likes') { await page.evaluate(() => (window as any).diary.length = 0); await library.getByRole('tab', { name: 'Likes' }).click(); }
    await expect.poll(async () => (await diary(page)).length, { timeout: 10_000 }).toBeGreaterThan(5);
    await expect.poll(() => waiting(page, `[data-library-grid="${tab}"]`).count(), { timeout: 10_000 }).toBe(0);
    await expect(library.locator('[data-tile-box]')).toHaveCount(0);
    const seen = await diary(page);
    expect(seen[0]).toMatchObject({ n: 0, missing: 0 });
    inOrder(seen);
  }
});

test("Explore's mosaic loads the same way", async ({ page }) => {
  await open(page, () => 0);
  await page.route(/feed\.getFeed\?/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ feed: posts(BOB, 500).map((post) => ({ post })) }) });
  });
  await page.route(/img\.mock\.test\/t5\d\d\.svg/, async (route) => { await new Promise((r) => setTimeout(r, 300 + (Number(route.request().url().match(/t(\d+)/)![1]) * 7919) % 900)); await route.fallback(); });
  await dock(page, 1).click();
  await expect.poll(async () => (await diary(page)).length, { timeout: 15_000 }).toBeGreaterThan(3);
  await expect.poll(() => waiting(page, '[data-explore-grid]').count(), { timeout: 10_000 }).toBe(0);
  const list = await diary(page);
  expect(list[0].missing).toBe(0);
  inOrder(list);
});

// Owner 2026-12-31: often the sharp picture was seen for an instant right before it came in from blurred. Until the phone starts the
// animation (or if it doesn't), what is coming in is hidden and blurred by itself.
test('a picture coming in is hidden until its animation shows it, never sharp first', async ({ page }) => {
  await open(page, () => 60);
  await page.addStyleTag({ content: '[data-tile-state] > * { animation: none !important; }' });
  await page.evaluate(() => {
    const w = window as any;
    w.first = [];
    new MutationObserver((all) => { for (const m of all) {
      const el = m.target as HTMLElement;
      if (el.dataset.tileState !== 'in') continue;
      const c = getComputedStyle(el.querySelector('img[data-tile-photo]')!);
      w.first.push(`${c.opacity} ${c.filter}`);
    } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-tile-state'] });
  });
  await dock(page, 4).click();
  await expect.poll(() => page.evaluate(() => (window as any).first.length)).toBeGreaterThan(5);
  expect(await page.evaluate(() => [...new Set((window as any).first)])).toEqual(['0 blur(14px)']);
  // Once in, it is as it is.
  await expect.poll(() => page.locator('[data-profile-tile] img[data-tile-photo]').first().evaluate((e) => `${getComputedStyle(e).opacity} ${getComputedStyle(e).filter}`)).toBe('1 none');
});

// Owner 2026-12-31: the blur and the wait for the pictures made lists feel slower; option "C" (docs/design/explore-feeds/rows-loading.html).
test('rows come in one right after another as soon as they are known, without blur nor waiting for their pictures; the next time they are just there', async ({ page }) => {
  await open(page, () => 2500);
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  const feed = (n: number) => ({ $type: 'app.bsky.feed.defs#generatorView', uri: `at://did:plc:bobmock/app.bsky.feed.generator/row${n}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:rows.mock.test',
    creator: BOB, displayName: `Row feed ${n}`, description: 'A feed.', avatar: `https://img.mock.test/t${n}.svg`, likeCount: n, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {} });
  await page.route(/feed\.getActorFeeds\?/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await held;
    await route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ feeds: Array.from({ length: 6 }, (_, n) => feed(n)) }) });
  });
  await dock(page, 4).click();
  const tabs = page.locator('[data-profile-tabs-layer] button').filter({ visible: true });
  await tabs.nth(5).click();
  await expect(page.locator(`${PROFILE} .row-box`)).toHaveCount(6);
  await page.evaluate(() => { 
    const w = window as any;
    w.rows = []; w.blurred = 0;
    new MutationObserver((all) => { for (const m of all) {
      const el = m.target as HTMLElement;
      if (el.dataset.rowState !== 'in' || m.oldValue === 'in') continue;
      w.rows.push({ n: [...el.parentElement!.children].indexOf(el), at: performance.now(), picture: el.querySelector('img')?.naturalWidth });
      if ([el, ...el.querySelectorAll('*')].some((e) => getComputedStyle(e).filter.includes('blur'))) w.blurred++;
    } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-row-state'], attributeOldValue: true });
  });
  const come = () => page.evaluate(() => (window as any).rows as { n: number; at: number; picture: number }[]);
  go();
  const rows = page.locator('[data-profile-feed]');
  await expect(rows).toHaveCount(6);
  await expect(page.locator(`${PROFILE} .row-box`)).toHaveCount(0);
  await expect.poll(async () => (await come()).length).toBe(6);
  const list = await come();
  inOrder(list);
  expect(list.map((r) => r.picture)).toEqual([0, 0, 0, 0, 0, 0]);
  expect(list[5].at - list[0].at).toBeLessThan(600); // 90 ms by itself; room for a busy machine
  expect(await page.evaluate(() => (window as any).blurred)).toBe(0);
  await expect(page.locator('[data-profile-feed][data-row-state]')).toHaveCount(0);
  await expect(rows.first().locator('img').first()).toHaveAttribute('data-row-picture', 'wait');
  await expect(rows.first().locator('img').first()).toHaveAttribute('data-row-picture', 'in');
  // Another tab and back: seen already, nothing comes in again.
  await tabs.nth(6).click();
  await tabs.nth(5).click();
  await expect(rows).toHaveCount(6);
  expect((await come()).length).toBe(6);
});
