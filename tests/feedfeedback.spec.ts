import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, BOB } from './mockBluesky';

// Feed feedback (services/feedFeedback.ts), owner 2026-12-09: Bluesky's feeds kept showing the
// same posts in SkyReels while the official app got new ones. Like Bluesky's app, SkyReels now
// tells a feed that accepts interactions what was seen / liked / asked more or less of.

const FEED_URI = `at://${BOB.did}/app.bsky.feed.generator/photos`;
const sentInteractions = (state: any) => state.writes.filter((w: any) => w.method === 'app.bsky.feed.sendInteractions');
const postMenu = (page: Page) => page.locator('div[class*="rounded-t-[35px]"]', { has: page.getByRole('button', { name: 'Copy text' }) }).first();

/** The app goes to the background: everything queued is sent at once. */
const hideApp = (page: Page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
});

const openApp = async (page: Page) => {
  const { state } = await mockBluesky(page) as any;
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};

test('a post seen in a feed is told to that feed, through its generator, with its feedContext and reqId', async ({ page }) => {
  const state = await openApp(page);
  await hideApp(page);
  await expect.poll(() => sentInteractions(state).length).toBeGreaterThan(0);
  const [w] = sentInteractions(state);
  expect(w.proxy).toBe('did:web:feed.mock.test#bsky_fg');
  expect(w.body.feed).toBe(FEED_URI);
  expect(w.body.interactions[0]).toMatchObject({
    event: 'app.bsky.feed.defs#interactionSeen',
    item: expect.stringContaining('/app.bsky.feed.post/'),
    feedContext: 'ctx-0',
    reqId: 'req-1',
  });
});

test('"Show more like this" really reaches the feed (requestMore)', async ({ page }) => {
  const state = await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await postMenu(page).getByRole('button', { name: 'Show more like this' }).click();
  await expect.poll(() => sentInteractions(state).flatMap((w: any) => w.body.interactions.map((i: any) => i.event)))
    .toContain('app.bsky.feed.defs#requestMore');
});

test('a feed that does not accept interactions gets nothing, and its posts have no "Show more / less"', async ({ page }) => {
  const { state } = await mockBluesky(page) as any;
  await page.route(/\/xrpc\/app\.bsky\.feed\.getFeedGenerator\?/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    return route.fulfill({
      status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: JSON.stringify({ view: { uri: FEED_URI, did: 'did:web:feed.mock.test', creator: BOB, displayName: 'Mock Photos', acceptsInteractions: false, indexedAt: new Date().toISOString() }, isOnline: true, isValid: true }),
    });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'More options' }).first().click();
  await expect(postMenu(page).getByRole('button', { name: 'Copy text' })).toBeVisible();
  await expect(postMenu(page).getByRole('button', { name: 'Show more like this' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await hideApp(page);
  await page.waitForTimeout(1000);
  expect(sentInteractions(state)).toHaveLength(0);
});
