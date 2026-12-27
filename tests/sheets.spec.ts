import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Big screens (docs/specs/desktop.md, *Drawers*): every drawer that isn't a column is in the middle of the window, without
// the line at its top; Discover's Feeds as a column keeps its bands against the header.

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const post = (page: Page) => page.locator('[data-active]').filter({ visible: true }).first();
const openApp = async (page: Page) => {
  await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(post(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
};
/** The drawer on top is in the middle of the window, whole, with no line; then Escape closes it. */
const isCentred = async (page: Page, name: string, close = true) => {
  const sheet = page.locator('.sheet-place:not([data-side-panel]) .sheet').last();
  await expect(sheet, name).toBeVisible();
  const { width, height } = page.viewportSize()!;
  await expect.poll(async () => { const b = (await sheet.boundingBox())!; return Math.max(Math.abs(b.x + b.width / 2 - width / 2), Math.abs(b.y + b.height / 2 - height / 2), Math.abs(b.width - 448)); }, name).toBeLessThan(0.6);
  const b = (await sheet.boundingBox())!;
  expect(b.width, name).toBeCloseTo(448, 0);
  expect(b.y, name).toBeGreaterThan(15);
  await expect(sheet.locator('.sheet-grip').filter({ visible: true }), name).toHaveCount(0);
  expect(await sheet.evaluate((el) => getComputedStyle(el).borderBottomLeftRadius), name).toBe('28px');
  if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); }
  if (!close) return;
  const sheets = page.locator('.sheet-place:not([data-side-panel]) .sheet'), open = await sheets.count();
  await page.keyboard.press('Escape');
  await expect(sheets, name).toHaveCount(open - 1);
};

test('drawers of a post, the menu and the composer are in the middle of the window, without a line', async ({ page }) => {
  await openApp(page);
  for (const [key, name] of [['.', 'post-menu'], ['s', 'share'], ['u', 'profile-card'], ['a', 'accounts'], ['y', 'my-feeds'], ['n', 'composer-start']]) {
    await page.keyboard.press(key);
    await isCentred(page, name);
    await page.waitForTimeout(300);
  }
  // Nothing of the card hangs under it.
  await page.keyboard.press('u');
  await expect(page.locator('[data-user-card]').first()).toBeVisible();
  await expect(page.locator('[data-card-underlay]')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  for (const [id, name] of [['Saved', 'library'], ['settings', 'settings']]) {
    await (id === 'settings' ? page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }) : row(page, id)).click();
    // Where these were last used: a column to start with.
    const asColumn = page.locator('[data-side-panel] [data-side-mode="side"], [data-side-panel][data-library] [data-side-mode]').first();
    await page.waitForTimeout(500);
    if (await asColumn.count()) await asColumn.click();
    await isCentred(page, name);
    await page.waitForTimeout(300);
  }
});

test('the drawers opened from the composer or the comments are there too, also when these are a column', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('n');
  await page.locator('[data-composer]').getByText('Skip to composer').click();
  await isCentred(page, 'composer', false);
  const composer = page.locator('[data-composer]');
  for (const column of [false, true]) {
    if (column) await composer.locator('[data-side-mode]').click();
    for (const name of ['Emoji', 'GIF']) {
      await composer.getByRole('button', { name, exact: true }).click();
      // The new one, not the composer (which is one too while it isn't a column).
      await expect(page.locator(name === 'GIF' ? '.sheet[aria-label="Choose a GIF"]' : '.sheet[data-emoji-drawer]')).toBeVisible();
      await isCentred(page, `${name}-${column ? 'column' : 'drawer'}`);
      await expect(composer).toBeVisible();
    }
  }
  await composer.locator('[data-composer-text]').fill('Hi');
  await composer.getByRole('button', { name: 'Emoji' }).click();
  await page.locator('[data-emoji-grid] button').first().click();
  await expect(composer.locator('[data-composer-text]')).not.toHaveValue('Hi');
});

test('so are the ones of the pages: a profile, Messages, Discover, a report', async ({ page }) => {
  await openApp(page);
  const open = async (name: string, go: () => Promise<void>) => { await go(); await isCentred(page, name); await page.waitForTimeout(300); };
  await row(page, 'profile').click();
  await page.waitForTimeout(500);
  await open('identity', () => page.locator('[data-profile-name-row]').filter({ visible: true }).click());
  await open('followers', () => page.locator('[data-profile-stat="followers"]').filter({ visible: true }).click());
  await open('profile-menu', () => page.getByRole('button', { name: 'Profile options' }).click());
  await open('edit-profile', () => page.getByRole('button', { name: 'Edit profile' }).click());
  await row(page, 'messages').click();
  await open('new-message', () => page.getByRole('button', { name: 'New message' }).click());
  await row(page, 'explore').click();
  await open('explore-topics', () => page.locator('[role="tablist"][aria-label="Explore topics"] button').last().click());
  await row(page, 'feeds').click();
  await open('feed-details', () => page.getByRole('button', { name: /details|info/i }).filter({ visible: true }).first().click());
  await row(page, 'home').click();
  await page.waitForTimeout(500);
  await open('report', async () => { await page.keyboard.press('.'); await page.getByRole('dialog', { name: 'Post options' }).getByText('Report post').click(); await page.waitForTimeout(700); });
});

test('Feeds as a column: its bands touch the header, also while one pushes the other', async ({ page }) => {
  await openApp(page);
  await row(page, 'feeds').hover();
  await page.locator('[data-side-move="feeds"]').click();
  const column = page.locator('[data-side-panel="discover"]');
  await expect(column.locator('[data-section-header]')).toHaveCount(2);
  await page.waitForTimeout(900);
  await column.hover();
  /** What is painted under the header, at the middle and at both edges, down to the band's end: only bands. */
  const gaps = () => column.evaluate((el) => {
    const head = el.querySelector('[data-explore-header]')!.getBoundingClientRect();
    return [14, head.width / 2, head.width - 14].flatMap((x) => Array.from({ length: 24 }, (_, i) => document.elementFromPoint(head.left + x, head.bottom + 0.5 + i)?.closest('[data-section-header]'))).filter((e) => !e).length;
  });
  for (let i = 0; i < 25; i++) { expect(await gaps()).toBe(0); await page.mouse.wheel(0, 9); await page.waitForTimeout(40); }
});
