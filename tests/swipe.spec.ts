import { test, expect, type CDPSession, type Locator, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Swiping between posts (hooks/useSwipePager.ts) and the gestures it must not
// break. Uses real touch input: mouse events would not exercise any of this.
//
// Speed matters here, and a busy computer can deliver a quick swipe so late that
// it becomes a slow one. Tests that depend on speed check how fast each swipe
// actually arrived and retry it if it was late (see `quickSwipes`).

type Point = { x: number; y: number };

const mainFeed = (page: Page) => page.locator('div.overflow-y-scroll.snap-y').first();
const dock = (page: Page) => page.locator('div[class*="z-[66]"]').first();
const actions = (page: Page) => page.locator('div[class*="right-[10px]"][class*="w-[44px]"]');

/** Waits until timers stop arriving late, i.e. the app has finished its work. */
const waitUntilResponsive = (page: Page) => page.evaluate(() => new Promise<void>((resolve) => {
  let onTime = 0;
  const started = performance.now();
  const check = () => {
    const sent = performance.now();
    setTimeout(() => {
      const late = performance.now() - sent - 50;
      onTime = late < 15 ? onTime + 1 : 0;
      if (onTime >= 6 || performance.now() - started > 15_000) resolve(); else check();
    }, 50);
  };
  check();
}));

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const log: { type: string; t: number }[] = [];
    (window as any).pointerLog = log;
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      window.addEventListener(type, (e) => log.push({ type, t: e.timeStamp }), true);
    }
  });
  await waitUntilResponsive(page);
  return page.context().newCDPSession(page);
};

const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', point?: Point) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });

const swipe = async (cdp: CDPSession, page: Page, from: Point, to: Point, { steps = 5, pause = 0, hold = 0 } = {}) => {
  await touch(cdp, 'touchStart', from);
  for (let i = 1; i <= steps; i++) {
    if (pause) await page.waitForTimeout(pause);
    await touch(cdp, 'touchMove', { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  }
  if (hold) await page.waitForTimeout(hold);
  await touch(cdp, 'touchEnd');
};

/** A long, slow drag: changes post by distance, so its timing doesn't matter. */
const dragUp = (cdp: CDPSession, page: Page) =>
  swipe(cdp, page, { x: 150, y: 650 }, { x: 150, y: 250 }, { steps: 8, pause: 25, hold: 150 });
const dragDown = (cdp: CDPSession, page: Page) =>
  swipe(cdp, page, { x: 150, y: 250 }, { x: 150, y: 650 }, { steps: 8, pause: 25, hold: 150 });

const position = (feed: Locator) => feed.evaluate((el) => el.scrollTop / el.clientHeight);

/** Waits until the feed stops exactly on a post and scroll-snap is back on. */
const expectSettledOn = async (feed: Locator, index: number) => {
  await expect.poll(() => position(feed)).toBeCloseTo(index, 2);
  await expect.poll(() => feed.evaluate((el) => (el as HTMLElement).style.scrollSnapType)).toBe('');
  await feed.page().waitForTimeout(400);
  expect(await position(feed)).toBeCloseTo(index, 2);
};

/** Short quick swipes (15% of the screen, 24 px per move), retried while they
 *  arrive late. Like the app, only the end of a swipe sets its speed: each move
 *  and the release must come within 50 ms (>= 0.48 px/ms; the app needs 0.3). */
const quickSwipes = async (cdp: CDPSession, page: Page, feed: Locator, count: number, from: Point, to: Point) => {
  const start = Math.round(await position(feed));
  for (let attempt = 1; attempt <= 4; attempt++) {
    await feed.evaluate((el, i) => { el.scrollTop = i * el.clientHeight; }, start);
    await page.waitForTimeout(300);
    await waitUntilResponsive(page);
    await page.evaluate(() => { (window as any).pointerLog.length = 0; });
    for (let i = 0; i < count; i++) await swipe(cdp, page, from, to);
    const log: { type: string; t: number }[] = await page.evaluate(() => (window as any).pointerLog);
    const gestures: { type: string; t: number }[][] = [];
    for (const e of log) {
      if (e.type === 'pointerdown') gestures.push([]);
      gestures.at(-1)?.push(e);
    }
    const onTime = gestures.length === count && gestures.every((g) => {
      const moves = g.filter((e) => e.type === 'pointermove');
      const end = [...moves.slice(-3), g.at(-1)!];
      return g.at(-1)!.type === 'pointerup' && moves.length >= 3
        && end.slice(1).every((e, i) => e.t - end[i].t <= 50);
    });
    if (onTime) return start;
    await page.waitForTimeout(1200);
  }
  throw new Error('This computer is too busy to deliver a quick swipe on time; try again with fewer programs open.');
};

const UP = [{ x: 150, y: 500 }, { x: 150, y: 380 }] as const;
const DOWN = [{ x: 150, y: 380 }, { x: 150, y: 500 }] as const;

test('a short quick swipe moves one post, in both directions', async ({ page }) => {
  const cdp = await openApp(page);
  const feed = mainFeed(page);
  await quickSwipes(cdp, page, feed, 1, ...UP);
  await expectSettledOn(feed, 1);
  await quickSwipes(cdp, page, feed, 1, ...DOWN);
  await expectSettledOn(feed, 0);
});

test('quick swipes in a row add up and never like a post', async ({ page }) => {
  const cdp = await openApp(page);
  const feed = mainFeed(page);
  await quickSwipes(cdp, page, feed, 3, ...UP); // no waiting between them
  await expectSettledOn(feed, 3);
  await expect(page.locator('.animate-heart-beat')).toHaveCount(0);
  await expect(page.getByText('Quoting a photo.').first()).toBeInViewport();
});

test('a long swipe moves only one post', async ({ page }) => {
  const cdp = await openApp(page);
  await swipe(cdp, page, { x: 150, y: 760 }, { x: 150, y: 20 });
  await expectSettledOn(mainFeed(page), 1);
});

test('a slow drag returns if short and moves if long', async ({ page }) => {
  const cdp = await openApp(page);
  await swipe(cdp, page, { x: 150, y: 500 }, { x: 150, y: 400 }, { pause: 40, hold: 200 });
  await expectSettledOn(mainFeed(page), 0);
  await dragUp(cdp, page);
  await expectSettledOn(mainFeed(page), 1);
  await dragDown(cdp, page);
  await expectSettledOn(mainFeed(page), 0);
});

test('reversing a swipe before releasing stays on the post', async ({ page }) => {
  const cdp = await openApp(page);
  await touch(cdp, 'touchStart', { x: 150, y: 600 });
  for (const y of [550, 450, 350]) await touch(cdp, 'touchMove', { x: 150, y });
  await page.waitForTimeout(120);
  for (const y of [400, 480, 560]) await touch(cdp, 'touchMove', { x: 150, y });
  await touch(cdp, 'touchEnd');
  await expectSettledOn(mainFeed(page), 0);
});

test('the last post does not scroll past the end', async ({ page }) => {
  const cdp = await openApp(page);
  for (let i = 0; i < 3; i++) await dragUp(cdp, page);
  await expectSettledOn(mainFeed(page), 3);
  await dragUp(cdp, page);
  await expectSettledOn(mainFeed(page), 3);
});

// Full screen (focus mode) needs a STILL long press: moving the finger, slowly or
// in any direction, belongs to another gesture.
const focusOn = async (page: Page) => (await dock(page).getAttribute('data-hidden')) !== null;

for (const [name, moves] of [
  // Starts slowly, as when pulling down to refresh: 6 px every 60 ms.
  ['pulling down slowly', [206, 212, 218, 224, 230, 236, 242, 260, 300, 340].map((y) => ({ x: 150, y }))],
  ['moving sideways slowly', [156, 162, 168, 174, 180, 186, 192, 210, 240].map((x) => ({ x, y: 400 }))],
] as const) {
  test(`${name} does not turn on full screen`, async ({ page }) => {
    const cdp = await openApp(page);
    const start = name.startsWith('pulling') ? { x: 150, y: 200 } : { x: 150, y: 400 };
    await touch(cdp, 'touchStart', start);
    for (const point of moves) {
      await page.waitForTimeout(60);
      await touch(cdp, 'touchMove', point);
      expect(await focusOn(page)).toBe(false);
    }
    await page.waitForTimeout(800); // still touching, now well past the 400 ms hold
    expect(await focusOn(page)).toBe(false);
    await touch(cdp, 'touchEnd');
    await page.waitForTimeout(500);
    expect(await focusOn(page)).toBe(false);
  });
}

test('moving after full screen turned on leaves it and continues the gesture', async ({ page }) => {
  const cdp = await openApp(page);
  await touch(cdp, 'touchStart', { x: 150, y: 200 });
  await expect.poll(() => focusOn(page)).toBe(true); // a pause, then...
  for (const y of [230, 270, 320, 380]) await touch(cdp, 'touchMove', { x: 150, y }); // ...pull
  await expect.poll(() => focusOn(page)).toBe(false);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(500);
  expect(await focusOn(page)).toBe(false);
  await expectSettledOn(mainFeed(page), 0);
});

test('a long press still works when the finger trembles a little', async ({ page }) => {
  const cdp = await openApp(page);
  await touch(cdp, 'touchStart', { x: 150, y: 400 });
  for (const [x, y] of [[153, 402], [148, 397], [152, 404]]) {
    await page.waitForTimeout(40);
    await touch(cdp, 'touchMove', { x, y });
  }
  await expect.poll(() => focusOn(page)).toBe(true);
  await touch(cdp, 'touchEnd');
  await expect.poll(() => focusOn(page)).toBe(false);
  await expectSettledOn(mainFeed(page), 0);
});

test('a slow swipe does not turn on focus mode, but holding does', async ({ page }) => {
  const cdp = await openApp(page);

  await touch(cdp, 'touchStart', { x: 150, y: 500 });
  for (const y of [485, 470, 455]) await touch(cdp, 'touchMove', { x: 150, y });
  await page.waitForTimeout(1200); // well past the 400 ms hold
  expect(await focusOn(page)).toBe(false);
  await touch(cdp, 'touchEnd');
  await expectSettledOn(mainFeed(page), 0);

  await touch(cdp, 'touchStart', { x: 150, y: 400 });
  await expect.poll(() => focusOn(page)).toBe(true);
  await touch(cdp, 'touchEnd');
  await expect.poll(() => focusOn(page)).toBe(false);
});

test('a double tap still likes the post', async ({ page }) => {
  const cdp = await openApp(page);
  for (let i = 0; i < 2; i++) {
    await touch(cdp, 'touchStart', { x: 150, y: 350 });
    await touch(cdp, 'touchEnd');
  }
  await expect(page.locator('.animate-heart-beat').first()).toBeAttached();
  expect(await position(mainFeed(page))).toBe(0);
});

test('buttons work when tapped, but not when a swipe starts on them', async ({ page }) => {
  const cdp = await openApp(page);
  const box = (await actions(page).first().locator('button').nth(2).boundingBox())!;
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  await swipe(cdp, page, center, { x: center.x, y: center.y - 350 }, { steps: 8, pause: 25 });
  await expectSettledOn(mainFeed(page), 1);
  await expect(page.getByText('First mock reply.')).toHaveCount(0);

  await dragDown(cdp, page);
  await expectSettledOn(mainFeed(page), 0);
  await touch(cdp, 'touchStart', center);
  await touch(cdp, 'touchEnd');
  await expect(page.getByText('First mock reply.').first()).toBeInViewport();
});

test('galleries: sideways changes the image, a diagonal swipe changes the post', async ({ page }) => {
  const cdp = await openApp(page);
  for (let i = 0; i < 2; i++) await dragUp(cdp, page);
  await expectSettledOn(mainFeed(page), 2);
  await swipe(cdp, page, { x: 260, y: 350 }, { x: 120, y: 350 });
  await expect(page.getByLabel('Photo 2 of 3')).toBeVisible();
  await expectSettledOn(mainFeed(page), 2);

  // 120 px sideways would be enough to change the image, but it is more vertical.
  await swipe(cdp, page, { x: 280, y: 650 }, { x: 160, y: 300 }, { steps: 8, pause: 25 });
  await expectSettledOn(mainFeed(page), 3);
  await expect(page.getByLabel('Photo 3 of 3')).toHaveCount(0);
});

test('pulling down on the first post still refreshes', async ({ page }) => {
  const cdp = await openApp(page);
  const refreshed = page.waitForRequest((r) => r.url().includes('getFeed?') && r.method() === 'GET', { timeout: 10_000 });
  await swipe(cdp, page, { x: 150, y: 200 }, { x: 150, y: 500 }, { steps: 8, pause: 30, hold: 100 });
  await refreshed;
  await expectSettledOn(mainFeed(page), 0);
  // Settled back: no offset left (the pull moves it through a CSS variable).
  await expect.poll(() => mainFeed(page).evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(1, 0, 0, 1, 0, 0)');
});

test('a second finger ends the swipe cleanly', async ({ page }) => {
  const cdp = await openApp(page);
  await touch(cdp, 'touchStart', { x: 150, y: 500 });
  for (const y of [470, 440]) await touch(cdp, 'touchMove', { x: 150, y });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 440, id: 0 }, { x: 250, y: 300, id: 1 }] });
  await touch(cdp, 'touchEnd');
  await expectSettledOn(mainFeed(page), 0);
  await dragUp(cdp, page);
  await expectSettledOn(mainFeed(page), 1);
});

for (const [name, open] of [
  ['search', async (page: Page) => {
    await page.locator('div[class*="z-[66]"] button').nth(1).click();
    await page.getByLabel('A portrait photo').first().click();
  }],
  ['profile', async (page: Page) => {
    await page.locator('div[class*="z-[66]"] button').nth(4).click();
    await page.waitForTimeout(1000);
    await page.locator('div.grid.grid-cols-3 > div').filter({ visible: true }).first().click();
  }],
] as const) {
  test(`the ${name} feed uses the same swipe`, async ({ page }) => {
    const cdp = await openApp(page);
    await open(page);
    const feed = page.locator('div.animate-slide-up div.overflow-y-scroll.snap-y');
    await expect(feed).toBeInViewport();
    await page.waitForTimeout(1000);
    const start = Math.round(await position(feed));
    await dragUp(cdp, page);
    await expectSettledOn(feed, start + 1);
    await quickSwipes(cdp, page, feed, 1, ...UP);
    await expectSettledOn(feed, start + 2);
    await dragDown(cdp, page);
    await expectSettledOn(feed, start + 1);
  });
}

test('a two-finger tap neither likes the post nor turns on full screen', async ({ page }) => {
  await openApp(page);
  const likes: string[] = [];
  page.on('request', (r) => { if (r.url().includes('createRecord') && (r.postData() ?? '').includes('feed.like')) likes.push(r.url()); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 400, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 400, id: 1 }, { x: 250, y: 420, id: 2 }] });
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(1500);
  expect(likes).toEqual([]);
  expect(await focusOn(page)).toBe(false);
});

// A tap on a video shows the pause icon at once and pauses once a second tap can
// no longer come; a double tap likes and never cuts the video (owner 2026-12-06).
const openVideo = async (page: Page) => {
  await mockBluesky(page);
  const BOB = { $type: 'app.bsky.actor.defs#profileViewBasic', did: 'did:plc:testuser2', handle: 'bob.mock.test', displayName: 'Bob Mock', avatar: 'https://img.mock.test/avatar-2.svg', viewer: {}, labels: [] };
  const cid = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
  const video = {
    $type: 'app.bsky.feed.defs#postView', uri: `at://${BOB.did}/app.bsky.feed.post/video`, cid, author: BOB,
    record: { $type: 'app.bsky.feed.post', text: 'A short video post.', createdAt: '2026-01-15T11:30:00.000Z' },
    embed: { $type: 'app.bsky.embed.video#view', cid, playlist: 'https://video.mock.test/v.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 9, height: 16 } },
    replyCount: 0, repostCount: 0, likeCount: 0, quoteCount: 0, indexedAt: '2026-01-15T11:30:00.000Z', viewer: {}, labels: [],
  };
  await page.route(/app\.bsky\.feed\.get(Timeline|Feed)\b/, (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' },
    body: JSON.stringify({ feed: [{ post: video }] }),
  }));
  await page.goto('/');
  await expect(page.getByText('A short video post.').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  return page.context().newCDPSession(page);
};
const pausedSamples = (page: Page, ms: number) => page.evaluate((ms) => new Promise<boolean[]>((done) => {
  const samples: boolean[] = [];
  const start = performance.now();
  const tick = () => {
    samples.push(!!document.querySelector('[data-active][data-paused]'));
    if (performance.now() - start < ms) requestAnimationFrame(tick); else done(samples);
  };
  tick();
}), ms);

test('a tap on a video shows the pause icon at once, then pauses', async ({ page }) => {
  const cdp = await openVideo(page);
  const post = page.locator('[data-active]');
  await expect(post).not.toHaveAttribute('data-paused');
  await touch(cdp, 'touchStart', { x: 150, y: 350 });
  await touch(cdp, 'touchEnd');
  await expect(post.getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 200 });
  await expect(post).toHaveAttribute('data-paused', 'true');
});

test('a double tap on a video likes it without pausing it, not even for a moment', async ({ page }) => {
  const cdp = await openVideo(page);
  const samples = pausedSamples(page, 900);
  for (let i = 0; i < 2; i++) {
    await touch(cdp, 'touchStart', { x: 150, y: 350 });
    await touch(cdp, 'touchEnd');
  }
  await expect(page.locator('.animate-heart-beat').first()).toBeAttached();
  expect((await samples).some(Boolean)).toBe(false);
  await expect(page.locator('[data-active]').getByRole('button', { name: 'Play' })).toHaveCount(0);
});

test('videos start muted; turning the volume up turns the sound on (Android app event, or a volume key)', async ({ page }) => {
  await openApp(page);
  const root = page.locator('[data-sound]');
  await expect(root).toHaveAttribute('data-sound', 'off');
  await page.evaluate(() => window.dispatchEvent(new Event('skyreelsvolumeup')));
  await expect(root).toHaveAttribute('data-sound', 'on');
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect(root).toHaveAttribute('data-sound', 'off');
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'AudioVolumeUp' })));
  await expect(root).toHaveAttribute('data-sound', 'on');
});

// Owner 2026-12-15 (design K2 / K2b, docs/history/design/round-12-15/carousel.png): an open carousel says so at the top,
// centred: under the header in Home, inside the header bar in a profile's / search's viewer; no dots by the caption.
test('a carousel shows a centred pill of dots under Home\'s header, the active one with its number', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (let i = 1; i <= 2; i++) { await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i); await page.waitForTimeout(400); }
  const pill = page.locator('[data-gallery-counter="under-header"]').filter({ visible: true }).first();
  await expect(pill).toBeInViewport();
  // Design D1 (owner 2026-12-15): only dots, no icon or "1 / 3"; the active dot carries its number.
  await expect(pill).toHaveAttribute('aria-label', 'Photo 1 of 3');
  await expect(pill).toHaveText('1');
  await expect(pill.locator('[data-gallery-dot="on"]')).toHaveText('1');
  await expect(pill.locator('svg')).toHaveCount(0);
  await expect(pill.locator('span.rounded-full')).toHaveCount(3);
  const box = (await pill.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(2);
  const header = (await page.getByRole('button', { name: /notifications/i }).first().boundingBox())!;
  expect(box.y).toBeGreaterThan(header.y + header.height);
});

// Owner 2026-12-15: in full screen a carousel's photos were cut. The box took the first photo's shape for every
// photo; now it takes the shape of the photo on screen, so each one shows whole.
test('full screen: a carousel box takes the shape of the photo on screen', async ({ page }) => {
  await mockBluesky(page);
  // The gallery's photos with their real shapes (the fake server's pictures are all square).
  const shapes: Record<string, [number, number]> = { g1: [1000, 1000], g2: [900, 1600], g3: [1600, 900] };
  await page.route(/img\.mock\.test\/g[123]\.svg/, (route) => {
    const [w, h] = shapes[route.request().url().match(/(g[123])\.svg/)![1]];
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#3a6"/></svg>` });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  const cdp = await page.context().newCDPSession(page);
  await mainFeed(page).evaluate((el) => el.scrollTo({ top: 2 * el.clientHeight }));
  await expect(page.getByText('A gallery with three images.').first()).toBeInViewport();
  await page.waitForTimeout(800);
  // Next photo (the tall one), then full screen.
  await touch(cdp, 'touchStart', { x: 300, y: 400 });
  for (const x of [260, 200, 140, 80]) { await page.waitForTimeout(16); await touch(cdp, 'touchMove', { x, y: 400 }); }
  await touch(cdp, 'touchEnd');
  await expect(page.locator('[data-active] [data-gallery-dot="on"]')).toHaveText('2');
  await touch(cdp, 'touchStart', { x: 150, y: 400 });
  await expect.poll(() => focusOn(page)).toBe(true);
  await page.waitForTimeout(900);
  // Each photo has its own box and light since 2026-12-29.
  const shapeOfBox = () => page.locator('[data-active] [data-gallery-slot]').nth(1).locator('[data-aura="border"]').evaluate((el) => {
    const box = el.getBoundingClientRect();
    return box.width / box.height;
  });
  expect(await shapeOfBox()).toBeCloseTo(900 / 1600, 1);
  await touch(cdp, 'touchEnd');
});

// Owner 2026-12-29 (Android app): the photo flickered. Nothing may be bigger than the screen needs, nor be blurred or change size.
test('full screen: a photo is only scaled, and its light is small and never blurred', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1500);
  const post = page.locator('[data-active]').first();
  const size = () => post.locator('[data-photo-frame]').evaluate((el) => { const box = (el as HTMLElement).offsetParent as HTMLElement; return [box.offsetWidth, box.offsetHeight, (el as HTMLElement).offsetWidth]; });
  const before = await size();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 300 }] });
  await expect(post.locator('[data-aura="border"]')).toHaveCSS('opacity', '1');
  expect(await size()).toEqual(before);
  const light = await post.locator('[data-aura]').evaluateAll((els) => els.flatMap((el) => [el, ...el.querySelectorAll('*')]).map((el) => ({ w: (el as HTMLElement).offsetWidth || el.clientWidth, blur: getComputedStyle(el).filter })));
  const diagonal = Math.hypot(page.viewportSize()!.width, page.viewportSize()!.height);
  for (const { w, blur } of light) { expect(w).toBeLessThanOrEqual(diagonal); expect(blur).toBe('none'); }
  // The scaled photo is exactly the light's box.
  const [photo, box] = await Promise.all([post.locator('[data-photo-frame]').boundingBox(), post.locator('[data-aura="border"]').boundingBox()]);
  expect(Math.abs(photo!.width - box!.width)).toBeLessThan(1.5);
  expect(Math.abs(photo!.height - box!.height)).toBeLessThan(1.5);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});
