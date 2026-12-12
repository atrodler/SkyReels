import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// Every kind of notification, one at a time (owner 2026-12-12: "a complete test"): what its row shows
// and what a tap opens. Each kind opens its post the same way: the post on the profile page's viewer
// (tab 3); a post that is a reply opens its thread behind with the comments in front at it, marked.
// Follows, starter packs and verifications open the person's card.

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type',
};
const reply = (body: unknown) => ({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const AT = '2026-01-15T11:30:00.000Z';
const PHOTO = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] };

const ref = (p: any) => ({ uri: p.uri, cid: CID });
const post = (id: string, author: any, text: string, extra: any = {}) => {
  const { reply: replyTo, embed, ...rest } = extra;
  return {
    $type: 'app.bsky.feed.defs#postView',
    uri: `at://${author.did}/app.bsky.feed.post/${id}`, cid: CID, author,
    record: { $type: 'app.bsky.feed.post', text, createdAt: AT, ...(replyTo ? { reply: { root: ref(replyTo.root), parent: ref(replyTo.parent) } } : {}) },
    ...(embed ? { embed } : {}),
    replyCount: 0, repostCount: 0, likeCount: 1, quoteCount: 0, indexedAt: AT, viewer: {}, labels: [], ...rest,
  };
};

// My photo post, Bob's reply on it, my text post, Bob's photo post that I reposted, Bob's quote of my
// photo, Bob's mentions (one a post, one a reply in my photo's thread), Bob's new post.
const MY_PHOTO = post('myphoto', ALICE, 'My photo post.', { embed: PHOTO });
const MY_TEXT = post('mytext', ALICE, 'My text post.');
const BOB_REPLY = post('bobreply', BOB, 'Bob replies to my photo.', { reply: { root: MY_PHOTO, parent: MY_PHOTO } });
const BOB_PHOTO = post('bobphoto', BOB, 'Bob photo I reposted.', { embed: PHOTO });
const BOB_QUOTE = post('bobquote', BOB, 'Bob quotes my photo.', { embed: { $type: 'app.bsky.embed.record#view', record: { $type: 'app.bsky.embed.record#viewRecord', uri: MY_PHOTO.uri, cid: CID, author: ALICE, value: MY_PHOTO.record, indexedAt: AT } } });
const BOB_MENTION = post('bobmention', BOB, 'Hello @alice.mock.test');
const BOB_MENTION_REPLY = post('bobmentionreply', BOB, 'In your thread, @alice.mock.test', { reply: { root: MY_PHOTO, parent: MY_PHOTO } });
const BOB_NEW = post('bobnew', BOB, 'Bob new post for subscribers.', { embed: PHOTO });
// A post Bluesky's getPosts doesn't give back (it still opens through its thread), and a deleted one.
const HIDDEN = post('hidden', ALICE, 'My post getPosts leaves out.', { embed: PHOTO });
const ON_HIDDEN = post('onhidden', BOB, 'Bob replies to the left-out post.', { reply: { root: HIDDEN, parent: HIDDEN } });
const GONE_URI = `at://${ALICE.did}/app.bsky.feed.post/gone`;
const ON_GONE = post('ongone', BOB, 'Bob replied to a deleted post.', { reply: { root: { uri: GONE_URI }, parent: { uri: GONE_URI } } });
// The real case (owner 2026-12-12): my reply in someone's thread was deleted; a reply to it is left
// hanging from the thread's first post, which still exists.
const MY_GONE_REPLY = `at://${ALICE.did}/app.bsky.feed.post/mygonereply`;
const ORPHAN = post('orphan', BOB, 'Bob answered my deleted reply.', { reply: { root: BOB_PHOTO, parent: { uri: MY_GONE_REPLY } } });

const POSTS = [MY_PHOTO, MY_TEXT, BOB_REPLY, BOB_PHOTO, BOB_QUOTE, BOB_MENTION, BOB_MENTION_REPLY, BOB_NEW, HIDDEN, ON_HIDDEN, ON_GONE, ORPHAN];
const node = (p: any, extra: any = {}) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: p, ...extra });
const notFound = (uri: string) => ({ $type: 'app.bsky.feed.defs#notFoundPost', uri, notFound: true });
const THREADS: Record<string, any> = {
  [MY_PHOTO.uri]: node(MY_PHOTO, { replies: [node(BOB_REPLY, { replies: [] }), node(BOB_MENTION_REPLY, { replies: [] })] }),
  [BOB_REPLY.uri]: node(BOB_REPLY, { parent: node(MY_PHOTO) }),
  [BOB_MENTION_REPLY.uri]: node(BOB_MENTION_REPLY, { parent: node(MY_PHOTO) }),
  [HIDDEN.uri]: node(HIDDEN, { replies: [node(ON_HIDDEN, { replies: [] })] }),
  [ON_HIDDEN.uri]: node(ON_HIDDEN, { parent: node(HIDDEN) }),
  [ON_GONE.uri]: node(ON_GONE, { parent: notFound(GONE_URI) }),
  [GONE_URI]: notFound(GONE_URI),
  [ORPHAN.uri]: node(ORPHAN, { parent: notFound(MY_GONE_REPLY) }),
  [MY_GONE_REPLY]: notFound(MY_GONE_REPLY),
};

const notif = (reason: string, uri: string, record: any, reasonSubject?: string, author: any = BOB) => ({
  uri, cid: CID, author, reason, reasonSubject, record, isRead: true, indexedAt: AT, labels: [],
});
const like = (p: any, via?: string) => notif(via ? 'like-via-repost' : 'like', `at://${BOB.did}/app.bsky.feed.like/${p.uri.split('/').pop()}`,
  { $type: 'app.bsky.feed.like', subject: ref(p), ...(via ? { via: { uri: via, cid: CID } } : {}), createdAt: AT }, via ?? p.uri);
const repost = (p: any, via?: string) => notif(via ? 'repost-via-repost' : 'repost', `at://${BOB.did}/app.bsky.feed.repost/${p.uri.split('/').pop()}`,
  { $type: 'app.bsky.feed.repost', subject: ref(p), ...(via ? { via: { uri: via, cid: CID } } : {}), createdAt: AT }, via ?? p.uri);
const own = (reason: string, p: any, reasonSubject?: string) => notif(reason, p.uri, p.record, reasonSubject);
const MY_REPOST = `at://${ALICE.did}/app.bsky.feed.repost/r1`;

const open = async (page: Page, notifications: any[]) => {
  const { state } = await mockBluesky(page);
  await page.route(/app\.bsky\.notification\.listNotifications/, (route) => route.fulfill(reply({ notifications })));
  await page.route(/app\.bsky\.feed\.getPosts/, (route) => {
    const uris = new URL(route.request().url()).searchParams.getAll('uris');
    return route.fulfill(reply({ posts: POSTS.filter((p) => p !== HIDDEN && uris.includes(p.uri)) }));
  });
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const uri = new URL(route.request().url()).searchParams.get('uri') ?? '';
    const known = POSTS.find((p) => p.uri === uri);
    return route.fulfill(reply({ thread: THREADS[uri] ?? (known ? node(known) : notFound(uri)) }));
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await expect(page.locator('[data-notif-group]').first()).toBeVisible();
  await page.waitForTimeout(400);
  return state;
};
const row = (page: Page) => page.locator('[data-notif-group]').first();
const currentTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
/** The post opened on the profile page's viewer, without the comments drawer. */
const expectPostOpened = async (page: Page) => {
  await expect.poll(() => currentTab(page)).toBe(3);
  await expect(page.locator('[data-notif-group]').first()).not.toBeInViewport();
  await page.waitForTimeout(500);
  await expect(page.locator('[data-comment]')).toHaveCount(0);
};
/** Its thread with the comments in front, at that reply, marked and on screen. */
const expectReplyOpened = async (page: Page, uri: string) => {
  await expect(page.locator('[data-focused]')).toHaveAttribute('data-comment', uri);
  await expect(page.locator('[data-focused]')).toBeInViewport();
  expect(await currentTab(page)).toBe(3);
};
const expectCard = async (page: Page) => {
  await expect(page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]')).toBeInViewport();
};

test('a like on my post: its picture and text; opens the post', async ({ page }) => {
  await open(page, [like(MY_PHOTO)]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock liked your post');
  await expect(row(page).locator('[data-notif-context]')).toHaveText('“My photo post.”');
  await expect(row(page).locator('img[data-notif-thumb]')).toHaveAttribute('src', /portrait/);
  await expect(row(page).locator('[data-notif-badge="LIKE"]')).toBeVisible();
  await row(page).click();
  await expectPostOpened(page);
});

test('a like on a text post: the text icon; opens the post', async ({ page }) => {
  await open(page, [like(MY_TEXT)]);
  await expect(row(page).locator('[data-notif-thumb]')).toHaveAttribute('data-notif-thumb', 'text');
  await row(page).click();
  await expectPostOpened(page);
});

test('a like on my repost: "Your repost of …"; opens the post I reposted', async ({ page }) => {
  await open(page, [like(BOB_PHOTO, MY_REPOST)]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock liked your repost');
  await expect(row(page).locator('[data-notif-context]')).toHaveText('“Bob photo I reposted.”');
  await expect(row(page).locator('img[data-notif-thumb]')).toBeVisible();
  await row(page).click();
  await expectPostOpened(page);
});

test('a repost of my post: its counter; opens the post (not the comments)', async ({ page }) => {
  await open(page, [repost(MY_PHOTO)]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock reposted your post');
  await expect(row(page).locator('[data-notif-badge="REPOST"]')).toBeVisible();
  await row(page).click();
  await expectPostOpened(page);
});

test('a repost of my repost: "Your repost of …"; opens the post', async ({ page }) => {
  await open(page, [repost(BOB_PHOTO, MY_REPOST)]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock reposted your repost');
  await row(page).click();
  await expectPostOpened(page);
});

test('a reply on my post: the reply in the row; opens the thread at the reply', async ({ page }) => {
  await open(page, [own('reply', BOB_REPLY, MY_PHOTO.uri)]);
  // Who → ↳ replied to what → their reply.
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock @bob.mock.test');
  await expect(row(page).locator('[data-notif-context]')).toHaveText('Replied to: “My photo post.”');
  await expect(row(page).locator('[data-notif-summary]')).toHaveText('Bob replies to my photo.');
  await row(page).click();
  await expectReplyOpened(page, BOB_REPLY.uri);
});

test('a quote of my post: the quote in the row; opens the quote (not the comments)', async ({ page }) => {
  await open(page, [own('quote', BOB_QUOTE, MY_PHOTO.uri)]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock @bob.mock.test');
  await expect(row(page).locator('[data-notif-context]')).toHaveText('Quoted: “My photo post.”');
  await expect(row(page).locator('[data-notif-summary]')).toHaveText('Bob quotes my photo.');
  await expect(row(page).locator('[data-notif-badge="QUOTE"]')).toBeVisible();
  await row(page).click();
  await expectPostOpened(page);
});

test('a mention in a post: "Bob’s post"; opens it', async ({ page }) => {
  await open(page, [own('mention', BOB_MENTION)]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock mentioned you');
  await expect(row(page).locator('[data-notif-summary]')).toHaveText('Hello @alice.mock.test');
  await row(page).click();
  await expectPostOpened(page);
});

test('a mention in a reply: opens its thread at that reply', async ({ page }) => {
  await open(page, [own('mention', BOB_MENTION_REPLY)]);
  await row(page).click();
  await expectReplyOpened(page, BOB_MENTION_REPLY.uri);
});

test('a new post from someone I get notified about: opens it', async ({ page }) => {
  await open(page, [own('subscribed-post', BOB_NEW)]);
  await expect(row(page).locator('img[data-notif-thumb]')).toBeVisible();
  await row(page).click();
  await expectPostOpened(page);
});

test('a follow: the person’s card', async ({ page }) => {
  await open(page, [notif('follow', `at://${BOB.did}/app.bsky.graph.follow/f1`, { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: AT })]);
  await expect(row(page).locator('[data-notif-title]')).toHaveText('Bob Mock followed you');
  await expect(row(page).locator('[data-notif-badge="FOLLOW"]')).toBeVisible();
  await row(page).click();
  await expectCard(page);
});

test('a starter pack join and a verification: their own rows; open the card', async ({ page }) => {
  await open(page, [
    notif('starterpack-joined', `at://${BOB.did}/app.bsky.graph.follow/sp1`, { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: AT }, `at://${ALICE.did}/app.bsky.graph.starterpack/sp`),
    notif('verified', `at://${BOB.did}/app.bsky.graph.verification/v1`, { $type: 'app.bsky.graph.verification', subject: ALICE.did, handle: ALICE.handle, displayName: ALICE.displayName, createdAt: AT }),
  ]);
  const rows = page.locator('[data-notif-group]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('[data-notif-title]')).toHaveText('Bob Mock joined with your starter pack');
  await expect(rows.nth(1).locator('[data-notif-title]')).toHaveText('Bob Mock verified your account');
  await rows.nth(1).click();
  await expectCard(page);
});

test('a post getPosts leaves out is read through its thread: its picture, its text, it opens', async ({ page }) => {
  await open(page, [own('reply', ON_HIDDEN, HIDDEN.uri), like(HIDDEN)]);
  const rows = page.locator('[data-notif-group]');
  await expect(rows).toHaveCount(2);
  // The like says which post (read through the thread); the reply opens at itself.
  await expect(rows.nth(1).locator('[data-notif-context]')).toHaveText('“My post getPosts leaves out.”');
  await expect(rows.nth(1).locator('img[data-notif-thumb]')).toBeVisible();
  await expect(rows.nth(0).locator('[data-notif-context]')).toHaveText('Replied to: “My post getPosts leaves out.”');
  await rows.nth(0).click();
  await expectReplyOpened(page, ON_HIDDEN.uri);
});

test('a reply to a deleted post: "Deleted post", no "Open post"; the reply still opens', async ({ page }) => {
  await open(page, [own('reply', ON_GONE, GONE_URI)]);
  await expect(row(page).locator('[data-notif-context]')).toHaveText('Deleted post');
  await expect(row(page).locator('[data-notif-thumb]')).toHaveAttribute('data-notif-thumb', 'unavailable');
  await row(page).click();
  // Its thread can't be read: the reply by itself on the viewer.
  await expect.poll(() => currentTab(page)).toBe(3);
});

test('one post with everything: a row each (replies, quotes and reposts never join likes), each opens what it should', async ({ page }) => {
  await open(page, [own('reply', BOB_REPLY, MY_PHOTO.uri), own('quote', BOB_QUOTE, MY_PHOTO.uri), repost(MY_PHOTO), like(MY_PHOTO)]);
  const rows = page.locator('[data-notif-group]');
  await expect(rows).toHaveCount(4);
  expect(await rows.locator('[data-notif-layout]').evaluateAll((els) => els.map((e) => e.getAttribute('data-notif-layout')))).toEqual(['reply', 'quote', 'reposts', 'likes']);
  const back = async () => { await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); }); await page.waitForTimeout(900); };
  // The quote: the quote itself.
  await rows.nth(1).click();
  await expectPostOpened(page);
  await back();
  // The reply: the thread at it.
  await rows.nth(0).click();
  await expectReplyOpened(page, BOB_REPLY.uri);
});

test('likes: only the same day together; a person’s likes on several posts the same day: one row, "And n more", its details list the posts', async ({ page }) => {
  const yesterday = (n: any) => ({ ...n, uri: n.uri + 'y', indexedAt: '2026-01-14T09:00:00.000Z' });
  await open(page, [like(MY_PHOTO), like(MY_TEXT), like(BOB_PHOTO, MY_REPOST), yesterday(like(MY_PHOTO))]);
  const rows = page.locator('[data-notif-group]');
  // Today: Bob's 3 likes, each alone on its post → one row for Bob; yesterday's like: its own row.
  await expect(rows).toHaveCount(2);
  const bob = page.locator('[data-notif-group="person"]');
  await expect(bob.locator('[data-notif-title]')).toHaveText('Bob Mock liked your post');
  await expect(bob.locator('[data-notif-more]')).toHaveText('And 2 more');
  await bob.click();
  await expect(page.locator('[data-notif-details]')).toBeVisible();
  await expect(page.locator('[data-notif-liked-post]')).toHaveCount(3);
  await page.locator('[data-notif-liked-post]').nth(1).click();
  await expectPostOpened(page);
});

test('followers: one row per day', async ({ page }) => {
  const follow = (i: number, at = AT) => ({ ...notif('follow', `at://${BOB.did}/app.bsky.graph.follow/f${i}`, { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: at }), indexedAt: at });
  await open(page, [follow(1), follow(2), follow(3, '2026-01-13T09:00:00.000Z')]);
  await expect(page.locator('[data-notif-group="follows"]')).toHaveCount(2);
});

test('a repost of my repost: its own row, "reposted your repost"', async ({ page }) => {
  await open(page, [repost(BOB_PHOTO, MY_REPOST), { ...repost(BOB_PHOTO, MY_REPOST), uri: `at://${BOB.did}/app.bsky.feed.repost/again` }]);
  await expect(page.locator('[data-notif-group]')).toHaveCount(2);
  await expect(row(page).locator('[data-notif-badge="REPOST"]')).toBeVisible();
});

test('a reply to my deleted reply: the thread’s first post in the row; it opens under that post, saying what it answered', async ({ page }) => {
  await open(page, [own('reply', ORPHAN, MY_GONE_REPLY)]);
  // The reply still names the post that started its thread: its picture, and where my reply was.
  await expect(row(page).locator('[data-notif-context]')).toHaveText('Your deleted reply on Bob Mock’s post');
  await expect(row(page).locator('img[data-notif-thumb]')).toHaveAttribute('src', /portrait/);
  await row(page).click();
  await expectReplyOpened(page, ORPHAN.uri);
  await expect(page.locator('[data-focused] [data-parent-gone="deleted"]')).toHaveText('Reply to a deleted post');
});

test('two replies to my deleted reply: a row each (replies never group)', async ({ page }) => {
  const second = { ...ORPHAN, uri: `at://${BOB.did}/app.bsky.feed.post/orphan2` };
  await open(page, [own('reply', ORPHAN, MY_GONE_REPLY), own('reply', second, MY_GONE_REPLY)]);
  await expect(page.locator('[data-notif-group]')).toHaveCount(2);
  await expect(row(page).locator('[data-notif-context]')).toHaveText('Your deleted reply on Bob Mock’s post');
});

test('the post’s ← arrow goes back like the system back: to the notifications, not the profile', async ({ page }) => {
  await open(page, [like(MY_PHOTO)]);
  await row(page).click();
  await expectPostOpened(page);
  await page.locator('div.animate-slide-up button[aria-label="Back"]').first().click();
  await page.waitForTimeout(900);
  expect(await currentTab(page)).toBe(0);
  await expect(row(page)).toBeInViewport();
});



test('times: on the line above each row — days, weeks, months, then "Feb 2024"', async ({ page }) => {
  const at = (n: any, iso: string, k: string) => ({ ...n, uri: n.uri + k, indexedAt: iso });
  await open(page, [
    at(own('mention', BOB_MENTION), '2026-01-12T10:00:00.000Z', 'a'),
    at(own('mention', BOB_MENTION_REPLY), '2025-12-20T10:00:00.000Z', 'b'),
    at(own('subscribed-post', BOB_NEW), '2025-10-01T10:00:00.000Z', 'c'),
    at(own('quote', BOB_QUOTE, MY_PHOTO.uri), '2024-02-03T10:00:00.000Z', 'd'),
  ]);
  await expect(page.locator('[data-notif-row-time]')).toHaveText(['3d', '3w', '3mo', 'Feb 2024']);
});
