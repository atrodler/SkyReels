import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'fs';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// GIFs uploaded to Bluesky are short videos that should play over and over (owner 2026-12-16). Some stopped after
// one round, frozen near their end: their list says they last a little longer than their last frame shows (here
// 2.7 s, frames up to ~2.3 s: video only, 10 frames a second, frames stored out of order — like a real Bluesky GIF),
// so the player waits there for ever and `loop` never starts it again. `utils/endStall.ts` takes that as the end.
// `tests/fixtures/gif-hls/` was made with ffmpeg (testsrc, libx264 with B-frames, no sound).

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const GIF_DIR = new URL('./fixtures/gif-hls/', import.meta.url).pathname;
const GIF = { $type: 'app.bsky.embed.video#view', cid: CID, playlist: 'https://video.bsky.app/watch/gif/playlist.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 1, height: 1 }, presentation: 'gif' };

const serveGif = (page: Page) => page.route(/video\.bsky\.app\/watch\/gif\//, (route) => {
  const file = new URL(route.request().url()).pathname.split('/').pop()!;
  return route.fulfill({ status: 200, headers: CORS, contentType: file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t', body: readFileSync(GIF_DIR + file) });
});

/** Plays past its end and starts again (its time goes back to the start), more than once. */
const loops = async (video: Locator) => {
  let rounds = 0, last = 0;
  for (let i = 0; i < 40 && rounds < 2; i++) {
    await video.page().waitForTimeout(250);
    const t = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
    if (t + 1 < last) rounds++;
    last = t;
  }
  expect(rounds).toBeGreaterThanOrEqual(2);
};

test('a GIF in the full post view plays over and over', async ({ page }) => {
  await mockBluesky(page);
  await serveGif(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: mockPost('g', ALICE, 'A gif.', GIF) }] })));
  await page.goto('/');
  const video = page.locator('[data-active] video').first();
  await expect(video).toBeAttached();
  await loops(video);
});

test('a GIF in a reply, opened from the comments, plays over and over', async ({ page }) => {
  await mockBluesky(page);
  await serveGif(page);
  const root = `at://${BOB.did}/app.bsky.feed.post/portrait`;
  const replyPost = { ...mockPost('gifreply', ALICE, 'me', GIF), replyCount: 0, record: { $type: 'app.bsky.feed.post', text: 'me', createdAt: new Date().toISOString(), reply: { root: { uri: root, cid: CID }, parent: { uri: root, cid: CID } } } };
  const rootPost = { ...mockPost('portrait', BOB, 'A portrait photo.'), replyCount: 1 };
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => route.fulfill(json({ thread: { $type: 'app.bsky.feed.defs#threadViewPost', post: rootPost, replies: [{ $type: 'app.bsky.feed.defs#threadViewPost', post: replyPost, replies: [] }] } })));
  await page.goto('/');
  const actions = page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first();
  await expect(actions).toBeVisible();
  await page.waitForLoadState('networkidle');
  await actions.locator('button').nth(2).click();
  // This browser, like Chrome for Android, says it "maybe" plays HLS itself; the viewer still uses hls.js (a blob:
  // source), as the full view does — the browser's own player often stayed on the first frame (owner 2026-12-17).
  await page.getByRole('button', { name: 'Play video' }).first().click();
  const video = page.locator('video[controls]').first();
  await expect(video).toBeAttached();
  expect(await video.evaluate((v: HTMLVideoElement) => v.canPlayType('application/vnd.apple.mpegurl'))).not.toBe('');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentSrc)).toMatch(/^blob:/);
  await loops(video);
});
