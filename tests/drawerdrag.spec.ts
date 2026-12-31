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
/** A category taller than the drawer, on a short phone. */
const openAccount = async (page: Page) => {
  await page.setViewportSize({ width: 390, height: 560 });
  await openSettings(page);
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Account/ }).click();
  await expect(settingsDrawer(page)).toHaveAttribute('aria-label', 'Account');
};

/** The settings list (the drawer's scrollable part). */
const settingsDrawer = (page: Page) =>
  page.locator('[role="dialog"][data-side-sheet]:is([aria-label="Settings"], [aria-label="Account"])');
const settingsList = (page: Page) => settingsDrawer(page).locator('div.overflow-y-auto').first();

const scrollTop = (list: Locator) => list.evaluate((el) => el.scrollTop);

test('scrolled content goes back to the top, then the drawer follows the finger and closes', async ({ page }) => {
  const cdp = await openApp(page);
  await openAccount(page);
  const list = settingsList(page);
  await list.evaluate((el) => { el.scrollTop = 120; });
  expect(await scrollTop(list)).toBeGreaterThan(100);

  const box = (await list.boundingBox())!;
  // 120 px to scroll back up, then 250 px of drawer.
  await dragDown(cdp, page, { x: box.x + box.width / 2, y: box.y + 40 }, 370);
  await expect(settingsDrawer(page)).toHaveCount(0);
});

test('a drag that only scrolls the content leaves the drawer open', async ({ page }) => {
  const cdp = await openApp(page);
  await openAccount(page);
  const list = settingsList(page);
  await list.evaluate((el) => { el.scrollTop = 230; });
  const box = (await list.boundingBox())!;
  const before = await scrollTop(list);
  await dragDown(cdp, page, { x: box.x + box.width / 2, y: box.y + 40 }, 120);
  await page.waitForTimeout(800);
  expect(await scrollTop(list)).toBeLessThan(before);
  expect(await scrollTop(list)).toBeGreaterThan(0);
  await expect(settingsDrawer(page)).toBeInViewport();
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

test('comments: stretching the drawer up or shrinking it down keeps the reply bar at the bottom; full height = the composer\'s', async ({ page }) => {
  const cdp = await openApp(page);
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  const input = page.getByPlaceholder('Join the discussion...');
  const title = page.getByText('Comments', { exact: true }).first();
  await expect(input).toBeInViewport();
  await page.waitForTimeout(700);
  const barY = (await input.boundingBox())!.y;
  const t = (await title.boundingBox())!;
  const at = { x: t.x + t.width + 60, y: t.y + t.height / 2 };
  // Halfway up: the top follows the finger, the bar does not move.
  await touch(cdp, 'touchStart', at);
  for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', { x: at.x, y: at.y - 4 * i }); await page.waitForTimeout(16); }
  await page.waitForTimeout(100);
  expect(Math.abs((await input.boundingBox())!.y - barY)).toBeLessThan(1);
  expect((await title.boundingBox())!.y).toBeLessThan(t.y - 30);
  for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', { x: at.x, y: at.y - 40 - 6 * i }); await page.waitForTimeout(16); }
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(700);
  // Full height ends under the top pill, like the composer's (52 px from the top here).
  const drawerTop = (await title.boundingBox())!.y;
  expect(drawerTop).toBeGreaterThan(52);
  expect(drawerTop).toBeLessThan(52 + 40);
  expect(Math.abs((await input.boundingBox())!.y - barY)).toBeLessThan(1);
  // Shrinking it a little: the bar stays put again.
  const t2 = (await title.boundingBox())!;
  const at2 = { x: at.x, y: t2.y + t2.height / 2 };
  await touch(cdp, 'touchStart', at2);
  for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', { x: at2.x, y: at2.y + 5 * i }); await page.waitForTimeout(16); }
  await page.waitForTimeout(100);
  expect(Math.abs((await input.boundingBox())!.y - barY)).toBeLessThan(1);
  await touch(cdp, 'touchEnd');
});
