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
const openIdentity = async (page: Page, verification: unknown, labels: object[] = []) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.actor\.getProfile\?/, (r) => r.fulfill(reply({ ...ALICE, verification, labels })));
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

test('Network identity: the verification is there from the start, with the other rows', async ({ page }) => {
  await mockBluesky(page);
  let isSlow = false;
  await page.route(/app\.bsky\.actor\.getProfile\?/, (r) => (isSlow ? undefined : r.fulfill(reply({ ...ALICE, verification: VERIFIED }))));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  const details = page.getByRole('button', { name: 'Identity details' }).filter({ visible: true }).first();
  await expect(details.locator('[data-tick]')).toBeVisible();
  isSlow = true;
  await details.click();
  await expect(page.locator('[data-identity-row="Handle"]')).toBeVisible();
  await expect(page.locator('[data-identity-row="Verification"]')).toHaveText(/Verified by .*Checking…/, { timeout: 200 });
});

const bot = (src: string) => [{ src, uri: `at://${src}/app.bsky.actor.profile/self`, val: 'bot', cts: '2026-05-15T11:44:20.047Z' }];

const automatedPost = async (page: Page, labeledBy: string) => {
  await mockBluesky(page);
  const post = mockPost('b', { ...BOB, labels: bot(labeledBy) }, 'Who wrote this?', photo);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post }] })));
  await page.goto('/');
  await expect(pill(page, 'bob')).toBeVisible();
};

test('an account its owner marked as automated has the robot, before the tick', async ({ page }) => {
  await automatedPost(page, BOB.did);
  const signs = pill(page, 'bob').locator('[data-tick], [data-bot]');
  await expect(signs).toHaveCount(2);
  await expect(signs.first()).toHaveAccessibleName('Automated account');
  await expect(signs.last()).toHaveAttribute('data-tick', 'verified');
});

test('a robot label somebody else put doesn\'t count', async ({ page }) => {
  await automatedPost(page, 'did:plc:somebodyelse');
  await expect(pill(page, 'bob').locator('[data-tick]')).toHaveCount(1);
  await expect(pill(page, 'bob').locator('[data-bot]')).toHaveCount(0);
});

test('Network identity says the account is automated, only when it is', async ({ page }) => {
  await openIdentity(page, undefined, bot(ALICE.did));
  await expect(page.locator('[data-identity-row="Automated account"]')).toContainText('Marked as automated by its owner');
  await openIdentity(page, undefined);
  await expect(page.locator('[data-identity-row="Automated account"]')).toHaveCount(0);
});

test('on a narrow phone a long name shortens and the signs stay whole: post, comment and the profile\'s top bar', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await mockBluesky(page);
  const long = { ...BOB, handle: 'a-gallery-with-a-long-name.bsky.social', labels: bot(BOB.did) };
  const post = mockPost('b', long, 'Who wrote this?', photo);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post }] })));
  await page.route(/app\.bsky\.(feed\.getPostThread)\b/, (r) => r.fulfill(reply({ thread: { $type: 'app.bsky.feed.defs#threadViewPost', post, replies: [{ $type: 'app.bsky.feed.defs#threadViewPost', post: { ...mockPost('c', long, 'A reply'), record: { $type: 'app.bsky.feed.post', text: 'A reply', createdAt: post.record.createdAt, reply: { root: { uri: post.uri, cid: post.cid }, parent: { uri: post.uri, cid: post.cid } } } }, replies: [] }] } })));
  await page.route(/app\.bsky\.actor\.getProfile\?/, (r) => r.fulfill(reply({ ...ALICE, handle: 'alice-with-a-long-name.mock.test', labels: bot(ALICE.did) })));
  const isWhole = async (within: string) => {
    const signs = page.locator(`${within} [data-username-pill]`).first().locator('[data-tick], [data-bot]');
    await expect(signs).toHaveCount(2);
    // Nothing on top of them and nothing cutting them: a point near each edge of each sign belongs to it.
    for (const sign of await signs.all()) {
      await expect.poll(() => sign.evaluate((el) => {
        const r = el.getBoundingClientRect(), y = r.top + r.height / 2;
        return [r.left + 1, r.right - 2].every((x) => document.elementsFromPoint(x, y).includes(el));
      })).toBe(true);
    }
    const pill = page.locator(`${within} [data-username-pill]`).first();
    expect(await pill.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(24);
  };
  await page.goto('/');
  await isWhole('[data-active]');
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect(page.getByText('A reply').first()).toBeVisible();
  await page.waitForTimeout(600);
  await isWhole('[data-comment]');
  await page.goto('/'); await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await isWhole('[data-bar-pill]');
});

test('a name is never shortened while there is room: post, profile card and the profile\'s top bar', async ({ page }) => {
  await mockBluesky(page);
  const bob = { ...BOB, handle: 'long-gallery.bsky.social', labels: bot(BOB.did) };
  const post = mockPost('b', bob, 'Who wrote this?', photo);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.fulfill(reply({ feed: [{ post }] })));
  await page.route(/app\.bsky\.actor\.getProfile\?/, (r) => r.fulfill(reply(/testuser2|long-gallery/.test(r.request().url()) ? bob : { ...ALICE, handle: 'alice-gallery.test', labels: bot(ALICE.did) })));
  const isWhole = (within: string) => expect.poll(() => page.locator(`${within} [data-username-pill]`).first().evaluate((el) =>
    [...el.querySelectorAll('.truncate')].map((t) => t.scrollWidth <= t.clientWidth))).not.toContain(false);
  await page.goto('/');
  await expect(pill(page, 'long-gallery')).toBeVisible();
  await isWhole('[data-active]');
  await pill(page, 'long-gallery').click();
  await expect(page.locator('[data-profile-pill]')).toContainText('long-gallery');
  await isWhole('[data-profile-pill]');
  await page.goto('/?own'); await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await expect(page.locator('[data-bar-pill]')).toContainText('alice-gallery');
  await isWhole('[data-bar-pill]');
});
