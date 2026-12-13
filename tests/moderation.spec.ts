import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// The account's moderation settings apply everywhere, like Bluesky (owner 2026-12-09): besides Home,
// Explore, search posts and comments, also profile grids, notifications and people found by search.

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const CORS = { 'access-control-allow-origin': '*' };
const LABELER = 'did:plc:ar7c4by46qjdydhdevvrndac';
const AT = '2026-01-15T10:00:00.000Z';
const person = (n: number, handle: string, name: string, extra: Record<string, unknown> = {}) => ({
  did: `did:plc:mod${n}`, handle, displayName: name, avatar: `https://img.mock.test/avatar-mod${n}.svg`,
  viewer: { muted: false, blockedBy: false }, labels: [], indexedAt: AT, ...extra,
});
const MUTED = person(1, 'loud.mock.test', 'Loud Mock', { viewer: { muted: true, blockedBy: false } });
const HIDDEN = person(2, 'hidden.mock.test', 'Hidden Mock', { labels: [{ src: LABELER, uri: 'did:plc:mod2', val: '!hide', cts: AT }] });

const loaded = (page: Page) => expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();

test('a profile grid leaves out hidden posts and covers warned ones', async ({ page }) => {
  await mockBluesky(page, { postLabels: { portrait: ['!warn'], gallery: ['graphic-media'] } });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await dock(page, 4).click();
  const grid = page.locator('[data-profile-grid]');
  await expect(grid).toBeVisible();
  // Graphic media counts as adult content, off by default: left out. "!warn": covered, with its reason.
  await expect(grid.locator('[data-profile-tile]')).toHaveCount(3);
  const warned = grid.locator('[data-tile-warning]');
  await expect(warned).toHaveCount(1);
  await expect(warned).toContainText('Content Warning');
});

test('notifications from a muted account are left out', async ({ page }) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.notification\.listNotifications/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const follow = (author: any, id: string) => ({
      uri: `at://${author.did}/app.bsky.graph.follow/${id}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', author, reason: 'follow',
      record: { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: AT }, isRead: true, indexedAt: AT, labels: [],
    });
    await route.fulfill({ headers: CORS, json: { notifications: [follow(BOB, 'f1'), follow(MUTED, 'f2')] } });
  });
  await page.goto('/');
  await loaded(page);
  await page.getByRole('button', { name: 'Open notifications' }).click();
  await expect(page.getByRole('button', { name: "Open Bob Mock's profile", exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: "Open Loud Mock's profile", exact: true })).toHaveCount(0);
});

test('people with a "hide" label are left out of the search', async ({ page }) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.actor\.searchActors\?/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({ headers: CORS, json: { actors: [BOB, HIDDEN] } });
  });
  await page.goto('/');
  await loaded(page);
  await dock(page, 1).click();
  await page.getByLabel('Search', { exact: true }).click();
  const box = page.getByRole('textbox', { name: 'Search' });
  await box.fill('mock');
  await box.press('Enter');
  await page.locator('[data-search-filters]').getByRole('radio', { name: 'Users' }).click();
  await expect(page.locator('[data-search-result="user"]').filter({ hasText: 'Bob Mock' })).toBeVisible();
  await expect(page.locator('[data-search-result="user"]').filter({ hasText: 'Hidden Mock' })).toHaveCount(0);
});
