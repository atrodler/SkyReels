import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE } from './mockBluesky';

// Owner 2026-12-31: going back to Following was often black: the app thought it was on the post it had been on, with the
// list at its top, so the first post wasn't drawn until a scroll; pulling to refresh changed nothing.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const list = (name: string, count: number, text = false) => Array.from({ length: count }, (_, i) => ({ post: mockPost(`${name}${i}`, ALICE, `${name} number ${i}`, text ? undefined : {
  $type: 'app.bsky.embed.images#view', images: [{ thumb: `https://img.mock.test/${name}${i}.png`, fullsize: `https://img.mock.test/${name}${i}.png`, alt: '', aspectRatio: { width: 900, height: 1200 } }],
}, i) }));
const tab = (page: Page, n: number) => page.locator('button[aria-haspopup="listbox"]').nth(n);
const feedOf = (page: Page) => page.locator('div.overflow-y-scroll.snap-y').first();

const start = async (page: Page, later: (cursor: string | null) => object) => {
  await mockBluesky(page, { runningClock: true });
  let again = false;
  await page.route(/feed\.getTimeline\b/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    if (again) await new Promise((go) => setTimeout(go, 300));
    const body = again ? later(cursor) : { feed: list('old', 9) };
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await tab(page, 0).click();
  await expect(page.getByText('old number 0').first()).toBeInViewport();
  await feedOf(page).evaluate((el) => el.scrollTo({ top: 7 * el.clientHeight, behavior: 'instant' }));
  await expect(page.getByText('old number 7').first()).toBeInViewport();
  await tab(page, 1).click();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
  again = true;
};
/** The post under the finger is drawn, and it is the one the app takes for the one on screen. */
const showsAPost = (page: Page) => expect.poll(() => feedOf(page).evaluate((el) => {
  const at = Math.round(el.scrollTop / el.clientHeight);
  return !!el.children[at]?.matches('[data-active]') || !!el.children[at]?.querySelector('[data-active]');
}));

for (const [what, later] of [
  ['with fewer posts than before', () => ({ feed: list('new', 3) })],
  ['with a first page that has nothing to show', (cursor: string | null) => cursor ? { feed: list('new', 4) } : { feed: list('text', 5, true), cursor: 'two' }],
] as [string, (cursor: string | null) => object][]) {
  test(`coming back to Following ${what}: the post on screen is drawn at once`, async ({ page }) => {
    await start(page, later);
    await tab(page, 0).click();
    await expect(page.getByText(/new number/).first()).toBeAttached();
    await showsAPost(page).toBe(true);
    await page.waitForTimeout(400);
    await showsAPost(page).toBe(true);
  });
}

test('new posts above while coming back to Following: at its top, the newest one; further down, the same post', async ({ page }) => {
  let news: object[] = [];
  await start(page, () => ({ feed: [...news, ...list('old', 9)] }));
  news = list('new', 5);
  const at = () => feedOf(page).evaluate((el) => el.scrollTop / el.clientHeight);
  await tab(page, 0).click();
  await expect.poll(at).toBe(12);
  await expect(page.getByText('old number 7').first()).toBeInViewport();
  await showsAPost(page).toBe(true);
  // At the top: the browser's scroll-snap took the list to any place between the new posts and the old one.
  await page.waitForTimeout(700);
  await feedOf(page).evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page.getByText('new number 0').first()).toBeInViewport();
  await tab(page, 1).click();
  await page.waitForTimeout(500);
  news = [...list('newer', 5), ...news];
  await tab(page, 0).click();
  await expect(page.getByText('newer number 0').first()).toBeInViewport();
  await page.waitForTimeout(700);
  expect(await at()).toBe(0);
  await expect(page.getByText('newer number 0').first()).toBeInViewport();
  await showsAPost(page).toBe(true);
});

test('coming back to Following with its posts still there: on the post it was on', async ({ page }) => {
  await start(page, () => ({ feed: list('old', 9) }));
  await tab(page, 0).click();
  await expect(page.getByText('old number 7').first()).toBeInViewport();
  await page.waitForTimeout(700);
  await expect(page.getByText('old number 7').first()).toBeInViewport();
  await showsAPost(page).toBe(true);
});
