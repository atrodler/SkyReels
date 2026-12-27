import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB, VERIFIED } from './mockBluesky';

// The blue tick (docs/specs/profile.md, *Verification*): only who Bluesky says a trusted source verified, never the domain.

const reply = (body: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers' }, contentType: 'application/json', body: JSON.stringify(body) });
const NONE = { verifications: [], verifiedStatus: 'none', trustedVerifierStatus: 'none' };
const INVALID = { verifications: [{ ...VERIFIED.verifications[0], isValid: false }], verifiedStatus: 'invalid', trustedVerifierStatus: 'none' };
const photo = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: '', aspectRatio: { width: 1080, height: 1350 } }] };
const pill = (page: Page, handle: string) => page.locator('[data-active] [data-username-pill]').filter({ hasText: handle }).first();

const PEOPLE: [string, unknown, string | null][] = [
  ['own-domain.test', undefined, null],
  ['famous.bsky.social', VERIFIED, 'Verified'],
  ['newspaper.test', { ...NONE, trustedVerifierStatus: 'valid', verifiedStatus: 'valid' }, 'Trusted source'],
  ['changed.test', INVALID, null],
];
for (const [handle, verification, tick] of PEOPLE) {
  test(`${handle}: ${tick ?? 'no tick'}`, async ({ page }) => {
    await mockBluesky(page);
    const post = mockPost('v', { ...BOB, handle, verification }, 'Who wrote this?', photo);
    await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post }] })));
    await page.goto('/');
    await expect(pill(page, handle.split('.')[0])).toBeVisible();
    const ticks = pill(page, handle.split('.')[0]).locator('[data-tick]');
    if (tick) await expect(ticks).toHaveAccessibleName(tick); else await expect(ticks).toHaveCount(0);
  });
}

/** My own identity drawer, with what Bluesky answers about my verification. */
const openIdentity = async (page: Page, verification: unknown) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.actor\.getProfile\?/, (r) => r.fulfill(reply({ ...ALICE, verification })));
  await page.route(/app\.bsky\.actor\.getProfiles\?/, (r) => r.fulfill(reply({ profiles: [{ ...BOB, did: 'did:plc:mockbluesky', handle: 'bsky.app', displayName: 'Bluesky' }] })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.getByRole('button', { name: 'Identity details' }).filter({ visible: true }).first().click();
  await expect(page.getByRole('button', { name: 'Check again' })).toBeEnabled();
  return page.locator('[data-identity-row="Verification"]');
};

test('Network identity says who verified them and when, and opens the list', async ({ page }) => {
  const row = await openIdentity(page, { ...VERIFIED, verifications: [{ ...VERIFIED.verifications[0], issuer: 'did:plc:lens', issuerDisplayName: 'The Lens', createdAt: '2025-08-03T10:00:00.000Z' }, ...VERIFIED.verifications] });
  await expect(row).toContainText('Verified by 2 trusted sources');
  await expect(row).toContainText('Since April 2025');
  await expect(row).toHaveAttribute('data-sign', 'ok');
  await row.getByRole('button').click();
  await expect(row.locator('[data-verified-by]')).toHaveText([/^BlueskyApr 21, 2025$/, /^The LensAug 3, 2025$/]);
  await expect(row.locator('[data-verified-by]').last()).toBeInViewport();
});

test('Network identity: one source by its name, a trusted source, one that isn\'t valid, and nothing for the rest', async ({ page }) => {
  let row = await openIdentity(page, VERIFIED);
  await expect(row).toContainText('Verified by Bluesky');
  row = await openIdentity(page, { ...NONE, trustedVerifierStatus: 'valid' });
  await expect(row).toContainText('Trusted sourceChosen by Bluesky to verify others');
  row = await openIdentity(page, INVALID);
  await expect(row).toContainText('Not verified now');
  await expect(row).toHaveAttribute('data-sign', 'warn');
  row = await openIdentity(page, undefined);
  await expect(row).toHaveCount(0);
  await expect(page.locator('[data-identity-row="Handle"]')).toBeVisible();
});
