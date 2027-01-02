import { test, expect, type Page } from '@playwright/test';
import { ALICE, BOB, mockBluesky, mockPost } from './mockBluesky';

// The app without an account (owner 2027-01-02, docs/specs/signed-out.md): it opens on Discover, everything public is there, and what
// needs an account asks to sign in.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const open = async (page: Page, address = '/', options = {}) => {
  page.setDefaultTimeout(9000);
  const asked = await mockBluesky(page, { accounts: [], ...options });
  await page.goto(address);
  return asked;
};
const posts = (page: Page) => expect(page.getByText('A portrait photo with a caption').first()).toBeInViewport();
const ask = (page: Page) => page.locator('[data-sign-in]');
const asks = async (page: Page, title: string) => {
  await expect(ask(page)).toBeInViewport();
  await expect(ask(page)).toHaveAccessibleName(title);
};
/** A button at the side of the post on screen. */
const action = (page: Page, icon: string) => page.locator(`button:has(svg.lucide-${icon})`).filter({ visible: true }).first();
/** Closed with a tap outside it, which the one after waits for. */
const close = async (page: Page) => { await page.mouse.click(5, 80); await expect(ask(page)).toHaveCount(0); };

test('the app opens on Discover, with its feeds in their order, and nothing that needs an account is asked for', async ({ page }) => {
  const refused = await open(page);
  await posts(page);
  const first = page.locator('[data-first-feed]');
  await expect(first).toHaveText('Discover');
  // Once to go to it, once more for the others.
  const second = page.getByRole('button', { name: /Catch Up/ }).first();
  await second.click();
  await posts(page);
  await second.click();
  await expect(page.getByRole('option')).toHaveText([/Catch Up/, /What's Hot Classic/, /Bluesky Team/]);
  await expect(page.getByText('Following', { exact: true })).toHaveCount(0);
  await page.getByRole('option').nth(1).click();
  await expect(page.getByRole('button', { name: /What's Hot Classic/ }).first()).toBeVisible();
  await page.getByRole('button', { name: /What's Hot Classic/ }).first().click();
  await page.getByText('Manage feeds', { exact: false }).filter({ visible: true }).first().click();
  await asks(page, 'Sign in to choose your feeds');
  expect([...refused]).toEqual([]);
});

test('on a phone the logo takes the bell\'s place, and New post, Messages and Profile are off: each asks to sign in', async ({ page }) => {
  await open(page);
  await posts(page);
  await expect(page.getByRole('button', { name: /notifications/i })).toHaveCount(0);
  await page.locator('[data-logo-button]').click();
  await asks(page, 'Sign in to SkyReels');
  await close(page);
  const off = page.locator('[data-dock-off]');
  await expect(off).toHaveCount(3);
  for (const [i, title] of ['Sign in to post', 'Sign in to message', 'Sign in to have a profile'].entries()) {
    await off.nth(i).click();
    await asks(page, title);
    await close(page);
  }
});

test('the side menu keeps only Discover, the box to sign in and Settings', async ({ page }) => {
  await open(page);
  await posts(page);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  const menu = page.locator('div.absolute').filter({ has: page.locator('[data-sign-in-box]') }).last();
  await expect(menu.locator('[data-sign-in-box]')).toBeInViewport();
  for (const name of ['Explore', 'Feeds', 'Trends', 'People', 'Search', 'Settings']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
  for (const name of ['My Feeds', 'Notifications', 'Saved', 'History', 'Profile']) await expect(menu.getByText(name, { exact: true })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Sign in' }).click();
  await asks(page, 'Sign in to SkyReels');
});

test('like, repost and the post menu ask to sign in; translating, copying and the playback options don\'t', async ({ page }) => {
  await open(page);
  await posts(page);
  await action(page, 'heart').click();
  await asks(page, 'Sign in to like');
  await close(page);
  await expect(page.getByText('345', { exact: true }).first()).toBeVisible(); // not counted
  await action(page, 'repeat').click();
  await asks(page, 'Sign in to repost');
  await close(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  const menu = page.getByRole('dialog', { name: 'Post options' });
  await menu.getByText('Save', { exact: true }).click();
  await asks(page, 'Sign in to save');
  await close(page);
  await menu.getByText('Report post').click();
  await asks(page, 'Sign in to choose what you see');
  await close(page);
  for (const name of ['Translate', 'Copy text', 'Full screen']) await expect(menu.getByRole('button', { name }).first()).toHaveCSS('opacity', '1');
  await menu.getByText('Copy text').click();
  await expect(menu).toHaveCount(0);
  await expect(ask(page)).toHaveCount(0);
});

test('comments are read, and answering or liking one asks to sign in, saying whom it goes to', async ({ page }) => {
  await open(page, '/', { nestedReplies: true });
  await posts(page);
  await action(page, 'message-circle').click();
  await expect(page.getByText('First mock reply.')).toBeVisible();
  await expect(page.locator('#comment-input')).toHaveCount(0);
  await page.getByRole('button', { name: 'Like comment' }).first().click();
  await asks(page, 'Sign in to like');
  await close(page);
  await page.locator('[data-sign-in-to-reply]').click();
  await asks(page, 'Sign in to comment');
  await expect(ask(page)).toContainText('Your comment goes to Bob Mock on Bluesky.');
});

test('the search finds people and feeds and says that posts need an account; Follow asks to sign in', async ({ page }) => {
  const refused = await open(page, '/search?q=bob');
  const results = page.locator('[data-search-results]');
  await expect(results.getByText('Bob Mock').first()).toBeVisible();
  await expect(results.getByText('Mock Photos').first()).toBeVisible();
  const card = page.locator('[data-posts-need-account]');
  await expect(card).toContainText('Posts need an account');
  await page.getByRole('radio', { name: 'Posts' }).click();
  await expect(card).toBeVisible();
  await expect(page.getByText('No posts for')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Users' }).or(page.getByRole('radio', { name: 'People' })).click();
  await expect(card).toHaveCount(0);
  await results.getByRole('button', { name: /^Follow/ }).first().click();
  await asks(page, 'Sign in to follow');
  expect([...refused]).toEqual([]);
});

test('People has starter packs and suggested accounts, more of both, and none of what I would know of them', async ({ page }) => {
  const refused = await open(page, '/people');
  const pane = page.locator('[data-people-pane]');
  await expect(pane.getByText('Photo walk crew')).toBeVisible();
  await expect(pane.getByText('Nora Lens', { exact: true })).toBeVisible();
  await expect(pane.locator('[data-follows-you], [data-known-followers]')).toHaveCount(0);
  await pane.locator('[data-follow]').first().click();
  await asks(page, 'Sign in to follow');
  expect([...refused]).toEqual([]);
});

test('Settings: the card signs in, what is kept in the account is off and what is kept on the device works', async ({ page }) => {
  await open(page, '/settings/account'); // not a place without an account: Settings' first page
  const sheet = page.getByRole('dialog', { name: 'Settings' });
  await expect(sheet.locator('[data-settings-me]')).toHaveText(/Sign in.*or create an account/);
  await expect(sheet.getByText('Log Out')).toHaveCount(0);
  for (const id of ['account', 'notifications', 'privacy', 'moderation']) await expect(sheet.locator(`[data-needs-account] [data-setting="category.${id}"]`)).toBeVisible();
  await sheet.locator('[data-setting="category.privacy"]').click();
  await asks(page, 'Sign in to change this');
  await close(page);
  await sheet.locator('[data-setting="category.display"] button').click();
  const autoplay = page.locator('[data-setting="autoplay"] button');
  await expect(autoplay).toHaveAttribute('aria-pressed', 'true');
  await autoplay.click();
  await expect(autoplay).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-setting="threadSort"] button').click();
  await asks(page, 'Sign in to change this');
});

test('no feed shows as saved, and one made for each person says that it needs an account', async ({ page }) => {
  await open(page, '/feeds');
  await expect(page.getByText('Mock Photos').first()).toBeVisible();
  const save = page.locator('button:has(svg.lucide-bookmark)').filter({ visible: true });
  await expect(save.first()).toBeVisible();
  await expect(page.locator('button.bg-blue-600:has(svg.lucide-bookmark)')).toHaveCount(0); // blue = saved
  await page.route(/app\.bsky\.feed\.getFeed\?/, (r) => r.fulfill({ status: 401, headers: CORS, json: { error: 'AuthRequiredError', message: 'You have to be logged in for this feed because it\'s personalized' } }));
  await page.goto('/');
  const personal = page.locator('[data-feed-personal]');
  await expect(personal).toContainText('This feed is made for each person');
  await personal.getByRole('button', { name: 'Sign in' }).click();
  await asks(page, 'Sign in to SkyReels');
});

test('people who ask not to be shown without an account aren\'t in the feed, and their profile says so', async ({ page }) => {
  const shy = { ...ALICE, labels: [{ src: ALICE.did, uri: `at://${ALICE.did}/app.bsky.actor.profile/self`, val: '!no-unauthenticated', cts: '2026-01-01T00:00:00Z' }] };
  const picture = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/a.svg', fullsize: 'https://img.mock.test/a.svg', alt: '', aspectRatio: { width: 9, height: 16 } }] };
  await mockBluesky(page, { accounts: [] });
  const answer = (method: string, body: object) => page.route(new RegExp(`${method}\\?`), (r) => r.fulfill({ headers: CORS, json: body }));
  await answer('app\\.bsky\\.feed\\.getFeed', { feed: [{ post: mockPost('shy', shy, 'From someone shy.', picture) }, { post: mockPost('fine', BOB, 'From Bob.', picture) }] });
  await page.goto('/');
  await expect(page.getByText('From Bob.').first()).toBeInViewport();
  await expect(page.getByText('From someone shy.')).toHaveCount(0);
  await answer('app\\.bsky\\.actor\\.getProfile', shy);
  await page.goto('/profile/alice.mock.test');
  await expect(page.getByText(/signed in/i).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Bio of Alice Mock')).toHaveCount(0);
});

test('places that need an account ask to sign in, and signing in goes there', async ({ page }) => {
  await open(page, '/notifications');
  await expect(ask(page)).toBeInViewport();
  await ask(page).getByRole('button', { name: 'Use an app password' }).click();
  await page.getByPlaceholder('alice.bsky.social').first().fill('alice.mock.test');
  await page.locator('input[type="password"]').first().fill('xxxx-xxxx-xxxx-xxxx');
  await page.getByRole('button', { name: 'Sign In', exact: true }).first().click();
  await expect(page.locator('[data-logo-button]')).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname).toBe('/notifications');
});

test.describe('on a big screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('the menu has the app\'s name, Discover and the box to sign in; what asks opens in the middle; the shortcuts ask too', async ({ page }) => {
    const refused = await open(page);
    await posts(page);
    await expect(page.locator('[data-app-name]')).toContainText('SkyReels');
    await expect(page.locator('[data-sign-in-box]')).toBeInViewport();
    await expect(page.locator('[data-logo-button]')).toHaveCount(0);
    for (const id of ['notifications', 'messages', 'profile', 'myfeeds', 'saved']) await expect(page.locator(`[data-side-row="${id}"]`)).toHaveCount(0);
    await page.keyboard.press('l');
    await asks(page, 'Sign in to like');
    await expect.poll(async () => Math.round((await ask(page).boundingBox())!.width)).toBe(400);
    await expect.poll(async () => { const b = (await ask(page).boundingBox())!; return Math.abs(b.y + b.height / 2 - 450); }).toBeLessThan(3);
    await page.keyboard.press('Escape');
    await expect(ask(page)).toHaveCount(0);
    await posts(page);
    expect([...refused]).toEqual([]);
  });

  test('Settings opens on Display', async ({ page }) => {
    await open(page, '/settings');
    await expect(page.getByRole('region', { name: 'Display' })).toBeVisible();
    await expect(page.locator('[data-setting="category.display"] [aria-current="page"]')).toBeVisible();
  });
});
