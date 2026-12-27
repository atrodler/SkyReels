import { test, expect } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// Bluesky 1.123: a post of up to 10 pictures comes in another embed (`app.bsky.embed.gallery`). Until 2026-12-27 the app
// read none of them, and "Hide text-only posts" (on by default) took the post out of Home.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const gallery = { $type: 'app.bsky.embed.gallery#view', items: Array.from({ length: 10 }, (_, i) => {
  const url = `https://img.mock.test/${i % 2 ? 'landscape' : 'portrait'}.svg?n=${i}`;
  return { $type: 'app.bsky.embed.gallery#viewImage', thumbnail: url, fullsize: url, alt: `Picture ${i + 1}`, aspectRatio: i % 2 ? { width: 1600, height: 900 } : { width: 900, height: 1600 } };
}) };

test('a post with 10 pictures shows in Home as a carousel, up to the last one', async ({ page }) => {
  await mockBluesky(page);
  const post = mockPost('ten', BOB, 'Ten pictures from the coast.', gallery);
  const answer = mockPost('answer', ALICE, 'Mine too', gallery);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post }] })));
  await page.route(/app\.bsky\.feed\.getPostThread\b/, (route) => route.fulfill(json({ thread: { $type: 'app.bsky.feed.defs#threadViewPost', post, replies: [{ $type: 'app.bsky.feed.defs#threadViewPost', post: answer, replies: [] }] } })));
  await page.goto('/');
  const active = page.locator('[data-active]').first();
  await expect(active.locator('[data-gallery-slot]')).toHaveCount(10);
  const pill = active.locator('[data-gallery-counter]');
  await expect(pill.locator('[data-gallery-dot="on"]')).toHaveText('1');
  await page.waitForLoadState('networkidle');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-1.png` });

  const box = (await active.boundingBox())!;
  for (let i = 0; i < 9; i++) {
    await active.locator('[data-gallery-slot]').nth(i).evaluate((el, { x, y }) => {
      const at = (dx: number) => [new Touch({ identifier: 1, target: el, clientX: x + dx, clientY: y })];
      const fire = (type: string, dx: number) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : at(dx), changedTouches: at(dx) }));
      fire('touchstart', 0); fire('touchmove', -40); fire('touchmove', -120); fire('touchend', -120);
    }, { x: box.x + box.width * 0.7, y: box.y + box.height * 0.4 });
    await expect(pill.locator('[data-gallery-dot="on"]')).toHaveText(String(i + 2));
  }
  await expect(active.getByAltText('Picture 10')).toBeInViewport();
  const at = (await pill.boundingBox())!;
  expect(at.x).toBeGreaterThan(40);
  expect(at.x + at.width).toBeLessThan(box.x + box.width - 40);
  if (process.env.SHOT) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${process.env.SHOT}-10.png` });
    await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${process.env.SHOT}-comments.png` });
  }
});
