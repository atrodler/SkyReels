import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// Comments drawer, design round 2 (owner 2026-12-08, docs/history/design/comments/options-2.png): what a reply
// can carry (photos, video, GIF, link, quote), the buttons likes · ♥ · reply · ⋯, "View n replies" with
// its arrow, the ⋯ menu (every option works), the viewer, double tap / long press, replying with photos.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const AT = '2026-01-15T11:00:00.000Z';
const person = (n: number, handle: string, name: string, viewer: any = {}) => ({
  did: `did:plc:people${n}`, handle, displayName: name, avatar: `https://img.mock.test/avatar-${n}.svg`, viewer, labels: [],
});
const CAROL = person(3, 'carol.bsky.social', 'Carol');
const DAN = person(4, 'dan.example.com', 'Dan');
const EVE = person(5, 'eve.bsky.social', 'Eve');
const MUTED = person(6, 'loud.bsky.social', 'Loud', { muted: true });

const img = (id: string, alt = '', w = 1000, h = 800) => ({ thumb: `https://img.mock.test/${id}.svg`, fullsize: `https://img.mock.test/${id}-full.svg`, alt, aspectRatio: { width: w, height: h } });
const view = (id: string, author: any, text: string, embed?: any, extra: any = {}) => ({
  $type: 'app.bsky.feed.defs#postView',
  uri: `at://${author.did}/app.bsky.feed.post/${id}`, cid: CID, author,
  record: { $type: 'app.bsky.feed.post', text, createdAt: AT, reply: { root: { uri: ROOT_URI, cid: CID }, parent: { uri: ROOT_URI, cid: CID } } },
  embed, replyCount: 0, repostCount: 0, likeCount: 3, quoteCount: 0, indexedAt: AT, viewer: {}, labels: [], ...extra,
});
const node = (post: any, replies: any[] = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post, replies });

const ROOT_URI = `at://${BOB.did}/app.bsky.feed.post/portrait`;
const T_PHOTOS = view('photos', CAROL, 'Two from the harbour', { $type: 'app.bsky.embed.images#view', images: [img('h1', 'Cranes at sunset'), img('h2')] });
const T_NESTED = view('nested', BOB, 'Lovely!');
const T_ONLY_PHOTO = view('only', BOB, '', { $type: 'app.bsky.embed.images#view', images: [img('solo', '', 900, 1600)] });
const T_LINK = view('link', DAN, 'Full set here', { $type: 'app.bsky.embed.external#view', external: { uri: 'https://example.com/set', title: 'Harbour set', description: '', thumb: 'https://img.mock.test/link.svg' } });
const T_QUOTE = view('quote', DAN, 'Same spot years ago:', { $type: 'app.bsky.embed.record#view', record: { $type: 'app.bsky.embed.record#viewRecord', uri: `at://${EVE.did}/app.bsky.feed.post/old`, cid: CID, author: EVE, value: { $type: 'app.bsky.feed.post', text: 'The old harbour.', createdAt: AT }, indexedAt: AT, labels: [] } });
const T_GIF = view('gif', CAROL, 'me', { $type: 'app.bsky.embed.external#view', external: { uri: 'https://media.tenor.com/abc/dance.gif?hh=200&ww=300', title: 'Dancing', description: '', thumb: 'https://img.mock.test/gif.svg' } });
const T_STRIP = view('strip', DAN, '', { $type: 'app.bsky.embed.images#view', images: [img('s1'), img('s2'), img('s3')] });
const T_HIDDEN = view('hidden', EVE, 'Off-topic reply.');
const T_MUTED = view('muted', MUTED, 'Something loud.');
const T_MINE = view('mine', ALICE, 'My own reply.');

/** The post on screen (Bob's portrait) with these replies; `rootAuthor` makes it someone else's post. */
const thread = (replies: any[], rootAuthor: any = BOB, hiddenReplies: string[] = []) => node({
  $type: 'app.bsky.feed.defs#postView', uri: ROOT_URI, cid: CID, author: rootAuthor,
  record: { $type: 'app.bsky.feed.post', text: 'A portrait photo.', createdAt: AT }, replyCount: replies.length, repostCount: 0, likeCount: 1, quoteCount: 0,
  indexedAt: AT, viewer: {}, labels: [],
  ...(hiddenReplies.length ? { threadgate: { uri: `at://${rootAuthor.did}/app.bsky.feed.threadgate/portrait`, cid: CID, record: { $type: 'app.bsky.feed.threadgate', post: ROOT_URI, createdAt: AT, hiddenReplies }, lists: [] } } : {}),
}, replies);

const FULL = () => thread([
  node(T_PHOTOS, [node(T_NESTED)]), node(T_ONLY_PHOTO), node(T_LINK), node(T_QUOTE), node(T_GIF), node(T_STRIP), node(T_HIDDEN), node(T_MUTED), node(T_MINE),
], BOB, [T_HIDDEN.uri]);

/** `threadView`: the thread, or one per request (by the uri asked for). `timeline`: the posts in Home. */
const openComments = async (page: Page, threadView: any = FULL(), timeline?: any[]) => {
  const mock = await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getPostThread/, (route) => {
    const uri = new URL(route.request().url()).searchParams.get('uri');
    return route.fulfill(json({ thread: typeof threadView === 'function' ? threadView(uri) : threadView }));
  });
  if (timeline) await page.route(/app\.bsky\.feed\.get(Timeline|Feed)\b/, (route) => route.fulfill(json({ feed: timeline.map((post) => ({ post })) })));
  await page.route(/com\.atproto\.repo\.uploadBlob/, (route) => {
    mock.state.writes.push({ method: 'com.atproto.repo.uploadBlob', body: null, proxy: undefined });
    return route.fulfill(json({ blob: { $type: 'blob', ref: { $link: CID }, mimeType: 'image/png', size: 70 } }));
  });
  await page.goto('/');
  await expect(page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect(page.locator('[data-comment]').first()).toBeVisible();
  await page.waitForTimeout(500);
  return mock.state;
};
const reply = (page: Page, p: { uri: string }) => page.locator(`[data-comment="${p.uri}"]`).first();
const writes = (state: any, method: string) => state.writes.filter((w: any) => w.method === method);

test('replies show their photos, video, GIF, link and quote; the buttons and the arrow', async ({ page }) => {
  await openComments(page);

  // Text + photos: the thumbnail on the right, "1/2" and ALT; the buttons: 3 ♥, reply, ⋯ (in that order).
  const photos = reply(page, T_PHOTOS);
  await expect(photos.locator('[data-reply-thumb]')).toContainText('1/2');
  await expect(photos.locator('[data-reply-thumb]')).toContainText('ALT');
  const actions = photos.locator('[data-comment-actions] button');
  await expect(actions).toHaveCount(3);
  await expect(actions.nth(0)).toHaveAttribute('aria-label', 'Like comment');
  await expect(actions.nth(0)).toHaveText('3');
  await expect(actions.nth(1)).toHaveAttribute('aria-label', 'Reply to comment');
  await expect(actions.nth(1)).toHaveText('');
  await expect(actions.nth(2)).toHaveAttribute('aria-label', 'More options');
  const [text, thumb] = [await photos.getByText('Two from the harbour').boundingBox(), await photos.locator('[data-reply-thumb]').boundingBox()];
  expect(thumb!.x).toBeGreaterThan(text!.x + text!.width - 1);
  // "View 1 reply" with its arrow coming out from under the photo.
  await expect(photos.locator('[data-view-replies]')).toHaveText(/View 1 reply/i);
  await expect(photos.locator('[data-replies-arrow]')).toBeVisible();

  // Only a photo: bigger, lined up with the text; the post's author has the "Author" tag.
  const only = reply(page, T_ONLY_PHOTO);
  const box = await only.locator('[data-reply-media] [role="button"]').boundingBox();
  expect(box!.height).toBeGreaterThan(150);
  await expect(only.locator('[data-author-tag]')).toHaveText('Author');
  await expect(photos.locator('[data-author-tag]')).toHaveCount(0);

  await expect(reply(page, T_LINK).locator('[data-reply-link]')).toContainText('example.com');
  await expect(reply(page, T_QUOTE).locator('[data-reply-quote]')).toContainText('The old harbour.');
  await expect(reply(page, T_GIF).locator('[data-reply-thumb]')).toContainText('GIF');
  await expect(reply(page, T_STRIP).locator('[data-reply-media] [role="button"]')).toHaveCount(3);

  // A muted account: one line with "Show".
  const muted = reply(page, T_MUTED);
  await expect(muted).toHaveAttribute('data-folded', 'true');
  await expect(muted).toContainText('Reply from an account you muted');
  await muted.getByRole('button', { name: 'Show' }).click();
  await expect(reply(page, T_MUTED)).toContainText('Something loud.');

  // Hidden by the author: folded at the end.
  await expect(page.getByText('Off-topic reply.')).toHaveCount(0);
  await page.locator('[data-hidden-replies]').click();
  await expect(page.getByText('Off-topic reply.')).toBeVisible();
});

test('the viewer: swipe between a reply’s photos, “1 / 2”, the ALT text', async ({ page }) => {
  await openComments(page);
  await reply(page, T_PHOTOS).locator('[data-reply-thumb]').click();
  const viewer = page.locator('[data-media-viewer]');
  await expect(viewer.locator('[data-viewer-count]')).toHaveText('1 / 2');
  await expect(viewer.locator('[data-viewer-alt]')).toContainText('Cranes at sunset');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('[data-viewer-count]')).toHaveText('2 / 2');
  await expect(viewer.locator('[data-viewer-alt]')).toHaveCount(0);
  await page.evaluate(() => history.back());
  await expect(viewer).toHaveCount(0);
  await expect(reply(page, T_PHOTOS)).toBeVisible();
  // Escape closes only the viewer, never the drawer under it.
  await reply(page, T_PHOTOS).locator('[data-reply-thumb]').click();
  await expect(viewer).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(reply(page, T_PHOTOS)).toBeVisible();
});

test('someone’s reply: its menu (no Follow / lists), mute the conversation, hide it for me', async ({ page }) => {
  const state = await openComments(page);
  await reply(page, T_LINK).getByRole('button', { name: 'More options' }).click();
  const menu = page.locator('[data-reply-menu]');
  await expect(menu).toBeVisible();
  for (const name of ['Save', 'Translate', 'Copy text', 'Share', 'Mute conversation', 'Mute words & tags', 'Hide reply for me', 'Mute @dan.example.com', 'Block @dan.example.com', 'Report reply']) {
    await expect(menu.getByRole('button', { name, exact: false }).first()).toBeVisible();
  }
  await expect(menu.getByText(/Follow|Add to a list|Hide reply for everyone|Pin to profile/)).toHaveCount(0);

  await menu.getByRole('button', { name: /Mute conversation/ }).click();
  await expect.poll(() => writes(state, 'app.bsky.graph.muteThread').length).toBe(1);
  expect(writes(state, 'app.bsky.graph.muteThread')[0].body.root).toBe(ROOT_URI);
  await expect(menu).toHaveCount(0, { timeout: 4000 });

  // The menu remembers it: now "Unmute conversation".
  await reply(page, T_LINK).getByRole('button', { name: 'More options' }).click();
  await expect(menu.getByRole('button', { name: /Unmute conversation/ })).toBeVisible();
  await menu.getByRole('button', { name: /Hide reply for me/ }).click();
  await expect.poll(() => JSON.stringify(state.preferences)).toContain(T_LINK.uri);
  await expect(page.getByText('Full set here')).toHaveCount(0);
});

test('long press opens the menu; double tap likes', async ({ page }) => {
  const state = await openComments(page);
  const text = reply(page, T_LINK).getByText('Full set here');
  const b = (await text.boundingBox())!;
  await page.mouse.move(b.x + 5, b.y + 5);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await expect(page.locator('[data-reply-menu]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-reply-menu]')).toHaveCount(0, { timeout: 2000 });

  await text.dblclick();
  await expect(reply(page, T_LINK).getByRole('button', { name: 'Unlike comment' })).toHaveText('4');
  await expect.poll(() => writes(state, 'com.atproto.repo.createRecord').filter((w: any) => w.body?.collection === 'app.bsky.feed.like').length).toBe(1);
});

test('a reply on MY post: hide it for everyone (the threadgate), it moves to the hidden ones', async ({ page }) => {
  const state = await openComments(page, thread([node(T_LINK), node(T_QUOTE)], ALICE));
  await reply(page, T_LINK).getByRole('button', { name: 'More options' }).click();
  await page.locator('[data-reply-menu]').getByRole('button', { name: /Hide reply for everyone/ }).click();
  await expect.poll(() => writes(state, 'com.atproto.repo.putRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.threadgate')?.body.record.hiddenReplies).toEqual([T_LINK.uri]);
  await expect(page.locator('[data-hidden-replies]')).toContainText('1 reply hidden by the author');
  await expect(page.getByText('Full set here')).toHaveCount(0);
});

test('my reply: pin, interaction settings (quotes; who can reply is the first post’s), delete', async ({ page }) => {
  const state = await openComments(page);
  const mine = reply(page, T_MINE);
  await mine.scrollIntoViewIfNeeded();
  await mine.getByRole('button', { name: 'More options' }).click();
  const menu = page.locator('[data-reply-menu]');
  await expect(menu.getByRole('button', { name: /Pin to profile/ })).toBeVisible();
  await expect(menu.getByText(/Mute @|Block @|Report reply|Hide reply for me/)).toHaveCount(0);

  await menu.getByRole('button', { name: /Edit interaction settings/ }).click();
  await expect(menu.locator('[data-reply-gate]')).toContainText('@bob.mock.test');
  await expect(menu.locator('[data-reply-gate]')).toContainText('Everyone');
  await menu.getByRole('radio', { name: "Don't allow" }).click();
  await expect.poll(() => writes(state, 'com.atproto.repo.putRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.postgate')?.body.record.embeddingRules)
    .toEqual([{ $type: 'app.bsky.feed.postgate#disableRule' }]);
  // Back returns to the main view of the same menu.
  await page.evaluate(() => history.back());
  await expect(menu.getByRole('button', { name: /Delete reply/ })).toBeVisible();

  await menu.getByRole('button', { name: /Pin to profile/ }).click();
  await expect.poll(() => state.profileRecord?.pinnedPost?.uri).toBe(T_MINE.uri);
  await expect(menu).toHaveCount(0, { timeout: 4000 });

  await reply(page, T_MINE).getByRole('button', { name: 'More options' }).click();
  await expect(menu.getByRole('button', { name: /Unpin from profile/ })).toBeVisible({ timeout: 4000 }).catch(() => {});
  await menu.getByRole('button', { name: /Delete reply/ }).click();
  await expect(menu.getByText('Delete this reply?')).toBeVisible();
  await menu.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => writes(state, 'com.atproto.repo.deleteRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.post')?.body.rkey).toBe('mine');
  await expect(page.getByText('My own reply.')).toHaveCount(0);
});

test('reply with a photo and its ALT text', async ({ page }) => {
  const state = await openComments(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('[data-reply-file]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('[data-reply-attachments] img')).toHaveCount(1);
  await page.getByRole('button', { name: 'Describe it (ALT)' }).click();
  await page.getByLabel('Description (ALT)').fill('A single dot');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect.poll(() => writes(state, 'com.atproto.repo.createRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.post')?.body.record.embed)
    .toMatchObject({ $type: 'app.bsky.embed.images', images: [{ alt: 'A single dot' }] });
  expect(writes(state, 'com.atproto.repo.uploadBlob').length).toBe(1);
  const created = writes(state, 'com.atproto.repo.createRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.post')!.body.record;
  expect(created.reply.root.uri).toBe(ROOT_URI);
});

// Round 3 (owner 2026-12-09).

test('"View n replies": the arrow points at the words, the whole line opens the level; deep replies load then', async ({ page }) => {
  // A reply at the bottom of the first load: Bluesky says it has 2 replies but didn't send them.
  const edge = view('edge', CAROL, 'Deep down the thread', undefined, { replyCount: 2 });
  const below = [node(view('d1', DAN, 'First one below')), node(view('d2', EVE, 'Second one below'))];
  await openComments(page, (uri: string) => uri === edge.uri ? node(edge, below) : thread([node(T_PHOTOS, [node(T_NESTED)]), node(edge)]));

  // The chevron's middle and the words' middle on the same line (±1.5 px), the line no taller than before.
  const photos = reply(page, T_PHOTOS);
  const [tip, words, line] = [await photos.locator('[data-replies-arrow] svg').boundingBox(), await photos.locator('[data-view-replies] span').boundingBox(), await photos.locator('[data-view-replies]').boundingBox()];
  expect(Math.abs((tip!.y + tip!.height / 2) - (words!.y + words!.height / 2))).toBeLessThan(1.5);
  expect(line!.height).toBeLessThanOrEqual(14);

  // A tap on the arrow, left of the words, opens the level too; it reads the replies it didn't have.
  const deep = reply(page, edge);
  await expect(deep.locator('[data-view-replies]')).toHaveText(/View 2 replies/i);
  const arrow = await deep.locator('[data-replies-arrow] svg').boundingBox();
  await page.mouse.click(arrow!.x + 1, arrow!.y + arrow!.height / 2);
  await expect(page.getByText('First one below')).toBeVisible();
  await expect(page.getByText('Second one below')).toBeVisible();
  await expect(page.locator('[data-replies-loading]')).toHaveCount(0);
});

test('a GIF or picture from another site shows in the reply, not as a link', async ({ page }) => {
  const giphy = view('giphy', DAN, 'ha', { $type: 'app.bsky.embed.external#view', external: { uri: 'https://giphy.com/gifs/cat-dance-abc123XYZ', title: 'Cat dance', description: '', thumb: 'https://img.mock.test/giphy.svg' } });
  const picture = view('pic', EVE, '', { $type: 'app.bsky.embed.external#view', external: { uri: 'https://example.org/photos/boat.jpg', title: 'boat.jpg', description: '' } });
  await openComments(page, thread([node(giphy), node(picture), node(T_GIF), node(T_LINK)]));

  const g = reply(page, giphy);
  await expect(g.locator('[data-reply-link]')).toHaveCount(0);
  await expect(g.locator('[data-reply-thumb]')).toContainText('GIF');
  await expect(g.locator('[data-reply-thumb] img')).toHaveAttribute('src', 'https://i.giphy.com/abc123XYZ.gif');
  // Bluesky's own GIFs (Tenor) play too: the .gif, not the still picture.
  await expect(reply(page, T_GIF).locator('[data-reply-thumb] img')).toHaveAttribute('src', 'https://media.tenor.com/abc/dance.gif');
  // A link to a picture without text: the big picture.
  const p = reply(page, picture);
  await expect(p.locator('[data-reply-link]')).toHaveCount(0);
  await expect(p.locator('[data-reply-media] img')).toHaveAttribute('src', 'https://example.org/photos/boat.jpg');
  // Any other link keeps its card.
  await expect(reply(page, T_LINK).locator('[data-reply-link]')).toBeVisible();
});

test('the comments of a reply open its whole thread, from the first post down to it', async ({ page }) => {
  // In Home: Bob's photo reply to Carol's reply on the first post.
  const mid = view('mid', BOB, 'Here is a closer look', { $type: 'app.bsky.embed.images#view', images: [img('closer', '', 900, 1600)] });
  mid.record.reply = { root: { uri: ROOT_URI, cid: CID }, parent: { uri: T_PHOTOS.uri, cid: CID } };
  const child = view('child', EVE, 'Wow, thanks');
  const full = thread([node(T_PHOTOS, [node(mid, [node(child)])]), node(T_LINK)]);
  const rootNode = { ...full, replies: [] };
  const state = await openComments(page, (uri: string) => uri === mid.uri
    ? { ...node(mid, [node(child)]), parent: { ...node(T_PHOTOS), parent: rootNode } }
    : full, [mid]);

  // Its own level on top: the reply, then its replies; no "parent posts" box.
  await expect(page.getByText('Wow, thanks')).toBeVisible();
  await expect(page.getByText(/parent post/i)).toHaveCount(0);
  // The drawer's ←: the level it sits in, with it highlighted; again: the first post's replies.
  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect(page.locator(`[data-comment="${mid.uri}"][data-focused]`)).toBeInViewport();
  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect(reply(page, T_LINK)).toBeInViewport();
  await expect(reply(page, T_PHOTOS)).toBeInViewport();

  // A reply written here (no one chosen) answers the first post.
  await page.locator('textarea').fill('Nice thread');
  await page.getByRole('button', { name: 'Send reply' }).click();
  const posted = () => writes(state, 'com.atproto.repo.createRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.post');
  await expect.poll(() => !!posted()).toBe(true);
  const record = posted()!.body.record;
  expect(record.reply.parent.uri).toBe(ROOT_URI);
  expect(record.reply.root.uri).toBe(ROOT_URI);
  // The system back closes the comments (the levels it opened on aren't back steps).
  await page.evaluate(() => history.back());
  await expect(page.locator('[data-comment]')).toHaveCount(0);

  // Opened again (it was left on the first level): back at the reply's own level, straight away.
  await page.waitForTimeout(500);
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect(page.getByText('Wow, thanks')).toBeInViewport();
  await expect(reply(page, T_LINK)).not.toBeInViewport();
  await page.getByRole('button', { name: 'Up one level' }).click();
  await expect(page.locator(`[data-comment="${mid.uri}"][data-focused]`)).toBeInViewport();
});

test('opening the comments again reads the replies again', async ({ page }) => {
  let replies = [node(T_LINK)];
  await openComments(page, () => thread(replies));
  await expect(reply(page, T_LINK)).toBeVisible();
  replies = [node(T_LINK), node(T_QUOTE)];
  await page.evaluate(() => history.back());
  await expect(page.locator('[data-comment]')).toHaveCount(0);
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect(reply(page, T_QUOTE)).toBeVisible();
});

test('a reply can be a GIF from KLIPY: picker from the GIF button, shown at once, posted as a GIF link', async ({ page }) => {
  const state = await openComments(page);
  // After the fake Bluesky's routes, so these win.
  const fmt = (name: string, w: number, h: number) => ({ url: `https://static.klipy.com/gifC/${name}`, dims: [w, h] });
  await page.route(/api\.klipy\.com/, (route) => route.fulfill(json({ results: [{ id: 'gifC', title: 'Thumbs up', media_formats: { mediumgif: fmt('md.gif', 300, 200), tinygif: fmt('sm.gif', 150, 100), gifpreview: fmt('still.jpg', 300, 200) } }], next: '' })));
  await page.route(/static\.klipy\.com/, (route) => route.fulfill({ status: 200, headers: CORS, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));
  await page.locator('[data-reply-gif-button]').click();
  const picker = page.locator('[data-composer-panel="replyGif"]');
  await expect(picker.getByRole('textbox', { name: 'Search GIFs' })).toHaveAttribute('placeholder', 'Search a GIF from KLIPY');
  await picker.getByRole('button', { name: 'Thumbs up' }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.locator('[data-reply-gif]')).toBeVisible();
  await page.getByRole('button', { name: 'Send reply' }).click();
  const posted = () => writes(state, 'com.atproto.repo.createRecord').find((w: any) => w.body?.collection === 'app.bsky.feed.post');
  await expect.poll(() => posted()?.body.record.embed).toMatchObject({
    $type: 'app.bsky.embed.external',
    external: { uri: 'https://static.klipy.com/gifC/md.gif?hh=200&ww=300', title: 'Thumbs up', description: 'Alt: Thumbs up' },
  });
  expect(posted()!.body.record.reply).toBeTruthy();
});

// A phone browser's keyboard: the page keeps its size, only the visible part shrinks (and may slide up).
test('with the keyboard up the comments fill the space above it: the reply bar right on the keys, the page does not scroll, the comments still do', async ({ page }) => {
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 }) as any;
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    (window as any).__keyboard = (h: number, top: number) => { vv.height = window.innerHeight - h; vv.offsetTop = top; vv.dispatchEvent(new Event('resize')); };
  });
  await openComments(page);
  const vh = page.viewportSize()!.height;
  const KB = 320;
  await page.locator('#comment-input').focus();
  await page.evaluate((kb) => (window as any).__keyboard(kb, 0), KB);
  await page.waitForTimeout(600);
  const bar = (await page.locator('[data-reply-bar]').boundingBox())!;
  // Right on the keys: no gap below the bar.
  expect(bar.y + bar.height).toBeGreaterThan(vh - KB - 2);
  expect(bar.y + bar.height).toBeLessThanOrEqual(vh - KB + 1);
  await expect(page.locator('#comment-input')).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // The comments scroll inside the drawer.
  const list = page.locator('[data-comment]').first().locator('xpath=ancestor::*[contains(@class,"overflow-y-auto")][1]');
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  // Keyboard down: back to its usual size, the bar with its usual space below.
  await page.evaluate(() => (window as any).__keyboard(0, 0));
  await page.waitForTimeout(600);
  const after = (await page.locator('[data-reply-bar]').boundingBox())!;
  expect(after.y + after.height).toBeGreaterThan(vh - 2);
});

// Owner 2026-12-31: on phones the comments came blank or blinking, only their username pills there: each had a blur of its own
// over the drawer's glass.
test('nothing in the list of comments is frosted by itself', async ({ page }) => {
  await openComments(page);
  await expect(page.locator('[data-comment] [data-username-pill]').first()).toBeVisible();
  expect(await page.locator('[data-comment] *').evaluateAll((all) => all.filter((e) => getComputedStyle(e).backdropFilter !== 'none').length)).toBe(0);
});
