import { Post } from '../types';
import { getTimeline } from './atp';

/*
 * Explore's content (owner 2026-12-07, design "V3", docs/design/explore/options-3.png):
 * instead of Bluesky's "Discover" feed (mostly the most liked posts), Explore mixes
 * photos and videos from community feeds, picked by hand per topic (2026-12-07, from
 * `getPopularFeedGenerators` searches: mostly media, mostly few likes — real variety).
 * A keyword search alone brought wrong feeds (e.g. a fandom feed for "food").
 * "Mix" takes a couple of feeds from every topic shown. Each post keeps where it came
 * from (`exploreSource`), shown on its tile.
 */

export interface ExploreFeed { uri: string; name: string }
export interface ExploreTopic { id: string; label: string; icon: string; feeds: ExploreFeed[] }

const gen = (did: string, rkey: string) => `at://did:plc:${did}/app.bsky.feed.generator/${rkey}`;

export const EXPLORE_TOPICS: ExploreTopic[] = [
    { id: 'nature', label: 'Nature', icon: 'Leaf', feeds: [
        { uri: gen('cngpbn4gngkf7oenuzysanng', 'aaaeu3w7ci7aw'), name: 'Nature Photography' },
        { uri: gen('2ksyekjzm6vw5izbacdzyovb', 'aaaogkxtztunw'), name: 'Nature' },
        { uri: gen('v7gngzva22rilmcp6fiypowf', 'topnaturephotos'), name: 'Top Nature Photography' },
        { uri: gen('x3cya3wkt4n6u4ihmvpsc5if', 'aaacynbxwimok'), name: 'Moss' },
        { uri: gen('6i6n57nrkq6xavqbdo6bvkqr', 'touch-grass-vid'), name: 'Touch Grass' },
    ] },
    { id: 'photography', label: 'Photography', icon: 'Camera', feeds: [
        { uri: gen('ojisdwhv5b7tzitkipo3yx3f', 'aaao3rw3oxwku'), name: 'Photography' },
        { uri: gen('fs4fm7dpz7ineau52hijo2xe', 'aaafwjbw2yt6g'), name: 'Street Photography' },
        { uri: gen('tfv6pt4z4f7f4v7k4p6fbeon', 'landscapes'), name: 'Landscape Photography' },
        { uri: gen('6qpgtc6fqyhak3lqkqk7iah6', 'aaakunb3iivry'), name: 'Film Photography' },
        { uri: gen('vryspragp5yyohzghxpgqm7i', 'aaacm6hg3tlui'), name: 'Photography 🟡' },
    ] },
    { id: 'art', label: 'Art', icon: 'Palette', feeds: [
        { uri: gen('2gx2noukxzwmj6dkxbmh3qt5', 'aaahcxau33dt4'), name: 'Discover Art!' },
        { uri: gen('odqmsar3ikz5ubokya4sempk', 'aaabhy3bowhbo'), name: 'Art: New Posts' },
        { uri: gen('odqmsar3ikz5ubokya4sempk', 'aaabfn4o34jdi'), name: "Art: What's Hot" },
        { uri: gen('insvhllijbjc7ytfbyeukwfr', 'aaaivfrdnu37o'), name: 'Contemporary Art' },
    ] },
    { id: 'animals', label: 'Animals', icon: 'PawPrint', feeds: [
        { uri: gen('ffkgesg3jsv2j7aagkzrtcvt', 'aaagllxbcbsje'), name: 'Birds!' },
        { uri: gen('y6anoujbtm2jf666tpgjotle', 'aaalu53c6jrfk'), name: 'Cute Animals' },
        { uri: gen('yeq6jei6vki27ex6qpixoutx', 'aaacvnx2qihgg'), name: 'UK Wildlife Photos' },
        { uri: gen('2m44csq7rgph66s2kltbypxh', 'aaab56iiatpdo'), name: 'Animals' },
    ] },
    { id: 'food', label: 'Food', icon: 'UtensilsCrossed', feeds: [
        { uri: gen('geoqe3qls5mwezckxxsewys2', 'aaai43yetqshu'), name: "What's Cooking" },
        { uri: gen('nmm26ltnxjx4oskwzdue4xvq', 'aaacoviie4ygo'), name: 'Food, glorious food!' },
        { uri: gen('geoqe3qls5mwezckxxsewys2', 'cookingvids'), name: '#FoodSky videos' },
        { uri: gen('lcytlkvzs3wslcgbk7i3ygak', 'aaaeckoxvubxg'), name: 'Wild Food & Foraging' },
    ] },
    { id: 'science', label: 'Science', icon: 'FlaskConical', feeds: [
        { uri: gen('4vjdrhro4bxoawbyjgixesij', 'aaadepeaxdboc'), name: 'SciArt' },
        { uri: gen('jfhpnnst6flqway4eaeqzj2a', 'for-science'), name: 'Science' },
        { uri: gen('estv6ozzvjyzz526rtb7ln7f', 'aaaa6ekwhfcy2'), name: 'Paleo Sky' },
    ] },
    { id: 'travel', label: 'Travel', icon: 'Plane', feeds: [
        { uri: gen('itcu6c723udi5h6ff5cunv2f', 'travel-sky'), name: 'Travel Videos' },
        { uri: gen('4unv5dvvriug7vsgk6mbizbm', 'aaacgge4owcus'), name: 'Travel' },
        { uri: gen('ox3zyhuvac4uhodyxjxc7hd5', 'aaaa3qe7reghy'), name: 'Bluesky Travel Lovers' },
        { uri: gen('ima6c2nogzpxj7fdxnuwkaw4', 'toptravelpics'), name: 'Top Travel Pics' },
    ] },
];

export const MIX_ID = 'mix';
/** Feeds per topic used by "Mix". */
const MIX_FEEDS_PER_TOPIC = 2;

/** The feeds a topic reads: one topic's own, or a couple from every topic shown (Mix). */
export const feedsFor = (topicId: string, shownTopicIds: string[]): ExploreFeed[] => {
    if (topicId !== MIX_ID) return EXPLORE_TOPICS.find(t => t.id === topicId)?.feeds ?? [];
    return EXPLORE_TOPICS.filter(t => shownTopicIds.includes(t.id)).flatMap(t => t.feeds.slice(0, MIX_FEEDS_PER_TOPIC));
};

// ── Which topics show in the bar (this device) ──
const SHOWN_KEY = 'skyreels_explore_topics';
const TOPIC_KEY = 'skyreels_explore_topic';
export const loadShownTopics = (): string[] => {
    try {
        const ids = JSON.parse(localStorage.getItem(SHOWN_KEY) || 'null');
        if (Array.isArray(ids)) {
            const known = ids.filter((id: string) => EXPLORE_TOPICS.some(t => t.id === id));
            if (known.length) return known;
        }
    } catch { /* storage off */ }
    return EXPLORE_TOPICS.map(t => t.id);
};
export const saveShownTopics = (ids: string[]) => {
    try { localStorage.setItem(SHOWN_KEY, JSON.stringify(ids)); } catch { /* storage off */ }
};
export const loadTopic = (shown: string[]): string => {
    try {
        const id = localStorage.getItem(TOPIC_KEY);
        if (id && (id === MIX_ID || shown.includes(id))) return id;
    } catch { /* storage off */ }
    return MIX_ID;
};
export const saveTopic = (id: string) => {
    try { localStorage.setItem(TOPIC_KEY, id); } catch { /* storage off */ }
};

const isMedia = (p: Post) => !!(p.thumbUrl || p.imageUrl || p.videoUrl);

/** Where each feed is: its next page (undefined = first page, null = no more). */
export type FeedCursors = Record<string, string | null | undefined>;

/**
 * One page of the mix: the next page of every feed that has more, its photos and
 * videos taken in turns (one from each feed, round and round) so no feed fills the
 * screen. Feeds that fail are skipped; if every feed fails, it throws.
 */
export const loadExplorePage = async (feeds: ExploreFeed[], cursors: FeedCursors, seen: Set<string>) => {
    const pending = feeds.filter(f => cursors[f.uri] !== null);
    const results = await Promise.allSettled(pending.map(f => getTimeline(cursors[f.uri] ?? undefined, f.uri)));
    if (pending.length && results.every(r => r.status === 'rejected')) {
        throw (results[0] as PromiseRejectedResult).reason ?? new Error('Explore failed');
    }
    const next: FeedCursors = { ...cursors };
    const queues: Post[][] = [];
    results.forEach((r, i) => {
        const feed = pending[i];
        if (r.status !== 'fulfilled') { next[feed.uri] = null; return; }
        next[feed.uri] = r.value.cursor ?? null;
        queues.push(r.value.posts.filter(isMedia).map(p => ({ ...p, exploreSource: feed })));
    });
    const posts: Post[] = [];
    for (let k = 0; queues.some(q => k < q.length); k++) {
        for (const q of queues) {
            const p = q[k];
            if (!p || seen.has(p.uri)) continue;
            seen.add(p.uri);
            posts.push(p);
        }
    }
    const hasMore = Object.values(next).some(c => c !== null);
    return { posts, cursors: next, hasMore };
};
