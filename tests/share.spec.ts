import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, mockPost, BOB } from './mockBluesky';

// Share drawer (components/drawers/ShareDrawer.tsx, docs/history/design/share/options-5.png + options-6.png Q1):
// send to people as a DM, copy the link, "Share to" other apps, QR code.

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type',
};
const reply = (body: unknown) => ({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify(body) });

const POST_URI = `at://${BOB.did}/app.bsky.feed.post/portrait`;
const POST_LINK = 'https://bsky.app/profile/bob.mock.test/post/portrait';

// Bob follows me back (I can message him); Carol takes messages from nobody.
const BOB_FOLLOWS_ME = { ...BOB, $type: 'app.bsky.actor.defs#profileView', viewer: { ...BOB.viewer, followedBy: `at://${BOB.did}/app.bsky.graph.follow/1` } };
const CAROL = {
  ...BOB, $type: 'app.bsky.actor.defs#profileView', did: 'did:plc:testuser3', handle: 'carol.mock.test', displayName: 'Carol Mock',
  avatar: 'https://img.mock.test/avatar-3.svg', associated: { chat: { allowIncoming: 'none' } },
};

const openShare = async (page: Page) => {
  const { state } = await mockBluesky(page);
  await page.route(/app\.bsky\.graph\.getFollows/, (route) => route.fulfill(reply({ subject: { ...BOB, $type: 'app.bsky.actor.defs#profileView' }, follows: [BOB_FOLLOWS_ME, CAROL] })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Share' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Share post' });
  await expect(sheet).toBeVisible();
  return { state, sheet };
};
const sends = (state: { writes: { method: string; body: any }[] }) => state.writes.filter((w) => w.method === 'chat.bsky.convo.sendMessage');

test('picked people get the post as a message, with the note; then it closes', async ({ page }) => {
  const { state, sheet } = await openShare(page);
  await expect(sheet.locator('[data-share-preview]')).toContainText('A portrait photo with a caption');

  // Send stays off until someone is picked.
  const send = sheet.getByRole('button', { name: /^Send/ });
  await expect(send).toBeDisabled();
  await sheet.locator('[data-share-person="bob.mock.test"]').click();
  await expect(sheet.locator('[data-share-person="bob.mock.test"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(send).toHaveText('Send (1)');
  await sheet.getByRole('textbox', { name: 'Add a message' }).fill('Look at this!');
  await send.click();

  await expect.poll(() => sends(state).length).toBe(1);
  expect(sends(state)[0]).toMatchObject({
    proxy: 'did:web:api.bsky.chat#bsky_chat',
    body: {
      convoId: `convo-${BOB.did}`,
      message: { text: 'Look at this!', embed: { $type: 'app.bsky.embed.record', record: { uri: POST_URI, cid: expect.any(String) } } },
    },
  });
  await expect(send).toHaveText('Sent');
  await expect(sheet).toHaveCount(0, { timeout: 3000 });
});

test('people who take no messages from me are not shown', async ({ page }) => {
  const { sheet } = await openShare(page);
  await expect(sheet.locator('[data-share-person="bob.mock.test"]')).toBeVisible();
  await expect(sheet.locator('[data-share-person="carol.mock.test"]')).toHaveCount(0);
});

test('with many people the 8th place is "See more": a long list in the same drawer, picks are kept', async ({ page }) => {
  const { state } = await mockBluesky(page);
  const many = Array.from({ length: 12 }, (_, i) => ({
    ...BOB_FOLLOWS_ME, did: `did:plc:friend${i}`, handle: `friend${i}.mock.test`, displayName: `Friend ${i}`,
  }));
  await page.route(/app\.bsky\.graph\.getFollows/, (route) => route.fulfill(reply({ subject: { ...BOB, $type: 'app.bsky.actor.defs#profileView' }, follows: [...many, CAROL] })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Share' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Share post' });

  await expect(sheet.locator('[data-share-person]')).toHaveCount(7);
  await sheet.locator('[data-share-person="friend1.mock.test"]').click();
  // The next people's faces (design M1).
  await expect(sheet.locator('[data-see-more-faces] img')).toHaveCount(3);
  await sheet.getByRole('button', { name: /^See more, 5 more/ }).click();

  const list = page.getByRole('dialog', { name: 'People' });
  await expect(list.locator('[data-share-row]')).toHaveCount(12);
  await expect(list.locator('[data-share-row="friend1.mock.test"]')).toHaveAttribute('aria-pressed', 'true');
  await list.locator('[data-share-row="friend10.mock.test"]').click();
  await expect(list.getByRole('button', { name: 'Remove Friend 10' })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Send/ })).toHaveText('Send (2)');

  // The rounded list scrolls inside itself: its top edge stays under the search.
  const card = list.locator('[data-share-list]');
  // Wait until the list has finished sliding in (two reads 100 ms apart agree), then remember where it is.
  let top = -1;
  await expect.poll(async () => {
    const a = (await card.boundingBox())!.y;
    await page.waitForTimeout(100);
    const b = (await card.boundingBox())!.y;
    top = b;
    return a === b;
  }).toBe(true);
  await card.evaluate((el) => { el.scrollTop = 200; });
  expect(await card.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await card.boundingBox())!.y).toBe(top);

  // Typing narrows the list.
  await list.getByRole('textbox', { name: 'Search people' }).fill('friend 11');
  await expect(list.locator('[data-share-row]')).toHaveCount(1);
  await list.getByRole('textbox', { name: 'Search people' }).fill('');

  // Back: the main view, picks kept (one picked from the list shows up in the grid).
  await list.getByRole('button', { name: 'Back' }).click();
  await expect(sheet.getByRole('button', { name: /^Send/ })).toHaveText('Send (2)');
  await expect(sheet.locator('[data-share-person="friend10.mock.test"]')).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: /^Send/ }).click();
  await expect.poll(() => sends(state).length).toBe(2);
});

test('Share to, QR and the list are views of the same drawer (no second sheet)', async ({ page }) => {
  const { sheet } = await openShare(page);
  await sheet.getByRole('button', { name: 'Share to' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'Share to' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Share to' }).getByRole('button', { name: 'Back' }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'QR code' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'QR code' })).toBeVisible();
});

test('Copy link copies the bsky.app link and says so for 2 seconds', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { sheet } = await openShare(page);
  const copy = sheet.getByRole('button', { name: 'Copy link' });
  await expect(copy).toContainText('bsky.app/profile/bob.mock.test/post/portrait');
  await copy.click();
  await expect(copy).toContainText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(POST_LINK);
  await expect(copy).toContainText('Copy link', { timeout: 3500 });
});

test('Share to opens the app with the link, remembers it as recent; back returns to the drawer', async ({ page, context }) => {
  await context.route(/wa\.me|t\.me/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  const { sheet } = await openShare(page);
  await sheet.getByRole('button', { name: 'Share to' }).click();
  const apps = page.getByRole('dialog', { name: 'Share to' });
  await expect(apps).toBeVisible();
  // First time: no "Recent".
  await expect(apps.getByRole('region', { name: 'Recent' })).toHaveCount(0);

  const popup = page.waitForEvent('popup');
  await apps.locator('[data-share-app="whatsapp"]').click();
  const opened = await popup;
  // Only the link, never the post's text.
  expect(decodeURIComponent(opened.url())).toBe(`https://wa.me/?text=${POST_LINK}`);
  await opened.close();

  await expect(apps.getByRole('region', { name: 'Recent' }).locator('[data-share-app="whatsapp"]')).toBeVisible();
  await expect(apps.getByRole('region', { name: 'All' }).locator('[data-share-app="whatsapp"]')).toHaveCount(0);

  // Back closes "Share to" only.
  await page.goBack();
  await expect(apps).toHaveCount(0);
  await expect(sheet).toBeVisible();
  // Escape too.
  await sheet.getByRole('button', { name: 'Share to' }).click();
  await expect(apps).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(apps).toHaveCount(0);
  await expect(sheet).toBeVisible();
});

test('QR code shows the author and a code, and Download saves the card as an image', async ({ page }) => {
  const { sheet } = await openShare(page);
  await sheet.getByRole('button', { name: 'QR code' }).click();
  const qr = page.getByRole('dialog', { name: 'QR code' });
  const card = qr.locator('[data-qr-card]');
  await expect(card.locator('[data-qr-name] > div')).toHaveText(['Bob Mock']);
  await expect(card.locator('[data-qr-brand]')).toHaveText('SkyReels');
  await expect(card).toContainText('@bob.mock.test');
  await expect(card.getByRole('img', { name: 'QR code' })).toBeVisible();

  const download = page.waitForEvent('download');
  await qr.getByRole('button', { name: 'Download' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('skyreels-qr-portrait.png');
  const bytes = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(bytes).subarray(1, 4).toString()).toBe('PNG');
  await expect(qr.getByRole('button', { name: 'Saved' })).toBeVisible();
  // Six times the card (the width in a PNG's header): the author's photo is 360 px wide, sharp when enlarged (owner 2027-01-01).
  expect(Buffer.concat(bytes).readUInt32BE(16)).toBe(1800);

  // What is saved is what was on screen: the same background, corner to corner (owner 2027-01-01, the photo out of focus).
  const far = await page.evaluate(async ([png, screen]) => {
    const pixels = async (src: string) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = 30; c.height = 39;
      const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0, 30, 39);
      return [[0, 20], [29, 20], [15, 0], [0, 32]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    };
    const shown = await pixels(`data:image/png;base64,${screen}`);
    const saved = await pixels(`data:image/png;base64,${png}`);
    return Math.max(...shown.flatMap((p, i) => p.map((v, k) => Math.abs(v - saved[i][k]))));
  }, [Buffer.concat(bytes), await card.screenshot()].map((b) => b.toString('base64')));
  expect(far).toBeLessThan(10);

  await qr.getByRole('button', { name: 'Back' }).click();
  await expect(qr).toHaveCount(0);
  await expect(sheet).toBeVisible();
});

test('a profile is shared as its link (a DM can only embed posts)', async ({ page }) => {
  const { state } = await openShare(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Share post' })).toHaveCount(0);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.getByRole('button', { name: 'Share' }).last().click();
  const sheet = page.getByRole('dialog', { name: 'Share profile' });
  await expect(sheet.locator('[data-share-preview]')).toContainText('@alice.mock.test');
  await sheet.locator('[data-share-person="bob.mock.test"]').click();
  await sheet.getByRole('button', { name: /^Send/ }).click();
  await expect.poll(() => sends(state).length).toBe(1);
  const link = 'https://bsky.app/profile/alice.mock.test';
  expect(sends(state)[0].body.message).toEqual({
    text: link,
    facets: [{ index: { byteStart: 0, byteEnd: link.length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: link }] }],
  });
});

test('on an Android phone, Share to opens the app itself (falls back to the web page), with only the link', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' });
  const page = await context.newPage();
  const { sheet } = await openShare(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.enable');
  const navs: string[] = [];
  cdp.on('Page.frameRequestedNavigation', (e: any) => navs.push(e.url));
  await sheet.getByRole('button', { name: 'Share to' }).click();
  await page.locator('[data-share-app="whatsapp"]').click();
  await expect.poll(() => navs[0]).toBe(
    `intent://send?text=${encodeURIComponent(POST_LINK)}#Intent;scheme=whatsapp;package=com.whatsapp;` +
    `S.browser_fallback_url=${encodeURIComponent(`https://wa.me/?text=${encodeURIComponent(POST_LINK)}`)};end`);
  await context.close();
});

// Owner 2027-01-01: "no funciona cuando el post es imagen": cdn.bsky.app lets a page show its copies but not read them.
test('the QR card of a photo post has the photo behind, and the saved one the author\'s too: read from their server', async ({ page }) => {
  const cid = (n: string) => `bafkrei${n.repeat(60)}`.slice(0, 59);
  const cdn = (kind: string, n: string) => `https://cdn.bsky.app/img/${kind}/plain/${BOB.did}/${cid(n)}@jpeg`;
  const svg = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="160"><rect width="90" height="160" fill="${color}"/></svg>`;
  const headers = { 'access-control-allow-origin': '*' }, contentType = 'image/svg+xml';
  await mockBluesky(page);
  const photo = { thumb: cdn('feed_thumbnail', 'p'), fullsize: cdn('feed_fullsize', 'p'), alt: '', aspectRatio: { width: 90, height: 160 } };
  const post = mockPost('red', { ...BOB, avatar: cdn('avatar', 'a') }, 'All red.', { $type: 'app.bsky.embed.images#view', images: [photo] });
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ headers, json: { feed: [{ post }] } }));
  // Without permission to be read, like the real one.
  await page.route(/cdn\.bsky\.app\/img\//, (r) => r.fulfill({ contentType, body: svg(r.request().url().includes('/avatar/') ? '#00f' : '#f00') }));
  // The author's server, which need not be one of Bluesky's.
  await page.route(/plc\.directory\/did/, (r) => r.fulfill({ headers, json: { service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example.com' }] } }));
  await page.route(/pds\.example\.com\/xrpc\/com\.atproto\.sync\.getBlob/, (r) => r.fulfill({ headers, contentType, body: svg(r.request().url().includes(cid('a')) ? '#00f' : '#f00') }));
  await page.goto('/');
  await expect(page.getByText('All red.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Share' }).first().click();
  await page.getByRole('dialog', { name: 'Share post' }).getByRole('button', { name: 'QR code' }).click();
  await expect(page.locator('[data-qr-card][data-ready]')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const png = Buffer.concat(await (await (await download).createReadStream()).toArray()).toString('base64');
  const [back, face] = await page.evaluate(async (src) => {
    const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 300; c.height = 387;
    const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0, 300, 387);
    return [[10, 220], [150, 150]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
  }, png);
  expect(back[0]).toBeGreaterThan(80);
  expect(back[1] + back[2]).toBeLessThan(20);
  expect(face).toEqual([0, 0, 255]);
});

// How many points differ between two pictures of the card, `height` from `top` (the card is 150 × 200 here): the edges of the
// letters may, something in another place would not pass.
const differing = (page: Page, one: Buffer, other: Buffer, top: number, height: number) => page.evaluate(async ([a, b, top, height]) => {
  const pixels = async (src: string) => {
    const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 150; c.height = 200;
    const ctx = c.getContext('2d')!; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, 150, 200);
    return ctx.getImageData(0, top, 150, height).data;
  };
  const [x, y] = [await pixels(a), await pixels(b)];
  let n = 0;
  for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) > 70) n++;
  return n / (x.length / 4);
}, [one.toString('base64'), other.toString('base64'), top, height] as const);

// Owner 2027-01-01, option 3 of docs/design/drawers/qr-post-tag.png: with only its author on it, a post's card read as a profile's.
for (const kind of ['video', 'photo', 'text'] as const) test(`the QR card of a ${kind} post says "Post by" on its top edge, and so does the saved one`, async ({ page }) => {
  await mockBluesky(page);
  const picture = 'https://img.mock.test/avatar-2.svg', aspectRatio = { width: 90, height: 160 };
  const post = mockPost('tagged', BOB, 'What it says.', {
    video: { $type: 'app.bsky.embed.video#view', cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', playlist: 'https://video.bsky.app/watch/clip/playlist.m3u8', thumbnail: picture, aspectRatio },
    photo: { $type: 'app.bsky.embed.images#view', images: [{ thumb: picture, fullsize: picture, alt: '', aspectRatio }] },
    text: undefined,
  }[kind]);
  await page.addInitScript(() => localStorage.setItem('skyreels_hide_text_only', '0'));
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill(reply({ feed: [{ post }] })));
  await page.goto('/');
  await expect(page.getByText('What it says.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Share' }).first().click();
  await page.getByRole('dialog', { name: 'Share post' }).getByRole('button', { name: 'QR code' }).click();
  const card = page.locator('[data-qr-card][data-ready]'), tag = card.locator(`[data-qr-tag="${kind}"]`);
  await expect(tag).toHaveText('Post by');
  await page.waitForTimeout(600); // the view has slid in
  // Centred, inside the card's own margin: the card is as tall as without it.
  const [box, pill] = [(await card.boundingBox())!, (await tag.boundingBox())!];
  expect(Math.abs(pill.x + pill.width / 2 - box.x - box.width / 2)).toBeLessThan(1);
  expect(pill.y).toBeGreaterThan(box.y + 5);
  expect(Math.round(box.height)).toBe(393); // 20 + 260 + 13 + 46 + 8 + 28 + 18
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const png = Buffer.concat(await (await (await download).createReadStream()).toArray());
  const shot = await card.screenshot();
  if (process.env.QR_OUT) for (const [n, b] of [['saved', png], ['screen', shot]] as const) (await import('fs')).writeFileSync(`${process.env.QR_OUT}/${kind}-${n}.png`, b);
  // The pill below the white box's edge (the screenshot starts up to a pixel off, which would count that whole line).
  expect(await differing(page, png, shot, 12, 4)).toBeLessThan(0.05);
  await tag.evaluate((el) => { el.style.visibility = 'hidden'; });
  expect(await differing(page, png, await card.screenshot(), 12, 4)).toBeGreaterThan(0.15);
});

test('the QR card of a profile has no "Post by"', async ({ page }) => {
  await openShare(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Share post' })).toHaveCount(0);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.getByRole('button', { name: 'Share' }).last().click();
  await page.getByRole('dialog', { name: 'Share profile' }).getByRole('button', { name: 'QR code' }).click();
  await expect(page.locator('[data-qr-card][data-ready]')).toBeVisible();
  await expect(page.locator('[data-qr-tag]')).toHaveCount(0);
});

// Owner 2027-01-01, option "C" (docs/design/drawers/qr-mix.png).
for (const [what, displayName, handle, lines] of [
  ['a long name and username', 'Lucía Fernández Fotografía', 'lucia-fernandez.photography.social', 2],
  ['one endless word', 'Supercalifragilisticoespialidosoooooooo', 'a-really-endless-username-that-never-stops.photography.example.social', 2],
  ['emojis and no photo', 'Kai 👨‍👩‍👧 🌊', 'kai.photo', 1],
  ['Arabic', 'نورا للتصوير', 'nora.test', 1],
] as [string, string, string, number][]) test(`the QR card with ${what}: nothing is cut, and the saved one is the same`, async ({ page }) => {
  await mockBluesky(page);
  const post = mockPost('words', { ...BOB, displayName, handle, ...(what.includes('no photo') && { avatar: undefined }) }, 'Long words.', { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/avatar-2.svg', fullsize: 'https://img.mock.test/avatar-2.svg', alt: '', aspectRatio: { width: 90, height: 160 } }] });
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (r) => r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill(reply({ feed: [{ post }] })));
  await page.goto('/');
  await expect(page.getByText('Long words.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Share' }).first().click();
  await page.getByRole('dialog', { name: 'Share post' }).getByRole('button', { name: 'QR code' }).click();
  const card = page.locator('[data-qr-card][data-ready]');
  await expect(card).toBeVisible();
  await expect(card.locator('[data-qr-name] > div')).toHaveCount(lines);
  await page.waitForTimeout(600); // the view has slid in
  const over = await card.evaluate((el) => {
    const right = el.getBoundingClientRect().right - 20 + 1;
    const ends = [...el.querySelectorAll('[data-qr-name] > div, [data-qr-handle]')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().right; });
    return Math.max(...ends) - right;
  });
  expect(over).toBeLessThan(0);
  // The name is centred under the code.
  const aside = await card.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return Math.max(...[...el.querySelectorAll('[data-qr-name] > div')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); const b = r.getBoundingClientRect(); return Math.abs(b.left + b.right - box.left - box.right) / 2; }));
  });
  expect(aside).toBeLessThan(2);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const png = Buffer.concat(await (await (await download).createReadStream()).toArray());
  const shot = await card.screenshot();
  if (process.env.QR_OUT) for (const [n, b] of [['saved', png], ['screen', shot]] as const) (await import('fs')).writeFileSync(`${process.env.QR_OUT}/${handle.slice(0, 9)}-${n}.png`, b);
  const differ = await differing(page, png, shot, 144, 56); // the words
  expect(differ).toBeLessThan(0.035); // the screenshot starts up to a pixel off
});

test('the QR card shows its final background from the first frame', async ({ page }) => {
  const { sheet } = await openShare(page);
  await page.evaluate(() => {
    const seen: string[] = ((window as any).qrColors = []);
    const tick = () => {
      const card = document.querySelector<HTMLElement>('[data-qr-card]');
      if (card && parseFloat(getComputedStyle(card).opacity) > 0 && !seen.includes(card.style.background)) seen.push(card.style.background);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await sheet.getByRole('button', { name: 'QR code' }).click();
  await expect(page.locator('[data-qr-card][data-ready]')).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as any).qrColors)).toHaveLength(1);
});

// Owner 2026-12-16: "Translate" opened Google Translate empty. The post's text goes with it, and is copied too.
test("the post menu's Translate opens Google Translate with the post's text, and copies it", async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockBluesky(page);
  await page.addInitScript(() => { (window as any).__opened = []; window.open = ((url: string) => { (window as any).__opened.push(url); return null; }) as any; });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('[data-active]').getByRole('button', { name: 'More options' }).first().click();
  await page.getByText('Translate', { exact: true }).click();
  const opened: string[] = await page.evaluate(() => (window as any).__opened);
  expect(opened).toHaveLength(1);
  const url = new URL(opened[0]);
  expect(url.hostname).toBe('translate.google.com');
  expect(url.searchParams.get('text')).toContain('A portrait photo with a caption');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('A portrait photo with a caption');
});
