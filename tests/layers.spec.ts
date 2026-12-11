import { test, expect, type Locator, type Page } from '@playwright/test';
import { ALICE, BOB, mockBluesky } from './mockBluesky';

// The top controls (menu, notifications, feed pill) are one layer: below every
// menu and drawer, all with the same out-of-focus look. Only the X that closes
// the side menu / notifications panel is drawn above its panel.

const postAction = (page: Page, position: number) =>
  page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(position);

const openApp = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
};

/** aria-label of the button DRAWN on top at the centre of `target`, or null.
 *  Out-of-focus controls ignore taps (pointer-events: none), which hit testing
 *  would look through, so it is switched on for buttons during the check. */
const buttonOnTop = async (page: Page, target: Locator) => {
  const box = (await target.boundingBox())!;
  return page.evaluate(({ x, y }) => {
    const style = document.createElement('style');
    style.textContent = 'button { pointer-events: auto !important; }';
    document.head.appendChild(style);
    const hit = document.elementFromPoint(x, y);
    style.remove();
    return hit?.closest('button')?.getAttribute('aria-label') ?? null;
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
};

/** The CSS filter of the element, to compare how blurred controls are. */
const filterOf = (target: Locator) => target.evaluate((el) => getComputedStyle(el).filter);

test('an expanded comments drawer covers the top controls', async ({ page }) => {
  await openApp(page);
  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  const bell = page.getByRole('button', { name: 'Open notifications' }).first();
  await postAction(page, 2).click();
  await expect(page.getByText('First mock reply.').first()).toBeVisible();

  // Drag the drawer header up to expand it over the top controls.
  const cdp = await page.context().newCDPSession(page);
  const header = (await page.locator('.drawer-header').first().boundingBox())!;
  const start = { x: header.x + 150, y: header.y + 10 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x, y: start.y - 25 * i }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);

  expect(await buttonOnTop(page, menu)).not.toBe('Open menu');
  expect(await buttonOnTop(page, bell)).not.toBe('Open notifications');
});

test('menu, notifications and feed pill blur the same way when a drawer is open', async ({ page }) => {
  await openApp(page);
  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  const bell = page.getByRole('button', { name: 'Open notifications' }).first();
  const pill = page.locator('div.rounded-full', { has: page.locator('button[aria-haspopup="listbox"]') }).first();
  expect(await filterOf(pill)).toBe('none');

  await postAction(page, 2).click();
  await expect(page.getByText('First mock reply.').first()).toBeVisible();
  await page.waitForTimeout(500);
  const blur = await filterOf(menu);
  expect(blur).not.toBe('none');
  expect(await filterOf(bell)).toBe(blur);
  expect(await filterOf(pill)).toBe(blur);
});

test('the notifications panel covers the menu button; its X stays on top', async ({ page }) => {
  await openApp(page);
  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await expect(page.getByText('New follower').first()).toBeVisible();
  await page.waitForTimeout(500);

  expect(await buttonOnTop(page, menu)).not.toBe('Open menu');
  const close = page.getByRole('button', { name: 'Close notifications' });
  await expect(close).toHaveCount(1);
  expect(await buttonOnTop(page, close)).toBe('Close notifications');
  await close.click();
  await expect(close).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open notifications' }).first()).toBeVisible();
});

test('the side menu X stays on top and closes it', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await expect(page.getByText('History', { exact: true }).first()).toBeVisible();
  const close = page.getByRole('button', { name: 'Close menu' });
  await expect(close).toHaveCount(1);
  expect(await buttonOnTop(page, close)).toBe('Close menu');
  await close.click();
  await expect(page.getByRole('button', { name: 'Open menu' }).first()).toBeVisible();
});

test("another user's profile: the back arrow is not under the menu button", async ({ page }) => {
  await openApp(page);
  await postAction(page, 2).click();
  await expect(page.getByText('Second mock reply').first()).toBeVisible();
  await page.waitForTimeout(500);
  // Bob's reply in the comments → his profile card → his full profile.
  await page.getByText('bob.mock.test').last().click();
  await expect(page.getByText('Bob Mock').first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByText('Posts', { exact: true }).last().click();
  await page.keyboard.press('Escape');
  // Other screens (post viewers) also have a Back button, hidden here.
  const back = page.getByRole('button', { name: 'Back' }).filter({ visible: true }).first();
  await expect(back).toBeVisible();
  // The profile card stays on top while it stretches into the profile; check
  // the profile's own buttons once it has gone.
  await expect(page.locator('div[class*="z-[900]"]')).toHaveCount(0, { timeout: 5000 });
  expect(await buttonOnTop(page, back)).toBe('Back');
});

test('an open chat keeps the top buttons normal, also after changing tab', async ({ page }) => {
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
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1500);

  const dock = (n: number) => page.locator('div[class*="z-[66]"] button').nth(n);
  await dock(3).click();
  await page.waitForTimeout(600);
  await page.getByText(/Bob Mock|bob\.mock\.test/).locator('visible=true').last().click();
  await page.waitForTimeout(600);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, clip: { x: 0, y: 0, width: 390, height: 120 } });

  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  const bell = page.getByRole('button', { name: 'Open notifications' }).first();
  expect(await filterOf(menu)).toBe('none');
  expect(await filterOf(bell)).toBe('none');
  // Back button on the grid, next to the menu; no "New message" button.
  const back = page.getByRole('button', { name: 'Back' }).filter({ visible: true }).first();
  expect(await buttonOnTop(page, back)).toBe('Back');
  expect(Math.round((await back.boundingBox())!.x)).toBe(60);
  await expect(page.locator('button[title="New message"]').filter({ visible: true })).toHaveCount(0);

  await dock(0).click();
  await page.waitForTimeout(600);
  expect(await filterOf(menu)).toBe('none');
  expect(await filterOf(bell)).toBe('none');
});
