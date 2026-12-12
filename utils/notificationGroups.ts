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
    kind: 'post' | 'follows' | 'single';
    /** Newest first. */
    items: Notification[];
    unread: boolean;
}

/** Kinds in the order the counters and the drawer's sections show them. */
export const KIND_ORDER: Notification['type'][] = ['COMMENT', 'QUOTE', 'MENTION', 'POST', 'REPOST', 'LIKE', 'FOLLOW', 'STARTERPACK', 'VERIFIED', 'OTHER'];
/** The counters in a row: likes first (they are the most). */
export const COUNTER_ORDER: Notification['type'][] = ['LIKE', 'COMMENT', 'REPOST', 'QUOTE', 'MENTION', 'POST', 'FOLLOW'];

const POST_TYPES = new Set<Notification['type']>(['LIKE', 'REPOST', 'COMMENT', 'QUOTE', 'MENTION', 'POST']);

const keyOf = (n: Notification) => {
    if (n.type === 'FOLLOW') return 'follows';
    if (n.postUri && POST_TYPES.has(n.type)) return `${n.via ? 'via' : 'post'}:${n.postUri}`;
    return `one:${n.id}`;
};

/** Groups a list that comes newest first: groups keep that order (by their newest item). */
export const groupNotifications = (list: Notification[], filter: NotifFilter = 'all'): NotifGroup[] => {
    const types = FILTER_TYPES[filter];
    const groups = new Map<string, NotifGroup>();
    for (const n of list) {
        if (types && !types.includes(n.type)) continue;
        const key = keyOf(n);
        let g = groups.get(key);
        if (!g) {
            g = { key, kind: key === 'follows' ? 'follows' : key.startsWith('one:') ? 'single' : 'post', items: [], unread: false };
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
