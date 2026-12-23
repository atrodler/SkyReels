// The short demo video (23 s): its people, posts and scenes. Nobody real: invented people (.demo is not a real domain
// ending), pictures from art.cjs, a fake Bluesky.
// node docs/demo/record.mjs <work dir with art/> <scene> [only every nth picture]
import { mockBluesky, mockPost, ALICE, BOB, NOW } from '../../tests/mockBluesky.ts';
import { openStage } from './stage.mjs';

const [work, sceneName, every = '1'] = process.argv.slice(2);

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
const VIDEO = post('aurora', KAI, 'The sky would not stop dancing tonight', { $type: 'app.bsky.embed.video#view', cid: SUNSET.cid, playlist: '/aurora.webm', thumbnail: pic('aurora'), aspectRatio: { width: 1080, height: 1920 } }, 95, 3870, 112, 264);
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

const setup = async ({ page, answer, base }) => {
VIDEO.embed.playlist = `${base}/aurora.webm`;
await mockBluesky(page, { runningClock: true });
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
};
const { page, wait, tap, tapOn, swipe, settle, film, finish } = await openStage({ work, name: sceneName, every, setup, firstText: 'Last light over the ridge' });
const up = () => swipe(205, 610, 215, 270);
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
await finish();
