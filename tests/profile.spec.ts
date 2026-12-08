import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE } from './mockBluesky';

// The full profile uses the profile card's layout (components/ProfileSummary.tsx).

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);

const openProfile = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
};

/** The name in the profile's top bar (the big one is the other h2). */
const barName = (page: Page) => page.locator('div.sticky.top-0 h2', { hasText: 'Alice Mock' });

test('the name shows in the top bar only after scrolling past it', async ({ page }) => {
  await openProfile(page);
  await expect(barName(page)).toHaveCSS('opacity', '0');
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 200; });
  await expect(barName(page)).toHaveCSS('opacity', '1');
  await scroller.evaluate((el) => { el.scrollTop = 0; });
  await expect(barName(page)).toHaveCSS('opacity', '0');
});

test('DID and PDS host are not on the profile; the handle pill opens them', async ({ page }) => {
  await openProfile(page);
  await expect(page.getByText(/DID \(Identity\)|PDS Host/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Profile options' })).toBeVisible();
  await page.getByRole('button', { name: 'Identity details' }).filter({ visible: true }).first().click();
  await expect(page.getByText(/did:plc:/).first()).toBeVisible();
});

// Design round 4 "A · Tight" (owner 2026-12-08, docs/design/profile/options-4.png).
test('the header: name and pill take turns, stats under them, photo as tall as both, compact buttons, active tab named', async ({ page }) => {
  await openProfile(page);
  const box = async (sel: string) => (await page.locator(sel).filter({ visible: true }).first().boundingBox())!;
  const row = await box('[data-profile-name-row]');
  const avatar = await box('[data-profile-avatar]');
  const stats = await box('[data-profile-stats]');
  expect(avatar.height).toBe(70);
  expect(stats.height).toBe(40);
  expect(row.height).toBe(24);
  expect(Math.abs(avatar.y - row.y)).toBeLessThan(1);
  expect(Math.abs(avatar.y + avatar.height - (stats.y + stats.height))).toBeLessThan(1);
  // Side margins: 12 px (the top grid's edge).
  expect(Math.round(row.x)).toBe(12);
  // The name and the handle pill take turns in the same line (a looping animation).
  const anim = async (sel: string) => page.locator(sel).filter({ visible: true }).first().evaluate((el) => getComputedStyle(el).animationName);
  expect(await anim('[data-profile-name-row] > span:first-child')).toBe('nameTurn');
  expect(await anim('[data-profile-pill]')).toBe('pillTurn');
  const edit = await box('button:text-is("Edit profile")');
  const share = (await page.locator('button:text-is("Edit profile")').filter({ visible: true }).first().locator('xpath=..').getByRole('button', { name: 'Share' }).boundingBox())!;
  expect(edit.height).toBe(32);
  expect(share.height).toBe(32);
  // Only the active tab shows its name; the white pill slides to the tab tapped.
  const tabs = page.locator('[data-profile-tabs] button[aria-pressed]');
  await expect(tabs).toHaveCount(5);
  const labelWidth = (i: number) => tabs.nth(i).locator('[data-tab-label]').evaluate((el) => el.getBoundingClientRect().width);
  await expect(tabs.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => labelWidth(0)).toBeGreaterThan(20);
  for (let i = 1; i < 5; i++) expect(await labelWidth(i)).toBe(0);
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => labelWidth(0)).toBe(0);
  await expect.poll(() => labelWidth(2)).toBeGreaterThan(20);
  const pill = page.locator('[data-tab-pill]');
  await expect.poll(async () => {
    const [p, t] = [await pill.boundingBox(), await tabs.nth(2).boundingBox()];
    return Math.abs(p!.x - t!.x) + Math.abs(p!.width - t!.width);
  }).toBeLessThan(1);
  // "Posts" in the stats goes back to the Posts tab.
  await page.locator('[data-profile-stat="posts"]').filter({ visible: true }).first().click();
  await expect(tabs.nth(0)).toHaveAttribute('aria-pressed', 'true');
});

/** My profile, with this description. */
const openProfileWithBio = async (page: Page, description: string) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.actor\.getProfile\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!(new URL(route.request().url()).searchParams.get('actor') ?? '').match(/alice|plc:testuser1/)) return route.fallback();
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ...ALICE, description }) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
};

test('no description: nothing is shown (never a made-up one)', async ({ page }) => {
  await openProfileWithBio(page, '');
  await expect(page.locator('[data-profile-stats]').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('[data-profile-bio]')).toHaveCount(0);
  await expect(page.getByText(/Digital (explorer|creator)/)).toHaveCount(0);
});

test('a long description ends in … and opens with a tap anywhere; a #tag searches it', async ({ page }) => {
  const long = 'Street photography in Buenos Aires, film and digital. New series every month about the city at night, its bars, buses and the people who keep it awake until the morning comes back. Prints and zines in the shop, write me for anything. #streetphotography';
  await openProfileWithBio(page, long);
  const bio = page.locator('[data-profile-bio]').filter({ visible: true }).first();
  await expect(bio).toBeVisible();
  const clamped = await bio.evaluate((el) => ({ clamp: getComputedStyle(el).webkitLineClamp, cut: el.scrollHeight > el.clientHeight + 1 }));
  expect(clamped).toEqual({ clamp: '3', cut: true });
  await bio.click({ position: { x: 20, y: 5 } });
  await expect(bio).toHaveAttribute('data-expanded', 'true');
  expect(await bio.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await bio.getByText('#streetphotography').click();
  await expect(page.locator('input[type="text"], input[type="search"]').filter({ visible: true }).first()).toHaveValue('#streetphotography');
});

test('the pinned post is the first tile, shown once; pinning from the menu keeps the profile record', async ({ page }) => {
  const { state } = await mockBluesky(page);
  // A profile record with its photo (a blob): pinning must write it back unchanged.
  const avatarBlob = { $type: 'blob', ref: { $link: 'bafkreiavatar' }, mimeType: 'image/jpeg', size: 1234 };
  state.profileRecord = { ...state.profileRecord, avatar: avatarBlob };
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
  const tiles = page.locator('div.grid.grid-cols-3 > div.aspect-\\[3\\/4\\]').filter({ visible: true });
  await expect(tiles.first()).toBeVisible();
  await expect(page.locator('[data-pinned]')).toHaveCount(0);
  const count = await tiles.count();

  // Open my landscape post and pin it from its menu.
  await tiles.nth(1).click();
  await page.waitForTimeout(800);
  // The "More options" of the post on screen (other pages keep theirs off to the side).
  const more = page.getByRole('button', { name: 'More options' });
  const n = await more.count();
  for (let i = 0; i < n; i++) {
    const b = await more.nth(i).boundingBox();
    if (b && b.x >= 0 && b.x < 390 && b.y >= 0 && b.y < 844) { await more.nth(i).click(); break; }
  }
  await page.getByText('Pin to profile', { exact: true }).click();
  await expect.poll(() => state.profileRecord.pinnedPost?.uri ?? '').toContain('/landscape');
  expect(state.profileRecord.avatar).toEqual(avatarBlob);
  await page.keyboard.press('Escape');
  await page.goBack();

  await expect(page.locator('[data-pinned]').filter({ visible: true })).toHaveCount(1);
  await expect(tiles.first().locator('[data-pinned]')).toBeVisible();
  await expect(tiles).toHaveCount(count);
});

test('Followers and Following are two drawers with a title, people I follow first, the list in a rounded box', async ({ page }) => {
  await mockBluesky(page);
  const person = (n: number, following: boolean) => ({ did: `did:plc:p${n}`, handle: `p${n}.mock.test`, displayName: `Person ${n}`, avatar: `https://img.mock.test/avatar-${n}.svg`, viewer: following ? { following: `at://${ALICE.did}/app.bsky.graph.follow/f${n}` } : {} });
  const reply = (body: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/app\.bsky\.graph\.getFollowers/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill(reply({ subject: ALICE, followers: Array.from({ length: 30 }, (_, i) => person(i, i === 12 || i === 20)) })));
  await page.route(/app\.bsky\.graph\.getKnownFollowers/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill(reply({ subject: ALICE, followers: [person(20, true), person(12, true)] })));
  await page.route(/app\.bsky\.graph\.getFollows/, (route) => route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill(reply({ subject: ALICE, follows: [person(40, false), person(41, true), person(42, false), person(43, true)] })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);

  await page.locator('[data-profile-stat="followers"]').filter({ visible: true }).first().click();
  const followers = page.getByRole('dialog', { name: 'Followers' });
  await expect(followers.getByRole('heading', { name: 'Followers' })).toBeVisible();
  await expect(followers.getByRole('button', { name: 'Following', exact: true }).first()).toBeVisible();
  const rows = followers.locator('[data-follows-row]');
  await expect(rows).toHaveCount(30);
  expect(await rows.evaluateAll((r) => r.slice(0, 3).map((x) => x.getAttribute('data-follows-row')))).toEqual(['p20.mock.test', 'p12.mock.test', 'p0.mock.test']);
  // No tabs to switch lists; the list scrolls inside a box with round corners.
  await expect(followers.getByRole('button', { name: 'Following', exact: true })).toHaveCount(2);
  const list = followers.locator('[data-follows-list]');
  const look = await list.evaluate((el) => { const s = getComputedStyle(el); return { radius: s.borderTopLeftRadius, overflow: s.overflowY, scrolls: el.scrollHeight > el.clientHeight }; });
  expect(look).toEqual({ radius: '18px', overflow: 'auto', scrolls: true });
  await page.keyboard.press('Escape');
  await expect(followers).toHaveCount(0);

  await page.locator('[data-profile-stat="following"]').filter({ visible: true }).first().click();
  const following = page.getByRole('dialog', { name: 'Following' });
  await expect(following.getByRole('heading', { name: 'Following' })).toBeVisible();
  expect(await following.locator('[data-follows-row]').evaluateAll((r) => r.map((x) => x.getAttribute('data-follows-row'))))
    .toEqual(['p41.mock.test', 'p43.mock.test', 'p40.mock.test', 'p42.mock.test']);
});
