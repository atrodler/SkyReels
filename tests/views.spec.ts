import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// Views on my own posts (owner 2026-12-26, design "B" + "E" + "F", docs/history/design/post-views/): the number Bluesky
// sends (`viewCount`) only to the post's author.

const photo = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/valley.svg', fullsize: 'https://img.mock.test/valley-full.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] };
const STATE = 'app.bsky.actor.defs#bskyAppStatePref';
const pill = (page: Page) => page.locator('[data-active] [data-views-pill]').first();
const drawer = (page: Page) => page.locator('[data-views-drawer]');
const open = async (page: Page, posts: any[], { adult = true, appState = {} as any, thread = undefined as any } = {}) => {
  const { state } = await mockBluesky(page, { runningClock: true });
  state.preferences.push({ $type: 'app.bsky.actor.defs#declaredAgePref', isOverAge13: true, isOverAge16: true, isOverAge18: adult }, { $type: STATE, isBetaUser: true, ...appState });
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed|getAuthorFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { feed: posts.map((post) => ({ post })) } }));
  if (thread) await page.route(/app\.bsky\.feed\.getPostThread\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { thread } }));
  await page.goto('/');
  await expect(page.getByText(posts[0].record.text).first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};
const mine = (rkey: string, views: number | undefined, embed: any = photo, extra: any = {}) => ({ ...mockPost(rkey, ALICE, `My ${rkey} post.`, embed ?? undefined), viewCount: views, ...extra });

test("my post: its views beside the social pill; a tap explains them, back closes; someone else's post has none", async ({ page }) => {
  await open(page, [mine('valley', 1836), { ...mockPost('other', BOB, 'Not mine.', photo), viewCount: 500 }]);
  await expect(pill(page)).toHaveText('1.8K views');
  const [views, social] = await Promise.all([pill(page).boundingBox(), page.locator('[data-active] [data-social-pill]').first().boundingBox()]);
  expect(Math.abs(views!.y - social!.y)).toBeLessThan(1);
  expect(views!.x).toBeGreaterThan(social!.x + social!.width);
  await expect(page.locator('[data-views-pill]')).toHaveCount(1);
  await pill(page).click();
  await expect(drawer(page)).toBeInViewport();
  await expect(drawer(page).locator('[data-views-total]')).toHaveText('1,836');
  await expect(drawer(page)).toContainText('Only you can see this number.');
  await page.waitForTimeout(600);
  await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
  await expect(drawer(page)).toHaveCount(0);
  await expect(pill(page)).toBeVisible();
});

test('a long social pill gets shorter: the views stay whole, left of the buttons', async ({ page }) => {
  const likers = ['Maximiliano', 'Bartholomew', 'Ana', 'Tom', 'Rosa'].map((name, i) => ({ did: `did:plc:l${i}`, handle: `${name.toLowerCase()}.mock.test`, displayName: name, labels: [], viewer: { following: `at://${ALICE.did}/app.bsky.graph.follow/${i}` } }));
  await mockBluesky(page);
  const posts = [mine('valley', 1836)];
  await page.route(/app\.bsky\.feed\.getLikes/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { uri: posts[0].uri, likes: likers.map((actor) => ({ actor, createdAt: '2026-01-15T11:00:00.000Z', indexedAt: '2026-01-15T11:00:00.000Z' })) } }));
  await page.route(/app\.bsky\.actor\.getPreferences/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { preferences: [{ $type: 'app.bsky.actor.defs#declaredAgePref', isOverAge18: true }, { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: [{ id: 'mockfeed', type: 'feed', value: `at://${BOB.did}/app.bsky.feed.generator/photos`, pinned: true }] }] } }));
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { feed: posts.map((post) => ({ post })) } }));
  await page.goto('/');
  await expect(pill(page)).toHaveText('1.8K views');
  await expect(page.locator('[data-active] [data-social-pill="liked"]').first()).toBeVisible();
  const [views, social] = await Promise.all([pill(page).boundingBox(), page.locator('[data-active] [data-social-pill]').first().boundingBox()]);
  expect(social!.x + social!.width).toBeLessThan(views!.x);
  expect(views!.x + views!.width).toBeLessThanOrEqual(page.viewportSize()!.width - 80);
  expect(Math.round(views!.height)).toBe(22);
});

test('no number from Bluesky, or an account that is not an adult\'s: nothing is shown', async ({ page }) => {
  await open(page, [mine('old', undefined)]);
  await page.waitForTimeout(800);
  await expect(page.locator('[data-views-pill]')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.evaluate(() => { localStorage.clear(); return indexedDB.databases().then((ds) => Promise.all(ds.map((d) => new Promise((r) => { const q = indexedDB.deleteDatabase(d.name!); q.onsuccess = q.onerror = q.onblocked = r; })))); });
  await open(page, [mine('young', 900)], { adult: false });
  await page.waitForTimeout(800);
  await expect(page.locator('[data-views-pill]')).toHaveCount(0);
});

test('"Show views on my posts" off hides them, is saved with the rest of Bluesky\'s app state, and Settings brings them back', async ({ page }) => {
  const state = await open(page, [mine('valley', 1836)]);
  const appState = () => state.preferences.filter((p: any) => p.$type === STATE);
  await pill(page).click();
  await drawer(page).getByRole('switch', { name: 'Show views on my posts' }).click();
  await expect.poll(() => appState()).toEqual([{ $type: STATE, isBetaUser: true, hidePostViewCounts: true }]);
  expect(state.preferences.some((p: any) => p.$type.endsWith('savedFeedsPrefV2'))).toBe(true);
  await expect(page.locator('[data-views-pill]')).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);

  await page.locator('div[class*="z-[68]"] button').first().click();
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Display/ }).click();
  const row = page.getByRole('dialog', { name: 'Display' }).getByRole('button', { name: /^Views on My Posts/ });
  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await row.click();
  await expect.poll(() => appState()[0].hidePostViewCounts).toBe(false);
});

test('a text-only post of mine: the views under the author, the words end above them', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('skyreels_hide_text_only', '0'));
  await open(page, [mine('words', 12_400, null)]);
  await expect(pill(page)).toHaveText('12K views');
  const author = await page.locator('[data-active] [data-username-pill]').first().boundingBox();
  const words = await page.locator('[data-active]').first().getByText('My words post.').first().boundingBox();
  expect((await pill(page).boundingBox())!.y).toBeGreaterThan(author!.y + author!.height);
  expect(words!.y + words!.height).toBeLessThanOrEqual(author!.y);
});

test('my profile\'s grid: views beside the likes, clear of the thread badge; a post without them stays the same', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  // Alice answered herself: a thread of two.
  const root = mine('big', 12_400, photo, { likeCount: 1204, replyCount: 2 });
  const reply = mine('big2', undefined, photo);
  (reply.record as any).reply = { root: { uri: root.uri, cid: root.cid }, parent: { uri: root.uri, cid: root.cid } };
  const thread = { $type: 'app.bsky.feed.defs#threadViewPost', post: root, replies: [{ $type: 'app.bsky.feed.defs#threadViewPost', post: reply, replies: [] }] };
  await open(page, [root, mine('words', 920, null), mine('old', undefined)], { thread });
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  const tile = (rkey: string) => page.locator(`[data-profile-tile][data-post-uri$="/${rkey}"]`).first();
  await expect(tile('big').locator('[data-tile-views]')).toHaveText('12K');
  await expect(tile('big')).toContainText('1.2K');
  await expect(tile('words').locator('[data-tile-views]')).toHaveText('920');
  await expect(tile('old')).toContainText('345');
  await expect(tile('old').locator('[data-tile-views]')).toHaveCount(0);
  const badgeOf = tile('big').locator('[data-tile-thread]');
  await expect(badgeOf).toHaveText('2');
  const [box, views, badge] = await Promise.all([tile('big').boundingBox(), tile('big').locator('[data-tile-views]').boundingBox(), badgeOf.boundingBox()]);
  expect(views!.x + views!.width).toBeLessThan(box!.x + box!.width - 8);
  expect(badge!.y + badge!.height).toBeLessThanOrEqual(views!.y);
  // With room beside the numbers it is on their line (owner 2026-12-29: it was always above it).
  await page.setViewportSize({ width: 500, height: 900 });
  await expect.poll(async () => {
    const [n, b] = await Promise.all([tile('big').locator('[data-tile-views]').boundingBox(), badgeOf.boundingBox()]);
    return Math.abs(n!.y + n!.height / 2 - b!.y - b!.height / 2) < 2 && n!.x + n!.width < b!.x;
  }).toBe(true);
});
