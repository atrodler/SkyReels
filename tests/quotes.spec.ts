import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// Quotes and reposts in the full post view, design Q1 (owner 2026-12-16, docs/history/design/quotes/batch-2.png,
// docs/specs/feed.md "Quotes"): under the quoter's name "Quoting @x", then a card with what the quoted post
// says (never its @handle again), then the quoter's own words. Signed in as Alice.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

const image = (id: string) => ({ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}.svg`, alt: '', aspectRatio: { width: 900, height: 1600 } });
const PHOTO = { $type: 'app.bsky.embed.images#view', images: [image('portrait')] };
const viewRecord = (p: any, extra: Record<string, unknown> = {}) => ({
  $type: 'app.bsky.embed.record#viewRecord', uri: p.uri, cid: p.cid, author: p.author, value: { ...p.record, ...extra },
  embeds: p.embed ? [p.embed] : [], indexedAt: p.indexedAt, labels: [], likeCount: 1, replyCount: 0, repostCount: 0,
});
const quoteOf = (record: any) => ({ $type: 'app.bsky.embed.record#view', record });

const BOB_PHOTO = mockPost('bobphoto', BOB, 'Golden hour from the ridge, worth every step.', PHOTO);
const BOB_WORDS = mockPost('bobwords', BOB, 'Hot take: most videos would be better at half the length.');
const ROOT = mockPost('root', ALICE, 'Planning a night hike this weekend, any tips?');
const BOB_REPLY = mockPost('bobreply', BOB, 'Bring a headlamp, the way down is darker than you think.');

const open = async (page: Page, items: any[]) => {
  const mock = await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: items })));
  await page.addInitScript(() => localStorage.setItem('skyreels_hide_text_only', '0'));
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return mock.state;
};
const active = (page: Page) => page.locator('[data-active]').first();

test('a quote of a photo: "Quoting @bob", a card with only his words, then the quoter\'s words below it', async ({ page }) => {
  await open(page, [{ post: mockPost('q', ALICE, 'Saving this one.', quoteOf(viewRecord(BOB_PHOTO))) }]);
  const post = active(page);
  // The whole handle (owner 2026-12-20), not only its first part.
  await expect(post.locator('[data-post-subline]')).toHaveText(/Quoting @bob\.mock\.test$/);
  const card = post.locator('[data-quote-card]');
  await expect(card).toHaveText(/Golden hour from the ridge/);
  await expect(card).not.toHaveText(/@bob/);
  // The photo is the big one: no small picture in the card.
  await expect(card.locator('span.bg-cover')).toHaveCount(0);
  const words = await post.getByText('Saving this one.').boundingBox();
  const box = await card.boundingBox();
  expect(words!.y).toBeGreaterThan(box!.y + box!.height - 1);
  await card.click();
  await expect(page.getByText('Golden hour from the ridge').nth(1)).toBeVisible();
});

test('a quote with its own photo: the card shows the quoted photo small', async ({ page }) => {
  const embed = { $type: 'app.bsky.embed.recordWithMedia#view', media: { $type: 'app.bsky.embed.images#view', images: [image('landscape')] }, record: { record: viewRecord(BOB_PHOTO) } };
  await open(page, [{ post: mockPost('q', ALICE, 'Mine vs his.', embed) }]);
  await expect(active(page).locator('[data-quote-card] span.bg-cover')).toHaveCount(1);
});

test('quoting words with no words added: the quoted words are the post, with "Open original post"', async ({ page }) => {
  await open(page, [{ post: mockPost('q', ALICE, '', quoteOf(viewRecord(BOB_WORDS))) }]);
  const post = active(page);
  await expect(post.locator('[data-text-post]')).toHaveText(/most videos would be better/);
  await expect(post.locator('[data-quote-chip="original"]')).toHaveText('Open original post');
  await expect(post.locator('[data-quote-card]')).toHaveCount(0);
});

test('quoting a reply: "Replying to @x" on top of the card, no thread numbers', async ({ page }) => {
  const reply = { root: { uri: ROOT.uri, cid: ROOT.cid }, parent: { uri: ROOT.uri, cid: ROOT.cid } };
  await open(page, [{ post: mockPost('q', ALICE, 'So true.', quoteOf(viewRecord({ ...BOB_REPLY, embed: PHOTO }, { reply }))) }]);
  await expect(active(page).locator('[data-quote-top]')).toHaveText('Replying to @alice');
});

test('a quote of a quote: "Quoting @x" on top of the card', async ({ page }) => {
  const inner = { ...BOB_PHOTO, embed: quoteOf(viewRecord(BOB_WORDS)) };
  await open(page, [{ post: mockPost('q', ALICE, 'Layers.', quoteOf(viewRecord(inner))) }]);
  await expect(active(page).locator('[data-quote-top]')).toHaveText('Quoting @bob');
});

for (const [reason, $type, label] of [
  ['deleted', 'app.bsky.embed.record#viewNotFound', 'Deleted post'],
  ['blocked', 'app.bsky.embed.record#viewBlocked', 'Post from a blocked account'],
  ['detached', 'app.bsky.embed.record#viewDetached', 'Removed by its author'],
] as const) {
  test(`a quote of a gone post (${reason}): a thin card, "Quoting a post"`, async ({ page }) => {
    await open(page, [{ post: mockPost('q', ALICE, 'This aged well.', quoteOf({ $type, uri: BOB_PHOTO.uri, notFound: true, blocked: true, detached: true, author: { did: BOB.did } })) }]);
    const post = active(page);
    await expect(post.locator('[data-post-subline]')).toHaveText(/Quoting a post/);
    const gone = post.locator(`[data-quote-gone="${reason}"]`);
    await expect(gone).toHaveText(label);
    expect((await gone.boundingBox())!.height).toBeLessThanOrEqual(30);
  });
}

test('sharing a feed: "Sharing a feed" and a card with its name, maker and likes', async ({ page }) => {
  const feed = { $type: 'app.bsky.feed.defs#generatorView', uri: `at://${BOB.did}/app.bsky.feed.generator/trails`, cid: BOB_PHOTO.cid, did: 'did:web:feed.mock.test', creator: BOB, displayName: 'Trail Days', likeCount: 1200, indexedAt: BOB_PHOTO.indexedAt };
  await open(page, [{ post: mockPost('q', ALICE, 'Best feed for weekend plans.', { $type: 'app.bsky.embed.record#view', record: feed }) }]);
  const post = active(page);
  await expect(post.locator('[data-post-subline]')).toHaveText(/Sharing a feed/);
  await expect(post.locator('[data-quote-target="feed"]')).toHaveText(/Feed by @bob · 1\.2k likes.*Trail Days/);
});

test('a repost of a quote: "@bob reposted" above the name, lined up with the name pill', async ({ page }) => {
  const reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: BOB, indexedAt: BOB_PHOTO.indexedAt };
  await open(page, [{ post: mockPost('q', ALICE, 'Saving this one.', quoteOf(viewRecord(BOB_WORDS)), 30), reason }]);
  const post = active(page);
  const above = post.locator('[data-repost-above]');
  await expect(above).toHaveText('@bob.mock.test reposted');
  await expect(post.locator('[data-post-subline]')).toHaveText(/Quoting @bob/);
  const pill = await post.locator('[data-post-subline]').locator('..').boundingBox();
  const line = await above.boundingBox();
  expect(Math.abs(line!.x - pill!.x)).toBeLessThanOrEqual(3);
  expect(line!.y + line!.height).toBeLessThanOrEqual(pill!.y);
});

test('a reposted reply: "Reposted by" and a chip to the start of its thread', async ({ page }) => {
  const replyRef = { root: { uri: ROOT.uri, cid: ROOT.cid }, parent: { uri: ROOT.uri, cid: ROOT.cid } };
  const post = { ...BOB_REPLY, embed: PHOTO, record: { ...BOB_REPLY.record, reply: replyRef } };
  const reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: ALICE, indexedAt: post.indexedAt };
  await open(page, [{ post, reason, reply: { root: ROOT, parent: ROOT } }]);
  const item = active(page);
  await expect(item.locator('[data-post-subline]')).toHaveText(/Reposted by @alice\.mock\.test$/);
  const chip = item.locator('[data-quote-chip="thread"]');
  await expect(chip).toHaveText("Reply in @alice's thread");
  await chip.click();
  await expect(page.getByText('Planning a night hike').first()).toBeVisible();
});

test('my repost: "Delete repost" in the ⋯ menu takes it back', async ({ page }) => {
  const repostUri = `at://${ALICE.did}/app.bsky.feed.repost/r9`;
  const reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: ALICE, indexedAt: BOB_PHOTO.indexedAt };
  const state = await open(page, [{ post: { ...BOB_PHOTO, viewer: { repost: repostUri } }, reason }]);
  await active(page).getByRole('button', { name: 'More options' }).click();
  const row = page.getByRole('button', { name: 'Delete repost' });
  await expect(row).toBeVisible();
  // The last option of the menu (owner 2026-12-16).
  const below = await page.locator('[aria-label="Post options"] button').evaluateAll((els) => {
    const last = els.find((e) => e.textContent?.includes('Delete repost'))!.getBoundingClientRect();
    return els.filter((e) => e.getBoundingClientRect().top > last.top + 1 && e.getBoundingClientRect().height > 0).length;
  });
  expect(below).toBe(0);
  await row.click();
  // It asks first; Cancel keeps it.
  const dialog = page.getByRole('alertdialog', { name: 'Delete this repost?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.writes.some((w) => w.method === 'com.atproto.repo.deleteRecord')).toBe(false);
  await row.click();
  await page.getByRole('alertdialog', { name: 'Delete this repost?' }).getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => state.writes.some((w) => w.method === 'com.atproto.repo.deleteRecord' && w.body?.rkey === 'r9')).toBe(true);
  await expect(page.getByText('Repost deleted')).toBeVisible();
});

test('someone else\'s repost: no "Delete repost"', async ({ page }) => {
  const reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: BOB, indexedAt: BOB_PHOTO.indexedAt };
  await open(page, [{ post: { ...BOB_PHOTO, viewer: { repost: `at://${ALICE.did}/app.bsky.feed.repost/r9` } }, reason }]);
  await active(page).getByRole('button', { name: 'More options' }).click();
  await expect(page.getByRole('button', { name: 'Report post' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete repost' })).toHaveCount(0);
});

test('deleting my own post asks first: Cancel keeps it, back closes the question, Delete removes it', async ({ page }) => {
  const mine = mockPost('mine', ALICE, 'My own photo.', PHOTO);
  const state = await open(page, [{ post: mine }]);
  await active(page).getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Delete post' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete this post?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete post' }).click();
  await expect(dialog).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete post' })).toBeVisible();
  expect(state.writes.some((w) => w.method === 'com.atproto.repo.deleteRecord')).toBe(false);
  await page.getByRole('button', { name: 'Delete post' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => state.writes.some((w) => w.method === 'com.atproto.repo.deleteRecord' && w.body?.rkey === 'mine')).toBe(true);
  await expect(page.getByText('Post deleted')).toBeVisible();
});

test('a very long handle is cut with … and never leaves the screen', async ({ page }) => {
  const LONG = { ...BOB, handle: 'a-really-long-handle-for-testing.some-custom-domain.example.com' };
  const reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: LONG, indexedAt: BOB_PHOTO.indexedAt };
  await open(page, [{ post: mockPost('q', ALICE, 'Saving this one.', quoteOf(viewRecord({ ...BOB_WORDS, author: LONG })), 30), reason }]);
  const post = active(page);
  const vw = page.viewportSize()!.width;
  for (const line of [post.locator('[data-repost-above]'), post.locator('[data-post-subline]')]) {
    await expect(line).toContainText('@a-really-long-handle');
    const box = (await line.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(vw - 70);
  }
});

test('a quoted carousel opened from the post: its pill sits inside the header (no feed pill there)', async ({ page }) => {
  const GALLERY = { $type: 'app.bsky.embed.images#view', images: [image('g1'), image('g2'), image('g3')] };
  const bobGallery = mockPost('bobgallery', BOB, 'Three from the ridge.', GALLERY);
  await open(page, [{ post: mockPost('q', ALICE, 'Look at these.', quoteOf(viewRecord(bobGallery))) }]);
  // In Home the quoted photos are the post's (promoted), with their pill under the header.
  await expect(active(page).locator('[data-gallery-counter="under-header"]')).toBeVisible();
  await active(page).locator('[data-quote-card]').click();
  const counter = page.locator('[data-gallery-counter="header"]');
  await expect(counter).toBeVisible();
  const box = (await counter.boundingBox())!;
  expect(box.y).toBeLessThan(30);
});
