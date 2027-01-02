import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// Text-only posts in the full post view (owner 2026-12-15, docs/specs/feed.md "Text-only posts"): three styles
// chosen in Settings, each with its own font and background (Sans: Inter on the author's profile glow; Serif:
// Newsreader with a big quote mark on graphite; Mono: JetBrains Mono on graphite), and the alignment. The words
// are as big as fit (a 300-character post still fits, a short one grows) and are not repeated under the author.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

const LONG = 'Spent the whole morning hunting a bug that turned out to be a single missing comma in a config file nobody had touched in two years. Programming is humbling, and so is explaining to the team why the fix is one character long. Anyway: coffee, a short walk, and then back to the next mystery. Wish me luck.';
const SHORT = 'gm everyone';
const FEED = [mockPost('long', BOB, LONG), mockPost('short', ALICE, SHORT, undefined, 60)].map((post) => ({ post }));

const open = async (page: Page, device: Record<string, unknown> = {}) => {
  const mock = await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: FEED })));
  await page.addInitScript((d) => {
    localStorage.setItem('skyreels_hide_text_only', '0');
    if (Object.keys(d).length && !localStorage.getItem('skyreels_device_settings') && !localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID'))) localStorage.setItem('skyreels_device_settings', JSON.stringify(d));
  }, device);
  await page.goto('/');
  await expect(page.locator('[data-active] [data-text-post]')).toBeVisible();
  await page.waitForLoadState('networkidle');
  return mock.state;
};

const card = (page: Page) => page.locator('[data-active] [data-text-post]');
const words = (page: Page) => card(page).locator('p[data-text-size]');
/** The words fit their box (nothing cut), use the whole width (owner 2026-12-15) but never pass under the actions
 *  column, and stay above the author line. */
const fitsItsSpace = async (page: Page) => {
  const p = await words(page).boundingBox();
  const box = await words(page).locator('..').boundingBox();
  const like = await page.locator('[data-active]').getByRole('button', { name: 'More options' }).first().boundingBox();
  const vw = page.viewportSize()!.width;
  const avatar = await page.locator('[data-active] img[alt="User"]').boundingBox();
  expect(p!.y + p!.height).toBeLessThanOrEqual(box!.y + box!.height + 1);
  // The whole width: 18 px from each side, past the actions column's left edge.
  expect(box!.x + box!.width).toBeGreaterThan(like!.x);
  expect(Math.abs(vw - (box!.x + box!.width) - 18)).toBeLessThanOrEqual(1);
  expect(p!.y + p!.height).toBeLessThanOrEqual(avatar!.y);
  // No line under the buttons: every bit of text left of the column where it is.
  const clash = await page.evaluate(() => {
    const post = document.querySelector('[data-active]')!;
    const more = post.querySelector('[aria-label="More options"]')!.getBoundingClientRect();
    const share = post.querySelector('[aria-label="Share"]')!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(post.querySelector('[data-text-post] p')!);
    return [...range.getClientRects()].filter((r) => r.width > 0 && r.right > more.left && r.bottom > more.top && r.top < share.bottom).length;
  });
  expect(clash).toBe(0);
};

test('a text post: Sans by default, its words as big as fit, not repeated under the author', async ({ page }) => {
  await open(page);
  await expect(card(page)).toHaveAttribute('data-text-post', 'sans');
  // The grain: a drawing (a picture, stretched, looked coarse), with nothing blended or filtered.
  expect(await card(page).locator('[data-text-grain]').evaluate((el) => { const s = getComputedStyle(el); return [/svg/.test(s.backgroundImage), s.filter, s.mixBlendMode]; })).toEqual([true, 'none', 'normal']);
  await expect(card(page)).toHaveAttribute('data-text-align', 'left');
  await expect(words(page)).toHaveCSS('font-family', /Inter/);
  await expect(words(page)).toContainText('Wish me luck.');
  await fitsItsSpace(page);
  const longSize = Number(await words(page).getAttribute('data-text-size'));
  expect(longSize).toBeGreaterThanOrEqual(14);
  // Once on screen, not twice.
  await expect(page.locator('[data-active]').getByText('Wish me luck.')).toHaveCount(1);
  // No profile glow any more (owner 2026-12-15): Graphite by default, white words.
  await expect(card(page).locator('[data-profile-glow]')).toHaveCount(0);
  await expect(card(page)).toHaveAttribute('data-text-background', 'graphite');
  await expect(words(page)).toHaveCSS('color', 'rgb(244, 245, 247)');

  // A short post grows (a long, slow drag up to the next post).
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: y === undefined ? [] : [{ x: 150, y }] });
  await touch('touchStart', 650);
  for (let i = 1; i <= 8; i++) { await page.waitForTimeout(25); await touch('touchMove', 650 - 50 * i); }
  await page.waitForTimeout(150);
  await touch('touchEnd');
  await expect(page.locator('[data-active] [data-text-post] p')).toContainText(SHORT);
  const shortSize = Number(await words(page).getAttribute('data-text-size'));
  expect(shortSize).toBeGreaterThan(longSize);
  expect(shortSize).toBe(46); // Sans' largest
});

test('Serif and Mono: their font, graphite, the quote mark only in Serif; the alignment applies', async ({ page }) => {
  await open(page, { textStyle: 'serif', textAlign: 'justify' });
  await expect(card(page)).toHaveAttribute('data-text-post', 'serif');
  await expect(words(page)).toHaveCSS('font-family', /Newsreader/);
  await expect(words(page)).toHaveCSS('text-align', 'justify');
  await expect(card(page).locator('[data-text-quote]')).toHaveText('“');
  await expect(card(page).locator('[data-text-grain]')).toHaveCount(1);
  await expect(card(page).locator('[data-profile-glow]')).toHaveCount(0);
  await fitsItsSpace(page);

  await page.evaluate(() => localStorage.setItem('skyreels_device_settings', JSON.stringify({ textStyle: 'mono', textAlign: 'center' })));
  await page.reload();
  await expect(card(page)).toHaveAttribute('data-text-post', 'mono');
  await expect(words(page)).toHaveCSS('font-family', /JetBrains Mono/);
  await expect(words(page)).toHaveCSS('text-align', 'center');
  await expect(card(page).locator('[data-text-quote]')).toHaveCount(0);
  await fitsItsSpace(page);
});

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await page.waitForTimeout(500);
};
const openDisplay = async (page: Page) => {
  await openSettings(page);
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Display/ }).click();
};

test('Settings → Text Posts: every option open; Settings reopens there after a change, until back', async ({ page }) => {
  await open(page);
  await openDisplay(page);
  const settings = page.getByRole('dialog', { name: 'Settings' }), display = page.getByRole('dialog', { name: 'Display' });
  await expect(display.getByRole('button', { name: /^Style/ })).toHaveCount(0);
  await expect(display.getByRole('button', { name: /^Text Posts Style/ })).toContainText('Sans · Inter');
  await display.getByRole('button', { name: /^Text Posts Style/ }).click();
  const text = page.getByRole('dialog', { name: 'Text Posts Style' });
  // Style, size, alignment and line spacing already open; the font is a row of its own (names, owner 2026-12-20).
  await expect(text.getByRole('listbox')).toHaveCount(4);
  for (const name of ['Style', 'Text Size', 'Text Alignment', 'Line Spacing']) await expect(text.getByRole('listbox', { name })).toBeVisible();
  await expect(text.getByRole('button', { name: /^Text Font/ })).toContainText('Inter');
  await text.getByRole('option', { name: 'Serif' }).click();
  await text.getByRole('option', { name: 'Right' }).click();
  await expect(text.getByRole('button', { name: /^Text Font/ })).toContainText('Newsreader');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID')) || '{}'))).toMatchObject({ textStyle: 'serif', textAlign: 'right' });

  // Closed and opened again: still on Text Posts.
  await text.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(text).toBeHidden();
  await expect(card(page)).toHaveAttribute('data-text-post', 'serif');
  await expect(words(page)).toHaveCSS('text-align', 'right');
  await openSettings(page);
  await expect(page.getByRole('dialog', { name: 'Text Posts Style' })).toBeVisible();

  // The font list goes back to Text Posts, then to Display and the main list; after that Settings opens on the main list.
  await text.getByRole('button', { name: /^Text Font/ }).click();
  const fonts = page.getByRole('dialog', { name: 'Text Font' });
  await fonts.getByRole('radio', { name: 'Lora' }).click();
  await fonts.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(fonts).toBeHidden();
  await openSettings(page);
  await expect(fonts).toBeVisible();
  await fonts.getByRole('button', { name: 'Back to Text Posts Style' }).click();
  await expect(text).toBeVisible();
  await text.getByRole('button', { name: 'Back to Display' }).click();
  await display.getByRole('button', { name: 'Back to settings' }).click();
  await expect(settings).toBeVisible();
  await settings.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(settings).toBeHidden();
  await openSettings(page);
  await expect(settings).toBeVisible();
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
});

test('Settings: the font list follows the style (sans, serif or mono fonts) and the size caps the words', async ({ page }) => {
  await open(page);
  await openDisplay(page);
  await page.getByRole('dialog', { name: 'Display' }).getByRole('button', { name: /^Text Posts Style/ }).click();
  const settings = page.getByRole('dialog', { name: 'Text Posts Style' });
  await expect(settings.getByRole('button', { name: /^Text Font/ })).toContainText('Inter');

  // Sans: sans fonts only.
  await settings.getByRole('button', { name: /^Text Font/ }).click();
  const fonts = page.getByRole('dialog', { name: 'Text Font' });
  await expect(fonts.getByRole('radiogroup', { name: 'Sans fonts' })).toBeVisible();
  await expect(fonts.getByRole('radio', { name: 'Inter' })).toHaveAttribute('aria-checked', 'true');
  await expect(fonts.getByRole('radio', { name: 'Lora' })).toHaveCount(0);
  await fonts.getByRole('radio', { name: 'Geist' }).click();
  await expect(fonts.getByRole('radio', { name: 'Geist' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID')) || '{}').textFonts)).toEqual({ sans: 'Geist' });

  // Serif: its own list, its own choice.
  await page.evaluate(() => localStorage.setItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID'), JSON.stringify({ ...JSON.parse(localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID')) || '{}'), textStyle: 'serif', textSize: 'small' })));
  await page.goto('/'); // (a reload would open Settings again)
  await expect(words(page)).toHaveAttribute('data-text-font', 'Newsreader');
  expect(Number(await words(page).getAttribute('data-text-size'))).toBeLessThanOrEqual(20);
  await openDisplay(page);
  await page.getByRole('dialog', { name: 'Display' }).getByRole('button', { name: /^Text Posts Style/ }).click();
  await settings.getByRole('button', { name: /^Text Font/ }).click();
  await expect(fonts.getByRole('radiogroup', { name: 'Serif fonts' })).toBeVisible();
  await expect(fonts.getByRole('radio', { name: 'Geist' })).toHaveCount(0);
  await fonts.getByRole('radio', { name: 'Lora' }).click();
  await page.reload();
  await expect(words(page)).toHaveAttribute('data-text-font', 'Lora');
  await expect(words(page)).toHaveCSS('font-family', /Lora/);
  await expect(card(page).locator('[data-text-quote]')).toHaveCSS('font-family', /Lora/);

  // Back to Sans: Geist was kept for it.
  await page.evaluate(() => localStorage.setItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID'), JSON.stringify({ ...JSON.parse(localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID')) || '{}'), textStyle: 'sans', textSize: 'fill' })));
  await page.reload();
  await expect(words(page)).toHaveAttribute('data-text-font', 'Geist');
});

test('Settings → Text Posts Style → Line Spacing: more or less room between lines', async ({ page }) => {
  await open(page);
  const ratio = () => words(page).evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) / parseFloat(getComputedStyle(el).fontSize));
  const normal = await ratio();
  await openDisplay(page);
  await page.getByRole('dialog', { name: 'Display' }).getByRole('button', { name: /^Text Posts Style/ }).click();
  const text = page.getByRole('dialog', { name: 'Text Posts Style' });
  await text.getByRole('option', { name: 'Loose' }).click();
  await expect.poll(ratio).toBeGreaterThan(normal * 1.3);
  await text.getByRole('option', { name: 'Tight' }).click();
  await expect.poll(ratio).toBeLessThan(normal * 0.95);
  await page.reload();
  await expect.poll(ratio).toBeLessThan(normal * 0.95);
});

test('Settings → Text Posts Style → Background: dark and light colours; the words turn black or white for contrast', async ({ page }) => {
  await open(page);
  await openDisplay(page);
  await page.getByRole('dialog', { name: 'Display' }).getByRole('button', { name: /^Text Posts Style/ }).click();
  const text = page.getByRole('dialog', { name: 'Text Posts Style' });
  await expect(text.getByRole('radiogroup', { name: 'Dark backgrounds' }).getByRole('radio')).toHaveCount(7);
  await expect(text.getByRole('radiogroup', { name: 'Light backgrounds' }).getByRole('radio')).toHaveCount(7);
  await expect(text.getByRole('radio', { name: 'Graphite' })).toHaveAttribute('aria-checked', 'true');
  await text.getByRole('radio', { name: 'Paper' }).click();
  await expect(text.getByRole('radio', { name: 'Paper' })).toHaveAttribute('aria-checked', 'true');
  await expect(card(page)).toHaveAttribute('data-text-background', 'paper');
  await expect(words(page)).toHaveCSS('color', 'rgb(20, 20, 20)');
  await text.getByRole('radio', { name: 'Steel' }).click();
  await expect(card(page)).toHaveAttribute('data-text-background', 'steel');
  await expect(words(page)).toHaveCSS('color', 'rgb(244, 245, 247)');
  await text.getByRole('radio', { name: 'Bone' }).click();
  await page.reload();
  await expect(card(page)).toHaveAttribute('data-text-background', 'bone');
  await expect(card(page)).toHaveAttribute('data-text-light', '');
  await expect(words(page)).toHaveCSS('color', 'rgb(20, 20, 20)');
});

// Owner 2026-12-17: Serif's quote mark stays at the top left whatever the alignment, under the words, which take the
// whole space and may sit over it.
test("Serif's quote mark: top left with any alignment, the words may go over it", async ({ page }) => {
  for (const textAlign of ['right', 'center']) {
    await page.evaluate((a) => localStorage.setItem('skyreels_device_settings', JSON.stringify({ textStyle: 'serif', textAlign: a })), textAlign).catch(() => {});
    if (textAlign === 'right') await open(page, { textStyle: 'serif', textAlign }); else await page.reload();
    await expect(words(page)).toHaveCSS('text-align', textAlign);
    const quote = (await card(page).locator('[data-text-quote]').boundingBox())!;
    const text = (await words(page).locator('..').boundingBox())!;
    expect(quote.x).toBeLessThan(20);
    // The words' space starts at the same top as the mark (no room kept for it).
    expect(Math.abs(text.y - (quote.y + 8))).toBeLessThanOrEqual(2);
  }
});

// Owner 2026-12-17: a text post (light ones too) has the same bottom shade as every other post, so the author pill keeps its
// usual colours (the server's name in the same light green).
test('on a light background the bottom shade is there; the author pill and the counts keep their colours', async ({ page }) => {
  const author = { ...BOB, handle: 'bob.bsky.social' };
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: [{ post: mockPost('long', author, LONG) }] })));
  await page.addInitScript(() => { localStorage.setItem('skyreels_hide_text_only', '0'); if (!localStorage.getItem('skyreels_device_settings') && !localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID'))) localStorage.setItem('skyreels_device_settings', JSON.stringify({ textBackground: 'stone' })); });
  await page.goto('/');
  const server = page.locator('[data-active] [data-username-pill]').getByText('bsky.social', { exact: true }).first();
  await expect(server).toBeVisible();
  const shade = page.locator('[data-active] [data-bottom-shade]');
  await expect(shade).toHaveCount(1);
  const measure = () => page.locator('[data-active] [data-bottom-shade]').evaluate((el) => [getComputedStyle(el).backgroundImage, el.getBoundingClientRect().height]);
  await expect.poll(async () => (await measure())[1]).toBeGreaterThan(0);
  const lightShade = await measure();
  // The same shade as photo and video posts: a third of the post, fading out (not a short strip with a hard edge).
  const postHeight = await page.locator('[data-active] [data-bottom-shade]').evaluate((el) => ((el as HTMLElement).offsetParent as HTMLElement).getBoundingClientRect().height);
  expect(Math.abs((lightShade[1] as number) - postHeight / 3)).toBeLessThan(2);
  expect(lightShade[0]).toContain('rgba(0, 0, 0, 0) 100%');
  const lightColor = await server.evaluate((el) => getComputedStyle(el).color);
  expect(lightColor).toBe('rgb(52, 211, 153)');
  // The counts and ⋯ stay white, as on every other post (owner 2026-12-17).
  await expect(page.locator('[data-active] button[aria-label="More options"]')).toHaveCSS('color', 'rgb(255, 255, 255)');
  // The ⋯ sits in a small glass pill, so it reads where the shade doesn't reach (owner 2026-12-18, option B).
  const pill = (await page.locator('[data-active] [data-more-pill]').boundingBox())!;
  expect([Math.round(pill.width), Math.round(pill.height)]).toEqual([34, 22]);
  await expect(page.locator('[data-active] [data-more-pill]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.2)');
  // Exactly the same as on a dark background.
  await page.evaluate(() => localStorage.setItem('skyreels_device_settings', JSON.stringify({ textBackground: 'graphite' })));
  await page.reload();
  await expect(server).toBeVisible();
  await expect.poll(measure).toEqual(lightShade);
  expect(await server.evaluate((el) => getComputedStyle(el).color)).toBe(lightColor);
});

// Owner 2026-12-18: the font chosen for text posts is kept on the device for offline use; only the chosen one.
test('the chosen text-post font is kept on the device, works offline, and the previous choice is removed', async ({ page }) => {
  const fs = await import('fs');
  const woff2 = fs.readFileSync('public/fonts/newsreader-latin-opsz-normal.woff2');
  // The fake Bluesky first (it lets Google Fonts through), then these routes, which take precedence.
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.fulfill(json({ feed: FEED })));
  await page.addInitScript(() => {
    localStorage.setItem('skyreels_hide_text_only', '0');
    if (!localStorage.getItem('skyreels_device_settings') && !localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID'))) localStorage.setItem('skyreels_device_settings', JSON.stringify({ textStyle: 'serif', textFonts: { serif: 'Lora' } }));
  });
  let online = true;
  const asked: string[] = [];
  await page.route(/fonts\.googleapis\.com\/css2/, (route) => {
    if (!online) return route.abort();
    const family = new URL(route.request().url()).searchParams.get('family')!.split(':')[0];
    asked.push(family);
    const file = `https://fonts.gstatic.com/fake/${family.replace(/\+| /g, '-')}.woff2`;
    return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/css' }, body: `/* latin */\n@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-weight: 500;\n  src: url(${file}) format('woff2');\n  unicode-range: U+0000-00FF;\n}\n` });
  });
  await page.route(/fonts\.gstatic\.com\/fake\//, (route) => online ? route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'font/woff2' }, body: woff2 }) : route.abort());
  await page.goto('/');
  await expect(card(page)).toBeVisible();
  const kept = () => page.evaluate(async () => (await (await caches.open('skyreels-text-fonts')).keys()).map((r) => r.url));
  await expect.poll(kept).toEqual(expect.arrayContaining([expect.stringContaining('family=Lora'), expect.stringContaining('/fake/Lora.woff2')]));
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Lora' && f.status === 'loaded'))).toBe(true);

  // Another serif font chosen: it is kept, Lora is removed.
  await page.evaluate(() => {
    const key = 'skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID');
    const d = JSON.parse(localStorage.getItem(key) || '{}');
    localStorage.setItem(key, JSON.stringify({ ...d, textStyle: 'serif', textFonts: { serif: 'Literata' } }));
  });
  await page.reload();
  await expect(card(page)).toBeVisible();
  await expect.poll(async () => (await kept()).filter((u) => !u.includes('text-fonts-kept')).sort()).toEqual([
    expect.stringContaining('family=Literata'), expect.stringContaining('/fake/Literata.woff2'),
  ].sort());
  const before = asked.length;

  // Offline: drawn from the device, nothing asked.
  online = false;
  await page.reload();
  await expect(card(page)).toBeVisible();
  // (document.fonts.check is also true when no face of that name exists: look for the face itself.)
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Literata' && f.status === 'loaded'))).toBe(true);
  expect(asked.length).toBe(before);
});

test('full screen and back: the words never re-fit halfway, and come back exactly as before', async ({ page }) => {
  // Owner 2026-12-20: after full screen the words were left smaller and off-centre, and flickered on the way.
  await open(page);
  const look = () => words(page).evaluate((el) => {
    const box = el.parentElement!; const r = el.getBoundingClientRect();
    return `${el.getAttribute('data-text-size')}|${box.style.paddingTop}|${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`;
  });
  const before = await look();
  const p = (await words(page).boundingBox())!;
  await page.mouse.move(p.x + 100, p.y + 50);
  await page.mouse.down();
  await expect.poll(() => words(page).getAttribute('data-text-size')).not.toBe(before.split('|')[0]);
  await page.waitForTimeout(700);
  await page.mouse.up();
  // While the box grows back (FOCUS_MS) the words already have their final size and place.
  const seen = new Set<string>();
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(70); seen.add(await look()); }
  expect([...seen]).toEqual([before]);
});
