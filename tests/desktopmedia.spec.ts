import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { mockBluesky, mockPost, BOB, ALICE } from './mockBluesky';

// Big screens (docs/specs/desktop.md, "Round of the ten ideas"): a video's volume and time bar, a photo looked at closely, the
// video that goes on in a small window, the tiles under the mouse.

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const reply = (body: unknown) => ({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const CLIP = fs.readFileSync(new URL('./fixtures/video-42s.webm', import.meta.url));
const video = { $type: 'app.bsky.embed.video#view', cid: CID, playlist: 'https://video.mock.test/clip.webm', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 9, height: 16 } };
const card = (page: Page) => page.locator('[data-post-stage]').filter({ has: page.locator('[data-active]') }).locator('[data-post-card]').first();

const withVideo = async (page: Page, before?: () => Promise<unknown>) => {
  await mockBluesky(page, { trueShapes: true });
  await before?.();
  await page.route('https://video.mock.test/**', (r) => {
    const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? 'bytes=0-')!;
    const a = Number(m[1]), z = m[2] ? Number(m[2]) : CLIP.length - 1;
    return r.fulfill({ status: 206, headers: { ...HEADERS, 'accept-ranges': 'bytes', 'content-type': 'video/webm', 'content-range': `bytes ${a}-${z}/${CLIP.length}` }, body: CLIP.subarray(a, z + 1) });
  });
  const first = mockPost('clip', BOB, 'A video to look at.', video);
  const photo = mockPost('photo', ALICE, 'A photo to look at.', { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: 'Hills', aspectRatio: { width: 1080, height: 1350 } }] }, 30);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post: first }, { post: photo }] })));
  await page.goto('/');
  await expect(card(page).getByText('A video to look at.')).toBeVisible();
  await expect.poll(() => card(page).locator('video').first().evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2);
};

test('a paused video: the volume stands under the Mute button, and is kept', async ({ page }) => {
  await withVideo(page);
  await expect(page.locator('[data-volume]')).toHaveCount(0); // only while paused
  await page.keyboard.press('Space');
  const pill = page.locator('[data-volume]').first();
  await expect(pill).toBeVisible();
  await page.waitForTimeout(400);
  expect((await pill.boundingBox())!.height).toBeCloseTo(40, 0);
  await pill.hover();
  await expect.poll(async () => (await pill.boundingBox())!.height).toBeGreaterThan(150);
  const bar = (await pill.getByRole('slider').boundingBox())!;
  // Half way up: it has sound, at half.
  await page.mouse.click(bar.x + bar.width / 2, bar.y + 6 + 46);
  const state = () => card(page).locator('video').first().evaluate((v: HTMLVideoElement) => ({ muted: v.muted, volume: Math.round(v.volume * 10) }));
  await expect.poll(state).toEqual({ muted: false, volume: 5 });
  // To the bottom: silent; the button brings back what there was.
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 52);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 120, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await state()).muted).toBe(true);
  await pill.getByRole('button', { name: 'Unmute' }).click();
  await expect.poll(async () => (await state()).muted).toBe(false);
  expect(await page.evaluate(() => Number(localStorage.getItem('skyreels_volume')))).toBeGreaterThan(0);
  // Nothing of this played, or opened, the post.
  await expect(page.locator('[data-active][data-paused]').first()).toBeVisible();
});

test('the time bar shows the picture of the moment under the pointer', async ({ page }) => {
  await withVideo(page);
  const bar = card(page).locator('.progress-bar-container');
  const b = (await bar.boundingBox())!;
  await expect(page.locator('[data-time-preview]')).toHaveCount(0);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 3);
  const small = card(page).locator('[data-time-preview]');
  await expect(small).toBeVisible();
  await expect(small).toContainText(/0:2[01]/); // the middle of 42 s, give or take a pixel
  await expect.poll(() => small.locator('video').evaluate((v: HTMLVideoElement) => Math.abs(v.currentTime - 21))).toBeLessThan(1.5);
  // The video itself goes on where it was.
  expect(await card(page).locator('video').first().evaluate((v: HTMLVideoElement) => v.currentTime)).toBeLessThan(15);
  // Near the start it stays inside the card.
  await page.mouse.move(b.x + 3, b.y + b.height - 3);
  const edge = (await small.boundingBox())!, box = (await card(page).boundingBox())!;
  expect(edge.x).toBeGreaterThanOrEqual(box.x);
  await page.mouse.move(b.x + 40, b.y - 200);
  await expect(small).toHaveCSS('opacity', '0');
});

test('a photo looked at closely: button, Z, wheel, dragging, and out again', async ({ page }) => {
  await withVideo(page);
  await expect(page.locator('[data-zoom-button]')).toHaveCount(0); // not on a video
  await page.keyboard.press('ArrowDown');
  await expect(card(page).getByText('A photo to look at.')).toBeVisible();
  await page.waitForTimeout(500);
  await card(page).hover({ position: { x: 200, y: 200 } });
  await card(page).getByRole('button', { name: 'Look closely' }).click();
  const zoom = page.locator('[data-photo-zoom]'), level = page.locator('[data-zoom-level]');
  await expect(level).toHaveText('200%');
  await expect(page.locator('[data-zoom-map]')).toBeVisible();
  const place = async () => (await zoom.locator('img').first().boundingBox())!;
  const before = await place();
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(700, 550, { steps: 5 });
  await page.mouse.up();
  expect((await place()).y - before.y).toBeCloseTo(100, -1);
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => parseInt((await level.textContent())!)).toBeGreaterThan(250);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect(level).toHaveText('100%');
  await expect(page.locator('[data-zoom-map]')).toHaveCount(0);
  // The feed didn't move meanwhile; Escape and back leave only the photo.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(zoom).toHaveCount(0);
  await expect(card(page).getByText('A photo to look at.')).toBeVisible();
  await page.keyboard.press('z');
  await expect(level).toBeVisible();
  await page.goBack();
  await expect(zoom).toHaveCount(0);
  await expect(card(page).getByText('A photo to look at.')).toBeVisible();
});

const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const mini = (page: Page) => page.locator('[data-mini-player]');

test('the video goes on in a small window on another page; a click goes back to it, further on', async ({ page }) => {
  await withVideo(page);
  await row(page, 'trends').click();
  await expect(mini(page)).toBeVisible();
  const time = () => mini(page).locator('video').evaluate((v: HTMLVideoElement) => v.currentTime);
  const first = await time();
  await expect.poll(time).toBeGreaterThan(first + 0.5);
  // Its own Pause (two full bars, not two outlines: owner 2026-12-31); what darkens the page stops it too.
  const icon = mini(page).getByRole('button', { name: 'Pause' }).locator('svg');
  await expect(icon).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await expect(icon).toHaveCSS('stroke-width', '0px');
  if (process.env.SHOTS) await mini(page).screenshot({ path: process.env.SHOTS + '/mini.png' });
  await mini(page).getByRole('button', { name: 'Pause' }).click();
  await expect.poll(() => mini(page).locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect(mini(page).getByRole('button', { name: 'Play' }).locator('svg')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await mini(page).getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => mini(page).locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
  // Dragged to another corner, where it stays.
  const b = (await mini(page).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x - 700, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(mini(page)).toHaveAttribute('data-corner', 'bl');
  const there = await time();
  await mini(page).click({ position: { x: 100, y: 180 } });
  await expect(mini(page)).toHaveCount(0);
  await expect(card(page).getByText('A video to look at.')).toBeVisible();
  await expect.poll(() => card(page).locator('video').first().evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThanOrEqual(there);
});

test('no small window after a video paused by hand, nor when another post opens; its X ends it', async ({ page }) => {
  await withVideo(page);
  await row(page, 'trends').click();
  await mini(page).getByRole('button', { name: 'Close the video' }).click();
  await expect(mini(page)).toHaveCount(0);
  await row(page, 'home').click();
  await expect(card(page).getByText('A video to look at.')).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur()); // Space on the menu's row presses it
  await page.keyboard.press('Space');
  await expect(page.locator('[data-active][data-paused]').first()).toBeVisible();
  await row(page, 'trends').click();
  await page.waitForTimeout(700);
  await expect(mini(page)).toHaveCount(0);
});

const grid = async (page: Page) => {
  const posts = [mockPost('tile', BOB, 'Tile video.', video), mockPost('still', BOB, 'Tile photo.', { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 1080, height: 1350 } }] }, 30)];
  await withVideo(page, () => page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: posts.map((post) => ({ post })) }))));
  await row(page, 'profile').click();
  await mini(page).getByRole('button', { name: 'Close the video' }).click();
  await expect(page.locator('[data-profile-tile]')).toHaveCount(2);
};

test('a tile\'s video plays under the mouse, and only there', async ({ page }) => {
  await grid(page);
  const tile = page.locator('[data-profile-tile]').first();
  await expect(tile.locator('video')).toHaveCount(0);
  await tile.hover();
  await expect(tile.locator('[data-tile-playing="true"]')).toBeVisible();
  await expect(tile.locator('[data-tile-playing]')).toContainText(/0:4\d/);
  await page.locator('[data-profile-tile]').nth(1).hover();
  await expect(page.locator('[data-profile-tile] video')).toHaveCount(0);
});

test('the right button on a tile: the post\'s actions, without opening it', async ({ page }) => {
  await grid(page);
  const tile = page.locator('[data-profile-tile]').nth(1), menu = page.locator('[data-tile-menu]');
  await tile.click({ button: 'right' });
  await expect(menu).toBeVisible();
  expect(await menu.locator('[data-tile-action]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tile-action')))).toEqual(['tab', 'like', 'save', 'share', 'copy', 'photo', 'more']);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await tile.click({ button: 'right' });
  const liked = page.waitForRequest((r) => r.url().includes('createRecord') && (r.postData() ?? '').includes('app.bsky.feed.like'));
  await menu.getByRole('menuitem', { name: 'Like' }).click();
  await liked;
  await expect(menu).toHaveCount(0);
  await tile.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Unlike' })).toBeVisible();
  await page.keyboard.press('.');
  await expect(page.locator('[data-tile-menu]')).toHaveCount(0);
  await expect(page.locator('[role="dialog"]').filter({ visible: true }).first()).toBeVisible();
});

// Owner 2026-12-31, six points about the thumbnails.
const picture = (id: string) => ({ $type: 'app.bsky.embed.images#view', images: [{ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}.svg`, alt: '', aspectRatio: { width: 1080, height: 1350 } }] });
const three = () => [mockPost('t1', BOB, 'Words of a picture.', picture('portrait')), mockPost('t2', BOB, 'Only words here, no picture at all.', undefined, 30), mockPost('t3', BOB, 'The third one.', picture('landscape'), 60)];
const profileWith = async (page: Page) => {
  await withVideo(page, () => page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: three().map((post) => ({ post })) }))));
  await row(page, 'profile').click();
  await mini(page).getByRole('button', { name: 'Close the video' }).click();
  await expect(page.locator('[data-profile-tile]')).toHaveCount(3);
};
const still = (page: Page, tiles: string) => expect(page.locator(`${tiles}[data-tile-state]`)).toHaveCount(0);

test('a text post\'s tile has the shade under the mouse too, without its words again', async ({ page }) => {
  await profileWith(page);
  await still(page, '[data-profile-tile]');
  const tile = page.locator('[data-profile-tile]').nth(1);
  await expect(tile.locator('.tile-shade')).toBeHidden();
  await tile.hover();
  await expect(tile.locator('.tile-shade')).toBeVisible();
  await expect(tile.locator('.tile-words')).toHaveCount(0);
  await expect(tile.locator('.tile-ink')).toHaveCSS('color', 'rgb(255, 255, 255)');
});

test('while a tile\'s menu is open, a click elsewhere only closes it', async ({ page }) => {
  await profileWith(page);
  await still(page, '[data-profile-tile]');
  const tiles = page.locator('[data-profile-tile]'), menu = page.locator('[data-tile-menu]');
  const at = async (n: number) => { const b = (await tiles.nth(n).boundingBox())!; return [b.x + 12, b.y + 40] as const; };
  await tiles.nth(2).click({ button: 'right' });
  await expect(menu).toBeVisible();
  await page.mouse.click(...await at(0));
  await expect(menu).toHaveCount(0);
  await expect(tiles).toHaveCount(3);
  await expect(page.locator('[data-post-stage] [data-active]').filter({ visible: true })).toHaveCount(0);
  // The app's menu neither, nor another tile's right button.
  await tiles.nth(2).click({ button: 'right' });
  await expect(menu).toBeVisible();
  const home = (await row(page, 'home').boundingBox())!;
  await page.mouse.click(home.x + 20, home.y + 10);
  await expect(menu).toHaveCount(0);
  await expect(row(page, 'profile')).toHaveAttribute('aria-current', 'page');
  await tiles.nth(2).click({ button: 'right' });
  await expect(menu).toBeVisible();
  await page.mouse.click(...await at(0), { button: 'right' });
  await expect(menu).toHaveCount(0);
  // Closed, everything answers again.
  await tiles.nth(0).click();
  await expect(page.locator('[data-post-stage] [data-active]').filter({ visible: true })).not.toHaveCount(0);
});

test('More in a tile\'s menu: the post\'s menu without the playback controls', async ({ page }) => {
  await profileWith(page);
  const menu = page.getByRole('dialog', { name: 'Post options' });
  await page.locator('[data-profile-tile]').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More' }).click();
  await expect(menu.getByText('Copy text')).toBeVisible();
  await expect(menu.getByText('Mute this thread')).toBeVisible();
  await expect(menu.getByText('Full screen', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  // The post's own three dots still have them.
  await page.locator('[data-profile-tile]').first().click();
  await expect(card(page).getByText('Words of a picture.')).toBeVisible();
  await page.keyboard.press('.');
  await expect(menu.getByText('Full screen', { exact: true })).toBeVisible();
});

test('Search\'s gallery has the tile\'s menu', async ({ page }) => {
  await withVideo(page, () => page.route(/app\.bsky\.feed\.searchPosts/, (r) => r.fulfill(reply({ posts: three() }))));
  await row(page, 'search').click();
  await page.getByRole('textbox', { name: 'Search' }).fill('words');
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Posts' }).click();
  if (await page.getByRole('button', { name: 'Show as grid' }).isVisible()) await page.getByRole('button', { name: 'Show as grid' }).click();
  const tiles = page.locator('[data-search-tile]');
  await expect(tiles).toHaveCount(3);
  await still(page, '[data-search-tile]');
  await tiles.first().hover();
  await expect(tiles.first().locator('.tile-words')).toBeVisible();
  await tiles.nth(1).click({ button: 'right' });
  await expect(page.locator('[data-tile-menu]').getByRole('menuitem', { name: 'Like' })).toBeVisible();
});

test('a tile still loading shows no shade nor words under the mouse; they come once it is there', async ({ page }) => {
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  // Held from the start: the profile may be asked for before it is opened.
  await withVideo(page, async () => {
    await page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: three().map((post) => ({ post })) })));
    await page.route(/img\.mock\.test\/landscape\.svg/, async (r) => { await held; await r.fallback(); });
  });
  await row(page, 'profile').click();
  const tile = page.locator('[data-profile-tile]').nth(2);
  await expect(tile).toHaveAttribute('data-tile-state', 'wait');
  await tile.hover();
  await page.waitForTimeout(300);
  await expect(tile.locator('.tile-shade')).toBeHidden();
  await expect(tile.locator('.tile-words')).toBeHidden();
  go();
  await expect(tile.locator('.tile-words')).toBeVisible();
  await expect(tile).not.toHaveAttribute('data-tile-state');
});
