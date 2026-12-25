import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The ⋯ menu of a profile card / full profile (components/profile/ProfileContextMenu.tsx, owner 2026-12-13).

const openBobMenu = async (page: Page, options: Parameters<typeof mockBluesky>[1] = {}) => {
  const { state } = await mockBluesky(page, options);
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
  // One back returns to where the menu was opened (not to Explore first).
  await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
  await expect(page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]')).toBeInViewport();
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

test('"Add to lists": my lists with a check where they are; a tap takes them out or adds them; a new list has them in it', async ({ page }) => {
  const { state, menu } = await openBobMenu(page, { library: true });
  await menu.getByRole('button', { name: 'Add to lists' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add to lists' });
  await expect(drawer).toContainText('@bob.mock.test');
  const friends = drawer.getByRole('checkbox', { name: 'Photographers I love' });
  await expect(friends).toHaveAttribute('aria-checked', 'true');
  await expect(drawer.getByRole('checkbox', { name: 'Spam and bots' })).toHaveAttribute('aria-checked', 'true');
  await expect(drawer.getByText('Moderation list · 1 person')).toBeVisible();
  await friends.click();
  await expect(friends).toHaveAttribute('aria-checked', 'false');
  expect(wrote(state, 'com.atproto.repo.deleteRecord').map((w: any) => w.body.collection)).toEqual(['app.bsky.graph.listitem']);
  await friends.click();
  await expect(friends).toHaveAttribute('aria-checked', 'true');
  expect(wrote(state, 'com.atproto.repo.createRecord').map((w: any) => [w.body.collection, w.body.record.subject])).toEqual([['app.bsky.graph.listitem', 'did:plc:testuser2']]);
  await drawer.getByRole('button', { name: 'New list' }).click();
  await drawer.getByRole('textbox', { name: 'List name' }).fill('Hikers');
  await drawer.getByRole('button', { name: 'Create' }).click();
  await expect(drawer.getByRole('checkbox', { name: 'Hikers' })).toHaveAttribute('aria-checked', 'true');
  // Back closes the drawer.
  await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
  await expect(drawer).toHaveCount(0);
});

test('"Add to starter packs": none yet explains it; creating one puts them (and me) in it', async ({ page }) => {
  const { state, menu } = await openBobMenu(page);
  await menu.getByRole('button', { name: 'Add to starter packs' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add to starter packs' });
  await expect(drawer.getByText('You have no starter packs yet')).toBeVisible();
  await drawer.getByRole('button', { name: 'Create a starter pack' }).click();
  await drawer.getByRole('textbox', { name: 'Starter pack name' }).fill('Film people');
  await drawer.getByRole('button', { name: 'Create' }).click();
  await expect(drawer.getByRole('checkbox', { name: 'Film people' })).toHaveAttribute('aria-checked', 'true');
  await expect(drawer.getByText('Starter pack · 2 people')).toBeVisible();
  const created = wrote(state, 'com.atproto.repo.createRecord').map((w: any) => [w.body.collection, w.body.record.purpose ?? w.body.record.subject ?? w.body.record.name]);
  expect(created).toEqual([
    ['app.bsky.graph.list', 'app.bsky.graph.defs#referencelist'],
    ['app.bsky.graph.starterpack', 'Film people'],
    ['app.bsky.graph.listitem', 'did:plc:testuser1'],
    ['app.bsky.graph.listitem', 'did:plc:testuser2'],
  ]);
});
