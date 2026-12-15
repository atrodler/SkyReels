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

test("Bluesky's own feeds are asked like Bluesky's app asks them: languages, interests with their date, place and time zone", async ({ page }) => {
  // Owner 2026-12-13: Bluesky's "Video" feed showed other things than in Bluesky.
  const { state } = await mockBluesky(page) as any;
  const THEVIDS = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/thevids';
  const saved = state.preferences.find((p: any) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2');
  saved.items = [{ id: 'vids', type: 'feed', value: THEVIDS, pinned: true }];
  state.preferences = state.preferences.filter((p: any) => p.$type !== 'app.bsky.actor.defs#savedFeedsPref');
  state.preferences.push({ $type: 'app.bsky.actor.defs#interestsPref', tags: ['art', 'video'], updatedAt: '2026-12-01T10:00:00.000Z' });
  const generator = { uri: THEVIDS, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:video.bsky.app',
    creator: { did: 'did:plc:z72i7hdynmk6r22z27h6tvur', handle: 'bsky.app', displayName: 'Bluesky' }, displayName: 'Video',
    likeCount: 1, indexedAt: '2026-01-01T00:00:00.000Z', labels: [], viewer: {} };
  const json = (body: any) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await page.route(/app\.bsky\.feed\.getFeedGenerators\b/, (route) => route.fulfill(json({ feeds: [generator] })));
  await page.route(/app\.bsky\.feed\.getFeedGenerator\?/, (route) => route.fulfill(json({ view: generator, isOnline: true, isValid: true })));
  await page.route(/ip\.bsky\.app\/geolocation/, (route) => route.fulfill({ status: 200, contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ countryCode: 'AR', regionCode: 'C', city: 'Buenos Aires', ip: '203.0.113.7' }) }));
  const request = page.waitForRequest((r) => r.url().includes('app.bsky.feed.getFeed?') && r.url().includes('thevids'));
  await page.goto('/');
  const h = (await request).headers();
  expect(h['accept-language']).toBeTruthy();
  expect(h['accept-language']).not.toMatch(/[;-]/); // plain language codes, like Bluesky's app
  expect(h['x-atproto-bsky-topics']).toBe('art,video;2026-12-01T10:00:00.000Z');
  expect(h['x-atproto-bsky-geo-country']).toBe('AR');
  expect(h['x-atproto-bsky-geo-region']).toBe('C');
  expect(h['x-atproto-bsky-geo-city']).toBe('Buenos%20Aires');
  expect(h['x-atproto-bsky-geo-ip']).toBe('203.0.113.7');
  expect(h['x-atproto-bsky-timezone']).toBeTruthy();
  expect(h['x-atproto-bsky-platform']).toBe('web');
});

// Owner 2026-12-15: "Video" kept the same first video and didn't refresh, and nothing said why. A failed
// refresh keeps the posts on screen and tells the reason Bluesky gave.
test('a refresh that fails says why and keeps the posts', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  let calls = 0;
  await page.route(/app\.bsky\.feed\.getFeed\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!new URL(route.request().url()).searchParams.get('feed')?.endsWith('/photos')) return route.fallback();
    if (calls++ === 0) return route.fallback();
    return route.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ error: 'UpstreamFailure', message: 'feed unavailable' }) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
  await page.waitForLoadState('networkidle');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: p ? [p] : [] });
  await touch('touchStart', { x: 195, y: 300 });
  for (let i = 1; i <= 20; i++) { await touch('touchMove', { x: 195, y: 300 + 10 * i }); await page.waitForTimeout(16); }
  await touch('touchEnd');
  await expect(page.getByText("Couldn't refresh this feed: feed unavailable")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
});

// Owner 2026-12-15: "Video" and some other feeds returned the same posts on every refresh. Bluesky's app
// sends a device id and a session id with its requests (services/deviceIds.ts); SkyReels does too.
test('feeds are asked with the device and session ids, the same on a refresh', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  const seen: { device?: string; session?: string; lang?: string }[] = [];
  page.on('request', (r) => {
    if (!/app\.bsky\.feed\.getFeed\b/.test(r.url()) || r.method() !== 'GET') return;
    if (!new URL(r.url()).searchParams.get('feed')?.endsWith('/photos')) return;
    const h = r.headers();
    seen.push({ device: h['x-atproto-device-id'], session: h['x-atproto-session-id'], lang: h['accept-language'] });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
  await expect.poll(() => seen.length).toBeGreaterThanOrEqual(2);
  expect(seen[0].device).toMatch(/^[0-9a-f-]{36}$/);
  expect(seen[0].session).toMatch(/^[0-9a-f-]{36}$/);
  expect(seen[0].lang).toBeTruthy();
  expect(seen.at(-1)!.device).toBe(seen[0].device);
  expect(seen.at(-1)!.session).toBe(seen[0].session);
});
