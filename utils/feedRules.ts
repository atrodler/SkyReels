/** A custom feed's rules in plain words, for the feed details drawer ("How it works").
 *  Only SkyFeed publishes its rules (the generator record's `skyfeedBuilder.blocks`);
 *  for every other service the rules are private and `describeFeed` says so. */

export interface FeedChip { label: string; note?: string; icon?: string }

export interface FeedRules {
    /** True when the record carries no readable rules. */
    private: boolean;
    sentence: string;
    sources: FeedChip[];
    keeps: FeedChip[];
    order?: FeedChip;
}

const short = (s: string, n = 28) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** The tool or service that runs a feed, from its service DID (`did:web:skyfeed.me`). */
export const feedServiceName = (serviceDid?: string): string => {
    const host = (serviceDid || '').replace(/^did:web:/, '').toLowerCase();
    if (!host || host.startsWith('did:')) return 'Custom';
    if (/(^|\.)skyfeed\.(me|xyz|app)$/.test(host)) return 'SkyFeed';
    if (/(^|\.)graze\.social$/.test(host)) return 'Graze';
    if (/(^|\.)bsky\.app$/.test(host) || /(^|\.)bsky\.social$/.test(host)) return 'Bluesky';
    const parts = host.split('.');
    return short(parts.length > 2 ? parts.slice(-2).join('.') : host, 16);
};

const likeNote = (b: any) => {
    const v = Number(b?.value);
    return Number.isFinite(v) && v > 0 ? `Likes · ${v}` : undefined;
};

const orderOf = (b: any): FeedChip | undefined => {
    const desc = (b.sortDirection || 'desc') !== 'asc';
    switch (b.sortType) {
        case 'created_at': return { label: desc ? 'Newest first' : 'Oldest first', icon: 'ArrowDownWideNarrow' };
        case 'likes': return { label: desc ? 'Most liked first' : 'Least liked first', icon: 'Heart' };
        case 'reposts': return { label: desc ? 'Most reposted first' : 'Least reposted first', icon: 'Repeat2' };
        case 'replies': return { label: desc ? 'Most replies first' : 'Fewest replies first', icon: 'MessageCircle' };
        case 'random': return { label: 'Shuffled', icon: 'Shuffle' };
        case 'hn': case 'hot': return { label: 'Trending first', icon: 'Flame' };
        default: return b.sortType ? { label: `By ${String(b.sortType).replace(/_/g, ' ')}`, icon: 'ArrowDownWideNarrow' } : undefined;
    }
};

const ITEM_LABEL: Record<string, string> = { reply: 'No replies', repost: 'No reposts', post: 'No original posts', hellthread: 'No huge threads', quote: 'No quotes' };

export const describeFeed = (record: any, feedNames: Record<string, string> = {}): FeedRules => {
    const blocks: any[] = Array.isArray(record?.skyfeedBuilder?.blocks) ? record.skyfeedBuilder.blocks : [];
    if (!blocks.length) return { private: true, sentence: '', sources: [], keeps: [] };

    const sources: FeedChip[] = [];
    const keeps: FeedChip[] = [];
    let order: FeedChip | undefined;
    let last: FeedChip | undefined; // the source a following like filter refers to
    let hasPhotos = false;

    for (const b of blocks) {
        if (!b || typeof b !== 'object') continue;
        if (b.type === 'input') {
            let chip: FeedChip | undefined;
            switch (b.inputType) {
                case 'feed': chip = { label: short(feedNames[b.feedUri] || 'A feed'), icon: 'Rss' }; break;
                case 'tags': (Array.isArray(b.tags) ? b.tags : []).forEach((t: string) => sources.push({ label: short(`#${String(t).replace(/^#/, '')}`), icon: 'Hash' })); break;
                case 'list': chip = { label: 'A list of accounts', icon: 'Users' }; break;
                case 'firehose': chip = { label: 'All of Bluesky', icon: 'Globe' }; break;
                case 'did': case 'single_did': case 'repo': chip = { label: 'One account', icon: 'User' }; break;
                case 'post': case 'single_post': chip = { label: 'One post', icon: 'FileText' }; break;
                default: if (b.inputType) chip = { label: short(String(b.inputType).replace(/_/g, ' ')), icon: 'Plus' };
            }
            if (chip) { sources.push(chip); last = chip; }
            else last = sources[sources.length - 1];
        } else if (b.type === 'remove') {
            switch (b.subject) {
                case 'like_count': {
                    const note = likeNote(b);
                    if (note && last && !last.note) last.note = note;
                    else if (note) keeps.push({ label: note, icon: 'Heart' });
                    break;
                }
                case 'image_count': hasPhotos = true; keeps.push({ label: 'Posts with photos', icon: 'Image' }); break;
                case 'item': if (ITEM_LABEL[b.value]) keeps.push({ label: ITEM_LABEL[b.value], icon: 'Filter' }); break;
                case 'list': keeps.push({ label: 'Skips some accounts', icon: 'UserX' }); break;
                case 'labels': keeps.push({ label: 'Skips some labels', icon: 'Tag' }); break;
                case 'duplicates': keeps.push({ label: 'No repeats', icon: 'Filter' }); break;
                default: if (b.subject) keeps.push({ label: short(`Filters ${String(b.subject).replace(/_/g, ' ')}`), icon: 'Filter' });
            }
        } else if (b.type === 'regex') {
            keeps.push(b.invert ? { label: 'Skips some words', icon: 'TextSearch' } : { label: 'Matching some words', icon: 'TextSearch' });
        } else if (b.type === 'sort') {
            order = orderOf(b) || order;
        }
        // remember_posts and unknown blocks say nothing to a reader
    }
    // the same filter twice reads as one
    const seen = new Set<string>();
    const uniqueKeeps = keeps.filter(k => (seen.has(k.label) ? false : (seen.add(k.label), true)));

    const feeds = sources.filter(s => s.icon === 'Rss').length;
    const tags = sources.filter(s => s.icon === 'Hash').map(s => s.label);
    const parts: string[] = [];
    if (feeds) parts.push(feeds === 1 ? '1 feed' : `${feeds} feeds`);
    if (tags.length) parts.push(tags.length === 1 ? `the ${tags[0]} tag` : `${tags.length} tags`);
    const otherSources = sources.length - feeds - tags.length;
    if (otherSources && !parts.length) parts.push(sources.filter(s => s.icon !== 'Rss' && s.icon !== 'Hash')[0].label.toLowerCase());
    else if (otherSources) parts.push(otherSources === 1 ? '1 more source' : `${otherSources} more sources`);
    const what = hasPhotos ? 'Photos' : 'Posts';
    const from = parts.length ? ` from ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]}` : '';
    const sentence = `${what}${from}${order ? `, ${order.label.toLowerCase()}` : ''}.`;

    return { private: false, sentence, sources, keeps: uniqueKeeps, order };
};
