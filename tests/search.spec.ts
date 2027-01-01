import { test, expect, type Page } from '@playwright/test';
import { BOB, mockBluesky, mockPost } from './mockBluesky';

// The search page (owner 2026-12-09, design "D1" in docs/history/design/search/): before searching only the
// history; while typing live suggestions; after searching people, posts and feeds mixed in one list of
// compact cards, with All · Users · Posts · Feeds and Top / Latest at the bottom.

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const box = (page: Page) => page.getByRole('textbox', { name: 'Search' });
const back = async (page: Page) => {
  await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
  await page.waitForTimeout(900);
};

const openSearch = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await dock(page, 1).click();
  await page.getByLabel('Search', { exact: true }).click();
  await expect(box(page)).toBeVisible();
};

/** The panel is in its place: measuring or clicking what still moves is a race (Playwright scrolls the pages by itself). */
const settled = async (page: Page) => {
  await expect(page.locator('[data-search-panel]')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
};

/** Records each searchPosts call's `sort`. */
const recordPostSearches = async (page: Page) => {
  const sorts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' && r.url().includes('app.bsky.feed.searchPosts')) sorts.push(new URL(r.url()).searchParams.get('sort') ?? '');
  });
  return sorts;
};

test('nothing searched yet: a short hint, no invented searches', async ({ page }) => {
  await openSearch(page);
  await expect(page.locator('[data-search-empty]')).toBeVisible();
  await expect(page.locator('[data-history-entry]')).toHaveCount(0);
});

test('typing shows suggestions; Enter shows the mixed results and saves the search', async ({ page }) => {
  const sorts = await recordPostSearches(page);
  await openSearch(page);
  await box(page).fill('mock');
  const suggestions = page.locator('[data-search-suggestions]');
  await expect(suggestions.getByText('Search for')).toBeVisible();
  await expect(suggestions.locator('[data-suggested-user]').first()).toBeVisible();
  expect(sorts).toHaveLength(0); // typing searches nothing but suggestions

  await box(page).press('Enter');
  const results = page.locator('[data-search-results]');
  await settled(page);
  await page.getByRole('radio', { name: 'All' }).click(); // searched from Explore: it opens on Posts
  await expect(results.locator('[data-search-result="user"]').first()).toBeVisible();
  await expect(results.locator('[data-search-result="feed"]').first()).toBeVisible();
  await expect(results.locator('[data-search-result="post"]').first()).toBeVisible();
  // The people's counts come from their full profiles.
  await expect(results.locator('[data-search-result="user"]').filter({ hasText: 'Bob Mock' })).toContainText('156 posts');
  // A post's day and how long ago (in English).
  await expect(results.locator('[data-post-date]').first()).toHaveText(/^[A-Z][a-z]{2} \d{1,2}(, \d{4})? · \S+$/);
  expect(sorts).toEqual(['top']);

  // Filters at the bottom; an order in Posts, Users and Feeds (in All it would mix people and feeds).
  const filters = page.locator('[data-search-filters]');
  await expect(filters.locator('[data-search-sort]')).toHaveCount(0);
  await settled(page);
  await filters.getByRole('radio', { name: 'Users' }).click();
  await expect(results.locator('[data-search-result]').first()).toHaveAttribute('data-search-result', 'user');
  await expect(results.locator('[data-search-result="post"]')).toHaveCount(0);
  await expect(filters.locator('[data-search-sort]')).toHaveText('Relevance');
  await filters.getByRole('radio', { name: 'Feeds' }).click();
  await expect(results.locator('[data-search-result="feed"]')).toHaveCount(1);
  await filters.getByRole('radio', { name: 'Posts' }).click();
  await expect(results.locator('[data-search-result="user"]')).toHaveCount(0);
  await filters.locator('[data-search-sort]').click();
  await expect.poll(() => sorts).toEqual(['top', 'latest']);
  await expect(filters.locator('[data-search-sort]')).toHaveText('Latest');

  // Posts: cards or the gallery grid (remembered); the button shows only in Posts.
  await filters.getByRole('button', { name: 'Show as grid' }).click();
  await expect(page.locator('[data-search-grid] [data-search-tile]').first()).toBeVisible();
  await expect(results.locator('[data-search-result]')).toHaveCount(0);
  await filters.getByRole('radio', { name: 'All' }).click();
  await expect(filters.locator('[data-search-view]')).toHaveCount(0);
  await expect(results.locator('[data-search-result="post"]').first()).toBeVisible();
  await filters.getByRole('radio', { name: 'Posts' }).click();
  await expect(page.locator('[data-search-tile]').first()).toBeVisible();
  await filters.getByRole('button', { name: 'Show as list' }).click();
  await expect(results.locator('[data-search-result="post"]').first()).toBeVisible();

  // Back to the history: the search is there.
  await box(page).fill('');
  await expect(page.locator('[data-history-entry="term"]').filter({ hasText: 'mock' })).toBeVisible();
});

test('a tag search, a person opened from the search, removing and clearing the history', async ({ page }) => {
  await openSearch(page);
  await box(page).fill('#cats');
  await page.locator('[data-search-suggestions]').getByText('Search for').click();
  await expect(page.locator('[data-search-results]')).toBeVisible();
  await box(page).fill('bob');
  await page.locator('[data-suggested-user]').filter({ hasText: 'Bob Mock' }).click();
  await expect(page.getByText(BOB.handle).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await box(page).fill('');
  const entries = page.locator('[data-history-entry]');
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toHaveAttribute('data-history-entry', 'user');
  await expect(entries.nth(0)).toContainText('Bob Mock');
  await expect(entries.nth(0).locator('[data-username-pill]')).toContainText(BOB.handle);
  await expect(entries.nth(1)).toHaveAttribute('data-history-entry', 'tag');
  await entries.nth(1).getByRole('button', { name: 'Remove from history' }).click();
  await expect(entries).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('[data-search-empty]')).toBeVisible();
});

test('the filters sit right above the dock', async ({ page }) => {
  await openSearch(page);
  await box(page).fill('mock');
  await box(page).press('Enter');
  const filters = page.locator('[data-search-filters] [role="radiogroup"]');
  await expect(filters).toBeVisible();
  // The search panel slides up as it opens (0.3 s): measure once it is in place.
  await expect(page.locator('[data-search-panel]')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  const pill = (await filters.boundingBox())!;
  const dockTop = (await page.locator('div[class*="z-[66]"]').first().boundingBox())!.y;
  expect(dockTop - (pill.y + pill.height)).toBeGreaterThanOrEqual(8);
  expect(dockTop - (pill.y + pill.height)).toBeLessThanOrEqual(16);
});

test('tapping a history search shows its results again; back closes the search', async ({ page }) => {
  await openSearch(page);
  await box(page).fill('landscape');
  await box(page).press('Enter');
  await box(page).fill('');
  await page.locator('[data-history-entry="term"]').click();
  await expect(box(page)).toHaveValue('landscape');
  await expect(page.locator('[data-search-result]').first()).toBeVisible();
  await back(page);
  await expect(box(page)).toHaveCount(0);
});

// Owner 2026-12-09: a post opens inside Search (not on the Profile page) and swipes through the other
// posts found; back and the ← arrow return to the results.
test('a post found opens in Search and scrolls to the next posts; back returns to the results', async ({ page }) => {
  await openSearch(page);
  await box(page).fill('mock');
  await box(page).press('Enter');
  await page.locator('[data-search-filters]').getByRole('radio', { name: 'Posts' }).click();
  await page.locator('[data-search-result="post"]').first().click();
  const viewer = page.locator('div.absolute.inset-0.bg-black.animate-slide-up');
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText('A portrait photo with a caption').first()).toBeVisible();
  const scroller = viewer.locator('.snap-y').first();
  await scroller.evaluate((el) => el.scrollTo({ top: el.clientHeight, behavior: 'instant' }));
  await expect(viewer.getByText('A landscape photo.').first()).toBeInViewport();
  await back(page);
  await expect(viewer).toHaveCount(0);
  await expect(page.locator('[data-search-result="post"]').first()).toBeVisible();

  // From the grid, the third post; the viewer's own ← arrow closes it too.
  await page.locator('[data-search-filters]').getByRole('button', { name: 'Show as grid' }).click();
  const tile = page.locator('[data-search-tile]').nth(2);
  await expect(tile.locator('[data-tile-author]')).toHaveText('@bob.mock.test');
  await expect(tile.locator('[data-tile-date]')).toHaveText(/^Jan 15 · \S+$/);
  await tile.click();
  await expect(viewer.getByText('A gallery with three images.').first()).toBeInViewport();
  await viewer.locator('button').first().click();
  await expect(viewer).toHaveCount(0);
  await expect(page.locator('[data-search-tile]').first()).toBeVisible();
});

test('links, @handles and #tags in a found post are coloured; a #tag opens its menu', async ({ page }) => {
  await openSearch(page);
  await page.route(/app\.bsky\.feed\.searchPosts/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { posts: [mockPost('sunset', BOB, 'Hi @bob.mock.test look #sunset at example.com')] } });
  });
  await box(page).fill('sunset');
  await box(page).press('Enter');
  const card = page.locator('[data-search-result="post"]').first();
  await expect(card.locator('[data-post-text] .text-blue-400')).toHaveCount(3);
  await expect(card.locator('[data-username-pill]')).toContainText('bob.mock.test'); // the author, as the app's username pill
  await card.getByText('#sunset').click();
  await page.locator('[data-hashtag-row="posts"]').click();
  await expect(box(page)).toHaveValue('#sunset');
});

test('round 6: filters centred with Top / Latest left and the grid switch right; tiles and cards less flat', async ({ page }) => {
  await openSearch(page);
  await box(page).fill('mock');
  await box(page).press('Enter');
  const filters = page.locator('[data-search-filters]');
  const centreOf = async () => { const b = (await filters.getByRole('radiogroup').boundingBox())!; return b.x + b.width / 2; };
  const width = page.viewportSize()!.width;
  // Explore's pages slide to Search first; a tap mid-slide would scroll them.
  await expect.poll(async () => Math.abs((await centreOf()) - width / 2)).toBeLessThanOrEqual(1);
  // The main filters stay centred whatever shows next to them.
  for (const f of ['All', 'Users', 'Posts', 'Feeds']) {
    await filters.getByRole('radio', { name: f }).click();
    await expect.poll(async () => Math.abs((await centreOf()) - width / 2)).toBeLessThanOrEqual(1);
  }
  await filters.getByRole('radio', { name: 'Posts' }).click();
  const pill = (await filters.getByRole('radiogroup').boundingBox())!;
  const sort = (await filters.locator('[data-search-sort]').boundingBox())!;
  const view = (await filters.locator('[data-search-view]').boundingBox())!;
  expect(sort.x + sort.width).toBeLessThanOrEqual(pill.x);
  expect(sort.x).toBeGreaterThanOrEqual(0);
  expect(view.x).toBeGreaterThanOrEqual(pill.x + pill.width);
  expect(view.x + view.width).toBeLessThanOrEqual(width);

  // A post card: the author (photo, name as the title, date) on the first line, at the top even with little
  // text; round 7: the username pill under it, titles 13.5 px, the Feeds tab's frame.
  const card = page.locator('[data-search-result="post"]').first();
  await expect(card.locator('[data-post-author]')).toBeVisible();
  await settled(page);
  const top = (await card.boundingBox())!.y;
  expect((await card.locator('[data-post-author]').boundingBox())!.y - top).toBeLessThanOrEqual(12);
  const author = (await card.locator('[data-post-author]').boundingBox())!;
  const handle = card.locator('[data-username-pill] > div').first();
  expect((await handle.boundingBox())!.y).toBeGreaterThanOrEqual(author.y + author.height);
  expect((await handle.boundingBox())!.height).toBe(20);
  await expect(card.locator('[data-post-name]')).toHaveCSS('font-size', '13.5px');
  await expect(card).toHaveCSS('border-radius', '12px');
  // The colours of a saved Feeds tab card (owner 2026-12-10).
  await expect(card).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.05)');
  await expect(card).toHaveCSS('border-top-color', 'rgba(255, 255, 255, 0.1)');

  // Grid tiles: kind top left, date top right, author pill at the bottom, close to the edges.
  await filters.getByRole('button', { name: 'Show as grid' }).click();
  const tile = page.locator('[data-search-tile]').first();
  const t = (await tile.boundingBox())!;
  const kind = (await tile.locator('[data-tile-kind]').boundingBox())!;
  const date = (await tile.locator('[data-tile-date]').boundingBox())!;
  const who = (await tile.locator('[data-tile-author]').boundingBox())!;
  expect(kind.x - t.x).toBeLessThanOrEqual(4);
  expect(kind.y - t.y).toBeLessThanOrEqual(4);
  expect(t.x + t.width - (date.x + date.width)).toBeLessThanOrEqual(10);
  // The kind and the date: same height, same distance from their edge.
  const kindChip = (await tile.locator('[data-tile-kind] > span').boundingBox())!;
  const dateChip = (await tile.locator('[data-tile-date]').locator('..').boundingBox())!;
  expect(Math.abs(kindChip.y - dateChip.y)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(kindChip.height - dateChip.height)).toBeLessThanOrEqual(0.5);
  expect(Math.abs((kindChip.x - t.x) - (t.x + t.width - dateChip.x - dateChip.width))).toBeLessThanOrEqual(0.5);
  expect(t.y + t.height - (who.y + who.height)).toBeLessThanOrEqual(4);
  await expect(tile.locator('[data-tile-author]')).toContainText('@');
  // A carousel: the carousel icon and how many pictures, not "1/3" (owner 2026-12-15).
  const photos = page.locator('[data-search-tile] [data-tile-kind="photos"]').first();
  await expect(photos).toHaveText(/^\d+$/);

  // A person: Follow centred on the right.
  await filters.getByRole('radio', { name: 'Users' }).click();
  const person = page.locator('[data-search-result="user"]').first();
  const p = (await person.boundingBox())!;
  const follow = (await person.locator('[data-follow]').boundingBox())!;
  expect(Math.abs(follow.y + follow.height / 2 - (p.y + p.height / 2))).toBeLessThanOrEqual(1.5);
  expect(follow.height).toBe(28);
});

/** A real finger swipe; dx < 0 = finger moving left (towards the next filter). */
const swipe = async (page: Page, dx: number, y = 400) => {
  const cdp = await page.context().newCDPSession(page);
  const x0 = dx < 0 ? 330 : 60;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / 10, y }] });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
};

test('swipes move between the filters; @handles are blue (not on grid tiles)', async ({ page }) => {
  await openSearch(page);
  await box(page).fill('mock');
  await box(page).press('Enter');
  const filters = page.locator('[data-search-filters]');
  const chosen = () => filters.locator('[role="radio"][aria-checked="true"]');
  await settled(page);
  await filters.getByRole('radio', { name: 'All' }).click();
  await expect(chosen()).toHaveAttribute('aria-label', 'All');
  const width = page.viewportSize()!.width;
  await expect.poll(async () => { const b = (await filters.getByRole('radiogroup').boundingBox())!; return Math.abs(b.x + b.width / 2 - width / 2); }).toBeLessThanOrEqual(1);
  await swipe(page, 200); // nothing before All: stays, and no menu opens
  await expect(chosen()).toHaveAttribute('aria-label', 'All');
  await expect(box(page)).toBeVisible();
  await swipe(page, -200);
  await expect(chosen()).toHaveAttribute('aria-label', 'Users');
  await expect(page.locator('[data-search-result]').first()).toHaveAttribute('data-search-result', 'user');
  await expect(page.locator('[data-search-result="user"] [data-username-pill]').first()).toBeVisible();
  await swipe(page, -200);
  await expect(chosen()).toHaveAttribute('aria-label', 'Posts');
  await expect(filters.locator('[data-search-sort]')).toBeVisible();
  await swipe(page, -200);
  await expect(chosen()).toHaveAttribute('aria-label', 'Feeds');
  await swipe(page, -200); // nothing after Feeds
  await expect(chosen()).toHaveAttribute('aria-label', 'Feeds');
  await swipe(page, 200);
  await expect(chosen()).toHaveAttribute('aria-label', 'Posts');
  await expect(page.locator('[data-search-results]')).toHaveCSS('translate', 'none');
});

// Owner 2026-12-18: a text post in the grid is the profile grid's paper card, under the chips.
test('a text post in the results grid is the paper card', async ({ page }) => {
  await openSearch(page);
  await page.route(/app\.bsky\.feed\.searchPosts/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { posts: [mockPost('words', BOB, 'Only words in this one')] } });
  });
  await box(page).fill('words');
  await box(page).press('Enter');
  const filters = page.locator('[data-search-filters]');
  await page.waitForTimeout(800);
  await filters.getByRole('radio', { name: 'Posts' }).click();
  await page.locator('[data-search-view]').click();
  const tile = page.locator('[data-search-tile]').first();
  await expect(tile.locator('[data-tile-kind="text"]')).toBeVisible();
  await expect(tile.locator('[data-text-tile]')).toContainText('Only words in this one');
  // The text starts under the kind chip (once it has come in, tests/thumbnails.spec.ts).
  await expect(tile).not.toHaveAttribute('data-tile-state');
  const chip = (await tile.locator('[data-tile-kind]').boundingBox())!;
  const quote = (await tile.locator('[data-text-tile] svg').first().boundingBox())!;
  expect(quote.y).toBeGreaterThanOrEqual(chip.y + chip.height);
});

// Owner 2026-12-31: "debería cargar directamente la página de búsqueda".
test('Search in the menu opens the search itself, not Discover\'s tabs', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const fromMenu = async () => {
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.getByText('Search', { exact: true }).filter({ visible: true }).first().click();
  };
  await fromMenu();
  await expect(box(page)).toBeInViewport();
  await expect(box(page)).toBeFocused();
  await expect(page.locator('[data-search-panel]')).toBeInViewport();
  // Also with a post open in Explore.
  await page.getByRole('button', { name: 'Close search' }).click();
  await page.locator('.desk-tile').filter({ visible: true }).first().click();
  await expect(page.getByRole('button', { name: 'Open menu' }).first()).toBeVisible();
  await fromMenu();
  await expect(box(page)).toBeInViewport();
  await expect(box(page)).toBeFocused();
});

// Owner 2027-01-01: "los resultados tienen que mostrar directamente el tipo de item del tab que ya estaba viendo".
test('a search opens on what the tab was showing: posts, feeds, posts, people', async ({ page }) => {
  await openSearch(page);
  const tabs = ['explore', 'feeds', 'trends', 'people'];
  for (const [i, kind] of ['Posts', 'Feeds', 'Posts', 'Users'].entries()) {
    if (i) {
      await page.getByRole('button', { name: 'Close search' }).click();
      await page.getByRole('button', { name: tabs[i], exact: true }).click();
      await page.getByLabel('Search', { exact: true }).click();
    }
    await box(page).fill('cats');
    await box(page).press('Enter');
    await expect(page.getByRole('radio', { name: kind })).toHaveAttribute('aria-checked', 'true');
    await settled(page);
  }
});

// Owner 2027-01-01: "si hay una búsqueda activa igual se debería ir a dónde le decimos".
const PANES = { Explore: 0, Feeds: 1, Trends: 2, People: 3 };
/** That section of Discover is on screen, with no search nor post over it. */
const isOn = async (page: Page, name: keyof typeof PANES) => {
  await expect(page.locator('[data-search-results]').filter({ visible: true })).toHaveCount(0);
  await expect(page.locator('div.absolute.inset-0.bg-black.animate-slide-up').filter({ visible: true })).toHaveCount(0);
  await expect.poll(() => page.locator('[data-pull-pane]:not([data-search-results])').evaluateAll((panes, at) => {
    const all = panes.filter((p) => p.parentElement!.querySelector(':scope > [data-people-pane]'));
    return all.length === 4 && Math.abs(all[at].getBoundingClientRect().left - all[at].parentElement!.getBoundingClientRect().left) < 1;
  }, PANES[name])).toBe(true);
};
/** Results of a search made from the section on screen, or a post of them. */
const search = async (page: Page, post: boolean) => {
  await box(page).fill('mock');
  await box(page).press('Enter');
  await settled(page);
  await page.locator('[data-search-filters]').getByRole('radio', { name: 'Posts' }).click();
  const found = page.locator('[data-search-result="post"], [data-search-tile]').first();
  await expect(found).toBeVisible();
  if (!post) return;
  await found.click();
  await expect(page.locator('div.absolute.inset-0.bg-black.animate-slide-up')).toBeVisible();
};

for (const post of [false, true]) test(`the side menu leaves the search for the section chosen, also the one it was opened from${post ? ', with a post found open' : ''}`, async ({ page }) => {
  page.setDefaultTimeout(9000);
  await openSearch(page);
  for (const [i, to] of (['Explore', 'Feeds', 'Feeds', 'People'] as const).entries()) {
    if (i) await page.getByLabel('Search', { exact: true }).click();
    await search(page, post);
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    await page.locator('div[class*="w-[280px]"]').getByText(to, { exact: true }).click();
    await isOn(page, to);
    await page.waitForTimeout(700); // the menu slides away
    await isOn(page, to);
  }
});

for (const column of [false, true]) test(`big screens: a row of the menu, a key and a tab leave the search${column ? ' (Discover as a column)' : ''}, also with a post found open`, async ({ page }) => {
  page.setDefaultTimeout(9000);
  await page.setViewportSize({ width: 1800, height: 1000 });
  await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  const row = (id: string) => page.locator(`[data-side-row="${id}"]`);
  if (column) { await row('explore').hover(); await page.locator('[data-side-move="explore"]').click(); } else await row('explore').click();
  const go = {
    row: (to: string) => row(to.toLowerCase()).click(),
    key: async (to: string) => { await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await page.keyboard.press('g'); await page.keyboard.press(to[0].toLowerCase()); },
    tab: (to: string) => page.getByRole('tablist', { name: 'Discover' }).getByText(to, { exact: true }).click(),
  };
  const ways = [['row', 'Explore', true], ['row', 'Explore', false], ['row', 'Trends', true], ['key', 'Feeds', false], ['key', 'Feeds', true], ...(column ? [] : [['tab', 'People', false], ['tab', 'People', false]] as const)] as const;
  for (const [how, to, post] of ways) {
    if (column) await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).last().click(); else await box(page).click();
    // In a column a post found opens on the page, beside it.
    await search(page, post && !column);
    await go[how](to);
    await isOn(page, to);
  }
});

// Owner 2027-01-01: Feeds by relevance or top (likes), Users by relevance or followers.
for (const width of [360, 412]) test(`found people go in order of followers and found feeds of likes, the filters still centred (${width} px)`, async ({ page }) => {
  page.setDefaultTimeout(9000);
  await page.setViewportSize({ width, height: 800 });
  await mockBluesky(page);
  const people = [3, 900, 50].map((followersCount, i) => ({ ...BOB, did: `did:plc:${'abc'[i].repeat(24)}`, handle: `p${followersCount}.test`, displayName: `Has ${followersCount}`, followersCount }));
  await page.route(/app\.bsky\.actor\.searchActors\?/, (r) => r.fulfill({ json: { actors: people.map(({ followersCount: _, ...p }) => p) } }));
  await page.route(/app\.bsky\.actor\.getProfiles\?/, (r) => r.fulfill({ json: { profiles: people } }));
  let fails = true;
  await page.route(/app\.bsky\.unspecced\.getPopularFeedGenerators\?.*query=/, (r) => {
    if (fails && r.request().url().includes('limit=100')) return r.fulfill({ status: 400, json: { error: 'InvalidRequest' } });
    return r.fulfill({ json: { feeds: [7, 400, 30].map((likeCount) => ({ uri: `at://${BOB.did}/app.bsky.feed.generator/f${likeCount}`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', did: 'did:web:f.test', creator: BOB, displayName: `Liked ${likeCount}`, likeCount, indexedAt: '2026-01-01T00:00:00.000Z' })) } });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await dock(page, 1).click();
  await page.getByLabel('Search', { exact: true }).click();
  await box(page).fill('cats');
  await box(page).press('Enter');
  await settled(page);
  const results = page.locator('[data-search-results]');
  const order = page.locator('[data-search-sort]');
  const isCentred = async () => {
    await page.waitForTimeout(400);
    const pill = (await page.getByRole('radiogroup', { name: 'Show' }).boundingBox())!;
    expect(Math.abs(pill.x + pill.width / 2 - width / 2)).toBeLessThan(2);
    const b = (await order.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(pill.x);
  };
  await page.getByRole('radio', { name: 'Users' }).click();
  await expect(results.getByText(/^Has \d+$/)).toHaveText(['Has 3', 'Has 900', 'Has 50']);
  await expect(order).toHaveText('Relevance');
  await order.click();
  await expect(order).toHaveText('Followers');
  await isCentred();
  await expect(results.getByText(/^Has \d+$/)).toHaveText(['Has 900', 'Has 50', 'Has 3']);
  // Each list has its own order. One that can't be read says so and can be asked again.
  await page.getByRole('radio', { name: 'Feeds' }).click();
  await expect(order).toHaveText('Relevance');
  await expect(results.getByText(/^Liked \d+$/)).toHaveText(['Liked 7', 'Liked 400', 'Liked 30']);
  await isCentred();
  await order.click();
  await expect(order).toHaveText('Top');
  await expect(results.getByText(/Couldn.t load these results/)).toBeVisible();
  fails = false;
  await results.getByRole('button', { name: 'Try again' }).click();
  await expect(results.getByText(/^Liked \d+$/)).toHaveText(['Liked 400', 'Liked 30', 'Liked 7']);
});
