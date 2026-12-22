/** A custom feed's rules in plain words, for the feed details drawer ("How it works").
 *  SkyFeed publishes its rules (the generator record's `skyfeedBuilder.blocks`); Graze only its
 *  order (`social.graze.feed.order`); every other service keeps them private.
 *
 *  SkyFeed runs its blocks in order over one list of posts: an input adds posts, a filter
 *  (regex / remove) drops posts from everything in the list so far, "stash" puts the list aside
 *  (and starts an empty one), "pop" adds a stashed list back, sort orders it. So a feed can have
 *  groups of sources, each with its own conditions (`branches`); the conditions every group
 *  shares are shown once (`only` / `out`). */

export interface FeedSource {
    kind: 'feed' | 'tag' | 'list' | 'followers' | 'account' | 'likes' | 'everything' | 'post' | 'other';
    label: string;
    note?: string;
    icon: string;
    /** A list (opens its accounts), a feed or a post. */
    uri?: string;
    /** An account (opens its card). */
    did?: string;
    avatar?: string;
    /** How many accounts (a list). */
    count?: number;
    /** How far back it reads ("last 7 days"). */
    period?: string;
}

export interface FeedRule {
    key: string;
    /** 'only': posts must match it; 'out': posts matching it are left out. */
    side: 'only' | 'out';
    label: string;
    icon: string;
    /** The words / tags / labels it looks for. */
    words?: string[];
    /** A pattern that couldn't be turned into words (shown as it is). */
    pattern?: string;
    /** Where it looks (text, photo descriptions, links). */
    where?: string;
    /** A list of accounts (opens them). */
    uri?: string;
    /** How many accounts that list has. */
    count?: number;
}

interface FeedBranch { sources: FeedSource[]; only: FeedRule[]; out: FeedRule[] }

export interface FeedRules {
    /** True when the record says nothing about how posts are picked. */
    private: boolean;
    sentence: string;
    branches: FeedBranch[];
    only: FeedRule[];
    out: FeedRule[];
    order?: { label: string; icon: string };
}

/** Names and pictures for what the rules point to (read by `getFeedDetails`). */
export interface FeedLookup {
    feeds: Record<string, string>;
    lists: Record<string, { name: string; count?: number; avatar?: string }>;
    people: Record<string, { handle: string; name?: string; avatar?: string }>;
    posts: Record<string, string>;
}
export const emptyLookup = (): FeedLookup => ({ feeds: {}, lists: {}, people: {}, posts: {} });

const short = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const fmt = (n: number) => n.toLocaleString('en-US');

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

/** What a SkyFeed text pattern (regex) looks for, as words; null when it can't be read as words. */
const regexWords = (src: string): string[] | null => {
    if (!src || typeof src !== 'string') return null;
    let s = src;
    // SkyFeed's word edges: (?:^|[^…]) … (?:$|[^…]); separators between words: [^…]+
    s = s.replace(/\(\?:\^\|\[\^[^\]]*\]\)/g, '').replace(/\(\?:\$\|\[\^[^\]]*\]\)/g, '');
    s = s.replace(/\[\^[^\]]*\][+*]?/g, '\u0001'); // a separator (SkyFeed also splits words at an apostrophe)
    s = s.replace(/\\[bB]/g, '').replace(/\\s[*+?]?/g, ' ').replace(/\.[?*+]/g, ' ').replace(/[\^$]/g, '');
    s = s.replace(/\(\?:/g, '(').replace(/\([^()|]*\)\?/g, ''); // optional parts: (#)?word → word
    s = s.replace(/([^\\])\?/g, '').replace(/([^\\])\+/g, '$1'); // plants? → plant, o+ → o
    s = s.replace(/\\(.)/g, '$1').replace(/[()]/g, '');
    const seen = new Set<string>();
    const words: string[] = [];
    for (const raw of s.split('|')) {
        // you␁ve → you've, don␁t → don't: SkyFeed turns an apostrophe into a separator.
        const w = raw.replace(/([A-Za-z])\u0001(ve|s|t|re|ll|d|m)(?=\u0001|\s|$)/g, "$1'$2").replace(/\u0001/g, ' ').replace(/\s+/g, ' ').trim();
        if (!w) continue;
        if (/[[\]{}*+?\\]/.test(w)) return null;
        const k = w.toLowerCase();
        if (!seen.has(k)) { seen.add(k); words.push(w); }
    }
    return words.length ? words : null;
};

const WHERE: Record<string, string> = { text: 'text', alt_text: 'photo descriptions', link: 'links' };
const whereOf = (target?: string) => (target ? target.split('|').map(t => WHERE[t] || t).join(' · ') : undefined);

const period = (secs?: number) => {
    const s = Number(secs);
    if (!Number.isFinite(s) || s <= 0) return undefined;
    if (s >= 86400) { const d = Math.round(s / 86400); return `last ${d} day${d === 1 ? '' : 's'}`; }
    const h = Math.max(1, Math.round(s / 3600));
    return `last ${h} hour${h === 1 ? '' : 's'}`;
};

const langName = (code: string) => {
    try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code; } catch { return code; }
};

const ITEM: Record<string, string> = { reply: 'Replies', repost: 'Reposts', post: 'Original posts', hellthread: 'Huge threads', quote: 'Quotes', has_labels: 'Labeled posts' };
const EMBED: Record<string, string> = { post: 'Quotes', record: 'Quotes', image: 'Posts with photos', images: 'Posts with photos', video: 'Videos', link: 'Posts with links', external: 'Posts with links' };

const GRAZE_ORDER: Record<string, { label: string; icon: string }> = {
    new: { label: 'Newest first', icon: 'ArrowDownWideNarrow' },
    trending: { label: 'Trending first', icon: 'Flame' },
    hot: { label: 'Trending first', icon: 'Flame' },
    top: { label: 'Most liked first', icon: 'Heart' },
    personalized: { label: 'Picked for you', icon: 'Sparkles' },
};

/** One block of a feed built with SkyFeed (`skyfeedBuilder.blocks` in its record). Another app writes them, so any
 *  field may be missing or of another kind: the code below checks before it relies on one. */
interface SkyfeedBlock {
    type?: string; action?: string; key?: string;
    inputType?: string; feedUri?: string; listUri?: string; did?: string; postUri?: string; collection?: string; tags?: unknown;
    firehoseSeconds?: number; historySeconds?: number;
    sortType?: string; sortDirection?: string;
    invert?: boolean; value?: string; target?: string; subject?: string; operator?: string; labels?: unknown; language?: string;
}
/** The parts of a feed's record read here (SkyFeed's blocks, Graze's order). */
type FeedRecord = { skyfeedBuilder?: { blocks?: unknown }; 'social.graze.feed.order'?: string } | null | undefined;

const orderOf = (b: SkyfeedBlock) => {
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

const sourceOf = (b: SkyfeedBlock, look: FeedLookup): FeedSource[] => {
    const when = period(b.firehoseSeconds ?? b.historySeconds);
    const withWhen = (note?: string) => [note, when].filter(Boolean).join(' · ') || undefined;
    switch (b.inputType) {
        case 'feed': return [{ kind: 'feed', label: short(look.feeds[b.feedUri!] || 'A feed'), note: withWhen('A feed'), icon: 'Rss', uri: b.feedUri, period: when }];
        case 'tags': return (Array.isArray(b.tags) ? b.tags : []).map((t: string) => ({ kind: 'tag' as const, label: short(`#${String(t).replace(/^#/, '')}`), note: withWhen('A tag'), icon: 'Hash' }));
        case 'list': {
            const uri = String(b.listUri || '');
            const special = uri.match(/^list:\/\/([^/]+)\/(followers|following)$/);
            if (special) {
                const p = look.people[special[1]];
                const who = p ? `@${p.handle}` : 'an account';
                return [{ kind: 'followers', label: special[2] === 'followers' ? `Followers of ${who}` : `Accounts ${who} follows`, note: withWhen(), icon: 'Users', did: special[1] }];
            }
            const l = look.lists[uri];
            return [{ kind: 'list', label: short(l?.name || 'A list of accounts'), note: withWhen(l?.count != null ? `A list · ${fmt(l.count)} accounts` : 'A list of accounts'), icon: 'Users', uri, avatar: l?.avatar, count: l?.count, period: when }];
        }
        case 'firehose': return [{ kind: 'everything', label: 'All of Bluesky', note: withWhen('Every new post, from any server'), icon: 'Globe', period: when }];
        case 'did': case 'single_did': case 'repo': {
            const p = look.people[b.did!];
            const name = p?.name || (p ? `@${p.handle}` : 'One account');
            if (b.collection === 'like') return [{ kind: 'likes', label: `Liked by ${p ? `@${p.handle}` : 'one account'}`, note: withWhen(), icon: 'Heart', did: b.did }];
            return [{ kind: 'account', label: short(name), note: withWhen(p ? `@${p.handle}` : undefined), icon: 'User', did: b.did, avatar: p?.avatar }];
        }
        case 'post': case 'single_post': {
            const text = look.posts[b.postUri!];
            return [{ kind: 'post', label: text ? `“${short(text, 40)}”` : 'One post', note: 'One post, always in the feed', icon: 'FileText', uri: b.postUri }];
        }
        default: return b.inputType ? [{ kind: 'other', label: short(String(b.inputType).replace(/_/g, ' ')), note: withWhen(), icon: 'Plus' }] : [];
    }
};

const ruleOf = (b: SkyfeedBlock, look: FeedLookup): FeedRule | null => {
    if (b.type === 'regex') {
        // An empty pattern filters nothing (every post matches it): it isn't a rule, so it isn't listed (owner
        // 2026-12-22: "Popular Hoy (español)" has one, and its "Text pattern" opened an empty box).
        if (!String(b.value ?? '').trim()) return null;
        const side = b.invert ? 'out' : 'only';
        const words = regexWords(b.value!);
        const where = whereOf(b.target);
        const key = `re:${side}:${b.target || ''}:${b.value}`;
        if (!words) return { key, side, label: 'Text pattern', icon: 'TextSearch', pattern: String(b.value || ''), where };
        return { key, side, label: 'Matching words', icon: 'TextSearch', words, where };
    }
    if (b.type !== 'remove') return null;
    const v = Number(b.value);
    switch (b.subject) {
        case 'like_count':
            if (!Number.isFinite(v)) return null;
            return b.operator === '>'
                ? { key: `likes>${v}`, side: 'out', label: `More than ${fmt(v)} likes`, icon: 'Heart' }
                : { key: `likes<${v}`, side: 'only', label: `${fmt(v)}+ likes`, icon: 'Heart' };
        case 'image_count':
            return { key: `img${v || 1}`, side: 'only', label: v > 1 ? `${v}+ photos` : 'Has photos', icon: 'Image' };
        case 'item':
            if (!b.value) return null;
            return { key: `item:${b.value}`, side: 'out', label: ITEM[b.value] || `${String(b.value)}s`, icon: 'Filter' };
        case 'embed':
            if (!b.value) return null;
            return { key: `embed:${b.value}`, side: 'out', label: EMBED[b.value] || `Posts with ${String(b.value)}`, icon: 'Filter' };
        case 'list': {
            const l = look.lists[b.listUri!];
            return { key: `list:${b.listUri}`, side: 'out', label: short(l?.name || 'A list of accounts', 30), icon: 'UserX', uri: String(b.listUri || ''), count: l?.count };
        }
        case 'labels': {
            const words = (Array.isArray(b.labels) ? b.labels : []).map((l: string) => String(l).split('/').filter(Boolean).pop() || String(l)).filter(Boolean);
            return { key: `labels:${words.join(',')}`, side: 'out', label: 'Labels', icon: 'Tag', words };
        }
        case 'language': {
            const name = langName(String(b.language || ''));
            return b.operator === '!='
                ? { key: `lang=${b.language}`, side: 'only', label: `In ${name}`, icon: 'Languages' }
                : { key: `lang!${b.language}`, side: 'out', label: `In ${name}`, icon: 'Languages' };
        }
        case 'duplicates': return { key: 'dupes', side: 'out', label: 'Repeats', icon: 'CopyMinus' };
        default: return b.subject ? { key: `rm:${b.subject}:${b.value ?? ''}`, side: 'out', label: short(`Some ${String(b.subject).replace(/_/g, ' ')}`), icon: 'Filter' } : null;
    }
};

interface Work { sources: FeedSource[]; rules: FeedRule[] }
const copy = (w: Work[]) => w.map(b => ({ sources: [...b.sources], rules: [...b.rules] }));
const srcKey = (s: FeedSource) => `${s.kind}:${s.uri || s.did || s.label}`;
const isWords = (r: FeedRule) => r.side === 'only' && !!r.words && r.key.startsWith('re:');

/** Merges groups that differ only in which words they look for (one "says one of" with all of them). */
const mergeWordGroups = (groups: Work[]): Work[] => {
    const out: Work[] = [];
    const bySig = new Map<string, Work>();
    for (const g of groups) {
        const words = g.rules.filter(isWords);
        if (words.length !== 1) { out.push(g); continue; }
        const rest = g.rules.filter(r => !isWords(r));
        const sig = `${g.sources.map(srcKey).join('|')}#${rest.map(r => r.key).sort().join('|')}#${words[0].where || ''}`;
        const had = bySig.get(sig);
        if (!had) { const w = { sources: g.sources, rules: [...rest, { ...words[0] }] }; bySig.set(sig, w); out.push(w); continue; }
        const rule = had.rules.find(isWords)!;
        const all = [...(rule.words || [])];
        const seen = new Set(all.map(w => w.toLowerCase()));
        for (const w of words[0].words || []) if (!seen.has(w.toLowerCase())) { seen.add(w.toLowerCase()); all.push(w); }
        Object.assign(rule, { words: all, key: `${rule.key}+${words[0].key}` });
    }
    return out;
};

/** Merges groups with the same conditions (their sources go together). */
const mergeSameRules = (groups: Work[]): Work[] => {
    const out: Work[] = [];
    const bySig = new Map<string, Work>();
    for (const g of groups) {
        const sig = g.rules.map(r => r.key).sort().join('|');
        const had = bySig.get(sig);
        if (had) { for (const s of g.sources) if (!had.sources.some(x => srcKey(x) === srcKey(s))) had.sources.push(s); continue; }
        const w = { sources: [...g.sources], rules: [...g.rules] };
        bySig.set(sig, w); out.push(w);
    }
    return out;
};

const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export const describeFeed = (rec: unknown, look: FeedLookup = emptyLookup()): FeedRules => {
    const record = rec as FeedRecord;
    const blocks: SkyfeedBlock[] = Array.isArray(record?.skyfeedBuilder?.blocks) ? record.skyfeedBuilder.blocks : [];
    const grazeOrder = record?.['social.graze.feed.order'];
    const none: FeedRules = { private: true, sentence: '', branches: [], only: [], out: [] };
    if (!blocks.length) return grazeOrder && GRAZE_ORDER[grazeOrder] ? { ...none, order: GRAZE_ORDER[grazeOrder] } : none;

    let current: Work[] = [];
    const stash: Record<string, Work[]> = {};
    let order: FeedRules['order'];
    for (const b of blocks) {
        if (!b || typeof b !== 'object') continue;
        if (b.type === 'input') {
            const src = sourceOf(b, look);
            if (src.length) current.push({ sources: src, rules: [] });
        } else if (b.type === 'stash') {
            if (b.action === 'pop') current = [...current, ...copy(stash[b.key!] || [])];
            else { stash[b.key!] = copy(current); current = []; }
        } else if (b.type === 'sort') {
            order = orderOf(b) || order;
        } else {
            const r = ruleOf(b, look);
            if (r) current.forEach(w => { if (!w.rules.some(x => x.key === r.key)) w.rules.push(r); });
        }
        // remember_posts and unknown blocks change nothing a reader needs to know
    }
    if (!current.length) return { ...none, order };

    let groups = mergeSameRules(mergeWordGroups(current));
    groups = mergeSameRules(groups);
    // Posts added one by one (a welcome post...) don't count as a group: they'd hide what the others share.
    let pinned = groups.filter(g => !g.rules.length && g.sources.every(s => s.kind === 'post'));
    if (pinned.length === groups.length) pinned = [];
    if (pinned.length) {
        groups = groups.filter(g => !pinned.includes(g));
        groups.push({ sources: pinned.flatMap(g => g.sources), rules: [] });
    }
    const main = groups.filter(g => !pinned.length || !(g.sources.every(s => s.kind === 'post') && !g.rules.length));
    // What every group has is said once.
    const shared = main[0].rules.filter(r => main.every(g => g.rules.some(x => x.key === r.key)));
    const sharedKeys = new Set(shared.map(r => r.key));
    const branches: FeedBranch[] = groups.map(g => {
        const own = g.rules.filter(r => !sharedKeys.has(r.key) && !(pinned.length && !g.rules.length));
        return { sources: g.sources, only: own.filter(r => r.side === 'only'), out: own.filter(r => r.side === 'out') };
    });
    const only = shared.filter(r => r.side === 'only');
    const out = shared.filter(r => r.side === 'out');

    // The sentence: what, from where, under which condition, in which order.
    const sources = branches.filter(b => pinned.length === 0 || b.sources.some(s => s.kind !== 'post')).flatMap(b => b.sources);
    const extraPosts = pinned.length ? pinned.reduce((n, g) => n + g.sources.length, 0) : 0;
    const groupsShown = branches.length - (extraPosts ? 1 : 0);
    const photos = only.some(r => r.icon === 'Image');
    const lang = only.find(r => r.icon === 'Languages');
    const words = only.find(r => r.words && r.key.startsWith('re:'));
    const everything = sources.length === 1 && sources[0].kind === 'everything';
    const named = sources.map(s => (s.kind === 'list' ? `“${s.label}”` : s.kind === 'feed' ? s.label : s.kind === 'tag' ? s.label : s.kind === 'account' ? s.label : s.label.charAt(0).toLowerCase() + s.label.slice(1)));
    let lead = everything ? `Every new ${photos ? 'photo' : 'post'} on Bluesky` : `${photos ? 'Photos' : 'Posts'} from ${sources.length <= 3 ? joinAnd(named) : `${sources.length} sources`}`;
    if (groupsShown > 1) lead = `${photos ? 'Photos' : 'Posts'} from ${sources.length} sources in ${groupsShown} groups, each with its own rules`;
    const s1 = everything ? 's' : '';
    if (words?.words) lead += words.words.length <= 2 ? ` that say${s1} ${words.words.join(' or ')}` : ` that mention${s1} one of ${fmt(words.words.length)} words`;
    if (lang) lead += ` ${lang.label.charAt(0).toLowerCase()}${lang.label.slice(1)}`;
    const plus = extraPosts ? `, plus ${extraPosts === 1 ? 'one post' : `${extraPosts} posts`} it always shows` : '';
    const sentence = `${lead}${order ? `, ${order.label.toLowerCase()}` : ''}${plus}.`;

    return { private: false, sentence, branches, only, out, order };
};

/** What `getFeedDetails` must look up for the rules: lists, accounts, posts, feeds. */
export const feedRuleRefs = (rec: unknown) => {
    const record = rec as FeedRecord;
    const blocks: SkyfeedBlock[] = Array.isArray(record?.skyfeedBuilder?.blocks) ? record.skyfeedBuilder.blocks : [];
    const lists = new Set<string>(), dids = new Set<string>(), posts = new Set<string>(), feeds = new Set<string>();
    for (const b of blocks) {
        if (!b || typeof b !== 'object') continue;
        const list = String(b.listUri || '');
        if (list.startsWith('at://')) lists.add(list);
        const special = list.match(/^list:\/\/([^/]+)\//);
        if (special) dids.add(special[1]);
        if (b.type === 'input' && typeof b.did === 'string') dids.add(b.did);
        if (b.type === 'input' && typeof b.postUri === 'string' && b.postUri.startsWith('at://')) posts.add(b.postUri);
        if (b.type === 'input' && typeof b.feedUri === 'string' && b.feedUri.startsWith('at://')) feeds.add(b.feedUri);
    }
    return { lists: [...lists], dids: [...dids], posts: [...posts], feeds: [...feeds] };
};
