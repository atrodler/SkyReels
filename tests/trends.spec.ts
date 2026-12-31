import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, BOB } from './mockBluesky';

// Trends, design "B1", and Settings → Network Status (owner 2026-12-31, docs/history/design/network-status/): the first topic is
// large, over the cover of an article of a known outlet that speaks of it, or without a picture; the network's numbers are only
// real ones (the live stream, Jetstream's replay, the relay) and nothing of it is asked before its page is opened.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

test('Network Status is in Settings: real numbers, asked only when it is opened', async ({ page }) => {
  page.setDefaultTimeout(9000);
  await mockBluesky(page);
  // A fake Jetstream: a replay (with a cursor) sends 3.5 s of creates, 10 per second; live sends 10 per second.
  const replays: string[] = [];
  let live = 0, liveOpen = 0, hosts = 0;
  await page.routeWebSocket(/jetstream/, (ws) => {
    const cursor = new URL(ws.url()).searchParams.get('cursor');
    const event = (time: number, collection: string) => JSON.stringify({ time_us: time, kind: 'commit', commit: { operation: 'create', collection } });
    if (cursor) {
      replays.push(cursor);
      for (let i = 0; i <= 35; i++) ws.send(event(Number(cursor) + i * 100_000, i % 2 ? 'app.bsky.feed.like' : 'app.bsky.feed.post'));
      return;
    }
    live++; liveOpen++;
    let t = 0;
    const timer = setInterval(() => ws.send(event(t++, 'app.bsky.feed.like')), 100);
    ws.onClose(() => { clearInterval(timer); liveOpen--; });
  });
  await page.route(/com\.atproto\.sync\.listHosts/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    hosts++;
    return route.fulfill({
    status: 200, headers: CORS, contentType: 'application/json',
    body: JSON.stringify({ hosts: [
      { hostname: 'a.host.bsky.network', status: 'active', accountCount: 2_000_000 },
      { hostname: 'pds.example.com', status: 'active', accountCount: 500 },
      { hostname: 'gone.example.com', status: 'offline', accountCount: 9 },
    ] }),
  }); });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  // Neither Trends nor Settings' list ask for any of it.
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.getByRole('button', { name: 'trends', exact: true }).click();
  await page.waitForTimeout(600);
  const openStatus = async () => {
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.getByText('Settings', { exact: true }).first().click();
    await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
    await page.waitForTimeout(500);
    expect([replays.length, live, hosts]).toEqual(seen);
    await page.getByRole('button', { name: /^Network Status/ }).click();
  };
  let seen = [0, 0, 0];
  await openStatus();

  const card = page.locator('[data-network-card]');
  // The chart fills in with one point per hour of the last 24 h (+ now).
  await expect.poll(() => card.locator('[data-network-chart]').getAttribute('data-network-chart'), { timeout: 20000 }).toBe('25');
  expect(replays).toHaveLength(24);
  // Now: about 10 actions per second, listened to for a few seconds.
  await expect.poll(async () => Number(await card.locator('[data-network-now]').textContent()), { timeout: 10000 }).toBeGreaterThan(5);
  await expect(card).toContainText('vs 24h avg');
  // Then everything stays still, with the time it was measured, and nothing goes on arriving (owner 2026-12-30).
  await expect(card.locator('[data-network-time]')).toHaveText(/\d{1,2}:\d{2}/);
  await expect(card.locator('.animate-ping')).toHaveCount(0);
  await expect.poll(() => liveOpen).toBe(0);
  const still = await card.innerText();
  await page.waitForTimeout(2500);
  expect(await card.innerText()).toBe(still);
  expect(live).toBe(1);
  // Servers and accounts: only active hosts count.
  await expect(card.locator('[data-network-signal="servers"]')).toContainText('2');
  await expect(card.locator('[data-network-signal="accounts"]')).toContainText('2.0M');
  // No invented numbers.
  await expect(page.getByText('Capacity')).toHaveCount(0);
  await expect(page.getByText('Health', { exact: false })).toHaveCount(0);
  // The signal cards: icon on the right, the bottom line in the icon's color.
  const look = await card.locator('[data-network-signal="latency"]').evaluate((el) => {
    const icon = el.querySelector('svg')!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const sub = el.lastElementChild as HTMLElement;
    return { iconRight: box.right - icon.right, iconColor: getComputedStyle(el.querySelector('svg')!).color, subColor: getComputedStyle(sub).color, height: box.height };
  });
  expect(look.iconRight).toBeLessThan(16);
  expect(look.subColor).toBe(look.iconColor);
  expect(look.height).toBeLessThan(64);

  // Leaving takes it all away; coming back measures again, with the hours already read kept on this device.
  seen = [24, 1, 1];
  await page.evaluate(() => { history.back(); });
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Close', exact: true }).last().click();
  await openStatus();
  await expect.poll(() => card.locator('[data-network-chart]').getAttribute('data-network-chart'), { timeout: 10000 }).toBe('25');
  await expect.poll(() => live).toBe(2);
  expect(replays).toHaveLength(24);
  // Leaving while it listens stops it.
  await page.evaluate(() => { history.back(); });
  await expect.poll(() => liveOpen, { timeout: 1500 }).toBe(0);
});

const TOPICS = [
  { topic: 't1', displayName: 'Mock telescope images', description: 'Astronomers share the first pictures of a mock galaxy.', postCount: 1925, status: 'trending', category: 'science-tech', startedAt: '2026-01-15T07:00:00Z', link: '/profile/did:plc:trends/feed/t1', actors: [BOB] },
  { topic: 't2', displayName: 'Mock winter weather', description: 'Snow is expected.', postCount: 412, status: 'cooling', category: 'other', startedAt: '2026-01-13T12:00:00Z', link: '/profile/did:plc:trends/feed/t2', actors: [] },
];
const article = (id: string, uri: string, title: string, likeCount: number) => ({ post: {
  uri: `at://${BOB.did}/app.bsky.feed.post/${id}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', author: BOB, indexedAt: '2026-01-15T07:00:00Z', likeCount, labels: [],
  record: { $type: 'app.bsky.feed.post', text: 'look', createdAt: '2026-01-15T07:00:00Z' },
  embed: { $type: 'app.bsky.embed.external#view', external: { uri, title, description: 'Astronomers show a galaxy.', thumb: `https://cdn.bsky.app/img/${id}.jpg` } },
} });
const openTrends = async (page: Page, posts: unknown[]) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.unspecced\.getTrends/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ trends: TOPICS }) }));
  await page.route(/app\.bsky\.feed\.getFeed\?.*trends/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ feed: posts }) }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.getByRole('button', { name: 'trends', exact: true }).click();
  await expect(page.locator('[data-trend-lead]')).toBeVisible();
};

test('Trends: the first topic large, over the cover of an article of a known outlet that speaks of it', async ({ page }) => {
  await openTrends(page, [
    article('blog', 'https://someone.example.com/a', 'Mock telescope images of a galaxy', 900),
    article('other', 'https://www.theguardian.com/b', 'Something else entirely', 800),
    article('good', 'https://edition.cnn.com/c', 'Telescope sends images of a mock galaxy', 5),
  ]);
  const lead = page.locator('[data-trend-lead]');
  await expect(lead.locator('[data-trend-cover]')).toHaveAttribute('src', /good/);
  await expect(lead.locator('[data-trend-outlet]')).toHaveText('CNN');
  await expect(lead).toContainText('Astronomers share the first pictures');
  await expect(lead.locator('[data-trend-status]')).toHaveText('Rising');
  await expect(lead).toContainText('1.9k posts');
  await expect(lead).toContainText('Tech & Science');
  await expect(lead).toContainText('5h');
  await expect(lead.locator('[data-trend-faces] img')).toHaveCount(1);
  // The others in rows: what happens with them is an icon under their number. The network's card is gone.
  const second = page.locator('[data-trend="t2"]');
  await expect(second).toContainText('2d');
  await expect(second).toContainText('Snow is expected.');
  await expect(second.getByRole('img', { name: 'Cooling' })).toBeVisible();
  await expect(page.locator('[data-network-card]')).toHaveCount(0);
  await lead.click();
  await expect(page.locator('input[type="text"], input[type="search"]').first()).toHaveValue('Mock telescope images');
});

test('Trends: no article speaks of the first topic, no picture', async ({ page }) => {
  await openTrends(page, [article('blog', 'https://someone.example.com/a', 'Mock telescope images of a galaxy', 900), article('other', 'https://www.theguardian.com/b', 'Something else entirely', 800)]);
  await expect(page.locator('[data-trend-lead]')).toContainText('Mock telescope images');
  await expect(page.locator('[data-trend-cover], [data-trend-outlet]')).toHaveCount(0);
});
