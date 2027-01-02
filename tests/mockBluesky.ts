import type { Locator, Page, Route } from '@playwright/test';

// Fake Bluesky backend. Nothing here reaches the real network or a real account.

export const NOW = new Date('2026-01-15T12:00:00Z');
const at = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();

/** As Bluesky answers about somebody a trusted source verified; `null` for the ones it hasn't. */
export const VERIFIED = { verifications: [{ issuer: 'did:plc:mockbluesky', issuerDisplayName: 'Bluesky', issuerHandle: 'bsky.app', uri: 'at://did:plc:mockbluesky/app.bsky.graph.verification/v1', isValid: true, createdAt: '2025-04-21T10:00:00.000Z' }], verifiedStatus: 'valid', trustedVerifierStatus: 'none' };

const profile = (n: number, handle: string, displayName: string) => ({
  $type: 'app.bsky.actor.defs#profileViewDetailed',
  did: `did:plc:testuser${n}`,
  handle,
  displayName,
  avatar: `https://img.mock.test/avatar-${n}.svg`,
  banner: `https://img.mock.test/banner-${n}.svg`,
  description: `Bio of ${displayName}. Landscapes and short videos.`,
  followersCount: 1234 * n,
  followsCount: 56 * n,
  postsCount: 78 * n,
  indexedAt: at(9999),
  viewer: { muted: false, blockedBy: false },
  labels: [],
  verification: VERIFIED as Record<string, unknown> | undefined,
});

export const ALICE = profile(1, 'alice.mock.test', 'Alice Mock');
export const BOB = profile(2, 'bob.mock.test', 'Bob Mock');
const PROFILES = [ALICE, BOB];

/** The kind of password the fake sessions are signed in with (MockOptions.access): the token's `scope`, as Bluesky's
 *  server writes it. Set by each mockBluesky call. */
let sessionScope = 'com.atproto.access';
const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (p: typeof ALICE, suffix = 'old') => ({
  did: p.did,
  handle: p.handle,
  email: 'mock@mock.test',
  emailConfirmed: true,
  active: true,
  // A readable token (header.payload.…) whose last part still names the account, as the fake server matches it.
  accessJwt: `${b64url({ alg: 'ES256K', typ: 'at+jwt' })}.${b64url({ scope: sessionScope, sub: p.did, exp: 4102444800 })}.access-${p.did}-${suffix}`,
  refreshJwt: `refresh-${p.did}-${suffix}`,
});

/** The size each picture was declared with (`trueShapes` serves them so; the rest of the tests get a square). */
const SIZES = new Map<string, [number, number]>();
const image = (id: string, width: number, height: number) => (SIZES.set(id, [width, height]), {
  thumb: `https://img.mock.test/${id}.svg`,
  fullsize: `https://img.mock.test/${id}.svg`,
  alt: `Mock image ${id}`,
  aspectRatio: { width, height },
});

const post = (id: string, author: any, text: string, embed?: any, minutesAgo = 30) => ({
  $type: 'app.bsky.feed.defs#postView',
  uri: `at://${author.did}/app.bsky.feed.post/${id}`,
  cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a',
  author,
  record: { $type: 'app.bsky.feed.post', text, createdAt: at(minutesAgo) },
  embed,
  replyCount: 3,
  repostCount: 12,
  likeCount: 345,
  quoteCount: 1,
  indexedAt: at(minutesAgo),
  viewer: {},
  labels: [],
});

/** A post view, for tests that answer a call with their own posts. */
export const mockPost = post;

const imagesEmbed = (...images: any[]) => ({ $type: 'app.bsky.embed.images#view', images });

const portrait = post('portrait', BOB, 'A portrait photo with a caption that is long enough to wrap onto a second line.',
  imagesEmbed(image('portrait', 900, 1600)));
const landscape = post('landscape', ALICE, 'A landscape photo.', imagesEmbed(image('landscape', 1600, 900)), 90);
const gallery = post('gallery', BOB, 'A gallery with three images.',
  imagesEmbed(image('g1', 1000, 1000), image('g2', 900, 1600), image('g3', 1600, 900)), 180);
const quote = post('quote', ALICE, 'Quoting a photo.', {
  $type: 'app.bsky.embed.record#view',
  record: {
    $type: 'app.bsky.embed.record#viewRecord',
    uri: portrait.uri, cid: portrait.cid, author: BOB, value: portrait.record,
    embeds: [portrait.embed], indexedAt: portrait.indexedAt, labels: [],
    likeCount: 345, replyCount: 3, repostCount: 12,
  },
}, 240);
const POSTS = [portrait, landscape, gallery, quote];
const FEED = POSTS.map((p) => ({ post: p }));

const FEED_URI = `at://${BOB.did}/app.bsky.feed.generator/photos`;
const GENERATOR = {
  $type: 'app.bsky.feed.defs#generatorView',
  uri: FEED_URI, cid: portrait.cid, did: 'did:web:feed.mock.test', creator: BOB,
  displayName: 'Mock Photos', description: 'A mock feed.', acceptsInteractions: true,
  avatar: 'https://img.mock.test/feed.svg', likeCount: 99, indexedAt: at(9999), labels: [], viewer: {},
};

const reply = (id: string, author: any, text: string) => ({
  $type: 'app.bsky.feed.defs#threadViewPost',
  // No replies of its own (replyCount 0): a reply with a count but none loaded would show "View n replies".
  post: { ...post(id, author, text, undefined, 10), replyCount: 0 },
  replies: [],
});

const responses: Record<string, (params: URLSearchParams) => unknown> = {
  'app.bsky.actor.getProfile': (q) => PROFILES.find((p) => [p.did, p.handle].includes(q.get('actor') ?? '')) ?? BOB,
  'app.bsky.feed.getFeedGenerators': () => ({ feeds: [GENERATOR] }),
  'app.bsky.feed.getFeedGenerator': () => ({ view: GENERATOR, isOnline: true, isValid: true }),
  // Bob made one feed (his profile's Feeds tab).
  'app.bsky.feed.getActorFeeds': (q) => ({ feeds: q.get('actor') === BOB.did ? [GENERATOR] : [] }),
  'app.bsky.unspecced.getPopularFeedGenerators': () => ({ feeds: [GENERATOR] }),
  'app.bsky.unspecced.getTrendingTopics': () => ({ topics: [], suggested: [] }),
  'app.bsky.unspecced.getTrends': () => ({ trends: [] }),
  'com.atproto.sync.listHosts': () => ({ hosts: [] }),
  // Like a real feed: each item carries its feedContext and the page a reqId (feed feedback).
  'app.bsky.feed.getFeed': () => ({ feed: FEED.map((f, i) => ({ ...f, feedContext: `ctx-${i}` })), reqId: 'req-1' }),
  'app.bsky.feed.getTimeline': () => ({ feed: FEED }),
  'app.bsky.feed.getAuthorFeed': () => ({ feed: FEED }),
  'app.bsky.feed.getActorLikes': () => ({ feed: [] }),
  'app.bsky.feed.searchPosts': () => ({ posts: POSTS }),
  'app.bsky.feed.getPosts': () => ({ posts: [portrait] }),
  'app.bsky.feed.getPostThread': () => ({
    thread: {
      $type: 'app.bsky.feed.defs#threadViewPost',
      post: portrait,
      replies: [reply('r1', ALICE, 'First mock reply.'), reply('r2', BOB, 'Second mock reply, a bit longer than the first one.')],
    },
  }),
  'app.bsky.actor.searchActors': () => ({ actors: PROFILES }),
  'app.bsky.actor.searchActorsTypeahead': () => ({ actors: PROFILES }),
  'app.bsky.actor.getProfiles': (q) => ({ profiles: PROFILES.filter((p) => q.getAll('actors').includes(p.did)) }),
  'app.bsky.graph.getFollowers': () => ({ subject: ALICE, followers: [BOB] }),
  'app.bsky.graph.getFollows': () => ({ subject: ALICE, follows: [BOB] }),
  'app.bsky.graph.getKnownFollowers': () => ({ subject: ALICE, followers: [] }),
  'app.bsky.graph.getLists': () => ({ lists: [] }),
  'app.bsky.notification.listNotifications': () => ({
    notifications: [{
      uri: `at://${BOB.did}/app.bsky.graph.follow/f1`, cid: portrait.cid, author: BOB, reason: 'follow',
      record: { $type: 'app.bsky.graph.follow', subject: ALICE.did, createdAt: at(20) },
      isRead: true, indexedAt: at(20), labels: [],
    }],
  }),
  // One unseen: the bell keeps its red dot in the screenshots.
  'app.bsky.notification.getUnreadCount': () => ({ count: 1 }),
  'chat.bsky.convo.listConvos': () => ({ convos: [] }),
};

const filterable = (push = true) => ({ include: 'all', list: true, push });
const plain = (push = true) => ({ list: true, push });

/** What the fake server remembers for one page: preferences and settings
 *  records the app writes are read back as they were stored. */
export interface MockState {
  preferences: any[];
  notificationPreferences: Record<string, any>;
  chatNotificationPreferences: Record<string, any>;
  declaration: Record<string, any>;
  /** app.bsky.notification.declaration (who can subscribe to your posts); undefined = no record. */
  activityDeclaration?: Record<string, any>;
  /** app.bsky.actor.profile record. */
  profileRecord: Record<string, any>;
  /** Profile links (app.bsky.actor.link records) by their uri. Alice's profile lists hers in profileRecord.links;
   *  other people's are listed in `otherLinks` (did → uris). */
  linkRecords: Record<string, { url: string; title?: string; icon?: string }>;
  otherLinks: Record<string, string[]>;
  mutes: any[];
  blocks: any[];
  mutedLists: any[];
  blockedLists: any[];
  /** Accounts whose posts notify you (with viewer.activitySubscription). */
  subscriptions: any[];
  emailAuthFactor: boolean;
  /** Settings → account (owner 2026-12-19): email, handle, app passwords, hide from algorithmic feeds, deactivated. */
  email: string;
  emailConfirmed: boolean;
  appPasswords: { name: string; createdAt: string; privileged: boolean }[];
  contentVisibility?: Record<string, any>;
  deactivated: boolean;
  /** Who does not take messages from the signed-in account (dids), for getConvoAvailability. */
  chatClosed: string[];
  /** Library: saved posts (bookmarks, by post id), liked posts (by post id), my lists. */
  bookmarks: string[];
  likes: string[];
  myLists: any[];
  /** My starter packs (starterpack records, each with its own list in `myLists`). */
  myPacks: { uri: string; name: string; description?: string; list: string }[];
  /** Accounts in each list (list uri → listitem records). */
  listItems: Record<string, { uri: string; subject: any }[]>;
  /** Every write the app sent, in order: `method` + JSON body. */
  /** POST calls, with the `atproto-proxy` header when one was sent (e.g. reports to a moderation service). */
  writes: { method: string; body: any; proxy?: string }[];
}

const initialState = (): MockState => ({
  preferences: [{
    $type: 'app.bsky.actor.defs#savedFeedsPrefV2',
    items: [{ id: 'mockfeed', type: 'feed', value: FEED_URI, pinned: true }],
  }, {
    $type: 'app.bsky.actor.defs#savedFeedsPref', pinned: [FEED_URI], saved: [FEED_URI],
  }],
  notificationPreferences: {
    chat: { include: 'all', push: true },
    follow: filterable(), like: filterable(), likeViaRepost: filterable(false), mention: filterable(),
    quote: filterable(), reply: filterable(), repost: filterable(), repostViaRepost: filterable(false),
    starterpackJoined: plain(false), subscribedPost: plain(), unverified: plain(), verified: plain(),
  },
  chatNotificationPreferences: {
    chat: { include: 'all', push: true },
    chatRequest: { include: 'all', push: false },
  },
  declaration: { $type: 'chat.bsky.actor.declaration', allowIncoming: 'following' },
  profileRecord: { $type: 'app.bsky.actor.profile', displayName: ALICE.displayName, description: ALICE.description },
  linkRecords: {},
  otherLinks: {},
  mutes: [{ ...BOB, viewer: { muted: true } }],
  blocks: [{ ...BOB, did: 'did:plc:testuser3', handle: 'carol.mock.test', displayName: 'Carol Mock', viewer: { blocking: `at://${ALICE.did}/app.bsky.graph.block/b1` } }],
  mutedLists: [MOD_LIST],
  blockedLists: [],
  subscriptions: [{ ...BOB, viewer: { activitySubscription: { post: true, reply: false } } }],
  emailAuthFactor: false,
  email: 'mock@mock.test',
  emailConfirmed: true,
  appPasswords: [{ name: 'SkyReels', createdAt: at(1000), privileged: true }],
  contentVisibility: undefined,
  deactivated: false,
  chatClosed: [] as string[],
  bookmarks: [],
  likes: [],
  myLists: [],
  myPacks: [],
  listItems: {},
  writes: [],
});

const listView = (uri: string, creator: any, name: string, purpose: string, count: number) => ({
  uri, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a', name, purpose: `app.bsky.graph.defs#${purpose}`,
  creator, listItemCount: count, indexedAt: at(9999), viewer: {},
});
/** Someone else's list, saved in my preferences when `library` is on. */
export const SAVED_LIST = listView(`at://${BOB.did}/app.bsky.graph.list/science`, BOB, 'Science communicators', 'curatelist', 1);

/** Library data: two saved posts, two liked ones, two lists of mine and one saved list. */
const withLibrary = (state: MockState) => {
  state.bookmarks = ['portrait', 'quote'];
  state.likes = ['gallery', 'landscape'];
  state.myLists = [
    listView(`at://${ALICE.did}/app.bsky.graph.list/friends`, ALICE, 'Photographers I love', 'curatelist', 1),
    listView(`at://${ALICE.did}/app.bsky.graph.list/bots`, ALICE, 'Spam and bots', 'modlist', 1),
  ];
  for (const l of [...state.myLists, SAVED_LIST]) state.listItems[l.uri] = [{ uri: `at://${l.creator.did}/app.bsky.graph.listitem/${l.uri.split('/').pop()}-bob`, subject: BOB }];
  const saved = state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2');
  saved.items = [...saved.items, { id: 'savedlist', type: 'list', value: SAVED_LIST.uri, pinned: false }];
};
const postById = (id: string) => POSTS.find((p) => p.uri.endsWith(`/${id}`))!;

const MOD_LIST = {
  uri: `at://${BOB.did}/app.bsky.graph.list/spam`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a',
  name: 'Mock Spam List', purpose: 'app.bsky.graph.defs#modlist', creator: BOB, listItemCount: 12,
  indexedAt: at(9999), viewer: { muted: true },
};

/** Bob's starter pack and the list of people in it (a "reference" list). */
const STARTER_LIST = listView(`at://${BOB.did}/app.bsky.graph.list/starter`, BOB, 'Photo walk crew', 'referencelist', 2);
const STARTER_ITEMS = [ALICE, BOB].map((p) => ({ uri: `at://${BOB.did}/app.bsky.graph.listitem/starter-${p.handle.split('.')[0]}`, subject: p }));
/** Explore's People section: accounts Bluesky suggests (7, so "See all" has more to show) and starter packs. */
// Nora: followed by people I follow (Bob and 2 more); Omar follows me.
const SUGGESTED = ['Nora Lens', 'Omar Ink', 'Paula Birds', 'Quinn Stars', 'Rosa Trails', 'Sam Clay', 'Tina Waves']
  .map((name, i) => profile(20 + i, `${name.split(' ')[0].toLowerCase()}.mock.test`, name))
  .map((p, i) => i === 0 ? { ...p, viewer: { ...p.viewer, knownFollowers: { count: 3, followers: [BOB] } } }
    : i === 1 ? { ...p, viewer: { ...p.viewer, followedBy: `at://${p.did}/app.bsky.graph.follow/me` } } : p);
const STARTER_PACK = {
  uri: `at://${BOB.did}/app.bsky.graph.starterpack/walk`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a',
  record: { $type: 'app.bsky.graph.starterpack', name: 'Photo walk crew', description: 'People who post their walks.', list: STARTER_LIST.uri, createdAt: at(9999) },
  creator: BOB, listItemCount: 2, joinedWeekCount: 3, joinedAllTimeCount: 41, labels: [], indexedAt: at(9999),
};

const topicPeople = (topic: string) => ['animals', 'art'].includes(topic)
  ? Array.from({ length: 12 }, (_, i) => profile((topic === 'art' ? 60 : 40) + i, `${topic}${i}.mock.test`, `${topic} ${i}`)) : [];
const topicPack = (topic: string, n: number) => {
  const list = listView(`at://${BOB.did}/app.bsky.graph.list/${topic}${n}`, BOB, `${topic} ${n}`, 'referencelist', 20 + n);
  return { ...STARTER_PACK, uri: `at://${BOB.did}/app.bsky.graph.starterpack/${topic}${n}`, record: { ...STARTER_PACK.record, name: `${topic} ${n}`, list: list.uri }, list, listItemsSample: STARTER_ITEMS, listItemCount: 20 + n, joinedWeekCount: 0 };
};

export const MOCK_LABELER_DID = 'did:plc:mocklabeler';
const BSKY_LABELER_DID = 'did:plc:ar7c4by46qjdydhdevvrndac';
const labelerView = (did: string) => ({
  $type: 'app.bsky.labeler.defs#labelerViewDetailed',
  uri: `at://${did}/app.bsky.labeler.service/self`, cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a',
  creator: did === BSKY_LABELER_DID
    ? { did, handle: 'moderation.bsky.app', displayName: 'Bluesky Moderation Service' }
    : { did, handle: 'mod.mock.test', displayName: 'Mock Moderation' },
  policies: {
    labelValues: ['spoilers'],
    labelValueDefinitions: did === BSKY_LABELER_DID ? [] : [{
      identifier: 'spoilers', severity: 'inform', blurs: 'content', defaultSetting: 'warn', adultOnly: false,
      locales: [{ lang: 'en', name: 'Spoilers', description: 'Plot details of films and shows.' }],
    }],
  },
  likeCount: 0, indexedAt: at(9999), labels: [],
});

/** A reply with `status` is sent as an XRPC error. */
const RECORD_NOT_FOUND = { error: 'RecordNotFound', message: 'Could not locate record', status: 400 };

/** Replies that read or change `state` (POST bodies are JSON). */
const statefulResponses = (state: MockState): Record<string, (q: URLSearchParams, body: any) => unknown> => ({
  'app.bsky.actor.getPreferences': () => ({ preferences: state.preferences }),
  'app.bsky.feed.sendInteractions': () => ({}),
  'app.bsky.actor.putPreferences': (_q, body) => { state.preferences = body.preferences; return {}; },
  'app.bsky.notification.getPreferences': () => ({ preferences: state.notificationPreferences }),
  'app.bsky.notification.putPreferencesV2': (_q, body) => {
    for (const [key, value] of Object.entries(body ?? {})) {
      state.notificationPreferences[key] = { ...state.notificationPreferences[key], ...(value as object) };
    }
    return { preferences: state.notificationPreferences };
  },
  'chat.bsky.notification.getPreferences': () => ({ preferences: state.chatNotificationPreferences }),
  'chat.bsky.notification.putPreferences': (_q, body) => {
    for (const [key, value] of Object.entries(body ?? {})) {
      state.chatNotificationPreferences[key] = { ...state.chatNotificationPreferences[key], ...(value as object) };
    }
    return { preferences: state.chatNotificationPreferences };
  },
  // The Posts tab asks with includePins: the pinned post (profile record's pinnedPost) comes first.
  'app.bsky.feed.getAuthorFeed': (q) => {
    const pinned = q.get('includePins') === 'true' && POSTS.find((p) => p.uri === state.profileRecord?.pinnedPost?.uri);
    // undefined: the usual answer (with the test's labels).
    return pinned ? { feed: [{ post: { ...pinned, viewer: { pinned: true } }, reason: { $type: 'app.bsky.feed.defs#reasonPin' } }, ...FEED] } : undefined;
  },
  // A profile with its links (Bluesky's profileViewDetailed `links`), when it has any.
  'app.bsky.actor.getProfile': (q) => {
    const p = PROFILES.find((x) => [x.did, x.handle].includes(q.get('actor') ?? '')) ?? BOB;
    const uris: string[] = p.did === ALICE.did ? (state.profileRecord?.links ?? []).map((r: any) => r.uri) : state.otherLinks[p.did] ?? [];
    const links = uris.filter((uri) => state.linkRecords[uri]).map((uri) => ({ $type: 'app.bsky.actor.defs#profileLinkView', uri, cid: portrait.cid, ...state.linkRecords[uri] }));
    return links.length ? { ...p, links } : undefined;
  },
  'com.atproto.repo.getRecord': (q) => {
    const collection = q.get('collection');
    const value = collection === 'chat.bsky.actor.declaration' ? state.declaration
      : collection === 'app.bsky.notification.declaration' ? state.activityDeclaration
      : collection === 'app.bsky.actor.profile' ? state.profileRecord
      : collection === 'app.bsky.actor.contentVisibilityDeclaration' ? state.contentVisibility
      : collection === 'app.bsky.actor.link' ? (() => {
        const l = state.linkRecords[`at://${ALICE.did}/${collection}/${q.get('rkey')}`];
        return l && { $type: collection, url: l.url, ...(l.title ? { title: l.title } : {}), createdAt: at(10) };
      })()
      : collection === 'app.bsky.graph.list' ? (() => {
        const l = state.myLists.find((x) => x.uri.endsWith(`/${q.get('rkey')}`));
        return l && { $type: collection, name: l.name, purpose: l.purpose, description: l.description ?? '', createdAt: at(10) };
      })()
      : undefined;
    // Posts: only the cid matters (reports need a strongRef).
    if (collection === 'app.bsky.feed.post') return { uri: `at://${q.get('repo')}/${collection}/${q.get('rkey')}`, cid: portrait.cid, value: { $type: collection, text: '', createdAt: at(0) } };
    if (!value) return RECORD_NOT_FOUND;
    return { uri: `at://${ALICE.did}/${collection}/self`, cid: portrait.cid, value };
  },
  'com.atproto.repo.putRecord': (_q, body) => {
    if (body?.collection === 'chat.bsky.actor.declaration') state.declaration = body.record;
    if (body?.collection === 'app.bsky.notification.declaration') state.activityDeclaration = body.record;
    if (body?.collection === 'app.bsky.actor.profile') state.profileRecord = body.record;
    if (body?.collection === 'app.bsky.actor.contentVisibilityDeclaration') state.contentVisibility = body.record;
    if (body?.collection === 'app.bsky.actor.link') {
      const uri = `at://${ALICE.did}/${body.collection}/${body.rkey}`;
      state.linkRecords[uri] = { url: body.record.url, title: body.record.title, icon: body.record.icon ? state.linkRecords[uri]?.icon : undefined };
    }
    if (body?.collection === 'app.bsky.graph.list') {
      state.myLists = state.myLists.map((l) => (l.uri.endsWith(`/${body.rkey}`) ? { ...l, name: body.record.name, description: body.record.description } : l));
    }
    if (body?.collection === 'app.bsky.graph.starterpack') {
      state.myPacks = state.myPacks.map((p) => (p.uri.endsWith(`/${body.rkey}`) ? { ...p, name: body.record.name, description: body.record.description } : p));
    }
    return { uri: `at://${ALICE.did}/${body?.collection}/${body?.rkey}`, cid: portrait.cid };
  },
  'com.atproto.repo.createRecord': (_q, body) => {
    const rkey = `r${state.writes.length}`;
    if (body?.collection === 'app.bsky.graph.block') {
      const target = PROFILES.find((p) => p.did === body.record?.subject) ?? { ...BOB, did: body.record?.subject };
      state.blocks = [...state.blocks, { ...target, viewer: { blocking: `at://${ALICE.did}/app.bsky.graph.block/${rkey}` } }];
    }
    if (body?.collection === 'app.bsky.graph.list') {
      const purpose = String(body.record?.purpose ?? '#curatelist').split('#').pop()!;
      state.myLists = [listView(`at://${ALICE.did}/app.bsky.graph.list/${rkey}`, ALICE, body.record?.name, purpose, 0), ...state.myLists];
    }
    if (body?.collection === 'app.bsky.graph.starterpack') {
      state.myPacks = [{ uri: `at://${ALICE.did}/app.bsky.graph.starterpack/${rkey}`, name: body.record?.name, list: body.record?.list }, ...state.myPacks];
    }
    if (body?.collection === 'app.bsky.actor.link') state.linkRecords[`at://${ALICE.did}/${body.collection}/${rkey}`] = { url: body.record.url, title: body.record.title };
    if (body?.collection === 'app.bsky.graph.listitem') {
      const list = body.record?.list;
      const subject = PROFILES.find((p) => p.did === body.record?.subject) ?? { ...BOB, did: body.record?.subject };
      state.listItems[list] = [{ uri: `at://${ALICE.did}/app.bsky.graph.listitem/${rkey}`, subject }, ...(state.listItems[list] ?? [])];
    }
    return { uri: `at://${ALICE.did}/${body?.collection}/${rkey}`, cid: portrait.cid };
  },
  'app.bsky.bookmark.getBookmarks': () => ({
    bookmarks: state.bookmarks.map((id) => ({ subject: { uri: postById(id).uri, cid: portrait.cid }, createdAt: at(5), item: { ...postById(id), viewer: { bookmarked: true } } })),
  }),
  'app.bsky.bookmark.createBookmark': (_q, body) => { const id = String(body?.uri).split('/').pop()!; if (!state.bookmarks.includes(id)) state.bookmarks = [id, ...state.bookmarks]; return {}; },
  'app.bsky.bookmark.deleteBookmark': (_q, body) => { state.bookmarks = state.bookmarks.filter((id) => !String(body?.uri).endsWith(`/${id}`)); return {}; },
  'app.bsky.feed.getActorLikes': () => ({
    feed: state.likes.map((id) => ({ post: { ...postById(id), viewer: { like: `at://${ALICE.did}/app.bsky.feed.like/like-${id}` } } })),
  }),
  // Bob's lists (his profile's Lists tab): a curated one and a moderation one.
  // Bob's lists (his profile's Lists tab): a curated one, a moderation one and his starter pack's
  // list, which (like Bluesky) only shows when no purposes are asked for.
  'app.bsky.graph.getLists': (q) => {
    const all = q.get('actor') === ALICE.did ? state.myLists : q.get('actor') === BOB.did ? [SAVED_LIST, MOD_LIST, STARTER_LIST] : [];
    const purposes = q.getAll('purposes');
    return { lists: purposes.length ? all.filter((l) => purposes.some((p) => l.purpose.endsWith(`#${p}`))) : all };
  },
  // "Add to lists / starter packs" (profile ⋯ menu): mine, with the account's record when it is in one.
  'app.bsky.graph.getListsWithMembership': (q) => ({
    listsWithMembership: state.myLists.filter((l) => !l.purpose.endsWith('#referencelist')).map((l) => {
      const items = state.listItems[l.uri] ?? [];
      const listItem = items.find((i) => i.subject.did === q.get('actor'));
      return { list: { ...l, listItemCount: items.length }, ...(listItem ? { listItem: { uri: listItem.uri, subject: listItem.subject } } : {}) };
    }),
  }),
  'app.bsky.graph.getStarterPacksWithMembership': (q) => ({
    starterPacksWithMembership: state.myPacks.map((p) => {
      const items = state.listItems[p.list] ?? [];
      const listItem = items.find((i) => i.subject.did === q.get('actor'));
      return {
        starterPack: { uri: p.uri, cid: portrait.cid, record: { $type: 'app.bsky.graph.starterpack', name: p.name, list: p.list, createdAt: at(10) }, creator: ALICE, list: { uri: p.list, cid: portrait.cid, name: p.name, purpose: 'app.bsky.graph.defs#referencelist', listItemCount: items.length }, indexedAt: at(10) },
        ...(listItem ? { listItem: { uri: listItem.uri, subject: listItem.subject } } : {}),
      };
    }),
  }),
  'app.bsky.feed.getLikes': (q) => ({ uri: q.get('uri'), likes: [] }),
  // Bluesky's own suggestions are short; then, by topic (Animals and Art have 12 accounts and 5 packs each, the rest nothing).
  'app.bsky.unspecced.getSuggestedUsers': (q) => ({ actors: q.get('category') ? topicPeople(q.get('category')!) : SUGGESTED }),
  'app.bsky.actor.getSuggestions': () => ({ actors: [] }),
  'app.bsky.unspecced.getSuggestedStarterPacks': () => ({ starterPacks: [{ ...STARTER_PACK, list: STARTER_LIST, listItemsSample: STARTER_ITEMS }] }),
  'app.bsky.unspecced.getOnboardingSuggestedStarterPacks': () => ({ starterPacks: [topicPack('Newcomers', 1)] }),
  'app.bsky.graph.searchStarterPacksV2': (q) => ({ starterPacks: ['Animals', 'Art'].includes(q.get('q')!) ? [1, 2, 3, 4, 5].map((n) => topicPack(q.get('q')!, n)) : [] }),
  'app.bsky.graph.getActorStarterPacks': (q) => ({ starterPacks: q.get('actor') === BOB.did ? [STARTER_PACK] : [] }),
  'app.bsky.graph.getList': (q) => {
    const list = [...state.myLists, SAVED_LIST, MOD_LIST, STARTER_LIST].find((l) => l.uri === q.get('list'));
    if (!list) return RECORD_NOT_FOUND;
    const items = state.listItems[list.uri] ?? (list === STARTER_LIST ? STARTER_ITEMS : []);
    const viewer = list.uri === MOD_LIST.uri ? { muted: state.mutedLists.some((l) => l.uri === list.uri) } : list.viewer;
    return { list: { ...list, viewer, listItemCount: items.length }, items };
  },
  // My starter pack records (so a starter pack's list can find its pack when renamed or deleted).
  'com.atproto.repo.listRecords': (q) => ({
    records: q.get('collection') === 'app.bsky.graph.starterpack' && q.get('repo') === ALICE.did
      ? state.myPacks.map((p) => ({ uri: p.uri, cid: portrait.cid, value: { $type: 'app.bsky.graph.starterpack', name: p.name, ...(p.description ? { description: p.description } : {}), list: p.list, createdAt: at(10) } }))
      : [],
  }),
  'com.atproto.repo.applyWrites': () => ({}),
  'com.atproto.moderation.createReport': (_q, body) => ({ id: state.writes.length, reasonType: body?.reasonType, subject: body?.subject, reportedBy: ALICE.did, createdAt: at(0) }),
  'app.bsky.graph.muteThread': () => ({}),
  'app.bsky.graph.muteActor': (_q, body) => { const p = PROFILES.find((x) => x.did === body?.actor); if (p) state.mutes = [...state.mutes, p]; return {}; },
  'com.atproto.repo.deleteRecord': (_q, body) => {
    if (body?.collection === 'app.bsky.actor.link') delete state.linkRecords[`at://${ALICE.did}/${body.collection}/${body.rkey}`];
    if (body?.collection === 'app.bsky.graph.block') state.blocks = state.blocks.filter((b) => !b.viewer?.blocking?.endsWith(`/${body.rkey}`));
    if (body?.collection === 'app.bsky.feed.like') state.likes = state.likes.filter((id) => body.rkey !== `like-${id}`);
    if (body?.collection === 'app.bsky.graph.list') state.myLists = state.myLists.filter((l) => !l.uri.endsWith(`/${body.rkey}`));
    if (body?.collection === 'app.bsky.graph.starterpack') state.myPacks = state.myPacks.filter((p) => !p.uri.endsWith(`/${body.rkey}`));
    if (body?.collection === 'app.bsky.graph.listitem') {
      for (const k of Object.keys(state.listItems)) state.listItems[k] = state.listItems[k].filter((i) => !i.uri.endsWith(`/${body.rkey}`));
    }
    return {};
  },
  // Share drawer: a chat with one person, and the message sent in it (recorded in `writes`).
  // Who doesn't take messages from Alice: `state.chatClosed` (dids).
  'chat.bsky.convo.getConvoAvailability': (q) => ({ canChat: !q.getAll('members').some((d) => state.chatClosed.includes(d)) }),
  'chat.bsky.convo.getConvoForMembers': (q) => ({
    convo: { id: `convo-${q.getAll('members').join('-')}`, rev: '1', members: [ALICE, ...PROFILES.filter((p) => q.getAll('members').includes(p.did))], muted: false, unreadCount: 0, status: 'accepted' },
  }),
  'chat.bsky.convo.sendMessage': (_q, body) => ({ $type: 'chat.bsky.convo.defs#messageView', id: `m${state.writes.length}`, rev: '2', text: body?.message?.text ?? '', embed: body?.message?.embed, sender: { did: ALICE.did }, sentAt: at(0) }),
  'app.bsky.graph.getMutes': () => ({ mutes: state.mutes }),
  'app.bsky.graph.getBlocks': () => ({ blocks: state.blocks }),
  'app.bsky.graph.getListMutes': () => ({ lists: state.mutedLists }),
  'app.bsky.graph.getListBlocks': () => ({ lists: state.blockedLists }),
  'app.bsky.graph.unmuteActor': (_q, body) => { state.mutes = state.mutes.filter((m) => m.did !== body?.actor); return {}; },
  'app.bsky.graph.muteActorList': (_q, body) => { if (!state.mutedLists.some((l) => l.uri === body?.list)) state.mutedLists = [...state.mutedLists, MOD_LIST]; return {}; },
  'app.bsky.graph.unmuteActorList': (_q, body) => { state.mutedLists = state.mutedLists.filter((l) => l.uri !== body?.list); return {}; },
  'app.bsky.notification.listActivitySubscriptions': () => ({ subscriptions: state.subscriptions }),
  'app.bsky.notification.putActivitySubscription': (_q, body) => {
    const sub = body?.activitySubscription ?? {};
    state.subscriptions = state.subscriptions
      .map((p) => (p.did === body?.subject ? { ...p, viewer: { ...p.viewer, activitySubscription: sub } } : p))
      .filter((p) => p.viewer.activitySubscription.post || p.viewer.activitySubscription.reply);
    return { subject: body?.subject, activitySubscription: sub };
  },
  'app.bsky.labeler.getServices': (q) => ({ views: q.getAll('dids').map(labelerView) }),
  'com.atproto.identity.resolveHandle': (q) => (q.get('handle') === 'mod.mock.test' ? { did: MOCK_LABELER_DID } : RECORD_NOT_FOUND),
  'com.atproto.server.requestEmailUpdate': () => ({ tokenRequired: true }),
  'com.atproto.server.updateEmail': (_q, body) => {
    if (body?.token !== 'ABCDE-12345') return { error: 'InvalidToken', message: 'Token is invalid', status: 400 };
    if (body.emailAuthFactor !== undefined) state.emailAuthFactor = !!body.emailAuthFactor;
    if (body.email && body.email !== state.email) { state.email = body.email; state.emailConfirmed = false; }
    return {};
  },
  // Codes the fake server "emails" are always ABCDE-12345.
  'com.atproto.server.requestEmailConfirmation': () => ({}),
  'com.atproto.server.confirmEmail': (_q, body) => {
    if (body?.token !== 'ABCDE-12345') return { error: 'InvalidToken', message: 'Token is invalid', status: 400 };
    state.emailConfirmed = true;
    return {};
  },
  'com.atproto.server.describeServer': () => ({ did: 'did:web:mock.test', availableUserDomains: ['.bsky.social'] }),
  'com.atproto.identity.updateHandle': (_q, body) => {
    if (String(body?.handle).endsWith('.example.com')) return { error: 'InvalidRequest', message: 'External handle did not resolve to DID', status: 400 };
    return {};
  },
  'com.atproto.server.requestPasswordReset': () => ({}),
  'com.atproto.server.resetPassword': (_q, body) => (body?.token === 'ABCDE-12345' ? {} : { error: 'InvalidToken', message: 'Token is invalid', status: 400 }),
  'com.atproto.server.listAppPasswords': () => ({ passwords: state.appPasswords }),
  'com.atproto.server.createAppPassword': (_q, body) => {
    state.appPasswords = [...state.appPasswords, { name: body?.name, createdAt: at(0), privileged: !!body?.privileged }];
    return { name: body?.name, password: 'abcd-efgh-ijkl-mnop', createdAt: at(0), privileged: !!body?.privileged };
  },
  'com.atproto.server.revokeAppPassword': (_q, body) => { state.appPasswords = state.appPasswords.filter((p) => p.name !== body?.name); return {}; },
  'com.atproto.server.deactivateAccount': () => { state.deactivated = true; return {}; },
  'com.atproto.server.activateAccount': () => { state.deactivated = false; return {}; },
  'com.atproto.server.requestAccountDelete': () => ({}),
  'com.atproto.server.deleteAccount': (_q, body) => (body?.token === 'ABCDE-12345' && body?.password ? {} : { error: 'InvalidToken', message: 'Token is invalid', status: 400 }),
  'chat.bsky.actor.deleteAccount': () => ({}),
});

const svg = (name: string, [w, h]: [number, number] = [900, 900]) => {
  const hue = [...name].reduce((sum, c) => sum + c.charCodeAt(0) * 7, 0) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" preserveAspectRatio="none">
    <rect width="${w}" height="${h}" fill="hsl(${hue} 45% 35%)"/>
    <circle cx="${w / 2}" cy="${h / 2}" r="260" fill="hsl(${hue} 60% 60%)"/></svg>`;
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

/** Adds labels from Bluesky's moderation service to the given posts. */
const withLabels = (body: unknown, postLabels?: Record<string, string[]>): unknown => {
  if (!postLabels) return body;
  return JSON.parse(JSON.stringify(body), (_key, value) => {
    const id = value?.$type === 'app.bsky.feed.defs#postView' ? String(value.uri).split('/').pop() : undefined;
    if (!id || !postLabels[id]) return value;
    const labels = postLabels[id].map((val) => ({ src: 'did:plc:ar7c4by46qjdydhdevvrndac', uri: value.uri, val, cts: NOW.toISOString() }));
    return { ...value, labels };
  });
};

/** The feeds the app opens with without an account (src/services/atp.ts). */
const SIGNED_OUT_NAMES: Record<string, string> = { 'whats-hot': 'Discover', 'catch-up': 'Catch Up', 'hot-classic': "What's Hot Classic", 'bsky-team': 'Bluesky Team' };
const withoutAccount: Record<string, (params: URLSearchParams) => unknown> = {
  // Not in the order asked for, as Bluesky may answer.
  'app.bsky.feed.getFeedGenerators': (q) => ({ feeds: q.getAll('feeds').reverse().map((uri) => ({ ...GENERATOR, uri, displayName: SIGNED_OUT_NAMES[uri.split('/').pop()!] ?? 'Mock Photos' })) }),
  'app.bsky.unspecced.getSuggestedUsersForDiscover': () => ({ actors: SUGGESTED.map((p) => ({ ...p, viewer: {} })) }),
  'app.bsky.unspecced.getSuggestedUsersForSeeMore': (q) => ({ actors: topicPeople(q.get('category') ?? '') }),
};
const ACCOUNT_ONLY = /searchPosts$|getActorLikes$|getSuggestions$|getSuggestedUsers$|getPreferences$|getTimeline$|getKnownFollowers$|notification\.|bookmark\.|^chat\.|^com\.atproto\.(repo|server)\./;

export interface MockOptions {
  /** Stored accounts, in order. Empty = the app without an account (`openSignIn` for its login screen). */
  accounts?: (typeof ALICE)[];
  /** DID stored as the active account. Defaults to the first one. */
  activeDid?: string;
  /** Adds a reply to the first comment, to test nested threads. */
  nestedReplies?: boolean;
  /** Pictures come at the size they say (a big screen's posts take their shape). */
  trueShapes?: boolean;
  /** Moderation labels on posts, by post id (e.g. `{ portrait: ['graphic-media'] }`). */
  postLabels?: Record<string, string[]>;
  /** Let the page clock run (from NOW) instead of freezing it. A frozen clock
   *  stops the app from saving its cache on the device more than once (the
   *  saver waits for time to pass), so tests that reload need a running clock. */
  runningClock?: boolean;
  /** Saved posts, likes, lists of mine and a saved list (Library). */
  library?: boolean;
  /** How the fake accounts signed in (Settings greys what each can't do): main password (default), app password,
   *  or an app password allowed to read direct messages. */
  access?: 'full' | 'appPassword' | 'appPasswordPrivileged';
  /** Override the reply to a token refresh, e.g. to simulate an expired session. */
  onRefresh?: (did: string, refreshJwt: string) => { status: number; body: unknown } | undefined;
}

/** Installs the fake backend. Returns the list of calls that had no mock,
 *  with `.state`: what the fake server has stored (see `MockState`). */
export const mockBluesky = async (page: Page, { accounts = [ALICE], activeDid, onRefresh, nestedReplies, postLabels, runningClock, library, access = 'full', trueShapes }: MockOptions = {}) => {
  sessionScope = access === 'full' ? 'com.atproto.access' : access === 'appPasswordPrivileged' ? 'com.atproto.appPassPrivileged' : 'com.atproto.appPass';
  const state = initialState();
  if (library) withLibrary(state);
  const stateful = statefulResponses(state);
  const unmocked: string[] & { state: MockState } = Object.assign([] as string[], { state });
  if (runningClock) await page.clock.setSystemTime(NOW);
  else await page.clock.setFixedTime(NOW);

  // ProfileTab swaps name and handle every 4 s: freeze only that timer, or the
  // profile screenshot would depend on when it is taken.
  await page.addInitScript(() => {
    const original = window.setInterval.bind(window);
    (window as any).setInterval = (fn: TimerHandler, ms?: number, ...args: any[]) =>
      ms === 4000 ? 0 : original(fn, ms, ...args);
  });

  // Seed once: later reloads must see whatever the app itself stored.
  await page.addInitScript(({ sessions, active }) => {
    if (localStorage.getItem('MOCK_SEEDED')) return;
    localStorage.setItem('MOCK_SEEDED', '1');
    localStorage.setItem('skyreels_has_scrolled', 'true');
    if (sessions.length) {
      localStorage.setItem('SKYREELS_SESSIONS', JSON.stringify(sessions));
      localStorage.setItem('SKYREELS_ACTIVE_DID', active);
    }
  }, { sessions: accounts.map((a) => session(a)), active: activeDid ?? accounts[0]?.did ?? '' });

  await page.routeWebSocket(/.*/, () => { /* accept and stay silent */ });

  await page.route(/.*/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    // What a server says it gives its people: nothing, unless a test answers it.
    if (url.pathname === '/server-domains') return json(route, { domains: [] });
    if (url.hostname === '127.0.0.1') return route.continue();
    // Everybody lives on Bluesky's servers, so any handle that isn't .bsky.social is a domain of their own.
    if (/^\/did:plc:[^/]+$/.test(decodeURIComponent(url.pathname)) && url.hostname === 'plc.directory') return json(route, { service: [{ id: '#atproto_pds', serviceEndpoint: 'https://morel.us-east.host.bsky.network' }] });
    // Styling dependencies are part of what the screenshots verify.
    if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.continue();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.resourceType() === 'image') {
      return route.fulfill({ headers: CORS, contentType: 'image/svg+xml', body: svg(url.hostname + url.pathname, trueShapes ? SIZES.get(url.pathname.slice(1, -4)) : undefined) });
    }

    const method = url.pathname.match(/^\/xrpc\/(.+)$/)?.[1];
    // What the app asks without an account: what Bluesky keeps for people signed in is refused, and told in `unmocked`.
    if (method && url.hostname === 'public.api.bsky.app') {
      if (withoutAccount[method]) return json(route, withoutAccount[method](url.searchParams));
      if (request.method() !== 'GET' || ACCOUNT_ONLY.test(method)) {
        unmocked.push(`needs an account: ${method}`);
        return json(route, { error: 'AuthMissing', message: 'Authentication Required' }, 401);
      }
    }
    if (method === 'com.atproto.server.refreshSession') {
      const token = (request.headers()['authorization'] ?? '').replace('Bearer ', '');
      const owner = PROFILES.find((p) => token.includes(p.did)) ?? ALICE;
      const override = onRefresh?.(owner.did, token);
      if (override) return json(route, override.body, override.status);
      return json(route, session(owner, 'new'));
    }
    // Signing in with an app password (adding an account): any password works for the mock profiles.
    if (method === 'com.atproto.server.createSession') {
      const { identifier } = JSON.parse(request.postData() || '{}');
      const who = PROFILES.find((p) => p.handle === String(identifier).replace(/^@/, '') || p.did === identifier);
      if (!who) return json(route, { error: 'AuthenticationRequired', message: 'Invalid identifier or password' }, 401);
      const { authFactorToken } = JSON.parse(request.postData() || '{}');
      if (state.emailAuthFactor && authFactorToken !== 'ABCDE-12345') {
        return json(route, { error: 'AuthFactorTokenRequired', message: 'A sign in code has been sent to your email address' }, 401);
      }
      return json(route, { ...session(who, 'login'), ...(state.deactivated ? { active: false, status: 'deactivated' } : {}) });
    }
    if (method === 'com.atproto.server.getSession') {
      const token = request.headers()['authorization'] ?? '';
      const { accessJwt, refreshJwt, ...info } = session(PROFILES.find((p) => token.includes(p.did)) ?? ALICE);
      return json(route, { ...info, email: state.email, emailConfirmed: state.emailConfirmed, emailAuthFactor: state.emailAuthFactor });
    }
    if (nestedReplies && method === 'app.bsky.feed.getPostThread') {
      const first = { ...reply('r1', ALICE, 'First mock reply.'), replies: [reply('r1a', BOB, 'Nested mock reply.')] };
      return json(route, { thread: { $type: 'app.bsky.feed.defs#threadViewPost', post: portrait, replies: [first] } });
    }
    if (method && stateful[method]) {
      let body: any;
      try { body = request.postDataJSON(); } catch { body = undefined; }
      if (request.method() === 'POST') state.writes.push({ method, body, proxy: request.headers()['atproto-proxy'] });
      const reply: any = stateful[method](url.searchParams, body);
      if (reply?.status) return json(route, { error: reply.error, message: reply.message }, reply.status);
      if (reply !== undefined) return json(route, reply);
    }
    if (method === 'chat.bsky.actor.exportAccountData') {
      return route.fulfill({ status: 200, headers: CORS, contentType: 'application/jsonl', body: '{"$type":"chat.bsky.convo.defs#messageView","text":"hi"}\n' });
    }
    if (method === 'com.atproto.sync.getRepo') {
      return route.fulfill({ status: 200, headers: CORS, contentType: 'application/vnd.ipld.car', body: Buffer.from('mock car file') });
    }
    if (method && responses[method]) return json(route, withLabels(responses[method](url.searchParams), postLabels));

    unmocked.push(`${request.method()} ${url.hostname}${url.pathname}`);
    if (method) return json(route, { error: 'NotMocked', message: method }, 400);
    return route.abort();
  });

  return unmocked;
};

/** The glass of a header, whose blur is a piece of its own (`[data-bar-blur]`, src/index.css): is it there, and how much it blurs. */
export const barGlass = (header: Locator) => header.locator('[data-bar-blur]').evaluate((el) => {
  const blur = getComputedStyle(el, '::before');
  return blur.opacity === '1' ? blur.backdropFilter : blur.opacity === '0' ? 'off' : 'coming';
});

/** The login screen of the app without an account: what asks to sign in (the logo on a phone, the box of the menu on a big screen), then the app password. */
export const openSignIn = async (page: Page) => {
  await page.locator('[data-logo-button], [data-sign-in-box] button, [data-side-row="sign-in"]').filter({ visible: true }).first().click();
  await page.locator('[data-sign-in]').getByRole('button', { name: 'Use an app password' }).click();
};
