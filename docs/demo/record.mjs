// Records the real app (dist/, run `npm run build` first) for the demo video, one picture at a time: the page's
// clock, its animations and its videos only move when told to (16 ms a picture), so the result is perfectly smooth.
// Nobody real is in it: invented people (.demo is not a real domain ending), pictures from art.cjs, a fake Bluesky.
// node docs/demo/record.mjs <work dir with art/> <scene> [only every nth picture]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { mockBluesky, mockPost, ALICE, BOB, NOW } from '../../tests/mockBluesky.ts';

const [work, sceneName, every = '1'] = process.argv.slice(2);
const DIST = new URL('../../dist/', import.meta.url).pathname;
const art = (f) => path.join(work, 'art', f);
const out = path.join(work, 'frames-' + sceneName);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// ── The app's files, and the demo's video (with byte ranges, so it can be moved picture by picture)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webm': 'video/webm', '.webmanifest': 'application/json' };
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const file = p === '/aurora.webm' ? art('aurora.webm') : path.join(DIST, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(file)) { r.writeHead(404); return r.end(); }
  const b = fs.readFileSync(file); const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
  const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? '');
  if (!m) { r.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': b.length }); return r.end(b); }
  const a = +m[1], z = m[2] ? +m[2] : b.length - 1;
  r.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${z}/${b.length}`, 'content-length': z - a + 1 }); r.end(b.subarray(a, z + 1));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

// ── Invented people and posts
const pic = (n) => `https://img.mock.test/${n}`;
const DAY = 1440;
const rename = (p, handle, displayName, avatar, x = {}) => Object.assign(p, { handle, displayName, avatar: pic('av-' + avatar), banner: pic(avatar), ...x });
rename(ALICE, 'you.demo', 'You', 'moon');
const NORA = rename(BOB, 'nora.demo', 'Nora Vale', 'sunset', { description: 'Mountains, long walks and first light.\nPrints and wallpapers every Sunday.', followersCount: 18240, followsCount: 312, postsCount: 486, createdAt: '2023-04-15T12:00:00.000Z' });
const person = (n, name, avatar, x = {}) => ({ did: `did:plc:demo${n}`, handle: `${name.split(' ')[0].toLowerCase()}.demo`, displayName: name, avatar: pic('av-' + avatar), labels: [], viewer: { following: `at://${ALICE.did}/app.bsky.graph.follow/${n}` }, followersCount: 2400 + n * 713, followsCount: 200, postsCount: 90, ...x });
const KAI = person(3, 'Kai Moreno', 'aurora'), LENA = person(4, 'Lena Fox', 'balloons'), IVO = person(5, 'Ivo Park', 'paint'), MIRA = person(6, 'Mira Sol', 'beach'), TEO = person(7, 'Teo Lind', 'forest');
const images = (...n) => ({ $type: 'app.bsky.embed.images#view', images: n.map((x) => ({ thumb: pic(x), fullsize: pic(x), alt: '', aspectRatio: { width: 1080, height: 1920 } })) });
const post = (id, who, text, embed, ago, likes, replies, reposts) => ({ ...mockPost(id, who, text, embed, ago), likeCount: likes, replyCount: replies, repostCount: reposts });
const SUNSET = post('sunset', NORA, 'Last light over the ridge. Worth every step 🌄', images('sunset'), 42, 1204, 48, 31);
const VIDEO = post('aurora', KAI, 'The sky would not stop dancing tonight', { $type: 'app.bsky.embed.video#view', cid: SUNSET.cid, playlist: `${base}/aurora.webm`, thumbnail: pic('aurora'), aspectRatio: { width: 1080, height: 1920 } }, 95, 3870, 112, 264);
const TEXT = post('text', IVO, 'The best camera is the one that makes you go outside.', undefined, 130, 962, 37, 85);
const GALLERY = post('gallery', LENA, 'Three days, three skies. Swipe →', images('balloons', 'dunes', 'beach'), 180, 642, 9, 18);
const FEED = [SUNSET, VIDEO, TEXT, GALLERY];
const reply = (id, who, text, ago, likes) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: { ...post(id, who, text, undefined, ago, likes, 0, 0) }, replies: [] });
const REPLIES = [reply('r1', KAI, 'That first one 😍 Where was this?', 60, 24), reply('r2', MIRA, 'The dunes look like a painting.', 48, 17), reply('r3', TEO, 'Saving this for my next trip 🎈', 31, 9), reply('r4', NORA, 'Those colours! What time did you get up?', 22, 12), reply('r5', IVO, 'And now I want to go outside.', 9, 6),
  reply('r6', MIRA, 'The little red one is my favourite', 8, 5), reply('r7', KAI, 'Adding this to the list ✨', 7, 4), reply('r8', TEO, 'Did you fly in one of them?', 6, 3), reply('r9', NORA, 'That beach from above, wow.', 4, 2)];
const ALL = ['sunset', 'aurora', 'dunes', 'moon', 'forest', 'beach', 'paint', 'stars', 'balloons', 'city', 'rain', 'flower'];
const PEOPLE = [NORA, KAI, LENA, IVO, MIRA, TEO];
const asked = [];
const tiles = (names, tag, k) => names.map((n, i) => ({ post: post(`${tag}-${n}`, PEOPLE[i % 6], '', images(n), 60 + i * 50, 90 + ((k * 137 + i * 77) % 880), 4, 6) }));
const NORAS = ['sunset', 'forest', 'stars', 'moon', 'dunes', 'balloons', 'beach', 'aurora', 'city', 'paint', 'rain', 'flower', 'forest', 'dunes', 'stars', 'sunset', 'moon', 'beach'].map((n, i) => ({ post: post(`n${i}-` + n, NORA, '', images(n), 42 + i * 2 * DAY, 1204 - i * 47, 20, 9) }));

const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--disable-lcd-text', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC' });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 200)));
await mockBluesky(page, { runningClock: true });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const answer = (re, body) => page.route(re, (route) => (route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(typeof body === 'function' ? body(new URL(route.request().url()).searchParams) : body) })));
await page.route(/img\.mock\.test/, (route) => {
  const n = new URL(route.request().url()).pathname.slice(1).replace(/^av-/, '');
  const f = art(n + '.jpg');
  return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'max-age=9999' }, contentType: 'image/jpeg', body: fs.readFileSync(fs.existsSync(f) ? f : art('stars.jpg')) });
});
await answer(/app\.bsky\.feed\.getTimeline/, { feed: FEED.map((p) => ({ post: p })) });
await answer(/app\.bsky\.feed\.getFeed\?/, (q) => {
  const uri = q.get('feed'); if (uri.endsWith('/photos')) return { feed: FEED.map((p) => ({ post: p })), reqId: 'r' };
  // Neighbouring tiles never share a picture: feeds are numbered as they are asked, 4 pictures apart inside each.
  if (!asked.includes(uri)) asked.push(uri); const k = asked.indexOf(uri);
  return { feed: tiles([0, 1, 2, 3, 4, 5].map((m) => ALL[(k + 6 + m * 4 + Math.floor(m / 3)) % 12]), 'x' + k, k), reqId: 'r' };
});
await answer(/app\.bsky\.feed\.getAuthorFeed/, { feed: NORAS });
await answer(/app\.bsky\.feed\.getPostThread/, { thread: { $type: 'app.bsky.feed.defs#threadViewPost', post: GALLERY, replies: REPLIES } });
await answer(/app\.bsky\.feed\.getLikes/, { likes: [] });
await answer(/notification\.getUnreadCount/, { count: 0 });
const known = { muted: false, blockedBy: false, knownFollowers: { count: 14, followers: [KAI, LENA, MIRA] } };
const full = (a) => { const p = [ALICE, ...PEOPLE].find((x) => [x.did, x.handle].includes(a)) ?? NORA; return p === NORA ? { ...NORA, viewer: known } : p; };
await answer(/app\.bsky\.actor\.getProfile\?/, (q) => full(q.get('actor')));
await answer(/app\.bsky\.actor\.getProfiles\?/, (q) => ({ profiles: q.getAll('actors').map(full) }));
await answer(/app\.bsky\.feed\.getFeedGenerators?\?/, (q) => {
  const v = (uri) => ({ $type: 'app.bsky.feed.defs#generatorView', uri, cid: SUNSET.cid, did: 'did:web:feed.demo', creator: NORA, displayName: 'Photos', description: '', avatar: pic('dunes'), likeCount: 99, indexedAt: NOW, labels: [], viewer: {} });
  return q.getAll('feeds').length ? { feeds: q.getAll('feeds').map(v) } : { view: v(q.get('feed')), isOnline: true, isValid: true };
});

await page.addInitScript(() => {
  localStorage.setItem('skyreels_hide_text_only', '0');
  // Touches carry the page's own clock (how fast a swipe was).
  Object.defineProperty(Event.prototype, 'timeStamp', { get() { return performance.now(); } });
  // A playing video only advances when `__tick` says so.
  const P = HTMLMediaElement.prototype; const real = Object.getOwnPropertyDescriptor(P, 'currentTime'); const stop = P.pause;
  Object.defineProperty(P, 'paused', { get() { return !this.__on; } });
  P.play = function () { if (!this.__on) { this.__on = true; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')); } return Promise.resolve(); };
  P.pause = function () { stop.call(this); if (this.__on) { this.__on = false; this.dispatchEvent(new Event('pause')); } };
  const at = new WeakMap(); window.__held = false;
  window.__hold = () => {
    for (const a of document.getAnimations()) {
      if (at.has(a) || a.playState === 'finished' || a.playState === 'idle') continue;
      try { const t = window.__held ? 0 : Number(a.currentTime) || 0; a.pause(); a.currentTime = t; at.set(a, t); } catch { /* scroll-driven */ }
    }
  };
  window.__tick = async (ms) => {
    for (const a of document.getAnimations()) {
      if (!at.has(a)) continue;
      const t = at.get(a) + ms; at.set(a, t);
      const end = a.effect?.getComputedTiming().endTime ?? 0;
      if (t >= end) { at.delete(a); try { a.finish(); } catch { a.cancel(); } } else a.currentTime = t;
    }
    await Promise.all([...document.querySelectorAll('video')].filter((v) => v.__on && v.readyState > 0).map((v) => new Promise((ok) => {
      const t = real.get.call(v) + ms / 1000; const done = () => { v.removeEventListener('seeked', done); ok(); };
      v.addEventListener('seeked', done); real.set.call(v, t >= v.duration - 0.03 ? 0 : t);
    })));
  };
});

await page.goto(base);
// The tiles' feed names are real community feeds: not next to invented pictures.
await page.addStyleTag({ content: '[data-explore-source]{display:none!important}' });
await page.getByText('Last light over the ridge').first().waitFor({ timeout: 12000 }).catch(async (e) => { await page.screenshot({ path: path.join(work, 'fail.png') }); throw e; });
await page.waitForLoadState('networkidle');
await page.waitForTimeout(2500);
const cdp = await context.newCDPSession(page);

// ── Pictures, 16 ms apart
const STEP = 16; let n = 0; const fingers = []; let filming = false;
await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
await page.evaluate(() => { window.__hold(); window.__held = true; });
const frame = async () => {
  await page.clock.runFor(STEP);
  await page.evaluate(async (ms) => { await window.__tick(ms); window.__hold(); }, STEP);
  if (!filming) return;
  if (n % +every === 0) { const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: 390, height: 844, scale: 2 } }); fs.writeFileSync(path.join(out, String(n).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64')); }
  n++;
};
/** The first pictures after an action give the fake server real time to answer (the page's clock stands still). */
const wait = async (ms) => { for (let i = 0; i < Math.round(ms / STEP); i++) { if (i < 25) await page.waitForTimeout(25); await frame(); } };
const touch = async (type, p) => { fingers.push({ f: n, type, ...p }); await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] }); };
const tap = async (x, y) => { await touch('touchStart', { x, y }); await wait(64); await touch('touchEnd'); };
const tapOn = async (loc) => { const b = await loc.first().boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
/** A finger that starts and ends gently but leaves the screen still moving. */
const swipe = async (x0, y0, x1, y1, ms = 210) => {
  await touch('touchStart', { x: x0, y: y0 }); const k = Math.round(ms / STEP);
  for (let i = 1; i <= k; i++) { await frame(); const t = i / k; const e = t * t * (2 - t) ; await touch('touchMove', { x: x0 + (x1 - x0) * e, y: y0 + (y1 - y0) * e }); }
  await touch('touchEnd');
};
const up = () => swipe(205, 610, 215, 270);
const settle = async () => { for (let i = 0; i < 40; i++) { await frame(); await page.waitForTimeout(15); } };
const film = () => { filming = true; fingers.length = 0; };
const SCENES = {
  async feed() {
    film();
    await wait(1100); await up(); await wait(1500); await up(); await wait(1450); await up();
    await wait(800); await tap(190, 390); await wait(110); await tap(190, 390); await wait(1000);
    await swipe(320, 420, 90, 425); await wait(750); await swipe(320, 420, 90, 425); await wait(850);
    await tapOn(page.locator('[data-active]').locator('button:has(svg.lucide-message-circle)')); await wait(1300);
    await swipe(200, 640, 205, 500, 260); await wait(1200);
  },
  async profile() {
    await settle(); film(); await wait(450);
    await tapOn(page.locator('[data-active] [data-username-pill]')); await wait(1500);
    const c = await page.locator('[data-user-card]').boundingBox(); await swipe(195, c.y + 40, 200, c.y - 260, 260); await wait(1200);
    await swipe(200, 640, 205, 380, 300); await wait(900);
  },
  async explore() {
    // Opened once before filming: its pictures are already there.
    const nav = page.locator('div[class*="z-[66]"] button');
    await tapOn(nav.nth(1)); await settle(); await page.waitForTimeout(1500); await settle(); await tapOn(nav.nth(0)); await settle();
    film(); await wait(350); await tapOn(nav.nth(1)); await wait(1000);
    await swipe(200, 620, 205, 330, 280); await wait(800);
    await tapOn(page.getByRole('tablist', { name: 'Explore topics' }).getByRole('tab').nth(2)); await wait(1200);
  },
};
await SCENES[sceneName]();
fs.writeFileSync(path.join(work, sceneName + '.json'), JSON.stringify({ frames: n, fingers }));
console.log(sceneName, n, 'pictures');
await browser.close(); server.close();
