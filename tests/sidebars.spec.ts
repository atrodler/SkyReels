import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB, NOW } from './mockBluesky';

// Big screens (docs/specs/desktop.md, *Pages as columns*): the profile, Messages and Discover as a column at the right, which
// one gives its place to another, and the pin.

test.use({ viewport: { width: 1800, height: 1000 }, hasTouch: false });

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const reply = (body: unknown) => ({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const column = (page: Page, id: string) => page.locator(`[data-side-panel="${id}"]`).filter({ visible: true });
/** The small button of a page's row in the menu. */
const move = async (page: Page, id: string) => { await row(page, id).hover(); await page.locator(`[data-side-move="${id}"]`).click(); };
const homePost = (page: Page) => page.locator('[data-active]').filter({ visible: true }).getByText('A portrait photo with a caption');
const field = (page: Page) => page.getByPlaceholder('Message...');
const openChat = (page: Page) => page.locator('[data-convo-row="c0"] [role="button"]').click();
const pin = (page: Page, n = 0) => page.locator(`[data-column-handle][data-slot="${n}"] [data-column-pin]`);
const isHome = (page: Page) => expect(row(page, 'home')).toHaveAttribute('aria-current', 'page');

const openApp = async (page: Page, prepare?: () => Promise<unknown>) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await mockBluesky(page, { trueShapes: true });
  const me = { did: ALICE.did, handle: ALICE.handle, displayName: ALICE.displayName, avatar: ALICE.avatar };
  const bob = { did: BOB.did, handle: BOB.handle, displayName: 'Bob Mock' };
  const said = { $type: 'chat.bsky.convo.defs#messageView', id: 'm0', rev: '1', text: 'Hello from Bob', sender: { did: BOB.did }, sentAt: NOW.toISOString() };
  await page.route(/chat\.bsky\.convo\.listConvos/, (r) => r.fulfill(reply({ convos: [{ id: 'c0', rev: '1', members: [me, bob], muted: false, unreadCount: 0, status: 'accepted', lastMessage: said }] })));
  await page.route(/chat\.bsky\.convo\.getMessages/, (r) => r.fulfill(reply({ messages: [said] })));
  await prepare?.();
  await page.goto('/');
  await expect(homePost(page)).toBeVisible();
  await page.waitForTimeout(1200);
  return errors;
};
const openBob = async (page: Page) => {
  await page.locator('[data-active]').filter({ visible: true }).first().locator('img[alt="User"]').click();
  await page.locator('[data-user-card] [data-profile-avatar]').click();
};

test('a page becomes a column with its own button, and goes back to the page; the menu remembers where it was', async ({ page }) => {
  const errors = await openApp(page);
  await row(page, 'profile').click();
  await page.locator('[data-open-at-side]').filter({ visible: true }).click();
  // The page goes back to what it showed before.
  await expect(homePost(page)).toBeInViewport();
  await isHome(page);
  const box = (await column(page, 'profile').boundingBox())!;
  expect(box.width).toBe(400);
  expect(box.x + box.width).toBe(1788);
  // A phone's profile: the handle in its bar, its tabs at the bottom.
  await expect(column(page, 'profile').locator('[data-bar-pill]')).toBeVisible();
  // Another page doesn't close it.
  await row(page, 'explore').click();
  await expect(page.locator('[data-explore-grid]')).toBeInViewport();
  await expect(column(page, 'profile')).toBeVisible();
  // Its row closes it, and opens it there again; also after loading again.
  await row(page, 'profile').click();
  await expect(column(page, 'profile')).toHaveCount(0);
  await page.reload();
  await expect(homePost(page)).toBeVisible();
  await expect(column(page, 'profile')).toHaveCount(0);
  await row(page, 'profile').click();
  await expect(column(page, 'profile')).toBeVisible();
  await isHome(page);
  await column(page, 'profile').getByRole('button', { name: 'Open in the page' }).click();
  await expect(column(page, 'profile')).toHaveCount(0);
  await expect(row(page, 'profile')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-profile-tabs]')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('Messages from its row in the menu: the chat has its back button, and what is being written stays when it moves', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await isHome(page);
  await openChat(page);
  await field(page).fill('not sent yet');
  await column(page, 'messages').getByRole('button', { name: 'Open in the page' }).click();
  await expect(page.locator('[data-split="messages"]')).toBeInViewport();
  await expect(field(page)).toHaveValue('not sent yet');
  await page.locator('[data-open-at-side]').filter({ visible: true }).click();
  await expect(field(page)).toHaveValue('not sent yet');
  await isHome(page);
  await column(page, 'messages').getByRole('button', { name: 'Back', exact: true }).click();
  await expect(column(page, 'messages').locator('[data-convo-row="c0"]')).toBeVisible();
  await column(page, 'messages').getByRole('button', { name: 'Close the column' }).click();
  await expect(column(page, 'messages')).toHaveCount(0);
});

test('a post opened from a column goes on the page, and the column stays as it was', async ({ page }) => {
  await openApp(page);
  for (const [id, tile] of [['profile', '[data-profile-tile]'], ['explore', '[data-explore-grid] > *']] as const) {
    const side = id === 'explore' ? 'discover' : id;
    await move(page, id);
    await column(page, side).locator(tile).nth(1).click();
    const post = page.locator(`[data-page-post="${side}"] [data-active]`);
    await expect(post).toBeInViewport();
    await expect(column(page, side).locator(tile).nth(1)).toBeInViewport();
    // Next post of the same list, then another one from the column.
    const first = await post.getAttribute('data-post-uri') ?? await post.innerText();
    await page.keyboard.press('ArrowDown');
    await expect.poll(async () => await post.getAttribute('data-post-uri') ?? await post.innerText()).not.toBe(first);
    await page.keyboard.press('Escape');
    await isHome(page);
    await expect(homePost(page)).toBeInViewport();
    await expect(column(page, side)).toBeVisible();
    await column(page, side).locator(tile).first().click();
    await expect(post).toBeInViewport();
    await page.goBack();
    await isHome(page);
    await expect(column(page, side)).toBeVisible();
    await row(page, id).click();
    await expect(column(page, side)).toHaveCount(0);
  }
});

test('someone else\'s profile opens in the same column, with a way back; Escape goes back too, then closes it', async ({ page }) => {
  await openApp(page);
  await move(page, 'profile');
  const panel = column(page, 'profile');
  await expect(panel.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);
  await openBob(page);
  await expect(panel.locator('[data-bar-pill]')).toContainText('bob');
  await isHome(page);
  await panel.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(panel.locator('[data-bar-pill]')).toContainText('alice');
  await openBob(page);
  await expect(panel.locator('[data-bar-pill]')).toContainText('bob');
  await page.keyboard.press('Escape');
  await expect(panel.locator('[data-bar-pill]')).toContainText('alice');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await isHome(page);
});

test('a third column takes the place of the one unused the longest', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await move(page, 'profile');
  await openChat(page);
  await row(page, 'notifications').click();
  await expect(column(page, 'profile')).toHaveCount(0);
  await expect(column(page, 'messages')).toBeVisible();
  await expect(column(page, 'notifications')).toBeVisible();
});

test('a column with unsent words is the last to go', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await openChat(page);
  await field(page).fill('half a message');
  await move(page, 'profile');
  await row(page, 'notifications').click();
  await expect(column(page, 'profile')).toHaveCount(0);
  await expect(field(page)).toHaveValue('half a message');
});

test('a pinned column never goes by itself; with both pinned, a third page opens on the page and a panel over it', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await pin(page).click();
  await expect(pin(page)).toHaveAttribute('aria-pressed', 'true');
  await move(page, 'profile');
  await row(page, 'notifications').click();
  await expect(column(page, 'messages')).toBeVisible();
  await expect(column(page, 'profile')).toHaveCount(0);
  await pin(page, 1).click();
  // The profile was last a column: there is no place, so it goes on the page.
  await row(page, 'profile').click();
  await expect(row(page, 'profile')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-profile-tabs]')).toBeInViewport();
  await page.locator('[data-open-at-side]').filter({ visible: true }).click();
  await expect(page.getByText('Unpin a column first')).toBeVisible();
  const before = (await page.locator('[data-pages]').boundingBox())!;
  await row(page, 'Saved').click();
  await expect(column(page, 'library')).toBeVisible();
  await page.waitForTimeout(400);
  const over = (await column(page, 'library').boundingBox())!, beside = (await column(page, 'notifications').boundingBox())!;
  expect(over.x + over.width + 12).toBeCloseTo(beside.x, 0);
  expect((await page.locator('[data-pages]').boundingBox())!.width).toBe(before.width);
  // Closing a column takes its pin with it.
  await column(page, 'messages').getByRole('button', { name: 'Close the column' }).click();
  await expect(column(page, 'library')).toBeVisible();
  await expect(page.locator('[data-column-pin="on"]')).toHaveCount(1);
});

test('the pin is the grip: seen under the pointer, a click pins, a drag from it only resizes', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await expect(pin(page)).toHaveCSS('opacity', '0');
  await pin(page).hover();
  await expect(pin(page)).toHaveCSS('opacity', '1');
  const width = async () => (await column(page, 'messages').boundingBox())!.width;
  const before = await width(), at = (await pin(page).boundingBox())!;
  await page.mouse.move(at.x + 7, at.y + 22);
  await page.mouse.down();
  await page.mouse.move(at.x - 60, at.y + 22, { steps: 5 });
  await page.mouse.up();
  await expect.poll(width).toBeGreaterThan(before + 50);
  await expect(pin(page)).toHaveAttribute('aria-pressed', 'false');
  // Pinned, it stays in sight; the keyboard works too.
  await pin(page).click();
  await expect(pin(page)).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(600, 5);
  await expect(pin(page)).toHaveCSS('opacity', '1');
  await pin(page).press('Enter');
  await expect(pin(page)).toHaveAttribute('aria-pressed', 'false');
});

for (const [width, sidebar] of [[1920, 'full'], [1440, 'full'], [1280, 'compact']] as const) test(`two columns shrink the page and never lie over it, ${width} px wide`, async ({ page }) => {
  await page.setViewportSize({ width, height: 850 });
  await openApp(page);
  await move(page, 'messages');
  await pin(page).click();
  await row(page, 'notifications').click();
  await expect(column(page, 'notifications')).toBeVisible();
  await expect(column(page, 'messages')).toBeVisible();
  // With little room the menu keeps to its icons meanwhile.
  await expect(page.locator('[data-sidebar]')).toHaveAttribute('data-sidebar', sidebar);
  await page.waitForTimeout(500);
  const pages = (await page.locator('[data-pages]').boundingBox())!, post = (await page.locator('[data-stage-box], [data-active]').filter({ visible: true }).first().boundingBox())!;
  const first = Math.min((await column(page, 'messages').boundingBox())!.x, (await column(page, 'notifications').boundingBox())!.x);
  expect(pages.width).toBeGreaterThanOrEqual(440);
  expect(pages.x + pages.width).toBeLessThanOrEqual(first);
  expect(post.x + post.width).toBeLessThanOrEqual(first);
  await column(page, 'notifications').getByRole('button', { name: /Close/ }).first().click();
  await expect(page.locator('[data-sidebar]')).toHaveAttribute('data-sidebar', 'full');
});

test('a smaller window puts one away, which comes back with the room; with no room beside the page, it is a page', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await move(page, 'profile');
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(column(page, 'messages')).toHaveCount(0);
  await expect(column(page, 'profile')).toBeVisible();
  await page.setViewportSize({ width: 1800, height: 1000 });
  await expect(column(page, 'messages')).toBeVisible();
  await expect(column(page, 'profile')).toBeVisible();
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(page.locator('[data-page-column]')).toHaveCount(0);
  await row(page, 'profile').click();
  await expect(page.locator('[data-profile-tabs]')).toBeInViewport();
  await page.setViewportSize({ width: 1800, height: 1000 });
  await expect(column(page, 'profile')).toBeVisible();
  await isHome(page);
});

test('Discover and Search share a column: another row changes its tab, Search writes in it', async ({ page }) => {
  await openApp(page);
  await move(page, 'explore');
  await row(page, 'trends').click();
  await expect(column(page, 'discover').getByText('Trending Topics')).toBeInViewport();
  await row(page, 'search').click();
  const box = column(page, 'discover').getByRole('textbox', { name: 'Search' });
  await expect(box).toBeFocused();
  await box.fill('hills');
  await page.keyboard.press('Enter');
  await expect(column(page, 'discover').locator('[data-search-results]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(column(page, 'discover').locator('[data-search-results]')).toBeHidden();
  await expect(column(page, 'discover')).toBeVisible();
  await isHome(page);
});

test('Escape and back close what is open over a column first, then the chat, then the column', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  const panel = column(page, 'messages');
  for (const leave of [() => page.keyboard.press('Escape'), () => page.goBack()]) {
    if (!await panel.count()) await row(page, 'messages').click();
    await openChat(page);
    await expect(field(page)).toBeVisible();
    await page.locator('[data-side-row="Saved"]').click();
    await expect(column(page, 'library')).toBeVisible();
    await leave();
    await expect(column(page, 'library')).toHaveCount(0);
    await expect(field(page)).toBeVisible();
    await leave();
    await expect(field(page)).toHaveCount(0);
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'New message' }).click();
    await expect(page.getByPlaceholder(/search/i).filter({ visible: true }).first()).toBeInViewport();
    await page.waitForTimeout(500);
    await leave();
    await expect(page.getByPlaceholder(/search/i).filter({ visible: true })).toHaveCount(0);
    await expect(panel).toBeVisible();
    await page.waitForTimeout(500);
    await leave();
    await expect(panel).toHaveCount(0);
    await isHome(page);
  }
});

test('a page as a column is as see-through as the other columns, its search and chat too; a profile a little more', async ({ page }) => {
  await openApp(page);
  /** How solid is what is painted behind the content of a column: every layer as big as it, one over the other. */
  const solid = (id: string) => column(page, id).evaluate((el) => {
    const own = el.querySelector('[data-side-sheet]') ?? el, size = own.getBoundingClientRect();
    let clear = 1;
    for (const layer of [el, ...el.querySelectorAll<HTMLElement>('*')]) {
      const r = layer.getBoundingClientRect(), style = getComputedStyle(layer);
      if (r.width < size.width - 4 || r.height < size.height * 0.8 || style.visibility === 'hidden' || style.opacity === '0' || r.left >= size.right || r.right <= size.left) continue;
      const [, , , a = '1'] = style.backgroundColor.match(/[\d.]+/g) ?? ['0', '0', '0', '0'];
      clear *= 1 - Number(a);
    }
    return Math.round((1 - clear) * 100) / 100;
  });
  await row(page, 'notifications').click();
  await expect.poll(() => solid('notifications')).toBe(0.58);
  for (const id of ['profile', 'messages', 'explore', 'feeds', 'trends', 'people', 'search']) {
    const side = id === 'profile' || id === 'messages' ? id : 'discover';
    if (await column(page, side).count()) await row(page, id).click(); else await move(page, id);
    await page.waitForTimeout(400);
    await expect.poll(() => solid(side), id).toBe(id === 'profile' ? 0.34 : 0.58);
    if (id === 'messages') { await openChat(page); await expect.poll(() => solid(side)).toBe(0.58); }
  }
  // What is behind the search doesn't show through it.
  await expect(page.locator('[data-explore-grid]')).toBeHidden();
});

test('a profile in a column has its cover behind its header; without one, the glow', async ({ page }) => {
  // Bob has no cover, from the start: his profile is asked for before it is opened.
  await openApp(page, () => page.route(/app\.bsky\.actor\.getProfile\?.*(bob|testuser2)/, (r) => { const { banner: _, ...bare } = BOB as Record<string, unknown>; return r.fulfill(reply(bare)); }));
  await move(page, 'profile');
  const cover = column(page, 'profile').locator('[data-profile-banner]');
  await expect(cover.locator('img')).toHaveAttribute('src', /banner-1/);
  // The phone's dark cloud under the header would dim the glass.
  await expect(column(page, 'profile').locator('.column-clear > .blur-3xl')).toBeHidden();
  expect((await cover.boundingBox())!.y).toBeCloseTo((await column(page, 'profile').boundingBox())!.y, 0);
  await openBob(page);
  await expect(column(page, 'profile').locator('[data-bar-pill]')).toContainText('bob');
  await expect(cover).toHaveCount(0);
});

test('on a phone nothing of this exists, also after using columns', async ({ page }) => {
  await openApp(page);
  await move(page, 'messages');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-page-column], [data-column-pin], [data-side-move]')).toHaveCount(0);
  await page.locator('div[class*="z-[66]"] button').nth(3).click();
  await expect(page.locator('[data-convo-row="c0"]')).toBeInViewport();
  await expect(page.locator('[data-open-at-side]').filter({ visible: true })).toHaveCount(0);
});

test('a profile as a page has the clearer glass too, and its words a shadow over the cover', async ({ page }) => {
  await openApp(page);
  await row(page, 'profile').click();
  const profile = page.locator('.profile-glass').filter({ visible: true });
  await expect(profile).toHaveCSS('background-color', 'rgba(5, 5, 6, 0.34)');
  await expect(profile.locator('[data-profile-banner]')).toBeVisible();
  for (const words of ['[data-profile-name-row] h2', '[data-profile-bio]']) await expect(profile.locator(words).first()).not.toHaveCSS('text-shadow', 'none');
});

for (const [what, colour, allowed, veil] of [
  ['a dark cover is hardly darkened', '#101820', true, '0.15'],
  ['a white cover is darkened enough to read the words', '#ffffff', true, '0.58'],
  ['a cover that cannot be read still shows, darkened', '#101820', false, '0.58'],
] as const) test(what, async ({ page }) => {
  await openApp(page, () => page.route(/img\.mock\.test\/banner/, (r) => r.fulfill({
    contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': allowed ? '*' : 'https://elsewhere.test' },
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="500"><rect width="1500" height="500" fill="${colour}"/></svg>`,
  })));
  await row(page, 'profile').click();
  const cover = page.locator('[data-profile-banner]').filter({ visible: true });
  await expect.poll(() => cover.locator('img').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1500);
  await expect(cover).toHaveAttribute('data-veil', veil);
});

test('the post waits while a feed\'s details are open over it, and goes on after', async ({ page }) => {
  await openApp(page);
  const post = page.locator('[data-active]').filter({ visible: true }).first();
  await move(page, 'feeds');
  await expect(post).not.toHaveAttribute('data-paused');
  await column(page, 'discover').getByRole('button', { name: 'Feed info' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Feed details' });
  await expect(sheet).toBeVisible();
  await expect(post).toHaveAttribute('data-paused', 'true');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(post).not.toHaveAttribute('data-paused');
});

test('a small screen has the page and one column; one more only beside a pinned one, and it goes when that one is unpinned', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await openApp(page);
  await move(page, 'messages');
  await row(page, 'notifications').click();
  await expect(column(page, 'notifications')).toBeVisible();
  await expect(column(page, 'messages')).toHaveCount(0);
  await pin(page).click();
  await move(page, 'profile');
  await expect(column(page, 'profile')).toBeVisible();
  await expect(column(page, 'notifications')).toBeVisible();
  await page.mouse.move(600, 5);
  // Another takes the place of the one that isn't pinned.
  await move(page, 'messages');
  await expect(column(page, 'messages')).toBeVisible();
  await expect(column(page, 'profile')).toHaveCount(0);
  await expect(column(page, 'notifications')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-column-pin="on"]').click();
  await expect(page.locator('[data-side-panel]').filter({ visible: true })).toHaveCount(1);
  await expect(page.locator('[data-column-handle].absolute')).toHaveCount(1);
});
