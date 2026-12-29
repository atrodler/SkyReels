import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Owner 2026-12-29: the line at the top of a drawer is the same in all of them (components/shared/SheetGrip.tsx):
// 40 × 4 px, white 20 %, 8 px under the top edge. The composer keeps its own.
const dock = (page: Page, i: number) => page.locator('div[class*="z-[66]"] button').nth(i);
const open = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(800);
};
const actions = (page: Page) => page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button');
const fromMenu = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click();
};

/** Opens a drawer and measures the line of the one on top. */
const hasLine = async (page: Page, name: string, go: () => Promise<unknown>, close = true) => {
  const lines = page.locator('[data-grip-line]').filter({ visible: true });
  const before = await lines.count();
  await go();
  await expect(lines, name).toHaveCount(before + 1);
  await page.waitForTimeout(600);
  const look = await lines.last().evaluate((el) => {
    let sheet = el.parentElement!;
    while (parseFloat(getComputedStyle(sheet).borderTopLeftRadius) < 20) sheet = sheet.parentElement!;
    const s = getComputedStyle(sheet), a = sheet.getBoundingClientRect(), b = el.getBoundingClientRect();
    return { size: [b.width, b.height], top: Math.round((b.top - a.top - parseFloat(s.borderTopWidth)) * 10) / 10, off: Math.round(Math.abs(b.left + b.width / 2 - a.left - a.width / 2)), colour: getComputedStyle(el).backgroundColor };
  });
  expect(look, name).toEqual({ size: [40, 4], top: 8, off: 0, colour: 'rgba(255, 255, 255, 0.2)' });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  if (!close) return;
  await page.keyboard.press('Escape');
  await expect(lines, `${name} closed`).toHaveCount(before);
};

test('every drawer has the same line at its top: a post, the menu', async ({ page }) => {
  await open(page);
  await hasLine(page, 'post-menu', () => actions(page).nth(0).click(), false);
  await hasLine(page, 'report', () => page.getByText('Report post').click());
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-grip-line]').filter({ visible: true })).toHaveCount(0);
  await hasLine(page, 'comments', () => actions(page).nth(2).click());
  for (const [name, item] of [['library', 'Saved'], ['settings', 'Settings'], ['my-feeds', 'My Feeds']]) await hasLine(page, name, () => fromMenu(page, item));
});

test('every drawer has the same line at its top: a profile, Messages, Discover', async ({ page }) => {
  await open(page);
  await dock(page, 4).click();
  await page.waitForTimeout(500);
  await hasLine(page, 'identity', () => page.locator('[data-profile-name-row]').filter({ visible: true }).click());
  await hasLine(page, 'followers', () => page.locator('[data-profile-stat="followers"]').filter({ visible: true }).click());
  await hasLine(page, 'profile-menu', () => page.getByRole('button', { name: 'Profile options' }).click());
  await hasLine(page, 'edit-profile', () => page.getByRole('button', { name: 'Edit profile' }).click());
  await dock(page, 3).click();
  await hasLine(page, 'new-message', () => page.getByRole('button', { name: 'New message' }).click());
  await dock(page, 1).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'people', exact: true }).click();
  await hasLine(page, 'profile-card', () => page.locator('[data-suggested-person]').first().click());
  await hasLine(page, 'list', () => page.locator('[data-suggested-pack]').first().click());
});

test('the composer keeps its own line; the emojis opened from it have the one of every drawer', async ({ page }) => {
  await open(page);
  await dock(page, 2).click();
  const composer = page.locator('[data-composer]');
  await composer.getByText('Skip to composer').click();
  const own = composer.locator('[data-composer-grabber] span');
  expect(await own.evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight])).toEqual([36, 4]);
  await hasLine(page, 'emoji', () => composer.getByRole('button', { name: 'Emoji', exact: true }).click());
});
