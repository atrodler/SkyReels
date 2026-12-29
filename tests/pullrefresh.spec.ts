import { test, expect, type CDPSession, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Pull to refresh (hooks/useGestures.ts + components/shared/RefreshIndicator.tsx):
// the same gesture and the same indicator on every screen.

type Point = { x: number; y: number };

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  return page.context().newCDPSession(page);
};

const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', point?: Point) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });

/** Counts the app's calls to the fake Bluesky (optionally only one method). */
const countCalls = (page: Page, method?: string) => {
  const calls = { n: 0 };
  page.on('request', (r) => {
    const m = new URL(r.url()).pathname.match(/^\/xrpc\/(.+)$/)?.[1];
    if (m && (!method || m === method)) calls.n++;
  });
  return calls;
};

/** Pulls down `distance` px; checks the indicator says "Release" before letting go. */
const pull = async (cdp: CDPSession, page: Page, from: Point, distance = 200, steps = 20) => {
  await touch(cdp, 'touchStart', from);
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', { x: from.x, y: from.y + (distance * i) / steps });
    await page.waitForTimeout(16);
  }
  await expect(page.getByText('Release to refresh')).toBeVisible();
  await touch(cdp, 'touchEnd');
};

for (const [name, method, open, from] of [
  ['home', 'app.bsky.feed.getFeed', async (_page: Page) => {}, { x: 195, y: 300 }],
  ['explore', undefined, async (page: Page) => { await dock(page, 1).click(); }, { x: 195, y: 300 }],
  ['profile', 'app.bsky.feed.getAuthorFeed', async (page: Page) => { await dock(page, 4).click(); }, { x: 195, y: 400 }],
  ['messages', 'chat.bsky.convo.listConvos', async (page: Page) => { await dock(page, 3).click(); }, { x: 195, y: 300 }],
  ['search results', 'app.bsky.feed.searchPosts', async (page: Page) => {
    await dock(page, 1).click();
    await page.getByLabel('Search', { exact: true }).click();
    await page.getByRole('textbox', { name: 'Search' }).fill('mock');
    await page.getByRole('textbox', { name: 'Search' }).press('Enter');
    await expect(page.locator('[data-search-result]').first()).toBeVisible();
  }, { x: 195, y: 300 }],
  ['notifications', 'app.bsky.notification.listNotifications', async (page: Page) => {
    await page.getByRole('button', { name: 'Open notifications' }).first().click();
  }, { x: 195, y: 300 }],
] as const) {
  test(`pull to refresh reloads ${name}`, async ({ page }) => {
    const cdp = await openApp(page);
    await open(page);
    await page.waitForTimeout(1500);
    const calls = countCalls(page, method);
    await pull(cdp, page, from);
    await expect.poll(() => calls.n).toBeGreaterThan(0);
    // The indicator goes away once done.
    await expect(page.getByText(/Release to refresh|Refreshing\.\.\./)).toHaveCount(0);
  });
}

test('profile: scroll back up and keep going down → it pulls, in the same gesture', async ({ page }) => {
  const cdp = await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(1500);
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 100; });
  const calls = countCalls(page, 'app.bsky.feed.getAuthorFeed');
  // 100 px of scrolling back, then the pull.
  await pull(cdp, page, { x: 195, y: 300 }, 330, 30);
  await expect.poll(() => calls.n).toBeGreaterThan(0);
});

test('a sideways swipe does not pull', async ({ page }) => {
  const cdp = await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(1500);
  await touch(cdp, 'touchStart', { x: 300, y: 400 });
  for (let i = 1; i <= 15; i++) {
    await touch(cdp, 'touchMove', { x: 300 - i * 12, y: 400 + i * 6 });
    await page.waitForTimeout(16);
  }
  await expect(page.getByText(/Release to refresh|Pull to refresh/)).toHaveCount(0);
  await touch(cdp, 'touchEnd');
});

test('the dotted gap is ready before the pull: the first move already shows dots, never black', async ({ page }) => {
  const cdp = await openApp(page);
  // Mounted at rest (one per screen), above its place: nothing to see.
  const gaps = page.locator('[data-refresh-gap]');
  await expect(gaps.first()).toBeAttached();
  const tallest = () => gaps.evaluateAll((els) => {
    // How much of the strip has come down into its box (it slides, it never changes size).
    const seen = (el: Element) => el.getBoundingClientRect().bottom - el.parentElement!.getBoundingClientRect().top;
    const el = els.reduce((a, b) => (seen(b) > seen(a) ? b : a));
    const cs = getComputedStyle(el.firstElementChild!);
    return { height: Math.max(0, seen(el)), bg: cs.backgroundColor, img: cs.backgroundImage };
  });
  expect((await tallest()).height).toBe(0);
  await touch(cdp, 'touchStart', { x: 195, y: 300 });
  for (const y of [315, 330, 345, 360]) await touch(cdp, 'touchMove', { x: 195, y });
  // Straight away (no waiting for a redraw): as tall as the pull, dotted grey.
  const look = await tallest();
  expect(look.height).toBeGreaterThan(5);
  expect(look.bg).toBe('rgb(24, 24, 27)');
  expect(look.img).toContain('radial-gradient');
  await touch(cdp, 'touchEnd');
});

// Owner 2026-12-17: the pull was slow even on a freshly opened app. Its values were written on the page's root, so
// every element of the app was restyled on each finger move (~50-95 ms a move on a phone-speed CPU). They are
// written only on what moves: the content (`[data-pull]`) and the indicator (`[data-pull-indicator]`).
test('a pull writes its values only on what it moves, never on the whole page', async ({ page }) => {
  const cdp = await openApp(page);
  const from = { x: 195, y: 300 };
  await touch(cdp, 'touchStart', from);
  for (let i = 1; i <= 10; i++) {
    await touch(cdp, 'touchMove', { x: from.x, y: from.y + 12 * i });
    await page.waitForTimeout(16);
  }
  const seen = await page.evaluate(() => {
    const own = (el: Element | null) => (el ? [...(el as HTMLElement).style].filter((p) => p.startsWith('--pull')) : []);
    // Home's: the indicator being pulled, and the content with its number.
    const indicator = [...document.querySelectorAll('[data-pull-indicator]')].find((el) => own(el).length > 0) ?? null;
    const id = indicator?.getAttribute('data-pull-indicator');
    const content = document.querySelector(`[data-pull="${id}"]`);
    return {
      root: own(document.documentElement).length + own(document.body).length,
      content: own(content).length,
      indicator: own(indicator).length,
      // The content's own values don't pass down to what is inside it.
      inherited: content?.firstElementChild ? getComputedStyle(content.firstElementChild).getPropertyValue(`--pull-${id}`) : 'none',
    };
  });
  await touch(cdp, 'touchEnd');
  expect(seen.root).toBe(0);
  expect(seen.content).toBeGreaterThan(0);
  expect(seen.indicator).toBeGreaterThan(0);
  expect(seen.inherited.trim()).toBe('');
});

// Owner 2026-12-29: the pull started slow. Everything it moves only slides: the page isn't arranged again on any finger move.
test('a pull never arranges the page again while the finger moves', async ({ page }) => {
  const cdp = await openApp(page);
  await cdp.send('Performance.enable');
  const layouts = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount')!.value;
  await touch(cdp, 'touchStart', { x: 195, y: 300 });
  for (let i = 1; i <= 4; i++) { await touch(cdp, 'touchMove', { x: 195, y: 300 + 10 * i }); await page.waitForTimeout(16); }
  const before = await layouts();
  for (let i = 5; i <= 25; i++) { await touch(cdp, 'touchMove', { x: 195, y: 300 + 10 * i }); await page.waitForTimeout(16); }
  expect(await layouts() - before).toBeLessThan(8);
  await touch(cdp, 'touchEnd');
});
