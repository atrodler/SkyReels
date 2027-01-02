import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Likes, reposts and follows that Bluesky doesn't take, and the ones it takes (owner 2027-01-02, docs/specs/feed.md).

const LIKE = 'app.bsky.feed.like', REPOST = 'app.bsky.feed.repost', FOLLOW = 'app.bsky.graph.follow';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

/** The app, with what is asked of Bluesky for these records noted down; `refuse` makes the server fail. */
const open = async (page: Page, address = '/') => {
  page.setDefaultTimeout(9000);
  await mockBluesky(page);
  const server = { refuse: false, wait: 0, asked: [] as string[], feeds: 0 };
  await page.route(/com\.atproto\.repo\.(createRecord|deleteRecord)/, async (route) => {
    const { collection, rkey } = route.request().postDataJSON() ?? {};
    if (route.request().method() !== 'POST' || ![LIKE, REPOST, FOLLOW].includes(collection)) return route.fallback();
    const makes = route.request().url().includes('createRecord');
    server.asked.push(`${makes ? 'make' : 'remove'} ${collection.split('.').pop()}${makes ? '' : ` ${rkey}`}`);
    const refused = server.refuse;
    if (server.wait) await new Promise((r) => setTimeout(r, server.wait));
    if (refused) return route.fulfill({ status: 502, headers: CORS, json: { error: 'UpstreamFailure', message: 'no' } });
    return route.fulfill({ headers: CORS, json: makes ? { uri: `at://did:plc:testuser1/${collection}/mine`, cid: 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' } : {} });
  });
  page.on('request', (r) => { if (/getTimeline|feed\.getFeed\?/.test(r.url())) server.feeds++; });
  await page.goto(address);
  return server;
};
const action = (page: Page, icon: string) => page.locator(`button:has(svg.lucide-${icon})`).filter({ visible: true }).first();
const heart = (page: Page) => action(page, 'heart');
const isLit = (page: Page) => heart(page).evaluate((el) => /bg-red/.test(el.className));
const ready = async (page: Page) => { await expect(page.getByText('345', { exact: true }).first()).toBeInViewport(); await page.waitForTimeout(500); };
const count = (page: Page, n: string) => expect(page.getByText(n, { exact: true }).first()).toBeInViewport();

test('a like Bluesky doesn\'t take is put back, says so, and the feed isn\'t asked again', async ({ page }) => {
  const server = await open(page);
  await ready(page);
  server.refuse = true; server.wait = 400;
  const feeds = server.feeds;
  await heart(page).click();
  await count(page, '346');
  await expect(page.getByText("Couldn't like it")).toBeVisible();
  await count(page, '345');
  expect(await isLit(page)).toBe(false);
  await page.waitForTimeout(500);
  expect(server.feeds).toBe(feeds);
  // And it can be tried again.
  server.refuse = false;
  await heart(page).click();
  await count(page, '346');
  await page.waitForTimeout(700);
  await count(page, '346');
});

test('a like stays when its post is left behind and comes back, and can be taken away then', async ({ page }) => {
  const server = await open(page);
  await ready(page);
  await heart(page).click();
  await count(page, '346');
  const feed = page.locator('.snap-mandatory').first();
  const go = async (i: number) => { await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i); await page.waitForTimeout(500); };
  await go(3);
  await go(0);
  await count(page, '346');
  expect(await isLit(page)).toBe(true);
  await heart(page).click();
  await count(page, '345');
  await expect.poll(() => server.asked).toEqual(['make like', 'remove like mine']);
});

test('tapped twice quickly, Bluesky ends up as the screen: no like', async ({ page }) => {
  const server = await open(page);
  await ready(page);
  server.wait = 500;
  await heart(page).click();
  await heart(page).click();
  await count(page, '345');
  await expect.poll(() => server.asked).toEqual(['make like', 'remove like mine']);
  await page.waitForTimeout(800);
  await count(page, '345');
  expect(await isLit(page)).toBe(false);
});

test('a like that can\'t be taken away stays, and says so', async ({ page }) => {
  const server = await open(page);
  await ready(page);
  await heart(page).click();
  await expect.poll(() => server.asked.length).toBe(1);
  await page.waitForTimeout(300);
  server.refuse = true;
  await heart(page).click();
  await expect(page.getByText("Couldn't remove the like")).toBeVisible();
  await count(page, '346');
  expect(await isLit(page)).toBe(true);
});

test('a repost Bluesky doesn\'t take is put back and says so', async ({ page }) => {
  const server = await open(page);
  await ready(page);
  server.refuse = true; server.wait = 400;
  await action(page, 'repeat').click();
  await page.getByRole('button', { name: 'Repost', exact: true }).click();
  await count(page, '13');
  await expect(page.getByText("Couldn't repost it")).toBeVisible();
  await count(page, '12');
});

test('Follow on a profile: refused it comes back and says so; done and undone at once, it is undone on Bluesky', async ({ page }) => {
  const server = await open(page, '/profile/carol.mock.test');
  const button = page.getByRole('button', { name: /^(Follow|Follow back|Following)$/ }).filter({ visible: true }).first();
  await expect(button).toBeVisible();
  await page.waitForTimeout(600);
  const was = (await button.textContent())!;
  expect(was).toMatch(/^Follow( back)?$/);
  server.refuse = true;
  await button.click();
  await expect(page.getByText("Couldn't follow")).toBeVisible();
  await expect(button).toHaveText(was);
  server.refuse = false; server.asked = [];
  await button.click();
  await expect(button).toHaveText('Following');
  await expect.poll(() => server.asked).toEqual(['make follow']);
  await page.waitForTimeout(300);
  await button.click();
  await expect.poll(() => server.asked).toEqual(['make follow', 'remove follow mine']);
  await expect(button).toHaveText(was);
});
