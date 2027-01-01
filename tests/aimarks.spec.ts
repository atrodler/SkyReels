import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockBluesky, mockPost, ALICE, BOB } from './mockBluesky';

// "Made with AI" (owner 2027-01-01, docs/design/feed/ai-*.png): the tag by itself, why, and "Check for AI". The files are
// really signed (tests/fixtures/ai, by a made-up company) and really checked; only the list of known makers is the test's.

const cidOf = (name: string) => `bafkrei${name.replace(/[^a-z]/g, '')}${'a'.repeat(52)}`.slice(0, 59);
const FILES = ['ai-all.webp', 'ai-parts.jpg', 'ai-unproved.jpg', 'camera.jpg', 'plain.jpg'];
const file = (name: string) => readFileSync(new URL(`./fixtures/ai/${name}`, import.meta.url));
const photos = (did: string, ...names: string[]) => ({ $type: 'app.bsky.embed.images#view', images: names.map((n) => {
  const url = (size: string) => `https://cdn.bsky.app/img/${size}/plain/${did}/${cidOf(n)}@jpeg`;
  return { thumb: url('feed_thumbnail'), fullsize: url('feed_fullsize'), alt: '', aspectRatio: { width: 300, height: 400 } };
}) });
const tagged = (post: any, tag: string) => {
  const at = post.record.text.indexOf(`#${tag}`);
  post.record.facets = [{ index: { byteStart: at, byteEnd: at + tag.length + 1 }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag }] }];
  return post;
};
const open = async (page: Page, posts: any[], { server = 200, pds = '' } = {}) => {
  const seen = { reads: [] as string[], proofs: 0 };
  await mockBluesky(page, { runningClock: true });
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route(/app\.bsky\.feed\.(getTimeline|getFeed)\b/, (route) => route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ headers, json: { feed: posts.map((post) => ({ post })) } }));
  await page.route(/cdn\.bsky\.app\/img\//, (route) => route.fulfill({ headers, contentType: 'image/jpeg', body: file('plain.jpg') }));
  if (pds) await page.route(/plc\.directory\/did/, (route) => route.fulfill({ headers, json: { service: [{ id: '#atproto_pds', serviceEndpoint: pds }] } }));
  await page.route(/com\.atproto\.sync\.getBlob/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const name = FILES.find((n) => cidOf(n) === new URL(route.request().url()).searchParams.get('cid'))!;
    const range = route.request().headers().range?.match(/bytes=(\d+)-(\d+)/);
    seen.reads.push(`${name} ${range ? 'part' : 'whole'}`);
    if (server !== 200) return route.fulfill({ status: server, headers, json: {} });
    const body = file(name), contentType = name.endsWith('webp') ? 'image/webp' : 'image/jpeg';
    if (!range) return route.fulfill({ headers, contentType, body });
    if (+range[1] >= body.length) return route.fulfill({ status: 416, headers });
    return route.fulfill({ status: 206, headers, contentType, body: body.subarray(+range[1], +range[2] + 1) });
  });
  await page.route(/c2pa-trust-list.*\.pem/, (route) => { seen.proofs++; return route.fulfill({ body: file('test-trust.pem') }); });
  await page.goto('/');
  await expect(page.getByText(posts[0].record.text.split(' #')[0]).first()).toBeVisible();
  return seen;
};
const pill = (page: Page) => page.locator('[data-active] [data-ai-pill]').first();
const drawer = (page: Page) => page.locator('[data-ai-drawer]');
const check = async (page: Page) => {
  await page.locator('[data-active]').getByRole('button', { name: /^(More|Post) options|^More$/ }).first().click();
  await page.locator('[data-ai-check]').click();
};
/** After `open`. The detector, answering what a test says instead of looking (in the built app its file is /assets/aiGuessWorker-….js). */
const detectorSays = (page: Page, scores: number[], wait = 0) => page.route(/\/assets\/aiGuessWorker.*\.js/, (route) => route.fulfill({ contentType: 'text/javascript',
  body: `const s = ${JSON.stringify(scores)}; onmessage = ({ data }) => { if (!data.model) setTimeout(() => postMessage({ score: s.shift() }), ${wait}); };` }));
const look = (page: Page) => page.locator('[data-ai-look]');
/** To the next post, as a finished swipe leaves it. */
const next = (page: Page) => page.locator('div.overflow-y-scroll.snap-y').first().evaluate((el) => { el.scrollTop += el.clientHeight; });
const back = (page: Page) => page.evaluate(() => { const w = window as any; if (w.__skyBack) w.__skyBack(); else history.back(); });

test('a signed mark: the tag comes by itself beside the social pill; a tap says who signed it, back closes', async ({ page }) => {
  const seen = await open(page, [mockPost('made', BOB, 'A city that never was.', photos(BOB.did, 'ai-all.webp'))]);
  await expect(pill(page)).toHaveAttribute('data-ai-pill', 'mark');
  await expect(pill(page)).toHaveText('AI');
  const [ai, social] = await Promise.all([pill(page).boundingBox(), page.locator('[data-active] [data-social-pill]').first().boundingBox()]);
  expect(Math.abs(ai!.y - social!.y)).toBeLessThan(1);
  expect(ai!.height).toBe(social!.height);
  expect(ai!.x).toBeGreaterThan(social!.x + social!.width);
  await pill(page).click();
  await expect(drawer(page)).toBeInViewport();
  for (const words of ['Made with AI', 'Example Image Tool', 'Example Company']) await expect(drawer(page)).toContainText(words);
  await page.waitForTimeout(500);
  await back(page);
  await expect(drawer(page)).toHaveCount(0);
  expect(seen.proofs).toBe(1);
});

test('parts of it made with AI: the same tag, the drawer says so', async ({ page }) => {
  await open(page, [mockPost('parts', BOB, 'The whale came later.', photos(BOB.did, 'ai-parts.jpg'))]);
  await pill(page).click();
  await expect(drawer(page)).toContainText('Parts made with AI');
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
});

test('no proof, no tag: a plain photo, a camera\'s signed one and an unknown signature; nothing heavy is read for the first two', async ({ page }) => {
  const seen = await open(page, [mockPost('plain', BOB, 'Early walk.', photos(BOB.did, 'plain.jpg')), mockPost('camera', ALICE, 'From my camera.', photos(ALICE.did, 'camera.jpg')), mockPost('claim', BOB, 'Who signed this.', photos(BOB.did, 'ai-unproved.jpg'))]);
  await expect.poll(() => seen.reads.length).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  expect(seen.reads).toEqual(['plain.jpg part']);
  await next(page);
  await expect.poll(() => seen.reads).toContain('camera.jpg whole');
  await page.waitForTimeout(600);
  expect(seen.proofs).toBe(0);
  await next(page);
  await expect.poll(() => seen.proofs).toBe(1);
  await page.waitForTimeout(1200);
  await expect(page.locator('[data-ai-pill]')).toHaveCount(0);
});

test('the author\'s hashtag: the same tag with a person, and the drawer says it is their word', async ({ page }) => {
  await open(page, [tagged(mockPost('says', BOB, 'Night garden. #aiart', photos(BOB.did, 'plain.jpg')), 'aiart')]);
  await expect(pill(page)).toHaveAttribute('data-ai-pill', 'author');
  await pill(page).click();
  await expect(drawer(page)).toContainText('The author says it’s AI');
  await expect(drawer(page)).toContainText('#aiart');
});

test('"Check for AI": every picture, whole; what it finds stays as the post\'s tag', async ({ page }) => {
  const seen = await open(page, [mockPost('four', BOB, 'Three pictures.', photos(BOB.did, 'plain.jpg', 'camera.jpg', 'ai-all.webp'))]);
  await page.waitForTimeout(1200);
  await expect(page.locator('[data-ai-pill]')).toHaveCount(0);
  await check(page);
  await expect(drawer(page)).toBeInViewport();
  await expect(drawer(page)).toContainText('1 of 3 pictures');
  expect(seen.reads).toEqual(['plain.jpg part', 'plain.jpg whole', 'camera.jpg whole', 'ai-all.webp whole']);
  await page.waitForTimeout(500);
  await back(page);
  await expect(drawer(page)).toHaveCount(0);
  await expect(page.locator('[data-ai-check]')).toHaveCount(0);
  await expect(pill(page)).toHaveAttribute('data-ai-pill', 'mark');
});

test('"Check for AI" finds nothing: it offers the estimate; an unproved note is told, without a tag', async ({ page }) => {
  await open(page, [mockPost('plain', BOB, 'Early walk.', photos(BOB.did, 'plain.jpg')), mockPost('claim', BOB, 'Who signed this.', photos(BOB.did, 'ai-unproved.jpg'))]);
  await check(page);
  await expect(drawer(page)).toContainText('No mark in the file');
  await expect(drawer(page)).toContainText('The first time it downloads about 28 MB');
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await next(page);
  await expect(page.locator('[data-active]').getByText('Who signed this.').first()).toBeVisible();
  await page.waitForTimeout(600);
  await check(page);
  await expect(drawer(page)).toContainText('It says AI, without proof');
  await expect(page.locator('[data-ai-pill]')).toHaveCount(0);
});

test('a file that can\'t be read: a notice, never "nothing found"; a link has no option', async ({ page }) => {
  await open(page, [mockPost('lost', BOB, 'Lost file.', photos(BOB.did, 'plain.jpg')), mockPost('link', BOB, 'A link.', { $type: 'app.bsky.embed.external#view', external: { uri: 'https://news.mock.test/a', title: 'News', description: '', thumb: photos(BOB.did, 'plain.jpg').images[0].thumb } })], { server: 500 });
  await check(page);
  await expect(page.getByText("Couldn't read the original file")).toBeVisible();
  await expect(drawer(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await next(page);
  await expect(page.locator('[data-active]').getByText('A link.').first()).toBeVisible();
  await page.waitForTimeout(700);
  await page.locator('[data-active]').getByRole('button', { name: /^(More|Post) options|^More$/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Post options' })).toBeInViewport();
  await expect(page.locator('[data-ai-check]')).toHaveCount(0);
});

test('an account on a server of its own: it says it can\'t be checked', async ({ page }) => {
  const seen = await open(page, [mockPost('own', BOB, 'My own server.', photos(BOB.did, 'plain.jpg'))], { pds: 'https://pds.mock.test' });
  await check(page);
  await expect(page.getByText("This post's server can't be checked")).toBeVisible();
  expect(seen.reads).toEqual([]);
});

test('the estimate: nothing is downloaded until asked; the real detector looks at the picture on the device, and is kept', async ({ page }) => {
  const models: string[] = [];
  page.on('request', (r) => { if (/\/models\/|ort-wasm/.test(r.url())) models.push(new URL(r.url()).pathname); });
  await open(page, [mockPost('plain', BOB, 'Early walk.', photos(BOB.did, 'plain.jpg')), mockPost('camera', ALICE, 'From my camera.', photos(ALICE.did, 'camera.jpg'))]);
  await check(page);
  await expect(look(page)).toBeVisible();
  expect(models).toEqual([]);
  await look(page).click();
  await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', /^(none|some|strong)$/, { timeout: 25000 });
  await expect(drawer(page).locator('[data-ai-estimate]')).toBeVisible();
  expect(models.filter((m) => m.startsWith('/models/'))).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await next(page);
  await expect(page.locator('[data-active]').getByText('From my camera.').first()).toBeVisible();
  await page.waitForTimeout(600);
  // The next one doesn't ask: it is here already.
  await check(page);
  await expect(drawer(page).locator('[data-ai-level]')).toBeVisible({ timeout: 25000 });
  expect(models.filter((m) => m.startsWith('/models/'))).toHaveLength(1);
});

for (const [name, score, level, title] of [['strong signs', 0.9995, 'strong', 'Looks made with AI'], ['some signs', 0.997, 'some', 'Some signs of AI'], ['nothing clear', 0.99, 'none', 'No sign of AI found']] as const) {
  test(`the estimate says ${name}: marked as an estimate, and the post gets no tag`, async ({ page }) => {
    await open(page, [mockPost('plain', BOB, 'Early walk.', photos(BOB.did, 'plain.jpg'))]);
    await detectorSays(page, [score]);
    await check(page);
    await look(page).click();
    await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', level);
    for (const words of [title, 'Estimate', 'None', 'No AI hashtag']) await expect(drawer(page)).toContainText(words);
    if (level === 'none') await expect(drawer(page)).toContainText('That doesn’t mean it’s real');
    await page.waitForTimeout(500);
    await back(page);
    await expect(drawer(page)).toHaveCount(0);
    await expect(page.locator('[data-ai-pill]')).toHaveCount(0);
  });
}

test('the estimate of several pictures says which one', async ({ page }) => {
  await open(page, [mockPost('two', BOB, 'Two pictures.', photos(BOB.did, 'plain.jpg', 'camera.jpg'))]);
  await detectorSays(page, [0.2, 0.9995], 700);
  await check(page);
  await look(page).click();
  await expect(drawer(page)).toContainText('Picture 2 of 2');
  await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', 'strong');
  await expect(drawer(page)).toContainText('Most like AI');
});

// Owner 2027-01-01: a clear AI video went through "Check for AI" without a word: videos weren't looked at.
const VIDEO_DIR = new URL('./fixtures/gif-hls/', import.meta.url).pathname;
const video = (did: string, cid = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a') => ({ $type: 'app.bsky.embed.video#view', cid, aspectRatio: { width: 1, height: 1 },
  playlist: `https://video.bsky.app/watch/${encodeURIComponent(did)}/${cid}/playlist.m3u8`, thumbnail: 'https://img.mock.test/v.svg' });
const openVideo = async (page: Page) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const seen = await open(page, [mockPost('video', BOB, 'A short film.', video(BOB.did))]);
  await page.route(/com\.atproto\.sync\.getBlob/, (route) => route.fulfill({ headers, contentType: 'video/mp4', body: Buffer.alloc(64) }));
  await page.route(/video\.bsky\.app\/watch\//, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({ headers, contentType: name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t', body: readFileSync(VIDEO_DIR + name) });
  });
  return seen;
};
for (const [name, scores, level, words] of [
  ['most moments look like AI: strong signs', [0.9991, 0.9999, 0.9762, 0.9987, 0.9991, 0.9993], 'strong', '5 of 6 moments'],
  ['two moments do: some signs', [0.1, 0.999, 0.2, 0.998, 0.3, 0.1], 'some', '2 of 6 moments'],
  ['only one does: nothing clear', [0.1, 0.9999, 0.2, 0.9, 0.3, 0.1], 'none', '6 moments of the video'],
] as const) test(`the estimate of a video, ${name}`, async ({ page }) => {
  await openVideo(page);
  await detectorSays(page, [...scores], 150);
  await check(page);
  await expect(look(page)).toHaveText('Look at the video');
  await look(page).click();
  await expect(drawer(page)).toContainText(/Moment \d of 6/);
  await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', level);
  await expect(drawer(page)).toContainText(words);
  await expect(page.locator('[data-ai-pill]')).toHaveCount(0);
});

test('the estimate of a video looks at the original when it can be played, not at Bluesky\'s copy', async ({ page }) => {
  await openVideo(page);
  const webm = readFileSync(new URL('./fixtures/video-42s.webm', import.meta.url));
  await page.route(/com\.atproto\.sync\.getBlob/, (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'video/webm', body: webm }));
  await page.route(/video\.bsky\.app\/watch\/.*m3u8/, (route) => route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } }));
  await detectorSays(page, [0.1, 0.1, 0.1, 0.1, 0.1, 0.1]);
  await check(page);
  await look(page).click();
  await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', 'none');
});

test('the estimate of a video: the real detector looks at its moments; one that can\'t be played says so', async ({ page }) => {
  await openVideo(page);
  let isBroken = true;
  await page.route(/video\.bsky\.app\/watch\/.*m3u8/, (route) => isBroken ? route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } }) : route.fallback());
  await check(page);
  await look(page).click();
  await expect(drawer(page)).toContainText('Couldn’t look at the video', { timeout: 25000 });
  isBroken = false;
  await look(page).click();
  await expect(drawer(page).locator('[data-ai-level]')).toBeVisible({ timeout: 40000 });
});

test('the estimate can\'t be made: it says so, "Try again" works', async ({ page }) => {
  await open(page, [mockPost('plain', BOB, 'Early walk.', photos(BOB.did, 'plain.jpg'))]);
  await detectorSays(page, [0.2]);
  let isBroken = true;
  await page.route(/\/models\//, (route) => isBroken ? route.fulfill({ status: 500 }) : route.fallback());
  await check(page);
  await look(page).click();
  await expect(drawer(page)).toContainText('Couldn’t look at the picture');
  isBroken = false;
  await look(page).click();
  await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', 'none');
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
});

// Owner 2027-01-01: a post that already has the tag (a hashtag, say) can be looked at all the same.
for (const [name, file, level, words] of [
  ['the author\'s hashtag', 'plain.jpg', 'none', ['Nothing clear in the picture', 'The author still says it’s AI', '#aiart', 'keeps its tag']],
  ['the author\'s hashtag', 'plain.jpg', 'strong', ['Looks made with AI', 'as the author says', '#aiart']],
  ['a signed mark', 'ai-all.webp', 'some', ['Some signs of AI', 'The signed mark is still the proof', 'Made with AI']],
  ['an unproved note', 'ai-unproved.jpg', 'strong', ['Looks made with AI', 'Says AI, without a signature', 'the post gets no tag']],
] as const) test(`"Check for AI" with ${name}: why first, then the picture itself can be looked at: ${level}`, async ({ page }) => {
  const isSaid = name.includes('hashtag'), post = mockPost('said', BOB, isSaid ? 'Night garden. #aiart' : 'Night garden.', photos(BOB.did, file));
  await open(page, [isSaid ? tagged(post, 'aiart') : post]);
  await detectorSays(page, [{ none: 0.2, some: 0.997, strong: 0.9995 }[level]]);
  await check(page);
  await expect(drawer(page)).toContainText(isSaid ? 'The author says it’s AI' : level === 'some' ? 'Made with AI' : 'It says AI, without proof');
  await expect(look(page)).toHaveText('Look at the picture too');
  await page.waitForTimeout(600);
  if (process.env.SHOT) await drawer(page).screenshot({ path: `${process.env.SHOT}/ai-${file}-${level}-1.png` });
  await look(page).click();
  await expect(drawer(page).locator('[data-ai-level]')).toHaveAttribute('data-ai-level', level);
  for (const w of words) await expect(drawer(page)).toContainText(w);
  if (process.env.SHOT) await drawer(page).screenshot({ path: `${process.env.SHOT}/ai-${file}-${level}-2.png` });
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await expect(pill(page)).toHaveCount(name === 'an unproved note' ? 0 : 1);
});
