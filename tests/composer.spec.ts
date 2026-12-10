import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The post composer (dock "+"): round 2 of the owner's design (2026-12-10),
// `docs/design/composer/options-2.png` + `docs/specs/composer.md`.

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const composer = (page: Page) => page.locator('[data-composer]');
const text = (page: Page) => page.locator('[data-composer-text]');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const posts = (state: any) => state.writes.filter((w: any) => w.method === 'com.atproto.repo.createRecord' && w.body?.collection === 'app.bsky.feed.post').map((w: any) => w.body.record);

const open = async (page: Page) => {
  const { state } = await mockBluesky(page);
  await page.route(/com\.atproto\.repo\.uploadBlob/, (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ blob: { $type: 'blob', ref: { $link: 'bafkreih6d4oyd2yzjnwmrhq6kq3cqsbgnxbudpikkfrqpkmyg5hsw6ce4i' }, mimeType: 'image/png', size: 70 } }),
  }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await dock(page, 2).click();
  await expect(text(page)).toBeVisible();
  await page.waitForTimeout(500);
  return state;
};

test('header keeps its height; grabber, Drafts next to Post; the text box fills the room', async ({ page }) => {
  await open(page);
  const header = await page.locator('[data-composer-header]').boundingBox();
  expect(Math.round(header!.height)).toBeLessThanOrEqual(66);
  await expect(page.locator('[data-composer-grabber]')).toBeVisible();
  const drafts = await page.locator('[data-drafts-button]').boundingBox();
  const post = await composer(page).getByRole('button', { name: 'Post', exact: true }).boundingBox();
  expect(post!.x - (drafts!.x + drafts!.width)).toBeLessThan(12);
  // The writing area reaches down to the thread "+".
  const box = await text(page).boundingBox();
  const plus = await page.locator('[data-add-thread]').boundingBox();
  expect(plus!.y - (box!.y + box!.height)).toBeLessThan(30);
  expect(box!.height).toBeGreaterThan(120);
  // Tapping the grabber makes it full screen.
  const before = (await composer(page).boundingBox())!.height;
  await page.locator('[data-composer-grabber]').click();
  await page.waitForTimeout(500);
  expect((await composer(page).boundingBox())!.height).toBeGreaterThan(before + 50);
});

test('300 characters: the ring counts down and Post is blocked over it', async ({ page }) => {
  await open(page);
  await text(page).fill('a'.repeat(290));
  await expect(page.locator('[data-char-count]')).toHaveAttribute('data-char-count', '10');
  await text(page).fill('😀'.repeat(301));
  await expect(page.locator('[data-char-count]')).toHaveAttribute('data-char-count', '-1');
  await expect(composer(page).getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
});

test('a thread: "+" under the picture, posted in order as replies, with the chosen languages', async ({ page }) => {
  const state = await open(page);
  await expect(page.locator('[data-add-thread]')).toBeDisabled();
  await text(page).fill('First post');
  await page.locator('[data-add-thread]').click();
  await expect(page.locator('[data-thread-post]')).toHaveCount(1);
  await text(page).fill('Second post');
  await page.locator('[data-language-button]').click();
  const langs = page.locator('[data-composer-panel="language"]');
  await langs.getByRole('checkbox', { name: 'Español' }).first().click();
  await langs.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-language-button]')).toContainText('+1');
  await composer(page).getByRole('button', { name: 'Post all' }).click();
  await expect.poll(() => posts(state).length).toBe(2);
  const [first, second] = posts(state);
  expect(first.text).toBe('First post');
  expect(second.text).toBe('Second post');
  expect(second.reply.parent.uri).toBeTruthy();
  expect(first.langs).toEqual(expect.arrayContaining(['es']));
});

test('Labels only with media, written as self-labels', async ({ page }) => {
  const state = await open(page);
  await expect(page.locator('[data-labels-button]')).toHaveCount(0);
  await page.locator('[data-composer-file]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('[data-composer-media] img')).toHaveCount(1);
  await page.locator('[data-labels-button]').click();
  const sheet = page.locator('[data-composer-panel="labels"]');
  await expect(sheet.getByText('Please add any content warning labels that are applicable for the media you are posting.')).toBeVisible();
  await sheet.getByRole('radio', { name: 'Nudity' }).click();
  await sheet.getByRole('radio', { name: 'Suggestive' }).click();
  await sheet.getByRole('checkbox', { name: 'Graphic media' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-labels-button]')).toHaveText('Suggestive · Graphic media');
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  await expect.poll(() => posts(state).length).toBe(1);
  expect(posts(state)[0].labels.values.map((v: any) => v.val)).toEqual(['sexual', 'graphic-media']);
});

test('Cancel offers a draft; Drafts brings it back', async ({ page }) => {
  await open(page);
  await text(page).fill('Keep me for later');
  await composer(page).getByRole('button', { name: 'Cancel' }).click();
  await page.locator('[data-draft-confirm]').getByRole('button', { name: 'Save draft' }).click();
  await expect(composer(page)).toHaveCount(0);
  await dock(page, 2).click();
  await expect(text(page)).toHaveValue('');
  await page.locator('[data-drafts-button]').click();
  const list = page.locator('[data-composer-panel="drafts"]');
  await expect(list.locator('[data-draft]')).toHaveCount(1);
  await list.getByText('Keep me for later').click();
  await expect(text(page)).toHaveValue('Keep me for later');
  // Taken out of the list while it is being written again.
  await page.locator('[data-drafts-button]').click();
  await expect(page.locator('[data-composer-panel="drafts"] [data-draft]')).toHaveCount(0);
});

test('emoji drawer: fixed categories that jump, and Recent first', async ({ page }) => {
  await open(page);
  await composer(page).getByRole('button', { name: 'Emoji' }).click();
  const tabs = page.locator('[data-emoji-categories]');
  await expect(tabs).toBeVisible();
  await tabs.getByRole('tab', { name: 'Flags' }).click();
  await expect(tabs.getByRole('tab', { name: 'Flags' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-emoji-category="Flags"] h3')).toBeInViewport();
  await page.locator('[data-emoji-category="Smileys & Emotion"] button').first().click();
  await expect(text(page)).toHaveValue('😀');
  // Opened again: the emoji just used is under Recent.
  await page.evaluate(() => history.back());
  await page.waitForTimeout(600);
  await composer(page).getByRole('button', { name: 'Emoji' }).click();
  await expect(tabs.getByRole('tab').first()).toHaveAttribute('aria-label', 'Recent');
  await expect(page.locator('[data-emoji-category="Recent"] button').first()).toHaveText('😀');
});
