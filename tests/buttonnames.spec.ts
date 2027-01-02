import { expect, test, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

/** Big screens: the names of the buttons that are only an icon (owner 2027-01-02, docs/specs/desktop.md). */
const open = async (page: Page, size = { width: 1280, height: 800 }) => {
  await page.setViewportSize(size);
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.locator('[data-sidebar]')).toBeVisible();
  await expect(button(page, 'Like')).toBeVisible();
  await page.waitForLoadState('networkidle');
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
const name = (page: Page) => page.locator('[data-button-name]');

test('a post’s buttons say their name and key, at their left', async ({ page }) => {
  await open(page);
  for (const [label, key] of [['Like', 'L'], ['Comments', 'C'], ['Repost or quote', 'R'], ['Share', 'S'], ['More options', '.']]) {
    await button(page, label).hover();
    await expect(name(page).locator('span')).toHaveText(label);
    await expect(name(page).locator('kbd')).toHaveText(key);
    const [n, b] = [(await name(page).boundingBox())!, (await button(page, label).boundingBox())!];
    expect(n.x + n.width).toBeLessThanOrEqual(b.x);
    expect(Math.abs(n.y + n.height / 2 - b.y - b.height / 2)).toBeLessThan(2);
  }
  await page.mouse.move(600, 400);
  await expect(name(page)).toHaveCount(0);
});

test('a click puts the name away, until the mouse comes back', async ({ page }) => {
  await open(page);
  await button(page, 'Like').hover();
  await expect(name(page)).toBeVisible();
  await page.mouse.down(); await page.mouse.up();
  await expect(name(page)).toHaveCount(0);
  await page.mouse.move(600, 400);
  await button(page, 'Unlike').hover();
  await expect(name(page).locator('span')).toHaveText('Unlike');
});

test('the menu with only icons says each place at its right; with names it doesn’t repeat them', async ({ page }) => {
  await open(page);
  await page.locator('[data-side-row="messages"]').hover();
  await page.waitForTimeout(600);
  await expect(name(page)).toHaveCount(0);
  await page.locator('[data-sidebar-toggle]').click();
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
  const row = page.locator('[data-side-row="explore"]');
  await row.hover();
  await expect(name(page).locator('span')).toHaveText('Explore');
  await expect(name(page).locator('kbd')).toHaveText(['G', 'E']);
  const [n, r] = [(await name(page).boundingBox())!, (await row.boundingBox())!];
  expect(n.x).toBeGreaterThanOrEqual(r.x + r.width);
});

test('the browser’s own name isn’t there at the same time, and comes back after', async ({ page }) => {
  await open(page);
  const toggle = page.locator('[data-sidebar-toggle]');
  await toggle.hover();
  await expect(name(page)).toBeVisible();
  await expect(toggle).not.toHaveAttribute('title');
  await page.mouse.move(600, 400);
  await expect(toggle).toHaveAttribute('title', 'Only icons');
});

test('not in the composer, nor on a phone', async ({ page }) => {
  await open(page);
  await page.keyboard.press('n');
  const composer = page.locator('[data-composer]');
  await expect(composer).toBeVisible();
  await composer.locator('button:has(svg)').filter({ visible: true }).first().hover();
  await page.waitForTimeout(600);
  await expect(name(page)).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await button(page, 'Like').hover();
  await page.waitForTimeout(600);
  await expect(name(page)).toHaveCount(0);
});
