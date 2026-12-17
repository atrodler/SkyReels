import { test, expect, type Page } from '@playwright/test';
import { ALICE, BOB, mockBluesky } from './mockBluesky';

// Task 30: the app must never act as a different account than the one on screen.

const stored = (page: Page) => page.evaluate(() => ({
  active: localStorage.getItem('SKYREELS_ACTIVE_DID'),
  sessions: JSON.parse(localStorage.getItem('SKYREELS_SESSIONS') ?? '[]') as { did: string; refreshJwt: string }[],
}));

const feedLoaded = (page: Page) =>
  expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();

const openMenu = (page: Page) => page.getByRole('button', { name: 'Open menu' }).first().click();

test('saves renewed credentials and uses them on the next launch', async ({ page }) => {
  const used: string[] = [];
  await mockBluesky(page, { onRefresh: (_did, token) => { used.push(token); return undefined; } });
  await page.goto('/');
  await feedLoaded(page);
  expect((await stored(page)).sessions[0].refreshJwt).toBe(`refresh-${ALICE.did}-new`);

  used.length = 0;
  await page.reload();
  await feedLoaded(page);
  expect(used[0]).toBe(`refresh-${ALICE.did}-new`);
});

test('an expired active account asks for login instead of switching accounts', async ({ page }) => {
  const refreshed: string[] = [];
  await mockBluesky(page, {
    accounts: [ALICE, BOB],
    activeDid: BOB.did,
    onRefresh: (did) => {
      refreshed.push(did);
      return did === BOB.did
        ? { status: 400, body: { error: 'ExpiredToken', message: 'Token has expired' } }
        : undefined;
    },
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign In' }).first()).toBeVisible();
  expect(refreshed).not.toContain(ALICE.did);

  const state = await stored(page);
  expect(state.active).toBe(BOB.did);
  expect(state.sessions.map((s) => s.did)).toEqual([ALICE.did, BOB.did]);
});

test('a failed account switch keeps using the account on screen', async ({ page }) => {
  let bobAttempts = 0;
  await mockBluesky(page, {
    accounts: [ALICE, BOB],
    onRefresh: (did) => {
      if (did !== BOB.did) return undefined;
      bobAttempts++;
      return { status: 500, body: { error: 'InternalServerError', message: 'Temporary failure' } };
    },
  });
  await page.goto('/');
  await feedLoaded(page);

  await openMenu(page);
  await page.locator('[data-account-card]').click();
  await page.locator('[data-account-row="bob.mock.test"]').getByRole('button', { name: 'Switch' }).click();
  await expect.poll(() => bobAttempts).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape'); // the Accounts drawer
  await page.getByRole('button', { name: 'Close menu' }).first().click();

  const request = page.waitForRequest((r) => r.url().includes('getPostThread') && r.method() === 'GET');
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  expect((await request).headers()['authorization']).toContain(ALICE.did);
  expect((await stored(page)).active).toBe(ALICE.did);
});

test('a successful account switch loads the other account', async ({ page }) => {
  await mockBluesky(page, { accounts: [ALICE, BOB] });
  await page.goto('/');
  await feedLoaded(page);

  await openMenu(page);
  await page.locator('[data-account-card]').click();
  const reloaded = page.waitForEvent('load');
  await page.locator('[data-account-row="bob.mock.test"]').getByRole('button', { name: 'Switch' }).click();
  await reloaded;
  await feedLoaded(page);

  expect((await stored(page)).active).toBe(BOB.did);
  await openMenu(page);
  await expect(page.getByRole('button', { name: /Bob Mock/ }).first()).toBeInViewport();
});

test('logging out with another account saved shows that other account', async ({ page }) => {
  await mockBluesky(page, { accounts: [ALICE, BOB] });
  await page.goto('/');
  await feedLoaded(page);

  await openMenu(page);
  await page.getByText('Settings', { exact: true }).first().click();
  await page.getByRole('button', { name: /log ?out|sign ?out/i }).last().click();

  await expect.poll(async () => (await stored(page)).active).toBe(BOB.did);
  expect((await stored(page)).sessions.map((s) => s.did)).toEqual([BOB.did]);
  // What is on screen must match the account the app now acts as.
  await page.waitForTimeout(3000);
  // Without a reload the Settings drawer is still open over the menu button.
  const done = page.getByRole('button', { name: 'Done', exact: true });
  if (await done.isVisible()) await done.click();
  await feedLoaded(page);
  // Closed menus are hidden from role queries, so open it before checking.
  await openMenu(page);
  await expect(page.getByRole('button', { name: /(Alice|Bob) Mock/ }).first()).toContainText('Bob Mock');
});

test('adding an account: no dock, menu or bell, only an X where the bell is; the X cancels', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await feedLoaded(page);
  await page.locator('div[class*="z-[66]"] button').nth(4).click(); // from another page: the login shows anyway
  await page.waitForTimeout(600);
  const bell = (await page.getByRole('button', { name: 'Open notifications' }).first().boundingBox())!;
  await openMenu(page);
  await page.locator('[data-account-card]').click();
  await page.getByRole('button', { name: 'Add another account' }).click();
  const cancel = page.getByRole('button', { name: 'Cancel adding account' });
  await expect(cancel).toBeVisible();
  const x = (await cancel.boundingBox())!;
  expect(Math.abs(x.x - bell.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(x.y - bell.y)).toBeLessThanOrEqual(1);
  await expect(page.getByRole('button', { name: 'Open menu' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open notifications' })).toHaveCount(0);
  await expect.poll(async () => page.locator('div[class*="z-[66]"]').first().evaluate((el) => {
    const r = el.getBoundingClientRect(); return r.top >= innerHeight - 1 || getComputedStyle(el).opacity === '0';
  })).toBe(true);
  await expect(page.getByPlaceholder('alice.bsky.social').first()).toBeVisible();
  // The X does what the system's back does too.
  await cancel.click();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel adding account' })).toHaveCount(0);
  await expect(page.getByPlaceholder('alice.bsky.social')).toHaveCount(0);
});

// Sign in with Bluesky (services/oauth.ts): Bluesky sends the browser back with `?state=…&error=…` when the person
// cancels on its page. The accounts already signed in carry on, and the answer leaves the address bar.
test('coming back from a cancelled Bluesky sign-in keeps the account on screen and cleans the address', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/?state=cancelled-test&error=access_denied&iss=https%3A%2F%2Fbsky.social');
  await feedLoaded(page);
  expect(new URL(page.url()).search).toBe('');
  expect((await stored(page)).active).toBe(ALICE.did);
});

// Option C (docs/design/login/option-C.png): the butterfly beside Sign In, only where Bluesky can send the browser
// back (https, or 127.0.0.1 in development). At `localhost` (and a LAN address, or the Android app) it is hidden.
test('the Sign in with Bluesky button shows only where Bluesky can come back to the app', async ({ page }) => {
  await mockBluesky(page, { accounts: [] });
  await page.goto('/');
  const bluesky = page.getByRole('button', { name: 'Sign in with Bluesky' }).first();
  await expect(bluesky).toBeVisible();
  // The same app at `localhost` (the test server only listens on 127.0.0.1, so its files are fetched from there).
  const port = new URL(page.url()).port;
  await page.route(/^http:\/\/localhost:\d+\//, async (route) =>
    route.fulfill({ response: await route.fetch({ url: route.request().url().replace('//localhost:', '//127.0.0.1:') }) }));
  await page.goto(`http://localhost:${port}/`);
  await expect(page.getByRole('button', { name: 'Sign In' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Bluesky' })).toHaveCount(0);
});

// The Accounts drawer (Switch: the tests above) (design "C2", owner 2026-12-17, docs/design/accounts/): the side menu's card opens it; the
// active account first, "Switch" on the others, ⋯ → View profile / Sign out, "Add another account" = the login.
test('the Accounts drawer lists the accounts, signs one out and goes back to the menu', async ({ page }) => {
  await mockBluesky(page, { accounts: [ALICE, BOB] });
  await page.goto('/');
  await feedLoaded(page);
  await openMenu(page);
  const card = page.locator('[data-account-card]');
  await expect(card).toContainText('@alice.mock.test'); // the whole handle, no pill
  await card.click();
  const drawer = page.locator('[data-accounts-drawer]');
  await expect(drawer).toBeVisible();
  const rows = drawer.locator('[data-account-row]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('@alice.mock.test');
  await expect(rows.nth(0)).toContainText('Active');
  await expect(rows.nth(1).getByRole('button', { name: 'Switch' })).toBeVisible();

  // Back closes the drawer and leaves the menu open.
  await page.goBack();
  await expect(drawer).toHaveCount(0);
  await expect(card).toBeVisible();

  // Sign out of the other account: it leaves the list and the storage, the app stays on Alice.
  await card.click();
  await page.getByRole('button', { name: 'More for @bob.mock.test' }).click();
  await page.locator('[data-account-menu]').getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(rows).toHaveCount(1);
  expect((await stored(page)).sessions.map((s) => s.did)).toEqual([ALICE.did]);
  expect((await stored(page)).active).toBe(ALICE.did);
});
