import { test, expect, type Page, type Locator } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Owner 2026-12-29: in the Android app the page is drawn behind the phone's status and navigation bars. Pages go under the
// first, seen through frosted glass; a post and the buttons don't. Chromium pretends to have those bars (docs/specs/navigation.md, "The phone's bars").
const TOP = 40;
const BOTTOM = 48;
/** The room a header keeps above its buttons. */
const GAP = 7;
/** Where a post and every header start: right under the clock, in the middle of the bar (`--sat` in src/index.css). */
const postTop = (bar: number) => Math.min(bar, Math.max(bar / 2 + 8, bar - 14));

const dock = (page: Page, i: number) => page.locator('div[class*="z-[66]"] button').nth(i);
const openMenu = (page: Page) => page.getByRole('button', { name: 'Open menu' }).first();

async function open(page: Page, bars = true) {
  await mockBluesky(page);
  if (bars) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: TOP, topMax: TOP, bottom: BOTTOM, bottomMax: BOTTOM, left: 0, right: 0 } });
  }
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
}

const top = async (el: Locator) => (await el.boundingBox())!.y;
const bottom = async (el: Locator) => { const b = (await el.boundingBox())!; return b.y + b.height; };
const height = (page: Page) => page.viewportSize()!.height;

test('the header is under the status bar and the dock above the navigation bar, on every page', async ({ page }) => {
  await open(page);
  for (const i of [0, 1, 3, 4]) {
    await dock(page, i).click();
    // As high as over a post, on all of them (owner 2026-12-29).
    await expect.poll(() => top(openMenu(page)), `page ${i}`).toBe(postTop(TOP) + GAP);
    expect(await bottom(dock(page, i))).toBeLessThanOrEqual(height(page) - BOTTOM);
  }
});

test('the X of the side menu and of the notifications is exactly where the button that opened it was, on every page', async ({ page }) => {
  await open(page);
  for (const i of [0, 1, 3, 4]) {
    await dock(page, i).click();
    for (const [show, close] of [[openMenu(page), 'Close menu'], [page.getByRole('button', { name: 'Open notifications' }).first(), 'Close notifications']] as const) {
      await expect.poll(() => top(show)).toBe(postTop(TOP) + GAP);
      const place = await show.boundingBox();
      await show.click();
      const x = page.getByRole('button', { name: close }).filter({ visible: true }).last();
      expect(await x.boundingBox(), `page ${i}: ${close}`).toEqual(place);
      await x.click();
      await expect(show).toBeVisible();
      await page.waitForTimeout(400);
    }
  }
});

// Owner 2026-12-29: every phone has its own bars (a tall camera notch, a thin gesture line or three buttons).
test('the header and the dock follow the size of the bars of each phone, also when it changes with the app open', async ({ page }) => {
  await open(page, false);
  const cdp = await page.context().newCDPSession(page);
  const base = await top(openMenu(page));
  expect(base).toBe(GAP);
  const bar = page.locator('div[class*="z-[66]"]').first();
  for (const [name, up, down] of [['gesture line', 24, 16], ['three buttons', 24, 48], ['camera notch', 52, 24], ['no bars', 0, 0]] as const) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: up, topMax: up, bottom: down, bottomMax: down, left: 0, right: 0 } });
    await expect.poll(() => top(openMenu(page)), `${name}: header`).toBe(postTop(up) + base);
    // The dock's icons keep their place right above the bar: 56 px of dock, then the bar.
    await expect.poll(async () => (await bar.boundingBox())!.height, `${name}: dock`).toBe(56 + down);
    expect(await bottom(dock(page, 0)), `${name}: icons`).toBeLessThanOrEqual(height(page) - down);
    expect(await bottom(dock(page, 0)), `${name}: icons`).toBeGreaterThan(height(page) - down - 20);
  }
});

test('what hangs from the header stays as close to it as on the web: the pinned feeds and the carousel dots', async ({ page }) => {
  await open(page, false);
  const cdp = await page.context().newCDPSession(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (let i = 1; i <= 2; i++) { await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i); await page.waitForTimeout(400); }
  const dots = page.locator('[data-active] [data-gallery-counter]').first();
  await expect(dots).toBeVisible();
  const gap = async (el: Locator) => Math.round((await top(el) - await bottom(openMenu(page))) * 10) / 10;
  const dotsGap = await gap(dots);
  await page.locator('button[aria-haspopup="listbox"]').nth(1).click();
  const popup = page.locator('[data-pinned-feeds-menu]');
  await page.waitForTimeout(500);
  const popupGap = await gap(popup);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: TOP, topMax: TOP, bottom: BOTTOM, bottomMax: BOTTOM, left: 0, right: 0 } });
  await expect.poll(() => top(openMenu(page))).toBe(postTop(TOP) + GAP);
  await expect.poll(() => gap(dots)).toBe(dotsGap);
  await expect.poll(() => gap(popup)).toBe(popupGap);
});

test('over a post the status bar is plain black and curves down; the post and its buttons start as high as they can', async ({ page }) => {
  await open(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  expect(await top(feed)).toBe(postTop(TOP));
  expect(await feed.evaluate((el) => el.clientHeight)).toBe(height(page) - BOTTOM - 56 - postTop(TOP));
  await expect.poll(() => top(openMenu(page))).toBe(postTop(TOP) + GAP);
  expect(await top(page.locator('button[aria-haspopup="listbox"]').nth(1).locator('..'))).toBeGreaterThan(postTop(TOP));
  const light = async (x: number, y: number) => page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 1, 1);
    return Math.max(...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }, (await page.screenshot({ clip: { x, y, width: 2, height: 2 } })).toString('base64'));
  const isBlackAbove = async () => {
    await expect.poll(() => light(200, 6)).toBeLessThan(2);
    await expect.poll(() => light(0, postTop(TOP) + 4), 'corner').toBeLessThan(2);
    await expect.poll(() => light(60, postTop(TOP) + 4), 'post').toBeGreaterThan(30);
  };
  await isBlackAbove();
  // A post opened from another page is like in Home.
  await dock(page, 4).click();
  await expect.poll(() => top(openMenu(page))).toBe(postTop(TOP) + GAP);
  await page.locator('.desk-tile').filter({ visible: true }).first().click();
  await expect.poll(() => top(openMenu(page))).toBe(postTop(TOP) + GAP);
  await expect.poll(() => top(page.locator('.post-stage').filter({ visible: true }).last())).toBe(postTop(TOP));
  await expect.poll(() => top(page.getByRole('button', { name: 'Back' }).filter({ visible: true }).first())).toBe(postTop(TOP) + GAP);
  await isBlackAbove();
});

test('the pills of Explore, Messages and the username pill are at the height of the menu button, under the clock', async ({ page }) => {
  await open(page);
  await dock(page, 1).click();
  const line = postTop(TOP) + GAP + 20;
  const middle = async (el: Locator) => { const b = (await el.boundingBox())!; return b.y + b.height / 2; };
  await expect.poll(() => middle(page.getByRole('button', { name: 'feeds', exact: true }))).toBe(line);
  await dock(page, 3).click();
  await expect.poll(() => middle(page.getByRole('button', { name: 'New message' }))).toBe(line);
  await dock(page, 4).click();
  await expect.poll(async () => Math.abs(await middle(page.locator('[data-bar-pill]').first()) - line)).toBeLessThanOrEqual(1);
});

test("the last thing in the drawers is above the navigation bar", async ({ page }) => {
  await open(page);
  const limit = height(page) - BOTTOM;
  const actions = page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button');
  await actions.nth(2).click();
  await expect.poll(() => bottom(page.locator('#comment-input'))).toBeLessThanOrEqual(limit);
  await page.keyboard.press('Escape');
  await expect(page.locator('#comment-input')).toBeHidden();
  await actions.nth(0).click();
  await expect.poll(() => bottom(page.getByText('Report post').first())).toBeLessThanOrEqual(limit);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Report post')).toHaveCount(0);
  // My Feeds: its last button, with some room under it (owner 2026-12-31).
  await page.locator('button[aria-haspopup="listbox"]').nth(1).click();
  await page.getByRole('button', { name: 'Manage Feeds' }).click();
  await expect.poll(() => bottom(page.getByRole('button', { name: /explore more feeds/i }))).toBeLessThanOrEqual(limit - 16);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-my-feeds]')).toBeHidden();
  await dock(page, 2).click();
  await page.locator('[data-start-skip]').click();
  await expect.poll(() => bottom(page.getByText('Anyone can interact').first())).toBeLessThanOrEqual(limit);
});

test('with no bars (the web page, or installed from Chrome) nothing moves', async ({ page }) => {
  await open(page, false);
  expect(await top(openMenu(page))).toBeLessThan(20);
  expect(await top(page.locator('.post-stage').first())).toBe(0);
  expect(await page.locator('.post-view').first().evaluate((el) => getComputedStyle(el, '::after').height)).toBe('0px');
  const box = page.locator('div[class*="z-[66]"]').first();
  expect((await box.boundingBox())!.height).toBe(56);
  expect(await bottom(box)).toBe(height(page));
});

test('on a tablet the Android app stays between the bars; a phone and the web page go behind them', async ({ browser }) => {
  for (const [name, viewport, android, cover] of [
    ['tablet', { width: 800, height: 1280 }, true, false],
    ['phone', { width: 412, height: 890 }, true, true],
    ['web on a tablet', { width: 800, height: 1280 }, false, true],
  ] as const) {
    const context = await browser.newContext({ viewport, screen: viewport });
    const page = await context.newPage();
    if (android) await page.addInitScript(() => { (window as unknown as { androidBridge: object }).androidBridge = {}; });
    await page.route('**/assets/**', (route) => route.abort()); // only the first tags of the page matter here
    await page.goto('/', { waitUntil: 'commit' });
    await expect.poll(() => page.locator('meta[name="viewport"]').getAttribute('content'), name).toMatch(cover ? /viewport-fit=cover/ : /user-scalable=yes$/);
    await context.close();
  }
});
