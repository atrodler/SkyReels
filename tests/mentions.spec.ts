import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// An @mention opens the account's card wherever it is (owner 2026-12-27: it did nothing in a feed's details).

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const reply = (body: unknown, status = 200) => ({ status, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const card = (page: Page) => page.locator('[data-user-card]');
const FEED_URI = `at://${BOB.did}/app.bsky.feed.generator/photos`;

const openWith = async (page: Page, posts: ReturnType<typeof mockPost>[]) => {
  await mockBluesky(page);
  await page.addInitScript(() => localStorage.setItem('skyreels_hide_text_only', '0'));
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\?/, (r) => r.fulfill(reply({ feed: posts.map((post) => ({ post })) })));
};

test('an @mention in a feed\'s details opens that account\'s card, and says so when it can\'t', async ({ page }) => {
  await mockBluesky(page);
  const view = { uri: FEED_URI, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:feed.mock.test', creator: BOB, displayName: 'Mock Photos', description: 'By @alice.mock.test (once @gone.mock.test), @ home and @nobody.', likeCount: 3, indexedAt: new Date().toISOString() };
  await page.route(/app\.bsky\.feed\.getFeedGenerator\?/, (r) => r.fulfill(reply({ view, isOnline: true, isValid: true })));
  await page.route(/app\.bsky\.feed\.getFeedGenerators\?/, (r) => r.fulfill(reply({ feeds: [view] })));
  await page.route(/app\.bsky\.unspecced\.getPopularFeedGenerators/, (r) => r.fulfill(reply({ feeds: [view] })));
  await page.route(/getProfile\?actor=gone/, (r) => r.fulfill(reply({ error: 'InvalidRequest', message: 'Profile not found' }, 400)));
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await page.getByTitle('Feed Info').filter({ visible: true }).first().click();
  const details = page.getByRole('dialog', { name: 'Feed details' });
  // Not a handle: plain words.
  await expect(details.locator('span').filter({ hasText: /^@nobody/ })).toHaveCount(0);
  await details.getByText('@gone.mock.test').click();
  await expect(page.getByText('Couldn\'t open that account')).toBeVisible();
  await expect(details).toBeInViewport();
  await details.getByText('@alice.mock.test').click();
  await expect(card(page)).toBeInViewport();
  await expect(card(page).getByText('Alice Mock').first()).toBeVisible();
});

for (const [name, embed] of [['a text post', undefined], ['a photo\'s caption', 'photo']] as const) {
  test(`an @mention in ${name} opens the account, even if its handle changed`, async ({ page }) => {
    const text = 'Look at @old.name.test now';
    const seed = mockPost('seed', BOB, 'x');
    const post = mockPost('mention', BOB, text, embed && { $type: 'app.bsky.embed.images#view', images: [{ thumb: seed.author.avatar, fullsize: seed.author.avatar, alt: '', aspectRatio: { width: 900, height: 1600 } }] });
    (post.record as Record<string, unknown>).facets = [{ index: { byteStart: 8, byteEnd: 22 }, features: [{ $type: 'app.bsky.richtext.facet#mention', did: ALICE.did }] }];
    await openWith(page, [post]);
    await page.goto('/');
    await page.locator('[data-active]').getByText('@old.name.test').click();
    await expect(card(page)).toBeInViewport();
    await expect(card(page).getByText('Alice Mock').first()).toBeVisible();
  });
}

test('an @mention in a profile\'s Replies tab opens the account, not the reply', async ({ page }) => {
  await mockBluesky(page);
  const root = mockPost('root', BOB, 'The first post.');
  const mine = mockPost('mine', ALICE, 'Ask @bob.mock.test about it', undefined, 60);
  const ref = { uri: root.uri, cid: root.cid };
  Object.assign(mine.record as Record<string, unknown>, { reply: { root: ref, parent: ref }, facets: [{ index: { byteStart: 4, byteEnd: 18 }, features: [{ $type: 'app.bsky.richtext.facet#mention', did: BOB.did }] }] });
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => new URL(r.request().url()).searchParams.get('filter') === 'posts_with_replies'
    ? r.fulfill(reply({ feed: [{ post: mine, reply: { root, parent: root } }] })) : r.fallback());
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.locator('[data-profile-tabs] button[aria-label="Replies"]').filter({ visible: true }).first().click();
  await page.locator('[data-reply-own]').getByText('@bob.mock.test', { exact: true }).last().click();
  await expect(card(page)).toBeInViewport();
  await expect(card(page).getByText('Bob Mock').first()).toBeVisible();
});

test('an @mention in the description of a list (Library) opens the account', async ({ page }) => {
  await mockBluesky(page, { library: true });
  const name = 'Friends';
  await page.route(/app\.bsky\.graph\.getList\?/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    const uri = new URL(r.request().url()).searchParams.get('list');
    await r.fulfill(reply({ list: { uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', name, purpose: 'app.bsky.graph.defs#curatelist', description: 'Kept by @bob.mock.test here', creator: ALICE, listItemCount: 0, indexedAt: new Date().toISOString() }, items: [] }));
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await page.locator('[data-side-row="Lists"]').click();
  await page.locator('[data-library]').getByText('Friends', { exact: true }).first().click();
  await page.locator('[data-library]').getByText('@bob.mock.test', { exact: true }).last().click();
  await expect(card(page)).toBeInViewport();
});
