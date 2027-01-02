import { Post } from '../types';
import { isSignedOut, agent, getTimeline } from './atp';
import { accountLocal } from '../utils/accountStorage';

/*
 * Explore's content (owner 2026-12-07, design "V3", docs/history/design/explore/options-3.png):
 * instead of Bluesky's "Discover" feed (mostly the most liked posts), Explore mixes
 * photos and videos from community feeds, picked by hand per topic (2026-12-07, from
 * `getPopularFeedGenerators` searches: mostly media, mostly few likes — real variety).
 * A keyword search alone brought wrong feeds (e.g. a fandom feed for "food").
 * "Mix" takes a couple of feeds from every topic shown. Each post keeps where it came
 * from (`exploreSource`), shown on its tile.
 */

export interface ExploreFeed { uri: string; name: string }
export interface ExploreTopic {
    id: string; label: string; icon: string; feeds: ExploreFeed[];
    /** Its feeds are mostly text: it brings few photos and videos (shown in the topics list). */
    fewMedia?: boolean;
}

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
    { id: 'architecture', label: 'Architecture', icon: 'Building2', feeds: [
        { uri: gen('dpn35rec72mos7xl77ev7emj', 'architecture'), name: 'Architecture' },
        { uri: gen('geoqe3qls5mwezckxxsewys2', 'architecture'), name: 'Architecture Photography' },
        { uri: gen('y3ysdcewyx274v625dsc5h7c', 'aaaf5j54itlkm'), name: 'Architecture' },
        { uri: gen('vh47ujvk4v5tlix3c7tgjihk', 'aaacf5pqpkr74'), name: 'Architecture' },
    ] },
    { id: 'fashion', label: 'Fashion', icon: 'Shirt', feeds: [
        { uri: gen('dpn35rec72mos7xl77ev7emj', 'fashion'), name: 'Fashion' },
        { uri: gen('xs6m4zsrcmn5fyjanq6t4sg2', 'aaaauqcg7ulz2'), name: 'Fashion History' },
        { uri: gen('xenbfv5wf6xharo6epphpyek', 'aaabdxdvaqvoe'), name: 'Sustainable Fashion' },
        { uri: gen('szp4irbz2ncknd4our3ihbwt', 'aaacqhe34hlv6'), name: 'FashionSky' },
    ] },
    { id: 'movies', label: 'Movies', icon: 'Clapperboard', feeds: [
        { uri: gen('2hwwem55ce6djnk6bn62cstr', 'aaaotdzmoni2q'), name: '📽️ Film' },
        { uri: gen('lhsks3yedgdbakt4h5j3qsh2', 'aaabomio5bzb6'), name: 'Movies 🎬' },
        { uri: gen('edjr44ftcvkb5qbuylkiojvu', 'aaamaz7epfzoc'), name: 'Horror Movies' },
        { uri: gen('xglrcj6gmrpktysohindaqhj', 'MoviesTVShows'), name: 'Movies & TV Shows' },
    ] },
    { id: 'books', label: 'Books', icon: 'BookOpen', feeds: [
        { uri: gen('6tzfuqqmrh6nwlkfsryucfk6', 'aaabggvqj7rfo'), name: 'Books' },
        { uri: gen('geoqe3qls5mwezckxxsewys2', 'horror-books'), name: 'Horror Books' },
        { uri: gen('geoqe3qls5mwezckxxsewys2', 'aaaeutyem7dao'), name: 'SciFi-Fantasy-SpecFic' },
        { uri: gen('geoqe3qls5mwezckxxsewys2', 'aaabrbjcg4hmk'), name: 'BookSky' },
    ] },
    { id: 'gaming', label: 'Gaming', icon: 'Gamepad2', feeds: [
        { uri: gen('lcytlkvzs3wslcgbk7i3ygak', 'aaagupc7dl6se'), name: 'Gaming' },
        { uri: gen('jiiudq2bb6wpum3crerf4lzx', 'aaacgdnc542hg'), name: 'Gaming illuminaughty' },
        { uri: gen('rb527q7aefn644mqxrh3oblc', 'aaamvk5y5lf7u'), name: 'RetroGaming 👾' },
        { uri: gen('4jrld6fwpnwqehtce56qshzv', 'game-news'), name: 'Game News' },
    ] },
    { id: 'space', label: 'Space', icon: 'Rocket', feeds: [
        { uri: gen('umxp6366evn53dvjkrkpcsk2', 'aaao4etzq7fx2'), name: 'Retro, Sci-Fi and Space' },
        { uri: gen('xlupw2b5v6f7dm5hpvsco4eq', 'aaailriy6pxmo'), name: 'Space 🔭🌌' },
        { uri: gen('rmam7um3f67luzntewnl2rew', 'space'), name: '#space' },
        { uri: gen('wplbxzumk7coygyrbah4fy5x', 'aaabqcuv75tfw'), name: 'Space Skeets' },
    ] },
    { id: 'music', label: 'Music', icon: 'Music', feeds: [
        { uri: gen('ek3lqzdgenj4hlhopyqlr3lt', 'gigphotos'), name: 'Concert Photography' },
        { uri: gen('4qqbl66bw65ishm3crmdzg7t', 'presspass'), name: 'Press Pass Photos' },
        { uri: gen('asdk6sw3cjy76oewdjtttdtj', 'aaamzfyblu6hg'), name: 'Rock Music 🎸' },
        { uri: gen('ke6e3skfhjdsnky5d3ojauh3', 'music'), name: 'Music' },
    ] },
    { id: 'society', label: 'Society', icon: 'Users', feeds: [
        { uri: gen('rmam7um3f67luzntewnl2rew', 'protestvideos'), name: '#protest videos' },
        { uri: gen('s2lvjwdmfw7kiv2sq5xaq7dt', 'aaaevtitnnzeq'), name: 'Photojournalism' },
        { uri: gen('xmpcty4bvrwkzigiob5fafex', 'aaaizaygbrp64'), name: 'Protest & Direct action' },
        { uri: gen('6ykt25dsh4nwwtdztk55jnx4', 'civilunrest'), name: 'Protest' },
    ] },
    { id: 'politics', label: 'Politics', icon: 'Landmark', feeds: [
        { uri: gen('udokzlhdfyvnxttm3mdlnpi5', 'aaaiv2j4e5pcu'), name: 'Political Cartoons' },
        { uri: gen('vaged6uocai4jrd2s5pd2ebo', 'aaadbjmp5q4v4'), name: 'Political Cartoons' },
        { uri: gen('7mtqkeetxgxqfyhyi2dnyga2', 'aaadhh6hwvaca'), name: 'US Politics' },
        { uri: gen('mziptt6o2ngf4scj7jiwacde', 'UKPolitics'), name: 'UK Politics' },
    ] },
    { id: 'news', label: 'News', icon: 'Newspaper', fewMedia: true, feeds: [
        { uri: gen('3lnyccexjmfd7bvr46eiq2e2', 'world-news-lr'), name: 'World News' },
        { uri: gen('dgddajknd46fgmydy6xxrgap', 'aaact4sbaqoqo'), name: 'Photojournalism Feed' },
        { uri: gen('kkf4naxqmweop7dv4l2iqqf5', 'news-2-0'), name: '📰 Trending News' },
        { uri: gen('3sn6bogankaicebzdb7liro3', 'aaajaq4ut77am'), name: 'WorldNews' },
    ] },
    { id: 'technology', label: 'Technology', icon: 'Cpu', fewMedia: true, feeds: [
        { uri: gen('fl67s5eg6pugdspdhnhqexww', 'tech-gadgets-re'), name: 'Tech Gadgets and Reviews' },
        { uri: gen('7exlcsle4mjfhu3wnhcgizz6', 'version-histo'), name: 'Version History' },
        { uri: gen('jzuirp2oahpmr7keujggosnm', 'aaamcwz7myqc4'), name: 'STS science & technology' },
        { uri: gen('cng2pnuzkxb4nb5xmq72tojr', 'aaacuoiurwqxk'), name: 'Best Tech News Feed' },
    ] },
    { id: 'sports', label: 'Sports', icon: 'Trophy', fewMedia: true, feeds: [
        { uri: gen('ukwly4246zmbi537o4u36pff', 'aaadbzfr4m6dm'), name: 'Premier League Football' },
        { uri: gen('lcn5zsz2e7kjwoe4ldf3chr5', 'aaanstr6k5dvo'), name: 'Sports' },
        { uri: gen('hf7ezrajxadu7v3tzcyij424', 'aaai44jkavvrs'), name: 'NFL+' },
    ] },
];

export const MIX_ID = 'mix';

/**
 * The feeds a topic reads: one topic's own, or a couple from every topic in Mix
 * (one each once there are many, so a page stays a reasonable number of requests).
 */
export const feedsFor = (topicId: string, mixTopicIds: string[]): ExploreFeed[] => {
    if (topicId !== MIX_ID) return EXPLORE_TOPICS.find(t => t.id === topicId)?.feeds ?? [];
    const topics = EXPLORE_TOPICS.filter(t => mixTopicIds.includes(t.id));
    const perTopic = topics.length > 8 ? 1 : 2;
    return topics.flatMap(t => t.feeds.slice(0, perTopic));
};

/*
 * Topic choices (owner 2026-12-07, design "K4", docs/history/design/explore/options-5.png): a list
 * where each topic can be pinned to the bar (as many as fit, `pinLimit`) and, separately,
 * be part of Mix. Stored on this device.
 */
export interface TopicChoices {
    pinned: string[];
    mix: string[];
    /** The list's order (owner 2026-12-07): alphabetical until the user drags a topic; pinned
     *  topics show first (in this order, also in the bar), then the rest (in this order). */
    order: string[];
}
const CHOICES_KEY = 'skyreels_explore_topic_choices';
const OLD_SHOWN_KEY = 'skyreels_explore_topics'; // before K4: one list for both
const TOPIC_KEY = 'skyreels_explore_topic';
const ORIGINAL = ['nature', 'photography', 'art', 'animals', 'food', 'science', 'travel'];
const known = (ids: unknown): string[] => Array.isArray(ids) ? EXPLORE_TOPICS.map(t => t.id).filter(id => ids.includes(id)) : [];
const ALPHABETICAL = [...EXPLORE_TOPICS].sort((a, b) => a.label.localeCompare(b.label)).map(t => t.id);
/** A saved order, completed with any topic it lacks (new topics land in their alphabetical place). */
const fullOrder = (saved: unknown): string[] => {
    const order = Array.isArray(saved) ? saved.filter((id: string, i) => ALPHABETICAL.includes(id) && saved.indexOf(id) === i) : [];
    for (const id of ALPHABETICAL) {
        if (order.includes(id)) continue;
        const next = ALPHABETICAL.slice(ALPHABETICAL.indexOf(id) + 1).find(x => order.includes(x));
        order.splice(next ? order.indexOf(next) : order.length, 0, id);
    }
    return order;
};
/** Ids sorted by the list's order. */
export const byOrder = (ids: string[], order: string[]) => order.filter(id => ids.includes(id));

export const loadTopicChoices = (): TopicChoices => {
    try {
        const saved = JSON.parse(accountLocal.getItem(CHOICES_KEY) || 'null');
        if (saved && known(saved.mix).length) return { pinned: known(saved.pinned), mix: known(saved.mix), order: fullOrder(saved.order) };
        const old = known(JSON.parse(accountLocal.getItem(OLD_SHOWN_KEY) || 'null'));
        if (old.length) return { pinned: old, mix: old, order: ALPHABETICAL };
    } catch { /* storage off */ }
    return { pinned: ORIGINAL, mix: ORIGINAL, order: ALPHABETICAL };
};
export const saveTopicChoices = (choices: TopicChoices) => {
    try { accountLocal.setItem(CHOICES_KEY, JSON.stringify(choices)); } catch { /* storage off */ }
};
/** The topic on screen: Mix or a pinned one. */
export const loadTopic = (pinned: string[]): string => {
    try {
        const id = accountLocal.getItem(TOPIC_KEY);
        if (id && (id === MIX_ID || pinned.includes(id))) return id;
    } catch { /* storage off */ }
    return MIX_ID;
};
export const saveTopic = (id: string) => {
    try { accountLocal.setItem(TOPIC_KEY, id); } catch { /* storage off */ }
};

/**
 * How many topics fit pinned in the bar on a screen this wide: 12 px margins, the bar's
 * padding, the separator + "Choose topics" button and Mix, then 34 px per icon,
 * keeping one icon's room for the chosen topic's name (7 on a 390 px phone).
 */
export const pinLimit = (screenWidth: number) => Math.max(3, Math.floor((Math.min(screenWidth, 480) - 24 - 8 - 39 - 34) / 34) - 1);

const isMedia = (p: Post) => !!(p.thumbUrl || p.imageUrl || p.videoUrl);

/** Where each feed is: its next page (undefined = first page, null = no more). */
export type FeedCursors = Record<string, string | null | undefined>;

/**
 * One page of the mix: the next page of every feed that has more, its photos and
 * videos taken in turns (one from each feed, round and round) so no feed fills the
 * screen. Feeds that fail are skipped; if every feed fails, it throws.
 */
/** How long one community feed may take before Explore shows the others without it. */
const FEED_TIMEOUT_MS = 8000;
class FeedTimeout extends Error {}
const withTimeout = <T,>(promise: Promise<T>, ms: number) => new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new FeedTimeout('Feed timed out')), ms);
    promise.then(v => { clearTimeout(timer); resolve(v); }, e => { clearTimeout(timer); reject(e); });
});

export const loadExplorePage = async (feeds: ExploreFeed[], cursors: FeedCursors, seen: Set<string>) => {
    const pending = feeds.filter(f => cursors[f.uri] !== null);
    // Not signed in yet (the session is still resuming): an error, so the caller tries again.
    if (!agent.did && !isSignedOut()) throw new Error('No session yet');
    // A slow feed can't hold the others back: it's skipped this time and asked again next page.
    const results = await Promise.allSettled(pending.map(f => withTimeout(getTimeline(cursors[f.uri] ?? undefined, f.uri), FEED_TIMEOUT_MS)));
    if (pending.length && results.every(r => r.status === 'rejected')) {
        throw results[0].reason ?? new Error('Explore failed');
    }
    const next: FeedCursors = { ...cursors };
    const queues: Post[][] = [];
    results.forEach((r, i) => {
        const feed = pending[i];
        if (r.status !== 'fulfilled') {
            // Timed out: keep its place to try again; failed: leave it out.
            next[feed.uri] = r.reason instanceof FeedTimeout ? cursors[feed.uri] : null;
            return;
        }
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
