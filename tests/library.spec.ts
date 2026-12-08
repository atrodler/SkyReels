import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, type MockState, SAVED_LIST } from './mockBluesky';

// Library drawer (owner 2026-12-08, docs/design/library/options-1.png): Saved (Bluesky's own
// bookmarks), Likes, Lists, History (this device only).

const openApp = async (page: Page, options: Parameters<typeof mockBluesky>[1] = { library: true }) => {
  const { state } = await mockBluesky(page, options);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};

const library = (page: Page) => page.getByRole('dialog', { name: 'Library' });

const openLibrary = async (page: Page, row: 'Saved' | 'Likes' | 'Lists' | 'History' = 'Saved') => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.waitForTimeout(400);
  await page.getByText(row, { exact: true }).first().click();
  await expect(library(page)).toBeInViewport();
  await page.waitForTimeout(500); // opening slide
};

const tab = (page: Page, name: string) => library(page).getByRole('tab', { name });
const tiles = (page: Page) => library(page).locator('[data-library-tile]');
const wrote = (state: MockState, method: string) => state.writes.filter((w) => w.method === method);

test('tabs: Saved shows the bookmarks, Likes the likes; only the active tab is named', async ({ page }) => {
  await openApp(page);
  await openLibrary(page, 'Saved');
  await expect(tab(page, 'Saved')).toHaveAttribute('aria-selected', 'true');
  await expect(library(page).getByText('Only you see them')).toBeVisible();
  await expect(tiles(page)).toHaveCount(2);
  await expect(tiles(page).first()).toHaveAttribute('data-library-tile', /portrait$/);
  // Filters: the quote has its photo too, so "Text" is empty.
  await library(page).getByRole('button', { name: 'Text', exact: true }).click();
  await expect(tiles(page)).toHaveCount(0);
  await library(page).getByRole('button', { name: 'All', exact: true }).click();

  await tab(page, 'Likes').click();
  await expect(tab(page, 'Likes')).toHaveAttribute('aria-selected', 'true');
  await expect(tiles(page)).toHaveCount(2);
  await expect(tiles(page).first()).toHaveAttribute('data-library-tile', /gallery$/);
  const label = (name: string) => tab(page, name).locator('span').last().evaluate((el) => el.getBoundingClientRect().width);
  await expect.poll(() => label('Likes')).toBeGreaterThan(20);
  await expect.poll(() => label('Saved')).toBe(0);
});

test("the post menu's Save really saves (Bluesky bookmark) and the Library shows it", async ({ page }) => {
  const state = await openApp(page, {});
  await page.getByRole('button', { name: 'More options' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved to your library')).toBeVisible();
  expect(wrote(state, 'app.bsky.bookmark.createBookmark')[0].body.uri).toMatch(/portrait$/);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await openLibrary(page, 'Saved');
  await expect(tiles(page)).toHaveCount(1);
});

test('manage Saved: the selected bookmarks go, the posts stay', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Saved');
  await library(page).getByRole('button', { name: 'Manage' }).click();
  await expect(library(page).getByText('The posts stay on Bluesky')).toBeVisible();
  await tiles(page).first().click();
  await expect(tiles(page).first()).toHaveAttribute('aria-pressed', 'true');
  await library(page).locator('[data-library-action]').click();
  await expect(tiles(page)).toHaveCount(1);
  expect(wrote(state, 'app.bsky.bookmark.deleteBookmark').map((w) => w.body.uri)).toEqual([expect.stringMatching(/portrait$/)]);
  await expect(page.getByText('Removed from saved')).toBeVisible();
});

test('manage Likes: unlike takes the like back', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Likes');
  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Select all' }).click();
  await expect(library(page).locator('[data-library-action]')).toHaveText(/Unlike 2 posts/);
  await library(page).locator('[data-library-action]').click();
  await expect(library(page).getByText('No likes yet')).toBeVisible();
  expect(wrote(state, 'com.atproto.repo.deleteRecord').filter((w) => w.body.collection === 'app.bsky.feed.like')).toHaveLength(2);
});

test('lists: mine and saved; a list opens its accounts; deleting mine asks first, a saved one is just un-saved', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Lists');
  await expect(library(page).getByText('My lists')).toBeVisible();
  await expect(library(page).locator('[data-library-list="Photographers I love"]')).toBeVisible();
  await expect(library(page).locator('[data-library-list="Science communicators"]')).toContainText('by @bob.mock.test');

  await library(page).getByText('Photographers I love').click();
  await expect(library(page).getByText('@bob.mock.test')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(library(page).getByText('My lists')).toBeVisible();

  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Delete Spam and bots' }).click();
  const ask = page.getByRole('alertdialog', { name: /Delete “Spam and bots”/ });
  await expect(ask).toContainText('not muted or blocked by it any more');
  await ask.getByRole('button', { name: 'Delete list' }).click();
  await expect(library(page).locator('[data-library-list="Spam and bots"]')).toHaveCount(0);
  expect(wrote(state, 'com.atproto.repo.deleteRecord').find((w) => w.body.collection === 'app.bsky.graph.list')?.body.rkey).toBe('bots');

  await library(page).getByRole('button', { name: 'Stop saving Science communicators' }).click();
  await expect(library(page).locator('[data-library-list="Science communicators"]')).toHaveCount(0);
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2').items.some((i: any) => i.value === SAVED_LIST.uri)).toBe(false);
});

test('a new list is created from the Lists tab', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Lists');
  await library(page).getByText('New list').click();
  await library(page).getByPlaceholder('List name').fill('Cats');
  await library(page).getByRole('button', { name: 'Create' }).click();
  await expect(library(page).locator('[data-library-list="Cats"]')).toBeVisible();
  expect(wrote(state, 'com.atproto.repo.createRecord').find((w) => w.body.collection === 'app.bsky.graph.list')?.body.record.name).toBe('Cats');
});

test('history: the posts seen on this device, newest first; can be cleared and switched off', async ({ page }) => {
  await openApp(page);
  await page.waitForTimeout(2000); // the first post stays on screen long enough to count
  await openLibrary(page, 'History');
  const rows = library(page).locator('[data-history-row]');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-history-row', /portrait$/);
  await expect(rows.first()).toContainText('Seen at');
  await expect(library(page).getByText('Today')).toBeVisible();

  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Clear all history' }).click();
  await page.getByRole('alertdialog', { name: 'Clear all history?' }).getByRole('button', { name: 'Clear history' }).click();
  await expect(rows).toHaveCount(0);

  await library(page).getByRole('button', { name: 'Keep history' }).click();
  await expect(library(page).getByText('History is off')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('skyreels_history_off'))).toBe('1');
});

test('a tile opens its post; back returns to the Library on the same tab', async ({ page }) => {
  await openApp(page);
  await openLibrary(page, 'Saved');
  await tab(page, 'Likes').click();
  await tiles(page).first().click();
  await expect(library(page)).toHaveCount(0);
  // The post viewer on the Profile page shows it.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('div')].some((d) => d.textContent === 'A gallery with three images.'
    && (() => { const r = d.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()))).toBe(true);
  expect(await page.locator('div.snap-x.snap-mandatory').first().evaluate((el) => el.scrollLeft / el.clientWidth)).toBe(3);
  await page.evaluate(() => history.back());
  await expect(library(page)).toBeInViewport();
  await expect(tab(page, 'Likes')).toHaveAttribute('aria-selected', 'true');
});
