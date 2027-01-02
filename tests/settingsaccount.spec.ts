import { test, expect, type Page } from '@playwright/test';
import { openSignIn, mockBluesky, type MockState } from './mockBluesky';

// Settings → the account itself (owner 2026-12-19, docs/specs/settings.md "The account"): handle, email, password,
// app passwords, deactivate, delete, hide from algorithmic feeds, chat data. Everything works in the app when the
// session may do it; otherwise the row is greyed with an arrow to bsky.app (services/accountAccess.ts).

const openApp = async (page: Page, options: Parameters<typeof mockBluesky>[1] = {}) => {
  const { state } = await mockBluesky(page, options);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  await page.waitForTimeout(500);
};

const settings = (page: Page) => page.getByRole('dialog', { name: /Settings|About This App|Account|Feeds|Display|Notifications|Privacy|In-app Notifications|Change Handle|Email|Change Password|App Passwords|Deactivate Account|Delete Account|Chat Data|Two-Factor/ });
const row = (page: Page, label: string) => settings(page).getByRole('button', { name: new RegExp(`^${label}`) }).first();
/** Opens one of Settings' categories, from any of its pages (phones: back to the list first). */
const category = async (page: Page, name: string) => {
  const back = settings(page).getByRole('button', { name: /^Back to / });
  while (await back.count()) { await back.click(); await page.waitForTimeout(100); }
  await settings(page).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(settings(page).getByRole('heading', { name, exact: true })).toBeVisible();
};
const wrote = (state: MockState, method: string) => state.writes.filter((w) => w.method === method);
const elsewhere = (page: Page, id: string) => settings(page).locator(`[data-setting="${id}"]`);

test('main password: everything is in the app, nothing greyed', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  for (const [name, labels] of [['Account', ['Change Handle', 'Email', 'Change Password', 'App Passwords', 'Two-Factor Authentication', 'Deactivate Account', 'Delete Account', 'Chat Data']], ['Privacy', ['Hide From Algorithmic Feeds']]] as const) {
    await category(page, name);
    for (const label of labels) await expect(row(page, label)).toBeVisible();
    await expect(settings(page).locator('[data-elsewhere]')).toHaveCount(0);
  }
});

test('change the handle: a bsky.social name, or an own domain once it is verified', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'Change Handle').click();
  await settings(page).getByRole('textbox', { name: 'New handle' }).fill('newname');
  await settings(page).getByRole('button', { name: 'Change' }).click();
  await expect(page.getByText('Your handle is now @newname.bsky.social')).toBeVisible();
  expect(wrote(state, 'com.atproto.identity.updateHandle')[0].body).toEqual({ handle: 'newname.bsky.social' });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('SKYREELS_SESSIONS')!)[0].handle)).toBe('newname.bsky.social');

  await settings(page).getByRole('tab', { name: 'My own domain' }).click();
  await settings(page).getByRole('textbox', { name: 'Your domain' }).fill('me.example.com');
  await expect(settings(page).locator('[data-handle-steps]')).toContainText('_atproto.me.example.com');
  await expect(settings(page).locator('[data-handle-steps]')).toContainText('did=did:plc:testuser1');
  await settings(page).getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText(/Bluesky couldn't verify that domain yet/)).toBeVisible();
});

test('email: change it with the code sent to the old one, then confirm the new one', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'Email').click();
  await expect(settings(page)).toContainText('mock@mock.test');
  await expect(settings(page)).toContainText('Confirmed');
  await settings(page).getByRole('textbox', { name: 'New email' }).fill('new@mock.test');
  await settings(page).getByRole('button', { name: 'Change' }).click();
  await settings(page).getByRole('textbox', { name: 'Code to change the email' }).fill('ABCDE-12345');
  await settings(page).getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => state.email).toBe('new@mock.test');
  await expect(settings(page)).toContainText('Not confirmed yet');
  await settings(page).getByRole('button', { name: 'Confirm' }).click();
  await settings(page).getByRole('textbox', { name: 'Code from the email' }).fill('ABCDE-12345');
  await settings(page).getByRole('button', { name: 'Confirm' }).click();
  await expect.poll(() => state.emailConfirmed).toBe(true);
  await expect(settings(page)).toContainText('Confirmed');
});

test('password: a code by email, then the new password', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'Change Password').click();
  await expect(settings(page).getByRole('textbox', { name: 'Email of your account' })).toHaveValue('mock@mock.test');
  await settings(page).getByRole('button', { name: 'Send code' }).click();
  await expect.poll(() => wrote(state, 'com.atproto.server.requestPasswordReset')[0]?.body).toEqual({ email: 'mock@mock.test' });
  await settings(page).getByRole('textbox', { name: 'Code from the email' }).fill('ABCDE-12345');
  await settings(page).getByLabel('New password').fill('a-new-password');
  await settings(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Password changed')).toBeVisible();
  expect(wrote(state, 'com.atproto.server.resetPassword')[0].body).toEqual({ token: 'ABCDE-12345', password: 'a-new-password' });
});

test('app passwords: listed, a new one shown once, one deleted after a second tap', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'App Passwords').click();
  await expect(settings(page)).toContainText('SkyReels');
  await settings(page).getByRole('textbox', { name: 'App password name' }).fill('My laptop');
  await settings(page).getByRole('checkbox', { name: 'Allow access to your direct messages' }).check();
  await settings(page).getByRole('button', { name: 'Create' }).click();
  await expect(settings(page).locator('[data-new-app-password]')).toContainText('abcd-efgh-ijkl-mnop');
  expect(wrote(state, 'com.atproto.server.createAppPassword')[0].body).toEqual({ name: 'My laptop', privileged: true });
  await expect(settings(page)).toContainText('My laptop');
  const remove = settings(page).getByRole('button', { name: 'Delete SkyReels' });
  await remove.click();
  await expect(remove).toHaveText('Sure?');
  expect(wrote(state, 'com.atproto.server.revokeAppPassword')).toHaveLength(0);
  await remove.click();
  await expect.poll(() => state.appPasswords.map((p) => p.name)).toEqual(['My laptop']);
});

test('hide from algorithmic feeds is a record on Bluesky', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Privacy');
  await row(page, 'Hide From Algorithmic Feeds').click();
  await expect.poll(() => state.contentVisibility?.hideFromAlgorithmicRecommendations).toBe(true);
  await expect(row(page, 'Hide From Algorithmic Feeds')).toHaveAttribute('aria-pressed', 'true');
});

test('chat data: export downloads the chats; delete asks a second tap', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'Chat Data').click();
  const download = page.waitForEvent('download');
  await row(page, 'Export Chat Data').click();
  expect((await download).suggestedFilename()).toMatch(/^bluesky-chats-.*\.jsonl$/);
  await settings(page).getByRole('button', { name: 'Delete all my chat data' }).click();
  expect(wrote(state, 'chat.bsky.actor.deleteAccount')).toHaveLength(0);
  await settings(page).getByRole('button', { name: 'Tap again: delete every chat' }).click();
  await expect.poll(() => wrote(state, 'chat.bsky.actor.deleteAccount')).toHaveLength(1);
});

const signIn = async (page: Page, handle = 'alice.mock.test') => {
  await page.getByPlaceholder('alice.bsky.social').first().fill(handle);
  await page.getByPlaceholder('•••• •••• •••• ••••').first().fill('main-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).first().click();
};

test('deactivate signs out; signing in again offers to reactivate it', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'Deactivate Account').click();
  await settings(page).getByRole('button', { name: 'Deactivate account' }).click();
  await settings(page).getByRole('button', { name: 'Tap again to deactivate' }).click();
  await expect(page.locator('[data-logo-button]')).toBeVisible(); // the app without an account
  expect(state.deactivated).toBe(true);

  await openSignIn(page);
  await signIn(page);
  const panel = page.locator('[data-login-deactivated]');
  await expect(panel).toContainText('@alice.mock.test is deactivated');
  await panel.getByRole('button', { name: 'Reactivate' }).click();
  await expect.poll(() => state.deactivated).toBe(false);
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toHaveCount(0);
});

test('delete the account: a code by email and the main password, then a second tap', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Account');
  await row(page, 'Delete Account').click();
  await settings(page).getByRole('button', { name: 'Send a code to my email' }).click();
  await settings(page).getByRole('textbox', { name: 'Code from the email' }).fill('ABCDE-12345');
  await settings(page).getByLabel('Your main password').fill('main-password');
  await settings(page).getByRole('button', { name: 'Delete my account' }).click();
  expect(wrote(state, 'com.atproto.server.deleteAccount')).toHaveLength(0);
  await settings(page).getByRole('button', { name: 'Tap again: delete it forever' }).click();
  await expect(page.locator('[data-logo-button]')).toBeVisible();
  expect(wrote(state, 'com.atproto.server.deleteAccount')[0].body).toEqual({ did: 'did:plc:testuser1', password: 'main-password', token: 'ABCDE-12345' });
});

test('with two-factor sign-in on, signing in asks for the emailed code', async ({ page }) => {
  const { state } = await mockBluesky(page, { accounts: [] });
  state.emailAuthFactor = true;
  await page.goto('/');
  await openSignIn(page);
  await signIn(page);
  await expect(page.getByText('Bluesky emailed you a sign-in code. Type it below.').first()).toBeVisible();
  await page.getByRole('textbox', { name: 'Sign-in code from the email' }).first().fill('ABCDE-12345');
  await page.getByRole('button', { name: 'Sign In', exact: true }).first().click();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
});

test('app password: what it can\'t do is greyed with an arrow and opens bsky.app', async ({ page }) => {
  await openApp(page, { access: 'appPassword' });
  await openSettings(page);
  await category(page, 'Account');
  for (const id of ['twoFactor', 'deactivate', 'delete', 'chatData']) {
    await expect(elsewhere(page, id)).toHaveAttribute('data-elsewhere', '');
    await expect(elsewhere(page, id).locator('[data-elsewhere-arrow]')).toBeVisible();
  }
  // The message notifications are on In-app Notifications' page.
  await category(page, 'Notifications');
  await elsewhere(page, 'inApp').getByRole('button').first().click();
  for (const id of ['chatNotify.chat', 'chatNotify.chatRequest']) {
    await expect(elsewhere(page, id)).toHaveAttribute('data-elsewhere', '');
    await expect(elsewhere(page, id).locator('[data-elsewhere-arrow]')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Back to Notifications' }).click();
  // What an app password can do stays normal.
  await category(page, 'Privacy');
  await expect(elsewhere(page, 'hideFromAlgorithms')).not.toHaveAttribute('data-elsewhere', '');
  await category(page, 'Account');
  for (const id of ['handle', 'email', 'password', 'appPasswords']) {
    await expect(elsewhere(page, id)).not.toHaveAttribute('data-elsewhere', '');
  }
  await expect(elsewhere(page, 'twoFactor')).toContainText('On bsky.app');
  // What the row opens (window.open), recorded instead of leaving the app.
  await page.evaluate(() => { (window as any).__opened = []; window.open = ((url: string) => { (window as any).__opened.push(url); return null; }) as any; });
  await elsewhere(page, 'deactivate').getByRole('button').click();
  await expect.poll(() => page.evaluate(() => (window as any).__opened)).toEqual(['https://bsky.app/settings/account']);
  await expect(settings(page)).toHaveAttribute('aria-label', 'Account'); // nothing opened here

  // Inside: confirming the email works, changing it and creating app passwords are on bsky.app.
  await row(page, 'Email').click();
  await expect(elsewhere(page, 'changeEmail')).toHaveAttribute('data-elsewhere', '');
  await page.goBack();
  await row(page, 'App Passwords').click();
  await expect(elsewhere(page, 'createAppPassword')).toHaveAttribute('data-elsewhere', '');
  await expect(settings(page).getByRole('button', { name: 'Delete SkyReels' })).toBeVisible();
});

test('an app password allowed to read messages keeps the chat settings', async ({ page }) => {
  await openApp(page, { access: 'appPasswordPrivileged' });
  await openSettings(page);
  await category(page, 'Account');
  await expect(elsewhere(page, 'chatData')).not.toHaveAttribute('data-elsewhere', '');
  await expect(elsewhere(page, 'deactivate')).toHaveAttribute('data-elsewhere', '');
  await category(page, 'Notifications');
  await elsewhere(page, 'inApp').getByRole('button').first().click();
  await expect(elsewhere(page, 'chatNotify.chat')).not.toHaveAttribute('data-elsewhere', '');
});
