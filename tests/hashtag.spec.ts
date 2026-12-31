import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// The menu a tap on a #hashtag opens (components/drawers/HashtagMenu.tsx, owner 2026-12-25, design "B",
// docs/history/design/hashtag-menu/options-1.png).

const TEXT = 'First light over the valley #landscape';
const image = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/valley.svg', fullsize: 'https://img.mock.test/valley-full.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] };
const menu = (page: Page) => page.locator('[data-hashtag-menu]');
const row = (page: Page, id: string) => menu(page).locator(`[data-hashtag-row="${id}"]`);
/** The phone's back button (see backNavigation.ts: on Android the steps are close watchers, not history entries). */
const back = (page: Page) => page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const searchBox = (page: Page) => page.getByRole('textbox', { name: 'Search' });

/** Home on a post by `author` with a hashtag, and its menu open. */
const openMenu = async (page: Page, author: any = BOB) => {
  const { state } = await mockBluesky(page);
  const valley = mockPost('valley', author, TEXT, image);
  const at = TEXT.indexOf('#');
  (valley.record as any).facets = [{ index: { byteStart: at, byteEnd: TEXT.length }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'landscape' }] }];
  const feed = { feed: [valley, mockPost('next', BOB, 'The post after it', image)].map((post) => ({ post })) };
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: feed }));
  await page.route(/app\.bsky\.actor\.getProfile\b/, (route) => route.request().method() !== 'GET' || !/testuser2|bob/.test(route.request().url()) ? route.fallback()
    : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { ...BOB, description: 'Hills. #Landscape', followersCount: 3, followsCount: 2, postsCount: 1 } }));
  await page.goto('/');
  await page.getByText('#landscape').first().click();
  await expect(menu(page)).toBeInViewport();
  await page.waitForTimeout(500);
  return state;
};

test('four boxes, in order; words on the left, icons on the right, all of one colour', async ({ page }) => {
  await openMenu(page);
  const groups = await menu(page).locator('[data-hashtag-group]').evaluateAll((gs) => gs.map((g) => [...g.querySelectorAll('button')].map((b) => b.textContent)));
  expect(groups).toEqual([['See #landscape posts', 'See #landscape posts by @bob.mock.test'], ['Post with #landscape'], ['Copy #landscape'], ['Mute #landscape']]);
  const icons = await menu(page).locator('button svg').evaluateAll((els) => els.map((el) => ({ x: Math.round(el.getBoundingClientRect().x), color: getComputedStyle(el).color })));
  expect(new Set(icons.map((i) => i.x)).size).toBe(1);
  expect(new Set(icons.map((i) => i.color)).size).toBe(1);
  expect(icons[0].x).toBeGreaterThan(page.viewportSize()!.width * 0.75);
});

test('"See posts" opens the search on Posts; back returns to the post', async ({ page }) => {
  await openMenu(page);
  await row(page, 'posts').click();
  await expect(searchBox(page)).toHaveValue('#landscape');
  await expect(page.locator('[data-search-filters]').getByRole('radio', { name: 'Posts' })).toHaveAttribute('aria-checked', 'true');
  await expect(menu(page)).toHaveCount(0);
  await back(page);
  await expect(page.getByText('First light over the valley').first()).toBeInViewport();
  await expect(menu(page)).toHaveCount(0);
});

test('"by @user" searches only that account\'s posts with the hashtag', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (/feed\.searchPosts/.test(r.url()) && r.method() === 'GET') asked.push(new URL(r.url()).searchParams.get('q') ?? ''); });
  await openMenu(page);
  await row(page, 'by-user').click();
  await expect(searchBox(page)).toHaveValue('from:bob.mock.test #landscape');
  await expect.poll(() => asked).toContain('from:bob.mock.test #landscape');
});

test('on my own post it says "See my … posts"', async ({ page }) => {
  await openMenu(page, ALICE);
  await expect(row(page, 'by-user')).toHaveText('See my #landscape posts');
});

test('"Post with" opens the composer in text mode with the hashtag written; the next post starts empty', async ({ page }) => {
  await openMenu(page);
  await row(page, 'post').click();
  await expect(page.locator('[data-composer-text]')).toHaveValue('#landscape ');
  await expect(menu(page)).toHaveCount(0);
  await page.locator('[data-composer]').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: /Discard/ }).click();
  await expect(page.locator('[data-composer]')).toHaveCount(0);
  await dock(page, 2).click();
  await expect(page.locator('[data-composer]')).toBeVisible();
  await expect(page.locator('[data-composer-text]')).toHaveCount(0);
});

test('"Copy" copies it, says so and closes', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openMenu(page);
  await row(page, 'copy').click();
  await expect(row(page, 'copy')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('#landscape');
  await expect(menu(page)).toHaveCount(0);
});

test('"Mute" mutes the hashtag on Bluesky and its posts leave the feed; then it offers "Unmute"', async ({ page }) => {
  const state = await openMenu(page);
  const muted = () => (state.preferences.find((p: any) => p.$type === 'app.bsky.actor.defs#mutedWordsPref') as any)?.items.map((w: any) => [w.value, w.targets]) ?? [];
  await row(page, 'mute').click();
  await expect.poll(muted).toEqual([['landscape', ['tag']]]);
  await expect(page.getByText('#landscape muted')).toBeVisible();
  await expect(page.getByText('First light over the valley')).toHaveCount(0);
  await expect(page.getByText('The post after it').first()).toBeInViewport();
  // The same hashtag where muted posts still show: in someone's description.
  await page.getByText('bob.mock.test').first().click();
  await page.getByText('#Landscape', { exact: true }).filter({ visible: true }).first().click();
  await expect(row(page, 'mute')).toHaveText('Unmute #Landscape');
  await page.waitForTimeout(500);
  await row(page, 'mute').click();
  await expect.poll(muted).toEqual([]);
});

test('back and Escape close only the menu', async ({ page }) => {
  await openMenu(page);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await page.getByText('#landscape').first().click();
  await expect(menu(page)).toBeInViewport();
  await page.waitForTimeout(500);
  await back(page);
  await expect(menu(page)).toHaveCount(0);
  await expect(page.getByText('First light over the valley').first()).toBeInViewport();
});

test('in a post opened inside Search: the results take its place, and it is searched there', async ({ page }) => {
  await openMenu(page);
  const found = mockPost('found', ALICE, 'Another #valley', image);
  await page.route(/app\.bsky\.feed\.searchPosts/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { posts: [found, mockPost('found2', BOB, 'One more', image)] } }));
  await row(page, 'posts').click();
  // Once its picture has come in: clicking one that still moves, Playwright scrolls the pages by itself too.
  await expect(page.locator('[data-search-result="post"]').first()).toBeInViewport();
  await expect(page.locator('[data-search-result][data-tile-state]')).toHaveCount(0);
  await page.locator('[data-search-result="post"] img').first().click();
  const tag = page.locator('.line-clamp-3').getByText('#valley');
  // Once the post is in its place: looking for a word that still moves, Playwright scrolls the pages by itself, back to Home.
  await expect(tag).toBeInViewport();
  await page.waitForTimeout(700);
  await tag.click();
  await expect(row(page, 'posts')).toHaveText('See #valley posts');
  await page.waitForTimeout(500);
  await row(page, 'posts').click();
  await expect(searchBox(page)).toHaveValue('#valley');
  await expect(tag).toHaveCount(0);
  await expect(page.locator('[data-search-result="post"]').first()).toBeInViewport();
});

// Owner 2026-12-25: the dock said Explore, but the post still covered the search.
test('in a post opened in a profile: the search is what shows, back returns to the post; the dock leaves it too', async ({ page }) => {
  await mockBluesky(page);
  const feed = { feed: [mockPost('mine', ALICE, TEXT, image), mockPost('mine2', ALICE, 'The one after', image)].map((post) => ({ post })) };
  await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: feed }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await dock(page, 4).click();
  await page.waitForTimeout(800);
  await page.locator('[data-profile-tile]').first().click();
  const tag = page.locator('.line-clamp-3').getByText('#landscape');
  await tag.click();
  await expect(menu(page)).toBeInViewport();
  await page.waitForTimeout(500);
  await row(page, 'posts').click();
  await expect(searchBox(page)).toHaveValue('#landscape');
  await expect(tag).not.toBeInViewport();
  // Really on top: a result can be tapped.
  await page.locator('[data-search-result="post"]').first().click({ trial: true });
  await back(page);
  await expect(tag).toBeInViewport();
  await expect(menu(page)).toHaveCount(0);
  await dock(page, 0).click();
  await expect(tag).not.toBeInViewport();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
});
