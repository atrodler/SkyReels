import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB, NOW } from './mockBluesky';

// The big-screen layout (docs/specs/desktop.md): the menu always in sight, the post as a card with its buttons
// beside it, comments and notifications as panels at the right, the conversations beside the chat.

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
/** Too narrow for two columns at the right (from 1252 px on): one takes the other's place. */
const ONE_COLUMN = { width: 1240, height: 900 };

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const reply = (body: unknown) => ({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(body) });

const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const activePost = (page: Page) => page.locator('[data-active]').filter({ visible: true }).first();
const activeStage = (page: Page) => page.locator('[data-post-stage]').filter({ has: page.locator('[data-active]') }).first();
/** Order in PostActions: 0 context menu, 1 like, 2 comments, 3 repost, 4 share. */
const openComments = (page: Page) => activeStage(page).locator('div[class*="w-[44px]"] button').nth(2).click();
const panel = (page: Page) => page.locator('[data-comments-panel]');
const box = async (page: Page, selector: string) => (await page.locator(selector).filter({ visible: true }).first().boundingBox())!;

const openApp = async (page: Page) => {
  await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
};

test('the menu is always in sight; no dock, no menu or bell buttons', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('[data-sidebar="full"]')).toBeVisible();
  await expect(page.locator('div[class*="z-[66]"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open menu' })).toHaveCount(0);
  await expect(row(page, 'home')).toHaveAttribute('aria-current', 'page');
  // New post right above Settings, both at the bottom.
  const create = (await row(page, 'new').boundingBox())!, settings = (await row(page, 'settings').boundingBox())!;
  expect(settings.y - (create.y + create.height)).toBeLessThan(16);
  expect(settings.y).toBeGreaterThan(820);
});

test('folding the menu gives its room to the page, and is remembered', async ({ page }) => {
  await openApp(page);
  await row(page, 'explore').click();
  const grid = () => box(page, '[data-explore-grid]');
  const icon = await box(page, '[data-side-row="home"] svg');
  await page.waitForTimeout(400);
  const before = await grid();
  await page.locator('[data-sidebar-toggle]').click();
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
  await expect.poll(async () => Math.round((await grid()).width - before.width)).toBe(168);
  const side = await box(page, '[data-sidebar]'), after = await grid();
  expect(after.x - (side.x + side.width)).toBeLessThan(16);
  expect(await box(page, '[data-side-row="home"] svg')).toEqual(icon);
  await expect(page.locator('[data-explore-grid]')).toBeInViewport();
  await page.reload();
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
});

const dragHandle = async (page: Page, name: string, dx: number) => {
  const h = (await page.getByRole('separator', { name }).boundingBox())!;
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 6 });
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(300);
};

test('the edge between the page and the right column is dragged, kept, and a double click undoes it', async ({ page }) => {
  await page.setViewportSize(ONE_COLUMN);
  await openApp(page);
  await openComments(page);
  await expect(panel(page)).toBeVisible();
  await page.waitForTimeout(400);
  const width = async () => (await panel(page).locator('> div').boundingBox())!.width;
  const stage = async () => (await activeStage(page).boundingBox())!;
  expect(await width()).toBe(400);
  const before = await stage();
  await dragHandle(page, 'Resize the panel', -120);
  expect(await width()).toBe(520);
  expect(Math.round(before.width - (await stage()).width)).toBe(120);
  // Never narrower than 350 px, and the other panels share the width.
  await dragHandle(page, 'Resize the panel', 600);
  expect(await width()).toBe(350);
  await row(page, 'Saved').click();
  await page.waitForTimeout(400);
  expect((await box(page, '[data-library]')).width).toBe(350);
  await page.getByRole('separator', { name: 'Resize the panel' }).dblclick();
  await expect.poll(async () => (await box(page, '[data-library]')).width).toBe(400);
  await page.getByRole('separator', { name: 'Resize the panel' }).press('ArrowLeft');
  await expect.poll(async () => (await box(page, '[data-library]')).width).toBe(416);
  await page.reload();
  await expect(activePost(page)).toBeVisible();
  await openComments(page);
  await expect(panel(page)).toBeVisible();
  await expect.poll(width).toBe(416);
});

test('the Library is a column at the far right: the page goes on beside it', async ({ page }) => {
  await page.setViewportSize(ONE_COLUMN);
  await openApp(page);
  await row(page, 'Saved').click();
  const library = page.locator('[data-library]');
  await expect(library).toBeInViewport();
  await page.waitForTimeout(400);
  const sheet = await box(page, '[data-library]'), card = await box(page, '[data-post-card]');
  expect(sheet.x + sheet.width).toBe(1240 - 12);
  expect(sheet.height).toBe(900 - 24);
  expect(sheet.x).toBeGreaterThan(card.x + card.width);
  await expect(activePost(page)).not.toHaveAttribute('data-paused', 'true');
  // Another row changes its tab; the page behind still works; back closes it.
  await row(page, 'History').click();
  await expect(library.getByRole('button', { name: 'History' })).toBeVisible();
  await expect(library).toBeInViewport();
  await page.getByRole('button', { name: 'Next post' }).click();
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
  await openComments(page);
  await expect(library).toHaveCount(0);
  await row(page, 'Saved').click();
  await expect(library).toBeInViewport();
  await expect(panel(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(library).toHaveCount(0);
});

test('a photo is always whole: no pan; holding it opens it in full screen, a click closes it', async ({ page }) => {
  await openApp(page);
  const img = activePost(page).locator('[data-photo-frame] img');
  await page.waitForTimeout(400);
  const card = await box(page, '[data-post-card]'), photo = (await img.boundingBox())!;
  const natural = await img.evaluate((el: HTMLImageElement) => el.naturalWidth / el.naturalHeight);
  expect(card.width / card.height).toBeCloseTo(natural, 1);
  expect(Math.abs(photo.width - card.width)).toBeLessThan(2);
  await expect(img).not.toHaveClass(/photo-pan/);
  await page.mouse.move(card.x + card.width / 2, card.y + 200);
  await page.mouse.down();
  await expect(page.locator('[data-full]')).toHaveCount(1);
  await page.mouse.up();
  await page.waitForTimeout(300);
  await expect(page.locator('[data-full]')).toHaveCount(1);
  await page.mouse.click(720, 300);
  await expect(page.locator('[data-full-control]')).toHaveCount(0);
  await expect(activeStage(page).getByRole('button', { name: 'More options' })).toBeVisible();
});

test('full screen: the post in its frame, its light and its buttons, nothing else; Escape leaves', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(700);
  await page.keyboard.press('ArrowDown');
  await expect(activeStage(page).getByText('A gallery with three images.')).toBeInViewport();
  await page.waitForTimeout(500);
  const before = (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  await page.mouse.move(before.x + 100, before.y + 100);
  // No button for it on the post: F, the ⋯ menu or holding it (owner 2026-12-26).
  await expect(activeStage(page).getByRole('button', { name: 'Full screen' })).toHaveCount(0);
  await page.keyboard.press('f');
  const card = activeStage(page).locator('[data-post-card]');
  await expect(page.locator('[data-sidebar]')).toBeHidden();
  await page.waitForTimeout(500);
  // Taller than before (no feed pill), in the middle of the window, with its frame and its light.
  const now = (await card.boundingBox())!;
  expect(now.height).toBeGreaterThan(before.height);
  expect(Math.abs(now.x + now.width / 2 - 720)).toBeLessThan(2);
  expect(Math.abs(now.y + now.height / 2 - 450)).toBeLessThan(2);
  expect(await card.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('28px');
  await expect(card.locator('[data-post-edge]')).toBeVisible();
  await expect(page.locator('[data-post-glow]').first()).toBeInViewport();
  await expect(activeStage(page).getByRole('button', { name: 'More options' })).toBeInViewport();
  await expect(activeStage(page).getByRole('button', { name: 'Next post' })).toBeInViewport();
  await expect(card.locator('[data-bottom-shade]')).toHaveCSS('opacity', '0');
  // The X is for touch screens.
  await expect(page.locator('[data-full-control]')).toBeHidden();
  await expect(activeStage(page).getByText('A gallery with three images.')).toHaveCount(0);
  await page.mouse.move(300, 300);
  await activeStage(page).getByRole('button', { name: 'Next photo' }).click();
  await expect(activeStage(page).locator('[aria-label="Photo 2 of 3"]')).toBeVisible();
  // The mouse still for a moment: only the picture.
  await expect(page.locator('html')).toHaveAttribute('data-idle', '', { timeout: 6000 });
  await page.mouse.move(400, 400);
  await expect(page.locator('html')).not.toHaveAttribute('data-idle', '');
  await page.keyboard.press('f');
  await expect(page.locator('[data-sidebar]')).toBeVisible();
  await expect.poll(async () => Math.round((await card.boundingBox())!.y)).toBeGreaterThanOrEqual(60);
  await page.keyboard.press('f');
  await expect(page.locator('[data-sidebar]')).toBeHidden();
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-sidebar]')).toBeVisible();
});

test('full screen: the buttons work there; the comments leave it', async ({ page }) => {
  await openApp(page);
  const full = page.locator('[data-full]'), buttons = activeStage(page).locator('div[class*="w-[44px"] button');
  await page.keyboard.press('f');
  await expect(full).toHaveCount(1);
  await buttons.nth(1).click();
  await expect(full).toHaveCount(1);
  await buttons.nth(4).click();
  await expect(page.locator('[data-share-preview]')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-share-preview]')).toHaveCount(0);
  await expect(full).toHaveCount(1);
  await openComments(page);
  await expect(full).toHaveCount(0);
  await expect(panel(page)).toBeInViewport();
  // Open from before, it waits hidden: its button shows it again.
  await page.keyboard.press('f');
  await expect(panel(page).locator('[data-side-panel]')).toBeHidden();
  await openComments(page);
  await expect(full).toHaveCount(0);
  await expect(panel(page)).toBeInViewport();
});

test('the buttons at the side stay put with or without the arrows of a carousel; Play and Mute at the top of a paused video', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const pics = (n: number) => ({ $type: 'app.bsky.embed.images#view', images: Array.from({ length: n }, () => ({ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } })) });
  const video = { $type: 'app.bsky.embed.video#view', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 9, height: 16 } };
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [mockPost('one', ALICE, 'One photo.', pics(1)), mockPost('three', ALICE, 'Three photos.', pics(3)), mockPost('clip', ALICE, 'A video.', video)].map((post) => ({ post })) })));
  await page.goto('/');
  await expect(activePost(page).getByText('One photo.')).toBeVisible();
  await page.waitForTimeout(1000);
  const like = async () => (await activeStage(page).getByRole('button', { name: 'More options' }).boundingBox())!;
  const one = await like();
  await page.keyboard.press('ArrowDown');
  await expect(activeStage(page).getByText('Three photos.')).toBeInViewport();
  await page.waitForTimeout(700);
  expect(await like()).toEqual(one);
  const next = (await activeStage(page).getByRole('button', { name: 'Next photo' }).boundingBox())!, down = (await activeStage(page).getByRole('button', { name: 'Next post' }).boundingBox())!;
  expect(next.y).toBeGreaterThan(down.y + down.height);
  expect(next.y + next.height).toBeLessThanOrEqual(one.y + 4);
  await page.keyboard.press('ArrowDown');
  await expect(activeStage(page).getByText('A video.')).toBeInViewport();
  await page.waitForTimeout(700);
  await page.keyboard.press(' ');
  const card = (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  await page.waitForTimeout(500);
  expect(Math.round((await activeStage(page).getByRole('button', { name: 'Play' }).boundingBox())!.y - card.y)).toBe(12);
});

test('a post opened from the Library after seeing another profile far down', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true, library: true });
  // Bob has many posts; the signed-in account none.
  const many = Array.from({ length: 9 }, (_, i) => ({ post: mockPost(`b${i}`, BOB, `Bob's post ${i}.`, { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] }) }));
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: decodeURIComponent(r.request().url()).includes(ALICE.did) || r.request().url().includes(ALICE.handle) ? [] : many })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1000);
  await activeStage(page).locator('img[alt="User"]').click();
  await page.locator('[data-user-card] [data-profile-avatar]').click();
  await expect(page.locator('[data-profile-tab-content]')).toBeInViewport();
  await page.waitForTimeout(400);
  await page.locator('[data-profile-tile]').nth(6).click();
  await expect(activeStage(page).getByText("Bob's post 6.")).toBeInViewport();
  await row(page, 'profile').click();
  await expect(page.getByText("Bob's post 6.")).toHaveCount(0);
  await row(page, 'Saved').click();
  await page.locator('[data-library-tile]').first().click();
  await expect(page.locator('[data-library]')).toBeInViewport();
  await expect(activeStage(page).getByText('A portrait photo with a caption')).toBeInViewport();
});

test('the profile card says its photo opens the full profile, where the whole name row opens the identity', async ({ page }) => {
  await openApp(page);
  await activeStage(page).locator('img[alt="User"]').click();
  await expect(page.locator('[data-user-card] [data-open-profile-hint]')).toBeVisible();
  await page.locator('[data-user-card] [data-profile-avatar]').click();
  await expect(page.locator('[data-profile-tab-content]')).toBeInViewport();
  await page.waitForTimeout(500);
  // The description is under the buttons.
  expect((await box(page, '[data-profile-bio]')).y).toBeGreaterThan((await box(page, '[data-profile-actions]')).y + 40);
  const pill = await box(page, '[data-profile-name-row] [data-username-pill]');
  // Every corner of it answers, not only its bottom.
  for (const [dx, dy] of [[3, 3], [pill.width - 4, 3], [3, pill.height - 3], [pill.width / 2, 2]]) {
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-profile-name-row]'), [pill.x + dx, pill.y + dy])).toBe(true);
  }
});

test('the composer takes a picture and records a video with the computer\'s camera', async ({ page }) => {
  await page.addInitScript(() => {
    const camera = (id: string, label: string) => ({ deviceId: id, groupId: '', kind: 'videoinput', label, toJSON: () => ({}) });
    const devices = {
      getUserMedia: async () => {
        const c = document.createElement('canvas');
        c.width = 640; c.height = 360;
        const ctx = c.getContext('2d')!;
        setInterval(() => { ctx.fillStyle = `hsl(${Date.now() / 20 % 360} 70% 50%)`; ctx.fillRect(0, 0, 640, 360); }, 50);
        return c.captureStream(20);
      },
      enumerateDevices: async () => [camera('a', 'Webcam'), camera('b', 'USB camera')],
    };
    Object.defineProperty(navigator, 'mediaDevices', { value: devices });
  });
  await openApp(page);
  await row(page, 'new').click();
  await page.locator('[data-start-photo]').click();
  const camera = page.locator('[data-camera]');
  await expect(camera.getByRole('combobox', { name: 'Camera' }).locator('option')).toHaveText(['Webcam', 'USB camera']);
  // Escape closes the camera only.
  await page.keyboard.press('Escape');
  await expect(camera).toHaveCount(0);
  await page.locator('[data-start-photo]').click();
  await camera.getByRole('button', { name: 'Shoot' }).click();
  await camera.getByRole('button', { name: 'Try again' }).click();
  await camera.getByRole('button', { name: 'Shoot' }).click();
  await camera.getByRole('button', { name: 'Use picture' }).click();
  await expect(page.locator('[data-composer] img[src^="blob:"]')).toBeVisible();
  // The same with a video, in a composer started again.
  await page.reload();
  await expect(activePost(page)).toBeVisible();
  await row(page, 'new').click();
  await page.locator('[data-start-record]').click();
  await camera.getByRole('button', { name: 'Start recording' }).click();
  await page.waitForTimeout(1500);
  await camera.getByRole('button', { name: 'Stop recording' }).click();
  await camera.getByRole('button', { name: 'Use video' }).click();
  await expect(page.locator('[data-composer] video')).toBeVisible();
});

test('leaving a page in full screen leaves full screen', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  // A video still has full screen.
  const video = { $type: 'app.bsky.embed.video#view', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 9, height: 16 } };
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post: mockPost('clip', ALICE, 'A video.', video) }] })));
  await page.goto('/');
  await expect(activePost(page).getByText('A video.')).toBeVisible();
  await page.waitForTimeout(1000);
  const card = (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  await page.mouse.move(card.x + card.width / 2, card.y + 200);
  await page.mouse.down();
  await expect(page.locator('[data-full]')).toHaveCount(1);
  await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(page.locator('[data-full]')).toHaveCount(1);
  // The menu waits hidden: the page changes with the keyboard's way out, or from outside.
  await page.keyboard.press('Escape');
  await row(page, 'explore').click();
  await expect(page.locator('[data-full-control]')).toHaveCount(0);
  await expect(page.getByRole('tablist', { name: 'Discover' })).toBeInViewport();
  await expect.poll(() => page.locator('[data-explore-header]').evaluate((el) => getComputedStyle(el.parentElement!).opacity)).toBe('1');
});

test('a text post is always a wide card, also in a thread; the video has one sound button', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const video = { $type: 'app.bsky.embed.video#view', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: 'https://img.mock.test/v.svg', aspectRatio: { width: 1200, height: 1000 } };
  const first = mockPost('clip', BOB, 'An almost wide video.', video);
  const second = mockPost('words', BOB, 'Only words here.', undefined, 29);
  const ref = { uri: first.uri, cid: first.cid };
  (second.record as Record<string, unknown>).reply = { root: ref, parent: ref };
  first.replyCount = 1;
  const node = (post: unknown, replies: unknown[] = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, replies });
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post: first }] })));
  await page.route(/app\.bsky\.feed\.getPostThread/, (r) => r.fulfill(reply({ thread: node(first, [node(second)]) })));
  await page.goto('/');
  await expect(page.locator('[data-thread-dots]').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(activeStage(page).getByRole('button', { name: /mute|sound/i })).toHaveCount(0);
  const card = async () => (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  const before = await card();
  expect(before.width / before.height).toBeCloseTo(1.2, 1);
  await page.keyboard.press('ArrowRight');
  await expect(activeStage(page).getByText('Only words here.').first()).toBeVisible();
  await page.waitForTimeout(600);
  const words = await card();
  expect(words.width / words.height).toBeCloseTo(1.6, 1);
});

test('the notifications panel scrolls and its rows open', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const follows = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(NOW.getTime() - (i + 1) * 86_400_000).toISOString();
    return { uri: `at://${BOB.did}/app.bsky.graph.follow/f${i}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', author: BOB, reason: 'follow', record: { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: day }, isRead: true, indexedAt: day, labels: [] };
  });
  await page.route(/app\.bsky\.notification\.listNotifications/, (r) => r.fulfill(reply({ notifications: follows })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 600 });
  await row(page, 'notifications').click();
  const side = page.locator('[data-side-panel]').filter({ has: page.locator('[data-notif-thumb]') });
  await expect(side).toBeInViewport();
  await page.waitForTimeout(500);
  const b = (await side.boundingBox())!;
  // The mouse reaches the panel, not what is behind it.
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-side-panel]'), [b.x + b.width / 2, b.y + b.height / 2])).toBe(true);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => side.evaluate((el) => [...el.querySelectorAll('.overflow-y-auto')].some((e) => e.scrollTop > 0))).toBe(true);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('[data-profile-viewer], [data-notif-details], [data-user-card]').filter({ visible: true }).first()).toBeVisible();
});

test('nothing goes on moving on a page out of sight', async ({ page }) => {
  await openApp(page);
  await row(page, 'explore').click();
  await page.waitForTimeout(500);
  await row(page, 'home').click();
  await page.waitForTimeout(800);
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity && (a.effect as KeyframeEffect).target?.closest('[data-explore-tile], [data-explore-grid]')).length);
  expect(moving).toBe(0);
});

test('from the card to the full profile: never a phone-sized profile in between', async ({ page }) => {
  await openApp(page);
  await activeStage(page).locator('img[alt="User"]').click();
  const card = page.locator('[data-user-card]');
  await expect(card).toBeInViewport();
  await page.waitForTimeout(400);
  const height = (await card.boundingBox())!.height;
  await page.evaluate(() => {
    const w = window as unknown as { tallest: number; pills: number };
    w.tallest = 0; w.pills = 0;
    const look = () => {
      w.tallest = Math.max(w.tallest, document.querySelector('[data-user-card]')?.getBoundingClientRect().height ?? 0);
      w.pills += document.querySelectorAll('[data-flying-pill]').length;
      requestAnimationFrame(look);
    };
    look();
  });
  await card.locator('[data-profile-avatar]').click();
  await expect(page.locator('[data-profile-tab-content]')).toBeInViewport();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { tallest: number }).tallest)).toBeLessThanOrEqual(height + 1);
  expect(await page.evaluate(() => (window as unknown as { pills: number }).pills)).toBe(0);
  // Follow first, right of the counts; every button as tall as it.
  const actions = page.locator('[data-profile-actions] button');
  await expect(actions.first()).toHaveText(/Follow/);
  await expect(actions.nth(1)).toHaveAttribute('aria-label', 'Message');
  const heights = await actions.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(new Set(heights)).toEqual(new Set([40]));
  const stats = await box(page, '[data-profile-stats]'), follow = (await actions.first().boundingBox())!;
  expect(follow.x).toBeGreaterThan(stats.x + stats.width);
  expect(Math.abs(follow.y + follow.height / 2 - (stats.y + stats.height / 2))).toBeLessThan(2);
});

test('Trends and People in two columns of the same page: no edge to drag', async ({ page }) => {
  await openApp(page);
  await row(page, 'trends').click();
  await expect(page.locator('[data-network-card]')).toBeInViewport();
  await page.waitForTimeout(400);
  const topics = (await page.getByText('Trending topics').boundingBox())!, network = await box(page, '[data-network-card]');
  expect(network.x).toBeGreaterThan(topics.x + topics.width);
  await expect(page.getByRole('separator')).toHaveCount(0);
  await row(page, 'people').click();
  await expect(page.locator('[data-suggested-packs]')).toBeInViewport();
  await page.waitForTimeout(400);
  const people = await box(page, '[data-suggested-people]'), packs = await box(page, '[data-suggested-packs]');
  await expect(page.getByRole('separator')).toHaveCount(0);
  expect(packs.x).toBeGreaterThanOrEqual(people.x + people.width);
  expect(Math.abs(packs.y - people.y)).toBeLessThan(2);
  // No room for both: one above the other, as before.
  await page.setViewportSize({ width: 780, height: 900 });
  await page.waitForTimeout(400);
  if ((await box(page, '[data-split="people"]')).width < 640) expect((await box(page, '[data-suggested-packs]')).y).toBeGreaterThan((await box(page, '[data-suggested-people]')).y);
});

test('on a short screen every row of the menu fits, none under New post', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await openApp(page);
  const last = (await row(page, 'History').boundingBox())!, create = (await row(page, 'new').boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(create.y);
});

test('the feed pill sits at the top, centred over the post', async ({ page }) => {
  await openApp(page);
  const card = await box(page, '[data-post-card]');
  const pill = (await page.locator('button[aria-haspopup="listbox"]').first().locator('xpath=../..').boundingBox())!;
  expect(pill.y).toBeLessThan(16);
  expect(Math.abs(pill.x + pill.width / 2 - (card.x + card.width / 2))).toBeLessThan(2);
});

test('next / previous, the wheel and the arrow keys change post; a wide photo keeps its shape', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Previous post' })).toBeDisabled();
  await page.getByRole('button', { name: 'Next post' }).click();
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
  await page.waitForTimeout(500);
  const card = (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  expect(card.width / card.height).toBeGreaterThan(1.5);
  // The author, the words and the pill are inside the picture, also a wide one (owner 2026-12-25).
  for (const part of ['[data-username-pill]', '[data-social-pill]']) {
    const b = (await activeStage(page).locator(part).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(card.x);
    expect(b.y + b.height).toBeLessThanOrEqual(card.y + card.height);
  }
  // The arrows never touch the buttons under them.
  const down = (await page.getByRole('button', { name: 'Next post' }).boundingBox())!;
  const more = (await activeStage(page).getByRole('button', { name: 'More options' }).boundingBox())!;
  expect(more.y).toBeGreaterThan(down.y + down.height);
  await page.keyboard.press('ArrowDown');
  await expect(activeStage(page).getByText('A gallery with three images.')).toBeInViewport();
  await page.waitForTimeout(500);
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, -100);
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
});

test('a carousel moves with its arrows and the keyboard', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('ArrowDown');
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
  await page.waitForTimeout(500);
  await page.keyboard.press('ArrowDown');
  await expect(activeStage(page).getByText('A gallery with three images.')).toBeInViewport();
  await page.waitForTimeout(500);
  const photo = (n: number) => activeStage(page).getByLabel(`Photo ${n} of 3`);
  // Outside the picture, and clear of the post's buttons.
  const card = (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  const arrow = (await activeStage(page).getByRole('button', { name: 'Next photo' }).boundingBox())!;
  const like = (await activeStage(page).getByRole('button', { name: 'More options' }).boundingBox())!;
  expect(arrow.x).toBeGreaterThan(card.x + card.width);
  expect(arrow.y + arrow.height).toBeLessThanOrEqual(like.y + 4);
  await activeStage(page).getByRole('button', { name: 'Next photo' }).click();
  await expect(photo(2)).toBeVisible();
  await page.waitForTimeout(400);
  const second = (await activeStage(page).locator('[data-post-card]').boundingBox())!, back = (await activeStage(page).getByRole('button', { name: 'Previous photo' }).boundingBox())!;
  expect(back.x + back.width).toBeLessThan(second.x);
  await page.keyboard.press('ArrowRight');
  await expect(photo(3)).toBeVisible();
  await expect(activeStage(page).getByRole('button', { name: 'Next photo' })).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await expect(photo(2)).toBeVisible();
});

test('comments open beside the post, which goes on playing, and follow it to the next one', async ({ page }) => {
  await openApp(page);
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('getPostThread')) asked.push(decodeURIComponent(r.url())); });
  await openComments(page);
  await expect(panel(page).getByText('First mock reply.')).toBeVisible();
  await expect(activePost(page)).not.toHaveAttribute('data-paused', 'true');
  await page.waitForTimeout(500);
  const card = await box(page, '[data-post-card]'), sheet = (await panel(page).locator('> div').boundingBox())!;
  expect(sheet.x).toBeGreaterThan(card.x + card.width);
  await page.getByRole('button', { name: 'Next post' }).click();
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
  await expect.poll(() => asked.some((u) => u.includes('/landscape'))).toBe(true);
  await expect(panel(page).getByText('First mock reply.')).toBeVisible();
  // One step back closes them, however many posts were seen meanwhile.
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
});

test('a column stays open on every page, also its own post gone; only another column closes it', async ({ page }) => {
  await page.setViewportSize(ONE_COLUMN);
  await openApp(page);
  await openComments(page);
  await expect(panel(page)).toBeVisible();
  await row(page, 'notifications').click();
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeInViewport();
  await expect(panel(page)).toHaveCount(0);
  await openComments(page);
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close notifications' })).not.toBeInViewport();
  const pages = ['explore', 'feeds', 'trends', 'people', 'messages', 'profile', 'home'];
  for (const id of pages) {
    await row(page, id).click();
    await expect(row(page, id)).toHaveAttribute('aria-current', 'page');
    await page.waitForTimeout(400);
    await expect(panel(page)).toBeInViewport();
  }
  await row(page, 'notifications').click();
  await expect(panel(page)).toHaveCount(0);
  for (const id of pages) {
    await row(page, id).click();
    await expect(row(page, id)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Close notifications' })).toBeInViewport();
  }
  // The same page's row again: up, not the column closed.
  await row(page, 'home').click();
  await page.waitForTimeout(300);
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeInViewport();
  await page.getByRole('button', { name: 'Close notifications' }).click();
  await expect(page.getByRole('button', { name: 'Close notifications' })).not.toBeInViewport();
});

test('the pages of the menu; a resized window stays on its page', async ({ page }) => {
  await openApp(page);
  await row(page, 'trends').click();
  await expect(page.getByText('Trending topics')).toBeInViewport();
  await expect(row(page, 'trends')).toHaveAttribute('aria-current', 'page');
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.getByText('Trending topics')).toBeInViewport();
  await row(page, 'profile').click();
  await expect(page.locator('[data-profile-tab-content]')).toBeInViewport();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('[data-profile-tab-content]')).toBeInViewport();
  await expect(row(page, 'trends')).not.toHaveAttribute('aria-current', 'page');
});

test('Discover: tabs with names and the search field always there', async ({ page }) => {
  await openApp(page);
  await row(page, 'explore').click();
  const field = page.getByRole('textbox', { name: 'Search', exact: true });
  await expect(field).toBeInViewport();
  await page.getByRole('tab', { name: 'People' }).click();
  await expect(page.locator('[data-people-pane]')).toBeInViewport();
  await expect(row(page, 'people')).toHaveAttribute('aria-current', 'page');
  await field.click();
  await field.fill('photo');
  await field.press('Enter');
  await expect(page.locator('[data-search-results]').getByText('Mock Photos')).toBeVisible();
  // A tab leaves the search.
  await page.getByRole('tab', { name: 'Explore' }).click();
  await expect(page.locator('[data-search-results]')).toBeHidden();
  await expect(field).toHaveValue('');
});

test('profile: tabs with names at the bottom, in the middle, more columns; a post opened there goes back to it', async ({ page }) => {
  await openApp(page);
  await row(page, 'profile').click();
  const tiles = page.locator('[data-profile-tile]');
  await expect(tiles.nth(3)).toBeInViewport();
  const tops = await tiles.evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  const tabs = page.getByRole('tablist', { name: 'Profile tabs' });
  // Over the grid, as on a phone (owner 2026-12-30; above it before).
  const bar = (await tabs.boundingBox())!, page0 = await box(page, '.profile-glass');
  expect(Math.round(page0.y + page0.height - bar.y - bar.height)).toBeLessThanOrEqual(14);
  expect(Math.abs(bar.x + bar.width / 2 - page0.x - page0.width / 2)).toBeLessThan(1.5);
  await expect(tabs.getByText('Starter packs')).toBeInViewport();
  await tiles.first().click();
  await expect(activeStage(page)).toBeInViewport();
  // No feed pill over it: the post takes the whole height (12 px above and under).
  await page.waitForTimeout(500);
  const stage = (await activeStage(page).boundingBox())!, card = (await activeStage(page).locator('[data-post-card]').boundingBox())!;
  expect(Math.round(card.height)).toBe(Math.round(stage.height - 24));
  const back = (await page.getByRole('button', { name: 'Back' }).boundingBox())!;
  expect(back.x + back.width).toBeLessThanOrEqual(card.x);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(tiles.first()).toBeInViewport();
});

test('messages: the conversations beside the chat; changing chat leaves nothing of the last one', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const me = { did: ALICE.did, handle: ALICE.handle, displayName: ALICE.displayName, avatar: ALICE.avatar };
  const peers = [{ did: 'did:plc:peer3', handle: 'ana.mock.test', displayName: 'Ana' }, { did: BOB.did, handle: BOB.handle, displayName: 'Bob Mock' }];
  const said = (i: number) => ({ $type: 'chat.bsky.convo.defs#messageView', id: `m${i}`, rev: '1', text: `Hello from ${peers[i].displayName}`, sender: { did: peers[i].did }, sentAt: new Date(NOW.getTime() - 60_000 * (i + 1)).toISOString() });
  await page.route(/chat\.bsky\.convo\.listConvos/, (r) => r.fulfill(reply({ convos: peers.map((p, i) => ({ id: `c${i}`, rev: '1', members: [me, p], muted: false, unreadCount: 0, status: 'accepted', lastMessage: said(i) })) })));
  await page.route(/chat\.bsky\.convo\.getMessages/, (r) => r.fulfill(reply({ messages: [said(r.request().url().includes('convoId=c1') ? 1 : 0)] })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1000);
  await row(page, 'messages').click();
  await expect(page.locator('[data-no-chat]')).toBeInViewport();
  const convo = (i: number) => page.locator(`[data-convo-row="c${i}"] [role="button"]`);
  const field = page.getByPlaceholder('Message...');
  await convo(0).click();
  await expect(field).toBeInViewport();
  await expect(convo(0)).toHaveAttribute('aria-current', 'true');
  await expect(convo(1)).toBeInViewport();
  await field.fill('only for Ana');
  await convo(1).click();
  await expect(field).toHaveValue('');
  const chat = page.locator('[data-split="messages"] [data-split-column="second"]');
  await expect(chat.getByText('Hello from Bob Mock')).toBeVisible();
  await expect(chat.getByText('Hello from Ana')).toHaveCount(0);
  // The phone's headers (owner 2026-12-30): the conversations go under theirs once scrolled; always glass over a chat.
  await expect(chat.locator('[data-bar-glass="chat"]')).toHaveCSS('backdrop-filter', 'blur(20px)');
  const strip = page.locator('[data-bar-glass="messages"]');
  await expect(strip).toHaveCSS('opacity', '0');
  await expect(page.locator('[data-tabs-glow]')).toHaveCSS('opacity', '1');
  await page.locator('[data-convo-row="c0"]').evaluate((el) => { const list = el.closest('.overflow-y-auto') as HTMLElement; (list.firstElementChild as HTMLElement).style.paddingBottom = '1500px'; list.scrollTop = 70; });
  await expect(strip).toHaveCSS('opacity', '1');
  const under = (await convo(0).boundingBox())!, bar = (await strip.boundingBox())!;
  expect(under.y).toBeLessThan(bar.y + bar.height);
});

// Owner 2026-12-30, option "B": with the same light as the app's background only the frame's line was seen.
test('a post opened from Explore, a profile or a quote has one frame, lighter than what is behind the app', async ({ page }) => {
  await openApp(page);
  const frame = page.locator('[data-post-glow="frame"]').filter({ visible: true });
  /** Red + green + blue on screen, at a point. */
  const light = async (x: number, y: number) => {
    const png = (await page.screenshot({ clip: { x, y, width: 2, height: 2 } })).toString('base64');
    return page.evaluate(async (data) => {
      const c = document.createElement('canvas').getContext('2d')!, img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      c.drawImage(img, 0, 0);
      return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)].reduce((a, b) => a + b, 0);
    }, png);
  };
  const isFrame = async () => {
    await expect(frame).toHaveCount(1);
    await page.waitForTimeout(400);
    const f = (await frame.boundingBox())!, menu = (await page.locator('[data-sidebar]').boundingBox())!;
    expect([Math.round(f.y), Math.round(900 - f.y - f.height), Math.round(1440 - f.x - f.width)].every((v) => Math.abs(v - 12) <= 1)).toBe(true);
    expect(f.x).toBeGreaterThanOrEqual(menu.x + menu.width);
    const back = (await page.getByRole('button', { name: /^(Back|Close)$/ }).filter({ visible: true }).first().boundingBox())!;
    expect([Math.round(back.x - f.x), Math.round(back.y - f.y)].every((v) => Math.abs(v - 12) <= 1)).toBe(true);
    await expect.poll(async () => await light(f.x + f.width - 20, 450) / await light(1434, 450)).toBeGreaterThan(1.4);
  };
  await row(page, 'explore').click();
  await page.locator('[data-explore-grid] .desk-tile').first().click();
  await isFrame();
  await page.keyboard.press('Escape');
  await expect(frame).toHaveCount(0);
  await row(page, 'profile').click();
  await page.locator('[data-profile-tile]').first().click();
  await isFrame();
  await page.keyboard.press('Escape');
  await row(page, 'home').click();
  const quote = page.locator('[data-active] [data-quote-card]').filter({ visible: true }).first();
  await expect(async () => { if (!await quote.count()) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(600); } expect(await quote.count()).toBe(1); }).toPass();
  await quote.click();
  await isFrame();
});

test('a tablet held upright: only icons; with names the menu opens over the page and folds again', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await openApp(page);
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
  const before = await box(page, '[data-post-card]');
  await page.locator('[data-sidebar-toggle]').click();
  await expect(page.locator('[data-sidebar="full"]')).toBeVisible();
  expect(await box(page, '[data-post-card]')).toEqual(before);
  await row(page, 'explore').click();
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
  await expect(page.locator('[data-explore-grid]')).toBeInViewport();
});

test('a tablet on its side: the comments still open beside the post', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openApp(page);
  await openComments(page);
  await expect(panel(page).getByText('First mock reply.')).toBeVisible();
  await page.waitForTimeout(500);
  const next = (await page.getByRole('button', { name: 'Next post' }).boundingBox())!, sheet = (await panel(page).locator('> div').boundingBox())!;
  expect(sheet.x).toBeGreaterThan(next.x + next.width);
});

test('a phone, also on its side, keeps the phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await expect(page.locator('div[class*="z-[66]"]')).toBeVisible();
  await expect(page.locator('[data-sidebar], [data-post-stage], [data-post-glow]')).toHaveCount(0);
  await page.setViewportSize({ width: 900, height: 420 });
  await expect(page.locator('div[class*="z-[66]"]')).toBeVisible();
  await expect(page.locator('[data-sidebar]')).toHaveCount(0);
});

test('feed details keeps its glass: what is behind does not show through', async ({ page }) => {
  await openApp(page);
  await row(page, 'feeds').click();
  await page.getByRole('button', { name: 'Feed info' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Feed details' });
  await expect(sheet).toBeInViewport();
  expect(await sheet.evaluate((el) => getComputedStyle(el.closest('.sheet-place')!.querySelector(':scope > .absolute.inset-0')!).backdropFilter)).toContain('blur');
});

for (const [name, open, sheet] of [
  ['Settings', 'settings', '[data-side-sheet]:has([data-side-mode])'],
  ['the composer', 'new', '[data-composer]'],
  ['My feeds', 'myfeeds', '[data-my-feeds]'],
] as const) test(`${name}: a drawer that a small button turns into a column, remembered`, async ({ page }) => {
  await page.setViewportSize(ONE_COLUMN);
  await openApp(page);
  const top = async () => (await page.locator(sheet).boundingBox())!;
  await row(page, open).click();
  await expect(page.locator(sheet)).toBeInViewport();
  await page.waitForTimeout(600);
  expect(Math.round((await top()).x + (await top()).width / 2)).toBe(620);
  // My feeds never paused it.
  if (open !== 'myfeeds') await expect(activePost(page)).toHaveAttribute('data-paused', 'true');
  await page.getByRole('button', { name: 'Move to the side' }).click();
  await page.waitForTimeout(600);
  expect(await top()).toEqual({ x: 1240 - 12 - 400, y: 12, width: 400, height: 900 - 24 });
  // The post makes room for it and goes on; the page still answers.
  await expect(activePost(page)).not.toHaveAttribute('data-paused', 'true');
  const card = await box(page, '[data-post-card]');
  expect(card.x + card.width).toBeLessThan((await top()).x);
  await page.getByRole('button', { name: 'Next post' }).click();
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
  await expect(page.locator(sheet)).toBeInViewport();
  // Comments take its place; opened again, it is a column.
  await openComments(page);
  await expect(page.locator(sheet)).toHaveCount(0);
  await row(page, open).click();
  await expect(page.locator(sheet)).toBeInViewport();
  await expect(panel(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect((await top()).x).toBe(828);
  await page.getByRole('button', { name: 'Open as a drawer' }).click();
  await page.waitForTimeout(600);
  expect(Math.round((await top()).x + (await top()).width / 2)).toBe(620);
  await page.keyboard.press('Escape');
  await expect(page.locator(sheet)).toHaveCount(0);
});

test('the composer as a column keeps what is written; its own sheets open in the middle of the window', async ({ page }) => {
  await page.setViewportSize(ONE_COLUMN);
  await page.addInitScript(() => localStorage.setItem('skyreels_side_composer', '1'));
  await openApp(page);
  await row(page, 'new').click();
  await page.getByRole('button', { name: /skip/i }).click();
  await page.locator('[data-composer-text]').fill('Written beside the post');
  await page.locator('[data-interaction-button]').click();
  await page.waitForTimeout(600);
  const sub = (await page.locator('[data-composer-panel] .sheet').boundingBox())!;
  expect(sub.x + sub.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-composer-panel]')).toHaveCount(0);
  await expect(page.locator('[data-composer-text]')).toBeVisible();
  await page.waitForTimeout(500);
  await row(page, 'notifications').click();
  await expect(page.locator('[data-composer]')).toHaveCount(0);
  await row(page, 'new').click();
  await expect(page.locator('[data-composer-text]')).toHaveValue('Written beside the post');
});

test('the Library as a drawer: a post opened from it closes it', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true, library: true });
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(800);
  await row(page, 'Saved').click();
  const library = page.locator('[data-library]');
  await expect(library).toBeInViewport();
  await library.getByRole('button', { name: 'Open as a drawer' }).click();
  await page.waitForTimeout(500);
  const sheet = (await library.boundingBox())!;
  expect(Math.round(sheet.x + sheet.width / 2)).toBe(720);
  await page.locator('[data-library-tile]').first().click();
  await expect(library).toHaveCount(0);
  await expect(page.locator('[data-post-stage]').filter({ visible: true }).first()).toBeInViewport();
});

const PHOTO = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] };

test('a post opened from the Library goes on through that tab, in its order, reading more as it nears the end', async ({ page }) => {
  const saved = Array.from({ length: 12 }, (_, i) => mockPost(`s${i}`, BOB, `Saved number ${i}.`, PHOTO));
  await mockBluesky(page, { trueShapes: true, library: true });
  await page.route(/app\.bsky\.bookmark\.getBookmarks/, (r) => {
    const from = Number(new URL(r.request().url()).searchParams.get('cursor') ?? 0);
    return r.fulfill(reply({ cursor: from + 6 < 12 ? String(from + 6) : undefined, bookmarks: saved.slice(from, from + 6).map((item) => ({ subject: { uri: item.uri, cid: item.cid }, item })) }));
  });
  // Bob's profile has the same posts, the other way round.
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: [...saved].reverse().map((post) => ({ post })) })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(800);
  await row(page, 'Saved').click();
  await page.locator('[data-library-tile]').nth(2).click();
  await expect(activeStage(page).getByText('Saved number 2.')).toBeInViewport();
  // Playwright scrolls the list by itself to click a button that is still coming in.
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Previous post' }).click();
  await expect(activeStage(page).getByText('Saved number 1.')).toBeInViewport();
  for (let i = 2; i < 12; i++) {
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Next post' }).click();
    await expect(activeStage(page).getByText(`Saved number ${i}.`)).toBeInViewport();
  }
  // Another one of the column, already in the list.
  await page.locator('[data-library-tile]').nth(2).click();
  await expect(activeStage(page).getByText('Saved number 2.')).toBeInViewport();
});

test('a post opened from the History goes on to the one seen before it', async ({ page }) => {
  const seen = Array.from({ length: 40 }, (_, i) => mockPost(`h${i}`, BOB, `Seen number ${i}.`, PHOTO));
  await page.addInitScript(([list, did]) => localStorage.setItem(`skyreels_view_history:${did}`, JSON.stringify(list)), [seen.map((p, i) => ({ uri: p.uri, seenAt: NOW.getTime() - i * 60000, authorName: 'Bob', authorHandle: BOB.handle, text: `Seen number ${i}.` })), ALICE.did] as const);
  await mockBluesky(page, { trueShapes: true });
  await page.route(/app\.bsky\.feed\.getPosts\b/, (r) => {
    const uris = new URL(r.request().url()).searchParams.getAll('uris');
    return r.fulfill(reply({ posts: seen.filter((p) => uris.includes(p.uri)) }));
  });
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(800);
  await row(page, 'History').click();
  await page.locator('[data-library]').getByText('Seen number 30.').first().click();
  await expect(activeStage(page).getByText('Seen number 30.')).toBeInViewport();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Next post' }).click();
  await expect(activeStage(page).getByText('Seen number 31.')).toBeInViewport();
});

test('a scrolled profile has a button back to its top', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const many = Array.from({ length: 40 }, (_, i) => ({ post: mockPost(`t${i}`, ALICE, `Mine ${i}.`, PHOTO) }));
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: many })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await row(page, 'profile').click();
  await expect(page.locator('[data-profile-tile]').first()).toBeInViewport();
  await page.waitForTimeout(600);
  const top = page.locator('[data-back-to-top]').filter({ visible: true }).last();
  await expect(top).toHaveCSS('opacity', '0');
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, 1500);
  await expect(top).toHaveCSS('opacity', '1');
  await top.click();
  await expect(top).toHaveCSS('opacity', '0');
  await expect(page.locator('[data-profile-avatar]').filter({ visible: true }).first()).toBeInViewport();
});

// Owner 2026-12-30: the profile's button, on Discover's pages and the search results too.
test('Explore, Feeds, Trends, People and the search results have the button back to the top; in a narrow page it does not cover the pill', async ({ page }) => {
  await openApp(page);
  const top = page.locator('[data-back-to-top]').first();
  const goDown = async (inside: string) => {
    await expect(page.locator(inside).filter({ visible: true }).first()).toBeInViewport();
    await expect(top).toHaveCSS('opacity', '0');
    await page.locator(inside).filter({ visible: true }).first().evaluate((el) => {
      const list = el.closest('.overflow-y-auto') as HTMLElement;
      (list.lastElementChild as HTMLElement).style.paddingBottom = '2500px';
      list.scrollTop = 900;
    });
    await expect(top).toHaveCSS('opacity', '1');
  };
  for (const [id, inside] of [['explore', '[data-explore-grid]'], ['feeds', '[data-section-title]'], ['trends', '[data-trends-band]'], ['people', '[data-people-pane] > *']]) {
    await row(page, id).click();
    await goDown(inside);
    if (id === 'explore') {
      const pill = page.getByRole('tablist', { name: 'Explore topics' });
      const apart = async () => { const b = (await top.boundingBox())!, t = (await pill.boundingBox())!; return b.x >= t.x + t.width || b.y + b.height <= t.y; };
      expect(await apart()).toBe(true);
      await page.setViewportSize({ width: 800, height: 900 });
      await page.waitForTimeout(400);
      expect(await apart()).toBe(true);
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    await top.click();
    await expect(top).toHaveCSS('opacity', '0');
  }
  await row(page, 'search').click();
  await page.getByRole('textbox', { name: 'Search' }).fill('mock');
  await page.keyboard.press('Enter');
  await goDown('[data-search-result]');
  await top.click();
  await expect(top).toHaveCSS('opacity', '0');
});

test('a username pill stands out the same: glass over a post, a cover and in comments, a bit lighter than a dark page', async ({ page }) => {
  await openApp(page);
  const look = (within: string) => page.locator(`${within} [data-username-pill] > div`).filter({ visible: true }).first();
  const over = 'rgba(0, 0, 0, 0.35)';
  await expect(look('[data-active]')).toHaveCSS('background-color', over);
  await openComments(page);
  await expect(look('[data-comment]')).toHaveCSS('background-color', over);
  await page.keyboard.press('Escape');
  await row(page, 'profile').click();
  await expect(look('[data-profile-name-row]')).toHaveCSS('background-color', over);
  await row(page, 'search').click();
  await page.getByRole('textbox', { name: 'Search' }).fill('mock');
  await page.keyboard.press('Enter');
  await expect(look('[data-search-result]')).toHaveCSS('background-color', /0\.13\)$/);
});

// Owner 2026-12-31 (docs/history/design/feeds/options-5.png, "4"): titles in the open; the one that has gone up is said in the header.
test('Discover → Feeds: the titles go up with the page and the header says small which part is on screen, with no arrows', async ({ page }) => {
  await openApp(page);
  await row(page, 'feeds').click();
  const titles = page.locator('[data-section-title]'), header = page.locator('[data-explore-header]');
  await expect(titles).toHaveCount(2);
  await expect(titles.getByRole('button')).toHaveCount(0);
  await page.waitForTimeout(900);
  const end = async () => { const b = (await header.boundingBox())!; return Math.round(b.y + b.height); };
  const rest = await end(), name = (id: string) => header.locator(`[data-feeds-name="${id}"]`);
  await expect(name('featured')).toHaveCSS('opacity', '0');
  expect((await titles.first().boundingBox())!.y).toBeGreaterThanOrEqual(rest - 1);
  // Small lists in the test: room to scroll.
  await page.addStyleTag({ content: '[data-section-title] + div { padding-bottom: 900px !important; }' });
  await page.waitForTimeout(500); // That room comes in 300 ms.
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, 300);
  await expect(name('featured')).toHaveCSS('opacity', '1');
  await expect.poll(end).toBe(rest + 28);
  await page.mouse.wheel(0, 900);
  await expect(name('popular')).toHaveCSS('opacity', '1');
  await expect(name('featured')).toHaveCSS('opacity', '0');
  // Another section or a search: the header as always; and as it was when coming back.
  await row(page, 'people').click();
  await expect.poll(end).toBe(rest);
  await row(page, 'feeds').click();
  await expect(name('popular')).toHaveCSS('opacity', '1');
  await page.locator('[data-section-title]').first().evaluate((el) => { el.closest('.overflow-y-auto')!.scrollTop = 0; });
  await expect(name('popular')).toHaveCSS('opacity', '0');
  await expect.poll(end).toBe(rest);
});

test('My feeds keeps its glass; every thumbnail has its border, and what the post says comes up under the pointer', async ({ page }) => {
  await openApp(page);
  await row(page, 'myfeeds').click();
  expect(await page.locator('[data-my-feeds]').evaluate((el) => getComputedStyle(el.closest('.sheet-place')!.firstElementChild!).backdropFilter)).toContain('blur');
  await page.keyboard.press('Escape');
  for (const [id, tiles] of [['explore', '[data-explore-grid] .desk-tile'], ['profile', '[data-profile-tile]']]) {
    await row(page, id).click();
    const tile = page.locator(tiles).filter({ visible: true, has: page.locator('[data-tile-words]') }).first();
    await expect(tile).toBeVisible();
    await page.mouse.move(5, 5);
    const frame = () => tile.evaluate((el) => { const c = getComputedStyle(el, '::after'); return [c.borderTopWidth, c.borderTopColor, c.boxShadow]; });
    // Fainter, and no shadow inside (owner 2026-12-31).
    expect(await frame()).toEqual(['1px', 'rgba(255, 255, 255, 0.07)', 'none']);
    const words = tile.locator('[data-tile-words]');
    await expect(words).toBeHidden();
    await tile.hover();
    await expect(words).toBeVisible();
    await expect(words).toContainText('photo');
    expect((await frame())[2]).toBe('none');
    // Above the likes, inside the tile.
    const [at, box] = [(await words.boundingBox())!, (await tile.boundingBox())!];
    expect(at.y + at.height).toBeLessThan(box.y + box.height - 20);
    expect(at.x).toBeGreaterThan(box.x);
    await page.mouse.move(5, 5);
    await expect(words).toBeHidden();
  }
});

test('Shift + ? lists the shortcuts; the keys open what they say, not while writing', async ({ page }) => {
  const { state } = await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
  const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await page.keyboard.press('Shift+?');
  await expect(list).toBeInViewport();
  await expect(list.locator('[data-shortcut="home"]')).toContainText('G');
  // Behind it nothing answers.
  await page.keyboard.press('n');
  await expect(page.locator('[data-composer]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  // The post.
  await page.keyboard.press('j');
  await expect(activeStage(page).getByText('A landscape photo.')).toBeInViewport();
  await page.keyboard.press('k');
  await expect(activeStage(page).getByText('A portrait photo with a caption')).toBeInViewport();
  await page.waitForTimeout(600);
  await page.keyboard.press('l');
  await expect.poll(() => state.writes.filter((w) => JSON.stringify(w).includes('app.bsky.feed.like')).length).toBe(1);
  await page.keyboard.press('b');
  await expect.poll(() => state.writes.some((w) => w.method === 'app.bsky.bookmark.createBookmark')).toBe(true);
  await page.keyboard.press('c');
  await expect(panel(page)).toBeInViewport();
  await page.keyboard.press('c');
  await expect(panel(page)).toHaveCount(0);
  await page.keyboard.press('r');
  await expect(activeStage(page).getByText('Repost or Quote')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Repost or Quote')).toHaveCount(0);
  await page.keyboard.press('s');
  await expect(page.locator('[role="dialog"][aria-modal="true"]').first()).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);
  // Enter and an arrow with nothing open: Enter is only for menus.
  await page.keyboard.press('Enter');
  await expect(row(page, 'home')).toHaveAttribute('aria-current', 'page');
  // What opens, and the places.
  await page.keyboard.press(',');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.keyboard.press('y');
  await expect(page.locator('[data-my-feeds]')).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.keyboard.press('g');
  await page.keyboard.press('s');
  await expect(page.locator('[data-library]')).toBeInViewport();
  for (const [key, id] of [['p', 'profile'], ['m', 'messages'], ['e', 'explore'], ['h', 'home']]) {
    await page.keyboard.press('g');
    await page.keyboard.press(key);
    await expect(row(page, id)).toHaveAttribute('aria-current', 'page');
  }
  await page.keyboard.press('n');
  await page.getByRole('button', { name: /skip/i }).click();
  await page.locator('[data-composer-text]').pressSequentially('gp, n?');
  await expect(page.locator('[data-composer-text]')).toHaveValue('gp, n?');
  await expect(row(page, 'home')).toHaveAttribute('aria-current', 'page');
  await expect(list).toHaveCount(0);
});

test('adding an account: the sign-in has the whole window, only an X; it goes back to where it was', async ({ page }) => {
  await openApp(page);
  await row(page, 'explore').click();
  await page.getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('button', { name: 'Add another account' }).click();
  const screen = page.locator('[data-add-account-screen]');
  await expect(screen.getByPlaceholder('alice.bsky.social')).toBeVisible();
  expect(await screen.boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
  await expect(page.locator('[data-sidebar]')).toHaveCount(0);
  const x = page.getByRole('button', { name: 'Cancel adding account' });
  await expect(x).toHaveCount(1);
  await x.click();
  await expect(screen).toHaveCount(0);
  await expect(row(page, 'explore')).toHaveAttribute('aria-current', 'page');
});

test('a photo opened from the comments is as big as the window allows; it and a reply\'s menu cover the columns and their edges', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const answer = mockPost('answer', BOB, 'Look at this', { $type: 'app.bsky.embed.images#view', images: [1, 2].map(() => ({ thumb: 'https://img.mock.test/landscape.svg', fullsize: 'https://img.mock.test/landscape.svg', alt: '', aspectRatio: { width: 1600, height: 900 } })) });
  const root = mockPost('portrait', BOB, 'A portrait photo with a caption');
  const node = (post: unknown, replies: unknown[] = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, replies });
  await page.route(/app\.bsky\.feed\.getPostThread/, (r) => r.fulfill(reply({ thread: node(root, [node(answer)]) })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
  await openComments(page);
  const edge = page.locator('[data-column-handle]').first();
  await expect(edge).toBeVisible();
  // Another column beside it: what is opened from the comments covers everything, the edges and that one too (owner 2026-12-29).
  await edge.locator('[data-column-pin]').press('Enter');
  await row(page, 'notifications').click();
  await expect(page.locator('[data-column-handle].absolute')).toHaveCount(2);
  await page.waitForTimeout(400);
  const uncovered = (selector: string) => page.evaluate((sel) => {
    const boxes = [...document.querySelectorAll('[data-column-handle].absolute, [data-side-panel], [data-sidebar]')].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
    return boxes.filter((r) => !document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(sel)).length;
  }, selector);
  await page.locator('[data-comment]').first().getByRole('button', { name: 'More options' }).click();
  await expect(page.locator('[data-reply-menu]')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await uncovered('.sheet-place:has([data-reply-menu])')).toBe(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/reply-menu.png` });
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-reply-menu]')).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await page.locator('[data-reply-thumb]').first().click();
  const viewer = page.locator('[data-media-viewer]');
  const photo = viewer.locator('img').first();
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(1000);
  const b = (await photo.boundingBox())!;
  expect(b.width / b.height).toBeCloseTo(16 / 9, 1);
  expect(b.y + b.height).toBeLessThan(860);
  expect(await uncovered('[data-media-viewer]')).toBe(0);
  // The arrows change its photo, not the post behind.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('[data-viewer-count]')).toHaveText('2 / 2');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(edge).toBeVisible();
  await expect(activeStage(page).getByText('A portrait photo with a caption')).toBeInViewport();
});

test('My feeds has small round buttons: edit and side mode at the left, close at the right', async ({ page }) => {
  await openApp(page);
  await row(page, 'myfeeds').click();
  const sheet = page.locator('[data-my-feeds]');
  await page.waitForTimeout(500);
  const at = async (name: string) => (await sheet.getByRole('button', { name, exact: true }).boundingBox())!.x;
  expect(await at('Manage')).toBeLessThan(await at('Move to the side'));
  expect(await at('Move to the side')).toBeLessThan(720);
  expect(await at('Close')).toBeGreaterThan(850);
  await expect(sheet.getByRole('button', { name: 'Done' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Manage' }).click();
  await expect(sheet.getByRole('button', { name: 'Save' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveCount(0);
});

const landscape = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/landscape.svg', fullsize: 'https://img.mock.test/landscape.svg', alt: '', aspectRatio: { width: 1600, height: 900 } }] };
const clip = (width: number, height: number, declared = true) => ({ $type: 'app.bsky.embed.video#view', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: 'https://img.mock.test/v.svg', ...(declared ? { aspectRatio: { width, height } } : {}) });
const feedOf = (page: Page, posts: unknown[]) => page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: posts.map((post) => ({ post })) })));
const cardBox = async (page: Page) => (await activeStage(page).locator('[data-post-card]').boundingBox())!;

test('full screen and a resized window stay on the same post', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  await feedOf(page, Array.from({ length: 20 }, (_, i) => mockPost(`p${i}`, BOB, `Post number ${i}.`, landscape)));
  await page.goto('/');
  await expect(activePost(page)).toContainText('Post number 0.');
  await page.waitForTimeout(1000);
  for (let i = 1; i <= 6; i++) { await page.keyboard.press('j'); await expect(activeStage(page).getByText(`Post number ${i}.`)).toBeInViewport(); await page.waitForTimeout(500); }
  for (const [width, height] of [[1920, 1300], [1440, 800], [1920, 1400], [1300, 600]]) {
    await page.keyboard.press(height > 1000 ? 'f' : 'Escape');
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    const at = await page.evaluate(() => { const feed = document.querySelector('[data-post-stage] [data-active]')!.closest('.snap-y')!; return [feed.scrollTop / feed.clientHeight, [...feed.children].findIndex((c) => c.querySelector('[data-active]'))]; });
    expect(at).toEqual([6, 6]);
  }
});

test('a video has its own shape, whole; a wide one in the middle of the page, using its width', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  // The last one says no shape: its first picture (a square here) tells it, before it is reached.
  const shapes: [string, number][] = [['nine', 9 / 16], ['four', 4 / 5], ['wide', 16 / 9], ['none', 1]];
  await feedOf(page, [mockPost('nine', BOB, 'nine', clip(900, 1600)), mockPost('four', BOB, 'four', clip(800, 1000)), mockPost('wide', BOB, 'wide', clip(1600, 900)), mockPost('none', BOB, 'none', clip(0, 0, false))]);
  await page.goto('/');
  await expect(activePost(page)).toContainText('nine');
  await page.waitForTimeout(1200);
  for (const [name, shape] of shapes) {
    if (name !== 'nine') { await page.keyboard.press('j'); await expect(activePost(page)).toContainText(name); await page.waitForTimeout(700); }
    const b = await cardBox(page);
    expect(b.width / b.height).toBeCloseTo(shape, 1);
    // Tall: right under the feed pill. Wide: in the middle, and only an arrow's room between it and the menu.
    if (shape < 1) expect(Math.round(b.y)).toBe(60);
    if (name === 'wide') {
      expect(Math.abs(b.y + b.height / 2 - 450)).toBeLessThanOrEqual(1);
      const menu = (await page.locator('[data-sidebar]').boundingBox())!;
      expect(Math.round(b.x - (menu.x + menu.width))).toBe(12 + 46);
      expect(Math.round(1440 - (b.x + b.width))).toBe(72);
    }
    await expect(activePost(page).locator('video')).toHaveClass(/object-contain/);
  }
});

test('in a thread the box changes shape together with the slide, and the words keep their size', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  const first = mockPost('clip', BOB, 'An upright video.', clip(900, 1600));
  const second = mockPost('words', BOB, 'Only words here.', undefined, 29);
  const ref = { uri: first.uri, cid: first.cid };
  (second.record as Record<string, unknown>).reply = { root: ref, parent: ref };
  first.replyCount = 1;
  const node = (post: unknown, replies: unknown[] = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, replies });
  await feedOf(page, [first]);
  await page.route(/app\.bsky\.feed\.getPostThread/, (r) => r.fulfill(reply({ thread: node(first, [node(second)]) })));
  await page.goto('/');
  await expect(page.locator('[data-thread-dots]').first()).toBeVisible();
  await page.waitForTimeout(1000);
  const move = (key: string) => page.evaluate((k) => new Promise<{ t: number; w: number; gap: number; size: string }[]>((done) => {
    const seen: { t: number; w: number; gap: number; size: string }[] = [];
    window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    const start = performance.now();
    const look = () => {
      const card = document.querySelector('[data-active]')!.closest('[data-post-card]')!, words = card.querySelector('[data-text-size]');
      const b = card.getBoundingClientRect(), slide = card.querySelector('[data-thread-slide]')!.getBoundingClientRect();
      const peek = [...card.querySelectorAll('[data-thread-peek]')].map((p) => p.getBoundingClientRect())[0];
      // The two posts always touch: one's edge is the other's.
      const gap = peek ? Math.min(Math.abs(peek.left - slide.right), Math.abs(slide.left - peek.right)) : 0;
      seen.push({ t: performance.now() - start, w: b.width, gap, size: words?.getAttribute('data-text-size') ?? '' });
      if (performance.now() - start < 900) requestAnimationFrame(look); else done(seen);
    };
    requestAnimationFrame(look);
  }), key);
  for (const key of ['ArrowRight', 'ArrowLeft']) {
    const seen = await move(key);
    const from = seen[0].w, to = seen.at(-1)!.w;
    expect(Math.abs(to - from)).toBeGreaterThan(400);
    const done = (w: number) => Math.abs(w - from) / Math.abs(to - from);
    // On its way while the post slides, always forward, no jump, and there with it.
    expect(seen.find((s) => done(s.w) > 0.1)!.t).toBeLessThan(200);
    expect(seen.find((s) => done(s.w) > 0.99)!.t).toBeLessThan(560);
    seen.slice(1).forEach((s, i) => expect(done(s.w)).toBeGreaterThanOrEqual(done(seen[i].w) - 0.01));
    expect(seen.filter((s) => done(s.w) > 0.05 && done(s.w) < 0.95).length).toBeGreaterThan(3);
    expect(Math.max(...seen.map((s) => s.gap))).toBeLessThan(2);
    expect(new Set(seen.map((s) => s.size).filter(Boolean)).size).toBe(1);
  }
});

test('Settings: side button at the left, name in the middle, X at the right; as a column it stays after an action', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('skyreels_side_settings', '1'));
  await openApp(page);
  await row(page, 'settings').click();
  const sheet = page.locator('[data-side-sheet]:has([data-side-mode])');
  await page.waitForTimeout(500);
  await expect(sheet.getByRole('button', { name: 'Done' })).toHaveCount(0);
  const mid = async (l: ReturnType<Page['locator']>) => { const b = (await l.boundingBox())!; return b.x + b.width / 2; };
  const middle = await mid(sheet);
  expect(Math.abs(await mid(sheet.getByRole('heading', { name: 'Settings', exact: true })) - middle)).toBeLessThan(1.5);
  expect(await mid(sheet.locator('[data-side-mode]'))).toBeLessThan(middle - 100);
  expect(await mid(sheet.getByRole('button', { name: 'Close', exact: true }))).toBeGreaterThan(middle + 100);
  await sheet.getByText('Edit Profile').first().click();
  await expect(page.getByRole('button', { name: /^save$/i }).first()).toBeInViewport();
  await expect(sheet).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expect(sheet).toBeInViewport();
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(sheet).toHaveCount(0);
});

test('the Library keeps its tabs in the middle, whichever is chosen', async ({ page }) => {
  await openApp(page);
  await row(page, 'Saved').click();
  const tabs = page.locator('[data-library]').getByRole('tablist');
  for (const name of ['Saved', 'Likes', 'Lists', 'History']) {
    await tabs.getByRole('tab', { name }).click();
    await page.waitForTimeout(500);
    const t = (await tabs.boundingBox())!, d = (await page.locator('[data-library]').boundingBox())!;
    expect(Math.abs(t.x + t.width / 2 - (d.x + d.width / 2))).toBeLessThan(1.5);
  }
});

test('Discover: nothing shows between the header and the band of Trends while scrolling', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  await page.route(/getTrends\b/, (r) => r.fulfill(reply({ trends: Array.from({ length: 40 }, (_, i) => ({ topic: `t${i}`, displayName: `Topic number ${i}`, link: '/x', startedAt: NOW, postCount: 100 + i, actors: [] })) })));
  await page.goto('/');
  await expect(activePost(page)).toBeVisible();
  /** What is painted at each px under the header, down to the first band's end: only bands. */
  const between = (band: string) => page.evaluate((b) => {
    const head = document.querySelector('[data-explore-header]')!.getBoundingClientRect();
    return Array.from({ length: 24 }, (_, i) => document.elementFromPoint(head.left + 200, head.bottom + 0.5 + i)?.closest(b)).filter((e) => !e).length;
  }, band);
  await row(page, 'trends').click();
  await expect(page.getByText('Topic number 0')).toBeVisible();
  await page.waitForTimeout(600);
  await page.mouse.move(810, 520);
  for (let i = 0; i < 12; i++) { expect(await between('[data-trends-band]')).toBe(0); await page.mouse.wheel(0, 25); await page.waitForTimeout(40); }
  await expect(page.getByText('Topic number 0')).not.toBeInViewport();
  expect(await page.locator('[data-trends-band]').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(10, 12, 14, 0.15)');
  // Frosted glass: what goes under is blurred, not read (owner 2026-12-28).
  await expect(page.locator('[data-trends-band]')).toHaveCSS('backdrop-filter', 'blur(20px)');
  expect(await page.locator('[data-bar-blur]').evaluate((el) => getComputedStyle(el, '::before').backdropFilter)).toBe('blur(20px)');
});

test('Search is as see-through as Explore, and what is behind it is hidden', async ({ page }) => {
  await openApp(page);
  await row(page, 'search').click();
  await page.getByRole('textbox', { name: 'Search' }).fill('mock');
  await page.keyboard.press('Enter');
  const panel = page.locator('[data-search-panel]');
  await expect(panel.getByText('Alice Mock').first()).toBeVisible();
  const solid = await panel.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().height > innerHeight * 0.7 && !['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(e).backgroundColor)).length);
  expect(solid).toBe(0);
  await expect(page.locator('[data-explore-grid]')).toBeHidden();
});

test('a profile that scrolls: its bar is the phone\'s frosted glass, with a straight lit edge', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 620 });
  await openApp(page);
  await row(page, 'profile').click();
  const bar = page.locator('[data-profile-bar]').filter({ visible: true });
  await expect(bar.locator('xpath=..').getByText('Alice Mock').first()).toBeVisible();
  await page.mouse.move(900, 400);
  await expect(async () => { await page.mouse.wheel(0, 80); await expect(bar).toHaveAttribute('data-glass', 'true', { timeout: 300 }); }).toPass();
  const glass = bar.locator('[data-bar-glass]');
  await expect(glass).toHaveCSS('opacity', '1');
  await expect(glass).toHaveCSS('backdrop-filter', 'blur(20px)');
  await expect(glass).toHaveCSS('border-bottom-left-radius', '0px');
  await expect(glass).toHaveCSS('box-shadow', /inset/);
});

// Owner 2026-12-30: the headers of the phone version, with their transparency, on big screens too.
test('Explore has no header strip at its top, and the phone\'s glass with its lit edge once scrolled', async ({ page }) => {
  await openApp(page);
  await row(page, 'explore').click();
  const header = page.locator('[data-explore-header]'), grid = page.locator('[data-explore-grid]');
  await expect(grid).toBeInViewport();
  const blur = () => header.locator('[data-bar-blur]').evaluate((el) => getComputedStyle(el, '::before').opacity);
  await expect.poll(blur).toBe('0');
  await expect(header).toHaveCSS('box-shadow', 'none');
  await grid.evaluate((el) => { el.style.paddingBottom = '1500px'; el.closest('.overflow-y-auto')!.scrollTop = 60; });
  await expect.poll(blur).toBe('1');
  await expect(header).toHaveCSS('box-shadow', /inset/);
  await expect(page.getByRole('tablist', { name: 'Discover' })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.6)');
});

test('Search: the posts as a gallery use the whole width', async ({ page }) => {
  await openApp(page);
  await row(page, 'search').click();
  await page.getByRole('textbox', { name: 'Search' }).fill('photo');
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Posts' }).click();
  await page.getByRole('button', { name: 'Show as grid' }).click();
  const grid = page.locator('[data-search-grid]');
  const columns = () => grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  await expect(grid).toBeVisible();
  expect((await grid.boundingBox())!.width).toBeGreaterThan(1100);
  expect(await columns()).toBeGreaterThanOrEqual(7);
  await row(page, 'notifications').click();
  await page.waitForTimeout(500);
  expect(await columns()).toBeLessThan(6);
});

test('the emoji drawer of the composer as a column is round and fills by itself', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('skyreels_side_composer', '1'));
  await openApp(page);
  await row(page, 'new').click();
  await page.getByRole('button', { name: /skip/i }).click();
  await page.getByRole('button', { name: 'Emoji', exact: true }).click();
  await page.waitForTimeout(700);
  expect(await page.locator('[data-emoji-categories]').locator('..').evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('28px');
  // Light: only its veil, header and names blur; it fills by itself with nothing moving, and a category is where its icon goes.
  const drawer = page.locator('[data-emoji-drawer]');
  expect(await drawer.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((x) => getComputedStyle(x).backdropFilter !== 'none' && !x.matches('h3, [data-emoji-header]')).length)).toBe(0);
  await expect.poll(() => drawer.locator('[data-emoji-grid]:empty').count()).toBe(0);
  await drawer.getByRole('tab', { name: 'Flags' }).click();
  await page.waitForTimeout(300);
  const flags = (await drawer.locator('[data-emoji-category="Flags"]').boundingBox())!, head = (await drawer.locator('[data-emoji-header]').boundingBox())!;
  expect(Math.abs(flags.y - (head.y + head.height))).toBeLessThan(4);
});

test('Search: the gallery asks for more posts while there is empty room under it, each page once', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await mockBluesky(page, { trueShapes: true });
  const asked: string[] = [];
  // Five pages of 25; the sixth fails.
  await page.route(/app\.bsky\.feed\.searchPosts/, (r) => {
    const cursor = new URL(r.request().url()).searchParams.get('cursor') ?? '0', n = Number(cursor);
    if (n) asked.push(cursor);
    if (n >= 5) return r.fulfill({ ...reply({ error: 'x', message: 'x' }), status: 500 });
    return r.fulfill(reply({ cursor: String(n + 1), posts: Array.from({ length: 25 }, (_, i) => mockPost(`s${n}x${i}`, BOB, `Found ${n} ${i}`, landscape)) }));
  });
  await page.goto('/');
  await expect(activePost(page)).toBeVisible();
  await row(page, 'search').click();
  await page.getByRole('textbox', { name: 'Search' }).fill('photo');
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Posts' }).click();
  await page.getByRole('button', { name: 'Show as grid' }).click();
  const results = page.locator('[data-search-results]');
  const room = () => results.evaluate((el) => el.scrollHeight - el.clientHeight);
  // Nothing was scrolled.
  await expect.poll(room).toBeGreaterThan(300);
  await page.waitForTimeout(800);
  const before = asked.length;
  expect(new Set(asked).size).toBe(before);
  await results.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect.poll(() => asked.length).toBeGreaterThan(before);
  // A page that fails is not asked for over and over.
  await results.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(2500);
  expect(asked.filter((c) => c === '5').length).toBeLessThan(5);
});

const shownPost = (page: Page) => page.evaluate(() => { const feed = document.querySelector('[data-post-stage] [data-active]')!.closest('.snap-y')!; return Math.round(feed.scrollTop / feed.clientHeight); });
const focused = (page: Page) => page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '').trim());

test('L shows the heart; + and - show their faces over the post and reach the feed', async ({ page }) => {
  const { state } = await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
  const heart = activeStage(page).locator('.animate-heart-beat');
  await page.keyboard.press('l');
  await expect(heart).toBeVisible();
  await expect(heart).toHaveCount(0);
  // Taking it back has no heart.
  await page.keyboard.press('l');
  await page.waitForTimeout(150);
  await expect(heart).toHaveCount(0);
  const events = () => state.writes.filter((w) => w.method === 'app.bsky.feed.sendInteractions').flatMap((w) => (w.body as { interactions: { event: string }[] }).interactions.map((i) => i.event.split('#')[1]));
  await page.keyboard.press('+');
  await expect(activeStage(page).locator('[data-feedback-face="more"]')).toBeInViewport();
  await expect.poll(events).toContain('requestMore');
  await expect(page.locator('[data-feedback-face]')).toHaveCount(0);
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.keyboard.press('-');
  await expect(activeStage(page).locator('[data-feedback-face="less"]')).toBeInViewport();
  await expect.poll(events).toContain('requestLess');
  // As in the menu, the post leaves.
  await expect(activePost(page).getByText('A landscape photo.')).toBeVisible();
  // A feed that doesn't listen (Following): it says so, and nothing is shown or sent.
  await page.getByRole('button', { name: 'Following', exact: true }).first().click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('+');
  await expect(page.getByText(/This feed isn't taking|It isn't for your own posts/)).toBeVisible();
  await expect(page.locator('[data-feedback-face]')).toHaveCount(0);
});

test('what a key opens is gone through with the arrows; the feed waits until it is closed', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
  const start = await shownPost(page);
  const press = async (...keys: string[]) => { for (const k of keys) await page.keyboard.press(k); };
  // Repost or Quote.
  await press('r');
  await expect.poll(() => focused(page)).toBe('Repost');
  await press('ArrowDown');
  expect(await focused(page)).toBe('Quote Post');
  await press('ArrowDown', 'ArrowDown', 'ArrowRight', 'j');
  expect(await focused(page)).toBe('Cancel');
  await press('ArrowUp');
  expect(await focused(page)).toBe('Quote Post');
  await page.waitForTimeout(500);
  expect(await shownPost(page)).toBe(start);
  await press('Escape');
  await expect(page.getByText('Repost or Quote')).toHaveCount(0);
  await press('ArrowDown');
  await expect.poll(() => shownPost(page)).toBe(start + 1);
  await page.waitForTimeout(700);
  await press('ArrowUp');
  await expect.poll(() => shownPost(page)).toBe(start);
  await page.waitForTimeout(700);
  // The three-dot menu.
  const menu = page.getByRole('dialog', { name: 'Post options' });
  await press('.');
  await expect.poll(() => focused(page)).toBe('Save');
  await press('ArrowRight');
  expect(await focused(page)).toBe('Translate');
  await press('ArrowLeft', 'ArrowDown', 'ArrowDown');
  expect(await focused(page)).toBe('Show more like this');
  await press('ArrowRight');
  expect(await focused(page)).toBe('Show less like this');
  for (let i = 0; i < 9; i++) await press('ArrowDown');
  expect(await focused(page)).toBe('Report post');
  // Only the menu moves, never the page behind it.
  expect(await page.evaluate(() => [...document.querySelectorAll('.overflow-hidden')].filter((el) => el.scrollTop && el.contains(document.querySelector('[data-sidebar]'))).length)).toBe(0);
  expect((await page.locator('[data-sidebar]').boundingBox())!.y).toBe(12);
  // Enter chooses, and what it opens is gone through too.
  await press('Enter');
  const report = page.getByRole('dialog', { name: /report/i });
  await expect(report).toBeInViewport();
  await expect.poll(() => report.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await press('Escape');
  await expect(report).toHaveCount(0);
  // Closed with Escape, the feed answers at once; closed with the mouse, too.
  await press('.');
  await expect.poll(() => focused(page)).toBe('Save');
  expect(await shownPost(page)).toBe(start);
  await press('Escape', 'ArrowDown');
  await expect.poll(() => shownPost(page)).toBe(start + 1);
  await page.waitForTimeout(700);
  await press('.');
  await expect(menu).toBeInViewport();
  await page.waitForTimeout(500);
  await page.mouse.click(1300, 200);
  await press('ArrowUp');
  await expect.poll(() => shownPost(page)).toBe(start);
  await page.waitForTimeout(700);
  // Share, the author's card, the accounts.
  for (const key of ['s', 'u', 'a']) {
    await press(key);
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-with-keys]')), key).toBe(true);
    const was = await focused(page);
    await press('ArrowDown', 'ArrowDown');
    expect(await focused(page), key).not.toBe(was);
    await press('Escape');
    await page.waitForTimeout(600);
  }
  expect(await shownPost(page)).toBe(start);
});

test('Escape goes back in the page first, then closes the column beside it; the column being used goes first', async ({ page }) => {
  await mockBluesky(page, { trueShapes: true, library: true });
  const many = Array.from({ length: 9 }, (_, i) => ({ post: mockPost(`b${i}`, BOB, `Bob's post ${i}.`, { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 900, height: 1600 } }] }) }));
  await page.route(/app\.bsky\.feed\.getAuthorFeed/, (r) => r.fulfill(reply({ feed: many })));
  await page.goto('/');
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1000);
  const library = page.locator('[data-library]'), card = page.locator('[data-user-card]'), post = page.getByText("Bob's post 6.").and(page.locator(':not([data-tile-words])')).filter({ visible: true }); // Not the thumbnail's words, under the pointer.
  const profile = page.locator('[data-profile-tab-content]');
  const escape = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); };
  const openProfile = async () => {
    await page.keyboard.press('u');
    await page.locator('[data-user-card] [data-profile-avatar]').click();
    await expect(profile).toBeInViewport();
    await expect(card).toHaveCount(0);
  };
  const openPost = async () => { await page.locator('[data-profile-tile]').nth(6).click(); await expect(post.first()).toBeInViewport(); };
  const openLibrary = async () => { await row(page, 'Saved').click(); await expect(library).toBeInViewport(); await page.waitForTimeout(400); };

  // The column was there before: post, profile, column.
  await openLibrary();
  // The card over the page closes before all of it.
  await page.keyboard.press('u');
  await expect(card).toBeInViewport();
  await page.waitForTimeout(500);
  await escape();
  await expect(card).toHaveCount(0);
  await expect(library).toBeInViewport();
  await openProfile();
  await openPost();
  await escape();
  await expect(post).toHaveCount(0);
  await expect(profile).toBeInViewport();
  await expect(library).toBeInViewport();
  await escape();
  await expect(profile).not.toBeInViewport();
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeInViewport();
  await expect(library).toBeInViewport();
  await escape();
  await expect(library).toHaveCount(0);

  // Opened after them: the same.
  await openProfile();
  await openPost();
  await openLibrary();
  await escape();
  await expect(post).toHaveCount(0);
  await expect(library).toBeInViewport();
  // Clicked: now it is the column that closes, and the profile stays.
  await library.click({ position: { x: 200, y: 500 } });
  await escape();
  await expect(library).toHaveCount(0);
  await expect(profile).toBeInViewport();
  await escape();
  await expect(activePost(page).getByText('A portrait photo with a caption')).toBeInViewport();

  // A post opened in Explore closes too, before the column.
  await row(page, 'explore').click();
  await page.locator('[data-explore-grid] [role="button"], [data-explore-grid] button').first().click();
  await expect(activeStage(page)).toBeInViewport();
  await openLibrary();
  await escape();
  await expect(page.locator('[data-explore-grid]')).toBeInViewport();
  await expect(library).toBeInViewport();
  await escape();
  await expect(library).toHaveCount(0);
});
