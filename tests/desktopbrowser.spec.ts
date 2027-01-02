import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// Big screens (docs/specs/desktop.md, "Round of the ten ideas"): two columns at once, and what the app does with the browser
// around it: addresses, the tab's title, system notices, Ctrl + K, photos dropped or pasted.

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const reply = (body: unknown) => ({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(body) });
const photo = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/portrait.svg', fullsize: 'https://img.mock.test/portrait.svg', alt: 'Hills', aspectRatio: { width: 1080, height: 1350 } }] };
const linked = mockPost('linked', BOB, 'Opened by its address.', photo);
const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const column = (page: Page, id: string) => page.locator(`[data-side-panel="${id}"]`).filter({ visible: true });
const openApp = async (page: Page, to = '/') => {
  const mock = await mockBluesky(page, { trueShapes: true });
  await page.route(/app\.bsky\.feed\.getPosts\b/, (r) => (r.request().url().includes('linked') ? r.fulfill(reply({ posts: [linked] })) : r.fallback()));
  await page.goto(to);
  await expect(page.locator('[data-sidebar]')).toBeVisible();
  await page.waitForTimeout(1200);
  return mock;
};

test.describe('a wide screen', () => {
  test.use({ viewport: { width: 1800, height: 1000 } });

  test('two columns at once: the comments beside the post; a third takes the least used one\'s place', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('c');
    await row(page, 'notifications').click();
    await page.waitForTimeout(500);
    const box = async (id: string) => (await column(page, id).boundingBox())!;
    const c = await box('comments'), n = await box('notifications');
    expect(c.x + c.width + 12).toBeCloseTo(n.x, 0);
    expect(n.x + n.width).toBeCloseTo(1788, 0);
    const post = (await page.locator('[data-post-card]').filter({ visible: true }).first().boundingBox())!;
    expect(post.x + post.width).toBeLessThan(c.x);
    await row(page, 'Saved').click();
    await expect(column(page, 'comments')).toHaveCount(0);
    await page.waitForTimeout(400);
    expect((await box('library')).x).toBeLessThan((await box('notifications')).x);
    // Escape: the last one opened first, the other goes on.
    await page.keyboard.press('Escape');
    await expect(column(page, 'library')).toHaveCount(0);
    await expect(column(page, 'notifications')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(column(page, 'notifications')).toHaveCount(0);
  });

  test('each of two columns has its own edge to drag, and is kept', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('c');
    await row(page, 'notifications').click();
    await page.waitForTimeout(500);
    const width = async (id: string) => Math.round((await column(page, id).boundingBox())!.width);
    const drag = async (name: string, dx: number) => {
      const h = (await page.getByRole('separator', { name, exact: true }).boundingBox())!;
      await page.mouse.move(h.x + 6, h.y + h.height / 2);
      await page.mouse.down();
      await page.mouse.move(h.x + 6 + dx, h.y + h.height / 2, { steps: 5 });
      await page.waitForTimeout(100);
      await page.mouse.up();
      await page.waitForTimeout(300);
    };
    await drag('Resize the second panel', -60);
    expect([await width('comments'), await width('notifications')]).toEqual([460, 400]);
    await drag('Resize the panel', 30);
    expect([await width('comments'), await width('notifications')]).toEqual([460, 370]);
    const c = (await column(page, 'comments').boundingBox())!, n = (await column(page, 'notifications').boundingBox())!;
    expect(c.x + c.width + 12).toBeCloseTo(n.x, 0);
    // A narrower window keeps the last one, at the far right.
    await page.setViewportSize({ width: 1240, height: 900 });
    await expect(column(page, 'comments')).toHaveCount(0);
    await page.waitForTimeout(400);
    const last = (await column(page, 'notifications').boundingBox())!;
    expect(last.x + last.width).toBeCloseTo(1228, 0);
  });
});

const address = (page: Page) => page.evaluate(() => location.pathname + location.hash);

test('a profile and a post have their own address and tab title; back returns to the plain one', async ({ page }) => {
  await openApp(page);
  expect(await address(page)).toBe('/');
  await expect(page).toHaveTitle('(1) SkyReels');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon-unread.svg');
  await row(page, 'profile').click();
  await expect.poll(() => address(page)).toBe('/profile/alice.mock.test');
  await page.locator('[data-profile-tile]').first().click();
  await expect.poll(() => address(page)).toMatch(/^\/profile\/[^/]+\/post\/.+/);
  await expect(page).toHaveTitle(/· SkyReels$/);
  await page.goBack();
  await expect.poll(() => address(page)).toBe('/profile/alice.mock.test');
  await page.goBack();
  await expect.poll(() => address(page)).toBe('/');
  await expect(row(page, 'home')).toHaveAttribute('aria-current', 'page');
});

test('an address opens what it says: a post at the start, a profile written in the bar', async ({ page }) => {
  await openApp(page, '/#/profile/bob.mock.test/post/linked');
  await expect(page.getByText('Opened by its address.').filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveTitle('(1) Bob Mock · SkyReels');
  expect(await address(page)).toBe('/profile/bob.mock.test/post/linked');
  await page.evaluate(() => { location.hash = '#/profile/bob.mock.test'; });
  await expect(page.locator('[data-profile-tile]').first()).toBeVisible();
  await expect.poll(() => address(page)).toBe('/profile/bob.mock.test');
});

test.describe('a phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });
  test('opens a post by its address too, and shows its address, with a plain title', async ({ page }) => {
    await mockBluesky(page, { trueShapes: true });
    await page.route(/app\.bsky\.feed\.getPosts\b/, (r) => r.fulfill(reply({ posts: [linked] })));
    await page.goto('/#/profile/bob.mock.test/post/linked');
    await expect(page.getByText('Opened by its address.').filter({ visible: true }).first()).toBeVisible();
    await expect.poll(() => address(page)).toBe('/profile/bob.mock.test/post/linked');
    await expect(page).toHaveTitle('SkyReels');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  });
});

test('a tablet installs the app that turns; a phone the upright one', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-tablet.webmanifest');
  const [phone, tablet] = await page.evaluate(() => Promise.all(['/manifest.webmanifest', '/manifest-tablet.webmanifest'].map((u) => fetch(u).then((r) => r.json()))));
  expect(phone.orientation).toBe('portrait');
  expect(tablet).toEqual({ ...phone, orientation: 'any' });
});

test('system notices: off until its switch; then what arrives while the app is behind, once', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any;
    w.shown = [];
    w.Notification = class { static permission = 'default'; static async requestPermission() { this.permission = 'granted'; return 'granted'; } onclick = null; close() {} constructor(title: string, o: { body?: string }) { w.shown.push([title, o.body]); w.last = this; } };
    document.hasFocus = () => !w.behind;
  });
  await openApp(page);
  let count = 1;
  const later = new Date(Date.parse('2026-01-15T12:00:00Z') + 60_000).toISOString();
  await page.route(/notification\.getUnreadCount/, (r) => r.fulfill(reply({ count })));
  await page.route(/notification\.listNotifications/, (r) => r.fulfill(reply({ notifications: [
    { uri: linked.uri, cid: linked.cid, author: BOB, reason: 'mention', record: linked.record, isRead: false, indexedAt: later, labels: [] },
    { uri: `at://${BOB.did}/app.bsky.graph.follow/old`, cid: linked.cid, author: BOB, reason: 'follow', record: { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: '2026-01-14T12:00:00Z' }, isRead: false, indexedAt: '2026-01-14T12:00:00Z', labels: [] },
  ] })));
  await page.evaluate(() => { (window as any).behind = true; });
  // The next time the app asks how many are unread (each minute; the test's clock stands still).
  const arrive = async (n: number) => {
    count = n;
    await page.clock.setFixedTime(new Date(Date.parse('2026-01-15T12:00:00Z') + n * 60_000));
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  };
  await arrive(2);
  await expect(page).toHaveTitle('(2) SkyReels');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as any).shown)).toEqual([]);
  await row(page, 'settings').click();
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Notifications/ }).click();
  await page.getByRole('button', { name: /^System Notices/ }).click();
  await arrive(3);
  await expect(page).toHaveTitle('(3) SkyReels');
  await expect.poll(() => page.evaluate(() => (window as any).shown)).toEqual([['Bob Mock mentioned you', 'Opened by its address.']]);
  await arrive(4);
  await expect(page).toHaveTitle('(4) SkyReels');
  await page.waitForTimeout(400);
  expect((await page.evaluate(() => (window as any).shown)).length).toBe(1);
  // A click opens it (the mock's thread is always the same post).
  await page.evaluate(() => (window as any).last.onclick());
  await expect.poll(() => address(page)).toMatch(/\/post\//);
});

const go = (page: Page) => page.locator('[data-go-anywhere]');

test('Ctrl + K goes anywhere by writing: a section, a person, the search, a pasted link', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('Control+k');
  await expect(go(page).getByRole('combobox')).toBeFocused();
  // At its tallest (680 px, its list scrolls) in the middle of the window; with less found, as tall as that, from the same top.
  const box = (await go(page).boundingBox())!;
  expect(box.height).toBe(680);
  expect(Math.abs(box.x + box.width / 2 - 720)).toBeLessThan(1);
  expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThan(1);
  await page.keyboard.type('tre');
  await expect.poll(async () => (await go(page).boundingBox())!.height).toBeLessThan(400);
  await expect.poll(() => go(page).getByRole('listbox').evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
  expect((await go(page).boundingBox())!.y).toBe(box.y);
  await expect(go(page).getByRole('option').last()).toBeInViewport({ ratio: 1 });
  await expect(go(page).locator('[aria-selected="true"]')).toHaveAttribute('data-go', 'trends');
  await page.keyboard.press('Enter');
  await expect(go(page)).toHaveCount(0);
  await expect(row(page, 'trends')).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  await expect(go(page)).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('bob');
  await go(page).getByRole('option', { name: /Bob Mock/ }).click();
  await expect.poll(() => address(page)).toBe('/profile/bob.mock.test');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('https://bsky.app/profile/bob.mock.test/post/linked');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Opened by its address.').filter({ visible: true }).first()).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('glaciers');
  await page.keyboard.press('ArrowUp'); // the last row: the search
  await page.keyboard.press('Enter');
  await expect(page.getByPlaceholder(/Search/).filter({ visible: true }).first()).toHaveValue('glaciers');
  // Not over a drawer that darkens the page.
  await row(page, 'home').click();
  await expect(page.locator('[data-post-stage] [data-active]').filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.keyboard.press('s');
  await expect(page.locator('[data-share-drawer], [role="dialog"]').filter({ visible: true }).first()).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(300);
  await expect(go(page)).toHaveCount(0);
});

/** A picture dragged over (and dropped on), or pasted in, an element. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const give = (page: Page, selector: string, type: 'dragover' | 'drop' | 'paste', mime = 'image/png') => page.locator(selector).filter({ visible: true }).first().evaluate((el, [type, mime, data]) => {
  const files = new DataTransfer();
  files.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'a.png', { type: mime }));
  const e = type === 'paste' ? new ClipboardEvent('paste', { clipboardData: files, bubbles: true, cancelable: true }) : new DragEvent(type, { dataTransfer: files, bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e.defaultPrevented;
}, [type, mime, PNG]);

test('photos are dropped or pasted where they can be added: the composer and the comments, nowhere else', async ({ page }) => {
  await openApp(page);
  // Over a post: nothing, and the browser doesn't leave the app to show the file.
  expect(await give(page, '[data-post-card]', 'drop')).toBe(true);
  await expect(page.locator('[data-composer]')).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(column(page, 'comments')).toBeVisible();
  await give(page, '[data-side-panel="comments"]', 'dragover');
  await expect(page.locator('[data-drop-here]')).toBeVisible();
  await give(page, '[data-side-panel="comments"]', 'drop');
  await expect(page.locator('[data-drop-here]')).toHaveCount(0);
  await expect(column(page, 'comments').locator('img[src^="blob:"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('n');
  await expect(page.locator('[data-composer]')).toBeVisible();
  await give(page, '[data-composer]', 'drop');
  await expect(page.locator('[data-composer-text]')).toBeVisible();
  await expect(page.locator('[data-composer] img[src^="blob:"]')).toHaveCount(1);
  await give(page, '[data-composer-text]', 'paste');
  await expect(page.locator('[data-composer] img[src^="blob:"]')).toHaveCount(2);
  await give(page, '[data-composer-text]', 'paste', 'text/csv');
  await expect(page.getByText('Only photos and videos can be added')).toBeVisible();
});
