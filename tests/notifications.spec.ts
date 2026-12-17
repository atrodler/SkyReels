import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// Tapping a notification (App.tsx onNotificationClick):
// - someone followed you → their card over the panel; expanding it hides the
//   panel; back returns to the card over the panel.
// - a like on my post → the post; on one of my replies → the thread's post
//   behind, its comments in front, opened straight at my reply's level (no slide through the levels).
//   The drawer's ← goes up a level; the system back closes the comments (owner 2026-12-09).
// - a reply to me → the same, at the level of that reply.

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type',
};
const reply = (body: unknown) => ({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const AT = '2026-01-15T11:30:00.000Z';

const postView = (id: string, author: any, text: string) => ({
  $type: 'app.bsky.feed.defs#postView',
  uri: `at://${author.did}/app.bsky.feed.post/${id}`, cid: CID, author,
  record: { $type: 'app.bsky.feed.post', text, createdAt: AT },
  replyCount: 0, repostCount: 0, likeCount: 1, quoteCount: 0, indexedAt: AT, viewer: {}, labels: [],
});
// Bob's photo ← Bob "Level one" ← my reply ← Bob's answer to me.
const ROOT = { ...postView('portrait', BOB, 'A portrait photo with a caption that is long enough to wrap onto a second line.'),
  embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] } };
const LEVEL1 = postView('lvl1', BOB, 'Level one comment.');
const SIBLING = postView('sib', BOB, 'Another first level comment.');
const MINE_BASE = postView('mine', ALICE, 'My liked reply.');
const MINE = { ...MINE_BASE, record: { ...MINE_BASE.record, reply: { root: { uri: ROOT.uri, cid: CID }, parent: { uri: LEVEL1.uri, cid: CID } } } };
const ANSWER = postView('answer', BOB, 'Bob answers my reply.');
// With a photo: text-only posts are hidden by default.
const MY_POST = { ...postView('own', ALICE, 'My own root post.'), embed: ROOT.embed };
// A first-level reply on my post that Bluesky leaves out of the post's thread.
const LATE_BASE = postView('late', BOB, 'A first level reply Bluesky left out.');
const LATE = { ...LATE_BASE, record: { ...LATE_BASE.record, reply: { root: { uri: MY_POST.uri, cid: CID }, parent: { uri: MY_POST.uri, cid: CID } } } };

const node = (post: any, extra: any = {}) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, ...extra });
const FULL = node(ROOT, { replies: [
  node(LEVEL1, { replies: [node(MINE, { replies: [node(ANSWER, { replies: [] })] })] }),
  node(SIBLING, { replies: [] }),
] });
const UP: Record<string, any> = {
  [MINE.uri]: node(MINE, { parent: node(LEVEL1, { parent: node(ROOT) }) }),
  [ANSWER.uri]: node(ANSWER, { parent: node(MINE, { parent: node(LEVEL1, { parent: node(ROOT) }) }) }),
  [MY_POST.uri]: node(MY_POST),
  [LATE.uri]: node(LATE, { parent: node(MY_POST) }),
};

// A second person, so likes from different people on one post group (owner 2026-12-12: replies never
// group; a person's likes on several posts the same day group by person).
const CAROL = { ...BOB, did: 'did:plc:testuser3', handle: 'carol.mock.test', displayName: 'Carol Mock' };
const notification = (reason: string, uri: string, record: any, reasonSubject?: string, author: any = BOB) => ({
  uri, cid: CID, author, reason, reasonSubject, record, isRead: true, indexedAt: AT, labels: [],
});

const openNotifications = async (page: Page, extra: any[] = []) => {
  await mockBluesky(page);
  // Two batches: the second one comes with the cursor (older notifications load while scrolling).
  await page.route(/app\.bsky\.notification\.listNotifications/, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    if (cursor === 'older') return route.fulfill(reply({ notifications: [
      notification('mention', `at://${BOB.did}/app.bsky.feed.post/older`, { $type: 'app.bsky.feed.post', text: 'An older mention.', createdAt: AT }),
    ] }));
    return route.fulfill(reply({ cursor: 'older', notifications: [
      notification('follow', `at://${BOB.did}/app.bsky.graph.follow/f1`, { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: AT }),
      notification('like', `at://${BOB.did}/app.bsky.feed.like/l1`, { $type: 'app.bsky.feed.like', subject: { uri: MINE.uri, cid: CID }, createdAt: AT }, MINE.uri),
      notification('reply', ANSWER.uri, ANSWER.record, MINE.uri),
      notification('like', `at://${CAROL.did}/app.bsky.feed.like/l2`, { $type: 'app.bsky.feed.like', subject: { uri: MY_POST.uri, cid: CID }, createdAt: AT }, MY_POST.uri, CAROL),
      notification('like', `at://${CAROL.did}/app.bsky.feed.like/l3`, { $type: 'app.bsky.feed.like', subject: { uri: MINE.uri, cid: CID }, createdAt: AT }, MINE.uri, CAROL),
      ...extra,
    ] }));
  });
  await page.route(/app\.bsky\.feed\.getPosts/, (route) => {
    const uris = new URL(route.request().url()).searchParams.getAll('uris');
    return route.fulfill(reply({ posts: [MY_POST, MINE, ANSWER, ROOT, LATE].filter((p) => uris.includes(p.uri)) }));
  });
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const uri = new URL(route.request().url()).searchParams.get('uri') ?? '';
    return route.fulfill(reply({ thread: uri === ROOT.uri ? FULL : UP[uri] ?? FULL }));
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(700);
};
const back = async (page: Page) => {
  await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
  await page.waitForTimeout(900);
};
const currentTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
/** The level of the comments drawer on screen: the reply it shows on top, or 'root'. */
const level = (page: Page) => page.evaluate(() => {
  const strip = [...document.querySelectorAll<HTMLElement>('div.absolute.inset-0.flex:not([data-thread-slide]):not([data-thread-peek])')].find((el) => el.style.transform.startsWith('translateX'));
  if (!strip) return null;
  const depth = Math.round(-parseFloat(strip.style.transform.replace('translateX(', '')) / 100);
  if (depth === 0) return 'root';
  return strip.children[depth]?.querySelector('[data-comment]')?.getAttribute('data-comment') ?? null;
});
// Rows (owner 2026-12-12): likes on one post the same day in one row; replies one row each; new
// followers in one row per day. A row with one thing opens it straight away; with more, the details.
const followed = (page: Page) => page.locator('[data-notif-group="follows"]');
/** The likes on my reply: Bob's and Carol's. */
const myReplyRow = (page: Page) => page.locator('[data-notif-group="post"]:has([data-notif-layout="likes"])').filter({ hasText: 'My liked reply.' });
/** Bob's answer to my reply: its own row. */
const answerRow = (page: Page) => page.locator('[data-notif-group="post"]:has([data-notif-layout="reply"])').filter({ hasText: 'Bob answers my reply.' });
const openMyReplyRow = async (page: Page) => {
  await myReplyRow(page).click();
  await expect(page.locator('[data-notif-details]')).toBeVisible();
  await page.waitForTimeout(500);
};

test('a follow opens their card over the panel; expanding hides the panel; back returns to both', async ({ page }) => {
  await openNotifications(page);
  await followed(page).click();
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await expect(followed(page)).toBeInViewport();
  await page.waitForTimeout(700);

  await cardPhoto.click();
  await expect.poll(() => currentTab(page)).toBe(3);
  await page.waitForTimeout(900);
  await expect(page.getByRole('heading', { name: 'Bob Mock' }).first()).toBeAttached();
  await expect(followed(page)).not.toBeInViewport();

  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(cardPhoto).toBeInViewport();
  await expect(followed(page)).toBeInViewport();
  await back(page); // card → panel
  await expect(cardPhoto).toHaveCount(0);
  await expect(followed(page)).toBeInViewport();
});

test('a like on my own post opens that post', async ({ page }) => {
  await openNotifications(page);
  // Not among the posts loaded on my profile: it shows on its own.
  await page.locator('[data-notif-group="post"]').filter({ hasText: 'My own root post.' }).click();
  await expect(page.locator('[data-notif-details]')).toHaveCount(0);
  await expect(followed(page)).not.toBeInViewport();
  await expect(page.getByText('My own root post.').first()).toBeVisible();
  await expect(page.getByText('A portrait photo with a caption').filter({ visible: true }).first()).not.toBeInViewport();
  expect(await currentTab(page)).toBe(3);
  await expect(page.locator('[data-comment]')).toHaveCount(0);
});

test('a row with more than one like opens the details; "Open post" and the preview open the post itself, no comments', async ({ page }) => {
  await openNotifications(page);
  await openMyReplyRow(page);
  // My reply's post is the photo that started its thread: that one opens, without the comments.
  await page.locator('[data-open-post]').click();
  await page.waitForTimeout(800);
  expect(await currentTab(page)).toBe(3);
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await back(page); // the post closes: back where it was opened, the details over the panel
  expect(await currentTab(page)).toBe(0);
  await expect(page.locator('[data-notif-details]')).toBeVisible();

  // The same from the preview (picture + title) at the top.
  await page.locator('[data-post-preview]').click();
  await page.waitForTimeout(800);
  expect(await currentTab(page)).toBe(3);
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await back(page);
  await expect(page.locator('[data-notif-details]')).toBeVisible();
  await back(page);
  await expect(page.locator('[data-notif-details]')).toHaveCount(0);
  await expect(followed(page)).toBeInViewport();
});

test('a first-level reply Bluesky left out of the thread still opens, marked and on screen', async ({ page }) => {
  await openNotifications(page, [notification('reply', LATE.uri, LATE.record, MY_POST.uri)]);
  await page.locator('[data-notif-group="post"]').filter({ hasText: 'A first level reply Bluesky left out.' }).click();
  await expect(page.locator('[data-focused]')).toHaveAttribute('data-comment', LATE.uri);
  await expect(page.locator('[data-focused]')).toBeInViewport();
  expect(await currentTab(page)).toBe(3);
});

test('a reply to me opens the comments at that reply, with my reply above it', async ({ page }) => {
  await openNotifications(page);
  // Every level the drawer shows while opening: straight to my reply's, never the ones above it.
  await page.evaluate(() => {
    const w = window as any; w.__levels = [];
    const tick = () => {
      const strip = [...document.querySelectorAll<HTMLElement>('div.absolute.inset-0.flex:not([data-thread-slide]):not([data-thread-peek])')].find((el) => el.style.transform.startsWith('translateX'));
      if (strip && strip.querySelector('[data-comment]')) w.__levels.push(strip.style.transform + (strip.className.includes('transition-transform') ? ' anim' : ''));
      if (w.__levels.length < 400) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await answerRow(page).click();
  await expect.poll(() => level(page)).toBe(MINE.uri);
  await expect(page.locator('[data-focused]')).toHaveAttribute('data-comment', ANSWER.uri);
  const seen: string[] = await page.evaluate(() => (window as any).__levels);
  expect(seen[0]).toBe('translateX(-200%)');
  expect(new Set(seen.map((l) => l.replace(' anim', ''))).size).toBe(1);

  // The drawer's ← goes up a level at a time; then the system back closes the comments.
  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect.poll(() => level(page)).toBe(LEVEL1.uri);
  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect.poll(() => level(page)).toBe('root');
  await back(page);
  await expect(page.locator('[data-comment]')).toHaveCount(0);
});

test('a level opened by hand after that is a back step; the next back closes the comments', async ({ page }) => {
  await openNotifications(page);
  await answerRow(page).click();
  await expect.poll(() => level(page)).toBe(MINE.uri);
  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect.poll(() => level(page)).toBe(LEVEL1.uri);
  await page.locator(`[data-comment="${MINE.uri}"] [data-view-replies]`).last().click();
  await expect.poll(() => level(page)).toBe(MINE.uri);
  await back(page);
  expect(await level(page)).toBe(LEVEL1.uri);
  await back(page);
  await expect(page.locator('[data-comment]')).toHaveCount(0);
});

test('from those comments, a card expanded to the full profile shows it; back returns to the card over the comments', async ({ page }) => {
  await openNotifications(page);
  await answerRow(page).click();
  await expect.poll(() => level(page)).toBe(MINE.uri);
  await page.locator('[data-focused] img').first().click();
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(700);

  await cardPhoto.click();
  await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeInViewport();
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  expect(await currentTab(page)).toBe(3);

  await back(page);
  await expect(cardPhoto).toBeInViewport();
  expect(await level(page)).toBe(MINE.uri);
  await back(page); // card closed, the comments stay at that level
  await expect(cardPhoto).toHaveCount(0);
  expect(await level(page)).toBe(MINE.uri);
});

test("in the details, a photo opens that person's card; back closes it, then the details", async ({ page }) => {
  await openNotifications(page);
  await openMyReplyRow(page);
  await page.locator('[data-notif-detail="LIKE"]').getByRole('button', { name: "Open Bob Mock's profile" }).click();
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await page.waitForTimeout(700);
  await back(page);
  await expect(cardPhoto).toHaveCount(0);
  await expect(page.locator('[data-notif-details]')).toBeVisible();
  await back(page);
  await expect(page.locator('[data-notif-details]')).toHaveCount(0);
  await expect(followed(page)).toBeInViewport();
});

test('rows: likes on one post together, replies alone, newest first; the details by kind', async ({ page }) => {
  await openNotifications(page);
  const rows = page.locator('[data-notif-group]');
  // The older batch loads by itself (the list is too short to scroll).
  await expect(rows).toHaveCount(5);
  await expect(rows.last()).toContainText('An older mention.');
  await expect(rows.nth(0)).toHaveAttribute('data-notif-group', 'follows');
  const mine = myReplyRow(page);
  // Likes: one sentence → the post in grey; the action's icon on the picture.
  await expect(mine.locator('[data-notif-title]')).toHaveText('Bob Mock and Carol Mock liked your reply');
  await expect(mine.locator('[data-notif-context]')).toHaveText('“My liked reply.”');
  await expect(mine.locator('[data-notif-badge="LIKE"]')).toBeVisible();
  // The reply: its own row, who → ↳ replied to what → the reply.
  await expect(answerRow(page).locator('[data-notif-context]')).toHaveText('Replied to: “My liked reply.”');
  await expect(answerRow(page).locator('[data-notif-summary]')).toHaveText('Bob answers my reply.');
  await openMyReplyRow(page);
  await expect(page.locator('[data-notif-section]')).toHaveText([/2 likes/i]);
  // Time titles inside each kind (the fake clock: today).
  await expect(page.locator('[data-notif-time="Today"]')).toHaveCount(1);
  // My reply is text, deep in a thread: the picture is the photo that started that thread.
  await expect(mine.locator('img[data-notif-thumb]')).toHaveAttribute('src', /portrait/);
});

test("a row with one person: the photo opens their card, the rest of the row the post", async ({ page }) => {
  await openNotifications(page);
  const row = page.locator('[data-notif-group="post"]').filter({ hasText: 'My own root post.' });
  await expect(row.locator('img[data-notif-thumb]')).toBeVisible();
  await row.locator('[data-notif-avatar]').click();
  await expect(page.locator('div[class*="z-[900]"] img').first()).toBeInViewport();
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await expect(followed(page)).toBeInViewport();
});

test("the bell's red dot only while there are unseen notifications", async ({ page }) => {
  await mockBluesky(page);
  let unseen = 3;
  await page.route(/app\.bsky\.notification\.getUnreadCount/, (route) => route.fulfill(reply({ count: unseen })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect(page.locator('[data-unread-dot]').first()).toBeAttached();
  // Opening the panel marks them seen.
  unseen = 0;
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Close notifications' }).first().click();
  await page.waitForTimeout(800);
  await expect(page.locator('[data-unread-dot]')).toHaveCount(0);
});

test('filters at the bottom: only that kind; the chosen one shows its name', async ({ page }) => {
  await openNotifications(page);
  await page.getByRole('tab', { name: 'Likes' }).click();
  await expect(page.getByRole('tab', { name: 'Likes' })).toHaveText('Likes');
  await expect(page.getByRole('tab', { name: 'All' })).toHaveText('');
  await expect(page.locator('[data-notif-group]')).toHaveCount(2);
  // Only its likes: a likes row.
  await expect(myReplyRow(page).locator('[data-notif-layout="likes"]')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Follows' }).click();
  await expect(page.locator('[data-notif-group]')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Quotes' }).click();
  await expect(page.getByText('No notifications')).toBeVisible();
});

test('no red dot when everything was seen', async ({ page }) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.notification\.getUnreadCount/, (route) => route.fulfill(reply({ count: 0 })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('button', { name: 'Open notifications' }).first()).toBeVisible();
  await expect(page.locator('[data-unread-dot]')).toHaveCount(0);
});

// Owner 2026-12-17: the panel needed too long a swipe to close. Past 60 px it closes; a short slow drag puts it
// back. (A quick short flick closes it too: tests/unit/swipeClose.unit.ts — this browser bunches touch moves.)
test('a short swipe to the right closes the notifications panel', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(800);
  const panel = page.locator('div.max-w-\\[380px\\]').filter({ has: page.locator('[data-notif-filters]') });
  const open = async () => {
    await page.getByRole('button', { name: 'Open notifications' }).first().click();
    await expect(panel).toHaveClass(/translate-x-0/);
    await page.waitForTimeout(600);
  };
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (distance: number, stepMs: number) => {
    const x = 120, y = 300, steps = 10;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (distance * i) / steps, y }] });
      await page.waitForTimeout(stepMs);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(700);
  };
  await open();
  await swipe(40, 60); // short and slow: stays open, back in place
  await expect(panel).toHaveClass(/translate-x-0/);
  expect(await panel.evaluate((el) => el.style.transform)).toBe('');
  await swipe(70, 60); // 70 px: closes
  await expect(panel).toHaveClass(/translate-x-\[110%\]/);
});
