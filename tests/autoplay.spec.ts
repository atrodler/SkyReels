import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'fs';
import { mockBluesky, mockPost, ALICE } from './mockBluesky';

// Videos play by themselves (owner 2026-12-17): a post opened from a profile, Search, the Library or a notification
// used to open paused, and a video whose first play() was refused stayed on a still frame while the screen said it
// was playing, until paused and played again. The short video is the GIF fixture (tests/fixtures/gif-hls/).

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const DIR = new URL('./fixtures/gif-hls/', import.meta.url).pathname;
const VIDEO = { $type: 'app.bsky.embed.video#view', cid: CID, playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 1, height: 1 } };
const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);

const serveVideo = (page: Page) => page.route(/video\.bsky\.app\/watch\/clip\//, (route) => {
  const file = new URL(route.request().url()).pathname.split('/').pop()!;
  return route.fulfill({ status: 200, headers: CORS, contentType: file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t', body: readFileSync(DIR + file) });
});

/** Its time moves on (it is really playing, not a still frame). */
const plays = async (video: Locator) => {
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0.3), { timeout: 10000 }).toBe(true);
  const t = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).not.toBe(t);
};

test('a video opened from a profile plays at once, even after pausing one in the feed', async ({ page }) => {
  await mockBluesky(page);
  await serveVideo(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: mockPost('home', ALICE, 'Home video.', VIDEO) }] })));
  await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => (route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill(json({ feed: [{ post: mockPost('mine', ALICE, 'My video.', VIDEO) }] }))));
  await page.goto('/');
  const home = page.locator('[data-active] video').first();
  await plays(home);
  // The owner pauses the feed's video…
  await home.click({ force: true });
  await expect.poll(() => home.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await page.waitForTimeout(400);
  // …then opens a video from the profile: it plays, it does not wait for a tap.
  await dock(page, 4).click();
  await page.waitForTimeout(800);
  await page.locator('[data-profile-tab-content] [data-profile-tile]').first().click();
  const opened = page.locator('[data-active] video').filter({ visible: true }).last();
  await expect(opened).toBeAttached();
  await plays(opened);
});

test('a video whose first play() is refused still starts playing', async ({ page }) => {
  // The first starts are refused, as a browser does when a pause() cuts them short.
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    let refused = 0;
    HTMLMediaElement.prototype.play = function () {
      if (refused < 6) { refused++; return Promise.reject(new DOMException('interrupted', 'AbortError')); }
      return play.call(this);
    };
  });
  await mockBluesky(page);
  await serveVideo(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: mockPost('home', ALICE, 'Home video.', VIDEO) }] })));
  await page.goto('/');
  await plays(page.locator('[data-active] video').first());
});

// Owner 2026-12-29: the comments only darken the post, so what floats at its top is out of focus by itself, like the header's buttons.
test("a paused video's Play and Mute are out of focus while a drawer is open over the post", async ({ page }) => {
  await mockBluesky(page);
  await serveVideo(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: mockPost('home', ALICE, 'Home video.', VIDEO) }] })));
  await page.goto('/');
  const video = page.locator('[data-active] video').first();
  await plays(video);
  await video.click({ force: true });
  const buttons = page.locator('[data-active] [data-paused-controls] button');
  await expect(buttons).toHaveCount(2);
  const look = () => buttons.evaluateAll((all) => all.map((el) => `${getComputedStyle(el).filter} ${getComputedStyle(el).opacity}`));
  expect(await look()).toEqual(['none 1', 'none 1']);
  await page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect.poll(look).toEqual(['blur(2px) 0.6', 'blur(2px) 0.6']);
  // Closed with a tap above it: still paused, the buttons are sharp again.
  await page.mouse.click(250, 60);
  await expect.poll(look).toEqual(['none 1', 'none 1']);
});

test("a carousel's dots are out of focus too while the comments are open", async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (let i = 1; i <= 2; i++) { await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i); await page.waitForTimeout(400); }
  const dots = page.locator('[data-active] [data-gallery-counter]').first();
  const look = () => dots.evaluate((el) => `${getComputedStyle(el).filter} ${getComputedStyle(el).opacity}`);
  await expect.poll(look).toBe('none 1');
  await page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect.poll(look).toBe('blur(2px) 0.6');
});

// Owner 2026-12-31: every drawer over a post pauses it, also the ones that forgot to.
test('any drawer or menu over a post pauses it, and closing it plays it again', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const post = page.locator('[data-active]').first();
  const [likes, comments, repost, share] = [1, 2, 3, 4].map((i) => post.locator('button').nth(i));
  await expect(likes).toBeVisible();
  await expect(post).not.toHaveAttribute('data-paused');
  const drawers: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
    ['post menu', () => post.getByRole('button', { name: 'More options' }).click(), () => page.keyboard.press('Escape')],
    ['comments', () => comments.click(), () => page.keyboard.press('Escape')],
    ['repost or quote', () => repost.click(), () => page.getByRole('button', { name: 'Cancel' }).first().click()],
    ['share', () => share.click(), () => page.keyboard.press('Escape')],
    ['the author’s card', () => post.getByRole('button', { name: /followers/ }).click(), () => page.keyboard.press('Escape')],
    ['notifications', () => page.getByRole('button', { name: 'Open notifications' }).first().click(), () => page.keyboard.press('Escape')],
    ['a new post', () => page.locator('div[class*="z-[66]"] button').nth(2).click(), () => page.keyboard.press('Escape')],
  ];
  for (const [name, open, close] of drawers) {
    await open();
    await expect(post, name).toHaveAttribute('data-paused', 'true');
    await page.waitForTimeout(600);
    await expect(post, name).toHaveAttribute('data-paused', 'true');
    await close();
    await expect(post, `${name}, closed`).not.toHaveAttribute('data-paused');
    await page.waitForTimeout(600);
  }
});
