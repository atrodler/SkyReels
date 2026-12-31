import { test, expect, type Page, type Locator } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// What phones took from the big screens' look (owner 2026-12-28): thumbnails with a border, one glass for every drawer, and
// a profile's cover behind its header (docs/specs/drawers.md, profile.md).

const post = (page: Page) => page.locator('[data-active]').filter({ visible: true }).first();
const dock = (page: Page, n: number) => page.locator('div[class*="z-[66]"] button').nth(n);
const openApp = async (page: Page) => {
  await mockBluesky(page, { trueShapes: true, library: true });
  await page.goto('/');
  await expect(post(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
};
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const isGlass = async (sheet: Locator, name: string) => {
  await expect(sheet, name).toBeInViewport();
  await expect(sheet, name).toHaveCSS('background-color', /^(rgba\(10, 10, 10, 0\.7\)|oklab\(.* \/ 0\.7\))$/);
  await expect(sheet, name).toHaveCSS('backdrop-filter', /blur\((40|64)px\)/);
  await shot(sheet.page(), name);
};

test('every drawer is the same glass: share, comments, emojis', async ({ page }) => {
  await openApp(page);
  const sheet = page.locator('.sheet').last();
  await post(page).getByRole('button', { name: /share/i }).first().click();
  await isGlass(sheet, 'share');
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await post(page).locator('button:has(svg.lucide-message-circle)').first().click();
  await isGlass(page.locator('[data-reply-bar]').locator('xpath=ancestor::div[contains(@class, "rounded-t-[35px]")][1]'), 'comments');
  await page.locator('[data-reply-bar] button').nth(2).click();
  await isGlass(page.locator('[data-emoji-drawer]'), 'emojis');
});

test('the profile card is glass, solid once it is pulled up, and brings the cover into the full profile', async ({ page }) => {
  await openApp(page);
  await post(page).getByText('bob.mock.test').first().click();
  const card = page.locator('[data-user-card]');
  await isGlass(card, 'card');
  const cover = card.locator('[data-profile-banner]');
  await expect(cover).toHaveCSS('opacity', '0');
  await page.waitForTimeout(500);
  const box = (await card.boundingBox())!;
  const drag = (type: string, y: number) => card.evaluate((el, [t, cy]) => {
    const touch = new Touch({ identifier: 1, target: el, clientX: 200, clientY: cy as number });
    el.dispatchEvent(new TouchEvent(t as string, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [touch], changedTouches: [touch] }));
  }, [type, y] as const);
  await drag('touchstart', box.y + 40);
  for (let i = 1; i <= 6; i++) { await drag('touchmove', box.y + 40 - i * 30); await page.waitForTimeout(30); }
  await expect(card).toHaveCSS('background-color', 'rgb(10, 10, 10)');
  expect(Number(await cover.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0.2);
  await shot(page, 'card-up');
  await drag('touchend', box.y - 140);
  await expect(card).toHaveCount(0);
  const own = page.locator('[data-profile-banner]').filter({ visible: true });
  await expect(own.locator('img')).toHaveAttribute('src', /banner-2/);
  // Already read by the card: it doesn't fade in again.
  await expect(own.locator('img')).not.toHaveClass(/animate-fade-in/);
});

test('my profile shows its cover from the screen\'s top; its thumbnails have a thin border', async ({ page }) => {
  await openApp(page);
  await dock(page, 4).click();
  const cover = page.locator('[data-profile-banner]').filter({ visible: true });
  await expect(cover.locator('img')).toHaveAttribute('src', /banner-1/);
  expect((await cover.boundingBox())!.y).toBeCloseTo(0, 0);
  await expect(page.locator('[data-profile-glow]').filter({ visible: true })).toHaveCount(0);
  const border = () => page.locator('.desk-tile').filter({ visible: true }).first().evaluate((el) => getComputedStyle(el, '::after').borderTopColor);
  expect(await border()).toBe('rgba(255, 255, 255, 0.07)');
});

test('the composer keeps its own glass', async ({ page }) => {
  await openApp(page);
  await dock(page, 2).click();
  const composer = page.locator('[data-composer]');
  await expect(composer).toBeInViewport();
  await expect(composer).not.toHaveCSS('background-color', 'rgba(10, 10, 10, 0.7)');
});
