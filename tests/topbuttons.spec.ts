import { test, expect, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import { mockBluesky, mockPost, ALICE } from './mockBluesky';

// Owner 2026-12-31: menu, notifications, back, play and mute are the same colour and opacity: the notifications button's.
test.use({ isMobile: true }); // a phone: nothing to hover with
const DIR = new URL('./fixtures/gif-hls/', import.meta.url).pathname;
const json = (body: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
const look = (el: Locator) => el.evaluate((e) => {
  const c = getComputedStyle(e);
  return [c.backgroundColor, c.borderColor, c.color, c.opacity, c.backdropFilter, c.boxShadow, `${e.clientWidth}x${e.clientHeight}`].join(' | ');
});
const seen = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();

for (const android of [false, true]) test(`the round buttons at the top look the same: ${android ? 'the Android app' : 'a phone'}`, async ({ page }) => {
  if (android) await page.addInitScript(() => { (window as unknown as { androidBridge: object }).androidBridge = {}; });
  await mockBluesky(page);
  await page.route(/video\.bsky\.app\/watch\/clip\//, (route) => {
    const file = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t', body: fs.readFileSync(DIR + file) });
  });
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill(json({ feed: [{ post: mockPost('home', ALICE, 'Home video.', {
    $type: 'app.bsky.embed.video#view', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: 'https://img.mock.test/home.png', aspectRatio: { width: 900, height: 1600 },
  }) }] })));
  await page.goto('/');
  const video = page.locator('[data-active] video').first();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true);
  await video.click({ force: true });
  await page.waitForTimeout(700);
  const bell = await look(seen(page, 'Open notifications'));
  for (const name of ['Open menu', 'Play']) expect.soft(await look(seen(page, name)), name).toBe(bell);
  const mute = page.locator('[data-active] [data-paused-controls] button').nth(1);
  expect.soft(await look(mute), 'Mute').toBe(bell);
  // Touched, a button doesn't keep a lighter look (a finger leaves its "hover" behind).
  await mute.tap();
  await page.waitForTimeout(500);
  expect.soft(await look(mute), 'Mute, once touched').toBe(bell);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.locator('[data-profile-tile]').first().click();
  await page.waitForTimeout(700);
  expect.soft(await look(seen(page, 'Back')), 'Back').toBe(bell);
  expect.soft(await look(seen(page, 'Open notifications')), 'the bell there').toBe(bell);
});
