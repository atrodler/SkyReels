import { test, expect, type Locator, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Explore (design V3, docs/history/design/explore/options-3.png): photos and videos mixed
// from community feeds per topic (services/exploreTopics.ts), a topic bar over the
// content above the dock, each tile saying which feed it came from.

const NATURE_FEED = 'at://did:plc:cngpbn4gngkf7oenuzysanng/app.bsky.feed.generator/aaaeu3w7ci7aw';
const ART_FEED = 'at://did:plc:2gx2noukxzwmj6dkxbmh3qt5/app.bsky.feed.generator/aaahcxau33dt4';

const feedsAsked = (page: Page) => {
  const uris: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('app.bsky.feed.getFeed?')) uris.push(new URL(r.url()).searchParams.get('feed') ?? '');
  });
  return uris;
};
/** The header's blur is a piece of its own (see [data-bar-blur] in src/index.css). */
const blurOf = (header: Locator, what: 'backdropFilter' | 'opacity' = 'backdropFilter') => header.locator('[data-bar-blur]').evaluate((el, w) => getComputedStyle(el, '::before')[w], what);
const openExplore = async (page: Page, options = {}) => {
  await mockBluesky(page, options);
  const asked = feedsAsked(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(page.locator('[data-explore-grid] [role="button"]').first()).toBeVisible();
  return asked;
};
const bar = (page: Page) => page.getByRole('tablist', { name: 'Explore topics' });

test('Mix reads feeds from every topic; a topic reads only its own; the choice is remembered', async ({ page }) => {
  const asked = await openExplore(page, { runningClock: true });
  await expect(bar(page).getByRole('tab', { name: 'Mix' })).toHaveAttribute('aria-selected', 'true');
  expect(asked).toContain(NATURE_FEED);
  expect(asked).toContain(ART_FEED);
  expect(asked.some((u) => u.endsWith('/whats-hot'))).toBe(false);
  // Each tile says where it came from.
  await expect(page.locator('[data-explore-source]').first()).toBeVisible();

  asked.length = 0;
  await bar(page).getByRole('tab', { name: 'Art' }).click();
  await expect(bar(page).getByRole('tab', { name: 'Art' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked).toContain(ART_FEED);
  expect(asked).not.toContain(NATURE_FEED);

  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(bar(page).getByRole('tab', { name: 'Art' })).toHaveAttribute('aria-selected', 'true');
});

const MOVIES_FEED = 'at://did:plc:2hwwem55ce6djnk6bn62cstr/app.bsky.feed.generator/aaaotdzmoni2q';
const openSheet = async (page: Page) => {
  await bar(page).getByRole('button', { name: 'Choose topics' }).click();
  const sheet = page.getByRole('dialog', { name: 'Explore topics' });
  await expect(sheet).toBeVisible();
  return sheet;
};

// Design K4 (docs/history/design/explore/options-5.png): pin = in the bar, switch = in Mix.
test('the topics list pins topics to the bar and chooses what Mix reads; back closes it', async ({ page }) => {
  const asked = await openExplore(page);
  const sheet = await openSheet(page);
  // Unpinning takes it off the bar only.
  await sheet.getByRole('button', { name: 'Pin Food to the bar' }).click();
  await expect(sheet.getByRole('button', { name: 'Pin Food to the bar' })).toHaveAttribute('aria-pressed', 'false');
  await expect(bar(page).getByRole('tab', { name: 'Food' })).toHaveCount(0);
  await expect(sheet.getByRole('switch', { name: 'Food in Mix' })).toHaveAttribute('aria-checked', 'true');
  // A new topic in Mix (not pinned): Mix reloads with its feeds.
  asked.length = 0;
  await sheet.getByRole('switch', { name: 'Movies in Mix' }).click();
  await expect(sheet.getByRole('switch', { name: 'Movies in Mix' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => asked).toContain(MOVIES_FEED);
  await expect(bar(page).getByRole('tab', { name: 'Movies' })).toHaveCount(0);
  // Out of Mix: Mix no longer reads it.
  asked.length = 0;
  await sheet.getByRole('switch', { name: 'Nature in Mix' }).click();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked).not.toContain(NATURE_FEED);
  await page.evaluate(() => { history.back(); });
  await expect(sheet).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test('only as many topics as fit can be pinned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openExplore(page);
  const sheet = await openSheet(page);
  // 7 fit on a 390 px phone, and the 7 first topics come pinned.
  await expect(sheet.locator('[data-pin-count]')).toHaveText('Bar 7/7');
  await expect(sheet.getByRole('button', { name: 'Pin Movies to the bar' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Pin Science to the bar' }).click();
  await sheet.getByRole('button', { name: 'Pin Movies to the bar' }).click();
  await expect(bar(page).getByRole('tab', { name: 'Movies' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  // The bar never scrolls: a long name that doesn't fit shows only its icon.
  await bar(page).getByRole('tab', { name: 'Photography' }).click();
  const fits = await bar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
});

test('the first photos glow behind the header, and the content starts below it', async ({ page }) => {
  await openExplore(page);
  await expect(page.locator('[data-explore-glow] img').first()).toBeAttached();
  const top = await page.locator('[data-explore-grid] [role="button"]').first().evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(52);
});

// Owner 2026-12-29: at the top of Explore there is no glass, only the glow; it comes in with the scroll.
test("Explore's header has no glass until the page is scrolled; then it is the same as in the other tabs", async ({ page }) => {
  await openExplore(page);
  const header = page.locator('[data-explore-header]');
  const look = () => header.evaluate((el) => { const s = getComputedStyle(el), blur = getComputedStyle(el.querySelector('[data-bar-blur]')!, '::before'); return [blur.opacity, s.backgroundColor, blur.backdropFilter]; });
  await expect.poll(() => blurOf(header, 'opacity')).toBe('0');
  await expect(header).toHaveCSS('box-shadow', 'none');
  const scroll = (y: number) => page.locator('[data-explore-grid]').evaluate((el, top) => { (el as HTMLElement).style.paddingBottom = '1500px'; el.parentElement!.scrollTop = top; }, y);
  await scroll(120);
  await expect.poll(() => blurOf(header, 'opacity')).toBe('1');
  await page.waitForTimeout(400);
  const explore = await look();
  expect(explore[2]).toContain('blur');
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await page.waitForTimeout(500);
  expect(await look()).toEqual(explore);
  await page.locator('div[class*="z-[60]"] button').nth(0).click();
  await scroll(0);
  await expect.poll(() => blurOf(header, 'opacity')).toBe('0');
  await expect(header).toHaveCSS('box-shadow', 'none');
});

test("a tile's feed label opens that feed's details", async ({ page }) => {
  await openExplore(page);
  await page.locator('[data-explore-source]').nth(2).click();
  await expect(page.locator('h2').filter({ hasText: 'Mock Photos', visible: true }).first()).toBeInViewport();
});

test('posts the account would hide or cover are left out of Explore', async ({ page }) => {
  await openExplore(page, { postLabels: { portrait: ['!warn'] } });
  await expect(page.locator('[data-explore-grid] [aria-label^="A landscape photo"]').first()).toBeVisible();
  await expect(page.locator('[data-explore-grid] [aria-label^="A portrait photo"]')).toHaveCount(0);
});

test('the topics list is drawn over the dock and blurs the menu and bell like every drawer', async ({ page }) => {
  await openExplore(page);
  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  expect(await menu.evaluate((el) => getComputedStyle(el).filter)).toBe('none');
  const sheet = await openSheet(page);
  await page.waitForTimeout(500);
  const blur = await menu.evaluate((el) => getComputedStyle(el).filter);
  expect(blur).not.toBe('none');
  expect(await page.getByRole('button', { name: 'Open notifications' }).first().evaluate((el) => getComputedStyle(el).filter)).toBe(blur);
  // Where the dock is, the sheet is on top.
  const dock = (await page.locator('div[class*="z-[66]"]').first().boundingBox())!;
  const onTop = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[role="dialog"]'), { x: dock.x + dock.width / 2, y: dock.y + dock.height / 2 });
  expect(onTop).toBe(true);
  await expect(sheet).toBeVisible();
});

test('topics are listed pinned first, each group alphabetical; pinning moves a topic up; handles reorder', async ({ page }) => {
  await openExplore(page);
  const sheet = await openSheet(page);
  const names = () => sheet.locator('[data-topic]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-topic')));
  expect(await names()).toEqual(['animals', 'art', 'food', 'nature', 'photography', 'science', 'travel',
    'architecture', 'books', 'fashion', 'gaming', 'movies', 'music', 'news', 'politics', 'society', 'space', 'sports', 'technology']);
  await sheet.getByRole('button', { name: 'Pin Food to the bar' }).click();
  await sheet.getByRole('button', { name: 'Pin Books to the bar' }).click();
  expect((await names()).slice(0, 7)).toEqual(['animals', 'art', 'books', 'nature', 'photography', 'science', 'travel']);
  expect((await names())[7]).toBe('architecture');
  // Drag Travel (7th) to the top: it goes first in the list and right after Mix in the bar.
  const handle = sheet.getByRole('button', { name: 'Move Travel' });
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 40 * i);
  await page.mouse.up();
  expect((await names()).slice(0, 3)).toEqual(['travel', 'animals', 'art']);
  // Only pinned topics have a handle; icons and names line up in both groups.
  await expect(sheet.getByRole('button', { name: 'Move Architecture' })).toHaveCount(0);
  const iconX = (id: string) => sheet.locator(`[data-topic="${id}"] > span.rounded-lg`).evaluate((el) => el.getBoundingClientRect().x);
  expect(await iconX('architecture')).toBe(await iconX('travel'));
  const tabs = await bar(page).getByRole('tab').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(tabs.slice(0, 3)).toEqual(['Mix', 'Travel', 'Animals']);
  // The column titles sit centred over their buttons.
  const centre = async (l: import('@playwright/test').Locator) => { const b = (await l.boundingBox())!; return b.x + b.width / 2; };
  expect(Math.abs(await centre(sheet.locator('[data-pin-count]')) - await centre(sheet.getByRole('button', { name: 'Pin Travel to the bar' })))).toBeLessThan(1.5);
  expect(Math.abs(await centre(sheet.getByText('Mix', { exact: true })) - await centre(sheet.getByRole('switch', { name: 'Travel in Mix' })))).toBeLessThan(1.5);
});

test('the glow fades out when leaving Explore for Feeds, and back in', async ({ page }) => {
  await openExplore(page);
  const glow = page.locator('[data-explore-glow]');
  await expect(glow).toHaveCSS('opacity', '1');
  await page.locator('div[class*="z-[60]"] button').nth(1).click();
  await page.waitForTimeout(120);
  const mid = Number(await glow.evaluate((el) => getComputedStyle(el).opacity));
  expect(mid).toBeGreaterThan(0.05);
  expect(mid).toBeLessThan(1);
  await expect(glow).toHaveCSS('opacity', '0');
  await page.locator('div[class*="z-[60]"] button').nth(0).click();
  await expect(glow).toHaveCSS('opacity', '1');
});

test('the glow starts fading as soon as the finger slides from Explore towards Feeds', async ({ page }) => {
  await openExplore(page);
  const glow = page.locator('[data-explore-glow]');
  await expect(glow).toHaveCSS('opacity', '1');
  const cdp = await page.context().newCDPSession(page);
  const y = 450, x0 = 300;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - 12 * i, y }] });
  const mid = Number(await glow.evaluate((el) => getComputedStyle(el).opacity));
  expect(mid).toBeLessThan(0.7);
  expect(mid).toBeGreaterThan(0);
  // Back where it started: the swipe is undone and the glow comes back.
  for (let i = 5; i >= 0; i--) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - 12 * i, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(glow).toHaveCSS('opacity', '1');
  // A full swipe: Feeds, glow gone.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - 22 * i, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(glow).toHaveCSS('opacity', '0');
});

// Owner 2026-12-07: the first visit showed nothing until pulled down. When the first
// answers come back empty (feeds waking up), Explore asks again by itself.
test('Explore fills in by itself when the first answers come back empty', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  let empty = false;
  let emptyAnswers = 0;
  await page.route(/app\.bsky\.feed\.getFeed\?/, async (route) => {
    if (route.request().method() === 'OPTIONS' || !empty) return route.fallback();
    emptyAnswers++;
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify({ feed: [] }) });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  // Explore loads when it is first opened: from then on its feeds answer empty.
  empty = true;
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  // Its first answers are empty (unless it had loaded already, before the click).
  const grid = page.locator('[data-explore-grid] [role="button"]');
  await expect.poll(async () => emptyAnswers > 0 || await grid.count() > 0).toBe(true);
  empty = false;
  // Nobody pulls down: the next try (a moment later) fills it.
  await expect(grid.first()).toBeVisible({ timeout: 15000 });
});

test('pins and Mix choices are kept when the app is opened again', async ({ page }) => {
  await openExplore(page);
  const sheet = await openSheet(page);
  await sheet.getByRole('button', { name: 'Pin Food to the bar' }).click();
  await sheet.getByRole('switch', { name: 'Movies in Mix' }).click();
  await expect(sheet.getByRole('switch', { name: 'Movies in Mix' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(bar(page).getByRole('tab', { name: 'Art' })).toBeVisible();
  await expect(bar(page).getByRole('tab', { name: 'Food' })).toHaveCount(0);
  const again = await openSheet(page);
  await expect(again.getByRole('switch', { name: 'Movies in Mix' })).toHaveAttribute('aria-checked', 'true');
});

// Owner 2026-12-15 (design X1, docs/history/design/round-12-15/explore-people.png): a 4th section in the header's pill with
// the accounts and starter packs Bluesky suggests; a pack opens its people with Follow all.
// Owner 2026-12-20: the side menu has People under Trends; it opens Explore's People section.
test("the side menu's People opens Explore on People", async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  const y = async (name: string) => (await page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().boundingBox())!.y;
  await expect(page.getByRole('button', { name: 'People', exact: true }).filter({ visible: true })).toBeInViewport();
  // Under Trends, above Search.
  expect(await y('People')).toBeGreaterThan(await y('Trends'));
  expect(await y('People')).toBeLessThan(await y('Search'));
  await page.getByRole('button', { name: 'People', exact: true }).filter({ visible: true }).first().click();
  await expect(page.locator('[data-suggested-people] [data-suggested-person]').first()).toBeInViewport();
  await expect(page.getByRole('button', { name: 'people', exact: true })).toHaveClass(/bg-white/);
});

test('People: 4 starter packs first (See more, always an even number), then accounts that keep coming with the scroll; follow one, a pack opens with Follow all', async ({ page }) => {
  const { state } = await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'people' }).click();
  const people = page.locator('[data-suggested-people] [data-suggested-person]');
  const packs = page.locator('[data-suggested-pack]');
  // Bluesky suggests 1 and 1 for newcomers: the rest come from its topics.
  await expect(packs).toHaveCount(4);
  expect((await packs.first().boundingBox())!.y).toBeLessThan((await people.first().boundingBox())!.y);
  const more = page.locator('[data-more-packs]');
  await more.click();
  await expect(packs).toHaveCount(10);
  // 12 in all: the button goes once they are all there.
  await more.click();
  await expect(packs).toHaveCount(12);
  await expect(more).toHaveCount(0);
  await expect(people.first()).toContainText('Nora Lens');
  await expect(people.first()).toContainText('@nora.mock.test');
  // The @handle in the Feeds tab's blue (owner 2026-12-16): text-blue-400 = rgb(96, 165, 250).
  await expect(people.first().getByText('@nora.mock.test')).toHaveCSS('color', 'rgb(96, 165, 250)');
  // Design V1-A (owner 2026-12-16): each person in a rounded glass box; who I know that follows them, or "Follows you".
  await expect(people.first().locator('[data-known-followers]')).toContainText('Followed by Bob Mock and 2 more');
  await expect(people.nth(1).locator('[data-follows-you]')).toHaveText('Follows you');
  await expect(people.nth(2).locator('[data-known-followers], [data-follows-you]')).toHaveCount(0);
  expect(await people.first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('18px');
  await expect(people.first().locator('[data-follow]')).toHaveText('Follow');
  // Someone who already follows me: "Follow back" (owner 2026-12-16, everywhere in the app).
  await expect(people.nth(1).locator('[data-follow]')).toHaveText('Follow back');
  // 7 suggested + 12 of each of two topics, asked as the end comes near.
  await expect(async () => {
    await page.locator('[data-people-pane]').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(people).toHaveCount(31, { timeout: 500 });
  }).toPass();

  const follow = people.first().locator('[data-follow]');
  await follow.click();
  await expect(follow).toHaveText('Following');
  expect(state.writes.some((w: any) => w.body?.collection === 'app.bsky.graph.follow' && w.body?.record?.subject === 'did:plc:testuser20')).toBe(true);

  const pack = page.locator('[data-suggested-pack="Photo walk crew"]');
  await expect(pack).toContainText('2 people · +3 this week');
  await expect(pack).toContainText('by Bob Mock');
  await pack.click();
  const drawer = page.getByRole('dialog', { name: 'List' });
  await expect(drawer).toBeInViewport();
  await expect(drawer).toContainText('Alice Mock');
  // Follow all asks first: only the people I don't follow yet (Bob; Alice is me). Cancel follows no one.
  const followsSoFar = () => state.writes.filter((w: any) => w.body?.collection === 'app.bsky.graph.follow').length;
  const before = followsSoFar();
  await drawer.getByRole('button', { name: 'Follow all' }).click();
  const confirm = page.locator('[data-follow-all-confirm]');
  await expect(confirm).toContainText('Follow 1 person?');
  // Slides in (and out) smoothly, with an amber warning at the top right.
  await expect(confirm).toHaveAttribute('data-open', 'true');
  await expect(confirm.locator('[data-follow-all-warning]')).toBeVisible();
  const cb = (await confirm.boundingBox())!, wb = (await confirm.locator('[data-follow-all-warning]').boundingBox())!;
  expect(cb.x + cb.width - (wb.x + wb.width)).toBeLessThan(24);
  expect(wb.y - cb.y).toBeLessThan(24);
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  expect(followsSoFar()).toBe(before);
  await drawer.getByRole('button', { name: 'Follow all' }).click();
  await confirm.getByRole('button', { name: 'Follow 1' }).click();
  await expect(drawer.getByRole('button', { name: 'Following all' })).toBeVisible();
  expect(state.writes.some((w: any) => w.body?.collection === 'app.bsky.graph.follow' && w.body?.record?.subject === 'did:plc:testuser2')).toBe(true);
});

// Owner 2026-12-15: a long starter pack scrolls inside its rounded box; its name and Follow all stay on top.
test('a long starter pack: only the box of people scrolls, the header and Follow all stay', async ({ page }) => {
  const { state } = await mockBluesky(page);
  const many = Array.from({ length: 40 }, (_, i) => ({ did: `did:plc:pack${i}`, handle: `pack${i}.mock.test`, displayName: `Pack Person ${i}`, avatar: `https://img.mock.test/avatar-${i}.svg`, labels: [], viewer: {} }));
  state.listItems['at://did:plc:testuser2/app.bsky.graph.list/starter'] = many.map((p) => ({ uri: `at://did:plc:testuser2/app.bsky.graph.listitem/${p.handle}`, subject: p }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'people' }).click();
  await page.locator('[data-suggested-pack="Photo walk crew"]').click();
  const drawer = page.getByRole('dialog', { name: 'List' });
  await expect(drawer).toContainText('Pack Person 0');
  const box = drawer.locator('[data-list-scroll]');
  const followAll = drawer.getByRole('button', { name: 'Follow all' });
  await page.waitForTimeout(600); // the drawer's slide up
  const y = (await followAll.boundingBox())!.y;
  expect(await box.evaluate((el) => el.scrollHeight > el.clientHeight + 100)).toBe(true);
  expect(await box.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('12px');
  await box.hover();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
  expect((await followAll.boundingBox())!.y).toBe(y);
  await expect(drawer.getByText('Pack Person 14', { exact: true })).toBeInViewport();
  await expect(drawer.getByText('Pack Person 0', { exact: true })).not.toBeInViewport();
  await followAll.click();
  await expect(page.locator('[data-follow-all-confirm]')).toContainText('Follow 40 people?');
});

// Owner 2026-12-15: an Explore tile keeps its feed's name top left, the likes go bottom left, and a carousel says
// how many pictures it has at the top right.
test('Explore tiles: feed name top left, likes bottom left, a carousel\'s count top right', async ({ page }) => {
  await openExplore(page);
  const tile = page.locator('[data-explore-grid] [role="button"]').filter({ has: page.locator('[data-explore-carousel]') }).first();
  await expect(tile).toBeVisible();
  await expect(tile.locator('[data-explore-carousel]')).toHaveText(/^\s*\d+$/);
  const t = (await tile.boundingBox())!;
  const c = (await tile.locator('[data-explore-carousel]').boundingBox())!;
  const likes = (await tile.locator('[data-explore-likes]').boundingBox())!;
  const source = (await tile.locator('[data-explore-source]').boundingBox())!;
  expect(t.x + t.width - (c.x + c.width)).toBeLessThan(10);
  expect(c.y - t.y).toBeLessThan(10);
  expect(likes.x - t.x).toBeLessThan(10);
  expect(t.y + t.height - (likes.y + likes.height)).toBeLessThan(10);
  expect(source.x - t.x).toBeLessThan(10);
  expect(source.x + source.width).toBeLessThan(c.x);
});


test('on a phone the header of Feeds is frosted glass, from edge to edge', async ({ page }) => {
  await openExplore(page);
  const header = page.locator('[data-explore-header]');
  await header.locator('..').getByRole('button', { name: 'feeds' }).click();
  await expect(page.locator('[data-section-title]')).toHaveCount(2);
  await expect(header).toHaveCSS('background-color', 'rgba(10, 12, 14, 0.15)');
  expect(await blurOf(header)).toBe('blur(20px)');
  const box = (await header.boundingBox())!;
  expect([box.x, box.width]).toEqual([0, page.viewportSize()!.width]);
});

// Owner 2026-12-29, phones: the glass ends in a straight line that stands out a little (a lit edge, a soft shadow).
// Trends has a band that touches the header, so its has none.
test('on a phone the header ends in a straight lit edge in Explore, Feeds, People and Search, not over the band of Trends', async ({ page }) => {
  await openExplore(page);
  const header = page.locator('[data-explore-header]');
  const tab = (name: string) => header.locator('..').getByRole('button', { name, exact: true });
  const hasEdge = () => header.evaluate((el) => getComputedStyle(el).boxShadow.includes('inset'));
  const box = (await header.boundingBox())!;
  expect(box.y + box.height).toBe(52);
  await expect(header).toHaveCSS('border-bottom-left-radius', '0px');
  // Explore: once scrolled.
  await page.locator('[data-explore-grid]').evaluate((el) => { (el as HTMLElement).style.paddingBottom = '1500px'; el.parentElement!.scrollTop = 120; });
  await expect.poll(hasEdge).toBe(true);
  for (const [name, edge] of [['feeds', true], ['trends', false], ['people', true]] as const) {
    await tab(name).click();
    await expect.poll(hasEdge, name).toBe(edge);
  }
  await tab('feeds').click();
  await tab('Search').click();
  await expect.poll(hasEdge).toBe(true);
});
