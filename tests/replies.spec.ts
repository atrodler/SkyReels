import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// Profile → Replies, design "B · Thread" (owner 2026-12-08, docs/history/design/profile-replies/options-1.png):
// the post answered first (its author, 2 lines, a thumbnail when it has media), the reply under it.
// A tap on a reply opens the thread like a reply notification: the post behind, the comments drawer in
// front, opened straight at the reply's level, the reply highlighted; the drawer's ← goes up a level,
// the system back closes the comments (owner 2026-12-09).

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown) => ({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const AT = '2026-01-15T11:30:00.000Z';

const postView = (id: string, author: any, text: string, reply?: { root: any; parent: any }) => ({
  $type: 'app.bsky.feed.defs#postView',
  uri: `at://${author.did}/app.bsky.feed.post/${id}`, cid: CID, author,
  record: { $type: 'app.bsky.feed.post', text, createdAt: AT, ...(reply ? { reply: { root: { uri: reply.root.uri, cid: CID }, parent: { uri: reply.parent.uri, cid: CID } } } : {}) },
  replyCount: 0, repostCount: 0, likeCount: 4, quoteCount: 0, indexedAt: AT, viewer: {}, labels: [],
});
const IMAGES = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] };
// Bob's photo ← Bob "Level one" ← my reply (in Bob's thread); my reply straight to the photo; a reply to a deleted post.
const ROOT = { ...postView('portrait', BOB, 'A portrait photo with a caption that is long enough to wrap onto a second line.'), embed: IMAGES };
const LEVEL1 = postView('lvl1', BOB, 'Level one comment.', { root: ROOT, parent: ROOT });
const DEEP = postView('deep', ALICE, 'My answer deep in the thread.', { root: ROOT, parent: LEVEL1 });
const DIRECT = postView('direct', ALICE, 'Nice photo!', { root: ROOT, parent: ROOT });
const GONE_URI = `at://${BOB.did}/app.bsky.feed.post/gone`;
const ORPHAN = postView('orphan', ALICE, 'Thanks for organising this.', { root: { uri: GONE_URI }, parent: { uri: GONE_URI } });
const OWN_POST = { ...postView('own', ALICE, 'My own root post.'), embed: IMAGES };

const node = (post: any, extra: any = {}) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, ...extra });
const FULL = node(ROOT, { replies: [
  node(LEVEL1, { replies: [node(DEEP, { replies: [] })] }),
  node(DIRECT, { replies: [] }),
] });
const UP: Record<string, any> = {
  [DEEP.uri]: node(DEEP, { parent: node(LEVEL1, { parent: node(ROOT) }) }),
  [DIRECT.uri]: node(DIRECT, { parent: node(ROOT) }),
};

const openReplies = async (page: Page, extra: any[] = []) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (route) => {
    if (new URL(route.request().url()).searchParams.get('filter') !== 'posts_with_replies') return route.fallback();
    return route.fulfill(json({ feed: [
      { post: DEEP, reply: { root: ROOT, parent: LEVEL1 } },
      { post: OWN_POST }, // a post of mine: not a reply, not in this tab
      { post: DIRECT, reply: { root: ROOT, parent: ROOT } },
      { post: ORPHAN, reply: { root: { $type: 'app.bsky.feed.defs#notFoundPost', uri: GONE_URI, notFound: true }, parent: { $type: 'app.bsky.feed.defs#notFoundPost', uri: GONE_URI, notFound: true } } },
      ...extra,
    ] }));
  });
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const uri = new URL(route.request().url()).searchParams.get('uri') ?? '';
    return route.fulfill(json({ thread: uri === ROOT.uri ? FULL : UP[uri] ?? FULL }));
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  await page.locator('div[class*="z-[66]"] button').nth(4).click(); // my profile
  await page.waitForTimeout(900);
  await page.locator('[data-profile-tabs] button[aria-label="Replies"]').filter({ visible: true }).first().click();
  await expect(page.locator('[data-reply-row]').first()).toBeVisible();
};
const back = async (page: Page) => {
  await page.evaluate(() => history.back());
  await page.waitForTimeout(900);
};
const currentTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
/** The level of the comments drawer on screen: the reply it shows on top, or 'root'. */
const level = (page: Page) => page.evaluate(() => {
  // Not a thread post's sliding middle ([data-thread-slide] / [data-thread-peek]), which also moves with translateX.
  const strip = [...document.querySelectorAll<HTMLElement>('div.absolute.inset-0.flex:not([data-thread-slide]):not([data-thread-peek])')].find((el) => el.style.transform.startsWith('translateX'));
  if (!strip) return null;
  const depth = Math.round(-parseFloat(strip.style.transform.replace('translateX(', '')) / 100);
  if (depth === 0) return 'root';
  return strip.children[depth]?.querySelector('[data-comment]')?.getAttribute('data-comment') ?? null;
});
const row = (page: Page, post: { uri: string }) => page.locator(`[data-reply-row="${post.uri}"]`);

test('only replies, each under the post it answers: its author, text, thumbnail, thread and deleted posts', async ({ page }) => {
  await openReplies(page);
  await expect(page.locator('[data-reply-row]')).toHaveCount(3);
  await expect(page.getByText('My own root post.')).toHaveCount(0);

  // A reply inside Bob's thread: the comment answered, "in Bob Mock's thread", no thumbnail (no media).
  const deep = row(page, DEEP);
  await expect(deep.locator('[data-reply-parent]')).toContainText('Level one comment.');
  await expect(deep.locator('[data-reply-parent]')).toContainText('in Bob Mock’s thread');
  await expect(deep.locator('[data-reply-thumb]')).toHaveCount(0);
  await expect(deep.locator('[data-reply-own]')).toContainText('My answer deep in the thread.');
  // The post answered comes first.
  const [p, r] = [await deep.locator('[data-reply-parent]').boundingBox(), await deep.locator('[data-reply-own]').boundingBox()];
  expect(p!.y).toBeLessThan(r!.y);

  // A reply to the photo: its thumbnail on the right of its text.
  const direct = row(page, DIRECT);
  await expect(direct.locator('[data-reply-thumb]')).toBeVisible();
  await expect(direct.locator('[data-reply-parent]')).not.toContainText('thread');

  // The post answered was deleted.
  await expect(row(page, ORPHAN)).toContainText('Post deleted or not available');
});

test('a tap on a reply opens the post and the comments at its level, the reply highlighted; back closes them', async ({ page }) => {
  await openReplies(page);
  await row(page, DEEP).locator('[data-reply-own]').click();
  await expect.poll(() => level(page)).toBe(LEVEL1.uri);
  await expect(page.locator('[data-focused]')).toHaveAttribute('data-comment', DEEP.uri);
  await expect(page.locator('[data-focused]')).toBeInViewport();
  expect(await currentTab(page)).toBe(3);

  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect.poll(() => level(page)).toBe('root');
  await back(page); // comments closed, the post stays
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await back(page); // the post closes: the Replies tab, as it was
  await expect(row(page, DEEP)).toBeInViewport();
  expect(await currentTab(page)).toBe(3);
});

test('a tap on the post answered opens that post, without the comments', async ({ page }) => {
  await openReplies(page);
  await row(page, DIRECT).locator('[data-reply-parent]').click();
  await page.waitForTimeout(800);
  await expect(page.getByRole('button', { name: 'Back' }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('[data-reply-row]').first()).not.toBeInViewport();
  await expect(page.locator('[data-comment]')).toHaveCount(0);
});

test("a photo in a row opens that person's card", async ({ page }) => {
  await openReplies(page);
  // Once in its place: looking for what still moves, Playwright scrolls it under the header.
  await expect(page.locator('[data-reply-row][data-row-state]')).toHaveCount(0);
  await row(page, DIRECT).locator('img').first().click();
  await expect(page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]')).toBeInViewport();
});


// Design R1 (owner 2026-12-15) + "C1"/"E1" (owner 2026-12-16): each set in a rounded glass box; the post
// answered and the reply each have the classic ♥ (likes on its left) and ⋯ at the right of their line; no reply button.
test('a reply: handle pill and time, likes / ⋯ at the top right; ♥ likes it; the post answered has its own', async ({ page }) => {
  await openReplies(page);
  const own = row(page, DEEP).locator('[data-reply-own]');
  const actions = own.locator('[data-reply-actions="reply"]');
  await expect(actions.getByRole('button', { name: 'Like reply' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'More options' })).toBeVisible();
  await expect(actions.getByRole('button')).toHaveCount(2); // no reply bubble
  const [a, text, box] = [await actions.boundingBox(), await own.getByText('My answer deep in the thread.').boundingBox(), await own.boundingBox()];
  expect(a!.y + a!.height / 2).toBeLessThan(text!.y); // on the line above the text
  expect(Math.abs(a!.x + a!.width - (box!.x + box!.width))).toBeLessThan(2); // on the right
  await expect(own).toContainText('alice.mock.test');
  // The box: rounded, see-through.
  const look = await row(page, DEEP).evaluate((el) => { const c = getComputedStyle(el); return { r: c.borderTopLeftRadius, bg: c.backgroundColor }; });
  expect(look.r).toBe('18px');
  expect(look.bg).toMatch(/rgba\(255, 255, 255, 0\.06[5-9]/);
  // The post answered: its ♥ and ⋯ on its name line, at the same right edge.
  const parentActions = row(page, DEEP).locator('[data-reply-parent] [data-reply-actions="post"]');
  await expect(parentActions.getByRole('button', { name: /Like post/ })).toBeVisible();
  const pa = await parentActions.boundingBox();
  expect(Math.abs(pa!.x + pa!.width - (a!.x + a!.width))).toBeLessThan(2);
  // ♥ on the post answered likes that post and doesn't open it.
  const likedParent = page.waitForRequest((r) => r.url().includes('com.atproto.repo.createRecord') && (r.postData() ?? '').includes('app.bsky.feed.like') && (r.postData() ?? '').includes(LEVEL1.uri));
  await parentActions.getByRole('button', { name: 'Like post' }).click();
  await likedParent;
  await expect(page.locator('[data-reply-row]').first()).toBeInViewport();
  // ♥ sends the like to Bluesky (the fake server doesn't keep it, so a reload of the tab may show it unliked again).
  const liked = page.waitForRequest((r) => r.url().includes('com.atproto.repo.createRecord') && (r.postData() ?? '').includes('app.bsky.feed.like') && (r.postData() ?? '').includes(DEEP.uri));
  await actions.getByRole('button', { name: 'Like reply' }).click();
  await liked;
  // ⋯ opens the post menu, not the thread.
  await actions.getByRole('button', { name: 'More options' }).click();
  await expect(page.locator('[data-comment]')).toHaveCount(0);
});

// Owner 2026-12-17: a reply that is only a picture, a GIF or a link showed empty. Without text: its media big,
// or its link's title.
test('a reply with no text shows its picture, its GIF or its link instead of an empty row', async ({ page }) => {
  const at = { root: ROOT, parent: ROOT };
  const PHOTO = { ...postView('photoonly', ALICE, '', at), embed: IMAGES };
  const GIF = { ...postView('gifonly', ALICE, '', at), embed: { $type: 'app.bsky.embed.external#view', external: { uri: 'https://media.tenor.com/abc/tenor.gif', title: 'Happy dance', description: '', thumb: 'https://img.mock.test/portrait.svg' } } };
  const LINK = { ...postView('linkonly', ALICE, '', at), embed: { $type: 'app.bsky.embed.external#view', external: { uri: 'https://www.example.com/story', title: 'A good story', description: '' } } };
  await openReplies(page, [PHOTO, GIF, LINK].map((post) => ({ post, reply: at })));
  await expect(row(page, PHOTO).locator('[data-reply-own] [data-reply-thumb="big"] img')).toBeVisible();
  await expect(row(page, GIF).locator('[data-reply-own] [data-reply-thumb="big"] img')).toBeVisible();
  await expect(row(page, GIF).locator('[data-reply-own] [data-reply-gif]')).toHaveText('GIF');
  const link = row(page, LINK).locator('[data-reply-own-link]');
  await expect(link).toContainText('A good story');
  await expect(link).toContainText('example.com');
  // A reply with text keeps the small thumbnail beside it (none here: Nice photo! has no media).
  await expect(row(page, DIRECT).locator('[data-reply-own] [data-reply-thumb]')).toHaveCount(0);
});
