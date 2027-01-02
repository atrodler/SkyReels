import { test, expect, type Page } from '@playwright/test';
import { openSignIn, mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// Every place has its address in the browser's bar, and opening one goes there (docs/specs/navigation.md, *Addresses*).

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const photo = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: 'Hills', aspectRatio: { width: 1080, height: 1350 } }] };
const linked = mockPost('linked', BOB, 'Opened by its address.', photo);
const address = (page: Page) => page.evaluate(() => location.pathname + location.search + location.hash);
const expectAddress = (page: Page, to: string | RegExp) => expect.poll(() => address(page))[to instanceof RegExp ? 'toMatch' : 'toBe'](to as string);
const dock = (page: Page, i: number) => page.locator('div[class*="z-[66]"] button').nth(i);
const tab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first().evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
const back = async (page: Page) => { await page.evaluate(() => { const w = window as Window & { __skyBack?: () => void }; if (w.__skyBack) w.__skyBack(); else history.back(); }); await page.waitForTimeout(500); };
const openApp = async (page: Page, to = '/') => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getPosts\b/, (r) => (r.request().url().includes('linked') ? r.fulfill({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify({ posts: [linked] }) }) : r.fallback()));
  await page.goto(to);
  await expect(page.locator('div.snap-x.snap-mandatory').first()).toBeVisible();
  await page.waitForTimeout(1200);
};
const feed = (page: Page) => page.locator('div.overflow-y-scroll.snap-y').first();

test('Home: a feed on its first post shows its own address, then the post\'s; swiping adds no step', async ({ page }) => {
  await openApp(page);
  expect(await address(page)).toBe('/');
  const steps = await page.evaluate(() => history.length);
  await feed(page).evaluate((el) => el.scrollTo({ top: 2 * el.clientHeight }));
  await expectAddress(page, /^\/profile\/[^/]+\/post\/[^/]+$/);
  expect(await page.evaluate(() => history.length)).toBe(steps);
  const at = await address(page);
  await page.waitForTimeout(1500); // let the feed be saved on the device
  await page.reload();
  // Back in the feed, not the post on its own.
  await expect(page.getByText('A gallery with three images.').first()).toBeInViewport();
  expect(await tab(page)).toBe(0);
  await expectAddress(page, at);
  await feed(page).evaluate((el) => el.scrollTo({ top: 0 }));
  await expectAddress(page, '/');
});

test('the same post in another tab opens on its own', async ({ page }) => {
  await openApp(page, '/profile/bob.mock.test/post/linked');
  await expect(page.getByText('Opened by its address.').filter({ visible: true }).first()).toBeVisible();
  expect(await tab(page)).toBe(3);
  await expectAddress(page, '/profile/bob.mock.test/post/linked');
  await page.reload();
  await expect(page.getByText('Opened by its address.').filter({ visible: true }).first()).toBeVisible();
  await expectAddress(page, '/profile/bob.mock.test/post/linked');
});

test('each page and drawer says its address; back returns to the one before', async ({ page }) => {
  await openApp(page);
  await dock(page, 1).click();
  await expectAddress(page, '/explore');
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await expectAddress(page, '/feeds');
  await back(page);
  await expectAddress(page, '/explore');
  await dock(page, 3).click();
  await expectAddress(page, '/messages');
  await dock(page, 4).click();
  await expectAddress(page, '/profile/alice.mock.test');
  await back(page);
  await expectAddress(page, '/');
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await expectAddress(page, '/notifications');
  await back(page);
  await expectAddress(page, '/');
});

const PLACES: [string, (page: Page) => Promise<void>][] = [
  ['/explore', async (page) => expect(await tab(page)).toBe(1)],
  ['/people', async (page) => expect(page.getByText('Starter packs').filter({ visible: true }).first()).toBeVisible()],
  ['/search?q=hills%20%26%20sea', async (page) => expect(page.locator('input').filter({ visible: true }).first()).toHaveValue('hills & sea')],
  ['/hashtag/hills', async (page) => expect(page.locator('input').filter({ visible: true }).first()).toHaveValue('#hills')],
  ['/messages', async (page) => expect(await tab(page)).toBe(2)],
  ['/notifications', async (page) => expect(page.getByText('followed you').first()).toBeVisible()],
  ['/settings', async (page) => expect(page.locator('[data-settings-header]')).toBeVisible()],
  ['/settings/text-posts', async (page) => expect(page.getByText('Text Posts Style').filter({ visible: true }).first()).toBeVisible()],
  ['/library/history', async (page) => expect(page.getByText('History').filter({ visible: true }).first()).toBeVisible()],
  ['/my-feeds', async (page) => expect(page.getByText('Mock Photos').filter({ visible: true }).first()).toBeVisible()],
  ['/following', async (page) => expect(await tab(page)).toBe(0)],
  ['/profile/bob.mock.test', async (page) => expect(page.getByText('Bob Mock').filter({ visible: true }).first()).toBeVisible()],
];
for (const [path, isThere] of PLACES) {
  test(`${path} opens what it says, also after a reload`, async ({ page }) => {
    await openApp(page, path);
    await isThere(page);
    await expectAddress(page, path);
    await page.reload();
    await page.waitForTimeout(1500);
    await isThere(page);
    await expectAddress(page, path);
  });
}

test('a feed\'s address plays it on Home', async ({ page }) => {
  await mockBluesky(page);
  const CATS = `at://${BOB.did}/app.bsky.feed.generator/cats`;
  await page.route(/getFeedGenerator\?/, (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify({
    isOnline: true, isValid: true, view: { $type: 'app.bsky.feed.defs#generatorView', uri: CATS, cid: linked.cid, did: 'did:web:cats.mock.test', creator: BOB, displayName: 'Mock Cats', indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {} },
  }) })));
  await page.goto('/profile/bob.mock.test/feed/cats');
  await expect(page.getByText('Mock Cats').filter({ visible: true }).first()).toBeVisible();
  expect(await tab(page)).toBe(0);
  await expectAddress(page, `/profile/${BOB.did}/feed/cats`);
});

test('an address that says nothing is Home', async ({ page }) => {
  await openApp(page, '/nothing/here');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
  await expectAddress(page, '/');
});

test.describe('a big screen', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  test('a column beside the page counts until something moves on the page', async ({ page }) => {
    await openApp(page);
    await page.locator('[data-side-row="notifications"]').click();
    await expectAddress(page, '/notifications');
    await feed(page).evaluate((el) => el.scrollTo({ top: 2 * el.clientHeight }));
    await expectAddress(page, /^\/profile\/[^/]+\/post\/[^/]+$/);
    await page.locator('[data-side-row="Likes"]').click();
    await expectAddress(page, '/library/likes');
    await page.reload();
    await expect(page.locator('[data-side-panel="library"]').filter({ visible: true })).toBeVisible();
  });
});

test('changing account starts on Home', async ({ page }) => {
  await mockBluesky(page, { accounts: [ALICE, BOB] });
  await page.goto('/profile/alice.mock.test');
  await expectAddress(page, '/profile/alice.mock.test');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.locator('[data-account-card]').click();
  const loaded = page.waitForEvent('load');
  await page.locator('[data-account-row="bob.mock.test"]').getByText('@bob.mock.test').click();
  await loaded;
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
  await expectAddress(page, '/');
});

test('a link opened signed out opens after signing in', async ({ page }) => {
  await mockBluesky(page, { accounts: [] });
  await page.route(/com\.atproto\.server\.createSession/, (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify({ did: ALICE.did, handle: ALICE.handle, accessJwt: `access-${ALICE.did}`, refreshJwt: `refresh-${ALICE.did}`, active: true }) })));
  await page.goto('/profile/bob.mock.test');
  await openSignIn(page);
  await page.getByPlaceholder('alice.bsky.social').first().fill('alice.mock.test');
  await page.locator('input[type="password"]').first().fill('xxxx-xxxx-xxxx-xxxx');
  await page.getByRole('button', { name: 'Sign In' }).first().click();
  await expect.poll(() => tab(page)).toBe(3);
  await expect(page.getByText('Bob Mock').filter({ visible: true }).first()).toBeVisible();
  await expectAddress(page, '/profile/bob.mock.test');
});
