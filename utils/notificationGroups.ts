import type { Notification, User } from '../types';

/**
 * The notifications panel shows one row per post (owner 2026-12-11, `docs/design/notifications/options-5.png`):
 * everything one post of mine got (likes, replies, reposts, quotes) in one row that keeps updating,
 * new followers in one row, the rest one row each. A tap on a row with more than one thing opens
 * the details drawer (by kind, newest first).
 */
export type NotifFilter = 'all' | 'likes' | 'replies' | 'reposts' | 'quotes' | 'mentions' | 'follows';
export const FILTER_TYPES: Record<NotifFilter, Notification['type'][] | null> = {
    all: null, likes: ['LIKE'], replies: ['COMMENT'], reposts: ['REPOST'], quotes: ['QUOTE'], mentions: ['MENTION'], follows: ['FOLLOW'],
};

export interface NotifGroup {
    key: string;
    /** person: one person's likes on several of my posts, the same day. */
    kind: 'post' | 'follows' | 'single' | 'person';
    /** Newest first. */
    items: Notification[];
    unread: boolean;
}

/** Kinds in the order the counters and the drawer's sections show them. */
export const KIND_ORDER: Notification['type'][] = ['COMMENT', 'QUOTE', 'MENTION', 'POST', 'REPOST', 'LIKE', 'FOLLOW', 'STARTERPACK', 'VERIFIED', 'OTHER'];
/** The counters in a row: likes first (they are the most). */
export const COUNTER_ORDER: Notification['type'][] = ['LIKE', 'COMMENT', 'REPOST', 'QUOTE', 'MENTION', 'POST', 'FOLLOW'];

const POST_TYPES = new Set<Notification['type']>(['LIKE', 'REPOST', 'COMMENT', 'QUOTE', 'MENTION', 'POST']);

/** The local day of a notification ("2026-0-15"): likes and followers only group within one day. */
const dayOf = (n: Notification) => {
    const d = new Date(n.indexedAt || 0);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/**
 * Groups a list that comes newest first: groups keep that order (by their newest item). The rules
 * (owner 2026-12-12):
 * - new followers: one row per day;
 * - likes (also on my reposts): one row per post and day; a person's likes on several of my posts on
 *   the same day (each the only like on its post that day): one row for that person, "And n more ›";
 * - reposts of my post: one row per post and day; reposts of my repost: one row each;
 * - replies, quotes, mentions, new posts and the rest: one row each.
 */
export const groupNotifications = (list: Notification[], filter: NotifFilter = 'all'): NotifGroup[] => {
    const types = FILTER_TYPES[filter];
    const shown = list.filter((n) => !types || types.includes(n.type));
    const likeKey = (n: Notification) => `${dayOf(n)}|${n.postUri}`;
    const likesOnPost = new Map<string, number>();
    for (const n of shown) if (n.type === 'LIKE' && n.postUri) likesOnPost.set(likeKey(n), (likesOnPost.get(likeKey(n)) || 0) + 1);
    const lonelyByPerson = new Map<string, number>();
    const personKey = (n: Notification) => `${dayOf(n)}|${n.user.id}`;
    for (const n of shown) if (n.type === 'LIKE' && n.postUri && likesOnPost.get(likeKey(n)) === 1) lonelyByPerson.set(personKey(n), (lonelyByPerson.get(personKey(n)) || 0) + 1);

    const keyOf = (n: Notification): [string, NotifGroup['kind']] => {
        if (n.type === 'FOLLOW') return [`follows:${dayOf(n)}`, 'follows'];
        if (n.type === 'LIKE' && n.postUri) {
            if (likesOnPost.get(likeKey(n)) === 1 && (lonelyByPerson.get(personKey(n)) || 0) > 1) return [`person:${personKey(n)}`, 'person'];
            return [`likes:${likeKey(n)}`, 'post'];
        }
        if (n.type === 'REPOST' && n.postUri && !n.via) return [`reposts:${dayOf(n)}|${n.postUri}`, 'post'];
        return [`one:${n.id}`, POST_TYPES.has(n.type) && (n.postUri || n.post) ? 'post' : 'single'];
    };
    const groups = new Map<string, NotifGroup>();
    for (const n of shown) {
        const [key, kind] = keyOf(n);
        let g = groups.get(key);
        if (!g) {
            g = { key, kind, items: [], unread: false };
            groups.set(key, g);
        }
        g.items.push(n);
        if (!n.isRead) g.unread = true;
    }
    return [...groups.values()];
};

/** How many of each kind, and how many of those are new. */
export const groupCounts = (g: NotifGroup) => COUNTER_ORDER
    .map((type) => {
        const of = g.items.filter((n) => n.type === type);
        return { type, total: of.length, fresh: of.filter((n) => !n.isRead).length };
    })
    .filter((c) => c.total > 0);

/** The people, newest first, each once. */
export const groupPeople = (g: NotifGroup): User[] => {
    const seen = new Set<string>();
    const out: User[] = [];
    for (const n of g.items) if (!seen.has(n.user.id)) { seen.add(n.user.id); out.push(n.user); }
    return out;
};

const firstName = (u: User) => u.displayName || u.handle;
export const namesLine = (people: User[]) => {
    const names = people.slice(0, 3).map(firstName);
    if (people.length <= 1) return names[0] || '';
    if (people.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return `${names.join(', ')} and ${people.length - 3} others`;
};

const WITH_TEXT = new Set<Notification['type']>(['COMMENT', 'QUOTE', 'MENTION', 'POST']);
/** The row's last line: the newest reply / quote / mention, so it can be read without opening; otherwise who. */
export const groupSummary = (g: NotifGroup) => {
    const said = g.items.find((n) => WITH_TEXT.has(n.type) && n.text);
    if (said) return `${firstName(said.user)}: “${said.text!.replace(/\s+/g, ' ').trim()}”`;
    return namesLine(groupPeople(g));
};

export const groupTitle = (g: NotifGroup) => {
    const first = g.items[0];
    if (g.kind === 'follows') return g.items.length === 1 ? 'New follower' : 'New followers';
    if (g.kind === 'person') return `${firstName(first.user)} liked ${g.items.length} of your posts`;
    if (g.kind === 'single') {
        if (first.type === 'STARTERPACK') return `${firstName(first.user)} joined with your starter pack`;
        if (first.type === 'VERIFIED') return first.raw?.reason === 'unverified' ? `${firstName(first.user)} removed your verification` : `${firstName(first.user)} verified your account`;
        return `${firstName(first.user)}`;
    }
    const post = first.post;
    if (first.via) return post ? `Your repost of ${post.authorName}’s post` : 'Your repost';
    // Not readable: deleted, or from an account that blocks you / you block (owner 2026-12-12: it said
    // "Your post" and opened nothing).
    if (!post) {
        if (first.type === 'MENTION' || first.type === 'POST') return `${firstName(first.user)}’s post`;
        const gone = g.items.find((n) => n.postGone)?.postGone;
        const goneItem = g.items.find((n) => n.goneRoot);
        if (gone && goneItem?.goneRoot) {
            const what = gone === 'blocked' ? 'A reply from a blocked account' : goneItem.goneMine ? 'Your deleted reply' : 'A deleted reply';
            return `${what} on ${goneItem.goneRoot.isMine ? 'your post' : `${goneItem.goneRoot.authorName}’s post`}`;
        }
        return gone === 'deleted' ? 'Deleted post' : gone === 'blocked' ? 'Post from a blocked account' : 'Post unavailable';
    }
    if (!post.isMine) return `${post.authorName}’s post`;
    const text = post.text.replace(/\s+/g, ' ').trim();
    return text || (post.isReply ? 'Your reply' : 'Your post');
};

/** "3 replies · 1 quote · 2 reposts · 7 likes" */
const NOUN: Partial<Record<Notification['type'], [string, string]>> = {
    COMMENT: ['reply', 'replies'], QUOTE: ['quote', 'quotes'], MENTION: ['mention', 'mentions'], POST: ['post', 'posts'],
    REPOST: ['repost', 'reposts'], LIKE: ['like', 'likes'], FOLLOW: ['new follower', 'new followers'],
};
export const kindLabel = (type: Notification['type'], n: number) => {
    const noun = NOUN[type];
    return noun ? `${n} ${n === 1 ? noun[0] : noun[1]}` : `${n}`;
};
export const groupBreakdown = (g: NotifGroup) => KIND_ORDER
    .map((type) => [type, g.items.filter((n) => n.type === type).length] as const)
    .filter(([, n]) => n > 0)
    .map(([type, n]) => kindLabel(type, n))
    .join(' · ');

/** The drawer's time titles (owner 2026-12-11): Today, This week, This month, This year, then the year. */
export const timeBucket = (iso: string | undefined, now: Date = new Date()) => {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return '';
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (d.getTime() >= startOfDay) return 'Today';
    if (now.getTime() - d.getTime() < 7 * 86_400_000) return 'This week';
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return 'This month';
    if (d.getFullYear() === now.getFullYear()) return 'This year';
    return String(d.getFullYear());
};

/**
 * What a row says, by kind (owner 2026-12-12, round 7 `docs/design/notifications/options-7.png`), in
 * 3 lines at most:
 * - reply / quote: who (+ @handle) → "↳ Replied to / Quoted: “…”" (grey) → their words (white);
 * - mention / new post: "Mika mentioned you" → what they wrote (white, 2 lines);
 * - likes / reposts: one sentence ("Leo and Pat liked your reply", up to 2 lines) → the post (grey);
 * - follows and the rest: one sentence;
 * - a post with more than one kind: who → the counts in words "on “…”" (grey) → the newest reply.
 */
export type Seg = { t: string; b?: boolean };
export interface RowLines {
    layout: 'reply' | 'quote' | 'busy' | 'mention' | 'post' | 'likes' | 'reposts' | 'follows' | 'single' | 'person';
    head: Seg[];
    /** A sentence that may take two lines (likes, reposts, follows). */
    headWrap: boolean;
    context?: string;
    /** "↳" before the grey line (replies, quotes). */
    arrow?: boolean;
    text?: string;
    /** Grey before the white text (whose words, in a busy post). */
    textBy?: string;
    /** A person's likes on several posts: "And n more ›" (the others, in the details). */
    more?: number;
    textLines: 1 | 2;
}
const clean = (t?: string) => (t || '').replace(/\s+/g, ' ').trim();
const quoted = (t?: string) => (clean(t) ? `“${clean(t)}”` : '');
/** "Ana", "Leo and Pat", "Jules, Noor and Pat", "Ana, Ravi and 3 others". */
const namesSegs = (people: User[]): Seg[] => {
    const n = people.map(firstName);
    if (n.length <= 1) return [{ t: n[0] || '', b: true }];
    if (n.length === 2) return [{ t: n[0], b: true }, { t: ' and ' }, { t: n[1], b: true }];
    if (n.length === 3) return [{ t: n[0], b: true }, { t: ', ' }, { t: n[1], b: true }, { t: ' and ' }, { t: n[2], b: true }];
    return [{ t: n[0], b: true }, { t: ', ' }, { t: n[1], b: true }, { t: ` and ${n.length - 2} others` }];
};
const whoSegs = (people: User[]): Seg[] => people.length === 1 && people[0].handle
    ? [{ t: firstName(people[0]), b: true }, { t: ` @${people[0].handle}` }]
    : namesSegs(people);

export const rowLines = (g: NotifGroup): RowLines => {
    const first = g.items[0];
    const people = groupPeople(g);
    if (g.kind === 'follows') return { layout: 'follows', head: [...namesSegs(people), { t: ' followed you' }], headWrap: true, textLines: 1 };
    if (g.kind === 'single') {
        const rest = first.type === 'STARTERPACK' ? ' joined with your starter pack'
            : first.type === 'VERIFIED' ? (first.raw?.reason === 'unverified' ? ' removed your verification' : ' verified your account') : '';
        return { layout: 'single', head: [{ t: firstName(first.user), b: true }, { t: rest }], headWrap: true, textLines: 1 };
    }
    if (g.kind === 'person') {
        // The newest like as the sample; the others behind "And n more ›" (owner 2026-12-12).
        const p = first.post;
        return {
            layout: 'person',
            head: [{ t: firstName(first.user), b: true }, { t: ` liked ${first.via ? 'your repost' : p?.isReply ? 'your reply' : 'your post'}` }],
            headWrap: false,
            context: p ? quoted(p.text) || undefined : undefined,
            more: g.items.length - 1,
            textLines: 1,
        };
    }
    const post = first.post;
    // The post, in words: its text, else what it is; a gone one says what happened (groupTitle).
    const postText = post ? quoted(post.text) : '';
    const what = first.via ? 'your repost' : post && !post.isMine ? `${post.authorName}’s post` : post?.isReply ? 'your reply' : 'your post';
    const gone = !post ? groupTitle(g) : '';
    const kinds = new Set(g.items.map((n) => n.type));
    const said = g.items.find((n) => WITH_TEXT.has(n.type) && clean(n.text));

    if (kinds.size > 1) {
        const counts = groupCounts(g).map((c) => kindLabel(c.type, c.total)).join(' · ');
        const others = people.length - 1;
        return {
            layout: 'busy',
            head: [{ t: firstName(people[0]), b: true }, ...(others > 0 ? [{ t: ` and ${others} ${others === 1 ? 'other' : 'others'}` }] : [])],
            headWrap: false,
            context: `${counts} on ${postText || gone || what}`,
            text: said ? clean(said.text) : undefined,
            textBy: said ? `${firstName(said.user)}:` : undefined,
            textLines: 1,
        };
    }
    const type = first.type;
    if (type === 'COMMENT' || type === 'QUOTE') {
        const verb = type === 'COMMENT' ? 'Replied to' : 'Quoted';
        return {
            layout: type === 'COMMENT' ? 'reply' : 'quote',
            head: whoSegs(people),
            headWrap: false,
            arrow: true,
            context: gone ? gone : postText ? `${verb}: ${postText}` : `${verb} ${what}`,
            text: said ? clean(said.text) : undefined,
            textLines: 1,
        };
    }
    if (type === 'MENTION' || type === 'POST') {
        return { layout: type === 'MENTION' ? 'mention' : 'post', head: [...namesSegs(people), { t: type === 'MENTION' ? ' mentioned you' : ' posted' }], headWrap: false, text: said ? clean(said.text) : undefined, textLines: 2 };
    }
    // Likes / reposts.
    return {
        layout: type === 'REPOST' ? 'reposts' : 'likes',
        head: [...namesSegs(people), { t: ` ${type === 'REPOST' ? 'reposted' : 'liked'} ${gone ? 'a post' : what}` }],
        headWrap: true,
        context: postText || gone || undefined,
        textLines: 1,
    };
};
