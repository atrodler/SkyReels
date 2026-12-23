// The long demo video (a tour of the app): its people, posts, feeds and scenes. Nobody and nothing real: invented
// people (.demo is not a real domain ending), feeds and trends, pictures from art.cjs, a fake Bluesky.
// node docs/demo/tour.mjs <work dir with art/> <scene> [only every nth picture]
import path from 'node:path';
import { mockBluesky, mockPost, ALICE, BOB, NOW } from '../../tests/mockBluesky.ts';
import { openStage } from './stage.mjs';

const [work, sceneName, every = '1'] = process.argv.slice(2);
const pic = (n) => `https://img.mock.test/${n}`;
const DAY = 1440, CID = mockPost('x', BOB, '').cid;
const ago = (min) => new Date(NOW.getTime() - min * 60_000).toISOString();

// ── People
const did = (s) => 'did:plc:' + (s + 'k4sky7ridge5qxmwe2abcdefgh').slice(0, 24);
const ME = Object.assign(ALICE, { did: did('solvega'), handle: 'sol.demo', displayName: 'Sol Vega', description: '', avatar: pic('av-dunes'), banner: pic('dunes'), followersCount: 1286, followsCount: 214, postsCount: 97 });
const mine = (kind, n) => `at://${ME.did}/app.bsky.${kind}/${n}`;
const NORA = Object.assign(BOB, { did: did('noravale'), handle: 'nora.demo', displayName: 'Nora Vale', avatar: pic('av-sunset'), banner: pic('sunset'), description: 'Mountains, long walks and first light.\nPrints and wallpapers every Sunday.', followersCount: 18240, followsCount: 312, postsCount: 486, createdAt: '2023-04-15T12:00:00.000Z' });
const person = (n, name, avatar, about) => ({ did: did(name.toLowerCase().replace(/\W/g, '')), handle: `${name.split(' ')[0].toLowerCase()}.demo`, displayName: name, description: about, avatar: pic('av-' + avatar), labels: [], associated: { chat: { allowIncoming: 'all' } }, viewer: { following: mine('graph.follow', n) }, followersCount: 2400 + n * 713, followsCount: 200, postsCount: 90 + n * 31, indexedAt: ago(9999) });
const KAI = person(3, 'Kai Moreno', 'aurora', 'Night skies and slow videos.'), LENA = person(4, 'Lena Fox', 'balloons', 'Up early for the balloons.'), IVO = person(5, 'Ivo Park', 'paint', 'Paint, mostly on my hands.'), MIRA = person(6, 'Mira Sol', 'beach', 'The sea from above.'), TEO = person(7, 'Teo Lind', 'forest', 'Fog collector.');
const PEOPLE = [NORA, KAI, LENA, IVO, MIRA, TEO];

// ── Posts
const images = (...n) => ({ $type: 'app.bsky.embed.images#view', images: n.map((x) => ({ thumb: pic(x), fullsize: pic(x), alt: '', aspectRatio: { width: 1080, height: 1920 } })) });
const post = (id, who, text, embed, min, likes, replies = 4, reposts = 6) => ({ ...mockPost(id, who, text, embed, min), likeCount: likes, replyCount: replies, repostCount: reposts });
const VIDEO = post('aurora', KAI, 'The sky would not stop dancing tonight', { $type: 'app.bsky.embed.video#view', cid: CID, playlist: '', thumbnail: pic('aurora'), aspectRatio: { width: 1080, height: 1920 } }, 95, 3870, 112, 264);
const SUNSET = post('sunset', NORA, 'Three evenings, one ridge 🌄', images('sunset', 'forest', 'stars'), 42, 1204, 9, 31);
const CITY = post('city', IVO, 'Lights on.', images('city'), 130, 962, 37, 85);
const FEED = [VIDEO, SUNSET, CITY];
const node = (p, replies = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: { ...p, replyCount: replies.length }, replies });
const answerTo = (parent, p) => ({ ...p, record: { ...p.record, reply: { root: { uri: SUNSET.uri, cid: CID }, parent: { uri: parent.uri, cid: CID } } } });
const re = (id, who, text, min, likes, replies = [], parent = SUNSET) => node(answerTo(parent, post(id, who, text, undefined, min, likes, 0, 0)), replies);
const R1 = post('r1', KAI, '', undefined, 38, 0);
const THREAD = node(SUNSET, [
  re('r1', KAI, 'The second one looks like a painting. Where is this?', 38, 24, [
    re('r1a', NORA, 'The old north trail, two hours up. Go early!', 35, 18, [], R1), re('r1b', TEO, 'Went last week, the fog was unreal.', 31, 11, [], R1),
    re('r1c', KAI, 'Saturday then. Who is in?', 27, 9, [], R1), re('r1d', MIRA, 'Me! I will bring coffee ☕', 24, 14, [], R1), re('r1e', LENA, 'Save me a seat 🎒', 20, 6, [], R1)]),
  re('r2', MIRA, 'Those trees 😍', 36, 17), re('r3', IVO, 'I would hang this on my wall.', 30, 12, [re('r3a', NORA, 'Prints on Sunday!', 28, 8)]),
  re('r4', LENA, 'What time did you get there?', 25, 7), re('r5', TEO, 'Worth every step.', 19, 5), re('r6', MIRA, 'The stars one is my new wallpaper', 12, 9)]);
const ALL = ['sunset', 'aurora', 'dunes', 'moon', 'forest', 'beach', 'paint', 'stars', 'balloons', 'city', 'rain', 'flower'];
const NORAS = ['sunset', 'forest', 'stars', 'moon', 'dunes', 'balloons', 'beach', 'aurora', 'city', 'paint', 'rain', 'flower', 'forest', 'dunes', 'stars', 'sunset', 'moon', 'beach'].map((n, i) => ({ post: post(`n${i}-` + n, NORA, '', images(n), 42 + i * 2 * DAY, 1204 - i * 47, 20, 9) }));
const NORAS_REPLIES = [[KAI, 'aurora', 'The sky would not stop dancing tonight', 'I could watch this for hours.'], [MIRA, 'beach', 'From the lighthouse, noon.', 'That blue! Is the path open again?'], [LENA, 'balloons', 'Forty of them this morning 🎈', 'The little red one is my favourite.'], [IVO, 'paint', 'Third layer. Or fourth.', 'This is how my coffee looks when I am tired.'], [TEO, 'forest', 'Fog, again. I am not complaining.', 'Keep them coming, please.']].map(([who, p, text, words], i) => {
  const root = post('q' + i, who, text, images(p), 300 + i * 200, 420 - i * 31);
  const mineP = post('a' + i, NORA, words, undefined, 280 + i * 200, 32 - i * 4, 1, 0);
  return { post: { ...mineP, record: { ...mineP.record, reply: { root: { uri: root.uri, cid: CID }, parent: { uri: root.uri, cid: CID } } } }, reply: { root, parent: root } };
});
const MY_POSTS = ['stars', 'forest', 'beach', 'city', 'moon', 'aurora', 'rain', 'dunes', 'paint'].map((n, i) => ({ post: post('m' + i, ME, '', images(n), 3 * DAY + i * 4 * DAY, 210 - i * 13) }));
const WORDS = 'First flight of the year';

// ── Feeds, a list and trends
const feedUri = (n) => `at://${NORA.did}/app.bsky.feed.generator/${n}`;
const FEEDS = [['photos', 'Photos', 'moon', 'Good pictures from all over.'], ['quiet', 'Quiet Landscapes', 'forest', 'Mountains, lakes and first light. Real photos, newest first.'], ['night', 'Night Sky', 'stars', 'Stars, auroras and long exposures.'], ['street', 'City Lights', 'city', 'Streets after dark.'], ['joys', 'Small Joys', 'balloons', 'One nice thing a day.'], ['sea', 'By the Sea', 'beach', 'Waves, harbours and salt.'], ['colour', 'Pure Colour', 'paint', 'Paintings and abstract work.'], ['flowers', 'In Bloom', 'flower', 'Whatever is flowering now.']]
  .map(([id, displayName, a, description], i) => ({ $type: 'app.bsky.feed.defs#generatorView', uri: feedUri(id), cid: CID, did: 'did:web:skyfeed.me', creator: PEOPLE[i % 6], displayName, description, avatar: pic('av-' + a), likeCount: 4120 - i * 377, indexedAt: '2024-03-10T00:00:00.000Z', acceptsInteractions: true, labels: [], viewer: {} }));
const LIST = `at://${NORA.did}/app.bsky.graph.list/hikers`;
const RULES = { $type: 'app.bsky.feed.generator', did: 'did:web:skyfeed.me', displayName: 'Quiet Landscapes', createdAt: '2024-03-05T00:00:00.000Z', skyfeedBuilder: { blocks: [
  { type: 'input', inputType: 'feed', feedUri: feedUri('night') }, { type: 'input', inputType: 'list', listUri: LIST, historySeconds: 604800 },
  { type: 'regex', value: 'mountain|sunrise|lake|forest|fog|#landscape', target: 'text|alt_text', caseSensitive: false }, { type: 'regex', value: 'promo|giveaway', invert: true },
  { type: 'remove', subject: 'item', value: 'reply' }, { type: 'remove', subject: 'image_count' }, { type: 'sort', sortType: 'created_at', sortDirection: 'desc' }] } };
const QUIET = ['forest', 'sunset', 'moon', 'dunes'].map((n, i) => ({ post: post('l-' + n, [TEO, NORA, MIRA, LENA][i], ['Fog, again. I am not complaining.', 'Last light.', 'Quiet water.', 'Wind did this.'][i], images(n), 20 + i * 40, 731 - i * 90, 12, 20) }));
const TRENDS = [['Comet over the Andes', 12840, 'hot', 'science-tech', 5, [KAI, NORA, TEO]], ['Balloon festival', 8420, 'trending', 'culture', 9, [LENA, MIRA]], ['First autumn colours', 5310, 'trending', 'other', 14, [NORA, TEO]], ['Midnight photo walk', 3275, 'saturated', 'culture', 20, [IVO, KAI]], ['Open studio weekend', 2190, 'cooling', 'culture', 31, [IVO]], ['Slow trains', 1460, 'cooling', 'other', 40, [MIRA]]]
  .map(([displayName, postCount, status, category, h, actors], i) => ({ topic: 't' + i, displayName, postCount, status, category, startedAt: ago(h * 60), link: '/x' + i, actors }));
const FOUND = [['stars', KAI, 'Comet over the Andes, 40 seconds, no filter.'], ['moon', MIRA, 'The moon tried to steal the show. Comet over the Andes just left.'], ['aurora', NORA, 'Not the comet over the Andes, but the sky was busy tonight.'], ['forest', TEO, 'Waiting for the comet over the Andes. Fog won.'], ['sunset', LENA, 'Ten minutes before the comet over the Andes.'], ['city', IVO, 'You can see the comet over the Andes even from here!'], ['dunes', LENA, 'Camp for tonight.'], ['rain', IVO, 'Clouds. Of course.'], ['paint', IVO, 'Painted the comet over the Andes from memory.'], ['beach', MIRA, 'Best seat in the house.'], ['balloons', LENA, 'A closer look at the sky.'], ['flower', NORA, 'Up all night, home for breakfast.'], ['sunset', KAI, 'Same place, one hour earlier.'], ['stars', TEO, 'It is faint, but it is there.'], ['dunes', MIRA, 'Sand everywhere. Worth it.'], ['moon', LENA, 'Moonset.'], ['aurora', KAI, 'And then this happened.'], ['forest', NORA, 'On the way down.']]
  .map(([p, who, text], i) => post('c' + i, who, text, images(p), 12 + i * 17, 1840 - i * 97, 30 - i, 62 - i * 3));

const asked = [];
const mixed = (names, tag, k) => names.map((n, i) => ({ post: post(`${tag}-${n}`, PEOPLE[(i + k) % 6], '', images(n), 60 + i * 50, 90 + ((k * 137 + i * 77) % 880)) }));

const setup = async ({ page, answer, base }) => {
  VIDEO.embed.playlist = `${base}/aurora.webm`;
  const { state } = await mockBluesky(page, { runningClock: true });
  state.profileRecord = { $type: 'app.bsky.actor.profile', displayName: ME.displayName };
  const saved = state.preferences.find((p) => p.$type.endsWith('V2'));
  saved.items = ['photos', 'quiet', 'night', 'street', 'joys'].map((id, i) => ({ id: 'f' + i, type: 'feed', value: feedUri(id), pinned: i < 3 }));
  Object.assign(state.preferences.find((p) => p.$type.endsWith('savedFeedsPref')), { pinned: saved.items.map((x) => x.value), saved: saved.items.map((x) => x.value) });

  const isPosted = () => state.writes.some((w) => w.method === 'com.atproto.repo.createRecord' && w.body?.collection === 'app.bsky.feed.post');
  const posted = () => { const w = state.writes.find((x) => x.body?.collection === 'app.bsky.feed.post'); return { post: post('new', ME, w.body.record.text, images('balloons'), 0, 0, 0, 0) }; };
  await answer(/com\.atproto\.repo\.uploadBlob/, { blob: { $type: 'blob', ref: { $link: 'bafkreih6d4oyd2yzjnwmrhq6kq3cqsbgnxbudpikkfrqpkmyg5hsw6ce4i' }, mimeType: 'image/jpeg', size: 70000 } });
  await answer(/app\.bsky\.feed\.getTimeline/, { feed: FEED.map((p) => ({ post: p })) });
  await answer(/app\.bsky\.feed\.getFeed\?/, (q) => {
    const uri = q.get('feed'); if (uri === feedUri('photos')) return { feed: FEED.map((p) => ({ post: p })), reqId: 'r' };
    if (uri === feedUri('quiet')) return { feed: QUIET, reqId: 'r' };
    if (!asked.includes(uri)) asked.push(uri); const k = asked.indexOf(uri);
    return { feed: mixed([0, 1, 2, 3, 4, 5].map((m) => ALL[(k + 6 + m * 4 + Math.floor(m / 3)) % 12]), 'x' + k, k), reqId: 'r' };
  });
  await answer(/app\.bsky\.feed\.getAuthorFeed/, (q) => {
    if (q.get('actor') === ME.did || q.get('actor') === ME.handle) return { feed: [...(isPosted() ? [posted()] : []), ...MY_POSTS] };
    return { feed: q.get('filter') === 'posts_with_replies' ? NORAS_REPLIES : NORAS };
  });
  const every_ = [...FEED, ...FOUND, ...QUIET.map((x) => x.post), ...NORAS.map((x) => x.post), ...MY_POSTS.map((x) => x.post)];
  await answer(/app\.bsky\.feed\.getPosts\?/, (q) => ({ posts: q.getAll('uris').map((u) => (u.endsWith('/new') ? post('new', ME, WORDS + ' 🎈☀️🎉', images('balloons'), 2, 48) : every_.find((p) => p.uri === u))).filter(Boolean) }));
  await answer(/app\.bsky\.feed\.getPostThread/, { thread: THREAD });
  await answer(/app\.bsky\.feed\.getLikes/, { likes: [] });
  await answer(/app\.bsky\.feed\.searchPosts/, { posts: FOUND, hitsTotal: 1284 });
  await answer(/app\.bsky\.actor\.searchActors/, { actors: PEOPLE });
  await answer(/app\.bsky\.graph\.getFollows\?/, { subject: ME, follows: PEOPLE });
  await answer(/app\.bsky\.graph\.getFollowers\?/, { subject: ME, followers: PEOPLE });
  await answer(/app\.bsky\.bookmark\.getBookmarks/, { bookmarks: FOUND.slice(0, 9).map((p, i) => ({ subject: { uri: p.uri, cid: CID }, createdAt: ago(i * 300), item: { ...p, viewer: { bookmarked: true } } })) });
  await answer(/notification\.getUnreadCount/, { count: sceneName === 'end' ? 6 : 0 });
  const known = { muted: false, blockedBy: false, knownFollowers: { count: 14, followers: [KAI, LENA, MIRA] } };
  const full = (a) => {
    const p = [ME, ...PEOPLE].find((x) => [x.did, x.handle].includes(a)) ?? NORA;
    if (p === NORA) return { ...NORA, viewer: known };
    if (p !== ME) return p;
    const r = state.profileRecord; const links = (r.links ?? []).filter((l) => state.linkRecords[l.uri]).map((l) => ({ $type: 'app.bsky.actor.defs#profileLinkView', uri: l.uri, cid: CID, ...state.linkRecords[l.uri] }));
    return { ...ME, description: r.description ?? '', ...(links.length ? { links } : {}) };
  };
  await answer(/app\.bsky\.actor\.getProfile\?/, (q) => full(q.get('actor')));
  await answer(/app\.bsky\.actor\.getProfiles\?/, (q) => ({ profiles: q.getAll('actors').map(full) }));
  const view = (uri) => FEEDS.find((f) => f.uri === uri) ?? { ...FEEDS[[...uri].reduce((a, c) => a + c.charCodeAt(0), 0) % 8], uri };
  await answer(/app\.bsky\.feed\.getFeedGenerators?\?/, (q) => (q.getAll('feeds').length ? { feeds: q.getAll('feeds').map(view) } : { view: view(q.get('feed')), isOnline: true, isValid: true }));
  await answer(/getPopularFeedGenerators/, { feeds: FEEDS });
  await answer(/com\.atproto\.repo\.getRecord\?.*feed\.generator/, { uri: feedUri('quiet'), cid: CID, value: RULES });
  await answer(/app\.bsky\.graph\.getList\?/, { list: { uri: LIST, cid: CID, name: 'Hikers with cameras', purpose: 'app.bsky.graph.defs#curatelist', creator: NORA, listItemCount: 1284, indexedAt: ago(9999) }, items: PEOPLE.map((subject, i) => ({ uri: LIST + i, subject })) });
  await answer(/app\.bsky\.unspecced\.getTrends/, { trends: TRENDS });
  // Network identity
  const pds = 'https://meadow.us-east.host.bsky.network';
  const op = (days, handle) => ({ createdAt: ago(days * DAY), nullified: false, operation: { type: 'plc_operation', alsoKnownAs: [`at://${handle}`], services: { atproto_pds: { endpoint: pds } } } });
  await answer(/plc\.directory/, [op(1006, 'nora.bsky.demo'), op(640, 'nora.bsky.demo'), op(212, NORA.handle)]);
  await answer(/identity\.resolveHandle/, (q) => ({ did: [ME, ...PEOPLE].find((p) => p.handle === q.get('handle'))?.did ?? NORA.did }));
  await answer(/sync\.getRepoStatus/, (q) => ({ did: q.get('did') ?? NORA.did, active: true }));
  await answer(/sync\.getHostStatus/, { status: 'active' });
  // Notifications: what the new post brought
  const mineNew = mine('feed.post', 'new'); const rec = post('new', ME, WORDS + ' 🎈☀️🎉', undefined, 2, 0).record;
  const n = (reason, who, min, x = {}) => ({ uri: `at://${who.did}/app.bsky.feed.${reason}/${reason}${min}`, cid: CID, author: who, reason, reasonSubject: mineNew, record: { $type: `app.bsky.feed.${reason}`, subject: { uri: mineNew, cid: CID }, createdAt: ago(min) }, isRead: false, indexedAt: ago(min), labels: [], ...x });
  const said = (who, min, text) => { const p = post('s' + min, who, text, undefined, min, 2); every_.push(p); return n('reply', who, min, { uri: p.uri, record: { ...p.record, reply: { root: { uri: mineNew, cid: CID }, parent: { uri: mineNew, cid: CID } } } }); };
  await answer(/app\.bsky\.notification\.listNotifications/, { notifications: [n('like', KAI, 1), n('like', MIRA, 1), n('like', LENA, 2), said(NORA, 3, 'What a morning! Save me a spot next time 🎈'), n('repost', TEO, 4), n('follow', IVO, 6, { uri: `at://${IVO.did}/app.bsky.graph.follow/z`, reasonSubject: undefined, record: { $type: 'app.bsky.graph.follow', subject: ME.did, createdAt: ago(6) } }), said(LENA, 9, 'The colours on that one!'), n('like', TEO, 40, { reasonSubject: MY_POSTS[1].post.uri, isRead: true }), n('repost', MIRA, 70, { reasonSubject: MY_POSTS[2].post.uri, isRead: true })], seenAt: ago(30), priority: false });
  // Trends' network card: a normal day, kept from an earlier visit.
  const HOUR = 3600e3, hour = Math.floor(NOW.getTime() / HOUR) * HOUR;
  const day = Array.from({ length: 24 }, (_, i) => { const all = Math.round(430 + 120 * Math.sin((i - 9) / 3.8) + 18 * Math.sin(i * 2.3)); return { at: hour - (23 - i) * HOUR, all, post: Math.round(all * 0.11), like: Math.round(all * 0.62), repost: Math.round(all * 0.09), follow: Math.round(all * 0.12) }; });
  await page.addInitScript(({ d, at }) => { localStorage.setItem('skyreels_network_day', JSON.stringify(d)); localStorage.setItem('skyreels_network_hosts', JSON.stringify({ active: 2418, accounts: 41_300_000, at })); }, { d: day, at: NOW.getTime() });
  // Its live number: a stream that runs on the page's own clock.
  await page.addInitScript(() => {
    const Real = window.WebSocket;
    window.WebSocket = function (url, p) {
      if (!String(url).includes('jetstream')) return new Real(url, p);
      const ws = { onmessage: null, close: () => clearInterval(timer) }; let t = 0;
      const timer = setInterval(() => { t++; for (let i = 0; i < 25 + Math.round(3 * Math.sin(t / 9)); i++) ws.onmessage?.({ data: JSON.stringify({ time_us: t, kind: 'commit', commit: { operation: 'create', collection: 'app.bsky.feed.like' } }) }); }, 50);
      return ws;
    };
  });
  page.on('filechooser', (f) => f.setFiles(path.join(work, 'art', 'balloons.jpg')));
};

const st = await openStage({ work, name: sceneName, every, scale: 3, setup, firstText: 'The sky would not stop dancing' });
const { page, wait, tap, tapOn, swipe, settle, film, until, cam, camOn, speed, type, finish } = st;
const up = () => swipe(205, 610, 215, 270);
const nav = page.locator('div[class*="z-[66]"] button');
const seen = (loc) => loc.filter({ visible: true });
const button = (name, exact = true) => seen(page.getByRole('button', { name, exact }));
const text = (t) => seen(page.getByText(t, { exact: true }));
const go = async (loc, ms) => { await until(loc); await tapOn(loc); await wait(ms); };

const SCENES = {
  // Home → the carousel → comments and one of its threads → the author's card → network identity → full profile → Replies
  async home() {
    film(); await wait(1500); await up(); await wait(750);
    await swipe(320, 420, 90, 425); await wait(600); await swipe(320, 420, 90, 425); await wait(650);
    await tap(190, 390); await wait(110); await tap(190, 390); await wait(850);
    await go(page.locator('[data-active] button:has(svg.lucide-message-circle)'), 900);
    await until(page.locator('[data-view-replies]')); await camOn(page.locator('[data-view-replies]'), 1.35); await wait(650);
    await tapOn(page.locator('[data-view-replies]')); await wait(1300);
    await go(page.locator('[data-comment$="/r1a"] [aria-label="Like comment"]'), 900);
    cam(); await go(button('Up one level'), 750);
    await tap(195, 60); await wait(750);
    await go(page.locator('[data-active] [data-username-pill]'), 1200);
    await go(page.locator('[data-user-card] [aria-label="Identity details"]'), 700);
    await camOn(page.locator('[data-identity-drawer] [data-identity-row]').nth(1), 1.3); await wait(1300);
    await go(page.locator('[data-identity-row="History"] button'), 1300);
    cam(); await tap(195, 60); await wait(800);
    const c = await page.locator('[data-user-card]').boundingBox(); await swipe(195, c.y + 40, 200, c.y - 260, 260); await wait(1500);
    await swipe(200, 640, 205, 430, 300); await wait(700);
    await go(seen(page.locator('[data-profile-tabs] button[aria-label="Replies"]')), 1500);
  },
  // Explore and what it shows → Feeds in passing → Trends → one of them, searched → its posts as a gallery
  async explore() {
    await tapOn(nav.nth(1)); await settle(); await page.waitForTimeout(1200); await settle();
    const section = (name) => page.getByRole('button', { name, exact: true });
    await go(section('trends'), 3600); await go(section('explore'), 700); await tapOn(nav.nth(0)); await settle();
    film(); await wait(250); await tapOn(nav.nth(1)); await wait(700);
    await swipe(200, 620, 205, 330, 280); await wait(650);
    await go(button('Choose topics'), 800);
    const sheet = page.getByRole('dialog', { name: 'Explore topics' });
    await camOn(sheet.getByRole('switch', { name: 'Science in Mix' }), 1.3); await wait(500);
    await tapOn(sheet.getByRole('switch', { name: 'Food in Mix' })); await wait(450);
    await tapOn(sheet.getByRole('button', { name: 'Pin Food to the bar' })); await wait(500);
    await tapOn(sheet.getByRole('switch', { name: 'Architecture in Mix' })); await wait(450);
    await tapOn(sheet.getByRole('button', { name: 'Pin Architecture to the bar' })); await wait(650);
    cam(); await tap(195, 40); await wait(800);
    await swipe(330, 420, 70, 425); await wait(1100);
    await swipe(330, 420, 70, 425); await wait(1500);
    await go(page.locator('[data-trend="t0"]'), 550); await go(page.getByText('Search for “', { exact: false }), 1200);
    const filters = page.locator('[data-search-filters]');
    await go(filters.getByRole('radio', { name: 'Posts' }), 900);
    await go(filters.getByRole('button', { name: 'Show as grid' }), 800);
    await swipe(200, 600, 205, 380, 300); await wait(900);
  },
  // The menu → My feeds → how one of them works → that feed
  async feeds() {
    await settle(); film(); await wait(250);
    await go(button('Open menu'), 800); await go(text('My Feeds'), 900);
    await until(text('Quiet Landscapes')); const row = await text('Quiet Landscapes').last().boundingBox(); await tap(350, row.y + 24); await wait(1000);
    const sheet = page.getByRole('dialog', { name: 'Feed details' });
    await go(sheet.getByRole('button', { name: /Show details/ }), 700);
    await camOn(sheet.locator('[data-feed-step="Includes"]'), 1.35); await wait(1400);
    await go(sheet.locator('[data-feed-words="only"]'), 1200); await go(sheet.locator('[data-feed-words-view="only"]').getByRole('button', { name: 'Back' }), 600);
    cam(); await tap(195, 40); await wait(450);
    await go(text('Quiet Landscapes'), 1300); await up(); await wait(900);
  },
  // A post: a photo, words, 3 emojis, who can reply → my profile with it → description and links
  async compose() {
    await settle(); film(); await wait(250);
    await tapOn(nav.nth(2)); await wait(800); await go(page.locator('[data-start-upload]'), 700);
    const words = page.locator('[data-composer-text]'); await until(words); await wait(250);
    await tapOn(words); await wait(250); await type(WORDS + ' ', 2); await wait(150);
    const sheet = page.locator('[data-composer]');
    await go(sheet.getByRole('button', { name: 'Emoji' }), 750);
    const tabs = page.locator('[data-emoji-categories]');
    const pick = async (e) => { const l = page.locator('[data-emoji-category] button').filter({ hasText: e }).first(); await l.evaluate((el) => el.scrollIntoView({ block: 'center' })); await wait(200); await tapOn(l); await wait(260); };
    await until(tabs); await camOn(tabs, 1.3); await wait(250);
    for (const e of ['🎈', '☀️', '🎉']) await pick(e);
    cam(); await wait(150); await tap(195, 40); await wait(650);
    await go(page.locator('[data-interaction-button]'), 700);
    const who = page.locator('[data-composer-panel="interaction"]');
    await camOn(who.getByRole('checkbox', { name: 'Your followers' }), 1.35); await wait(500);
    await tapOn(who.getByRole('checkbox', { name: 'Your followers' })); await wait(750);
    cam(); await tapOn(who.getByRole('button', { name: 'Save' })); await wait(700);
    await tapOn(sheet.getByRole('button', { name: 'Post', exact: true })); await wait(1000);
    await tapOn(nav.nth(4)); await wait(700);
    await swipe(200, 330, 205, 600, 420); await until(page.locator('[data-post-uri$="/new"], img[src*="balloons"]')); await wait(1500); // the new post arrives with a pull to refresh
    await go(seen(page.locator('button:text-is("Edit profile")')), 850);
    speed(1.5); await tapOn(page.getByLabel('Description', { exact: true })); await wait(200); await type('Chasing balloons and good light.', 1); await wait(250);
    for (const [url, title] of [['sol.demo/prints', 'Prints'], ['sol.demo/journal', 'Journal']]) {
      await go(button('Add link'), 450); await page.getByLabel('Link address').focus(); await type(url, 1); await wait(100);
      await tapOn(page.getByLabel('Link title')); await page.getByLabel('Link title').focus(); await type(title, 1); await wait(150);
      await tapOn(page.locator('[data-link-form]').getByRole('button', { name: 'Add', exact: true })); await wait(450);
    }
    speed(1); await tapOn(button('Save')); await wait(900);
    await camOn(page.locator('[data-profile-link-chips]').filter({ visible: true }), 1.3); await wait(1300); cam(); await wait(700);
  },
  // What the post brought → the library → sharing
  async end() {
    await settle(); film(); await wait(300);
    await go(button('Open notifications'), 900); await camOn(page.locator('[data-notif-group]').nth(1), 1.25); await wait(1700);
    cam(); await wait(500); await swipe(90, 500, 330, 505, 200); await wait(700);
    await go(button('Open menu'), 700); await go(text('Saved'), 1200); await tap(195, 40); await wait(700);
    await go(page.locator('[data-active]').getByRole('button', { name: 'Share' }), 900);
    await go(page.locator('[data-share-person]').nth(1), 450); await go(page.locator('[data-share-person]').nth(2), 450);
    await go(button(/^Send/), 1500);
  },
};
try { await SCENES[sceneName](); await finish(); } catch (e) { await page.screenshot({ path: path.join(work, `fail-${sceneName}.png`) }); console.log(sceneName, 'FAILED', e.message.split('\n')[0], e.stack.split('\n').find((l) => l.includes('tour.mjs'))); process.exit(1); }
