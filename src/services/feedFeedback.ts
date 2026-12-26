// Feed feedback: tells a custom feed what the user saw and did with its posts, the way
// Bluesky's own app does (social-app `src/features/feedFeedback`). Bluesky's ranked feeds
// (Discover, Video...) use "seen" to stop serving the same posts again; without it a refresh
// keeps returning the same top posts. Third-party feeds get it only when they say they
// accept interactions (`acceptsInteractions` on the generator), and only the events Bluesky
// sends them too.
import type { AppBskyFeedDefs } from '@atproto/api';
import { agent } from './atp';
import { logger } from './logger';

/** The accounts that publish Bluesky's own feeds (prod + staging). */
/** Bluesky's own feeds (social-app `BSKY_FEED_OWNER_DIDS`, checked 2026-12-13). */
const BSKY_FEED_OWNER_DIDS = ['did:plc:z72i7hdynmk6r22z27h6tvur', 'did:plc:vpkhqolt662uhesyj6nxm7ys', 'did:plc:q6gjnaw2blty4crticxkmujt'];
const TRENDING_DID = 'did:plc:qrz3lhbyuxbeilrc6nekdqme';
/** Bluesky's feeds that always take every kind of feedback (social-app `FEEDBACK_FEEDS`). */
const FEEDBACK_FEEDS = ['whats-hot', 'thevids', 'atmosphere-activity', 'atmosphere-articles', 'atmosphere-publications', 'atmosphere-galleries'];
/** What any feed that accepts interactions may receive (social-app `THIRD_PARTY_ALLOWED_INTERACTIONS`). */
const THIRD_PARTY_EVENTS = new Set([
    'requestLess', 'requestMore', 'interactionLike', 'interactionQuote', 'interactionReply',
    'interactionRepost', 'interactionFollow', 'interactionSeen',
]);
/** Like Bluesky's app: interactions are sent in batches, at most every 10 s. */
const FEEDBACK_FLUSH_MS = 10_000;

export type FeedEvent = 'interactionSeen' | 'interactionLike' | 'interactionRepost' | 'interactionReply'
    | 'interactionQuote' | 'interactionShare' | 'requestMore' | 'requestLess';

/** Where a post was served from: which feed, and the context/request ids the feed gave it. */
export interface FeedOrigin { feedUri: string; feedContext?: string; reqId?: string }

const host = (uri: string) => uri.replace('at://', '').split('/')[0];
const isBlueskyOwnedFeed = (feedUri: string) => BSKY_FEED_OWNER_DIDS.includes(host(feedUri));
const isFeedbackFeed = (feedUri: string) =>
    (isBlueskyOwnedFeed(feedUri) && FEEDBACK_FEEDS.includes(feedUri.split('/').pop() || '')) || host(feedUri) === TRENDING_DID;

// The generator's service DID (where interactions are sent) and whether it accepts them.
const generators = new Map<string, Promise<{ did: string; accepts: boolean } | null>>();
const known = new Map<string, boolean>();
const generatorOf = (feedUri: string) => {
    let g = generators.get(feedUri);
    if (!g) {
        g = agent.app.bsky.feed.getFeedGenerator({ feed: feedUri })
            .then((res) => {
                const info = { did: res.data.view.did, accepts: !!res.data.view.acceptsInteractions };
                known.set(feedUri, info.accepts);
                return info;
            })
            .catch((e) => { logger.warn('feed feedback: no generator info', e); generators.delete(feedUri); return null; });
        generators.set(feedUri, g);
    }
    return g;
};

/** Posts served by a feed, by post uri — so a like/repost/reply made anywhere is credited to it. */
const origins = new Map<string, FeedOrigin>();
export const rememberFeedOrigin = (postUri: string, origin: FeedOrigin) => {
    origins.set(postUri, origin);
    void generatorOf(origin.feedUri); // known before the post menu asks (no jump when it opens)
    if (origins.size > 2000) origins.delete(origins.keys().next().value as string);
};
const feedOriginOf = (postUri: string) => origins.get(postUri);

// One queue per feed; the same interaction is sent once.
const queues = new Map<string, Map<string, AppBskyFeedDefs.Interaction>>();
const sent = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

const flushFeed = async (feedUri: string) => {
    const queue = queues.get(feedUri);
    if (!queue?.size) return;
    const interactions = [...queue.values()];
    queue.clear();
    const gen = await generatorOf(feedUri);
    if (!gen) return;
    const all = isFeedbackFeed(feedUri);
    if (!all && !gen.accepts) return;
    const allowed = interactions.filter((i) => all || THIRD_PARTY_EVENTS.has(i.event!.split('#')[1]));
    if (!allowed.length) return;
    try {
        await agent.app.bsky.feed.sendInteractions(
            { feed: feedUri, interactions: allowed },
            { encoding: 'application/json', headers: { 'atproto-proxy': `${gen.did}#bsky_fg` } },
        );
    } catch (e) {
        logger.warn('feed feedback: send failed', e); // like Bluesky's app: never bother the user
    }
};

/** Sends everything waiting now (the app goes to the background, or before a refresh so the
 *  feed already knows what was seen). Resolves when sent, or after `waitMs` at most. */
export const flushFeedFeedback = (waitMs = 1500): Promise<void> => {
    if (timer) { clearTimeout(timer); timer = null; }
    const all = Promise.all([...queues.keys()].map(flushFeed)).then(() => undefined);
    return Promise.race([all, new Promise<void>((r) => setTimeout(r, waitMs))]);
};

/** Queues one interaction with a post served by a feed. Posts not from a feed are ignored. */
export const sendFeedInteraction = (postUri: string, event: FeedEvent, origin = feedOriginOf(postUri)) => {
    if (!origin?.feedUri || !agent.did) return;
    const key = JSON.stringify([origin.feedUri, postUri, event, origin.feedContext ?? '', origin.reqId ?? '']);
    if (sent.has(key)) return;
    sent.add(key);
    let queue = queues.get(origin.feedUri);
    if (!queue) queues.set(origin.feedUri, queue = new Map());
    queue.set(key, {
        item: postUri,
        event: `app.bsky.feed.defs#${event}`,
        ...(origin.feedContext ? { feedContext: origin.feedContext } : {}),
        ...(origin.reqId ? { reqId: origin.reqId } : {}),
    });
    if (!timer) timer = setTimeout(() => { timer = null; void flushFeedFeedback(); }, FEEDBACK_FLUSH_MS);
};

/** "Show more / less like this" about a post, sent at once. */
export const askFeedFor = (kind: 'more' | 'less', post: { uri?: string; feedOrigin?: FeedOrigin }) => {
    if (!post.uri || !post.feedOrigin) return;
    sendFeedInteraction(post.uri, kind === 'more' ? 'requestMore' : 'requestLess', post.feedOrigin);
    void flushFeedFeedback();
};

/** Whether "Show more / less like this" reaches the feed that served this post (only feeds
 *  that accept interactions; never Following, a profile or search). */
export const feedTakesFeedback = async (origin?: FeedOrigin) => {
    if (!origin?.feedUri) return false;
    if (isFeedbackFeed(origin.feedUri)) return true;
    return !!(await generatorOf(origin.feedUri))?.accepts;
};
/** The same, answered at once from what is already known (undefined = not known yet). */
export const feedTakesFeedbackNow = (origin?: FeedOrigin): boolean | undefined => {
    if (!origin?.feedUri) return false;
    if (isFeedbackFeed(origin.feedUri)) return true;
    return known.get(origin.feedUri);
};

if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushFeedFeedback(); });
}

// Headers Bluesky's app sends to its own feeds (social-app `createBskyFeedHeaders` + `createBskyTopicsHeader`,
// checked 2026-12-13), so they rank for this account the way they do in Bluesky: the platform, the place
// Bluesky's own service finds for this connection (ip.bsky.app, as the app asks it at start), the time zone,
// and the account's interests with when they were last changed. Third-party feeds never get them.
let interests: { did: string; value: Promise<string> } | null = null;

type Geo = { countryCode?: string; regionCode?: string; city?: string; ip?: string };
const GEO_KEY = 'skyreels_bsky_geolocation';
let geo: Promise<Geo | null> | null = null;
/** Bluesky's geolocation service, asked once per launch (the last answer is used while it answers). */
const geolocation = (): Promise<Geo | null> => {
    if (!geo) {
        let cached: Geo | null = null;
        try { cached = JSON.parse(localStorage.getItem(GEO_KEY) || 'null'); } catch { /* none */ }
        const fresh = fetch('https://ip.bsky.app/geolocation')
            .then((r) => (r.ok ? r.json() : null))
            .then((g: Geo | null) => { if (g) { try { localStorage.setItem(GEO_KEY, JSON.stringify(g)); } catch { /* private mode */ } } return g; })
            .catch(() => null);
        geo = cached ? Promise.resolve(cached) : fresh;
        if (cached) fresh.then((g) => { if (g) geo = Promise.resolve(g); });
    }
    return geo;
};

export const bskyFeedHeaders = async (feedUri: string): Promise<Record<string, string>> => {
    if (!isBlueskyOwnedFeed(feedUri) || !agent.did) return {};
    const did = agent.did;
    if (interests?.did !== did) {
        interests = {
            did,
            value: agent.getPreferences()
                .then((p) => {
                    const tags: string[] = p?.interests?.tags ?? [];
                    const updatedAt: string | undefined = p?.interests?.updatedAt;
                    return updatedAt ? `${tags.join(',')};${updatedAt}` : tags.join(',');
                })
                .catch(() => { interests = null; return ''; }),
        };
    }
    const headers: Record<string, string> = { 'x-atproto-bsky-platform': 'web' };
    const [topics, place] = await Promise.all([interests.value, geolocation()]);
    if (topics) headers['x-atproto-bsky-topics'] = topics;
    if (place?.countryCode) headers['x-atproto-bsky-geo-country'] = place.countryCode;
    if (place?.regionCode) headers['x-atproto-bsky-geo-region'] = place.regionCode;
    if (place?.city) headers['x-atproto-bsky-geo-city'] = encodeURIComponent(place.city);
    if (place?.ip) headers['x-atproto-bsky-geo-ip'] = place.ip;
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) headers['x-atproto-bsky-timezone'] = tz;
    } catch { /* no time zone: fine */ }
    return headers;
};
