import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB, mockPost } from './mockBluesky';

// The full profile uses the profile card's layout (components/profile/ProfileSummary.tsx).

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);

/** My profile without a cover: that is where the glow is (owner 2026-12-28, phones show the cover too). */
const withoutCover = (page: Page) => page.route(/app\.bsky\.actor\.getProfile\b/, (route) => (route.request().method() === 'OPTIONS' || !/alice|testuser1/.test(route.request().url()) ? route.fallback()
  : route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ...ALICE, banner: undefined }) })));
const openProfile = async (page: Page, hasCover = true) => {
  await mockBluesky(page);
  if (!hasCover) await withoutCover(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
};

/** The name in the profile's top bar (the big one is the other h2). */
const barName = (page: Page) => page.locator('div.sticky.top-0 h2', { hasText: 'Alice Mock' });

// Owner 2026-12-14 (docs/history/design/profile/options-10-header.png): the handle pill sits in the top bar, centred, with no
// arrow; once the name below has gone under the bar, the name takes its place.
test('the top bar shows the handle pill, then the name once scrolled past it', async ({ page }) => {
  await openProfile(page);
  await expect(barName(page)).toHaveCSS('opacity', '0');
  const pill = page.locator('[data-bar-pill]').filter({ visible: true }).first();
  await expect(pill).toHaveCSS('opacity', '1');
  await expect(pill).toContainText('alice.mock.test');
  await expect(pill.locator('svg.lucide-chevron-right')).toHaveCount(0);
  const box = (await pill.locator('> span:has([data-username-pill])').boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(2);
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 200; });
  await expect(barName(page)).toHaveCSS('opacity', '1');
  await expect(pill).toHaveCSS('opacity', '0');
  await scroller.evaluate((el) => { el.scrollTop = 0; });
  await expect(barName(page)).toHaveCSS('opacity', '0');
  await expect(pill).toHaveCSS('opacity', '1');
});

test('DID and PDS host are not on the profile; the handle pill opens them', async ({ page }) => {
  await openProfile(page);
  await expect(page.getByText(/DID \(Identity\)|PDS Host/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Profile options' })).toBeVisible();
  await page.getByRole('button', { name: 'Identity details' }).filter({ visible: true }).first().click();
  await expect(page.getByText(/did:plc:/).first()).toBeVisible();
});

// Design round 4 "A · Tight" (owner 2026-12-08, docs/history/design/profile/options-4.png).
test('the header: the name alone (the pill is in the top bar), stats under it, photo as tall as both, compact buttons, active tab named', async ({ page }) => {
  await openProfile(page);
  const box = async (sel: string) => (await page.locator(sel).filter({ visible: true }).first().boundingBox())!;
  const row = await box('[data-profile-name-row]');
  const avatar = await box('[data-profile-avatar]');
  const stats = await box('[data-profile-stats]');
  expect(avatar.height).toBe(80);
  expect(stats.height).toBe(48);
  expect(row.height).toBe(24);
  expect(Math.abs(avatar.y - row.y)).toBeLessThan(1);
  expect(Math.abs(avatar.y + avatar.height - (stats.y + stats.height))).toBeLessThan(1);
  // Side margins: 25 px (owner 2026-12-09: between the old 18 and 31; the content inside the card's
  // DID / PDS box lines up with them, the box itself 12 px from the edges).
  expect(Math.round(row.x)).toBe(25);
  expect(Math.round(avatar.x + avatar.width)).toBe(page.viewportSize()!.width - 25);
  // The name a bit bigger than before (22 px); the handle pill keeps the app's size.
  expect(await page.locator('[data-profile-name-row] h2').filter({ visible: true }).first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('22px');
  // The name and the handle pill take turns in the same line (a looping animation).
  const anim = async (sel: string) => page.locator(sel).filter({ visible: true }).first().evaluate((el) => getComputedStyle(el).animationName);
  // Owner 2026-12-14: on the full profile the name doesn't take turns with the pill any more.
  expect(await anim('[data-profile-name-row] > span:first-child')).toBe('none');
  await expect(page.locator('[data-profile-name-row] [data-profile-pill]').filter({ visible: true })).toHaveCount(0);
  const edit = await box('button:text-is("Edit profile")');
  const share = (await page.locator('button:text-is("Edit profile")').filter({ visible: true }).first().locator('xpath=..').getByRole('button', { name: 'Share' }).boundingBox())!;
  expect(edit.height).toBe(32);
  expect(share.height).toBe(32);
  // Only the active tab shows its name; the white pill slides to the tab tapped.
  const tabs = page.locator('[data-profile-tabs] button[aria-pressed]');
  await expect(tabs).toHaveCount(8);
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
const openProfileWithBio = async (page: Page, description: string, more?: () => Promise<void>, links?: unknown[]) => {
  await mockBluesky(page);
  await more?.();
  await page.route(/app\.bsky\.actor\.getProfile\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!(new URL(route.request().url()).searchParams.get('actor') ?? '').match(/alice|plc:testuser1/)) return route.fallback();
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ...ALICE, banner: undefined, description, ...(links ? { links } : {}) }) });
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

test('a long description ends in … and opens with a tap anywhere; a #tag opens its menu', async ({ page }) => {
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
  await page.locator('[data-hashtag-row="posts"]').click();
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

  await expect(tiles.first()).toBeInViewport();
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
  // Read again until loaded (the people I follow come from a second call): never right after the drawer opens.
  await expect.poll(() => rows.evaluateAll((r) => r.slice(0, 3).map((x) => x.getAttribute('data-follows-row')))).toEqual(['p20.mock.test', 'p12.mock.test', 'p0.mock.test']);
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
  await expect.poll(() => following.locator('[data-follows-row]').evaluateAll((r) => r.map((x) => x.getAttribute('data-follows-row'))))
    .toEqual(['p41.mock.test', 'p43.mock.test', 'p40.mock.test', 'p42.mock.test']);
});

// Owner 2026-12-30: thousands of followers were thousands of rows. Only the ones near the screen are drawn now.
test('a very long list of followers only draws the rows near the screen, and scrolls to its end like before', async ({ page }) => {
  await mockBluesky(page);
  const PAGES = 12;
  const person = (n: number) => ({ did: `did:plc:p${n}`, handle: `p${n}.mock.test`, displayName: `Person ${n}`, avatar: `https://img.mock.test/avatar-${n % 9}.svg`, viewer: {} });
  await page.route(/app\.bsky\.graph\.getFollowers/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const at = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
      body: JSON.stringify({ subject: ALICE, followers: Array.from({ length: 100 }, (_, i) => person(at * 100 + i)), cursor: at + 1 < PAGES ? String(at + 1) : undefined }) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
  await page.locator('[data-profile-stat="followers"]').filter({ visible: true }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Followers' });
  const list = drawer.locator('[data-follows-list]');
  const rows = drawer.locator('[data-follows-row]');
  await expect(rows.first()).toBeVisible();
  // To the end, page after page.
  await expect.poll(async () => { await list.evaluate((el) => { el.scrollTop = el.scrollHeight; }); return list.evaluate((el) => el.scrollHeight); }, { timeout: 20_000 }).toBeGreaterThanOrEqual(PAGES * 100 * 60);
  await list.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(drawer.locator('[data-follows-row="p1199.mock.test"]')).toBeInViewport();
  expect(await rows.count()).toBeLessThan(80);
  // Anywhere in between: the rows on screen are the right ones, at their place.
  await list.evaluate((el) => { el.scrollTop = 600 * 60; });
  await expect(drawer.locator('[data-follows-row="p600.mock.test"]')).toBeInViewport();
  const off = await drawer.locator('[data-follows-row="p600.mock.test"]').evaluate((r) => r.getBoundingClientRect().top - r.parentElement!.getBoundingClientRect().top);
  expect(Math.abs(off)).toBeLessThan(2);
  // The search looks through everyone loaded; cleared, the list is whole again.
  await drawer.getByPlaceholder('Search followers').fill('person 1150');
  await expect(rows).toHaveCount(1);
  await drawer.getByPlaceholder('Search followers').fill('nobody at all');
  await expect(drawer.getByText('No one found')).toBeVisible();
  await drawer.getByRole('button', { name: 'Clear search' }).click();
  await expect(drawer.locator('[data-follows-row="p0.mock.test"]')).toBeInViewport();
});

/** Bob's full profile, opened from his card (as from the feed). */
const openBob = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByText('bob.mock.test').first().click();
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(700);
  return cardPhoto;
};
const profileTab = (page: Page, name: string) => page.locator(`[data-profile-tabs] button[aria-label="${name}"]`).filter({ visible: true }).first();

test('dragging the card up to the full profile never shows the page through the gap under it', async ({ page }) => {
  const cardPhoto = await openBob(page);
  const under = page.locator('[data-card-underlay]');
  await expect(under).toHaveCSS('background-color', 'rgb(10, 10, 10)');
  await cardPhoto.click();
  await expect(under).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});

// Owner 2026-12-16: after a glitch on the way to the full profile, back to the card left it impossible to drag up
// (a tap on the photo still worked). A touch the browser cuts short, or a touch while the card is becoming the
// profile, must never leave the card stuck; back while it grows cancels the step.
const cardBox = (page: Page) => page.locator('div[class*="z-[900]"] > div[style*="translate"]').first();
const touchDrag = async (page: Page, distance: number, end: 'touchEnd' | 'touchCancel' = 'touchEnd') => {
  const cdp = await page.context().newCDPSession(page);
  const box = (await cardBox(page).locator('[data-profile-stats]').first().boundingBox())!;
  const x = box.x + 20, y = box.y - 20, steps = 20;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - (distance * i) / steps }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
  return cdp;
};
const pressBack = () => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); };
const onProfileTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth) === 3);

test('the card never stays stuck: a cut-short touch puts it back, and after back from the full profile it drags up again', async ({ page }) => {
  const cardPhoto = await openBob(page);
  // The browser takes the touch halfway: the card returns to its place.
  await touchDrag(page, 150, 'touchCancel');
  await page.waitForTimeout(600);
  expect(await cardBox(page).evaluate((el) => el.style.transform)).toContain('translateY(0px)');
  // Dragged up to the full profile, with another touch while it grows.
  const cdp = await touchDrag(page, 200);
  await page.waitForTimeout(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 300 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(() => onProfileTab(page)).toBe(true);
  await page.waitForTimeout(1200);
  await page.evaluate(pressBack);
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(900);
  expect(await cardBox(page).evaluate((el) => el.style.transition)).not.toBe('none');
  // …and it still drags up to the full profile.
  await touchDrag(page, 200);
  await expect.poll(() => onProfileTab(page)).toBe(true);
  await expect(cardPhoto).toHaveCount(0);
});

test('back while the card is growing into the full profile cancels it: the card slides away and the feed stays', async ({ page }) => {
  const cardPhoto = await openBob(page);
  await touchDrag(page, 200);
  await page.waitForTimeout(200);
  await page.evaluate(pressBack);
  await expect(cardPhoto).toHaveCount(0);
  await page.waitForTimeout(800);
  expect(await onProfileTab(page)).toBe(false);
});

// Owner 2026-12-14 (docs/history/design/profile/options-10-header.png): the card keeps the name and the pill taking turns;
// turning into the full profile, the pill flies up to the centre of the top bar, where the full profile has it.
test('the card keeps name and pill taking turns; opening the full profile, the pill flies to the top bar', async ({ page }) => {
  const cardPhoto = await openBob(page);
  const card = page.locator('div[class*="z-[900]"]');
  const anim = (sel: string) => card.locator(sel).first().evaluate((el) => getComputedStyle(el).animationName);
  expect(await anim('[data-profile-name-row] > span:first-child')).toBe('nameTurn');
  expect(await anim('[data-profile-pill]')).toBe('pillTurn');
  await cardPhoto.click();
  const flying = page.locator('[data-flying-pill]');
  await expect(flying).toContainText('bob.mock.test');
  await page.waitForTimeout(700);
  const box = (await flying.boundingBox())!;
  const bar = (await page.locator('[data-bar-pill] > span').filter({ visible: true }).first().boundingBox())!;
  expect(Math.abs(box.x - bar.x)).toBeLessThan(2);
  expect(Math.abs(box.y - bar.y)).toBeLessThan(2);
});

test("someone's Lists tab opens a list: Save / Pin to Home; a moderation list: Mute / Block; Feeds opens the feed's details", async ({ page }) => {
  const cardPhoto = await openBob(page);
  await cardPhoto.click();
  await page.waitForTimeout(1200);
  await profileTab(page, 'Lists').click();
  await page.locator('[data-profile-list="Science communicators"]').click();
  const drawer = page.getByRole('dialog', { name: 'List' });
  await expect(drawer).toBeInViewport();
  await expect(drawer.locator('[data-list-details]')).toContainText('by @bob.mock.test');
  await expect(drawer.getByPlaceholder('Add people')).toHaveCount(0); // not mine: read only
  await drawer.getByRole('button', { name: 'Pin to Home' }).click();
  await expect(drawer.getByRole('button', { name: 'Pinned' })).toHaveAttribute('aria-pressed', 'true');
  await expect(drawer.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Pinned to Home')).toBeVisible();
  // Back closes the list, the profile stays.
  await page.evaluate(() => history.back());
  await expect(drawer).toHaveCount(0);
  await expect(profileTab(page, 'Lists')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-profile-list="Mock Spam List"]').click();
  await expect(drawer.getByRole('button', { name: 'Muted' })).toHaveAttribute('aria-pressed', 'true');
  await drawer.getByRole('button', { name: 'Muted' }).click();
  await expect(drawer.getByRole('button', { name: 'Mute accounts' })).toHaveAttribute('aria-pressed', 'false');
  await expect(drawer.getByRole('button', { name: 'Block accounts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);

  await profileTab(page, 'Feeds').click();
  await page.locator('[data-profile-feed="Mock Photos"]').click();
  const details = page.getByRole('dialog', { name: 'Feed details' });
  await expect(details).toBeInViewport();
  await expect(details.getByRole('button', { name: 'Pinned' })).toHaveAttribute('aria-pressed', 'true'); // already pinned in the fake account
});

test("the profile's tabs are Bluesky's, in its order; Videos asks for videos, Starter packs opens its people", async ({ page }) => {
  const filters: string[] = [];
  page.on('request', (r) => { if (r.url().includes('getAuthorFeed')) filters.push(new URL(r.url()).searchParams.get('filter') ?? ''); });
  const cardPhoto = await openBob(page);
  await cardPhoto.click();
  await page.waitForTimeout(1200);
  const tabs = page.locator('[data-profile-tabs]').filter({ visible: true }).first().locator('button[aria-pressed]');
  await expect(tabs).toHaveCount(8);
  const names = await tabs.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') || el.textContent?.trim()));
  expect(names).toEqual(['Posts', 'Reposts', 'Replies', 'Media', 'Videos', 'Feeds', 'Lists', 'Starter packs']);
  // All eight fit on a phone: the last one is fully on screen.
  await expect(profileTab(page, 'Starter packs')).toBeInViewport({ ratio: 1 });

  await profileTab(page, 'Videos').click();
  await expect.poll(() => filters).toContain('posts_with_video');

  // The Lists tab shows curated and moderation lists only, never a starter pack's list.
  await profileTab(page, 'Lists').click();
  await expect(page.locator('[data-profile-list="Science communicators"]')).toBeVisible();
  await expect(page.locator('[data-profile-list="Photo walk crew"]')).toHaveCount(0);

  await profileTab(page, 'Starter packs').click();
  const pack = page.locator('[data-profile-starter-pack="Photo walk crew"]');
  await expect(pack).toContainText('2 people');
  await expect(pack).toContainText('41 joined');
  await pack.click();
  const drawer = page.getByRole('dialog', { name: 'List' });
  await expect(drawer).toBeInViewport();
  await expect(drawer).toContainText('Alice Mock');
  await expect(drawer.getByRole('button', { name: 'Pin to Home' })).toHaveCount(0); // a starter pack can't be pinned
  await expect(drawer.getByRole('button', { name: 'Mute accounts' })).toHaveCount(0);
  await page.evaluate(() => history.back());
  await expect(drawer).toHaveCount(0);
  await expect(profileTab(page, 'Starter packs')).toHaveAttribute('aria-pressed', 'true');
});

test('another tab starts at its top; the tabs float at the bottom', async ({ page }) => {
  await openProfile(page);
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '3000px'; });
  const tabsBar = page.locator('[data-profile-tabs]').filter({ visible: true }).first();
  // The tabs are a pill floating near the bottom of the screen, whatever the scroll.
  const vh = page.viewportSize()!.height;
  const atTop = (await tabsBar.boundingBox())!;
  expect(atTop.y + atTop.height).toBeGreaterThan(vh - 80);
  // Well past the header.
  await scroller.evaluate((el) => { el.scrollTop = 900; });
  await page.waitForTimeout(200);
  expect((await tabsBar.boundingBox())!.y).toBe(atTop.y);
  await profileTab(page, 'Replies').click();
  await page.waitForTimeout(300);
  // The new tab's content starts right under the top bar.
  const content = (await page.locator('[data-profile-tab-content]').boundingBox())!;
  expect(Math.abs(content.y - 52)).toBeLessThan(3);
  // Only a little scrolled (the header still showing): nothing moves.
  await scroller.evaluate((el) => { el.scrollTop = 40; });
  await page.waitForTimeout(200);
  await profileTab(page, 'Media').click();
  await page.waitForTimeout(300);
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(40);
});

test("Posts shows only the profile's own posts; Reposts shows what they reposted, with its author and repost count", async ({ page }) => {
  await mockBluesky(page);
  // Alice's feed: two posts of her own and two of Bob's she reposted (as Bluesky sends them).
  const repost = (p: any) => ({ post: p, reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: ALICE, indexedAt: p.indexedAt } });
  const feed = [
    { post: mockPost('own1', ALICE, 'My own post.') },
    repost(mockPost('rep1', BOB, 'Something Bob wrote.')),
    { post: mockPost('own2', ALICE, 'Another post of mine.') },
    repost(mockPost('rep2', BOB, 'More from Bob.')),
  ];
  await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    return route.fulfill({ json: { feed }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
  const tiles = () => page.locator('[data-profile-tab-content] [data-profile-tile]');
  const ids = () => tiles().evaluateAll((els) => els.map((e) => e.getAttribute('data-post-uri')!.split('/').pop()));
  await expect.poll(ids).toEqual(['own1', 'own2']);
  await profileTab(page, 'Reposts').click();
  await expect.poll(ids).toEqual(['rep1', 'rep2']);
  await expect(page.locator('[data-repost-author]').first()).toContainText('@bob.mock.test');
  await expect(tiles().first()).toContainText('12');
});

test('no cover: the glow behind the header; the bar keeps a strip of it when scrolled', async ({ page }) => {
  await openProfile(page, false);
  const glow = page.locator('[data-profile-glow]').filter({ visible: true }).first();
  await expect(glow).toBeVisible();
  expect((await glow.boundingBox())!.y).toBeLessThanOrEqual(0);
  const bar = page.locator('[data-profile-bar]').filter({ visible: true }).first();
  await expect(bar).not.toHaveAttribute('data-glass');
  // No glass until something scrolls under it (owner 2026-12-29).
  await expect(bar.locator('[data-bar-glass]')).toHaveCSS('opacity', '0');
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '3000px'; el.scrollTop = 400; });
  await expect(bar).toHaveAttribute('data-glass', 'true');
  const glass = bar.locator('[data-bar-glass]');
  await expect(glass).toHaveCSS('opacity', '1');
  await expect(glass).toHaveCSS('backdrop-filter', 'blur(20px)');
  await expect(glass).toHaveCSS('pointer-events', 'none');
  expect([(await bar.boundingBox())!.height, (await glass.boundingBox())!.height]).toEqual([52, 52]);
  await expect.poll(() => bar.locator('[data-bar-glow]').evaluate((el) => getComputedStyle(el).opacity)).toBe('0.28');
});

/** My profile without a photo or banner (owner 2026-12-13: every profile still has a glow). */
const openBareProfile = async (page: Page, feed?: any[]) => {
  await mockBluesky(page);
  const { avatar, banner, ...bare } = ALICE as any;
  await page.route(/app\.bsky\.actor\.getProfile\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!(new URL(route.request().url()).searchParams.get('actor') ?? '').match(/alice|plc:testuser1/)) return route.fallback();
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(bare) });
  });
  if (feed) await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => (route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ feed }) })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
  return page.locator('[data-profile-glow]').filter({ visible: true }).first();
};

test('no photo: the glow comes from the posts with a picture', async ({ page }) => {
  const glow = await openBareProfile(page);
  await expect(glow).toHaveAttribute('data-glow-pictures', /img\.mock\.test\/(portrait|landscape)/);
  await expect(glow).not.toHaveAttribute('data-glow-pictures', /avatar/);
});

test('no pictures at all: a neutral glow in whites and greys, never none', async ({ page }) => {
  const glow = await openBareProfile(page, [{ post: mockPost('t1', ALICE, 'Only words here.') }]);
  await expect(glow).toHaveAttribute('data-glow-neutral', 'true');
});

// Owner 2026-12-15 (docs/history/design/round-12-15/profile-glow.png): always 420 px from the top of the profile, whatever the
// description, reaching past the header into the grid's first row.
const glowAndGrid = async (page: Page) => ({
  glow: (await page.locator('[data-profile-glow]').filter({ visible: true }).first().boundingBox())!,
  grid: (await page.locator('[data-profile-tab-content]').boundingBox())!,
});
test('the glow: a fixed height reaching into the grid, whatever the description; tiles open', async ({ page }) => {
  await openProfile(page, false);
  const { glow, grid } = await glowAndGrid(page);
  expect(glow.height).toBe(420);
  expect(glow.y + glow.height).toBeGreaterThan(grid.y + 60);
  await page.locator('[data-profile-tab-content] [data-profile-tile]').first().click();
  await expect(page.locator('[data-profile-tab-content] [data-profile-tile]').first()).toBeHidden();
});
test('a longer description moves the grid down but not the glow', async ({ page }) => {
  await openProfileWithBio(page, 'Line one of a long description.\nLine two goes on.\nLine three is here too.');
  const { glow, grid } = await glowAndGrid(page);
  expect(glow.height).toBe(420);
  expect(glow.y).toBeLessThanOrEqual(0);
  expect(glow.y + glow.height).toBeGreaterThan(grid.y + 20);
});

// Owner 2026-12-14 (design "G2", docs/history/design/profile/options-10-glow.png): the profile photo and the first 3 posts of
// the grid with a picture (the pinned one first; text posts and reposts skipped), blurred, as four overlapping patches.
test('the glow mixes the photo with the first 3 posts with a picture, pinned first', async ({ page }) => {
  await mockBluesky(page);
  await withoutCover(page);
  const pic = (id: string) => ({ $type: 'app.bsky.embed.images#view', images: [{ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}.svg`, alt: '', aspectRatio: { width: 1, height: 1 } }] });
  const feed = [
    { post: mockPost('pin', ALICE, 'Pinned.', pic('pinned')), reason: { $type: 'app.bsky.feed.defs#reasonPin' } },
    { post: mockPost('words', ALICE, 'Only words.') },
    { post: mockPost('rp', BOB, 'Reposted.', pic('reposted')), reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: ALICE, indexedAt: '2026-01-01T00:00:00.000Z' } },
    { post: mockPost('a', ALICE, 'A.', pic('first')) },
    { post: mockPost('b', ALICE, 'B.', pic('second')) },
    { post: mockPost('c', ALICE, 'C.', pic('third')) },
  ];
  await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => (route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ feed }) })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  const glow = page.locator('[data-profile-glow]').filter({ visible: true }).first();
  await expect(glow).toHaveAttribute('data-glow-pictures', [ALICE.avatar, ...['pinned', 'first', 'second'].map((id) => `https://img.mock.test/${id}.svg`)].join(' '));
  await expect(glow.locator('[data-glow-patch]')).toHaveCount(4);
  // The grid: text posts are light "paper" tiles; tiles are rounded and a little apart.
  const words = page.locator('[data-profile-tile][data-post-uri$="/words"]');
  await expect(words.locator('[data-text-tile]')).toContainText('Only words.');
  expect(await words.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('12px');
  const [t1, t2] = [await page.locator('[data-profile-tile]').nth(0).boundingBox(), await page.locator('[data-profile-tile]').nth(1).boundingBox()];
  expect(Math.round(t2!.x - (t1!.x + t1!.width))).toBe(4);
  expect(Math.round(t1!.x)).toBe(6);
});

// A carousel shows how many pictures it has.
test('a carousel tile shows how many pictures it has', async ({ page }) => {
  await openProfile(page);
  const carousel = page.locator('[data-profile-tile]', { has: page.locator('[data-tile-carousel]') }).first();
  await expect(carousel.locator('[data-tile-carousel]')).toHaveText(/\d/);
});

// Owner 2026-12-14: the description is shown as it is; the Links button gathers the description's links,
// hashtags and mentions and the links of the latest posts; mentions and hashtags open inside SkyReels.
test('the description keeps its links, hashtags and mentions; Links gathers them and the latest posts\' links', async ({ page }) => {
  const description = 'Film photos. Prints at bobrivera.com\nFriends: @bob.mock.test #filmphotography';
  await openProfileWithBio(page, description, async () => {
    // One of her latest posts has a link in its text.
    const own = mockPost('withlink', ALICE, 'Night walk.');
    (own.record as any).facets = [{ index: { byteStart: 0, byteEnd: 5 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://photos.example.org/night' }] }];
    await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ feed: [{ post: own }] }) });
    });
  });
  const bio = page.locator('[data-profile-bio]').filter({ visible: true }).first();
  await expect(bio).toContainText('Prints at bobrivera.com');
  await expect(bio).toContainText('@bob.mock.test');
  await expect(bio).toContainText('#filmphotography');
  await page.getByRole('button', { name: 'Links', exact: true }).filter({ visible: true }).first().click();
  const list = page.locator('[data-profile-links]');
  await expect(list.locator('[data-profile-link="Link"][data-pinned-link]')).toContainText('bobrivera.com');
  // Owner 2026-12-16: a post's row says what it is (Link), not "From a post".
  await expect(list.locator('[data-profile-link="Link"]:not([data-pinned-link])')).toContainText('photos.example.org');
  await expect(list.locator('[data-profile-link="Mention"]')).toContainText('bob.mock.test');
  await expect(list.locator('[data-profile-link="Hashtag"]')).toContainText('#filmphotography');
  // Design L1 (owner 2026-12-15): the description's first (amber); then the links of the posts.
  await expect.poll(() => list.locator('[data-profile-link]').evaluateAll((rows) => rows.map((r) => `${r.getAttribute('data-profile-link')}${r.hasAttribute('data-pinned-link') ? ' 📌' : ''}`)))
    .toEqual(['Link 📌', 'Mention 📌', 'Hashtag 📌', 'Link']);
  // Owner 2026-12-20: no longer called "pinned".
  await expect(list.locator('[data-links-pinned]')).toHaveText(/^From the description/);
  await expect(list.locator('[data-links-posts]')).toContainText('From recent posts');
  // A hashtag opens its menu, and from there its search in SkyReels (once the drawer has finished sliding up).
  await page.waitForTimeout(500);
  await list.locator('[data-profile-link="Hashtag"]').click();
  await page.locator('[data-hashtag-row="posts"]').click();
  await expect(page.getByRole('textbox', { name: 'Search' })).toHaveValue('#filmphotography');
});

// Owner 2026-12-16: email addresses are links in the description and rows in the Links drawer (mailto:), from the
// description (pinned) and from the latest posts; an email's name or domain is never a link or a mention of its own.
test('emails: a link in the description; the Links drawer lists them, the description\'s pinned; the posts\' mentions and hashtags too', async ({ page }) => {
  const description = 'Prints and commissions: contact.me@bobrivera.com · @bob.mock.test';
  await openProfileWithBio(page, description, async () => {
    // Its mention of Bob is already in the description (listed once); Carla and #nightwalk are new (owner 2026-12-16).
    const own = mockPost('withmail', ALICE, 'Questions? write to hello@photos.example.org anytime. With @bob.mock.test and @carla.mock.test #nightwalk');
    await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ feed: [{ post: own }] }) });
    });
  });
  const bio = page.locator('[data-profile-bio]').filter({ visible: true }).first();
  await expect(bio.locator('a[data-email]')).toHaveAttribute('href', 'mailto:contact.me@bobrivera.com');
  await expect(bio.locator('a[data-email]')).toHaveText('contact.me@bobrivera.com');
  await page.getByRole('button', { name: 'Links', exact: true }).filter({ visible: true }).first().click();
  const list = page.locator('[data-profile-links]');
  await expect.poll(() => list.locator('[data-profile-link]').evaluateAll((rows) => rows.map((r) => `${r.getAttribute('data-profile-link')}${r.hasAttribute('data-pinned-link') ? ' 📌' : ''}`)))
    .toEqual(['Email 📌', 'Mention 📌', 'Email', 'Mention', 'Hashtag']);
  await expect(list.locator('[data-profile-link="Mention"]:not([data-pinned-link])')).toContainText('carla.mock.test');
  await expect(list.locator('[data-profile-link="Hashtag"]')).toContainText('#nightwalk');
  await expect(list.locator('[data-profile-link="Email"]').first()).toHaveAttribute('href', 'mailto:contact.me@bobrivera.com');
  await expect(list.locator('[data-profile-link="Email"]').last()).toHaveAttribute('href', 'mailto:hello@photos.example.org');
});

// Owner 2026-12-16: the Links drawer stretches from its top to the full height; full, a drag down (from its top, or
// from anywhere while the list is at its top) brings it back to its own height, and a longer one closes it.
test('the Links drawer: its top (or the list, when it can\'t scroll further) stretches it to the full height; dragging down shrinks it, then closes it', async ({ page }) => {
  await openProfileWithBio(page, 'Shooting with @bob.mock.test #film #photo at bobrivera.com');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  const drag = async (from: { x: number; y: number }, dy: number) => {
    await touch('touchStart', from);
    for (let i = 1; i <= 25; i++) { await touch('touchMove', { x: from.x, y: from.y + (dy * i) / 25 }); await page.waitForTimeout(16); }
    await page.waitForTimeout(150);
    await touch('touchEnd');
    await page.waitForTimeout(700);
  };
  await page.getByRole('button', { name: 'Links', exact: true }).filter({ visible: true }).first().click();
  const sheet = page.locator('[data-links-drawer]');
  await expect(sheet).toBeInViewport();
  await page.waitForTimeout(600);
  const own = (await sheet.boundingBox())!;
  const vh = page.viewportSize()!.height;
  const top = async () => { const b = (await sheet.locator('[data-sheet-top]').boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  // Owner 2026-12-20: the list can't scroll further, so dragging a row up stretches it too.
  const firstRow = (await sheet.locator('[data-profile-link]').first().boundingBox())!;
  await drag({ x: firstRow.x + firstRow.width / 2, y: firstRow.y + 10 }, -300);
  await expect(sheet).toHaveAttribute('data-expanded', 'true');
  await drag(await top(), 160);
  await expect(sheet).not.toHaveAttribute('data-expanded');
  // A thin top: the handle close to the edge (as the Share drawer).
  const topBox = (await sheet.locator('[data-sheet-top]').boundingBox())!;
  expect(topBox.height).toBeLessThanOrEqual(30);
  // Up from the top: full height, ending under the top pill (52 px).
  await drag(await top(), -300);
  await expect(sheet).toHaveAttribute('data-expanded', 'true');
  const full = (await sheet.boundingBox())!;
  expect(full.height).toBeGreaterThan(vh - 70);
  expect(Math.abs(full.y - 52)).toBeLessThan(3);
  expect(Math.abs(full.y + full.height - (own.y + own.height))).toBeLessThan(2); // the bottom stays
  // Down from a row (the list is at its top): back to its own height, still open.
  const row = (await sheet.locator('[data-profile-link]').first().boundingBox())!;
  await drag({ x: row.x + row.width / 2, y: row.y + 10 }, 160);
  await expect(sheet).not.toHaveAttribute('data-expanded');
  expect(Math.abs((await sheet.boundingBox())!.height - own.height)).toBeLessThan(3);
  // Full again, then a long drag down from the top closes it.
  await drag(await top(), -300);
  await expect(sheet).toHaveAttribute('data-expanded', 'true');
  await drag(await top(), vh - 100);
  await expect(page.locator('[data-links-drawer]')).toHaveCount(0);
});

test("a mention in the Links drawer opens that account's card inside SkyReels", async ({ page }) => {
  await openProfileWithBio(page, 'Shooting with @bob.mock.test');
  await page.getByRole('button', { name: 'Links', exact: true }).filter({ visible: true }).first().click();
  await page.locator('[data-profile-links] [data-profile-link="Mention"]').click();
  await expect(page.locator('[data-profile-links]')).toHaveCount(0);
  await expect(page.getByText('bob.mock.test').filter({ visible: true }).first()).toBeVisible();
});

// Owner 2026-12-15: the Message button of a profile card and of a full profile opens the chat with that person;
// when they don't take messages from me, a notice says so and the profile stays on screen.
const openBobCard = async (page: Page, closed = false) => {
  const { state } = await mockBluesky(page);
  if (closed) state.chatClosed = [BOB.did];
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByText('bob.mock.test').first().click();
  const cardPhoto = page.locator('div[class*="z-[900]"] img[alt="Bob Mock"]');
  await expect(cardPhoto).toBeInViewport();
  await page.waitForTimeout(700);
  return cardPhoto;
};
const messageButton = (page: Page) => page.getByRole('button', { name: 'Message', exact: true }).filter({ visible: true }).first();

test('the profile card\'s Message button opens the chat with that person', async ({ page }) => {
  await openBobCard(page);
  await messageButton(page).click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
  await expect(page.getByText('Bob Mock').filter({ visible: true }).first()).toBeVisible();
});

test('the full profile\'s Message button opens the chat with that person', async ({ page }) => {
  const cardPhoto = await openBobCard(page);
  await cardPhoto.click();
  await expect(cardPhoto).toHaveCount(0); // the card has become the page
  await messageButton(page).click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
});

test('someone who doesn\'t take messages: a notice, and the profile stays', async ({ page }) => {
  const cardPhoto = await openBobCard(page, true);
  await messageButton(page).click();
  await expect(page.locator('[data-notices]')).toContainText("@bob.mock.test doesn't accept messages");
  await expect(page.getByPlaceholder('Message...')).toHaveCount(0);
  await expect(cardPhoto).toBeInViewport();
});

test('an open carousel from the profile: the dots pill inside the top bar, centred', async ({ page }) => {
  await openProfile(page);
  await page.locator('[data-profile-tab-content] [data-profile-tile]').nth(2).click();
  await page.waitForTimeout(1200); // the post slides up
  const pill = page.locator('[data-gallery-counter="header"]').filter({ visible: true }).first();
  await expect(pill).toBeInViewport();
  await expect(pill).toHaveAttribute('aria-label', 'Photo 1 of 3');
  await expect(pill.locator('[data-gallery-dot="on"]')).toHaveText('1');
  const box = (await pill.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(2);
  expect(box.y + box.height).toBeLessThan(52);
  // Vertically centred on the bar's round buttons (7 + 20 px).
  expect(Math.abs(box.y + box.height / 2 - 27)).toBeLessThan(2);
});

// Owner 2026-12-15 (design E3 without the glow, docs/history/design/round-12-15/empty-tabs.png): an empty tab is a glass card
// with the tab's icon, a white title and one short grey line; no button.
test('an empty tab: icon, title and one short line; mine speaks to me, someone else\'s starts with their name', async ({ page }) => {
  await openProfile(page);
  await profileTab(page, 'Feeds').click();
  const mine = page.locator('[data-empty-tab="Feeds"]').filter({ visible: true });
  await expect(mine.locator('h3')).toHaveText('No feeds yet');
  await expect(mine).toContainText('Feeds you make show up here.');
  await expect(mine.locator('button')).toHaveCount(0);
  const title = await mine.locator('h3').evaluate((el) => ({ size: getComputedStyle(el).fontSize, color: getComputedStyle(el).color }));
  expect(title).toEqual({ size: '18px', color: 'rgb(255, 255, 255)' });

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const cardPhoto = await openBob(page);
  await cardPhoto.click();
  await page.waitForTimeout(1200);
  // Bob has no videos (registered last, so it answers before the fake server).
  await page.route(/getAuthorFeed.*posts_with_video/, (r) => r.fulfill({ json: { feed: [] } }));
  await profileTab(page, 'Videos').click();
  await expect(page.locator('[data-empty-tab="Videos"]').filter({ visible: true })).toContainText("Bob hasn't posted videos yet.");
});

test('someone who already follows me: the Follow button says "Follow back" on the card and the full profile', async ({ page }) => {
  await mockBluesky(page);
  // Bob follows me.
  await page.route(/app\.bsky\.actor\.getProfile/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const actor = new URL(route.request().url()).searchParams.get('actor');
    if (actor !== BOB.handle && actor !== BOB.did) return route.fallback();
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { ...BOB, viewer: { ...(BOB as any).viewer, followedBy: `at://${BOB.did}/app.bsky.graph.follow/me` } } });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByText('bob.mock.test').first().click();
  const card = page.locator('div[class*="z-[900]"]');
  await expect(card.getByRole('button', { name: 'Follow back', exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Follow back', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
});

// Owner 2026-12-17: back from a post opened on a profile returns to the same place in its list, not to its top.
test('back from a post opened on a profile returns to the same place in its list', async ({ page }) => {
  await openProfile(page);
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  const max = await scroller.evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(max).toBeGreaterThan(100);
  const at = Math.min(300, max);
  await scroller.evaluate((el, top) => { el.scrollTop = top; }, at);
  await page.waitForTimeout(300);
  // A tile that shows on screen now.
  const tiles = page.locator('[data-profile-tab-content] [data-profile-tile]');
  const n = await tiles.count();
  let tile = tiles.first();
  for (let i = n - 1; i >= 0; i--) {
    const b = await tiles.nth(i).boundingBox();
    if (b && b.y > 60 && b.y + b.height < page.viewportSize()!.height - 80) { tile = tiles.nth(i); break; }
  }
  await tile.click();
  await expect(tiles.first()).toBeHidden();
  await page.goBack();
  await expect(tiles.first()).toBeVisible();
  await expect.poll(() => page.locator('div.overflow-y-auto.overflow-x-hidden').first().evaluate((el) => el.scrollTop)).toBeGreaterThan(at - 2);
  expect(await page.locator('div.overflow-y-auto.overflow-x-hidden').first().evaluate((el) => el.scrollTop)).toBeLessThan(at + 2);
});

// Bluesky's profile links (owner 2026-12-20, docs/history/design/profile-links/options-1.png): design "A" on the profile,
// design "C" in the Links drawer.
const linkView = (rkey: string, url: string, title?: string) => ({ $type: 'app.bsky.actor.defs#profileLinkView', uri: `at://${ALICE.did}/app.bsky.actor.link/${rkey}`, cid: 'bafyreib2rxk3rkhh5ylyxj3x3gathxnrb2ux6f5mbtdyxzxnzbp7hb4nm4', url, ...(title ? { title } : {}) });

test('profile links: chips under the bio (payment pages green); the Links drawer lists them first, then the description, then recent posts', async ({ page }) => {
  const own = mockPost('withlink', ALICE, 'Night walk.');
  (own.record as any).facets = [{ index: { byteStart: 0, byteEnd: 5 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://photos.example.org/night' }] }];
  await openProfileWithBio(page, 'Prints at bobrivera.com #film', async () => {
    await page.route(/app\.bsky\.feed\.getAuthorFeed\b/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ feed: [{ post: own }] }) });
    });
  }, [linkView('l1', 'https://alice.example.com/', 'My site'), linkView('l2', 'https://ko-fi.com/alice'), linkView('l3', 'https://bobrivera.com')]);
  const chips = page.locator('[data-profile-link-chips]').filter({ visible: true }).first();
  await expect(chips.locator('[data-profile-link-chip]')).toHaveText(['My site', 'ko-fi.com', 'bobrivera.com']);
  await expect(chips.locator('[data-profile-link-chip="payment"]')).toHaveText('ko-fi.com');
  await expect(chips.locator('a').first()).toHaveAttribute('href', 'https://alice.example.com/');
  // Under the bio, inside the screen.
  const bio = (await page.locator('[data-profile-bio]').filter({ visible: true }).first().boundingBox())!;
  const chip = (await chips.locator('a').first().boundingBox())!;
  expect(chip.y).toBeGreaterThan(bio.y + bio.height - 1);

  await page.getByRole('button', { name: 'Links', exact: true }).filter({ visible: true }).first().click();
  const list = page.locator('[data-profile-links]');
  await expect(list.locator('[data-links-profile]')).toHaveText(/^Profile links/);
  await expect(list.locator('[data-links-pinned]')).toHaveText(/^From the description/);
  await expect(list).not.toContainText('Pinned');
  // A link that is also a profile link is listed once, with the profile links.
  await expect.poll(() => list.locator('[data-profile-link]').evaluateAll((rows) => rows.map((r) => `${r.getAttribute('data-profile-link')}:${r.textContent?.trim().slice(0, 12)}`)))
    .toEqual(['Profile:My sitealice', 'Profile:ko-fi.comko-', 'Profile:bobrivera.co', 'Hashtag:#filmHashtag', 'Link:photos.examp']);
  await expect(list.locator('[data-payment-link]')).toHaveCount(1);
  // Owner 2026-12-20: the profile links all green; the ones found automatically on one line, about half as tall.
  await expect(list.locator('[data-links-profile]')).toHaveClass(/text-emerald/);
  for (const row of await list.locator('[data-profile-link="Profile"]').all()) await expect(row).toHaveClass(/emerald/);
  const profileH = (await list.locator('[data-profile-link="Profile"]').first().boundingBox())!.height;
  for (const kind of ['Hashtag', 'Link']) {
    const b = (await list.locator(`[data-profile-link="${kind}"]`).first().boundingBox())!;
    expect(b.height).toBeLessThan(profileH * 0.6);
  }
  // On that one line: the icon, the address, its kind, and "open" on the right.
  await expect(list.locator('[data-profile-link="Link"]')).toHaveText(/^photos\.example\.org\/nightLink$/);
});

test('a long press on a profile link chip shows its whole address and does not open it', async ({ page }) => {
  await openProfileWithBio(page, 'Hello.', undefined, [linkView('l1', 'https://alice.example.com/shop/prints', 'Shop')]);
  const chip = page.locator('[data-profile-link-chip]').filter({ visible: true }).first();
  const box = (await chip.boundingBox())!;
  const popups: unknown[] = [];
  page.context().on('page', (p) => popups.push(p));
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await expect(page.locator('[data-profile-link-peek]')).toHaveText('alice.example.com/shop/prints');
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(popups).toHaveLength(0);
});

const openEditProfile = async (page: Page, setup?: (state: any) => void) => {
  const { state } = await mockBluesky(page);
  setup?.(state);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(800);
  await page.locator('button:text-is("Edit profile")').filter({ visible: true }).first().click();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  return state;
};
const addLink = async (page: Page, url: string, title = '') => {
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByLabel('Link address').fill(url);
  if (title) await page.getByLabel('Link title').fill(title);
  await page.locator('[data-link-form]').getByRole('button', { name: 'Add', exact: true }).click();
};

test('Edit Profile: add links with a title, reorder them by dragging, save as Bluesky profile links (the description untouched)', async ({ page }) => {
  const state = await openEditProfile(page);
  await expect(page.getByText('Links (0/10)')).toBeVisible();
  await addLink(page, 'alice.example.com', 'My site');
  await addLink(page, 'https://ko-fi.com/alice');
  // Not a web address: it says so and keeps the form.
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByLabel('Link address').fill('not a link');
  await page.locator('[data-link-form]').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Enter a web address, like example.com')).toBeVisible();
  await page.locator('[data-link-form]').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('[data-edit-link]')).toHaveCount(2);
  await expect(page.getByText('Links (2/10)')).toBeVisible();

  // Drag ko-fi above My site. The row stops at the first place, never above the Links section (owner 2026-12-21).
  const grip = (await page.getByRole('button', { name: 'Move ko-fi.com', exact: true }).boundingBox())!;
  const firstTop = (await page.locator('[data-edit-link]').first().boundingBox())!.y;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 - i * 11);
  const dragged = (await page.locator('[data-edit-link="ko-fi.com/alice"]').boundingBox())!;
  expect(Math.abs(dragged.y - firstTop)).toBeLessThan(2);
  await page.mouse.up();
  await expect.poll(() => page.locator('[data-edit-link]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-edit-link')))).toEqual(['ko-fi.com/alice', 'alice.example.com']);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeHidden();
  const created = state.writes.filter((w: any) => w.method === 'com.atproto.repo.createRecord' && w.body.collection === 'app.bsky.actor.link').map((w: any) => w.body.record);
  expect(created.map((r: any) => [r.url, r.title])).toEqual([['https://ko-fi.com/alice', undefined], ['https://alice.example.com/', 'My site']]);
  expect(state.profileRecord.links).toHaveLength(2);
  expect(state.linkRecords[state.profileRecord.links[0].uri].url).toBe('https://ko-fi.com/alice');
  expect(state.profileRecord.description).toBe(ALICE.description);
  // The profile shows them at once, in that order.
  await expect(page.locator('[data-profile-link-chips]').filter({ visible: true }).first().locator('[data-profile-link-chip]')).toHaveText(['ko-fi.com', 'My site']);
});

test('Edit Profile: a saved link can be renamed or removed (its record is rewritten or deleted)', async ({ page }) => {
  const uri = (k: string) => `at://${ALICE.did}/app.bsky.actor.link/${k}`;
  const state = await openEditProfile(page, (s) => {
    s.linkRecords = { [uri('a')]: { url: 'https://alice.example.com/', title: 'Old name' }, [uri('b')]: { url: 'https://shop.example.com/' } };
    s.profileRecord = { ...s.profileRecord, links: [{ uri: uri('a'), cid: 'x' }, { uri: uri('b'), cid: 'x' }] };
  });
  await expect(page.locator('[data-edit-link]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Edit Old name' }).click();
  await page.getByLabel('Link title').fill('My site');
  await page.locator('[data-link-form]').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Remove shop.example.com' }).click();
  await expect(page.getByText('Links (1/10)')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeHidden();
  expect(state.linkRecords[uri('a')]).toEqual(expect.objectContaining({ url: 'https://alice.example.com/', title: 'My site' }));
  expect(state.linkRecords[uri('b')]).toBeUndefined();
  expect(state.profileRecord.links.map((r: any) => r.uri)).toEqual([uri('a')]);
  expect(state.writes.some((w: any) => w.method === 'com.atproto.repo.createRecord')).toBe(false);
});

// A phone browser's keyboard: the page keeps its size, only the visible part shrinks (and may slide up).
test('Edit Profile with the keyboard up: the drawer fits above it, the page does not scroll, the field being typed stays in sight', async ({ page }) => {
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 }) as any;
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    (window as any).__keyboard = (h: number, top: number) => { vv.height = window.innerHeight - h; vv.offsetTop = top; vv.dispatchEvent(new Event('resize')); };
  });
  const uri = (k: string) => `at://${ALICE.did}/app.bsky.actor.link/${k}`;
  await openEditProfile(page, (s) => {
    s.linkRecords = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [uri(`l${i}`), { url: `https://site${i}.example.com/` }]));
    s.profileRecord = { ...s.profileRecord, links: Array.from({ length: 6 }, (_, i) => ({ uri: uri(`l${i}`), cid: 'x' })) };
  });
  await expect(page.locator('[data-edit-link]')).toHaveCount(6);
  const vh = page.viewportSize()!.height;
  const KB = 320;
  const drawer = page.locator('[data-edit-content]').locator('xpath=..');
  const check = async (field: string) => {
    await page.waitForTimeout(500);
    const d = (await drawer.boundingBox())!;
    expect(d.y).toBeGreaterThanOrEqual(0);
    expect(d.y + d.height).toBeLessThanOrEqual(vh - KB + 1);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const f = (await page.locator(field).boundingBox())!;
    expect(f.y).toBeGreaterThanOrEqual(d.y);
    expect(f.y + f.height).toBeLessThanOrEqual(vh - KB + 1);
  };

  await page.locator('textarea').focus();
  await page.evaluate((kb) => (window as any).__keyboard(kb, 0), KB);
  await check('textarea');

  // Adding a link at the end of the list: the form comes up above the keys.
  await page.getByRole('button', { name: 'Add link' }).click();
  await check('[data-link-form] input[aria-label="Link address"]');
  await page.getByLabel('Link title').focus();
  await check('[data-link-form] input[aria-label="Link title"]');

  // Keyboard down: the drawer is back to its usual size.
  await page.evaluate(() => (window as any).__keyboard(0, 0));
  await page.waitForTimeout(500);
  expect((await drawer.boundingBox())!.y).toBeGreaterThanOrEqual(60);
});

const BLOB_REF = { $type: 'blob', ref: { $link: 'bafkreih6d4oyd2yzjnwmrhq6kq3cqsbgnxbudpikkfrqpkmyg5hsw6ce4i' }, mimeType: 'image/jpeg', size: 1234 };
const routeUploads = async (page: Page) => {
  const uploads: { type: string; body: Buffer }[] = [];
  await page.route(/com\.atproto\.repo\.uploadBlob/, (route) => {
    uploads.push({ type: route.request().headers()['content-type'], body: route.request().postDataBuffer() ?? Buffer.alloc(0) });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ blob: BLOB_REF }) });
  });
  return uploads;
};

test('Edit Profile: a tap on the photo changes it — choose one, move and scale it in a circle, Save uploads a square of at most 1000 px', async ({ page }) => {
  const { default: sharp } = await import('sharp');
  const png = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#3355aa' } }).png().toBuffer();
  const state = await openEditProfile(page);
  const uploads = await routeUploads(page);
  const choose = async () => {
    await page.getByRole('button', { name: 'Change photo' }).click();
    await expect(page.locator('[data-photo-menu]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible();
    // A drawer from the bottom, with its handle and title (owner 2026-12-21).
    const sheet = page.getByRole('dialog', { name: 'Profile photo' });
    await expect(sheet).toBeVisible();
    await expect.poll(async () => { const b = (await sheet.boundingBox())!; return Math.round(b.y + b.height); }).toBe(page.viewportSize()!.height);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a photo' }).click()]);
    await chooser.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator('[data-photo-cropper]')).toBeVisible();
    await expect(page.locator('[data-photo-menu]')).toBeHidden();
  };
  await choose();
  // Back closes the cropper, not the drawer.
  await page.goBack();
  await expect(page.locator('[data-photo-cropper]')).toBeHidden();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeVisible();

  await choose();
  await page.getByLabel('Zoom').fill('2');
  const area = (await page.locator('[data-crop-area]').boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width / 2 + 60, area.y + area.height / 2, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(page.locator('[data-photo-cropper]')).toBeHidden();
  await expect(page.locator('[data-edit-photo] img')).toHaveAttribute('src', /^blob:/);
  expect(uploads).toHaveLength(0); // nothing sent before Save

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeHidden();
  expect(uploads).toHaveLength(1);
  expect(uploads[0].type).toBe('image/jpeg');
  const meta = await sharp(uploads[0].body).metadata();
  expect(meta.width).toBe(meta.height);
  expect(meta.width!).toBeLessThanOrEqual(1000);
  expect(uploads[0].body.length).toBeLessThanOrEqual(1_000_000);
  expect(state.profileRecord.avatar).toEqual(BLOB_REF);
  expect(state.profileRecord.description).toBe(ALICE.description);
});

test('Edit Profile: the cover is chosen, moved and scaled in a wide frame, and saved three times as wide as tall; it can be removed', async ({ page }) => {
  const { default: sharp } = await import('sharp');
  const png = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#3355aa' } }).png().toBuffer();
  const state = await openEditProfile(page);
  const uploads = await routeUploads(page);
  const cover = page.locator('[data-edit-cover]');
  await cover.click();
  await expect(page.getByRole('dialog', { name: 'Cover' })).toBeVisible();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a photo' }).click()]);
  await chooser.setFiles({ name: 'cover.png', mimeType: 'image/png', buffer: png });
  await page.waitForTimeout(300);
  await expect(page.locator('[data-photo-cropper]')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  const frame = (await page.locator('[data-crop-circle]').boundingBox())!;
  expect(frame.width / frame.height).toBeCloseTo(3, 1);
  await page.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(cover.locator('img')).toHaveAttribute('src', /^blob:/);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeHidden();
  expect(uploads).toHaveLength(1);
  const meta = await sharp(uploads[0].body).metadata();
  expect(meta.width! / meta.height!).toBeCloseTo(3, 1);
  expect(state.profileRecord.banner).toEqual(BLOB_REF);
  // The profile shows it at once.
  await expect(page.locator('[data-profile-banner] img')).toHaveAttribute('src', /^blob:/);
  await page.getByRole('button', { name: 'Edit profile' }).click();
  await page.waitForTimeout(500);
  await cover.click();
  await page.getByRole('button', { name: 'Remove cover' }).click();
  await expect(page.getByRole('button', { name: 'Add a cover' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => state.profileRecord.banner).toBeUndefined();
});

for (const [what, answer] of [['cannot be loaded', { status: 404, body: '' }], ['is black', { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="#040404"/></svg>' }]] as const)
  test(`a cover that ${what}: the profile has its glow instead of a black header`, async ({ page }) => {
    const url = 'https://img.mock.test/a-banner.svg';
    await mockBluesky(page);
    await page.route(/a-banner\.svg/, (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, ...answer }));
    await page.route(/app\.bsky\.actor\.getProfile\b/, (route) => (route.request().method() === 'OPTIONS' || !/alice|testuser1/.test(route.request().url()) ? route.fallback()
      : route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { ...ALICE, banner: url } })));
    await page.goto('/');
    await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
    await dock(page, 4).click();
    await expect(page.locator('[data-profile-glow]').filter({ visible: true }).first()).toBeAttached();
    await expect(page.locator('[data-profile-banner]')).toHaveCount(0);
  });

test('Edit Profile: "Remove photo" shows the generic picture and Save removes the photo from the profile', async ({ page }) => {
  const state = await openEditProfile(page, (s) => { s.profileRecord = { ...s.profileRecord, avatar: BLOB_REF }; });
  const uploads = await routeUploads(page);
  await page.getByRole('button', { name: 'Change photo' }).click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.locator('[data-photo-menu]')).toBeHidden();
  await expect(page.locator('[data-edit-photo] img')).toHaveAttribute('src', /^data:image\/svg/);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Edit Profile', { exact: true })).toBeHidden();
  expect(uploads).toHaveLength(0);
  expect(state.profileRecord.avatar).toBeUndefined();
});

test('Edit Profile is compact: as tall as what it holds, the description grows with its text', async ({ page }) => {
  await openEditProfile(page);
  const vh = page.viewportSize()!.height;
  const drawer = page.locator('[data-edit-content]').locator('xpath=..');
  const d = (await drawer.boundingBox())!;
  // No links: the drawer (with its cover since 2026-12-28) is about half the screen, its bottom at the screen's bottom.
  expect(d.height).toBeLessThan(vh * 0.55);
  expect(Math.round(d.y + d.height)).toBeGreaterThanOrEqual(vh - 1);
  const bio = page.getByLabel('Description');
  const h1 = (await bio.boundingBox())!.height;
  await bio.fill(Array.from({ length: 4 }, (_, i) => `Line ${i}`).join('\n'));
  await expect.poll(async () => (await bio.boundingBox())!.height).toBeGreaterThan(h1 + 30);
});
