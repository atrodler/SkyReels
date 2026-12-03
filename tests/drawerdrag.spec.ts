import { test, expect, type CDPSession, type Locator, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Dragging a drawer down to close it (hooks/useSheetDrag.ts). When its content
// is scrolled, the finger first scrolls it back to the top, and then, in the
// same gesture, the drawer itself follows the finger down and closes.

type Point = { x: number; y: number };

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

/** A slow finger going straight down (slow, so only the distance counts). */
const dragDown = async (cdp: CDPSession, page: Page, from: Point, distance: number, steps = 30) => {
  await touch(cdp, 'touchStart', from);
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', { x: from.x, y: from.y + (distance * i) / steps });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  await touch(cdp, 'touchEnd');
};

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  await page.waitForTimeout(600); // opening slide
};

/** The settings list (the drawer's scrollable part). */
const settingsDrawer = (page: Page) =>
  page.locator('div[class*="rounded-t-[36px]"][class*="h-[calc(100dvh-70px)]"]', { has: page.getByPlaceholder('Search preferences...') });
const settingsList = (page: Page) => settingsDrawer(page).locator('div.overflow-y-auto').first();

const scrollTop = (list: Locator) => list.evaluate((el) => el.scrollTop);

test('scrolled content goes back to the top, then the drawer follows the finger and closes', async ({ page }) => {
  const cdp = await openApp(page);
  await openSettings(page);
  const list = settingsList(page);
  await list.evaluate((el) => { el.scrollTop = 120; });
  expect(await scrollTop(list)).toBeGreaterThan(100);

  const box = (await list.boundingBox())!;
  // 120 px to scroll back up, then 250 px of drawer.
  await dragDown(cdp, page, { x: box.x + box.width / 2, y: box.y + 40 }, 370);
  await expect(page.getByPlaceholder('Search preferences...')).toHaveCount(0);
});

test('a drag that only scrolls the content leaves the drawer open', async ({ page }) => {
  const cdp = await openApp(page);
  await openSettings(page);
  const list = settingsList(page);
  await list.evaluate((el) => { el.scrollTop = 300; });
  const box = (await list.boundingBox())!;
  await dragDown(cdp, page, { x: box.x + box.width / 2, y: box.y + 40 }, 200);
  await page.waitForTimeout(800);
  expect(await scrollTop(list)).toBeLessThan(300);
  expect(await scrollTop(list)).toBeGreaterThan(0);
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  // Back in place, not left halfway down.
  const drawer = settingsDrawer(page);
  expect(await drawer.evaluate((el) => el.style.transform)).toBe('');
});

test('a short pull from the top springs back', async ({ page }) => {
  const cdp = await openApp(page);
  await openSettings(page);
  const list = settingsList(page);
  const drawer = settingsDrawer(page);
  const top = (await drawer.boundingBox())!.y;
  const box = (await list.boundingBox())!;
  await dragDown(cdp, page, { x: box.x + box.width / 2, y: box.y + 40 }, 60);
  await page.waitForTimeout(800);
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  expect(Math.abs((await drawer.boundingBox())!.y - top)).toBeLessThan(1);
});

test('comments: dragging down on the comments (not only the header) closes the drawer', async ({ page }) => {
  const cdp = await openApp(page);
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  const reply = page.getByText('First mock reply.').first();
  await expect(reply).toBeInViewport();
  await page.waitForTimeout(600);
  const box = (await reply.boundingBox())!;
  await dragDown(cdp, page, { x: box.x + 40, y: box.y + box.height / 2 }, 260);
  await page.waitForTimeout(800);
  await expect(reply).not.toBeInViewport();
});
