import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB, NOW } from './mockBluesky';

// The big-screen layout (docs/specs/desktop.md): the menu always in sight, the post as a card with its buttons
// beside it, comments and notifications as panels at the right, the conversations beside the chat.

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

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
  // Never narrower than 320 px, and the other panels share the width.
  await dragHandle(page, 'Resize the panel', 600);
  expect(await width()).toBe(320);
  await row(page, 'Saved').click();
  await page.waitForTimeout(400);
  expect((await box(page, '[data-library]')).width).toBe(320);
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
  await openApp(page);
  await row(page, 'Saved').click();
  const library = page.locator('[data-library]');
  await expect(library).toBeInViewport();
  await page.waitForTimeout(400);
  const sheet = await box(page, '[data-library]'), card = await box(page, '[data-post-card]');
  expect(sheet.x + sheet.width).toBe(1440 - 12);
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

test('a photo is always whole: no pan, no full screen', async ({ page }) => {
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
  await page.waitForTimeout(1800);
  await page.mouse.up();
  await expect(activeStage(page).getByRole('button', { name: 'More options' })).toBeVisible();
  await expect(page.locator('div[class*="z-[500]"]')).toHaveCount(0);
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
  await expect(page.locator('div[class*="z-[500]"]')).toBeVisible();
  await page.waitForTimeout(2500);
  await page.mouse.up();
  await expect(page.locator('div[class*="z-[500]"]')).toBeVisible();
  await row(page, 'explore').click();
  await expect(page.locator('div[class*="z-[500]"]')).toHaveCount(0);
  await expect(page.getByRole('tablist', { name: 'Discover' })).toBeInViewport();
  await expect.poll(() => page.locator('[data-explore-header]').evaluate((el) => getComputedStyle(el.parentElement!).opacity)).toBe('1');
});

test('in a thread, a text post keeps the shape of the video before it; the video has one sound button', async ({ page }) => {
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
  expect(await card()).toEqual(before);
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
  const words = (await activeStage(page).locator('[data-post-below]').boundingBox())!;
  expect(words.y).toBeGreaterThanOrEqual(card.y + card.height);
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
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(like.x);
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

test('comments close with the post they belong to; only one panel at the right', async ({ page }) => {
  await openApp(page);
  await openComments(page);
  await expect(panel(page)).toBeVisible();
  await row(page, 'notifications').click();
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeInViewport();
  await expect(panel(page)).toHaveCount(0);
  await openComments(page);
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close notifications' })).not.toBeInViewport();
  await row(page, 'explore').click();
  await expect(panel(page)).toHaveCount(0);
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

test('profile: tabs with names on top, more columns; a post opened there goes back to it', async ({ page }) => {
  await openApp(page);
  await row(page, 'profile').click();
  const tiles = page.locator('[data-profile-tile]');
  await expect(tiles.nth(3)).toBeInViewport();
  const tops = await tiles.evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  const tabs = page.getByRole('tablist', { name: 'Profile tabs' });
  expect((await tabs.boundingBox())!.y).toBeLessThan(tops[0]);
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
