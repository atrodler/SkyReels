import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The dock must be usable on normal screens and must never cover a menu or drawer.

// Located by its content, not its z-index, so these tests survive layer changes.
const dockButtons = (page: Page) =>
  page.locator('div.bg-black.relative:has(> div.flex.justify-between.items-center.px-6.h-full) > div.flex.justify-between > button');

const postAction = (page: Page, position: number) =>
  page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(position);

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  await expect(dockButtons(page)).toHaveCount(5);
};

const openMenu = (page: Page) => page.getByRole('button', { name: 'Open menu' }).first().click();
const openMenuItem = async (page: Page, label: string) => {
  await openMenu(page);
  // Dispatched so this also reaches rows the dock might cover; whether they can
  // really be tapped is checked by its own test below.
  await page.getByText(label, { exact: true }).first().dispatchEvent('click');
};

/** For each dock button, whether a tap on its center would reach it. */
const dockReceivesTaps = (page: Page) => dockButtons(page).evaluateAll((buttons) =>
  buttons.map((button) => {
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return !!hit && button.contains(hit);
  }));

const ALL = [true, true, true, true, true];
const NONE = [false, false, false, false, false];

test('the dock receives taps on every tab', async ({ page }) => {
  await openApp(page);
  expect(await dockReceivesTaps(page)).toEqual(ALL);
  for (const position of [1, 3, 4, 0]) {
    await dockButtons(page).nth(position).click();
    await page.waitForTimeout(1000);
    expect(await dockReceivesTaps(page)).toEqual(ALL);
  }
});

test('the dock stays above the quoted post viewer', async ({ page }) => {
  await openApp(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (const i of [1, 2, 3]) {
    await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i);
    await page.waitForTimeout(400);
  }
  await expect(page.getByText('Quoting a photo.').first()).toBeInViewport();
  await page.getByText('@bob', { exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
  expect(await dockReceivesTaps(page)).toEqual(ALL);
});

// Owner 2026-12-16: in a quoted post opened by itself, the author did nothing; it opens their card.
test("a quoted post's author opens their card", async ({ page }) => {
  await openApp(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (const i of [1, 2, 3]) {
    await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i);
    await page.waitForTimeout(400);
  }
  await page.getByText('@bob', { exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await page.locator('img[alt="User"]').last().click();
  await expect(page.getByText('Bio of Bob Mock').first()).toBeInViewport();
});

const drawers: [name: string, open: (page: Page) => Promise<void>, text: string][] = [
  ['context menu', (page) => postAction(page, 0).click(), 'Mute this thread'],
  ['comments', (page) => postAction(page, 2).click(), 'First mock reply.'],
  ['share', (page) => postAction(page, 4).click(), 'Copy Link'],
  ['create post, first screen', (page) => dockButtons(page).nth(2).click(), '[data-start-skip]'],
  ['create post', async (page) => { await dockButtons(page).nth(2).click(); await page.locator('[data-start-skip]').click(); }, '[data-add-thread]'],
  ['settings', (page) => openMenuItem(page, 'Settings'), 'Change Handle'],
  ['my feeds', (page) => openMenuItem(page, 'My Feeds'), 'Explore more feeds'],
  ['library', (page) => openMenuItem(page, 'Lists'), 'New list'],
  ['edit profile', async (page) => {
    await dockButtons(page).nth(4).click();
    await page.getByText('Edit profile').first().click();
  }, 'Display Name'],
];

for (const [name, open, text] of drawers) {
  test(`the dock does not cover: ${name}`, async ({ page }) => {
    await openApp(page);
    await open(page);
    await expect((text.startsWith('[') ? page.locator(text) : page.getByText(text)).first()).toBeVisible();
    await page.waitForTimeout(1000);
    expect(await dockReceivesTaps(page)).toEqual(NONE);
  });
}

test('the dock does not cover: notifications', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await expect(page.getByText('followed you').first()).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await dockReceivesTaps(page)).toEqual(NONE);
});

test('side menu: Settings can be tapped', async ({ page }) => {
  await openApp(page);
  await openMenu(page);
  await page.getByText('Settings', { exact: true }).first().click({ timeout: 5000 });
  await expect(page.getByText('Change Handle')).toBeVisible();
});

// `trial` runs every check of a real click (including what is on top) without clicking.
test('comments: the whole input can be tapped', async ({ page }) => {
  await openApp(page);
  await postAction(page, 2).click();
  await page.waitForTimeout(1000);
  const input = page.locator('#comment-input');
  await input.click({ trial: true, timeout: 5000 });
  const box = (await input.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  // The bottom edge is the part that used to be hidden.
  expect(await input.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return document.elementFromPoint(b.x + b.width / 2, b.bottom - 3) === el;
  })).toBe(true);
});

test('Settings: Log Out can be tapped', async ({ page }) => {
  await openApp(page);
  await openMenuItem(page, 'Settings');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Log Out' }).last().click({ trial: true, timeout: 5000 });
});
