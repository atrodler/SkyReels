import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Horizontal swipes go through the app in this order (hooks/useTabSwipe.ts):
//   side menu ← Home → Explore → Feeds → Trends → Messages → Profile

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
    .map((b) => b.textContent?.trim()).find((t) => ['explore', 'feeds', 'trends'].includes(t ?? '')));
  return Number.isInteger(tab) ? (tab === 1 ? `search:${section}` : ['home', '', 'messages', 'profile'][tab]) : `moving:${tab}`;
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

test('swiping left goes Home → Explore → Feeds → Trends → Messages → Profile, and back', async ({ page }) => {
  await openApp(page);
  const forward = ['search:explore', 'search:feeds', 'search:trends', 'messages', 'profile', 'profile'];
  for (const expected of forward) {
    await swipe(page, -250);
    expect(await where(page)).toBe(expected);
  }
  const backward = ['messages', 'search:trends', 'search:feeds', 'search:explore', 'home'];
  for (const expected of backward) {
    await swipe(page, 250);
    expect(await where(page)).toBe(expected);
  }
  expect(await menuVisible(page)).toBe(false);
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
  await swipe(page, 60);
  expect(await menuVisible(page)).toBe(false);
  await swipe(page, -250);
  await swipe(page, -60);
  expect(await where(page)).toBe('search:explore');
});

test('back undoes swipes one screen at a time', async ({ page }) => {
  await openApp(page);
  await swipe(page, -250);
  await swipe(page, -250);
  expect(await where(page)).toBe('search:feeds');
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
});
