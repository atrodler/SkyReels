/**
 * The picture of the first topic of Trends (owner 2026-12-31): the cover of an article of a known outlet that people shared in the
 * topic's own posts and that speaks of it, or none. Never a picture somebody posted: the most liked ones were memes and selfies.
 */
import { AppBskyEmbedExternal, AppBskyEmbedRecordWithMedia, type AppBskyFeedDefs } from '@atproto/api';
import { agent } from './atp';

export interface TrendCover { image: string; outlet: string }
interface Topic { topic: string; displayName?: string; description?: string; link?: string }

/** The outlets a cover may come from, by address, with the name said on the picture. */
const OUTLETS: Record<string, string> = {
    'abc.net.au': 'ABC News Australia', 'abcnews.com': 'ABC News', 'abcnews.go.com': 'ABC News', 'aljazeera.com': 'Al Jazeera', 'apnews.com': 'AP News', 'arstechnica.com': 'Ars Technica',
    'axios.com': 'Axios', 'bbc.co.uk': 'BBC', 'bbc.com': 'BBC', 'billboard.com': 'Billboard', 'bloomberg.com': 'Bloomberg', 'bostonglobe.com': 'The Boston Globe', 'cbc.ca': 'CBC',
    'cbsnews.com': 'CBS News', 'clarin.com': 'Clarín', 'cnbc.com': 'CNBC', 'cnn.com': 'CNN', 'deadline.com': 'Deadline', 'dw.com': 'DW', 'economist.com': 'The Economist', 'elmundo.es': 'El Mundo',
    'elpais.com': 'El País', 'engadget.com': 'Engadget', 'espn.com': 'ESPN', 'euronews.com': 'Euronews', 'folha.uol.com.br': 'Folha', 'forbes.com': 'Forbes', 'france24.com': 'France 24', 'ft.com': 'Financial Times',
    'g1.globo.com': 'g1', 'hollywoodreporter.com': 'The Hollywood Reporter', 'ign.com': 'IGN', 'independent.co.uk': 'The Independent', 'irishtimes.com': 'The Irish Times', 'japantimes.co.jp': 'The Japan Times',
    'kotaku.com': 'Kotaku', 'kyivindependent.com': 'The Kyiv Independent', 'lanacion.com.ar': 'La Nación', 'latimes.com': 'Los Angeles Times', 'lemonde.fr': 'Le Monde', 'nationalgeographic.com': 'National Geographic',
    'nature.com': 'Nature', 'nbcnews.com': 'NBC News', 'newscientist.com': 'New Scientist', 'newyorker.com': 'The New Yorker', 'nhk.or.jp': 'NHK', 'npr.org': 'NPR', 'nytimes.com': 'The New York Times',
    'pbs.org': 'PBS', 'pitchfork.com': 'Pitchfork', 'politico.com': 'Politico', 'politico.eu': 'Politico', 'polygon.com': 'Polygon', 'propublica.org': 'ProPublica', 'reuters.com': 'Reuters',
    'rollingstone.com': 'Rolling Stone', 'rte.ie': 'RTÉ', 'sciencenews.org': 'Science News', 'scientificamerican.com': 'Scientific American', 'sky.com': 'Sky News', 'space.com': 'Space.com', 'spiegel.de': 'Der Spiegel',
    'stereogum.com': 'Stereogum', 'tagesschau.de': 'Tagesschau', 'techcrunch.com': 'TechCrunch', 'theatlantic.com': 'The Atlantic', 'theguardian.com': 'The Guardian', 'thehill.com': 'The Hill',
    'theverge.com': 'The Verge', 'time.com': 'TIME', 'usatoday.com': 'USA Today', 'variety.com': 'Variety', 'vox.com': 'Vox', 'washingtonpost.com': 'The Washington Post', 'wired.com': 'WIRED', 'wsj.com': 'The Wall Street Journal',
};

/** The known outlet of an address (also `edition.cnn.com`), if it is one. */
const outletOf = (address: string): string | null => {
    let parts: string[];
    try { parts = new URL(address).hostname.split('.'); } catch { return null; }
    for (; parts.length > 1; parts = parts.slice(1)) {
        const name = OUTLETS[parts.join('.')];
        if (name) return name;
    }
    return null;
};

const EMPTY = new Set('the and for with from that this what are you your video says said after before over into their about new year report how why who will has have its not'.split(' '));
/** The words that say something, without accents, points or endings. */
const wordsOf = (text: string) => new Set(text.normalize('NFD').replace(/[\u0300-\u036f.'’]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !EMPTY.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, '')));
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

/** Whether an article speaks of the topic: two words of its name (one in the headline) and three with its description. 0 = it doesn't. */
const matchOf = (topic: Topic, article: { title: string; description: string }): number => {
    const name = wordsOf(topic.displayName || topic.topic), all = wordsOf(`${topic.displayName ?? ''} ${topic.description ?? ''}`);
    const headline = wordsOf(article.title), text = wordsOf(`${article.title} ${article.description}`);
    const both = shared(all, text);
    return name.size > 0 && shared(name, headline) >= 1 && shared(name, text) >= Math.min(2, name.size) && both >= 3 ? both : 0;
};

/** The article of these posts that speaks most of the topic (then, the one of the most liked post). */
export const coverFrom = (topic: Topic, posts: AppBskyFeedDefs.PostView[]): TrendCover | null => {
    let best: (TrendCover & { match: number; likes: number }) | null = null;
    for (const post of posts) {
        if (post.labels?.length) continue;
        const embed = (AppBskyEmbedRecordWithMedia.isView(post.embed) ? post.embed.media : post.embed) as { $type?: string } | undefined;
        if (!AppBskyEmbedExternal.isView(embed)) continue;
        const { external } = embed as AppBskyEmbedExternal.View;
        if (!external.thumb) continue;
        const outlet = outletOf(external.uri), match = outlet ? matchOf(topic, external) : 0, likes = post.likeCount ?? 0;
        if (outlet && match && (!best || match > best.match || (match === best.match && likes > best.likes))) best = { image: external.thumb, outlet, match, likes };
    }
    return best && { image: best.image, outlet: best.outlet };
};

/** Reads the topic's own posts for its cover. Throws when they can't be read or take too long: the topics don't wait for it. */
export const getTrendCover = async (topic: Topic): Promise<TrendCover | null> => {
    const [, did, rkey] = /^\/profile\/([^/]+)\/feed\/([^/?#]+)/.exec(topic.link ?? '') ?? [];
    if (!did) return null;
    const { data } = await agent.app.bsky.feed.getFeed({ feed: `at://${did}/app.bsky.feed.generator/${rkey}`, limit: 30 }, { signal: AbortSignal.timeout(3000) });
    return coverFrom(topic, data.feed.map((item) => item.post));
};
