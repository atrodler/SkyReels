import { test, expect, type Page } from '@playwright/test';
import { ALICE, mockBluesky } from './mockBluesky';

// The post composer (dock "+"): round 2 of the owner's design (2026-12-10),
// `docs/history/design/composer/options-2.png` + `docs/specs/composer.md`.

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);
const composer = (page: Page) => page.locator('[data-composer]');
const text = (page: Page) => page.locator('[data-composer-text]');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const posts = (state: any) => state.writes.filter((w: any) => w.method === 'com.atproto.repo.createRecord' && w.body?.collection === 'app.bsky.feed.post').map((w: any) => w.body.record);

// KLIPY's answer (Tenor-style: media_formats with url + dims, `next` for the next page).
const fmt = (id: string, name: string, w: number, h: number) => ({ url: `https://static.klipy.com/${id}/${name}`, dims: [w, h], size: 1000 });
const KLIPY = {
  results: [
    { id: 'gifA', title: 'Happy dance', media_formats: { mediumgif: fmt('gifA', 'md.gif', 400, 300), tinygif: fmt('gifA', 'sm.gif', 200, 150), gifpreview: fmt('gifA', 'still.jpg', 400, 300) } },
    { id: 'gifB', title: 'Cat wave', media_formats: { mediumgif: fmt('gifB', 'md.gif', 300, 300), tinygif: fmt('gifB', 'sm.gif', 200, 200) } },
  ],
  next: '',
};

const open = async (page: Page, options: { library?: boolean } = {}) => {
  const { state } = await mockBluesky(page, options);
  const cors = { 'access-control-allow-origin': '*' };
  await page.route(/api\.klipy\.com/, (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(KLIPY) }));
  await page.route(/static\.klipy\.com/, (route) => route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: PNG }));
  await page.addInitScript(() => localStorage.setItem('skyreels_klipy_key', 'test-key'));
  await page.route(/com\.atproto\.repo\.uploadBlob/, (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ blob: { $type: 'blob', ref: { $link: 'bafkreih6d4oyd2yzjnwmrhq6kq3cqsbgnxbudpikkfrqpkmyg5hsw6ce4i' }, mimeType: 'image/png', size: 70 } }),
  }));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await dock(page, 2).click();
  await page.locator('[data-start-skip]').click();
  await expect(text(page)).toBeVisible();
  await page.waitForTimeout(500);
  return state;
};

test('header keeps its height; grabber, Drafts next to Post; the text box fills the room', async ({ page }) => {
  await open(page);
  const header = await page.locator('[data-composer-header]').boundingBox();
  expect(Math.round(header!.height)).toBeLessThanOrEqual(66);
  await expect(page.locator('[data-composer-grabber]')).toBeVisible();
  const drafts = await page.locator('[data-drafts-button]').boundingBox();
  const post = await composer(page).getByRole('button', { name: 'Post', exact: true }).boundingBox();
  expect(post!.x - (drafts!.x + drafts!.width)).toBeLessThan(12);
  // Cancel, Drafts and Post: one pill shape, the same height, no icons (owner 2026-12-13).
  const cancel = await page.locator('[data-cancel-button]').boundingBox();
  for (const b of [cancel, drafts]) expect(Math.round(b!.height)).toBe(Math.round(post!.height));
  await expect(page.locator('[data-composer-header] button svg')).toHaveCount(0);
  // The writing area reaches down to the thread "+".
  const box = await text(page).boundingBox();
  const plus = await page.locator('[data-add-thread]').boundingBox();
  expect(plus!.y - (box!.y + box!.height)).toBeLessThan(30);
  expect(box!.height).toBeGreaterThan(120);
  // Tapping the grabber makes it full screen.
  const before = (await composer(page).boundingBox())!.height;
  await page.locator('[data-composer-grabber]').click();
  await page.waitForTimeout(500);
  expect((await composer(page).boundingBox())!.height).toBeGreaterThan(before + 50);
});

test('300 characters: the ring counts down and Post is blocked over it', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-char-number]')).toHaveText('300');
  await text(page).fill('a'.repeat(290));
  await expect(page.locator('[data-char-count]')).toHaveAttribute('data-char-count', '10');
  await expect(page.locator('[data-char-number]')).toHaveText('10');
  await text(page).fill('😀'.repeat(301));
  await expect(page.locator('[data-char-count]')).toHaveAttribute('data-char-count', '-1');
  await expect(composer(page).getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
});

test('a thread: "+" under the picture, posted in order as replies, with the chosen languages', async ({ page }) => {
  const state = await open(page);
  await expect(page.locator('[data-add-thread]')).toBeDisabled();
  await text(page).fill('First post');
  await page.locator('[data-add-thread]').click();
  await expect(page.locator('[data-thread-post]')).toHaveCount(2);
  await text(page).fill('Second post');
  await page.locator('[data-language-button]').click();
  const langs = page.locator('[data-composer-panel="language"]');
  await langs.getByRole('checkbox', { name: 'Español' }).first().click();
  await langs.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-language-button]')).toContainText('+1');
  await composer(page).getByRole('button', { name: 'Post all' }).click();
  await expect.poll(() => posts(state).length).toBe(2);
  const [first, second] = posts(state);
  expect(first.text).toBe('First post');
  expect(second.text).toBe('Second post');
  expect(second.reply.parent.uri).toBeTruthy();
  expect(first.langs).toEqual(expect.arrayContaining(['es']));
});

test('Labels only with media, written as self-labels', async ({ page }) => {
  const state = await open(page);
  await expect(page.locator('[data-labels-button]')).toHaveCount(0);
  await page.locator('[data-composer-file]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('[data-composer-media] img')).toHaveCount(1);
  await page.locator('[data-labels-button]').click();
  const sheet = page.locator('[data-composer-panel="labels"]');
  await expect(sheet.getByText('Please add any content warning labels that are applicable for the media you are posting.')).toBeVisible();
  await sheet.getByRole('radio', { name: 'Nudity' }).click();
  await sheet.getByRole('radio', { name: 'Suggestive' }).click();
  await sheet.getByRole('checkbox', { name: 'Graphic media' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-labels-button]')).toHaveText('Suggestive · Graphic media');
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  await expect.poll(() => posts(state).length).toBe(1);
  expect(posts(state)[0].labels.values.map((v: any) => v.val)).toEqual(['sexual', 'graphic-media']);
});

test('Cancel offers a draft; Drafts brings it back', async ({ page }) => {
  await open(page);
  await text(page).fill('Keep me for later');
  await composer(page).getByRole('button', { name: 'Cancel' }).click();
  // A small card centred inside the composer (design B, owner 2026-12-15), with a red warning.
  const card = page.getByRole('dialog', { name: 'Save this post as a draft?' });
  await expect(card).toBeVisible();
  await page.waitForTimeout(300);
  const sheet = (await composer(page).boundingBox())!;
  const box = (await card.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - (sheet.x + sheet.width / 2))).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - (sheet.y + sheet.height / 2))).toBeLessThan(2);
  expect(box.width).toBeLessThan(sheet.width * 0.75);
  // The warning at the top left, a short title and one line beside it.
  await expect(card.getByText('Save this post as draft?')).toBeVisible();
  await expect(card.getByText('You can finish it later from Drafts.', { exact: false })).toBeVisible();
  const warn = (await card.locator('svg').first().boundingBox())!;
  expect(warn.x - box.x).toBeLessThan(40);
  expect(warn.y - box.y).toBeLessThan(40);
  // Keep editing (or a tap outside) goes back to the post.
  await card.getByRole('button', { name: 'Keep editing' }).click();
  await expect(card).toHaveCount(0);
  await expect(text(page)).toHaveValue('Keep me for later');
  await page.waitForTimeout(400);
  await composer(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(card).toBeVisible();
  await page.waitForTimeout(300);
  await page.mouse.click(sheet.x + 10, sheet.y + sheet.height - 10);
  await expect(card).toHaveCount(0);
  await expect(text(page)).toHaveValue('Keep me for later');
  await page.waitForTimeout(400);
  await composer(page).getByRole('button', { name: 'Cancel' }).click();
  await page.locator('[data-draft-confirm]').getByRole('button', { name: 'Save draft' }).click();
  await expect(composer(page)).toHaveCount(0);
  // Nothing is being written: the first screen, whose Drafts opens the same list.
  await dock(page, 2).click();
  await expect(page.locator('[data-composer-start]')).toBeVisible();
  await page.locator('[data-drafts-button]').click();
  const list = page.locator('[data-composer-panel="drafts"]');
  await expect(list.locator('[data-draft]')).toHaveCount(1);
  await list.getByText('Keep me for later').click();
  await expect(text(page)).toHaveValue('Keep me for later');
  // Taken out of the list while it is being written again.
  await page.locator('[data-drafts-button]').click();
  await expect(page.locator('[data-composer-panel="drafts"] [data-draft]')).toHaveCount(0);
});

// Owner 2026-12-31: in a quick scroll the emojis came late, the browser draws each letter only when it comes on screen.
test('emoji drawer: every emoji is drawn ahead of the scroll, and stays the right one after picking and searching', async ({ page }) => {
  await open(page);
  await composer(page).getByRole('button', { name: 'Emoji' }).click();
  const drawer = page.locator('[data-emoji-drawer]');
  const allDrawn = () => expect.poll(() => drawer.evaluate((el) => [el.querySelectorAll('[data-emoji]').length > 1800, el.querySelectorAll('[data-emoji]:not([data-drawn])').length]), { timeout: 30_000 }).toEqual([true, 0]);
  await allDrawn();
  // What is seen (the picture) is the emoji its button picks: the same colours as the letter.
  const colour = (el: Element) => {
    const [, url] = /url\("(.+?)"\)/.exec(getComputedStyle(el).backgroundImage)!, cell = (el as HTMLElement).offsetWidth, x = -parseFloat(getComputedStyle(el).backgroundPositionX);
    return new Promise<number[]>((done) => { const img = new Image(); img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 1; const k = img.naturalHeight / cell;
      const ctx = c.getContext('2d')!; ctx.drawImage(img, x * k, 0, cell * k, cell * k, 0, 0, 1, 1); done([...ctx.getImageData(0, 0, 1, 1).data]);
    }; img.src = url; });
  };
  const green = drawer.locator('button[title="green heart"] [data-emoji]').last(), before = await green.evaluate(colour);
  expect(before[1]).toBeGreaterThan(before[0] + 20);
  await green.click();
  await page.getByPlaceholder('Search emojis...').fill('heart');
  await expect(drawer.locator('[data-emoji]').first()).toBeVisible();
  await page.getByPlaceholder('Search emojis...').fill('');
  await allDrawn();
  const recent = drawer.locator('[data-emoji-category="Recent"] [data-emoji]').first();
  await expect(recent).toHaveText('💚');
  expect(await recent.evaluate(colour)).toEqual(before);
  await expect(text(page)).toHaveValue(/💚/);
});

test('emoji drawer: the pictures are kept on the device, and drawn apart from the page', async ({ page }) => {
  let workers = 0;
  page.on('worker', () => { workers++; });
  await open(page);
  const drawn = async () => {
    await composer(page).getByRole('button', { name: 'Emoji' }).click();
    await expect.poll(() => page.locator('[data-emoji-drawer]').evaluate((el) => [el.querySelectorAll('[data-emoji]').length > 1800, el.querySelectorAll('[data-emoji]:not([data-drawn])').length]), { timeout: 30_000 }).toEqual([true, 0]);
  };
  await drawn();
  expect(workers).toBe(1);
  await expect.poll(() => page.evaluate(() => new Promise((done) => {
    const db = indexedDB.open('keyval-store');
    db.onsuccess = () => { const ask = db.result.transaction('keyval').objectStore('keyval').get('skyreels_emoji_pictures'); ask.onsuccess = () => done(ask.result?.rows.length > 200); };
  }))).toBe(true);
  await page.goto('about:blank');
  await open(page);
  await drawn();
  expect(workers).toBe(1);
});

test('emoji drawer: fixed categories that jump, and Recent first', async ({ page }) => {
  await open(page);
  await composer(page).getByRole('button', { name: 'Emoji' }).click();
  const tabs = page.locator('[data-emoji-categories]');
  await expect(tabs).toBeVisible();
  await tabs.getByRole('tab', { name: 'Flags' }).click();
  await expect(tabs.getByRole('tab', { name: 'Flags' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-emoji-category="Flags"] h3')).toBeInViewport();
  await page.locator('[data-emoji-category="Smileys & Emotion"] button').first().click();
  await expect(text(page)).toHaveValue('😀');
  // Opened again: the emoji just used is under Recent.
  await page.evaluate(() => history.back());
  await page.waitForTimeout(600);
  await composer(page).getByRole('button', { name: 'Emoji' }).click();
  await expect(tabs.getByRole('tab').first()).toHaveAttribute('aria-label', 'Recent');
  await expect(page.locator('[data-emoji-category="Recent"] button').first()).toHaveText('😀');
});

// Owner 2026-12-20: many emojis were missing (people at work, gestures, clocks, shoes…): the whole Unicode list up to 15.1.
test('emoji drawer: the full list — people at work, gestures, clocks and the newer ones are there; search finds them', async ({ page }) => {
  await open(page);
  await composer(page).getByRole('button', { name: 'Emoji' }).click();
  await expect(page.locator('[data-emoji-categories]')).toBeVisible();
  const count = (cat: string) => page.locator(`[data-emoji-category="${cat}"] button`).count();
  expect(await count('People & Body')).toBeGreaterThan(350);
  expect(await count('Smileys & Emotion')).toBeGreaterThan(160);
  for (const [cat, char] of [['People & Body', '👩‍🍳'], ['People & Body', '🫷'], ['Travel & Places', '🕐'], ['Objects', '👟'], ['Animals & Nature', '🫎'], ['Symbols', '©️']]) {
    await expect(page.locator(`[data-emoji-category="${cat}"] button`).filter({ hasText: char }).first()).toHaveCount(1);
  }
  await page.getByRole('textbox', { name: /search/i }).first().fill('cook');
  await expect(page.locator('button').filter({ hasText: '👩‍🍳' }).first()).toBeVisible();
});

test('removing a picture does not crash; ALT text and crop on each picture', async ({ page }) => {
  const state = await open(page);
  await page.locator('[data-composer-file]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
  await expect(page.locator('[data-media-tile]')).toHaveCount(2);
  await page.locator('[data-remove-media]').first().click();
  await expect(page.locator('[data-media-tile]')).toHaveCount(1);
  await expect(text(page)).toBeVisible();
  // ALT, with Bluesky's note.
  await page.locator('[data-alt-button]').click();
  const alt = page.locator('[data-composer-panel="alt"]');
  await expect(alt.locator('[data-alt-warning]')).toHaveText('Alt text describes images for blind and low-vision users, and helps give context to everyone.');
  // The note fills the room beside the picture, down to the text box (owner 2026-12-17).
  // Measured again until the picture has its size (it can still be loading when the panel opens).
  await expect.poll(async () => {
    const note = (await alt.locator('[data-alt-warning]').boundingBox())!;
    const thumb = (await alt.locator('img, video').first().boundingBox())!;
    return Math.abs(note.y + note.height - (thumb.y + thumb.height));
  }).toBeLessThan(1);
  await alt.getByRole('textbox', { name: 'Alt text' }).fill('A tiny dot');
  await alt.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-alt-button]')).toHaveAttribute('aria-label', 'Edit ALT text');
  // Crop: the editor opens and gives back a picture.
  await page.locator('[data-crop-button]').click();
  await expect(page.locator('[data-crop-editor]')).toBeVisible();
  await page.locator('[data-crop-editor]').getByRole('radio', { name: '1:1' }).click();
  await page.locator('[data-crop-editor]').getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-crop-editor]')).toHaveCount(0);
  await expect(page.locator('[data-media-tile]')).toHaveCount(1);
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  await expect.poll(() => posts(state).length).toBe(1);
  expect(posts(state)[0].embed).toMatchObject({ $type: 'app.bsky.embed.images', images: [{ alt: 'A tiny dot' }] });
});

test('earlier posts of a thread can be edited again or deleted', async ({ page }) => {
  const state = await open(page);
  await text(page).fill('One');
  await page.locator('[data-add-thread]').click();
  await text(page).fill('Two');
  await page.locator('[data-add-thread]').click();
  await text(page).fill('Three');
  await expect(page.locator('[data-thread-post]')).toHaveCount(3);
  // Back to the first one: it is the one being written now.
  await page.getByRole('button', { name: 'Edit post 1' }).click();
  await expect(text(page)).toHaveValue('One');
  await text(page).fill('One, edited');
  // Delete the second.
  await page.getByRole('button', { name: 'Delete post 2' }).click();
  await expect(page.locator('[data-thread-post]')).toHaveCount(2);
  await composer(page).getByRole('button', { name: 'Post all' }).click();
  await expect.poll(() => posts(state).length).toBe(2);
  expect(posts(state).map((p: any) => p.text)).toEqual(['One, edited', 'Three']);
});

test('GIFs: picker with categories, posted as a GIF link', async ({ page }) => {
  const state = await open(page);
  await page.locator('[data-gif-button]').click();
  const picker = page.locator('[data-composer-panel="gif"]');
  await expect(picker.getByRole('tab', { name: 'Trending' })).toHaveAttribute('aria-selected', 'true');
  await expect(picker.locator('[data-gif]')).toHaveCount(2);
  // At rest the GIFs start under the header; scrolled, they pass behind its frosted glass, up to the drawer's top.
  const header = picker.locator('[data-gif-header]');
  await expect(header).toHaveCSS('backdrop-filter', /blur/);
  // Measured together: the drawer is still coming up.
  const [gap, above] = await picker.evaluate((el) => {
    const at = (sel: string) => el.querySelector(sel)!.getBoundingClientRect();
    return [at('[data-gif]').top - at('[data-gif-header]').bottom, at('[data-gif-grid]').top - at('[data-gif-header]').top];
  });
  expect(Math.abs(gap - 8)).toBeLessThanOrEqual(1);
  expect(Math.abs(above)).toBeLessThanOrEqual(1);
  // The search box is at the top and says it searches KLIPY.
  await expect(picker.getByRole('textbox', { name: 'Search GIFs' })).toHaveAttribute('placeholder', 'Search a GIF from KLIPY');
  await picker.getByRole('tab', { name: 'Happy' }).click();
  await picker.getByRole('button', { name: 'Happy dance' }).click();
  await expect(page.locator('[data-composer-gif]')).toBeVisible();
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  await expect.poll(() => posts(state).length).toBe(1);
  expect(posts(state)[0].embed).toMatchObject({ $type: 'app.bsky.embed.external', external: { uri: 'https://static.klipy.com/gifA/md.gif?hh=300&ww=400', title: 'Happy dance' } });
});

test('who can interact: lists and quotes are written with the post', async ({ page }) => {
  const state = await open(page, { library: true });
  await text(page).fill('Only for my list');
  await page.locator('[data-interaction-button]').click();
  const sheet = page.locator('[data-composer-panel="interaction"]');
  await sheet.getByRole('checkbox', { name: 'Your followers' }).click();
  await sheet.getByRole('checkbox', { name: 'Photographers I love' }).click();
  await sheet.getByRole('switch', { name: 'Allow quote posts' }).click();
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-interaction-button]')).toHaveText('Some people can reply');
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  const put = (c: string) => state.writes.find((w: any) => w.method === 'com.atproto.repo.putRecord' && w.body?.collection === c)?.body.record;
  await expect.poll(() => put('app.bsky.feed.threadgate')?.allow).toEqual([
    { $type: 'app.bsky.feed.threadgate#followerRule' },
    { $type: 'app.bsky.feed.threadgate#listRule', list: `at://${ALICE.did}/app.bsky.graph.list/friends` },
  ]);
  // Written right after the threadgate: wait for it too.
  await expect.poll(() => put('app.bsky.feed.postgate')?.embeddingRules).toEqual([{ $type: 'app.bsky.feed.postgate#disableRule' }]);
});

test('the expanded composer ends just under the top pill', async ({ page }) => {
  await open(page);
  await page.locator('[data-composer-grabber]').click();
  await page.waitForTimeout(500);
  const top = (await composer(page).boundingBox())!.y;
  expect(top).toBeGreaterThanOrEqual(50);
  expect(top).toBeLessThanOrEqual(56);
});

// Phones shrink the visual viewport for the keyboard: faked here.
test('with the keyboard open, the top and bottom bars stay in view; only the posts scroll', async ({ page }) => {
  await mockBluesky(page);
  await page.addInitScript(() => {
    const t = new EventTarget() as any;
    t.height = window.innerHeight; t.offsetTop = 0; t.width = window.innerWidth;
    Object.defineProperty(window, 'visualViewport', { value: t });
    (window as any).__kb = (px: number) => { t.height = window.innerHeight - px; t.dispatchEvent(new Event('resize')); };
  });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await dock(page, 2).click();
  await page.locator('[data-start-skip]').click();
  await page.waitForTimeout(600);
  await page.locator('[data-composer-text]').fill(Array.from({ length: 14 }, (_, i) => 'Line ' + i).join('\n'));
  await page.evaluate(() => (window as any).__kb(320));
  await page.waitForTimeout(600);
  const sheet = await page.locator('[data-composer]').boundingBox();
  const vh = page.viewportSize()!.height;
  expect(sheet!.y + sheet!.height).toBeLessThanOrEqual(vh - 320 + 1);
  await expect(page.locator('[data-composer-header]')).toBeInViewport();
  await expect(page.locator('[data-interaction-button]')).toBeInViewport();
});

// Bluesky takes pictures of up to 2 MB (the lexicon's maxSize): a bigger photo is made to fit before it is
// uploaded (utils/fitImage.ts), a small one is not compressed again.
test('a big photo is made to fit Bluesky\'s 2 MB; a small picture is sent as it is', async ({ page }) => {
  const { default: sharp } = await import('sharp');
  const big = await sharp({ create: { width: 3000, height: 4000, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg({ quality: 95 }).toBuffer();
  expect(big.length).toBeGreaterThan(2_000_000);
  const state = await open(page);
  const uploads: { bytes: number; type: string }[] = [];
  await page.route(/com\.atproto\.repo\.uploadBlob/, (route) => {
    if (route.request().method() === 'POST') uploads.push({ bytes: route.request().postDataBuffer()?.length ?? 0, type: route.request().headers()['content-type'] });
    return route.fallback();
  });
  await page.locator('[data-composer-file]').setInputFiles([{ name: 'big.jpg', mimeType: 'image/jpeg', buffer: big }, { name: 'dot.png', mimeType: 'image/png', buffer: PNG }]);
  await expect(page.locator('[data-composer-media] img')).toHaveCount(2);
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  await expect.poll(() => posts(state).length, { timeout: 20_000 }).toBe(1);
  expect(uploads).toHaveLength(2);
  expect(uploads[0].bytes).toBeLessThanOrEqual(2_000_000);
  expect(uploads[0].type).toBe('image/jpeg');
  expect(uploads[1]).toEqual({ bytes: PNG.length, type: 'image/png' });
  expect(posts(state)[0].embed.images.map((i: any) => i.aspectRatio)).toEqual([{ width: 3000, height: 4000 }, { width: 1, height: 1 }]);
});

// Whoever downloads the post's picture must not learn where it was taken (utils/photoMetadata.ts, 2026-12-27).
test('a small photo is posted without its hidden data (place, camera)', async ({ page }) => {
  const { default: sharp } = await import('sharp');
  const photo = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#c33' } })
    .withExif({ IFD0: { Make: 'SecretCam' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '34/1 36/1 0/1' } }).jpeg().toBuffer();
  expect(photo.includes('SecretCam')).toBe(true);
  const state = await open(page);
  let sent: Buffer | null = null;
  await page.route(/com\.atproto\.repo\.uploadBlob/, (route) => {
    if (route.request().method() === 'POST') sent = route.request().postDataBuffer();
    return route.fallback();
  });
  await page.locator('[data-composer-file]').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.locator('[data-composer-media] img')).toHaveCount(1);
  await composer(page).getByRole('button', { name: 'Post', exact: true }).click();
  await expect.poll(() => posts(state).length).toBe(1);
  expect(sent!.includes('SecretCam')).toBe(false);
  const meta = await sharp(sent!).metadata();
  expect(meta).toMatchObject({ format: 'jpeg', width: 60, height: 40 });
  expect(meta.exif).toBeUndefined();
});

// The first screen (owner 2026-12-15, docs/history/design/composer/video-3.png): Cancel · Drafts, upload / record video /
// take picture, Skip to composer bottom right. Every choice lands in the composer as it was, with the media in.
const start = (page: Page) => page.locator('[data-composer-start]');
const openStart = async (page: Page) => {
  const { state } = await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await dock(page, 2).click();
  await expect(start(page)).toBeVisible();
  await page.waitForTimeout(500);
  return state;
};
const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname;

test('the first screen: Cancel and Drafts on top, three ways to add media, Skip to composer bottom right', async ({ page }) => {
  await openStart(page);
  const sheet = (await composer(page).boundingBox())!;
  const cancel = (await start(page).locator('[data-cancel-button]').boundingBox())!;
  const drafts = (await start(page).locator('[data-drafts-button]').boundingBox())!;
  expect(cancel.x - sheet.x).toBeLessThan(40);
  expect(sheet.x + sheet.width - (drafts.x + drafts.width)).toBeLessThan(40);
  await expect(start(page).getByRole('button', { name: 'Upload video or photos' })).toBeVisible();
  await expect(start(page).getByRole('button', { name: 'Record video' })).toBeVisible();
  await expect(start(page).getByRole('button', { name: 'Take picture' })).toBeVisible();
  // The camera ones open the camera on a phone.
  await expect(page.locator('[data-start-record-file]')).toHaveAttribute('accept', 'video/*');
  await expect(page.locator('[data-start-record-file]')).toHaveAttribute('capture', 'environment');
  await expect(page.locator('[data-start-photo-file]')).toHaveAttribute('accept', 'image/*');
  const skip = (await page.locator('[data-start-skip]').boundingBox())!;
  expect(sheet.x + sheet.width - (skip.x + skip.width)).toBeLessThan(40);
  expect(sheet.y + sheet.height - (skip.y + skip.height)).toBeLessThan(60);
  // It opens at the composer's half height, and every button fits in it.
  const vh = page.viewportSize()!.height;
  expect(sheet.height).toBeLessThan(vh * 0.6);
  for (const b of ['[data-start-upload]', '[data-start-record]', '[data-start-photo]', '[data-start-skip]']) {
    const r = (await page.locator(b).boundingBox())!;
    expect(r.height).toBeGreaterThanOrEqual(b === '[data-start-skip]' ? 40 : 60);
    expect(r.y + r.height).toBeLessThanOrEqual(sheet.y + sheet.height);
    await expect(page.locator(b)).toBeInViewport({ ratio: 1 });
  }
  // Skip to composer: the composer, empty, at the same half height, without the keyboard.
  await page.locator('[data-start-skip]').click();
  await expect(start(page)).toHaveCount(0);
  await expect(text(page)).toHaveValue('');
  await expect(text(page)).not.toBeFocused();
  await expect(page.locator('[data-add-thread]')).toBeVisible();
  await page.waitForTimeout(500);
  expect(Math.round((await composer(page).boundingBox())!.height)).toBe(Math.round(sheet.height));
});

test('Cancel on the first screen closes it; the next time it starts there again', async ({ page }) => {
  await openStart(page);
  await start(page).locator('[data-cancel-button]').click();
  await expect(composer(page)).toHaveCount(0);
  await dock(page, 2).click();
  await expect(start(page)).toBeVisible();
});

test('a video from the first screen lands in the composer with its length; over 3 minutes it turns red', async ({ page }) => {
  await openStart(page);
  await page.locator('[data-start-file]').setInputFiles(fixture('video-42s.webm'));
  await expect(start(page)).toHaveCount(0);
  await expect(page.locator('[data-media-tile]')).toHaveCount(1);
  const length = page.locator('[data-video-length]');
  await expect(length).toHaveText('0:42');
  await expect(length).toHaveAttribute('data-video-length', 'ok');
  // At the video's bottom right (read once the sheet has grown to full height).
  await expect.poll(async () => {
    const tile = (await page.locator('[data-media-tile]').boundingBox())!;
    const badge = (await length.boundingBox())!;
    return Math.max(tile.x + tile.width - (badge.x + badge.width), tile.y + tile.height - (badge.y + badge.height));
  }).toBeLessThan(12);
  // The composer is the same as ever: the text box, the thread "+", the tools and the bottom line.
  await expect(text(page)).toBeVisible();
  await expect(page.locator('[data-add-thread]')).toBeVisible();
  await expect(page.locator('[data-interaction-button]')).toBeVisible();
  await expect(page.locator('[data-labels-button]')).toBeVisible();
  // A video longer than Bluesky's 3 minutes.
  await page.locator('[data-remove-media]').click();
  await page.locator('[data-composer-file]').setInputFiles(fixture('video-3m24s.webm'));
  await expect(length).toHaveText('3:24');
  await expect(length).toHaveAttribute('data-video-length', 'over');
  expect(await length.evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgba?\(239, 68, 68/);
  await expect(page.getByText('This video is too long: Bluesky takes videos up to 3 minutes')).toBeVisible();
});

test('a picture taken on the first screen lands in the composer, without a length', async ({ page }) => {
  await openStart(page);
  await page.locator('[data-start-photo-file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: PNG });
  await expect(start(page)).toHaveCount(0);
  await expect(page.locator('[data-media-tile]')).toHaveCount(1);
  await expect(page.locator('[data-crop-button]')).toBeVisible();
  await expect(page.locator('[data-video-length]')).toHaveCount(0);
});

// Owner 2026-12-29: between the categories and the group's name there was a gap with the emojis passing behind.
test('the emoji drawer has no gap under its header, whatever the size of the letters', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.locator('div[class*="z-[66]"] button').nth(2).click();
  await page.locator('[data-start-skip]').click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /emoji/i }).first().click();
  const drawer = page.locator('[data-emoji-drawer]');
  await expect(drawer).toBeVisible();
  const overlap = () => drawer.evaluate((el) => {
    const first = el.querySelector('[data-emoji-category]')!;
    first.parentElement!.scrollTop = 200;
    return el.querySelector('[data-emoji-header]')!.getBoundingClientRect().bottom - first.querySelector('h3')!.getBoundingClientRect().top;
  });
  // Its glass blurs all it covers: behind the emojis there is something solid, or they are seen sharp through it.
  const floor = await drawer.evaluate((el) => {
    const solid = el.querySelector('[data-glass-floor]')!;
    return { alpha: getComputedStyle(solid).backgroundColor, under: solid.getBoundingClientRect().bottom - el.querySelector('[data-emoji-category] h3')!.getBoundingClientRect().bottom, blur: getComputedStyle(el.querySelector('[data-emoji-header]')!).backdropFilter };
  });
  expect(floor.alpha).toBe('rgb(18, 18, 18)');
  expect(floor.under).toBeGreaterThan(-1);
  expect(floor.blur).toContain('blur');
  for (const size of ['14px', '9px', '22px']) {
    await drawer.locator('input').evaluate((el, size) => { el.style.fontSize = size; }, size);
    await expect.poll(async () => { const px = await overlap(); return px > 0 && px < 3; }, size).toBe(true);
  }
});

// Owner 2027-01-01: a camera button beside the media one, where photo and video change in place.
test('the composer\'s camera button: photo and video in the same camera, both sides, back closes only the camera', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any;
    w.asked = [];
    const camera = (id: string) => ({ deviceId: id, groupId: '', kind: 'videoinput', label: '', toJSON: () => ({}) });
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia: async (c: MediaStreamConstraints) => {
        w.asked.push(c.video ? (c.video as any).facingMode.ideal : 'microphone');
        if (!c.video) return new AudioContext().createMediaStreamDestination().stream;
        const el = document.createElement('canvas');
        el.width = 360; el.height = 640;
        const ctx = el.getContext('2d')!;
        setInterval(() => { ctx.fillStyle = `hsl(${Date.now() / 20 % 360} 70% 50%)`; ctx.fillRect(0, 0, 360, 640); }, 50);
        return el.captureStream(20);
      },
      enumerateDevices: async () => [camera('a'), camera('b')],
    } });
  });
  await openStart(page);
  await page.locator('[data-start-skip]').click();
  const button = page.locator('[data-camera-button]');
  const media = (await page.getByRole('button', { name: 'Add pictures or a video' }).boundingBox())!;
  expect((await button.boundingBox())!.x - (media.x + media.width)).toBeLessThan(8);
  const camera = page.locator('[data-camera]');
  await button.click();
  await expect(camera.getByRole('radio', { name: 'Photo' })).toHaveAttribute('aria-checked', 'true');
  await page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });
  await expect(camera).toHaveCount(0);
  await expect(composer(page)).toBeVisible();
  // Everything that is kept is seen, from the top edge (9:16), and the words are on its lower edge; a swipe changes them too.
  await button.click();
  await expect(camera.getByRole('button', { name: 'Shoot' })).toBeEnabled();
  const view = (await camera.locator('[data-camera-view]').boundingBox())!, words = (await camera.getByRole('radiogroup').boundingBox())!, shutter = (await camera.getByRole('button', { name: 'Shoot' }).boundingBox())!;
  expect([view.x, view.y]).toEqual([0, 0]);
  expect(view.height).toBeLessThanOrEqual(view.width * 16 / 9 + 1);
  expect(words.y + words.height).toBeLessThan(view.y + view.height);
  expect(shutter.y).toBeGreaterThan(view.y + view.height);
  expect(Math.abs(shutter.x + shutter.width / 2 - view.width / 2)).toBeLessThan(1);
  const swipe = (by: number) => camera.locator('[data-camera-view]').evaluate((el, by) => {
    const at = (x: number) => [new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 })];
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: at(200), changedTouches: at(200) }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: at(200 + by) }));
  }, by);
  await swipe(-90);
  await expect(camera.getByRole('radio', { name: 'Video' })).toHaveAttribute('aria-checked', 'true');
  await swipe(90);
  await expect(camera.getByRole('radio', { name: 'Photo' })).toHaveAttribute('aria-checked', 'true');
  await camera.getByRole('button', { name: 'Close camera' }).click();
  await expect(camera).toHaveCount(0);
  // A picture, with the other side.
  await button.click();
  await camera.getByRole('button', { name: 'Switch camera' }).click();
  await camera.getByRole('button', { name: 'Shoot' }).click();
  await camera.getByRole('button', { name: 'Use picture' }).click();
  await expect(composer(page).locator('img[src^="blob:"]')).toBeVisible();
  await expect(camera).toHaveCount(0);
  // To Video in place: only the microphone is asked, the picture goes on.
  await button.click();
  await expect(camera.getByRole('button', { name: 'Shoot' })).toBeEnabled();
  const before = await page.evaluate(() => (window as any).asked.length);
  await camera.getByRole('radio', { name: 'Video' }).click();
  await camera.getByRole('button', { name: 'Start recording' }).click();
  expect(await page.evaluate((n) => (window as any).asked.slice(n), before)).toEqual(['microphone']);
  await expect(camera.getByRole('radio', { name: 'Photo' })).toBeDisabled();
  await page.waitForTimeout(1500);
  await expect(camera.locator('[data-camera-time]')).toHaveText('0:01');
  await expect(camera.getByRole('button', { name: 'Close camera' })).toHaveCount(0);
  await camera.getByRole('button', { name: 'Stop recording' }).click();
  await expect(camera.locator('[data-camera-player]')).toContainText(/\/ 0:0[12]/);
  await camera.getByRole('button', { name: 'Pause' }).click();
  await expect(camera.getByRole('button', { name: 'Play' })).toBeVisible();
  await camera.getByRole('button', { name: 'Use video' }).click();
  await expect(composer(page).locator('video')).toBeVisible();
  // One video per post: no more media.
  await expect(button).toBeDisabled();
});
