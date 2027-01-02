import { test, expect, type Page } from '@playwright/test';
import { ALICE, BOB, mockBluesky } from './mockBluesky';

// "Back" must return to the previous state of the app, in the order the user
// navigated, and must never close the page by surprise.

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const postAction = (page: Page, position: number) =>
  page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(position);
const exitHint = (page: Page) => page.getByText('Press back again to exit');
const feedPost = (page: Page) => page.getByText('A portrait photo with a caption').first();

// history.back() like the real button; page.goBack() waits for a page load,
// which never happens when moving inside the app. On Chrome for Android the
// phone's back reaches the app's CloseWatcher instead (`__skyBack` asks it).
const pressBack = () => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); };
const back = async (page: Page) => {
  await page.evaluate(pressBack);
  await page.waitForTimeout(900);
};

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(feedPost(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
};

/** Index of the tab on screen: 0 home, 1 search, 2 activity, 3 profile. */
const currentTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));

const expectStillInApp = async (page: Page) => {
  expect(page.url()).toContain('127.0.0.1');
  await expect(dock(page, 0)).toBeAttached();
};

for (const [name, open, text] of [
  ['comments', (page: Page) => postAction(page, 2).click(), 'First mock reply.'],
  ['share', (page: Page) => postAction(page, 4).click(), 'Copy Link'],
  ['post menu', (page: Page) => postAction(page, 0).click(), 'Mute this thread'],
  ['notifications', (page: Page) => page.getByRole('button', { name: 'Open notifications' }).first().click(), 'followed you'],
] as const) {
  test(`back closes: ${name}`, async ({ page }) => {
    await openApp(page);
    await open(page);
    await expect(page.getByText(text).first()).toBeInViewport();
    await back(page);
    await expect(page.getByText(text).first()).not.toBeInViewport();
    await expectStillInApp(page);
    await expect(exitHint(page)).toBeHidden();
  });
}

test('back never replays the pages visited with the dock: it goes to Home, then warns', async ({ page }) => {
  await openApp(page);
  // Home -> Search -> Profile -> Home -> Activity
  for (const [position, tab] of [[1, 1], [4, 3], [0, 0], [3, 2]] as const) {
    await dock(page, position).click();
    await expect.poll(() => currentTab(page)).toBe(tab);
    await page.waitForTimeout(400);
  }
  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
  await back(page);
  await expect(exitHint(page)).toBeVisible();
  await expectStillInApp(page);
});

test('back goes up inside the page on screen, even after visiting other pages', async ({ page }) => {
  await openApp(page);
  const section = () => page.evaluate(() => [...document.querySelectorAll('button')]
    .map((b) => b.textContent?.trim()).find((t) => ['explore', 'feeds', 'trends'].includes(t ?? '')));
  const viewer = page.locator('div.absolute.inset-0.bg-black.animate-slide-up');
  await dock(page, 1).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'feeds', exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'explore', exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByLabel('A landscape photo.').first().click();
  await expect(viewer.first()).toBeVisible();
  // Messages and back to Explore, twice: the post is still open.
  for (let i = 0; i < 2; i++) {
    await dock(page, 3).click();
    await expect.poll(() => currentTab(page)).toBe(2);
    await page.waitForTimeout(500);
    await dock(page, 1).click();
    await expect.poll(() => currentTab(page)).toBe(1);
    await page.waitForTimeout(500);
  }
  await expect(viewer.first()).toBeVisible();

  await back(page); // the post closes, Explore stays
  await expect(viewer).toHaveCount(0);
  expect(await currentTab(page)).toBe(1);
  expect(await section()).toBe('explore');
  // Feeds was left by tapping Explore: back doesn't return to it (owner 2026-12-20: back only goes to the first tab).
  await back(page); // Explore -> Home, not Messages
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
  // Explore kept its own state.
  await dock(page, 1).click();
  await page.waitForTimeout(700);
  expect(await section()).toBe('explore');
});

// Owner 2026-12-20: back from any section but the first returns to the first one, never to the previous section.
test("back from Explore's sections returns to Explore, then Home", async ({ page }) => {
  await openApp(page);
  const section = () => page.evaluate(() => [...document.querySelectorAll('button')]
    .map((b) => b.textContent?.trim()).find((t) => ['explore', 'feeds', 'trends', 'people'].includes(t ?? '')));
  await dock(page, 1).click();
  await page.waitForTimeout(700);
  for (const name of ['feeds', 'trends', 'people']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(500);
  }
  expect(await section()).toBe('people');
  await back(page);
  expect(await section()).toBe('explore');
  expect(await currentTab(page)).toBe(1);
  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
});

test('swiping to another tab can be undone', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { window.dispatchEvent(new Event('touchstart')); });
  await page.locator('div.snap-x.snap-mandatory').first()
    .evaluate((el) => el.scrollTo({ left: el.clientWidth, behavior: 'instant' }));
  await page.waitForTimeout(800);
  expect(await currentTab(page)).toBe(1);
  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
});

test('back undoes a mix of tabs, menus and drawers step by step', async ({ page }) => {
  await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await expect(page.getByText('About This App')).toBeInViewport();

  await back(page); // settings -> menu
  await expect(page.getByText('About This App')).toHaveCount(0);
  await expect(page.getByText('History', { exact: true }).first()).toBeInViewport();
  await back(page); // menu -> profile tab
  await expect(page.getByText('History', { exact: true }).first()).not.toBeInViewport();
  expect(await currentTab(page)).toBe(3);
  await back(page); // profile tab -> home
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
});

test('something closed with its own button is not reopened by back', async ({ page }) => {
  await openApp(page);
  await dock(page, 1).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Close notifications' }).first().click();
  await page.waitForTimeout(700);
  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(page.getByText('followed you').first()).not.toBeInViewport();
  await expect(exitHint(page)).toBeHidden();
});

test('closing and opening something right away keeps the history in order', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(700);
  // No pause: the browser is still removing the first step when the second starts.
  await page.evaluate(() => {
    (document.querySelector('[aria-label="Close notifications"]') as HTMLElement).click();
    setTimeout(() => (document.querySelector('[aria-label="Open menu"]') as HTMLElement).click(), 0);
  });
  await expect(page.getByText('History', { exact: true }).first()).toBeInViewport();
  await page.waitForTimeout(700);
  await back(page);
  await expect(page.getByText('History', { exact: true }).first()).not.toBeInViewport();
  await expect(page.getByText('followed you').first()).not.toBeInViewport();
  await expect(exitHint(page)).toBeHidden();
});

test('back from a user card returns to notifications, then to the feed', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(700);
  await page.getByText('followed you').first().click();
  const cardBio = page.getByText('Bio of Bob Mock').first();
  await expect(cardBio).toBeInViewport();
  await back(page); // card -> notifications
  await expect(page.getByText('followed you').first()).toBeInViewport();
  await expect(page.getByText('Bio of Bob Mock')).toHaveCount(0);
  await back(page); // notifications -> feed
  await expect(page.getByText('followed you').first()).not.toBeInViewport();
  await expect(exitHint(page)).toBeHidden();
});

test('back leaves a search post, then the tab', async ({ page }) => {
  await openApp(page);
  await dock(page, 1).click();
  await page.getByLabel('A landscape photo.').first().click();
  const viewer = page.locator('div.absolute.inset-0.bg-black.animate-slide-up');
  await expect(viewer.first()).toBeVisible();
  await back(page);
  await expect(viewer).toHaveCount(0);
  expect(await currentTab(page)).toBe(1);
  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
});

test('back from a full profile returns to the card; its arrow skips both', async ({ page }) => {
  await openApp(page);
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  const openProfile = async () => {
    await page.getByText('bob.mock.test').first().click();
    await expect(cardPhoto).toBeInViewport();
    await page.waitForTimeout(700);
    await cardPhoto.click();
    await expect.poll(() => currentTab(page)).toBe(3);
    await page.waitForTimeout(1200);
    await expect(cardPhoto).toHaveCount(0);
  };

  await openProfile();
  await back(page); // profile -> card
  expect(await currentTab(page)).toBe(0);
  await expect(cardPhoto).toBeInViewport();
  await back(page); // card -> feed
  await expect(cardPhoto).toHaveCount(0);
  await expect(exitHint(page)).toBeHidden();

  // The profile's own arrow returns to the feed, so there is nothing left to undo.
  // Dispatched directly because this test is only about the history (layers.spec.ts checks the arrow can be tapped).
  await openProfile();
  await page.locator('button:has(svg.lucide-arrow-left), button:has(svg.lucide-chevron-left)')
    .filter({ visible: true }).last().dispatchEvent('click');
  await expect.poll(() => currentTab(page)).toBe(0);
  await page.waitForTimeout(900);
  await back(page);
  await expect(cardPhoto).toHaveCount(0);
  await expect(exitHint(page)).toBeVisible();
  await expectStillInApp(page);
});

test('back goes up one level of replies at a time', async ({ page }) => {
  await mockBluesky(page, { nestedReplies: true });
  await page.goto('/');
  await expect(feedPost(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await postAction(page, 2).click();
  await page.getByText(/View 1 repl/).first().click();
  const nested = page.getByText('Nested mock reply.').first();
  await expect(nested).toBeInViewport();
  await back(page); // replies -> comments
  await expect(page.getByText('Nested mock reply.')).toHaveCount(0);
  await expect(page.getByText('First mock reply.').first()).toBeInViewport();
  await back(page); // comments -> feed
  await expect(page.getByText('First mock reply.')).toHaveCount(0);
  await expect(exitHint(page)).toBeHidden();
});

test('several quick backs undo several steps and never leave', async ({ page }) => {
  await openApp(page);
  await dock(page, 4).click();
  await page.waitForTimeout(600);
  await dock(page, 1).click();
  await page.waitForTimeout(600);
  for (const name of ['feeds', 'trends']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(400);
  }
  const search = page.getByPlaceholder('Search Bluesky');
  await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).first().click();
  await expect(search).toBeVisible();
  // 2 steps to undo, with no input and almost no time in between:
  // the search, then trends -> explore (back goes to the first section, owner 2026-12-20).
  for (let i = 0; i < 2; i++) {
    await page.evaluate(pressBack);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1000);
  await expectStillInApp(page);
  expect(await currentTab(page)).toBe(1);
  await expect(search).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'explore', exact: true })).toHaveClass(/bg-white/);
  await expect(exitHint(page)).toBeHidden();
  await back(page);
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
  await back(page);
  await expect(exitHint(page)).toBeVisible();
});

test('back leaves an open chat and returns to the conversation list', async ({ page }) => {
  await mockBluesky(page);
  const member = (p: typeof ALICE) => ({ did: p.did, handle: p.handle, displayName: p.displayName, avatar: p.avatar });
  const reply = (body: unknown) => ({
    status: 200,
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' },
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  await page.route(/chat\.bsky\.convo\.listConvos/, (route) => route.fulfill(reply({
    convos: [{ id: 'convo1', rev: '1', members: [member(ALICE), member(BOB)], muted: false, unreadCount: 0 }],
  })));
  await page.route(/chat\.bsky\.convo\.getMessages/, (route) => route.fulfill(reply({ messages: [] })));
  await page.goto('/');
  await expect(feedPost(page)).toBeVisible();
  await page.waitForTimeout(1500);

  await dock(page, 3).click();
  await page.waitForTimeout(600);
  const list = page.getByRole('button', { name: 'Search messages' });
  await expect(list).toBeInViewport();
  await page.getByText(/Bob Mock|bob\.mock\.test/).locator('visible=true').last().click();
  await expect(list).toHaveCount(0);
  await back(page);
  await expect(list).toBeInViewport();
  expect(await currentTab(page)).toBe(2);
  await back(page);
  expect(await currentTab(page)).toBe(0);
});

test('back restores the previous feed', async ({ page }) => {
  await openApp(page);
  const following = page.getByRole('button', { name: 'Following', exact: true });
  const selected = () => following.evaluate((el) => el.className.includes('bg-white text-black') || el.className.includes('bg-white '));
  const before = await selected();
  await following.click();
  await page.waitForTimeout(800);
  expect(await selected()).not.toBe(before);
  await back(page);
  expect(await selected()).toBe(before);
  await expect(exitHint(page)).toBeHidden();
});

test('back keeps the draft of a post', async ({ page }) => {
  await openApp(page);
  await dock(page, 2).click();
  await page.locator('[data-start-skip]').click();
  const editor = page.getByPlaceholder(/What's happening/).first();
  await editor.fill('Unfinished draft');
  await back(page);
  await expect(page.locator('[data-add-thread]')).toHaveCount(0);
  await dock(page, 2).click();
  await expect(page.locator('textarea').filter({ visible: true }).first()).toHaveValue('Unfinished draft');
});

test('forward reopens what back closed', async ({ page }, info) => {
  test.skip(info.project.name === 'android', 'No history entries there, so no forward (phones have none)');
  await openApp(page);
  await postAction(page, 2).click();
  await expect(page.getByText('First mock reply.')).toBeInViewport();
  await back(page);
  await expect(page.getByText('First mock reply.')).toHaveCount(0);
  await page.evaluate(() => { history.forward(); });
  await expect(page.getByText('First mock reply.')).toBeInViewport();
});

test('on the first screen, back warns instead of closing, every time', async ({ page }) => {
  await openApp(page);
  for (let i = 0; i < 2; i++) {
    await back(page);
    await expect(exitHint(page)).toBeVisible();
    await expectStillInApp(page);
    // The warning expires and the page is protected again.
    await expect(exitHint(page)).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(500);
  }
  // After the warning, navigating still works normally.
  await back(page);
  await expect(exitHint(page)).toBeVisible();
  await postAction(page, 2).click();
  await expect(page.getByText('First mock reply.')).toBeInViewport();
  await expect(exitHint(page)).toBeHidden();
  await page.waitForTimeout(800);
  await back(page);
  await expect(page.getByText('First mock reply.')).toHaveCount(0);
  await expectStillInApp(page);
});

test('back twice in a row on the first screen does leave', async ({ page }) => {
  await page.goto('about:blank');
  await openApp(page);
  await back(page);
  await expect(exitHint(page)).toBeVisible();
  // Leaving destroys the page, which can interrupt this call: that's the goal.
  await page.evaluate(() => { history.back(); }).catch(() => {});
  await page.waitForURL('about:blank');
});

test('after reloading with something open, back still does not close the page', async ({ page }) => {
  await openApp(page);
  await dock(page, 1).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(700);
  await page.reload();
  await expect(feedPost(page)).toBeVisible();
  // Its address opens it again (tests/address.spec.ts), one step over Home.
  await expect(page.getByText('followed you').first()).toBeInViewport();
  await page.waitForTimeout(1500);
  await back(page);
  await expect(page.getByText('followed you').first()).not.toBeInViewport();
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
  await back(page);
  await expect(exitHint(page)).toBeVisible();
  await expectStillInApp(page);
});

// The phone's back gesture starts on the screen edge, over the open panel: the
// touch begins, the browser goes back and cancels it (no touchend). The panel
// used to stay "held" on screen with no X, and the next back acted underneath.
for (const [name, open, text, edgeX] of [
  ['notifications', (page: Page) => page.getByRole('button', { name: 'Open notifications' }).first().click(), 'followed you', 385],
  ['side menu', (page: Page) => page.getByRole('button', { name: 'Open menu' }).first().click(), 'History', 5],
] as const) {
  test(`the back gesture over the ${name} closes it`, async ({ page }) => {
    await openApp(page);
    await open(page);
    const panelText = page.getByText(text, { exact: name === 'side menu' }).first();
    await expect(panelText).toBeVisible();
    await page.waitForTimeout(600);

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: edgeX, y: 400 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: edgeX + (edgeX > 100 ? -20 : 20), y: 400 }] });
    await page.evaluate(pressBack);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForTimeout(900);

    await expect(panelText).toBeHidden();
    await expect(feedPost(page)).toBeVisible();
    await expectStillInApp(page);
  });
}

test('on Chrome for Android, back never moves the browser history (no page-change animation)', async ({ page }, info) => {
  test.skip(info.project.name !== 'android', 'Chrome for Android only');
  await openApp(page);
  const length = await page.evaluate(() => history.length);
  await page.evaluate(() => { (window as any).pops = 0; addEventListener('popstate', () => { (window as any).pops++; }); });
  await dock(page, 1).click();
  await expect.poll(() => currentTab(page)).toBe(1);
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await expect(page.getByText('followed you').first()).toBeInViewport();
  expect(await page.evaluate(() => history.length)).toBe(length);
  await back(page); // the panel closes
  await expect(page.getByText('followed you').first()).not.toBeInViewport();
  expect(await currentTab(page)).toBe(1);
  await back(page); // Home
  expect(await currentTab(page)).toBe(0);
  await expect(exitHint(page)).toBeHidden();
  await back(page); // the warning
  await expect(exitHint(page)).toBeVisible();
  expect(await page.evaluate(() => [history.length, (window as any).pops])).toEqual([length, 0]);
});
