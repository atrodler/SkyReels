import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The ⋯ menu of a profile card / full profile (components/ProfileContextMenu.tsx, owner 2026-12-13).

const openBobMenu = async (page: Page) => {
  const { state } = await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByText('bob.mock.test').first().click();
  await expect(page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]')).toBeInViewport();
  await page.waitForTimeout(700);
  await page.locator('div[class*="z-[900]"]').getByRole('button', { name: 'Profile options' }).click();
  const menu = page.getByRole('dialog', { name: 'Profile options' });
  await expect(menu).toBeVisible();
  await page.waitForTimeout(500);
  return { state, menu };
};
const wrote = (state: any, method: string) => state.writes.filter((w: any) => w.method === method);

test('no "Copy link to profile"; "Search posts" searches that account\'s posts', async ({ page }) => {
  const { menu } = await openBobMenu(page);
  await expect(menu.getByRole('button', { name: /Copy link/ })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Search posts' }).click();
  await expect(page.locator('input[type="search"], input[placeholder*="Search"]').filter({ visible: true }).first()).toHaveValue('from:bob.mock.test');
});

test('mute and block are sent to Bluesky, and the menu then offers to undo them', async ({ page }) => {
  const { state, menu } = await openBobMenu(page);
  await menu.getByRole('button', { name: 'Mute account' }).click();
  await expect.poll(() => wrote(state, 'app.bsky.graph.muteActor').map((w: any) => w.body.actor)).toEqual(['did:plc:testuser2']);
  await expect(page.getByText('@bob.mock.test muted')).toBeVisible();
  await expect(menu).toHaveCount(0, { timeout: 3000 });
  await page.locator('div[class*="z-[900]"]').getByRole('button', { name: 'Profile options' }).click();
  await page.waitForTimeout(500);
  await menu.getByRole('button', { name: 'Unmute account' }).click();
  await expect.poll(() => wrote(state, 'app.bsky.graph.unmuteActor').length).toBe(1);
  await expect(menu).toHaveCount(0, { timeout: 3000 });
  await page.locator('div[class*="z-[900]"]').getByRole('button', { name: 'Profile options' }).click();
  await page.waitForTimeout(500);
  await menu.getByRole('button', { name: 'Block account' }).click();
  await expect.poll(() => wrote(state, 'com.atproto.repo.createRecord').map((w: any) => w.body.collection)).toEqual(['app.bsky.graph.block']);
  await expect(menu).toHaveCount(0, { timeout: 3000 });
  await page.locator('div[class*="z-[900]"]').getByRole('button', { name: 'Profile options' }).click();
  await page.waitForTimeout(500);
  await menu.getByRole('button', { name: 'Unblock account' }).click();
  await expect.poll(() => wrote(state, 'com.atproto.repo.deleteRecord').map((w: any) => w.body.collection)).toEqual(['app.bsky.graph.block']);
});

test('"Report account" opens the report drawer for that account', async ({ page }) => {
  const { menu } = await openBobMenu(page);
  await menu.getByRole('button', { name: 'Report account' }).click();
  await expect(page.getByRole('dialog', { name: /Report/ })).toContainText('@bob.mock.test');
});
