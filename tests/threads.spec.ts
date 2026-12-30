import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'fs';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// Threads as a carousel (owner 2026-12-15): a thread one person wrote as several posts, each answering their own
// previous one, is moved through sideways inside the post. A dots-only pill says where you are; the text, likes,
// replies and reposts are the shown post's; its comments open at that post's level of the thread. Other people's
// replies are never part of it.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const ROOT = `at://${BOB.did}/app.bsky.feed.post/portrait`;
const uri = (author: any, id: string) => `at://${author.did}/app.bsky.feed.post/${id}`;
const at = (min: number) => new Date(Date.parse('2026-01-15T12:00:00.000Z') - min * 60_000).toISOString();

const view = (author: any, id: string, text: string, parent: string | null, counts: { likes: number; replies: number; reposts: number }, min: number, embed?: any) => ({
  $type: 'app.bsky.feed.defs#postView', uri: uri(author, id), cid: CID, author,
  record: { $type: 'app.bsky.feed.post', text, createdAt: at(min), ...(parent ? { reply: { root: { uri: ROOT, cid: CID }, parent: { uri: parent, cid: CID } } } : {}) },
  embed, replyCount: counts.replies, repostCount: counts.reposts, likeCount: counts.likes, quoteCount: 0, indexedAt: at(min), viewer: {}, labels: [],
});
const node = (post: any, replies: any[] = [], parent?: any) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, replies, ...(parent ? { parent } : {}) });

const images = (...ids: string[]) => ({ $type: 'app.bsky.embed.images#view', images: ids.map((id) => ({ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}.svg`, alt: '', aspectRatio: { width: 900, height: 1600 } })) });

// Bob's portrait (the first post in Home) + his own two answers; Alice answers him too (not part of it).
const P1 = view(BOB, 'portrait', 'A portrait photo with a caption that is long enough to wrap onto a second line.', null, { likes: 345, replies: 3, reposts: 12 }, 30, images('portrait'));
const P2 = view(BOB, 't2', 'Second post of the thread.', ROOT, { likes: 77, replies: 5, reposts: 4 }, 29, images('t2a', 't2b'));
const P3 = view(BOB, 't3', 'Third and last post of the thread.', uri(BOB, 't2'), { likes: 9, replies: 1, reposts: 0 }, 28);
const OTHER = view(ALICE, 'a1', 'Alice answering Bob.', ROOT, { likes: 1, replies: 0, reposts: 0 }, 29.5);
const P2_REPLY = view(ALICE, 'a2', 'A reply to the second post.', uri(BOB, 't2'), { likes: 0, replies: 0, reposts: 0 }, 20);

const threadFrom = (asked: string) => {
  const n3 = node(P3);
  const n2 = node(P2, [node(P2_REPLY), n3]);
  const n1 = node(P1, [node(OTHER), n2]);
  if (asked === P2.uri) return node(P2, [node(P2_REPLY), n3], node(P1));
  if (asked === P3.uri) return node(P3, [], node(P2, [], node(P1)));
  return n1;
};

const open = async (page: Page) => {
  const mock = await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const asked = new URL(route.request().url()).searchParams.get('uri') ?? '';
    return route.fulfill(json({ thread: threadFrom(asked) }));
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  return mock.state;
};

const active = (page: Page) => page.locator('[data-active]').first();
const swipeLeft = async (page: Page, y = 300) => {
  const cdp = await page.context().newCDPSession(page);
  const x0 = 320;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - 22 * i, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
};
const swipeRight = async (page: Page, y = 300) => {
  const cdp = await page.context().newCDPSession(page);
  const x0 = 70;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + 22 * i, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
};

test('a thread by one person: dots under the header, swipe moves through its posts with their own counts', async ({ page }) => {
  await open(page);
  const dots = active(page).locator('[data-thread-dots]');
  await expect(dots).toHaveAttribute('aria-label', 'Post 1 of 3 in this thread');
  await expect(dots.locator('[data-thread-dot]')).toHaveCount(1);
  // Design A (owner 2026-12-15): the post on screen is a blue pill with its number; a carousel's is white.
  await expect(dots.locator('[data-thread-dot="on"]')).toHaveText('1');
  await expect(dots.locator('[data-thread-dot="on"]')).toHaveCSS('background-color', 'rgb(59, 130, 246)');
  const box = await dots.boundingBox();
  expect(Math.abs(box!.x + box!.width / 2 - 195)).toBeLessThan(2); // centred

  // Post 2 has two photos: one pill with the thread's dots, then the photos' counter.
  await swipeLeft(page);
  await expect(active(page)).toContainText('Second post of the thread.');
  await expect(active(page)).toContainText('77');
  await expect(active(page).locator('[data-gallery-counter] [data-thread-dots-in-gallery] span span')).toHaveCount(3);
  await expect(active(page).locator('[data-thread-dots-in-gallery] [data-thread-dot="on"]')).toHaveText('2');
  await expect(active(page).locator('[data-gallery-dot="on"]')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(active(page).locator('[data-gallery-counter]')).toHaveAttribute('aria-label', 'Photo 1 of 2');
  // The photos go first, then the next post.
  await swipeLeft(page);
  await expect(active(page).locator('[data-gallery-counter]')).toHaveAttribute('aria-label', 'Photo 2 of 2');
  await swipeLeft(page);
  await expect(active(page)).toContainText('Third and last post of the thread.');
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 3 of 3 in this thread');
  // Past the end: nothing happens.
  await swipeLeft(page);
  await expect(active(page)).toContainText('Third and last post of the thread.');
  // Alice's reply is never part of it.
  await expect(active(page)).not.toContainText('Alice answering Bob.');
  // Back: the previous post opens on its last photo, so going back retraces the way forward.
  await swipeRight(page);
  await expect(active(page)).toContainText('Second post of the thread.');
  await expect(active(page).locator('[data-gallery-counter]')).toHaveAttribute('aria-label', 'Photo 2 of 2');
  await swipeRight(page);
  await expect(active(page).locator('[data-gallery-counter]')).toHaveAttribute('aria-label', 'Photo 1 of 2');
  await expect(active(page)).toContainText('Second post of the thread.');
  // The Home feed didn't move: still the first post.
  expect(await page.locator('div.snap-y').first().evaluate((el) => el.scrollTop)).toBe(0);
});

test("a thread post's comments open at its own level of the thread", async ({ page }) => {
  await open(page);
  await expect(active(page).locator('[data-thread-dots]')).toBeVisible();
  await swipeLeft(page);
  await expect(active(page)).toContainText('Second post of the thread.');
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect(page.locator(`[data-comment="${P2_REPLY.uri}"]`).first()).toBeVisible();
  // The level above (the first post's replies) is kept for ← but not shown.
  await expect(page.locator(`[data-comment="${P2_REPLY.uri}"]`).first()).toBeInViewport();
  await expect(page.locator(`[data-comment="${OTHER.uri}"]`).first()).not.toBeInViewport();
});

test('a post with no replies by its author is not a thread', async ({ page }) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => route.fulfill(json({ thread: node(P1, [node(OTHER)]) })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  await expect(active(page).locator('[data-thread-dots]')).toHaveCount(0);
  await expect(active(page)).not.toHaveAttribute('data-no-tab-swipe');
});

// Owner 2026-12-15: a grid tile says it is a thread at the bottom right (two speech bubbles + how many of the author's posts);
// a carousel keeps its photos' count at the top right.
test('a grid tile of a thread shows two speech bubbles and its number of posts at the bottom right', async ({ page }) => {
  await open(page);
  await page.getByText('bob.mock.test').first().click();
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(700);
  await cardPhoto.click();
  await page.waitForTimeout(900);
  const tile = page.locator(`[data-profile-tile][data-post-uri="${ROOT}"]`).filter({ visible: true }).first();
  await expect(tile).toBeVisible();
  const badge = tile.locator('[data-tile-thread]');
  await expect(badge).toHaveAttribute('data-tile-thread', '3');
  await expect(badge).toHaveText('3');
  const t = (await tile.boundingBox())!, b = (await badge.boundingBox())!;
  expect(t.x + t.width - (b.x + b.width)).toBeLessThan(10);
  expect(t.y + t.height - (b.y + b.height)).toBeLessThan(10);
});

// Owner 2026-12-15 (option "B"): moving through a thread, only the post's middle slides with the finger; the pill,
// the buttons and the description stay put (the pill is never drawn again: same element) and just change.
test('a thread slides only its middle; the pill and the buttons stay put', async ({ page }) => {
  await open(page);
  const pill = active(page).locator('[data-thread-dots]');
  await expect(pill).toHaveAttribute('aria-label', 'Post 1 of 3 in this thread');
  await pill.evaluate((el) => { (window as any).__pill = el; });
  const buttons = page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first();
  const buttonsAt = await buttons.boundingBox();
  const pillAt = await pill.boundingBox();

  const cdp = await page.context().newCDPSession(page);
  const y = 300;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y }] });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 320 - 20 * i, y }] });
  await page.waitForTimeout(100);
  // Mid-swipe: the middle follows the finger and the next post shows beside it; nothing else moved.
  const slid = await active(page).locator('[data-thread-slide]').boundingBox();
  expect(slid!.x).toBeLessThan(-100);
  const peek = await active(page).locator('[data-thread-peek="1"]').boundingBox();
  expect(peek!.x).toBeLessThan(390);
  // A photo wider than the screen pans inside it: the slide clips it, so the rest of it never shows beside (owner 2026-12-16).
  await expect(active(page).locator('[data-thread-slide]')).toHaveCSS('overflow', 'hidden');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  expect(await buttons.boundingBox()).toEqual(buttonsAt);
  expect(await pill.boundingBox()).toEqual(pillAt);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);

  await expect(active(page)).toContainText('Second post of the thread.');
  const samePill = await active(page).locator('[data-gallery-counter]').evaluate((el) => el === (window as any).__pill);
  expect(samePill).toBe(true);
  expect(await active(page).locator('[data-gallery-counter]').boundingBox().then((b) => Math.abs(b!.y - pillAt!.y))).toBeLessThan(1);
  expect(await buttons.boundingBox()).toEqual(buttonsAt);
  expect((await active(page).locator('[data-thread-slide]').boundingBox())!.x).toBe(0);
});

// Owner 2026-12-16: dragging a video's time bar in a thread moved to the next post too.
test("dragging a thread video's time bar moves the time, not the thread", async ({ page }) => {
  await mockBluesky(page);
  const video = { $type: 'app.bsky.embed.video#view', cid: CID, playlist: 'https://video.mock.test/v.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 9, height: 16 } };
  const V1 = view(BOB, 'portrait', 'A thread that starts with a video.', null, { likes: 3, replies: 1, reposts: 0 }, 30, video);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: V1 }] })));
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => route.fulfill(json({ thread: node(V1, [node(P2, [node(P3)])]) })));
  await page.goto('/');
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 1 of 3 in this thread');
  await page.waitForTimeout(800);
  const bar = await active(page).locator('.progress-bar-container').boundingBox();
  const y = bar!.y + bar!.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 320 - 25 * i, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(600);
  await expect(active(page)).toContainText('A thread that starts with a video.');
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 1 of 3 in this thread');
  // An ordinary swipe still moves through the thread.
  await swipeLeft(page);
  await expect(active(page)).toContainText('Second post of the thread.');
});

// Owner 2026-12-16: in a thread whose two posts embed the same video, the second post's player never got the
// source (the URL hadn't changed), nor the first one's again; full screen flickered. At rest a thread's middle has no transform (a video inside a transformed layer
// stopped drawing on Android); each video plays when its post is shown, there and back.
test('a thread of videos: each one plays when shown, there and back; at rest nothing is transformed', async ({ page }) => {
  await mockBluesky(page);
  // A tiny HLS stream (VP9 in fMP4, the test browser has no H.264), on Bluesky's video host so the page may load it.
  const HLS = new URL('./fixtures/hls/', import.meta.url).pathname;
  await page.route(/video\.bsky\.app/, (route) => {
    const file = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({ status: 200, headers: CORS, contentType: file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp4', body: readFileSync(HLS + file) });
  });
  const hls = (id: string) => ({ $type: 'app.bsky.embed.video#view', cid: CID, playlist: `https://video.bsky.app/watch/${id}/playlist.m3u8`, thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 9, height: 16 } });
  const V1 = view(BOB, 'portrait', 'First video of the thread.', null, { likes: 3, replies: 1, reposts: 0 }, 30, hls('a'));
  // The same video in both posts, as in the owner's thread (both embed one blob): the new post's player still loads it.
  const V2 = view(BOB, 'v2', 'Second video of the thread.', ROOT, { likes: 1, replies: 0, reposts: 0 }, 29, hls('a'));
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: V1 }] })));
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => route.fulfill(json({ thread: node(V1, [node(V2)]) })));
  await page.goto('/');
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 1 of 2 in this thread');
  const video = () => active(page).locator('[data-thread-slide] video');
  const plays = async () => {
    await expect.poll(() => video().evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0.3), { timeout: 8000 }).toBe(true);
    await expect(active(page).locator('[data-thread-slide]')).toHaveCSS('transform', 'none');
  };
  await plays();
  await swipeLeft(page);
  await expect(active(page)).toContainText('Second video of the thread.');
  await plays();
  await swipeRight(page);
  await expect(active(page)).toContainText('First video of the thread.');
  await plays();
});

// Owner 2026-12-16: photos in a carousel pan slowly like a single photo, each clipped to its own slot.
test('carousel photos wider than the post pan like a single photo: only the one on screen, clipped to its slot', async ({ page }) => {
  await open(page);
  await swipeLeft(page); // the thread's second post: two photos
  await page.waitForTimeout(500);
  const look = () => active(page).evaluate((root) => [...root.querySelectorAll('[data-gallery-slot]')].map((slot) => {
    const img = slot.querySelector('img')!;
    return { clip: getComputedStyle(slot).overflow, pans: img.classList.contains('photo-pan'), state: getComputedStyle(img).animationPlayState, x: new DOMMatrix(getComputedStyle(img).transform).m41 };
  }));
  const a = await look();
  expect(a.map((s) => [s.clip, s.pans, s.state])).toEqual([['hidden', true, 'running'], ['hidden', true, 'paused']]);
  await page.waitForTimeout(600);
  const b = await look();
  expect(b[0].x).not.toBe(a[0].x); // it moves
  expect(b[1].x).toBe(a[1].x);     // the next one waits
});

// 2026-12-30: behind a drawer the photo waits where it is (its glass was blurred again on every frame) and then goes on.
test('a photo stops panning under a drawer and goes on from there when it closes', async ({ page }) => {
  await open(page);
  await swipeLeft(page);
  await page.waitForTimeout(500);
  const at = () => active(page).locator('[data-thread-slide] .photo-pan').first().evaluate((img) => new DOMMatrix(getComputedStyle(img).transform).m41);
  const a = await at();
  await expect.poll(at).not.toBe(a);
  await active(page).getByRole('button', { name: 'More options' }).click();
  await expect(page.locator('[data-drawer-open]')).toHaveCount(1);
  const held = await at();
  await page.waitForTimeout(600);
  expect(await at()).toBe(held);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-drawer-open]')).toHaveCount(0);
  await expect.poll(at).not.toBe(held);
  expect(Math.abs(await at() - held)).toBeLessThan(40);
});

// Owner 2026-12-16: a thread's photos pan like a carousel's — each its own pan; the next one comes in at the point it
// carries on from (it used to show centred and jump once settled), and going back resumes where it was left.
test("a thread's photos each keep their own pan: no jump when a post settles, and back carries on", async ({ page }) => {
  const Q2 = view(BOB, 't2', 'Second post of the thread.', ROOT, { likes: 77, replies: 5, reposts: 4 }, 29, images('t2a'));
  const Q3 = view(BOB, 't3', 'Third and last post of the thread.', uri(BOB, 't2'), { likes: 9, replies: 1, reposts: 0 }, 28, images('t3a'));
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const asked = new URL(route.request().url()).searchParams.get('uri') ?? '';
    const thread = asked === Q2.uri ? node(Q2, [node(Q3)], node(P1)) : asked === Q3.uri ? node(Q3, [], node(Q2, [], node(P1))) : node(P1, [node(Q2, [node(Q3)])]);
    return route.fulfill(json({ thread }));
  });
  await page.goto('/');
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 1 of 3 in this thread');
  await page.waitForLoadState('networkidle');
  // How far each photo has panned: its left edge inside its box (the post's middle, or the neighbour beside it).
  const offset = (sel: string) => active(page).locator(sel).evaluate((img) => Math.round(img.getBoundingClientRect().left - img.closest('[data-thread-slide],[data-thread-peek]')!.getBoundingClientRect().left));
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (dir: 1 | -1) => {
    const x0 = dir === 1 ? 320 : 70, y = 300;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - dir * 22 * i, y }] });
    const incoming = await offset(`[data-thread-peek="${dir}"] img`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(340);
    return { incoming, settled: await offset('[data-thread-slide] img') };
  };
  await page.waitForTimeout(1500);
  const first = await swipe(1);
  expect(Math.abs(first.settled - first.incoming)).toBeLessThanOrEqual(3);
  await page.waitForTimeout(1500);
  const left = await offset('[data-thread-slide] img');
  await swipe(1);
  const back = await swipe(-1);
  // Post 2 waits where it was left: a little further on (it kept moving until the slide ended, ~20 px a second),
  // not back at its start.
  expect(Math.abs(back.settled - back.incoming)).toBeLessThanOrEqual(3);
  expect(back.incoming).toBeLessThanOrEqual(left + 1);
  expect(back.incoming).toBeGreaterThanOrEqual(left - 20);
  expect(left).toBeLessThan(-15);
});

// Owner 2026-12-17: moving through a thread, a photo post "blinked" as it settled — drawn hidden for a frame and
// faded in again, although its picture was already loaded beside it while sliding.
test("a thread's photo post never blinks when it settles, after a text post", async ({ page }) => {
  const T2 = view(BOB, 't2', 'Only words in the second post.', ROOT, { likes: 77, replies: 5, reposts: 4 }, 29);
  const T3 = view(BOB, 't3', 'Third and last post of the thread.', uri(BOB, 't2'), { likes: 9, replies: 1, reposts: 0 }, 28, images('t3a'));
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const asked = new URL(route.request().url()).searchParams.get('uri') ?? '';
    const thread = asked === T2.uri ? node(T2, [node(T3)], node(P1)) : asked === T3.uri ? node(T3, [], node(T2, [], node(P1))) : node(P1, [node(T2, [node(T3)])]);
    return route.fulfill(json({ thread }));
  });
  await page.goto('/');
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 1 of 3 in this thread');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  await swipeLeft(page);
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 2 of 3 in this thread');
  await page.waitForTimeout(600);
  // Every frame from now on: how visible the middle's photo is.
  await page.evaluate(() => {
    const seen: number[] = [];
    (window as any).__photoOpacity = seen;
    const look = () => {
      const img = document.querySelector('[data-active] [data-thread-slide] img');
      if (img) seen.push(parseFloat(getComputedStyle(img).opacity));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await swipeLeft(page);
  await expect(active(page).locator('[data-thread-dots]')).toHaveAttribute('aria-label', 'Post 3 of 3 in this thread');
  await page.waitForTimeout(500);
  const seen: number[] = await page.evaluate(() => (window as any).__photoOpacity);
  expect(seen.length).toBeGreaterThan(5);
  expect(Math.min(...seen)).toBe(1);
});

// Owner 2026-12-29: in full screen, sliding to the next photo showed it out of full screen, moved to one side, and
// played the way in again. Each photo now has its own box and light and comes in as it stays.
for (const kind of ['thread', 'carousel'] as const) test(`full screen: the next photo of a ${kind} comes in already in full screen, and stays put`, async ({ page }) => {
  await mockBluesky(page);
  const shapes: Record<string, [number, number]> = { f1: [900, 1600], f2: [1600, 900], f3: [1000, 1000] };
  await page.route(/img\.mock\.test\/f\d\.svg/, (route) => {
    const [w, h] = shapes[route.request().url().match(/(f\d)\.svg/)![1]];
    return route.fulfill({ headers: CORS, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#3a6"/></svg>` });
  });
  const photos = (...ids: string[]) => ({ $type: 'app.bsky.embed.images#view', images: ids.map((id) => ({ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}.svg`, alt: '', aspectRatio: { width: shapes[id][0], height: shapes[id][1] } })) });
  const thread = kind === 'thread';
  const A = view(BOB, 'portrait', 'First of all.', null, { likes: 1, replies: thread ? 1 : 0, reposts: 0 }, 30, thread ? photos('f1') : photos('f1', 'f2', 'f3'));
  const B = view(BOB, 't2', 'Then this.', ROOT, { likes: 1, replies: 0, reposts: 0 }, 29, photos('f2'));
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: A }] })));
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => route.fulfill(json({ thread: node(A, thread ? [node(B)] : []) })));
  await page.goto('/');
  await expect(active(page).locator(thread ? '[data-thread-dots]' : '[data-gallery-counter]')).toBeVisible();
  await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page);
  const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 400 }] });
  await finger('touchStart', 150);
  await page.waitForTimeout(3300); // held 3 s: locked
  await finger('touchEnd');
  // Every frame: where the wide photo and its light are, measured from each other and from their own place.
  await page.evaluate(() => {
    const frames: number[][] = [];
    (window as any).__frames = frames;
    const look = () => {
      const img = [...document.querySelectorAll<HTMLImageElement>('[data-active] img[src*="f2.svg"]')].find((el) => el.getBoundingClientRect().right > 1 && el.getBoundingClientRect().left < innerWidth - 1);
      const light = img?.closest('[data-gallery-slot], [data-thread-slide], [data-thread-peek]')?.querySelector('[data-aura="border"]');
      if (img && light) { const p = img.getBoundingClientRect(), l = light.getBoundingClientRect(); frames.push([p.left - l.left, p.top - l.top, p.width - l.width, p.height - l.height, p.width]); }
      requestAnimationFrame(look);
    };
    look();
  });
  await finger('touchStart', 330);
  for (const x of [300, 260, 210, 150, 110]) { await finger('touchMove', x); await page.waitForTimeout(30); }
  await finger('touchEnd');
  await page.waitForTimeout(900);
  const frames: number[][] = await page.evaluate(() => (window as any).__frames);
  expect(frames.length).toBeGreaterThan(5);
  for (const [x, y, w, h, width] of frames) {
    for (const off of [x, y, w, h]) expect(Math.abs(off)).toBeLessThan(1.5);
    expect(Math.abs(width - frames[0][4])).toBeLessThan(1);
  }
  // And it ends in the middle of the screen, whole.
  const box = (await active(page).locator('[data-thread-slide] img[src*="f2.svg"]').boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(1);
  expect(Math.abs(box.width / box.height - 1600 / 900)).toBeLessThan(0.02);
});

// Owner 2026-12-29: a long thread's pill went out of the screen and over the buttons. It keeps its place; it shows only the dots around the post.
const tenPictures = { $type: 'app.bsky.embed.gallery#view', items: Array.from({ length: 10 }, () => ({ $type: 'app.bsky.embed.gallery#viewImage', thumbnail: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } })) };
test("a long thread's pill never touches the buttons or leaves the screen", async ({ page }) => {
  await mockBluesky(page);
  const count = 40;
  const posts = [P1, ...Array.from({ length: count - 1 }, (_, i) => view(BOB, `long${i + 2}`, `Post ${i + 2}.`, i ? uri(BOB, `long${i + 1}`) : ROOT, { likes: 0, replies: 1, reposts: 0 }, 29 - i / 2, i === 0 ? tenPictures : undefined))];
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const at = Math.max(0, posts.findIndex((p) => p.uri === new URL(route.request().url()).searchParams.get('uri')));
    const deep = posts.slice(at, at + 31);
    return route.fulfill(json({ thread: deep.slice(0, -1).reduceRight((below, p) => node(p, [below]), node(deep.at(-1))) }));
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const pill = active(page).locator('[data-thread-dots], [data-gallery-counter]').first();
  await expect(pill).toBeVisible();
  const check = async () => {
    const box = (await pill.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(58);
    expect(box.x + box.width).toBeLessThanOrEqual(302);
    expect(Math.abs(box.x + box.width / 2 - 180)).toBeLessThan(1);
    return box.y;
  };
  const y = await check();
  await expect(pill.locator('[data-dot="more"]')).toHaveCount(1);
  // The second one has ten photos too: both rows, in the same room.
  await swipeLeft(page);
  await expect(pill).toHaveAttribute('aria-label', 'Photo 1 of 10');
  await expect(pill.locator('[data-thread-dot]')).toHaveText('2');
  expect(await check()).toBe(y);
  // Opened from a profile, the pill is in the header, between its buttons.
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.locator('[data-explore-grid] > *').first().click();
  const inHeader = page.locator('[data-active] :is([data-thread-dots="header"], [data-gallery-counter="header"])').first();
  await expect(inHeader).toBeVisible();
  await page.waitForTimeout(500);
  const box = (await inHeader.boundingBox())!;
  expect(box.x).toBeGreaterThan(102);
  expect(box.x + box.width).toBeLessThan(258);
});
