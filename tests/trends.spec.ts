import { test, expect } from '@playwright/test';
import { mockBluesky, BOB } from './mockBluesky';

// Trends, design "A" (owner 2026-12-08, docs/history/design/trends/options-1.png + options-2.png): the network
// card shows only real numbers — actions per second from the live stream, the last 24 h read from
// Jetstream's replay (one slice per hour), servers/accounts from the relay — and each trend says
// how hot it is, its posts, topic, age and who is posting.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

test('the network card and the trends use real data', async ({ page }) => {
  await mockBluesky(page);
  // A fake Jetstream: a replay (with a cursor) sends 3.5 s of creates, 10 per second; live sends 10 per second.
  const replays: string[] = [];
  let live = 0, liveOpen = 0;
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
  await page.route(/com\.atproto\.sync\.listHosts/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({
    status: 200, headers: CORS, contentType: 'application/json',
    body: JSON.stringify({ hosts: [
      { hostname: 'a.host.bsky.network', status: 'active', accountCount: 2_000_000 },
      { hostname: 'pds.example.com', status: 'active', accountCount: 500 },
      { hostname: 'gone.example.com', status: 'offline', accountCount: 9 },
    ] }),
  }));
  await page.route(/app\.bsky\.unspecced\.getTrends/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({
    status: 200, headers: CORS, contentType: 'application/json',
    body: JSON.stringify({ trends: [
      { topic: 't1', displayName: 'Mock telescope images', postCount: 1925, status: 'trending', category: 'science-tech', startedAt: '2026-01-15T07:00:00Z', link: '/x', actors: [BOB] },
      { topic: 't2', displayName: 'Mock winter weather', postCount: 412, status: 'cooling', category: 'other', startedAt: '2026-01-13T12:00:00Z', link: '/y', actors: [] },
    ] }),
  }));

  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.getByRole('button', { name: 'trends', exact: true }).click();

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
  // Leaving the tab and coming back measures again; so does refreshing it (the dock's button, at the top).
  await page.getByRole('button', { name: 'feeds', exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'trends', exact: true }).click();
  await expect.poll(() => live).toBe(2);
  await expect(card.locator('[data-network-time]')).toHaveText(/\d{1,2}:\d{2}/, { timeout: 8000 });
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect.poll(() => live).toBe(3);
  await expect.poll(() => liveOpen, { timeout: 8000 }).toBe(0);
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

  // Trends: status, posts, topic, age, who posts; tapping one searches it.
  const first = page.locator('[data-trend="t1"]');
  await expect(first).toContainText('Mock telescope images');
  await expect(first.locator('[data-trend-status="trending"]')).toHaveText('Rising');
  await expect(first).toContainText('1.9k posts');
  await expect(first).toContainText('Tech & Science');
  await expect(first).toContainText('5h');
  await expect(first.locator('img')).toHaveCount(1);
  await expect(page.locator('[data-trend="t2"]')).toContainText('2d');
  await first.click();
  await expect(page.locator('input[type="text"], input[type="search"]').first()).toHaveValue('Mock telescope images');

  // The hours already read are kept on this device: coming back reads none again.
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  replays.length = 0;
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.getByRole('button', { name: 'trends', exact: true }).click();
  await expect.poll(() => card.locator('[data-network-chart]').getAttribute('data-network-chart'), { timeout: 10000 }).toBe('25');
  expect(replays).toHaveLength(0);
});
