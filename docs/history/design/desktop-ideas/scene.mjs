// The real app on a big screen with the demo tour's invented people (docs/demo/tour.mjs), for ideas.mjs.
// <W>/raw: public-domain photos (docs/demo/photos.mjs, npm's @stdlib/datasets-img-*); <W>/sq: square cuts for profile photos.
// They are not kept in the repository.
import path from 'node:path';
import { mockBluesky, mockPost, ALICE, BOB, NOW } from '../../../../tests/mockBluesky.ts';
import fs from 'node:fs'; import http from 'node:http'; import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); const { chromium } = require('@playwright/test'); const sharp = require('sharp');

const work=process.argv[2], sceneName='end';
const pic = (n) => `https://img.mock.test/${n}`;
const DAY = 1440, CID = mockPost('x', BOB, '').cid;
const ago = (min) => new Date(NOW.getTime() - min * 60_000).toISOString();

// ── People
const did = (s) => 'did:plc:' + (s + 'k4sky7ridge5qxmwe2abcdefgh').slice(0, 24);
const ME = Object.assign(ALICE, { did: did('solvega'), handle: 'sol.skyreels.social', displayName: 'Sol Vega', description: '', avatar: pic('av-sol'), banner: pic('trail'), followersCount: 1286, followsCount: 214, postsCount: 97 });
const mine = (kind, n) => `at://${ME.did}/app.bsky.${kind}/${n}`;
const NORA = Object.assign(BOB, { did: did('noravale'), handle: 'noravale.com', displayName: 'Nora Vale', avatar: pic('av-nora'), banner: pic('lake'), description: 'Mountains, long walks and first light.\nPrints and wallpapers every Sunday.', followersCount: 18240, followsCount: 312, postsCount: 486, createdAt: '2023-04-15T12:00:00.000Z' });
const person = (n, name, about, handle = name.split(' ')[0].toLowerCase() + '.skyreels.social') => ({ did: did(name.toLowerCase().replace(/\W/g, '')), handle, displayName: name, description: about, avatar: pic('av-' + name.split(' ')[0].toLowerCase()), labels: [], associated: { chat: { allowIncoming: 'all' } }, viewer: { following: mine('graph.follow', n) }, followersCount: 2400 + n * 713, followsCount: 200, postsCount: 90 + n * 31, indexedAt: ago(9999) });
const KAI = person(3, 'Kai Moreno', 'Night skies and slow videos.', 'kaimoreno.app'), LENA = person(4, 'Lena Fox', 'Small places, long roads.'), IVO = person(5, 'Ivo Park', 'Colour, wherever it is.', 'ivopark.studio'), MIRA = person(6, 'Mira Sol', 'The sea, every day.'), TEO = person(7, 'Teo Lind', 'Fog collector.');
const PEOPLE = [NORA, KAI, LENA, IVO, MIRA, TEO];

// ── Posts
const have = fs.readdirSync(work+'/raw').filter(f=>f.endsWith('.jpg')).map(f=>f.slice(0,-4));
const ORDER = ['parrot','road','neon','petals','jelly','sunset','valley','cat','moon','autumn','pineapple','stars','windows','dog','breakfast','falls','coast','city','forest','rain','storm','trail','alley','dusk'];
const POOL = ['z-nagasaki-boats','path','z-allium-oreophilum','lake','z-french-alpine-landscape','hut','z-locomotion-house-cat','balloons','z-acanthus-mollis','z-dust-bowl-home','z-airplane-from-above'];
export const MAP = Object.fromEntries(ORDER.map((n,i)=>[n,have.includes(n)?n:POOL[i%POOL.length]])); MAP.waves='lake'; MAP.snowfall='path';
const real = (n) => MAP[n] ?? n;
const sizes = Object.fromEntries(await Promise.all(fs.readdirSync(work+'/raw').filter(f=>f.endsWith('.jpg')).map(async f=>{const m=await sharp(work+'/raw/'+f).metadata();return [f.slice(0,-4),{width:m.width,height:m.height}]})));
const images = (...n) => ({ $type: 'app.bsky.embed.images#view', images: n.map((x) => ({ thumb: pic(x), fullsize: pic(x), alt: '', aspectRatio: sizes[real(x)] ?? { width: 1080, height: 1920 } })) });
const post = (id, who, text, embed, min, likes, replies = 4, reposts = 6) => ({ ...mockPost(id, who, text, embed, min), likeCount: likes, replyCount: replies, repostCount: reposts });
const video = (n) => ({ $type: 'app.bsky.embed.video#view', cid: CID, playlist: n, thumbnail: pic(n), aspectRatio: { width: 1080, height: 1920 } });
const SNOWFALL = post('snowfall', KAI, 'First snow at the falls. Nobody else around ❄️', video('snowfall'), 95, 3870, 112, 264);
const CABIN = post('cabin', LENA, 'Three quiet places I keep going back to', images('hut', 'path', 'lake'), 42, 1204, 14, 31);
const WAVES = post('waves', MIRA, 'One minute of this fixes any day 🌊', video('waves'), 130, 2962, 37, 185);
const FEED = [SNOWFALL, CABIN, WAVES];
const MOONRISE = post('moonrise', NORA, 'The view I would wake up early for 🌕', images('moon'), 25, 2418, 63, 210);
const NIGHT = [MOONRISE, post('nstars', KAI, 'No moon, no clouds.', images('stars'), 70, 940), post('njelly', MIRA, 'Night, but under water.', images('jelly'), 120, 811)];
// Who, of the people I follow, liked each post (the pill under its text).
const LIKED = { snowfall: [MIRA, TEO, NORA, LENA, IVO], cabin: [KAI, IVO, MIRA], waves: [LENA, KAI, TEO, IVO], 'l-forest': [LENA, MIRA], 'l-valley': [KAI, TEO, MIRA], new: [KAI, MIRA, LENA] };
const node = (p, replies = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: { ...p, replyCount: replies.length }, replies });
const answerTo = (parent, p) => ({ ...p, record: { ...p.record, reply: { root: { uri: CABIN.uri, cid: CID }, parent: { uri: parent.uri, cid: CID } } } });
const re = (id, who, text, min, likes, replies = [], parent = CABIN) => node(answerTo(parent, post(id, who, text, undefined, min, likes, 0, 0)), replies);
const R1 = post('r1', KAI, '', undefined, 38, 0);
const THREAD = node(CABIN, [
  re('r1', KAI, 'The first one looks like another planet. Where is this?', 38, 24, [
    re('r1a', LENA, 'Up north, two hours by train. Go in September!', 35, 18, [], R1), re('r1d', MIRA, 'I will bring the coffee ☕ Who is in?', 31, 14, [], R1),
    re('r1c', TEO, 'Me! Went last year, the light was unreal.', 27, 9, [], R1), re('r1b', LENA, 'Then it is a plan 🎒', 24, 11, [], R1), re('r1e', KAI, 'Best comments section of the week.', 20, 6, [], R1)]),
  re('r2', MIRA, 'That tiny house under the mountain 😍', 36, 17), re('r3', IVO, 'I would hang the second one on my wall.', 30, 12, [re('r3a', LENA, 'I can send you a print!', 28, 8)]),
  re('r4', TEO, 'Is that water as cold as it looks?', 25, 7), re('r5', KAI, 'Worth every step.', 19, 5), re('r6', MIRA, 'The last one is my new wallpaper', 12, 9)]);
const ALL = ['parrot', 'road', 'neon', 'petals', 'jelly', 'sunset', 'valley', 'cat', 'moon', 'autumn', 'pineapple', 'stars', 'hut', 'windows', 'dog', 'lake', 'breakfast', 'falls', 'coast', 'balloons', 'city', 'forest', 'rain', 'storm'];
const NORAS = ['moon', 'road', 'lake', 'autumn', 'forest', 'sunset', 'valley', 'dog', 'stars', 'path', 'falls', 'hut', 'coast', 'trail', 'storm', 'petals', 'balloons', 'cat'].map((n, i) => ({ post: post(`n${i}-` + n, NORA, '', images(n), 25 + i * 2 * DAY, 1204 - i * 47, 20, 9) }));
const NORAS_REPLIES = [[KAI, 'snowfall', 'First snow at the falls. Nobody else around ❄️', 'I could watch this for hours.'], [MIRA, 'waves', 'One minute of this fixes any day 🌊', 'Can I have two?'], [LENA, 'path', 'Three quiet places I keep going back to', 'The foggy one is my favourite.'], [IVO, 'windows', 'Five minutes late because of this.', 'I would have missed the whole day.'], [TEO, 'forest', 'Fog, again. I am not complaining.', 'Keep them coming, please.']].map(([who, p, text, words], i) => {
  const root = post('q' + i, who, text, images(p), 300 + i * 200, 420 - i * 31);
  const mineP = post('a' + i, NORA, words, undefined, 280 + i * 200, 32 - i * 4, 1, 0);
  return { post: { ...mineP, record: { ...mineP.record, reply: { root: { uri: root.uri, cid: CID }, parent: { uri: root.uri, cid: CID } } } }, reply: { root, parent: root } };
});
const MY_POSTS = ['trail', 'breakfast', 'pineapple', 'cat', 'alley', 'rain', 'city', 'coast', 'dusk'].map((n, i) => ({ post: post('m' + i, ME, '', images(n), 3 * DAY + i * 4 * DAY, 210 - i * 13) }));
const WORDS = 'First flight of the year', ABOUT = 'Chasing balloons and good light.', LINKS = [['solvega.com/prints', 'Prints'], ['solvega.com/journal', 'Journal']];

// ── Feeds, a list and trends
const feedUri = (n) => `at://${NORA.did}/app.bsky.feed.generator/${n}`;
const FEEDS = [['photos', 'Photos', 'moon', 'Good pictures from all over.'], ['quiet', 'Quiet Landscapes', 'forest', 'Mountains, lakes and first light. Real photos, newest first.'], ['night', 'Night Sky', 'stars', 'Stars, full moons and long exposures.'], ['street', 'City Lights', 'city', 'Streets after dark.'], ['joys', 'Small Joys', 'cat', 'One nice thing a day.'], ['sea', 'By the Sea', 'coast', 'Waves, harbours and salt.'], ['colour', 'Pure Colour', 'windows', 'The brighter the better.'], ['flowers', 'In Bloom', 'petals', 'Whatever is flowering now.']]
  .map(([id, displayName, a, description], i) => ({ $type: 'app.bsky.feed.defs#generatorView', uri: feedUri(id), cid: CID, did: 'did:web:skyfeed.me', creator: PEOPLE[i % 6], displayName, description, avatar: pic('av-' + a), likeCount: 4120 - i * 377, indexedAt: '2024-03-10T00:00:00.000Z', acceptsInteractions: true, labels: [], viewer: {} }));
const LIST = `at://${NORA.did}/app.bsky.graph.list/hikers`;
const RULES = { $type: 'app.bsky.feed.generator', did: 'did:web:skyfeed.me', displayName: 'Quiet Landscapes', createdAt: '2024-03-05T00:00:00.000Z', skyfeedBuilder: { blocks: [
  { type: 'input', inputType: 'feed', feedUri: feedUri('night') }, { type: 'input', inputType: 'list', listUri: LIST, historySeconds: 604800 },
  { type: 'regex', value: 'mountain|sunrise|lake|forest|fog|#landscape', target: 'text|alt_text', caseSensitive: false }, { type: 'regex', value: 'promo|giveaway', invert: true },
  { type: 'remove', subject: 'item', value: 'reply' }, { type: 'remove', subject: 'image_count' }, { type: 'sort', sortType: 'created_at', sortDirection: 'desc' }] } };
const QUIET = ['forest', 'valley', 'autumn', 'road'].map((n, i) => ({ post: post('l-' + n, [TEO, LENA, NORA, IVO][i], ['Fog, again. I am not complaining.', 'Not one straight line.', 'My favourite road, from above.', 'Keep going.'][i], images(n), 20 + i * 40, 731 - i * 90, 12, 20) }));
const TRENDS = [['Comet over the Andes', 12840, 'hot', 'science-tech', 5, [KAI, NORA, TEO]], ['Balloon festival', 8420, 'trending', 'culture', 9, [LENA, MIRA]], ['First autumn colours', 5310, 'trending', 'other', 14, [NORA, TEO]], ['Midnight photo walk', 3275, 'saturated', 'culture', 20, [IVO, KAI]], ['Open studio weekend', 2190, 'cooling', 'culture', 31, [IVO]], ['Slow trains', 1460, 'cooling', 'other', 40, [MIRA]]]
  .map(([displayName, postCount, status, category, h, actors], i) => ({ topic: 't' + i, displayName, postCount, status, category, startedAt: ago(h * 60), link: '/x' + i, actors }));
const FOUND = [['stars', KAI, 'Comet over the Andes, 40 seconds, no filter.'], ['hut', LENA, 'Waiting for the comet over the Andes. Tea is ready.'], ['moon', NORA, 'The moon tried to steal the show from the comet over the Andes.'], ['forest', TEO, 'Came for the comet over the Andes. Fog won.'], ['sunset', LENA, 'Ten minutes before the comet over the Andes.'], ['city', IVO, 'You can see the comet over the Andes even from here!'], ['dusk', MIRA, 'Got it!'], ['lake', NORA, 'Best seat in the house.'], ['road', TEO, 'On the way to see it.'], ['storm', MIRA, 'Not the light we were waiting for.'], ['neon', IVO, 'Nobody here is looking up.'], ['balloons', LENA, 'A closer look at the sky.'], ['valley', TEO, 'Camp for tonight.'], ['cat', NORA, 'Up all night. So is he.'], ['coast', MIRA, 'And then the sun came up.'], ['breakfast', NORA, 'Home for breakfast.'], ['rain', IVO, 'Clouds. Of course.'], ['trail', LENA, 'On the way down.']]
  .map(([p, who, text], i) => post('c' + i, who, text, images(p), 12 + i * 17, 1840 - i * 97, 30 - i, 62 - i * 3));

const asked = [];
const mixed = (names, tag, k) => names.map((n, i) => ({ post: post(`${tag}-${n}`, PEOPLE[(i + k) % 6], '', images(n), 60 + i * 50, 90 + ((k * 137 + i * 77) % 880)) }));

const setup = async ({ page, answer, base }) => {
  for (const p of [SNOWFALL, WAVES]) p.embed.playlist = `${base}/${p.uri.split('/').pop()}.webm`;
  const { state } = await mockBluesky(page, { runningClock: true });
  state.profileRecord = { $type: 'app.bsky.actor.profile', displayName: ME.displayName };
  const saved = state.preferences.find((p) => p.$type.endsWith('V2'));
  saved.items = ['photos', 'quiet', 'night', 'street', 'joys'].map((id, i) => ({ id: 'f' + i, type: 'feed', value: feedUri(id), pinned: i < 3 }));
  Object.assign(state.preferences.find((p) => p.$type.endsWith('savedFeedsPref')), { pinned: saved.items.map((x) => x.value), saved: saved.items.map((x) => x.value) });

  // The last scene starts where the one before ended: my profile with its new post, description and links.
  if (sceneName === 'end') {
    state.profileRecord.description = ABOUT;
    LINKS.forEach(([url, title], i) => { state.linkRecords[mine('actor.link', 'k' + i)] = { url: 'https://' + url, title }; });
    state.profileRecord.links = LINKS.map((_, i) => ({ uri: mine('actor.link', 'k' + i), cid: CID }));
  }
  const isPosted = () => sceneName === 'end' || state.writes.some((w) => w.method === 'com.atproto.repo.createRecord' && w.body?.collection === 'app.bsky.feed.post');
  const posted = () => { const w = state.writes.find((x) => x.body?.collection === 'app.bsky.feed.post'); return { post: w ? post('new', ME, w.body.record.text, images('balloons'), 0, 0, 0, 0) : post('new', ME, WORDS + ' 🎈☀️🎉', images('balloons'), 2, 48, 2, 2) }; };
  await answer(/com\.atproto\.repo\.uploadBlob/, { blob: { $type: 'blob', ref: { $link: 'bafkreih6d4oyd2yzjnwmrhq6kq3cqsbgnxbudpikkfrqpkmyg5hsw6ce4i' }, mimeType: 'image/jpeg', size: 70000 } });
  await answer(/app\.bsky\.feed\.getTimeline/, { feed: FEED.map((p) => ({ post: p })) });
  await answer(/app\.bsky\.feed\.getFeed\?/, (q) => {
    const uri = q.get('feed'); if (uri === feedUri('photos')) return { feed: FEED.map((p) => ({ post: p })), reqId: 'r' };
    if (uri === feedUri('night')) return { feed: NIGHT.map((p) => ({ post: p })), reqId: 'r' };
    if (uri === feedUri('quiet')) return { feed: QUIET, reqId: 'r' };
    if (!asked.includes(uri)) asked.push(uri); const k = asked.indexOf(uri);
    return { feed: mixed([0, 1, 2, 3, 4, 5].map((m) => ALL[(k + 6 + m * 4 + Math.floor(m / 3)) % 24]), 'x' + k, k), reqId: 'r' };
  });
  await answer(/app\.bsky\.feed\.getAuthorFeed/, (q) => {
    if (q.get('actor') === ME.did || q.get('actor') === ME.handle) return { feed: [...(isPosted() ? [posted()] : []), ...MY_POSTS] };
    return { feed: q.get('filter') === 'posts_with_replies' ? NORAS_REPLIES : NORAS };
  });
  const every_ = [...FEED, ...NIGHT, ...FOUND, ...QUIET.map((x) => x.post), ...NORAS.map((x) => x.post), ...MY_POSTS.map((x) => x.post)];
  await answer(/app\.bsky\.feed\.getPosts\?/, (q) => ({ posts: q.getAll('uris').map((u) => (u.endsWith('/new') ? post('new', ME, WORDS + ' 🎈☀️🎉', images('balloons'), 2, 48) : every_.find((p) => p.uri === u))).filter(Boolean) }));
  await answer(/app\.bsky\.feed\.getPostThread/, { thread: THREAD });
  await answer(/app\.bsky\.feed\.getLikes/, (q) => ({ uri: q.get('uri'), likes: (LIKED[q.get('uri').split('/').pop()] ?? []).map((actor, i) => ({ actor: actor === NORA ? { ...NORA, viewer: { following: mine('graph.follow', 'n') } } : actor, createdAt: ago(5 + i), indexedAt: ago(5 + i) })) }));
  // The library's other tabs
  await answer(/app\.bsky\.feed\.getActorLikes/, { feed: ['moon', 'waves', 'autumn', 'jelly', 'dog', 'windows', 'parrot', 'road', 'alley', 'lake', 'valley', 'sunset'].map((n, i) => ({ post: { ...post('k-' + n, PEOPLE[i % 6], '', n === 'waves' ? WAVES.embed : images(n), 60 + i * 90, 900 - i * 41), viewer: { like: mine('feed.like', n) } } })) });
  await answer(/app\.bsky\.graph\.getLists\?/, { lists: [['Photographers I love', 'sunset', 24], ['People from the north trail', 'forest', 11], ['Street photographers', 'neon', 38], ['Friends', 'balloons', 9], ['Night sky people', 'stars', 57]].map(([name, a, listItemCount], i) => ({ uri: mine('graph.list', 'l' + i), cid: CID, name, purpose: 'app.bsky.graph.defs#curatelist', creator: ME, listItemCount, avatar: pic('av-' + a), indexedAt: ago(9999), viewer: {}, labels: [] })) });
  if (sceneName === 'end') await page.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: 'skyreels_view_history:' + ME.did, v: JSON.stringify([...QUIET.map((x) => x.post), MOONRISE, WAVES, CABIN, SNOWFALL, ...FOUND.slice(0, 6)].map((p, i) => ({ uri: p.uri, seenAt: NOW.getTime() - (4 + i * (i > 7 ? 190 : 9)) * 60_000, authorName: p.author.displayName, authorHandle: p.author.handle, authorAvatar: p.author.avatar, text: p.record.text, thumb: p.embed.thumbnail ?? p.embed.images[0].thumb, isVideo: !!p.embed.playlist }))) });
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
  await answer(/plc\.directory/, [op(1006, 'nora.skyreels.social'), op(640, 'nora.skyreels.social'), op(212, NORA.handle)]);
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


export const open = async (w, h, scale = 1, ls = {}) => {
  const DIST=new URL('../../../../dist/', import.meta.url).pathname; const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webm':'video/webm'};
  const server=http.createServer((q,r)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname);const f=p.endsWith('.webm')?work+'/art/'+p.slice(1):DIST+(p==='/'?'index.html':p.slice(1));if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
    let b=fs.readFileSync(f); if(/\.js$/.test(p)) b=Buffer.from(b.toString().replace('`bsky.social`,`eurosky.social`','`bsky.social`,`skyreels.social`,`eurosky.social`'));
    r.writeHead(200,{'content-type':T[path.extname(f)]??'application/octet-stream'});r.end(b)});
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok)); const base=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'}); const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:scale,serviceWorkers:'block',locale:'en-US',timezoneId:'UTC'}); const page=await ctx.newPage();
  const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS'};
  const answer=(re,body)=>page.route(re,route=>route.request().method()==='OPTIONS'?route.fallback():route.fulfill({status:200,headers:CORS,contentType:'application/json',body:JSON.stringify(typeof body==='function'?body(new URL(route.request().url()).searchParams):body)}));
  await setup({page,answer,base});
  await page.route(/img\.mock\.test/,route=>{const n=new URL(route.request().url()).pathname.slice(1);const f=n.startsWith('av-')?`${work}/sq/${n}.jpg`:`${work}/raw/${real(n)}.jpg`;return fs.existsSync(f)?route.fulfill({status:200,headers:{...CORS,'cache-control':'max-age=9999'},contentType:'image/jpeg',body:fs.readFileSync(f)}):route.fulfill({status:404,headers:CORS})});
  await page.addInitScript((ls)=>{localStorage.setItem('skyreels_hide_text_only','0');for(const k in ls)localStorage.setItem(k,ls[k])},ls);
  await page.goto(base); await page.locator(w < 768 ? '[data-active]' : '[data-sidebar]').first().waitFor(); await page.waitForTimeout(2500);
  return {page,close:async()=>{await browser.close();server.close();}};
};
