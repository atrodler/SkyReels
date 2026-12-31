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

/** The rows are in their place: measuring or clicking what still moves is a race (Playwright scrolls the pages by itself). */
const settled = async (page: Page) => {
  await expect(page.locator('[data-search-panel]')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await expect(page.locator('[data-row-state]')).toHaveCount(0);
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
  await expect(results.locator('[data-search-result="user"]').first()).toBeVisible();
  await expect(results.locator('[data-search-result="feed"]').first()).toBeVisible();
  await expect(results.locator('[data-search-result="post"]').first()).toBeVisible();
  // The people's counts come from their full profiles.
  await expect(results.locator('[data-search-result="user"]').filter({ hasText: 'Bob Mock' })).toContainText('156 posts');
  // A post's day and how long ago (in English).
  await expect(results.locator('[data-post-date]').first()).toHaveText(/^[A-Z][a-z]{2} \d{1,2}(, \d{4})? · \S+$/);
  expect(sorts).toEqual(['top']);

  // Filters at the bottom; Top / Latest only in Posts (in All it would mix people and feeds).
  const filters = page.locator('[data-search-filters]');
  await expect(filters.locator('[data-search-sort]')).toHaveCount(0);
  await settled(page);
  await filters.getByRole('radio', { name: 'Users' }).click();
  await expect(results.locator('[data-search-result]').first()).toHaveAttribute('data-search-result', 'user');
  await expect(results.locator('[data-search-result="post"]')).toHaveCount(0);
  await expect(filters.locator('[data-search-sort]')).toHaveCount(0);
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
