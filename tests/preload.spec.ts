import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, BOB } from './mockBluesky';

// Owner 2026-12-18: the profile card and the feed details drawer filled in a second after opening. The card now shows
// the profile the app already read (the Profile page beside the feed reads the author of the post on screen), and
// the feed's creator comes with the feeds list. Neither asks Bluesky for anything more.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

/** Once `gate.slow` is set, answers to `re` take 5 s (so only what was read before shows at once). */
const slowAfter = async (page: Page, re: RegExp, answer: () => unknown) => {
  const gate = { slow: false };
  await page.route(re, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (gate.slow) await new Promise((r) => setTimeout(r, 5000));
    await route.fulfill(json(answer())).catch(() => {});
  });
  return gate;
};

test("the post author's profile card opens complete, with the profile the app already read", async ({ page }) => {
  await mockBluesky(page);
  // As on Bluesky: a post's author comes without bio or counts; only their profile has them.
  const author = { did: BOB.did, handle: BOB.handle, displayName: BOB.displayName, avatar: BOB.avatar };
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill(json({ feed: [{ post: mockPost('words', author, 'A few words from Bob, with no picture at all.') }] })));
  await page.addInitScript(() => localStorage.setItem('skyreels_hide_text_only', '0'));
  const gate = await slowAfter(page, /app\.bsky\.actor\.getProfile\?/, () => ({ ...BOB, description: 'Fresh bio of Bob, read from his profile.' }));
  await page.goto('/');
  await expect(page.getByText('A few words from Bob').first()).toBeVisible();
  await page.waitForTimeout(2500); // the post stays on screen a moment
  gate.slow = true;
  await page.locator('[data-active] [data-username-pill]').first().click();
  await expect(page.locator('[data-user-card]').getByText('Fresh bio of Bob, read from his profile.')).toBeVisible({ timeout: 1000 });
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
