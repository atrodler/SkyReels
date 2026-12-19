import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, BOB } from './mockBluesky';

// A profile that can't be seen as usual says why (owner 2026-12-18, docs/history/design/round-12-18/profile-status.png):
// deactivated, suspended, a block either way, or a mute. components/profile/ProfileStatus.tsx.

const JSON_HEADERS = { 'access-control-allow-origin': '*' };
const MOD_LIST = { uri: 'at://did:plc:modder/app.bsky.graph.list/spam', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', name: 'Mock Spam List', purpose: 'app.bsky.graph.defs#modlist', creator: { did: 'did:plc:modder', handle: 'modder.mock.test' } };

/**
 * Bob's profile as Bluesky answers it here: an error (deactivated / suspended) or a viewer. `after` is the viewer once
 * I undid it (unblock / unmute were sent).
 */
const openBobCard = async (page: Page, answer: { error?: string; viewer?: any }) => {
  await mockBluesky(page);
  let undone = false;
  page.on('request', (r) => { if (/deleteRecord|unmuteActor\b/.test(r.url()) && r.method() === 'POST') undone = true; });
  await page.route(/app\.bsky\.actor\.getProfile\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!(new URL(route.request().url()).searchParams.get('actor') ?? '').match(/bob|plc:testuser2/) && new URL(route.request().url()).searchParams.get('actor') !== BOB.did) return route.fallback();
    if (answer.error) return route.fulfill({ status: 400, headers: JSON_HEADERS, contentType: 'application/json', body: JSON.stringify({ error: answer.error, message: answer.error === 'AccountDeactivated' ? 'Account is deactivated' : 'Account has been suspended' }) });
    return route.fulfill({ status: 200, headers: JSON_HEADERS, contentType: 'application/json', body: JSON.stringify({ ...BOB, viewer: undone ? {} : answer.viewer }) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByText('bob.mock.test').first().click();
  const card = page.locator('div[class*="z-[900]"]');
  await expect(card.locator('[data-profile-avatar]')).toBeInViewport();
  await page.waitForTimeout(700);
  return card;
};
/** The floating tabs' layer (hidden by fading out). */
const tabsLayer = (page: Page) => page.locator('[data-profile-tabs-layer]').filter({ has: page.locator('[data-profile-tabs]') }).last();
const fullProfile = (page: Page) => page.locator('[data-profile-tab-content]').filter({ visible: true }).first();
const toFullProfile = async (page: Page, card: ReturnType<Page['locator']>) => {
  await card.locator('[data-profile-avatar]').click();
  await page.waitForTimeout(1200);
};

test('a deactivated account: the card and the profile say so, with no counts, buttons, posts or tabs', async ({ page }) => {
  const card = await openBobCard(page, { error: 'AccountDeactivated' });
  await expect(card.locator('[data-profile-status="deactivated"]')).toContainText('This account is deactivated');
  await expect(card.locator('[data-profile-stats]')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Message', exact: true })).toHaveCount(0);
  await toFullProfile(page, card);
  const status = fullProfile(page).locator('[data-profile-status="deactivated"]');
  await expect(status).toBeVisible();
  await expect(status).toContainText('Its owner turned it off for now');
  await expect(page.locator('[data-profile-stats]').filter({ visible: true })).toHaveCount(0);
  await expect(tabsLayer(page)).toHaveCSS('opacity', '0');
});

test('a suspended account says Bluesky took it down', async ({ page }) => {
  const card = await openBobCard(page, { error: 'AccountTakedown' });
  await expect(card.locator('[data-profile-status="suspended"]')).toContainText('This account is suspended');
  await toFullProfile(page, card);
  await expect(fullProfile(page).locator('[data-profile-status="suspended"]')).toContainText("Bluesky's moderation took it down");
});

test('an account I blocked: counts as dashes, Unblock on the profile; unblocking shows the posts again', async ({ page }) => {
  const card = await openBobCard(page, { viewer: { blocking: `at://did:plc:testuser1/app.bsky.graph.block/b1` } });
  await expect(card.locator('[data-profile-status="blocking"]')).toContainText('You blocked this account');
  await toFullProfile(page, card);
  const content = fullProfile(page);
  await expect(content.locator('[data-profile-status="blocking"]')).toBeVisible();
  await expect(page.locator('[data-profile-stats]').filter({ visible: true }).first()).toContainText('—');
  await content.getByRole('button', { name: 'Unblock' }).click();
  await expect(page.getByText('@bob.mock.test unblocked')).toBeVisible();
  await expect(content.locator('[data-profile-status]')).toHaveCount(0);
  await expect(tabsLayer(page)).toHaveCSS('opacity', '1');
});

test('an account that blocked me: no buttons but the options, nothing to undo', async ({ page }) => {
  const card = await openBobCard(page, { viewer: { blockedBy: true } });
  const status = card.locator('[data-profile-status="blockedBy"]');
  await expect(status).toContainText('This account blocked you');
  await expect(status.getByRole('button')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Profile options' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Message', exact: true })).toHaveCount(0);
});

test('a muted account: an amber strip above its posts, which still show; Unmute removes it', async ({ page }) => {
  const card = await openBobCard(page, { viewer: { muted: true } });
  await expect(card.locator('[data-profile-status="muted"]')).toContainText('You muted this account');
  await toFullProfile(page, card);
  const strip = page.locator('[data-profile-status="muted"]').filter({ visible: true }).first();
  await expect(strip).toBeVisible();
  await expect(tabsLayer(page)).toHaveCSS('opacity', '1');
  await strip.getByRole('button', { name: 'Unmute' }).click();
  await expect(page.getByText('@bob.mock.test unmuted')).toBeVisible();
  await expect(page.locator('[data-profile-status="muted"]').filter({ visible: true })).toHaveCount(0);
});

test('muted through a moderation list: the strip names the list and opens it', async ({ page }) => {
  const card = await openBobCard(page, { viewer: { muted: true, mutedByList: MOD_LIST } });
  const strip = card.locator('[data-profile-status="muted"]');
  await expect(strip).toContainText('Muted by the list Mock Spam List');
  await strip.getByRole('button', { name: 'Open list' }).click();
  await expect(page.getByRole('dialog', { name: 'List' })).toBeInViewport();
});
