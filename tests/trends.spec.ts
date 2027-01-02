import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import { mockBluesky, BOB } from './mockBluesky';

// Trends, design "B1", and Settings → Network Status (owner 2026-12-31, docs/history/design/network-status/): the first topic is
// large, over the cover of an article of a known outlet that speaks of it, or without a picture; the network's numbers are only
// real ones (the live stream, Jetstream's replay, the relay) and nothing of it is asked before its page is opened.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

/** The network's own services, faked; says what was asked. `slow`: the replays don't end. */
const mockNetwork = async (page: Page, { slow = false, relayDown = false } = {}) => {
  const seen = { replays: [] as number[], open: 0, asked: [] as string[] };
  await page.routeWebSocket(/jetstream/, (ws) => {
    let isOpen = true;
    seen.open++;
    ws.onClose(() => { if (isOpen) seen.open--; isOpen = false; });
    const cursor = Number(new URL(ws.url()).searchParams.get('cursor'));
    if (!cursor) return;
    seen.replays.push(cursor);
    // 10 a second for 3.5 s: a post, then likes and a repost; of the posts, half with a photo, one in four in Spanish.
    const kinds = ['post', 'like', 'like', 'repost', 'like'];
    for (let i = 0; i <= (slow ? 3 : 35); i++) {
      const n = Math.floor(i / 5), kind = kinds[i % 5];
      const record = kind === 'post' ? { langs: [n % 4 ? 'en-US' : 'es'], ...(n % 2 ? { embed: { $type: 'app.bsky.embed.images' } } : {}) } : {};
      ws.send(JSON.stringify({ time_us: cursor + i * 100_000, kind: 'commit', commit: { operation: 'create', collection: `app.bsky.feed.${kind}`, record } }));
    }
  });
  const answer = (at: RegExp, body: unknown, status = 200) => page.route(at, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    seen.asked.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status, headers: CORS, contentType: 'text/plain', body: typeof body === 'string' ? body : JSON.stringify(body) });
  });
  await answer(/_health/, {});
  if (relayDown) await answer(/relay1.*_health/, {}, 503);
  await answer(/status\.bsky\.app\/api/, { page: { status: 'UP' } });
  await answer(/status\.bsky\.app\/history\.rss/, `<rss><channel>${[
    ['Mock outage &amp; delays', 'Incident', '3 hours and 5 minutes', 'Thu, 15 Jan 2026 03:20:00 +0000'], ['Mock works', 'Maintenance', '1 hour', 'Wed, 14 Jan 2026 03:00:00 +0000'], ['Mock old one', 'Incident', '49 minutes', 'Sat, 10 Jan 2026 12:00:00 +0000'], ['Mock too old', 'Incident', '2 hours', 'Mon, 01 Dec 2025 12:00:00 +0000'],
  ].map(([title, type, lasted, from]) => `<item><title>${title}</title><description>\n    Type: ${type}\n    Duration: ${lasted}\n\n    Jan 1 - Resolved - Solved.</description><pubDate>${from}</pubDate></item>`).join('')}</channel></rss>`);
  await answer(/com\.atproto\.sync\.listHosts/, { hosts: [
    { hostname: 'a.host.bsky.network', status: 'active', accountCount: 2_000_000 }, { hostname: 'pds.example.com', status: 'active', accountCount: 5000 },
    { hostname: 'big.example.org', status: 'active', accountCount: 40_000 }, { hostname: 'gone.example.com', status: 'offline', accountCount: 900_000 },
  ] });
  return seen;
};
const openStatus = async (page: Page) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /^Network Status/ }).click();
};
const part = (page: Page, name: string) => page.locator(`[data-network="${name}"]`);

test('Network Status is in Settings: real numbers, asked only when it is opened', async ({ page }) => {
  page.setDefaultTimeout(9000);
  await mockBluesky(page);
  const seen = await mockNetwork(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  // Neither Trends nor Settings' list ask for any of it.
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.getByRole('button', { name: 'trends', exact: true }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await page.waitForTimeout(500);
  expect([seen.replays.length, seen.open, seen.asked.length]).toEqual([0, 0, 0]);
  await page.getByRole('button', { name: /^Network Status/ }).click();

  // An hour per column, the last one chosen, and the same moment yesterday to compare with.
  await expect(page.locator('[data-network-time]')).toHaveText(/Read at \d{1,2}:\d{2}/, { timeout: 20000 });
  await expect(page.locator('[data-network-chart]')).toHaveAttribute('data-network-chart', '24');
  expect(seen.replays).toHaveLength(25);
  await expect(page.locator('[data-network-state]')).toHaveText('Everything is working');
  const day = part(page, 'day');
  await expect(day.locator('[data-network-hour]')).toHaveText('Last hour');
  await expect(day.locator('[data-network-rate]')).toHaveText('10');
  await expect(day).toContainText('vs yesterday');
  await expect(day.locator('[data-network-total]')).toHaveText(/^\d{3}k|^1\.\dM/);
  await expect(day.locator('[data-network-kind="like"]')).toHaveText('Likes6/s');
  await expect(day.locator('[data-hour][aria-pressed="true"]')).toHaveCount(1);
  await expect(day.locator('[data-hour]').last()).toHaveAttribute('aria-pressed', 'true');
  // Another hour's numbers.
  await day.locator('[data-hour]').nth(5).click();
  await expect(day.locator('[data-network-hour]')).toHaveText(/^\d{1,2} [AP]M$/);
  await expect(day).toContainText('vs now');
  await expect(day.locator('[data-hour]').nth(5)).toHaveAttribute('aria-pressed', 'true');
  // The outage of the night (3:20 to 6:25) takes four of its hours.
  await expect(day.locator('[data-network-strip]')).toHaveAttribute('aria-label', 'Hours with problems: 4 of 24');

  await expect(part(page, 'services').locator('[data-service]')).toHaveCount(5);
  await expect(part(page, 'services')).toContainText('all 5 answering');
  // Two weeks of problems, without the planned works.
  await expect(part(page, 'problems').locator('[data-problem]')).toHaveText([/Mock outage & delays.*3 h 5 min/, /Mock old one.*49 min/]);
  await expect(part(page, 'problems').locator('[data-day-problems="1"]')).toHaveCount(2);
  // The independent ones, biggest first; not Bluesky's nor one that is off.
  await expect(part(page, 'servers').locator('[data-server]')).toHaveText(['1big.example.org40k', '2pds.example.com5.0k']);
  await expect(part(page, 'servers')).toContainText('45k accounts live outside Bluesky’s own servers, out of 2.0M');
  await expect(part(page, 'servers')).toContainText('3 servers');
  await expect(part(page, 'posted')).toContainText(/Photos \d+%/);
  await expect(part(page, 'languages')).toContainText(/English \d+%.*Spanish \d+%/);

  // Then everything stays still and nothing goes on arriving.
  await expect.poll(() => seen.open).toBe(0);
  const still = await page.locator('[data-network-page]').innerText(), asked = seen.asked.length;
  await page.waitForTimeout(2000);
  expect(await page.locator('[data-network-page]').innerText()).toBe(still);
  expect([seen.replays.length, seen.asked.length]).toEqual([25, asked]);
  // Read again: only the last hour and yesterday's, the others are kept on this device (the servers too).
  await page.getByRole('button', { name: 'Read again' }).click();
  await expect.poll(() => seen.replays.length).toBe(27);
  await expect(page.locator('[data-network-time]')).toHaveText(/Read at/);
  expect(seen.asked.filter((a) => a.includes('listHosts'))).toHaveLength(1);
});

test('Network Status: leaving stops what is being read, and a service that does not answer is said', async ({ page }) => {
  page.setDefaultTimeout(9000);
  await mockBluesky(page);
  const seen = await mockNetwork(page, { slow: true, relayDown: true });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openStatus(page);
  await expect(page.locator('[data-service="relay"]')).toContainText('No answer');
  await expect(page.locator('[data-network-state]')).toHaveText('Relay doesn’t answer');
  await expect.poll(() => seen.open).toBeGreaterThan(1);
  const started = seen.replays.length;
  await page.evaluate(() => { history.back(); });
  await expect(page.locator('[data-network-page]')).toHaveCount(0);
  await expect.poll(() => seen.open, { timeout: 1500 }).toBe(0);
  await page.waitForTimeout(500);
  expect(seen.replays).toHaveLength(started);
});

test('Network Status on a big screen: columns in a wider window, with nothing to scroll', async ({ page }) => {
  page.setDefaultTimeout(9000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockBluesky(page);
  await mockNetwork(page);
  await page.goto('/');
  await page.getByText('Settings', { exact: true }).first().click();
  const sheet = page.getByRole('dialog');
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  await page.getByRole('button', { name: /^Network Status/ }).click();
  await expect(part(page, 'servers').locator('[data-server]')).toHaveCount(2);
  const day = (await part(page, 'day').boundingBox())!, services = (await part(page, 'services').boundingBox())!;
  expect(services.x).toBeGreaterThan(day.x + day.width);
  expect((await sheet.boundingBox())!.width).toBeGreaterThan(800);
  // What people posted and in which language are two cards, one per column, and nothing is under the window's edge (owner 2026-12-31).
  const posted = (await part(page, 'posted').boundingBox())!, languages = (await part(page, 'languages').boundingBox())!;
  expect([Math.round(posted.x), Math.round(languages.x)]).toEqual([Math.round(day.x), Math.round(services.x)]);
  const hidden = () => page.locator('[data-network-page]').evaluate((el) => {
    let scroller = el.parentElement!;
    while (getComputedStyle(scroller).overflowY !== 'auto') scroller = scroller.parentElement!;
    return scroller.scrollHeight - scroller.clientHeight;
  });
  expect(await hidden()).toBe(0);
  // On every screen the same cards in the same places (owner 2026-12-31); on a low one closer together and, if needed, a little smaller.
  const places = () => page.locator('[data-network-page] [data-network]').evaluateAll((all) => {
    const cards = all.map((el) => ({ name: (el as HTMLElement).dataset.network, box: el.getBoundingClientRect() })), left = Math.min(...cards.map((c) => c.box.x));
    return [true, false].map((isLeft) => cards.filter((c) => (c.box.x < left + 50) === isLeft).sort((a, b) => a.box.y - b.box.y).map((c) => c.name));
  });
  for (const [width, height, low] of [[1440, 900, false], [1920, 945, false], [1536, 730, true], [1366, 650, true]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('[data-network-page][data-low]')).toHaveCount(low ? 1 : 0);
    await expect.poll(hidden, `${width}x${height}`).toBe(0);
    expect(await places()).toEqual([['day', 'problems', 'posted'], ['services', 'servers', 'languages']]);
    // It is still as big as can be read.
    expect(await page.locator('[data-network-page] > div').evaluate((el) => Number((el as HTMLElement).style.zoom || 1))).toBeGreaterThan(0.8);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/net-${width}.png` });
  }
  await page.getByRole('button', { name: 'Back to settings' }).click();
  await expect(page.locator('[data-settings-categories]')).toBeVisible();
});

for (const [width, height] of [[430, 1100], [700, 1000], [1280, 720], [1440, 900], [1920, 1080]] as const) {
  test(`Opening Network Status doesn’t change the size of Settings (${width}x${height})`, async ({ page }) => {
    page.setDefaultTimeout(9000);
    await page.setViewportSize({ width, height });
    await mockBluesky(page);
    await mockNetwork(page);
    await page.goto('/settings');
    const sheet = page.getByRole('dialog').filter({ has: page.locator('[data-settings-header]') });
    await expect(page.getByRole('button', { name: /^Network Status/ })).toBeVisible();
    await page.waitForTimeout(800);
    const before = await sheet.boundingBox();
    await page.getByRole('button', { name: /^Network Status/ }).click();
    await expect(page.locator('[data-network-page]')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await sheet.boundingBox()).toEqual(before);
  });
}

// Owner 2027-01-01: the line is a time, not a percentage; always 0 to 2 seconds, written below.
test('Network Status: the services’ lines have a fixed scale, with a mark where slow begins', async ({ page }) => {
  page.setDefaultTimeout(9000);
  await mockBluesky(page);
  await mockNetwork(page, { relayDown: true });
  let wait = 1650;
  await page.route(/plc\.directory\/_health/, async (route) => { await new Promise((done) => setTimeout(done, wait)); await route.fallback(); });
  await page.goto('/');
  await openStatus(page);
  const card = part(page, 'services'), row = (id: string) => card.locator(`[data-service="${id}"]`);
  await expect(card.locator('[data-service]')).toHaveCount(5);
  await expect(card.locator('[data-service-scale]')).toHaveText('01 sslow2 s');
  /** The time a row says, and how much of its line is drawn. */
  const read = (id: string) => row(id).evaluate((el) => {
    const line = el.querySelector('[data-service-line]')!, filled = line.firstElementChild!;
    return { ms: parseInt(el.textContent!.match(/(\d+) ms/)![1]), part: filled.getBoundingClientRect().width / line.getBoundingClientRect().width };
  });
  for (const id of ['feeds', 'accounts']) { const { ms, part } = await read(id); expect(part).toBeCloseTo(ms / 2000, 1); }
  expect((await read('accounts')).ms).toBeGreaterThan(1500);
  await expect(row('relay')).toContainText('No answer');
  await card.scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/serv.png` });
  // Slower than the scale: the line is full and its end says so.
  wait = 2300;
  await page.getByRole('button', { name: /read again/i }).click();
  await expect(card.locator('[data-service-scale]')).toContainText('over 2 s');
  expect((await read('accounts')).part).toBeCloseTo(1, 2);
});

// Owner 2027-01-01: some lines looked thinner than others: 2 px are not a whole number of the screen's own pixels at 125 %, or
// when the page is drawn smaller to fit. Counted on a picture of the page.
for (const [scale, width, height, thick] of [[1.25, 1536, 730, 3], [1.25, 1366, 650, 3], [1.5, 1280, 720, 3], [1, 1366, 650, 2], [1, 1920, 945, 2]] as const) {
  test(`Network Status: every service’s line is as thick as the others (screen at ${scale * 100} %, ${width}x${height})`, async ({ playwright, launchOptions, baseURL }) => {
    // A browser on a screen with that scale: `deviceScaleFactor` only enlarges the picture, and rounds otherwise.
    const browser = await playwright.chromium.launch({ ...launchOptions, args: [...(launchOptions.args ?? []), `--force-device-scale-factor=${scale}`, `--window-size=${width},${height}`] });
    try {
      const page = await browser.newPage({ viewport: null, baseURL });
      page.setDefaultTimeout(9000);
      await mockBluesky(page);
      await mockNetwork(page);
      await page.goto('/');
      await page.getByText('Settings', { exact: true }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: /^Network Status/ }).click();
      await expect(part(page, 'languages')).toContainText('%');
      await page.waitForTimeout(600);
      expect(await page.evaluate(() => devicePixelRatio)).toBe(scale);
      const lines = await page.locator('[data-service-line]').evaluateAll((all) => all.map((el) => { const b = el.getBoundingClientRect(); return { x: b.x + b.width * 0.4, y: b.y }; }));
      expect(lines).toHaveLength(5);
      const { data, info } = await sharp(await page.screenshot()).greyscale().raw().toBuffer({ resolveWithObject: true });
      const thickness = lines.map(({ x, y }) => {
        const column = Array.from({ length: 16 }, (_, i) => data[(Math.round(y * scale) - 6 + i) * info.width + Math.round(x * scale)]);
        return column.filter((v) => v > Math.min(...column) + 9).length;
      });
      expect(thickness).toEqual(Array(5).fill(thick));
      if (process.env.SHOTS) await part(page, 'services').screenshot({ path: `${process.env.SHOTS}/th-${scale}-${width}.png` });
    } finally { await browser.close(); }
  });
}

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
});

test('Trends: a tap searches the topic in Posts, in the view used last', async ({ page }) => {
  await openTrends(page, []);
  const posts = page.getByRole('radio', { name: 'Posts' }), view = page.locator('[data-search-view]');
  const back = () => page.evaluate(() => { history.back(); });
  await page.locator('[data-trend-lead]').click();
  await expect(page.locator('input[type="text"], input[type="search"]').first()).toHaveValue('Mock telescope images');
  await expect(posts).toHaveAttribute('aria-checked', 'true');
  await expect(view).toHaveAttribute('aria-label', 'Show as grid');
  // As a gallery from now on: the next topic opens as one.
  await view.click();
  await back();
  await page.locator('[data-trend="t2"]').click();
  await expect(page.locator('input[type="text"], input[type="search"]').first()).toHaveValue('Mock winter weather');
  await expect(posts).toHaveAttribute('aria-checked', 'true');
  await expect(view).toHaveAttribute('aria-label', 'Show as list');
});

test('Trends: no article speaks of the first topic, no picture', async ({ page }) => {
  await openTrends(page, [article('blog', 'https://someone.example.com/a', 'Mock telescope images of a galaxy', 900), article('other', 'https://www.theguardian.com/b', 'Something else entirely', 800)]);
  await expect(page.locator('[data-trend-lead]')).toContainText('Mock telescope images');
  await expect(page.locator('[data-trend-cover], [data-trend-outlet]')).toHaveCount(0);
});
