import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB, type MockState, SAVED_LIST } from './mockBluesky';

// Library drawer (owner 2026-12-08, docs/history/design/library/options-1.png): Saved (Bluesky's own
// bookmarks), Likes, Lists, History (this device only).

const openApp = async (page: Page, options: Parameters<typeof mockBluesky>[1] = { library: true }) => {
  const { state } = await mockBluesky(page, options);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};

const library = (page: Page) => page.getByRole('dialog', { name: 'Library' });

const openLibrary = async (page: Page, row: 'Saved' | 'Likes' | 'Lists' | 'History' = 'Saved') => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.waitForTimeout(400);
  await page.getByText(row, { exact: true }).first().click();
  await expect(library(page)).toBeInViewport();
  await page.waitForTimeout(500); // opening slide
};

const tab = (page: Page, name: string) => library(page).getByRole('tab', { name });
const tiles = (page: Page) => library(page).locator('[data-library-tile]');
const wrote = (state: MockState, method: string) => state.writes.filter((w) => w.method === method);

test('tabs: Saved shows the bookmarks, Likes the likes; only the active tab is named', async ({ page }) => {
  await openApp(page);
  await openLibrary(page, 'Saved');
  await expect(tab(page, 'Saved')).toHaveAttribute('aria-selected', 'true');
  await expect(library(page).getByText('Only you see them')).toBeVisible();
  await expect(tiles(page)).toHaveCount(2);
  await expect(tiles(page).first()).toHaveAttribute('data-library-tile', /portrait$/);
  // Filters: a pill at the bottom; the quote has its photo too, so "Text" is empty.
  const filters = library(page).getByRole('radiogroup', { name: 'Show' });
  const box = await filters.boundingBox();
  expect(box!.y).toBeGreaterThan((page.viewportSize()!.height) * 0.75);
  await filters.getByRole('radio', { name: 'Text' }).click();
  await expect(tiles(page)).toHaveCount(0);
  await expect(library(page).getByText('No text saved yet')).toBeVisible();
  await filters.getByRole('radio', { name: 'All' }).click();

  await tab(page, 'Likes').click();
  await expect(tab(page, 'Likes')).toHaveAttribute('aria-selected', 'true');
  await expect(tiles(page)).toHaveCount(2);
  await expect(tiles(page).first()).toHaveAttribute('data-library-tile', /gallery$/);
  const label = (name: string) => tab(page, name).locator('span').last().evaluate((el) => el.getBoundingClientRect().width);
  await expect.poll(() => label('Likes')).toBeGreaterThan(20);
  await expect.poll(() => label('Saved')).toBe(0);
});

test("the post menu's Save really saves (Bluesky bookmark) and the Library shows it", async ({ page }) => {
  const state = await openApp(page, {});
  await page.getByRole('button', { name: 'More options' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved to your library')).toBeVisible();
  expect(wrote(state, 'app.bsky.bookmark.createBookmark')[0].body.uri).toMatch(/portrait$/);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await openLibrary(page, 'Saved');
  await expect(tiles(page)).toHaveCount(1);
});

test('manage Saved: the selected bookmarks go, the posts stay', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Saved');
  await library(page).getByRole('button', { name: 'Manage' }).click();
  await expect(library(page).getByText('The posts stay on Bluesky')).toBeVisible();
  await tiles(page).first().click();
  await expect(tiles(page).first()).toHaveAttribute('aria-pressed', 'true');
  await library(page).locator('[data-library-action]').click();
  await expect(tiles(page)).toHaveCount(1);
  expect(wrote(state, 'app.bsky.bookmark.deleteBookmark').map((w) => w.body.uri)).toEqual([expect.stringMatching(/portrait$/)]);
  await expect(page.getByText('Removed from saved')).toBeVisible();
});

test('manage Likes: unlike takes the like back', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Likes');
  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Select all' }).click();
  await expect(library(page).locator('[data-library-action]')).toHaveText(/Unlike 2 posts/);
  await library(page).locator('[data-library-action]').click();
  await expect(library(page).getByText('No likes yet')).toBeVisible();
  expect(wrote(state, 'com.atproto.repo.deleteRecord').filter((w) => w.body.collection === 'app.bsky.feed.like')).toHaveLength(2);
});

test('lists: mine and saved; a list opens its accounts; deleting mine asks first, a saved one is just un-saved', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Lists');
  await expect(library(page).getByText('My lists')).toBeVisible();
  await expect(library(page).locator('[data-library-list="Photographers I love"]')).toBeVisible();
  await expect(library(page).locator('[data-library-list="Science communicators"]')).toContainText('by @bob.mock.test');

  await library(page).getByText('Photographers I love').click();
  await expect(library(page).locator('[data-member-row="bob.mock.test"]')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(library(page).getByText('My lists')).toBeVisible();

  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Delete Spam and bots' }).click();
  const ask = page.getByRole('alertdialog', { name: /Delete “Spam and bots”/ });
  await expect(ask).toContainText('not muted or blocked by it any more');
  await ask.getByRole('button', { name: 'Delete list' }).click();
  await expect(library(page).locator('[data-library-list="Spam and bots"]')).toHaveCount(0);
  expect(wrote(state, 'com.atproto.repo.deleteRecord').find((w) => w.body.collection === 'app.bsky.graph.list')?.body.rkey).toBe('bots');

  await library(page).getByRole('button', { name: 'Stop saving Science communicators' }).click();
  await expect(library(page).locator('[data-library-list="Science communicators"]')).toHaveCount(0);
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2').items.some((i: any) => i.value === SAVED_LIST.uri)).toBe(false);
});

test('a new list is created from the Lists tab', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Lists');
  await library(page).getByText('New list').click();
  await library(page).getByPlaceholder('List name').fill('Cats');
  await library(page).getByRole('button', { name: 'Create' }).click();
  // The new list opens at once, to add people.
  await expect(library(page).getByText('No one here yet')).toBeVisible();
  expect(wrote(state, 'com.atproto.repo.createRecord').find((w) => w.body.collection === 'app.bsky.graph.list')?.body.record.name).toBe('Cats');
  await library(page).getByPlaceholder('Add people').fill('bob');
  await library(page).locator('[data-add-row="bob.mock.test"]').getByRole('button', { name: 'Add' }).click();
  await expect(library(page).locator('[data-member-row="bob.mock.test"]')).toBeVisible();
  await expect(library(page).locator('[data-add-row="bob.mock.test"]').getByRole('button', { name: 'Added' })).toBeVisible();
  const item = wrote(state, 'com.atproto.repo.createRecord').find((w) => w.body.collection === 'app.bsky.graph.listitem');
  expect(item?.body.record.subject).toBe('did:plc:testuser2');
  await library(page).getByRole('button', { name: 'Back' }).click();
  await expect(library(page).locator('[data-library-list="Cats"]')).toContainText('1');
});

// Owner 2026-12-21: starter packs can be created from the Lists tab too, and really work: a starter pack on Bluesky is
// a list of the "reference" kind plus a starter pack record pointing at it, with me in it (as Bluesky's app does).
test('a new starter pack is created from the Lists tab: add people, rename it, delete it', async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Lists');
  await library(page).getByText('New starter pack').click();
  await library(page).getByPlaceholder('Starter pack name').fill('Photo friends');
  await library(page).getByRole('button', { name: 'Create' }).click();
  // It opens at once, to add people.
  await expect(library(page).getByPlaceholder('Add people')).toBeVisible();
  const created = wrote(state, 'com.atproto.repo.createRecord');
  const list = created.find((w) => w.body.collection === 'app.bsky.graph.list');
  expect(list?.body.record).toMatchObject({ name: 'Photo friends', purpose: 'app.bsky.graph.defs#referencelist' });
  const pack = created.find((w) => w.body.collection === 'app.bsky.graph.starterpack');
  expect(pack?.body.record.name).toBe('Photo friends');
  expect(pack?.body.record.list).toBe(state.myLists[0].uri);
  expect(created.filter((w) => w.body.collection === 'app.bsky.graph.listitem').map((w) => w.body.record.subject)).toEqual([ALICE.did]);
  await library(page).getByPlaceholder('Add people').fill('bob');
  await library(page).locator('[data-add-row="bob.mock.test"]').getByRole('button', { name: 'Add' }).click();
  await expect(library(page).locator('[data-member-row="bob.mock.test"]')).toBeVisible();
  expect(wrote(state, 'com.atproto.repo.createRecord').filter((w) => w.body.collection === 'app.bsky.graph.listitem').map((w) => w.body.record.subject)).toEqual([ALICE.did, BOB.did]);
  // Renaming it renames the starter pack too (it shows its own name).
  await library(page).getByRole('button', { name: 'Edit name and description' }).click();
  await library(page).getByRole('textbox', { name: 'List name' }).fill('Photo walk friends');
  await library(page).getByRole('textbox', { name: 'Description' }).fill('Out with a camera');
  await library(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => state.myPacks[0]?.name).toBe('Photo walk friends');
  expect(state.myPacks[0].description).toBe('Out with a camera');
  // In My lists it says it is a starter pack.
  await library(page).getByRole('button', { name: 'Back' }).click();
  await expect(library(page).locator('[data-library-list="Photo walk friends"]')).toContainText('Starter pack · 2 people');
  // Deleting it deletes the starter pack and its list.
  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Delete Photo walk friends' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete starter pack' }).click();
  await expect(library(page).locator('[data-library-list="Photo walk friends"]')).toHaveCount(0);
  await expect.poll(() => state.myPacks.length).toBe(0);
  await expect.poll(() => state.myLists.some((l) => l.name === 'Photo walk friends')).toBe(false);
});

test("a list of mine: rename it, change its description, remove an account", async ({ page }) => {
  const state = await openApp(page);
  await openLibrary(page, 'Lists');
  await library(page).getByText('Photographers I love').click();
  await library(page).getByRole('button', { name: 'Edit name and description' }).click();
  await library(page).getByRole('textbox', { name: 'List name' }).fill('Great photographers');
  await library(page).getByRole('textbox', { name: 'Description' }).fill('The best of them');
  await library(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(library(page).locator('[data-list-details]')).toContainText('Great photographers');
  await expect(library(page).locator('[data-list-details]')).toContainText('The best of them');
  await expect.poll(() => wrote(state, 'com.atproto.repo.putRecord').length).toBeGreaterThan(0);
  const put = wrote(state, 'com.atproto.repo.putRecord').find((w) => w.body.collection === 'app.bsky.graph.list');
  expect(put?.body.record).toMatchObject({ name: 'Great photographers', description: 'The best of them' });

  await library(page).getByRole('button', { name: 'Remove @bob.mock.test' }).click();
  await expect(library(page).locator('[data-member-row]')).toHaveCount(0);
  await expect.poll(() => wrote(state, 'com.atproto.repo.deleteRecord').length).toBeGreaterThan(0);
  expect(wrote(state, 'com.atproto.repo.deleteRecord').find((w) => w.body.collection === 'app.bsky.graph.listitem')?.body.rkey).toBe('friends-bob');

  // Someone else's list can't be edited.
  await library(page).getByRole('button', { name: 'Back' }).click();
  await library(page).getByText('Science communicators').click();
  await expect(library(page).locator('[data-member-row="bob.mock.test"]')).toBeVisible();
  await expect(library(page).getByRole('button', { name: 'Edit name and description' })).toHaveCount(0);
  await expect(library(page).getByPlaceholder('Add people')).toHaveCount(0);
});

test('a sideways swipe changes tab; manage keeps the content in place with a centred title', async ({ page }) => {
  await openApp(page);
  await openLibrary(page, 'Saved');
  const swipe = async (dx: number) => {
    const area = await library(page).locator('[data-library-scroll]').boundingBox();
    const y = area!.y + 120, x0 = area!.x + area!.width / 2 - dx / 2;
    await page.evaluate(({ x0, y, dx }) => {
      const el = document.elementFromPoint(x0, y)!;
      const t = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(x0)], changedTouches: [t(x0)] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t(x0 + dx)] }));
    }, { x0, y, dx });
  };
  await swipe(-150);
  await expect(tab(page, 'Likes')).toHaveAttribute('aria-selected', 'true');
  await swipe(-150);
  await expect(tab(page, 'Lists')).toHaveAttribute('aria-selected', 'true');
  await swipe(150);
  await swipe(150);
  await expect(tab(page, 'Saved')).toHaveAttribute('aria-selected', 'true');

  await page.waitForTimeout(400);
  const before = await tiles(page).first().boundingBox();
  await library(page).getByRole('button', { name: 'Manage' }).click();
  const after = await tiles(page).first().boundingBox();
  expect(Math.abs(after!.y - before!.y)).toBeLessThan(1);
  await expect(library(page).getByRole('radiogroup', { name: 'Show' })).toHaveCount(0);
  const title = await library(page).locator('[data-library-manage-title]').boundingBox();
  const sheet = await library(page).boundingBox();
  expect(Math.abs(title!.x + title!.width / 2 - (sheet!.x + sheet!.width / 2))).toBeLessThan(1.5);
});

test('History scrolls inside its rounded box', async ({ page }) => {
  await mockBluesky(page, { library: true });
  await page.addInitScript(() => {
    const entries = Array.from({ length: 40 }, (_, i) => ({ uri: `at://did:plc:x/app.bsky.feed.post/h${i}`, seenAt: Date.now() - i * 60000, authorName: `Person ${i}`, authorHandle: `p${i}.test`, text: `Post number ${i}` }));
    localStorage.setItem('skyreels_view_history', JSON.stringify(entries));
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openLibrary(page, 'History');
  const scroller = library(page).locator('[data-library-scroll]');
  expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight + 200)).toBe(true);
  expect(await scroller.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('12px');
  await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(library(page).getByText('Post number 39').last()).toBeInViewport(); // .last(): the row's line, not its paper thumbnail
});

test('history: the posts seen on this device, newest first; can be cleared and switched off', async ({ page }) => {
  await openApp(page);
  await page.waitForTimeout(2000); // the first post stays on screen long enough to count
  await openLibrary(page, 'History');
  const rows = library(page).locator('[data-history-row]');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-history-row', /portrait$/);
  await expect(rows.first()).toContainText('Seen at');
  await expect(library(page).getByText('Today')).toBeVisible();

  await library(page).getByRole('button', { name: 'Manage' }).click();
  await library(page).getByRole('button', { name: 'Clear all history' }).click();
  await page.getByRole('alertdialog', { name: 'Clear all history?' }).getByRole('button', { name: 'Clear history' }).click();
  await expect(rows).toHaveCount(0);

  await library(page).getByRole('button', { name: 'Keep history' }).click();
  await expect(library(page).getByText('History is off')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('skyreels_history_off:' + localStorage.getItem('SKYREELS_ACTIVE_DID')))).toBe('1');
});

test('a tile opens its post; back returns to the Library on the same tab', async ({ page }) => {
  await openApp(page);
  await openLibrary(page, 'Saved');
  await tab(page, 'Likes').click();
  await tiles(page).first().click();
  await expect(library(page)).toHaveCount(0);
  // The post viewer on the Profile page shows it.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('div')].some((d) => d.textContent === 'A gallery with three images.'
    && (() => { const r = d.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()))).toBe(true);
  expect(await page.locator('div.snap-x.snap-mandatory').first().evaluate((el) => el.scrollLeft / el.clientWidth)).toBe(3);
  await page.evaluate(() => history.back());
  await expect(library(page)).toBeInViewport();
  await expect(tab(page, 'Likes')).toHaveAttribute('aria-selected', 'true');
});

test('a post opened from the Library still opens the side menu with a sideways swipe', async ({ page }) => {
  await openApp(page);
  await openLibrary(page, 'Saved');
  await tiles(page).first().click(); // the portrait (one photo: a multi-photo gallery keeps the swipe for its photos)
  await expect(library(page)).toHaveCount(0);
  await page.waitForTimeout(600);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 450 }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 60 + 24 * i, y: 450 }] });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('button', { name: 'Close menu' }).first()).toBeVisible();
});

// Text notices (owner 2026-12-13, design "N2", docs/history/design/toasts/options-1.png): a small glass pill at the
// top right under the top buttons; it fades in, then rises a little while fading out, and is gone.
test('a text notice shows at the top right under the top buttons, then rises and fades away', async ({ page }) => {
  await openApp(page, {});
  // Every phase the notice goes through, recorded by the page itself: the short "out" can't be missed by polling.
  await page.evaluate(() => {
    const phases: string[] = [];
    (window as any).noticePhases = phases;
    new MutationObserver((records) => {
      for (const r of records) {
        const els = r.type === 'attributes' ? [r.target] : [...r.addedNodes];
        for (const el of els) if (el instanceof HTMLElement && el.dataset.notice && phases[phases.length - 1] !== el.dataset.notice) phases.push(el.dataset.notice);
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-notice'] });
  });
  await page.getByRole('button', { name: 'More options' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const notice = page.locator('[data-notices] [role="status"]').filter({ hasText: 'Saved to your library' });
  await expect(notice).toHaveAttribute('data-notice', 'on');
  const box = (await notice.boundingBox())!;
  const bell = (await page.getByRole('button', { name: 'Open notifications' }).first().boundingBox())!;
  expect(box.y).toBeGreaterThan(bell.y + bell.height); // under the top buttons
  expect(box.x + box.width).toBeGreaterThan(page.viewportSize()!.width - 20); // at the right edge
  expect(box.height).toBeLessThanOrEqual(26);
  expect(await notice.locator('svg').count()).toBe(1); // with its icon
  await expect(notice).toHaveCount(0, { timeout: 6000 });
  // It came in, stayed, then left (rising and fading) before being removed.
  expect(await page.evaluate(() => (window as any).noticePhases)).toEqual(['in', 'on', 'out']);
});

// Owner 2026-12-18: text posts look like the profile grid's paper cards everywhere.
test('a text post is the profile grid\'s paper card in Likes and in History', async ({ page }) => {
  await mockBluesky(page, { library: true });
  await page.addInitScript(() => {
    localStorage.setItem('skyreels_view_history', JSON.stringify([{ uri: 'at://did:plc:x/app.bsky.feed.post/h1', seenAt: Date.now(), authorName: 'Bob Mock', authorHandle: 'bob.mock.test', text: 'Only words here' }]));
  });
  await page.route(/app\.bsky\.feed\.getActorLikes/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const feed = [{ post: { ...mockPost('words', BOB, 'Just words, no picture'), viewer: { like: 'at://did:plc:testuser1/app.bsky.feed.like/l1' } } }];
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { feed } });
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await openLibrary(page, 'Likes');
  const paper = tiles(page).first().locator('[data-text-tile]');
  await expect(paper).toContainText('Just words, no picture');
  expect(await paper.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('rgb(251, 248, 241)');
  await tab(page, 'History').click();
  const row = library(page).locator('[data-history-row="at://did:plc:x/app.bsky.feed.post/h1"]');
  await expect(row.locator('[data-text-tile]')).toContainText('Only words here');
});
