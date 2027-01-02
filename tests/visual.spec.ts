import { test, expect, type Locator, type Page } from '@playwright/test';
import { openSignIn, mockBluesky } from './mockBluesky';

// Approved screenshots exist only for Linux (cloud sessions), where they are
// created and reviewed. Fonts render differently on Windows/macOS, so there
// these tests are skipped; the behaviour specs still run everywhere.
test.skip(process.platform !== 'linux', 'Screenshots are only kept for Linux (run them in a cloud session)');

// Compares each screen with its approved screenshot. If a change to the UI is
// intentional, review the diff first and then run `npm run test:ui:update`.

// On a big screen (the `desktop` project) the menu at the left does what the dock and the side menu do on a phone.
const isBig = (page: Page) => page.viewportSize()!.width >= 768;
const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const dock = (page: Page, position: number) => isBig(page)
  ? row(page, ['home', 'explore', 'new', 'messages', 'profile'][position])
  : page.locator('div[class*="z-[66]"] button').nth(position);
// Order in PostActions: 0 context menu, 1 like, 2 comments, 3 repost, 4 share.
const postAction = (page: Page, position: number) =>
  page.locator(isBig(page) ? '[data-post-stage] div[class*="w-[44px]"]' : 'div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(position);

const settle = async (page: Page) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  // Drawers and tabs also move with JS timers, which Playwright can't disable.
  await page.waitForTimeout(1500);
};

const openApp = async (page: Page) => {
  await mockBluesky(page, { trueShapes: isBig(page) });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  // Drawers use will-change: transform, so Chrome can keep text drawn halfway
  // through the opening transition, which differs between runs. Must be set
  // before opening anything. (will-change itself stays: it affects stacking.)
  await page.addStyleTag({
    content: '*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; }',
  });
  // The app restores the feed position when data arrives; interact after that.
  await settle(page);
};

/** On Linux Chromium draws the "Following" label of the feed header in one of
 *  two ways at random (~0.5 px apart, same layout), so feed screenshots failed
 *  about half the time. It is hidden there, only in the feed screenshots (the
 *  label also exists behind other screens, and a mask paints over it even when
 *  covered); Windows screenshots still check it. */
const linuxMask = (page: Page) =>
  process.platform === 'linux'
    ? [page.locator('button[aria-haspopup="listbox"]', { hasText: /^Following/ })]
    : [];

/** `expected` proves we are on the right screen: without it, a screenshot of
 *  the wrong screen would be approved as the reference. */
const snapshot = async (page: Page, name: string, expected: Locator, mask: Locator[] = []) => {
  await settle(page);
  await expect(expected).toBeInViewport();
  await expect(page).toHaveScreenshot(`${name}.png`, { mask });
};

test('login', async ({ page }) => {
  await mockBluesky(page, { accounts: [], trueShapes: isBig(page) });
  await page.goto('/');
  await openSignIn(page);
  await snapshot(page, 'login', page.getByRole('button', { name: 'Sign In' }).first());
});

test('feed portrait', async ({ page }) => {
  await openApp(page);
  await snapshot(page, 'feed-portrait', page.getByText('A portrait photo with a caption').first(), linuxMask(page));
});

for (const [index, name, text] of [
  [1, 'landscape', 'A landscape photo.'],
  [2, 'gallery', 'A gallery with three images.'],
  [3, 'quote', 'Quoting a photo.'],
] as const) {
  test(`feed ${name}`, async ({ page }) => {
    await openApp(page);
    const feed = page.locator('div.overflow-y-scroll.snap-y').first();
    for (let i = 1; i <= index; i++) {
      await feed.evaluate((el, n) => el.scrollTo({ top: el.clientHeight * n, behavior: 'instant' }), i);
      await page.waitForTimeout(400);
    }
    await snapshot(page, `feed-${name}`, page.getByText(text).first(), linuxMask(page));
  });
}

test('search', async ({ page }) => {
  await openApp(page);
  await dock(page, 1).click();
  await snapshot(page, 'search', page.getByLabel('A landscape photo.').first());
});

test('create post, first screen', async ({ page }) => {
  await openApp(page);
  await dock(page, 2).click();
  await snapshot(page, 'create-post-start', page.locator('[data-start-skip]'));
});

test('create post', async ({ page }) => {
  await openApp(page);
  await dock(page, 2).click();
  await page.locator('[data-start-skip]').click();
  await page.waitForTimeout(600);
  await snapshot(page, 'create-post', page.locator('[data-add-thread]'));
});

test('activity', async ({ page }) => {
  await openApp(page);
  await dock(page, 3).click();
  await snapshot(page, 'activity', page.getByText('No messages yet'));
});

test('profile', async ({ page }) => {
  await openApp(page);
  await dock(page, 4).click();
  await snapshot(page, 'profile', page.getByText('Edit profile').first());
});

for (const [position, name, text] of [
  [0, 'context-menu', 'Mute this thread'],
  [2, 'comments', 'First mock reply.'],
  [4, 'share', 'Copy Link'],
] as const) {
  test(`drawer ${name}`, async ({ page }) => {
    await openApp(page);
    await postAction(page, position).click();
    await snapshot(page, `drawer-${name}`, page.getByText(text).first());
  });
}

test('side menu', async ({ page }) => {
  test.skip(isBig(page), 'Always in sight on a big screen: in every other screenshot');
  await openApp(page);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await snapshot(page, 'side-menu', page.getByText('History', { exact: true }).first());
});

test('notifications', async ({ page }) => {
  await openApp(page);
  await (isBig(page) ? row(page, 'notifications') : page.getByRole('button', { name: 'Open notifications' }).first()).click();
  await snapshot(page, 'notifications', page.locator('[data-notif-group]').first());
});

for (const [label, name, text] of [
  ['My Feeds', 'manage-feeds', 'Explore more feeds'],
  ['Lists', 'library-lists', 'New list'],
] as const) {
  test(`drawer ${name}`, async ({ page }) => {
    await openApp(page);
    if (!isBig(page)) await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.getByText(label, { exact: true }).first().click();
    await page.mouse.move(0, 0);
    await snapshot(page, `drawer-${name}`, page.getByText(text).first());
  });
}

test('drawer settings', async ({ page }) => {
  await openApp(page);
  if (!isBig(page)) await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  // Otherwise the row that opens under the pointer is captured as hovered.
  await page.mouse.move(0, 0);
  await snapshot(page, 'drawer-settings', page.getByText('Settings', { exact: true }).last());
});
