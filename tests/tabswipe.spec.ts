import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Horizontal swipes move only between the tabs of the page on screen
// (hooks/useTabSwipe.ts); pages change with the dock:
//   Explore → Feeds → Trends → People · All → Unread → Requests · Posts → Replies → Media → Feeds → Lists
// Past the first tab the side menu opens, past the last one the notifications panel.

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
};

/** Tab on screen (0 home, 1 search, 2 messages, 3 profile) + Search section. */
const where = async (page: Page) => {
  const tab = await page.locator('div.snap-x.snap-mandatory').first()
    .evaluate((el) => el.scrollLeft / el.clientWidth);
  const section = await page.evaluate(() => [...document.querySelectorAll('button')]
    .map((b) => b.textContent?.trim()).find((t) => ['explore', 'feeds', 'trends', 'people'].includes(t ?? '')));
  const profileTab = await page.evaluate(() => [...document.querySelectorAll('[data-profile-tabs] button[aria-pressed="true"]')]
    .find((b) => b.getBoundingClientRect().width > 0)?.getAttribute('aria-label'));
  if (!Number.isInteger(tab)) return `moving:${tab}`;
  if (tab === 1) return `search:${section}`;
  if (tab === 3) return `profile:${profileTab}`;
  if (tab === 2) {
    const inbox = await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { checked: true }).getAttribute('aria-label');
    return `messages:${inbox?.replace(/ \(\d+\)$/, '')}`;
  }
  return ['home', '', 'messages'][tab];
};

const menuVisible = (page: Page) => page.getByText('History', { exact: true }).first().isVisible();

/** A real finger swipe; dx < 0 = finger moving left (towards the next screen). */
const swipe = async (page: Page, dx: number, { y = 450, steps = 10 } = {}) => {
  const cdp = await page.context().newCDPSession(page);
  const x0 = dx < 0 ? 330 : 60;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / steps, y }] });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120); // stop before lifting: a slow drag, not a flick
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
};

const notificationsVisible = (page: Page) => page.getByText('followed you').first().isVisible();

const dock = (page: Page, index: number) => page.locator('div[class*="z-[66]"] button').nth(index);
const closeNotifications = async (page: Page) => {
  await page.getByRole('button', { name: 'Close notifications' }).click();
  await page.waitForTimeout(800);
};
const closeMenu = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
};

test('swipes change only the tabs of the page on screen; past its ends the menu or notifications open', async ({ page }) => {
  await openApp(page);
  // Home has no tabs: left = notifications, never Explore.
  await swipe(page, -250);
  expect(await notificationsVisible(page)).toBe(true);
  expect(await where(page)).toBe('home');
  await closeNotifications(page);

  const pages: [number, string[]][] = [
    [1, ['search:explore', 'search:feeds', 'search:trends', 'search:people']],
    [3, ['messages:All', 'messages:Unread', 'messages:Requests']],
    [4, ['profile:Posts', 'profile:Reposts', 'profile:Replies', 'profile:Media', 'profile:Videos', 'profile:Feeds', 'profile:Lists', 'profile:Starter packs']],
  ];
  for (const [button, tabs] of pages) {
    await dock(page, button).click();
    await page.waitForTimeout(900);
    expect(await where(page)).toBe(tabs[0]);
    for (const expected of tabs.slice(1)) {
      await swipe(page, -250);
      expect(await where(page)).toBe(expected);
    }
    // Past the last tab: the notifications panel, the page stays.
    await swipe(page, -250);
    expect(await notificationsVisible(page)).toBe(true);
    expect(await where(page)).toBe(tabs[tabs.length - 1]);
    await closeNotifications(page);
    for (const expected of tabs.slice(0, -1).reverse()) {
      await swipe(page, 250);
      expect(await where(page)).toBe(expected);
    }
    // Past the first tab: the side menu, the page stays.
    expect(await menuVisible(page)).toBe(false);
    await swipe(page, 250);
    expect(await menuVisible(page)).toBe(true);
    expect(await where(page)).toBe(tabs[0]);
    await closeMenu(page);
  }
});

test('swiping right on Home opens the side menu', async ({ page }) => {
  await openApp(page);
  await swipe(page, 250);
  expect(await menuVisible(page)).toBe(true);
  expect(await where(page)).toBe('home');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  expect(await menuVisible(page)).toBe(false);
});

test('a short slow swipe stays where it was', async ({ page }) => {
  await openApp(page);
  await swipe(page, -60);
  expect(await where(page)).toBe('home');
  expect(await notificationsVisible(page)).toBe(false);
  await swipe(page, 60);
  expect(await menuVisible(page)).toBe(false);
  await dock(page, 1).click();
  await page.waitForTimeout(900);
  await swipe(page, -60);
  expect(await where(page)).toBe('search:explore');
});

// Owner 2026-12-20: back after swiping through sections returns to the first one (Explore), not to each one before.
test('back after swipes returns to the first section, then Home', async ({ page }) => {
  await openApp(page);
  await dock(page, 1).click();
  await page.waitForTimeout(900);
  await swipe(page, -250);
  await swipe(page, -250);
  expect(await where(page)).toBe('search:trends');
  await page.evaluate(() => { history.back(); });
  await page.waitForTimeout(900);
  expect(await where(page)).toBe('search:explore');
  await page.evaluate(() => { history.back(); });
  await page.waitForTimeout(900);
  expect(await where(page)).toBe('home');
});

test('swiping sideways on a photo gallery changes photo, not tab', async ({ page }) => {
  await openApp(page);
  // The third post of the fake feed is a gallery.
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (let i = 1; i <= 2; i++) {
    await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i);
    await page.waitForTimeout(400);
  }
  await expect(page.getByText('A gallery with three images.').first()).toBeInViewport();
  await swipe(page, -250, { y: 400 });
  expect(await where(page)).toBe('home');
  expect(await notificationsVisible(page)).toBe(false);
});

// Owner 2026-12-20: back from any tab but Posts returns to Posts (never to the previous tab), then to the page before.
test("back from a profile tab returns to Posts, then to the page before", async ({ page }) => {
  await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(800);
  expect(await where(page)).toBe('profile:Posts');
  await swipe(page, -250);
  await swipe(page, -250);
  expect(await where(page)).toBe('profile:Replies');
  await page.evaluate(() => { history.back(); });
  await page.waitForTimeout(900);
  expect(await where(page)).toBe('profile:Posts');
  await page.evaluate(() => { history.back(); });
  await page.waitForTimeout(900);
  expect(await where(page)).toBe('home');
});

// Owner 2026-12-07: a swipe sometimes moved to another page. A swipe on a sideways
// strip (here Explore's topic bar, which has nothing to scroll) was passed on by the
// browser to the pager itself. The pager can't be scrolled by a finger any more.
test('a sideways swipe on a strip never moves to another page', async ({ page }) => {
  await openApp(page);
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.waitForTimeout(800);
  const strip = (await page.getByRole('tablist', { name: 'Explore topics' }).boundingBox())!;
  const pager = page.locator('div.snap-x.snap-mandatory').first();
  const before = await pager.evaluate((el) => el.scrollLeft);
  for (const dx of [-250, 250]) {
    const cdp = await page.context().newCDPSession(page);
    const y = strip.y + strip.height / 2, x0 = dx < 0 ? strip.x + strip.width - 20 : strip.x + 20;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / 10, y }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(800);
    expect(await pager.evaluate((el) => el.scrollLeft)).toBe(before);
  }
  // A swipe there never moves: also with the mouse wheel / trackpad sideways.
  await page.mouse.move(200, 400);
  await page.mouse.wheel(600, 0);
  await page.waitForTimeout(600);
  expect(await pager.evaluate((el) => el.scrollLeft)).toBe(before);
  expect(await where(page)).toBe('search:explore');
});
