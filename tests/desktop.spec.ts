import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB, NOW } from './mockBluesky';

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
  await mockBluesky(page);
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

test('folding the menu moves nothing else, and is remembered', async ({ page }) => {
  await openApp(page);
  const places = async () => [await box(page, '[data-post-card]'), await box(page, 'button[aria-haspopup="listbox"]'), await box(page, '[data-side-row="home"] svg')];
  const before = await places();
  await page.locator('[data-sidebar-toggle]').click();
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
  await page.waitForTimeout(500);
  expect((await box(page, '[data-sidebar]')).width).toBeLessThan(80);
  expect(await places()).toEqual(before);
  await page.reload();
  await expect(page.locator('[data-sidebar="compact"]')).toBeVisible();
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
  expect(card.height / card.width).toBeCloseTo(16 / 9, 1);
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
  await activeStage(page).getByRole('button', { name: 'Next photo' }).click();
  await expect(photo(2)).toBeVisible();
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
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(tiles.first()).toBeInViewport();
});

test('messages: the conversations beside the chat; changing chat leaves nothing of the last one', async ({ page }) => {
  await mockBluesky(page);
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
  const chat = page.locator('[data-messages-panels] > div').nth(1);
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
