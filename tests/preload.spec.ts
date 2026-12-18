import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, BOB } from './mockBluesky';

// Owner 2026-12-18: the profile card and the feed details drawer filled in after opening. The author of a post that
// stays on screen a moment is read ahead (in memory, a few minutes), and a card whose profile isn't read yet opens
// once it arrives (900 ms at most); the feed's creator comes with the feeds list.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const BIO = 'Fresh bio of Bob, read from his profile.';

/** A text post by Bob whose author, as on Bluesky, comes without bio or counts. Bob's profile answers after
 *  `delay.ms`; everyone else's as the mock does. Returns the requests for Bob's profile. */
const openWithBob = async (page: Page, delay: { ms: number }) => {
  await mockBluesky(page);
  const author = { did: BOB.did, handle: BOB.handle, displayName: BOB.displayName, avatar: BOB.avatar };
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill(json({ feed: [{ post: mockPost('words', author, 'A few words from Bob, with no picture at all.') }] })));
  const asked: number[] = [];
  await page.route(/app\.bsky\.actor\.getProfile\?/, async (route) => {
    const actor = new URL(route.request().url()).searchParams.get('actor');
    if (route.request().method() === 'OPTIONS' || (actor !== BOB.did && actor !== BOB.handle)) return route.fallback();
    asked.push(Date.now());
    await new Promise((r) => setTimeout(r, delay.ms));
    await route.fulfill(json({ ...BOB, description: BIO, followersCount: 777 })).catch(() => {});
  });
  await page.addInitScript(() => localStorage.setItem('skyreels_hide_text_only', '0'));
  await page.goto('/');
  await expect(page.getByText('A few words from Bob').first()).toBeVisible();
  return asked;
};
const card = (page: Page) => page.locator('[data-user-card]');

test("after a moment on a post, its author's profile card opens complete at once", async ({ page }) => {
  const delay = { ms: 0 };
  const asked = await openWithBob(page, delay);
  await page.waitForTimeout(2500); // the post stays on screen a moment: Bob's profile is read ahead
  expect(asked.length).toBe(1);
  delay.ms = 5000; // from now on Bob's profile would take 5 s
  await page.locator('[data-active] [data-username-pill]').first().click();
  await expect(card(page)).toBeVisible({ timeout: 1000 });
  await expect(card(page).getByText(BIO)).toBeVisible({ timeout: 100 });
  await expect(card(page)).toContainText('777');
  expect(asked.length).toBe(1); // nothing asked again
});

test('a card whose profile is not read yet opens with it, never filling in after', async ({ page }) => {
  const delay = { ms: 500 };
  await openWithBob(page, delay);
  await page.locator('[data-active] [data-username-pill]').first().click(); // at once, before any read-ahead
  await expect(card(page)).toBeVisible({ timeout: 3000 });
  // The moment it shows, the bio and counts are already there.
  expect(await card(page).getByText(BIO).count()).toBe(1);
  await expect(card(page)).toContainText('777');
});

test("a saved feed's details show its creator's name and photo at once", async ({ page }) => {
  await mockBluesky(page);
  const gate = { slow: false };
  await page.route(/app\.bsky\.feed\.getFeedGenerator\?|com\.atproto\.repo\.getRecord\?.*generator/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (gate.slow) await new Promise((r) => setTimeout(r, 5000));
    await route.fallback().catch(() => {}); // (the mock answers)
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  gate.slow = true;
  // The feed pill's menu of pinned feeds, and the (i) of Mock Photos.
  const pill = page.locator('div.rounded-full', { has: page.locator('button[aria-haspopup="listbox"]') }).first();
  await pill.locator('button[aria-haspopup="listbox"]').nth(1).click();
  const row = page.locator('[data-pinned-feeds-list] [role="option"]', { hasText: 'Mock Photos' });
  await row.locator('span[role="button"]').last().click();
  const creator = page.getByRole('dialog', { name: 'Feed details' }).locator('[data-feed-creator]');
  await expect(creator).toContainText(BOB.displayName, { timeout: 1000 });
  await expect(creator.locator('img')).toHaveCount(1);
});
