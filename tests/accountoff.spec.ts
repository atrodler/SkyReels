import { expect, test, type Page } from '@playwright/test';
import { ALICE, BOB, mockBluesky } from './mockBluesky';

/**
 * My own account turned off somewhere else (owner 2027-01-02, docs/specs/signed-out.md): Home says why instead of an empty
 * app or the login page. Bluesky's own answers: a deactivated account still renews its session (`active: false`) and its
 * profile is refused; a suspended one is refused already there.
 */
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };
const refuse = (status: number, error: string, message: string) => ({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error, message }) });

/** The account is off until `state.off` says otherwise. */
const turnOff = async (page: Page, kind: 'deactivated' | 'suspended', did = ALICE.did) => {
  const state = { off: true };
  await page.route(/app\.bsky\.actor\.getProfile\?/, (route) => state.off && decodeURIComponent(route.request().url()).includes(did)
    ? route.fulfill(kind === 'deactivated' ? refuse(400, 'AccountDeactivated', 'Account is deactivated') : refuse(400, 'AccountTakedown', 'Account has been suspended'))
    : route.fallback());
  await page.route(/server\.activateAccount/, (route) => { state.off = false; return route.fulfill({ status: 200, headers: CORS, body: '' }); });
  return state;
};
const suspendedSession = (did: string) => (owner: string) => owner === did ? { status: 401, body: { error: 'AccountTakedown', message: 'Account has been taken down' } } : undefined;
const like = (page: Page) => page.getByRole('button', { name: 'Like', exact: true }).filter({ visible: true }).first();
test.beforeEach(({ page }) => { page.setDefaultTimeout(9_000); });
const notice = (page: Page) => page.locator('[data-account-off]');

test('a deactivated account says so, keeps its name and is turned on again from there', async ({ page }) => {
  await mockBluesky(page);
  await turnOff(page, 'deactivated');
  await page.goto('/');
  await expect(notice(page)).toHaveAttribute('data-account-off', 'deactivated');
  await expect(notice(page)).toContainText(`@${ALICE.handle}`);
  await expect(page.locator('[data-post-stage], video')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reactivate my account' }).click();
  await expect(like(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test('with an app password it is turned on again in Bluesky, and coming back opens the app', async ({ page }) => {
  await mockBluesky(page, { access: 'appPassword' });
  const state = await turnOff(page, 'deactivated');
  await page.goto('/');
  await page.evaluate(() => { (window as any).opened = []; window.open = (url) => { (window as any).opened.push(String(url)); return null; }; });
  await page.getByRole('button', { name: 'Reactivate it on Bluesky' }).click();
  expect(await page.evaluate(() => (window as any).opened)).toEqual(['https://bsky.app']);
  state.off = false;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(notice(page)).toHaveCount(0);
});

test('a suspended account says so instead of the login page; it asks Bluesky, and can’t post', async ({ page }) => {
  await mockBluesky(page, { onRefresh: suspendedSession(ALICE.did) });
  await turnOff(page, 'suspended');
  await page.goto('/');
  await expect(notice(page)).toHaveAttribute('data-account-off', 'suspended');
  await expect(page.getByRole('button', { name: 'Ask Bluesky to review it' })).toBeVisible();
  await page.locator('button:has(svg.lucide-plus)').filter({ visible: true }).last().click();
  await expect(page.getByText('Your account is suspended', { exact: true }).last()).toBeVisible();
  await expect(page.locator('[data-composer]')).toHaveCount(0);
});

test('from the notice: another account, or out of this one', async ({ page }) => {
  await mockBluesky(page, { accounts: [ALICE, BOB], onRefresh: suspendedSession(ALICE.did) });
  await turnOff(page, 'suspended');
  await page.goto('/');
  await notice(page).getByRole('button', { name: 'Switch account' }).click();
  await expect(page.locator(`[data-account-row="${ALICE.handle}"]`)).toContainText('Active');
  await page.locator(`[data-account-row="${BOB.handle}"]`).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('SKYREELS_ACTIVE_DID'))).toBe(BOB.did);
  await expect(like(page)).toBeVisible();
  // And back to the one turned off: it opens, and says why.
  await page.evaluate((did) => localStorage.setItem('SKYREELS_ACTIVE_DID', did), ALICE.did);
  await page.goto('/');
  await notice(page).getByRole('button', { name: 'Log out' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('SKYREELS_SESSIONS')!).map((s: any) => s.did))).toEqual([BOB.did]);
  await expect(notice(page)).toHaveCount(0);
});

test('turned off while the app is open: the first thing refused says it', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(like(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.route(/repo\.createRecord/, (route) => route.fulfill(refuse(401, 'AccountDeactivated', 'Account is deactivated')));
  await like(page).click();
  await expect(notice(page)).toHaveAttribute('data-account-off', 'deactivated');
});

test('a session that can’t be renewed for another reason still asks to sign in', async ({ page }) => {
  await mockBluesky(page, { onRefresh: () => ({ status: 401, body: { error: 'ExpiredToken', message: 'Token has expired' } }) });
  await page.goto('/');
  await expect(page.getByText('Protocol Handle').first()).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test('on a big screen the notice is in the post’s place, with the menu beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockBluesky(page);
  await turnOff(page, 'deactivated');
  await page.goto('/');
  await expect(notice(page)).toBeVisible();
  await expect(page.locator('[data-sidebar]')).toBeVisible();
  const card = (await notice(page).locator('> div').boundingBox())!;
  expect(card.width).toBe(336);
});
