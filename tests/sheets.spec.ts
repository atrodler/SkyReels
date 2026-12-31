import { test, expect, type Locator, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Big screens (docs/specs/desktop.md, *Drawers*): every drawer that isn't a column is in the middle of the window, without
// the line at its top; Discover's Feeds as a column keeps its bands against the header.

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

const row = (page: Page, id: string) => page.locator(`[data-side-row="${id}"]`);
const post = (page: Page) => page.locator('[data-active]').filter({ visible: true }).first();
const openApp = async (page: Page) => {
  await mockBluesky(page, { trueShapes: true });
  await page.goto('/');
  await expect(post(page).getByText('A portrait photo with a caption')).toBeVisible();
  await page.waitForTimeout(1200);
};
/** Drawers as tall as what they hold (the others are lists that scroll). */
const FITS = ['post-menu', 'share', 'profile-card', 'accounts', 'my-feeds', 'identity', 'profile-menu', 'edit-profile', 'feed-details', 'report'];
/** The room above the first thing and under the last one of a drawer (what is as wide as the drawer doesn't count). */
const margins = (sheet: Locator) => sheet.evaluate((el) => {
  const box = el.getBoundingClientRect();
  let top = Infinity, bottom = -Infinity;
  for (const e of el.querySelectorAll<HTMLElement>('*')) {
    let r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    if (!r.width || !r.height || r.width > box.width - 6 || s.visibility === 'hidden' || !e.checkVisibility({ opacityProperty: true })) continue;
    const text = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim());
    const boxed = /^(IMG|svg|INPUT|TEXTAREA)$/.test(e.tagName) || !/, 0\)$/.test(s.backgroundColor) || (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderBottomWidth) > 0);
    if (!boxed && text) { const line = document.createRange(); line.selectNode(text); r = line.getBoundingClientRect(); }
    if ((!boxed && !text) || e.closest('[inert]')) continue;
    top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
  }
  return { top: Math.round(top - box.top), bottom: Math.round(box.bottom - bottom) };
});
/** The drawer on top is in the middle of the window, whole, with no line; then Escape closes it. */
const isCentred = async (page: Page, name: string, close = true) => {
  const sheet = page.locator('.sheet-place:not([data-side-panel]) .sheet').last();
  await expect(sheet, name).toBeVisible();
  const { width, height } = page.viewportSize()!;
  const wide = name === 'settings' ? 940 : 448; // its categories and what they hold, side by side (owner 2026-12-31)
  await expect.poll(async () => { const b = (await sheet.boundingBox())!; return Math.max(Math.abs(b.x + b.width / 2 - width / 2), Math.abs(b.y + b.height / 2 - height / 2), Math.abs(b.width - wide)); }, name).toBeLessThan(0.6);
  const b = (await sheet.boundingBox())!;
  expect(b.width, name).toBeCloseTo(wide, 0);
  expect(b.y, name).toBeGreaterThan(15);
  await expect(sheet.locator('.sheet-grip').filter({ visible: true }), name).toHaveCount(0);
  expect(await sheet.evaluate((el) => getComputedStyle(el).borderBottomLeftRadius), name).toBe('28px');
  // One as tall as what it holds has the same room above and below it (owner 2026-12-28).
  if (FITS.includes(name)) { const room = await margins(sheet); expect(Math.abs(room.top - room.bottom), `${name}: ${JSON.stringify(room)}`).toBeLessThanOrEqual(3); }
  if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); }
  // The same see-through dark in all of them (the composer has its own), over one veil that blurs the whole window.
  const look = await sheet.evaluate((el) => {
    const veil = el.closest('.sheet-place')!.querySelector<HTMLElement>(':scope > .absolute.inset-0')!, s = getComputedStyle(el), v = getComputedStyle(veil);
    const over: string[] = [];
    for (let x = 4; x < innerWidth; x += 40) for (let y = 4; y < innerHeight; y += 40) {
      const at = document.elementFromPoint(x, y);
      if (at && at !== veil && !el.contains(at)) over.push(`${x},${y} ${at.outerHTML.slice(0, 80)}`);
    }
    return { composer: el.hasAttribute('data-composer'), sheet: `${s.backgroundColor} ${s.borderTopColor}`, veil: v.backdropFilter, dark: v.backgroundColor, over };
  });
  expect(look.over, name).toEqual([]);
  expect(look.veil, name).toContain('blur(20px)');
  if (!look.composer) expect([look.sheet, look.dark], name).toEqual(['rgba(10, 10, 10, 0.7) rgba(255, 255, 255, 0.1)', 'rgba(0, 0, 0, 0.6)']);
  if (!close) return;
  const sheets = page.locator('.sheet-place:not([data-side-panel]) .sheet'), open = await sheets.count();
  await page.keyboard.press('Escape');
  await expect(sheets, name).toHaveCount(open - 1);
};

test('drawers of a post, the menu and the composer are in the middle of the window, without a line', async ({ page }) => {
  await openApp(page);
  for (const [key, name] of [['.', 'post-menu'], ['s', 'share'], ['u', 'profile-card'], ['a', 'accounts'], ['y', 'my-feeds'], ['n', 'composer-start']]) {
    await page.keyboard.press(key);
    await isCentred(page, name);
    await page.waitForTimeout(300);
  }
  // Nothing of the card hangs under it.
  await page.keyboard.press('u');
  await expect(page.locator('[data-user-card]').first()).toBeVisible();
  await expect(page.locator('[data-card-underlay]')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  for (const [id, name] of [['Saved', 'library'], ['settings', 'settings']]) {
    await (id === 'settings' ? page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }) : row(page, id)).click();
    // Where these were last used: a column to start with.
    const asColumn = page.locator('[data-side-panel] [data-side-mode="side"], [data-side-panel][data-library] [data-side-mode]').first();
    await page.waitForTimeout(500);
    if (await asColumn.count()) await asColumn.click();
    await isCentred(page, name);
    await page.waitForTimeout(300);
  }
});

test('the drawers opened from the composer or the comments are there too, also when these are a column', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('n');
  await page.locator('[data-composer]').getByText('Skip to composer').click();
  await isCentred(page, 'composer', false);
  const composer = page.locator('[data-composer]');
  for (const column of [false, true]) {
    if (column) await composer.locator('[data-side-mode]').click();
    for (const name of ['Emoji', 'GIF']) {
      await composer.getByRole('button', { name, exact: true }).click();
      // The new one, not the composer (which is one too while it isn't a column).
      await expect(page.locator(name === 'GIF' ? '.sheet[aria-label="Choose a GIF"]' : '.sheet[data-emoji-drawer]')).toBeVisible();
      await isCentred(page, `${name}-${column ? 'column' : 'drawer'}`);
      await expect(composer).toBeVisible();
    }
  }
  await composer.locator('[data-composer-text]').fill('Hi');
  await composer.getByRole('button', { name: 'Emoji' }).click();
  await page.locator('[data-emoji-grid] button').first().click();
  await expect(composer.locator('[data-composer-text]')).not.toHaveValue('Hi');
});

test('so are the ones of the pages: a profile, Messages, Discover, a report', async ({ page }) => {
  await openApp(page);
  const open = async (name: string, go: () => Promise<void>) => { await go(); await isCentred(page, name); await page.waitForTimeout(300); };
  await row(page, 'profile').click();
  await page.waitForTimeout(500);
  await open('identity', () => page.locator('[data-profile-name-row]').filter({ visible: true }).click());
  await open('followers', () => page.locator('[data-profile-stat="followers"]').filter({ visible: true }).click());
  await open('profile-menu', () => page.getByRole('button', { name: 'Profile options' }).click());
  await open('edit-profile', () => page.getByRole('button', { name: 'Edit profile' }).click());
  await row(page, 'messages').click();
  await open('new-message', () => page.getByRole('button', { name: 'New message' }).click());
  await row(page, 'explore').click();
  await open('explore-topics', () => page.locator('[role="tablist"][aria-label="Explore topics"] button').last().click());
  await row(page, 'feeds').click();
  await open('feed-details', () => page.getByRole('button', { name: /details|info/i }).filter({ visible: true }).first().click());
  await row(page, 'home').click();
  await page.waitForTimeout(500);
  await open('report', async () => { await page.keyboard.press('.'); await page.getByRole('dialog', { name: 'Post options' }).getByText('Report post').click(); await page.waitForTimeout(700); });
});

test('the emoji drawer: its header and names are glass, and the names touch the header while scrolling', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('n');
  await page.locator('[data-composer]').getByText('Skip to composer').click();
  await page.locator('[data-composer]').getByRole('button', { name: 'Emoji', exact: true }).click();
  const drawer = page.locator('[data-emoji-drawer]');
  await expect(drawer).toBeVisible();
  await page.waitForTimeout(700);
  await page.mouse.move(720, 500);
  const state = () => drawer.evaluate((el) => {
    const header = el.querySelector('[data-emoji-header]')!, end = header.getBoundingClientRect().bottom;
    const names = [...el.querySelectorAll('[data-emoji-category] h3')];
    return { gap: Math.min(...names.map((n) => Math.abs(n.getBoundingClientRect().top - end))), glass: [header, names[0]].every((n) => getComputedStyle(n).backdropFilter.includes('blur') && /, 0\.\d+\)$/.test(getComputedStyle(n).backgroundColor)) };
  });
  for (const by of [0, 300, 150]) {
    await page.mouse.wheel(0, by);
    await page.waitForTimeout(250);
    const { gap, glass } = await state();
    expect(gap).toBeLessThanOrEqual(1.5);
    expect(glass).toBe(true);
  }
});

test('Settings: what scrolls ends round, with a margin', async ({ page }) => {
  await openApp(page);
  await page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(600);
  const [left, bottom, radius] = await page.getByRole('dialog', { name: 'Settings' }).evaluate((el) => {
    const list = el.querySelector('.overflow-y-auto')!, a = el.getBoundingClientRect(), b = list.getBoundingClientRect();
    return [b.left - a.left, a.bottom - b.bottom, parseFloat(getComputedStyle(list).borderBottomLeftRadius)];
  });
  expect(left).toBeCloseTo(13, 0);
  expect(bottom).toBeCloseTo(13, 0);
  expect(radius).toBe(18);
});

test('the menu: the line of a group goes on after its name, to the same margin, at the middle of the name', async ({ page }) => {
  await openApp(page);
  const lines = page.locator('[data-sidebar] [data-group-line]');
  await expect(lines).toHaveCount(3);
  for (const line of await lines.all()) {
    const [start, end, off] = await line.evaluate((el) => {
      const menu = el.closest('[data-sidebar]')!.getBoundingClientRect(), r = el.getBoundingClientRect(), name = el.previousElementSibling!.getBoundingClientRect(), before = el.parentElement!.firstElementChild!.getBoundingClientRect();
      return [before.left - menu.left, menu.right - r.right, Math.max(Math.abs(r.top + r.height / 2 - (name.top + name.height / 2)), Math.abs(r.top - before.top))];
    });
    expect(end).toBeCloseTo(start, 0);
    expect(off).toBeLessThanOrEqual(1);
  }
});

test('Feeds as a column: the header says small which part is on screen, inside the column', async ({ page }) => {
  await openApp(page);
  await row(page, 'feeds').hover();
  await page.locator('[data-side-move="feeds"]').click();
  const column = page.locator('[data-side-panel="discover"]');
  await expect(column.locator('[data-section-title]')).toHaveCount(2);
  await page.waitForTimeout(900);
  await page.addStyleTag({ content: '[data-section-title] + div { padding-bottom: 900px !important; }' });
  await page.waitForTimeout(500); // That room comes in 300 ms.
  await column.hover();
  await page.mouse.wheel(0, 300);
  const name = column.locator('[data-feeds-name="featured"]');
  await expect(name).toHaveCSS('opacity', '1');
  const c = (await column.boundingBox())!, n = (await name.boundingBox())!;
  expect(n.x).toBeGreaterThanOrEqual(c.x);
  expect(n.x + n.width).toBeLessThanOrEqual(c.x + c.width + 1);
});
