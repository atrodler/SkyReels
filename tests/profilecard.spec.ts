import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB, NOW } from './mockBluesky';

// The box at the bottom of the profile card (owner 2026-12-22, docs/history/design/profile-card/options-5.png), in place
// of PDS / DID: what ties me to this person (the first that applies), then Joined · Posts / week · Last post.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const DAY = 1440;
const person = (n: number, name: string, following = true) => ({
  did: `did:plc:friend${n}`, handle: `${name.toLowerCase()}.mock.test`, displayName: `${name} Test`,
  avatar: `https://img.mock.test/avatar-${n}.svg`, labels: [], viewer: following ? { following: `at://${ALICE.did}/app.bsky.graph.follow/${n}` } : {},
});
const LUCIA = person(31, 'Lucia'), MATEO = person(32, 'Mateo'), SOFIA = person(33, 'Sofia');
const KNOWN = { knownFollowers: { count: 14, followers: [LUCIA, MATEO, SOFIA] } };
const FOLLOWED = { following: `at://${ALICE.did}/app.bsky.graph.follow/bob` };
const picture = (id: string) => ({ $type: 'app.bsky.embed.images#view', images: [{ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}.svg`, alt: '', aspectRatio: { width: 900, height: 1600 } }] });
const mine = { like: `at://${ALICE.did}/app.bsky.feed.like/1` };
/** Bob's posts: [id, minutes ago, likes, liked by me?, only text?]. */
const posts = (...rows: [string, number, number, boolean?, boolean?][]) => rows.map(([id, ago, likes, liked, text]) => ({
  post: { ...mockPost(id, BOB, `Bob's ${id}`, text ? undefined : picture(id), ago), likeCount: likes, viewer: liked ? mine : {} },
}));
const PLAIN = posts(['one', 180, 20], ['two', 3 * DAY, 1234], ['three', 9 * DAY, 7]);

const openCard = async (page: Page, { profile = {} as any, feed = PLAIN as any[], likers = [] as any[] } = {}) => {
  await mockBluesky(page);
  const likesAsked: string[] = [];
  await page.route(/app\.bsky\.feed\.getLikes/, (route) => {
    const uri = new URL(route.request().url()).searchParams.get('uri') ?? '';
    if (route.request().method() !== 'OPTIONS') likesAsked.push(uri);
    return route.fulfill(json({ uri, likes: uri.endsWith('/portrait') ? [] : likers.map((actor) => ({ actor, createdAt: NOW, indexedAt: NOW })) }));
  });
  await page.route(/app\.bsky\.actor\.getProfile\?/, (route) => {
    const actor = new URL(route.request().url()).searchParams.get('actor');
    if (route.request().method() === 'OPTIONS' || (actor !== BOB.did && actor !== BOB.handle)) return route.fallback();
    return route.fulfill(json({ ...BOB, createdAt: '2023-04-15T12:00:00.000Z', ...profile, viewer: { ...BOB.viewer, ...(profile.viewer ?? {}) } }));
  });
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill(json({ feed })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('[data-active] [data-username-pill]').first().click();
  await expect(card(page)).toBeInViewport();
  await page.waitForTimeout(700); // slid in
  // The card's own (the feed's posts ask for theirs, the social pill).
  return likesAsked.filter((u) => /\/(one|two|three)$/.test(u));
};
const card = (page: Page) => page.locator('[data-user-card]');
const row = (page: Page, kind: string) => card(page).locator(`[data-card-row="${kind}"]`);
const fact = (page: Page, name: string) => card(page).locator(`[data-card-fact="${name}"]`);

test('not following them: followed by people I follow; a tap opens their followers', async ({ page }) => {
  const asked = await openCard(page, { profile: { viewer: KNOWN }, feed: posts(['one', 180, 20, true]) });
  await expect(row(page, 'followed')).toContainText('Lucia, Mateo and 12 more you follow');
  await expect(row(page, 'followed').locator('img')).toHaveCount(3);
  await expect(card(page).getByText(/PDS Host|DID \(Identity\)/i)).toHaveCount(0);
  // Same box as before: 12 px from the edges; its rows 56 and 48 px.
  const box = (await card(page).locator('[data-card-facts]').boundingBox())!;
  expect(Math.round(box.x)).toBe(12);
  expect(Math.round((await row(page, 'followed').boundingBox())!.height)).toBe(56);
  expect(asked).toHaveLength(0);
  await row(page, 'followed').click();
  await expect(page.getByRole('dialog', { name: 'Followers' })).toBeInViewport();
  await page.evaluate(() => history.back());
  await expect(page.getByRole('dialog', { name: 'Followers' })).toHaveCount(0);
  await expect(card(page)).toBeInViewport();
});

test('already following them: their posts I liked go first; a picture opens its post, back returns to the card', async ({ page }) => {
  await openCard(page, { profile: { viewer: { ...KNOWN, ...FOLLOWED } }, feed: posts(['one', 180, 20, true], ['words', DAY, 5, true, true], ['two', 3 * DAY, 90], ['three', 4 * DAY, 7, true], ['four', 5 * DAY, 7, true]) });
  await expect(row(page, 'liked')).toContainText('4 of their latest 5');
  await expect(row(page, 'liked').locator('[data-card-post]')).toHaveCount(3);
  await expect(row(page, 'liked').locator('[data-text-tile]')).toHaveCount(1);
  await row(page, 'liked').locator('[data-card-post$="/one"]').click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByText("Bob's one").filter({ visible: true }).first()).toBeInViewport();
  await page.evaluate(() => history.back());
  await expect(card(page)).toBeInViewport();
});

test('already following them, nothing liked: followed by', async ({ page }) => {
  await openCard(page, { profile: { viewer: { ...KNOWN, ...FOLLOWED } } });
  await expect(row(page, 'followed')).toBeVisible();
});

test('otherwise: people I follow who liked their top recent post; the faces open who, the picture opens the post', async ({ page }) => {
  const asked = await openCard(page, { likers: [LUCIA, person(40, 'Stranger', false), MATEO] });
  await expect(row(page, 'liked-by')).toContainText('Lucia and Mateo');
  expect(asked).toEqual([expect.stringMatching(/\/two$/)]); // one request, for that post only
  await expect(row(page, 'liked-by').locator('[data-card-post$="/two"]')).toHaveCount(1);
  await row(page, 'liked-by').getByText('Lucia').click();
  const drawer = page.getByRole('dialog', { name: 'Liked by people you follow' });
  await expect(drawer.locator('[data-follows-row]')).toHaveCount(2);
  await page.evaluate(() => history.back());
  await expect(drawer).toHaveCount(0);
  await row(page, 'liked-by').locator('[data-card-post]').click();
  await expect(page.getByText("Bob's two").filter({ visible: true }).first()).toBeInViewport();
});

test('nothing in common: their top recent post; never a repost or an old pinned one', async ({ page }) => {
  const [repost, pinned] = posts(['repost', 60, 99999], ['pinned', 700 * DAY, 88888]) as any[];
  repost.reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: BOB, indexedAt: NOW };
  pinned.reason = { $type: 'app.bsky.feed.defs#reasonPin' };
  await openCard(page, { feed: [pinned, repost, ...PLAIN] });
  await expect(row(page, 'top')).toContainText('1.2K likes · 3 replies');
  await expect(fact(page, 'joined')).toContainText('Apr 2023');
  await expect(fact(page, 'last-post')).toContainText('3h ago');
  await expect(fact(page, 'per-week')).toContainText('2');
  await expect(card(page).locator('[data-warn]')).toHaveCount(0);
  await row(page, 'top').getByText('1.2K').click();
  await expect(page.getByText("Bob's two").filter({ visible: true }).first()).toBeInViewport();
});

test('a new account and one that stopped posting are said in amber', async ({ page }) => {
  await openCard(page, { profile: { createdAt: '2026-01-10T06:00:00.000Z' }, feed: posts(['old', 200 * DAY, 0]) });
  await expect(fact(page, 'joined')).toContainText('5 days ago');
  await expect(fact(page, 'joined')).toHaveAttribute('data-warn', 'true');
  await expect(fact(page, 'last-post')).toContainText('Jun 2025');
  await expect(fact(page, 'last-post')).toHaveAttribute('data-warn', 'true');
  await expect(fact(page, 'per-week')).toContainText('0');
  await expect(card(page).locator('[data-card-row]')).toHaveCount(0);
});

test('never posted: only when they joined', async ({ page }) => {
  await openCard(page, { feed: [] });
  await expect(card(page).locator('[data-card-fact]')).toHaveCount(1);
  await expect(fact(page, 'joined')).toContainText('Apr 2023');
});

test('a blocked account has no box', async ({ page }) => {
  await openCard(page, { profile: { viewer: { blocking: `at://${ALICE.did}/app.bsky.graph.block/1` } } });
  await expect(card(page).locator('[data-card-facts]')).toHaveCount(0);
});
