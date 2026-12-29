import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, BOB } from './mockBluesky';

// Name and server in the username pill (docs/specs/profile.md, *Name and server*): never guessed from the name.

const reply = (body: unknown, status = 200) => ({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers' }, contentType: 'application/json', body: JSON.stringify(body) });
const photo = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 1080, height: 1350 } }] };
/** A post by `handle`, whose account lives on `host`; the server says it gives `domains` ('down': no answer). */
const open = async (page: Page, handle: string, host: string, domains: string[] | 'down') => {
  const asked: string[] = [];
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post: mockPost('h', { ...BOB, handle }, 'Hello', photo) }] })));
  await page.route(`https://plc.directory/${BOB.did}`, (r) => { asked.push('register'); return r.fulfill(reply({ service: [{ id: '#atproto_pds', serviceEndpoint: `https://${host}` }] })); });
  await page.route(/\/server-domains\?/, (r) => { asked.push(new URL(r.request().url()).searchParams.get('host')!); return r.fulfill(domains === 'down' ? reply({ error: 'no answer' }, 502) : reply({ domains })); });
  await page.goto('/');
  const parts = page.locator('[data-active] [data-username-pill] .truncate');
  await expect(parts.first()).toBeVisible();
  return { parts, asked };
};

test('a small server is told apart by asking the account\'s own server, once', async ({ page }) => {
  const { parts, asked } = await open(page, 'ana.tiny.social', 'pds.tiny.social', ['tiny.social']);
  await expect(parts).toHaveText(['ana', 'tiny.social']);
  expect(asked).toEqual(['register', 'pds.tiny.social']);
  await page.reload();
  await expect(parts).toHaveText(['ana', 'tiny.social']);
  expect(asked).toHaveLength(2);
});

test('a subdomain of their own shows whole, on Bluesky or on another server', async ({ page }) => {
  const { parts, asked } = await open(page, 'ana.studio.gov', 'eurosky.social', ['eurosky.social', 'mu.social']);
  await expect.poll(() => asked).toEqual(['register', 'eurosky.social']);
  await page.waitForTimeout(300);
  await expect(parts).toHaveText(['ana.studio.gov']);
});

test('eurosky.social and the other known servers need no question', async ({ page }) => {
  const { parts, asked } = await open(page, 'ana.mu.social', 'eurosky.social', 'down');
  await expect(parts).toHaveText(['ana', 'mu.social']);
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

test('a server that doesn\'t answer: the name whole, nothing guessed', async ({ page }) => {
  const { parts, asked } = await open(page, 'ana.away.social', 'pds.away.social', 'down');
  await expect.poll(() => asked).toEqual(['register', 'pds.away.social']);
  await page.waitForTimeout(300);
  await expect(parts).toHaveText(['ana.away.social']);
});
