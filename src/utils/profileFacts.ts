import type { Post } from '../types';
import { formatRelativeTime } from '../services/mappers';

/**
 * What the profile card says about someone's posts (owner 2026-12-22, docs/history/design/profile-card/options-5.png),
 * worked out from the page of posts the card already loads for the glow: no request of its own.
 */

const DAY = 86_400_000;
const NEW_ACCOUNT_DAYS = 30;
const INACTIVE_DAYS = 90;
/** Posts / week looks at the last 4 weeks (or less, when the page of posts doesn't reach that far). */
const RATE_DAYS = 28;

export interface Fact { value: string; /** Worth noticing (amber): a new account, or nobody posting for months. */ warn?: boolean }

const time = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return isNaN(t) ? undefined : t; };
const monthYear = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

/** Their own latest posts: no reposts, each once, the pinned one only when it is as recent as the others. */
export const ownRecentPosts = (posts: Post[]): Post[] => {
    const own = posts.filter((p) => !p.repostedBy);
    const rest = own.filter((p) => !p.isPinned);
    const oldest = Math.min(...rest.map((p) => time(p.createdAt) ?? Infinity));
    const seen = new Set<string>();
    return own.filter((p) => {
        if (seen.has(p.uri) || (p.isPinned && rest.length > 0 && (time(p.createdAt) ?? 0) < oldest)) return false;
        seen.add(p.uri);
        return true;
    });
};

/** The one with the most likes; undefined when none has any. */
export const topPost = (posts: Post[]): Post | undefined =>
    posts.reduce<Post | undefined>((best, p) => (p.likesCount > (best?.likesCount ?? 0) ? p : best), undefined);

/** "Apr 2023"; an account under 30 days old says its days. */
export const joinedFact = (createdAt: string | undefined, now = Date.now()): Fact | undefined => {
    const t = time(createdAt);
    if (t === undefined) return undefined;
    const days = Math.max(0, Math.floor((now - t) / DAY));
    if (days >= NEW_ACCOUNT_DAYS) return { value: monthYear(t) };
    return { value: days === 0 ? 'Today' : `${days} ${days === 1 ? 'day' : 'days'} ago`, warn: true };
};

/** "3h ago"; after 3 months without posting, the month. */
export const lastPostFact = (own: Post[], now = Date.now()): Fact | undefined => {
    const times = own.map((p) => time(p.createdAt)).filter((t): t is number => t !== undefined);
    if (!times.length) return undefined;
    const last = Math.min(now, Math.max(...times));
    if (now - last > INACTIVE_DAYS * DAY) return { value: monthYear(last), warn: true };
    return { value: formatRelativeTime(new Date(last).toISOString()) };
};

/** Posts in an average week. `more`: there are older posts than these. When the whole page is from this week the
 *  real number can only be higher: "18+". */
export const postsPerWeekFact = (own: Post[], more: boolean, now = Date.now()): Fact | undefined => {
    const times = own.map((p) => time(p.createdAt)).filter((t): t is number => t !== undefined);
    if (!times.length) return undefined;
    const reach = (now - Math.min(...times)) / DAY;
    if (more && reach < 7) return { value: `${times.length}+` };
    // All their posts are here: an account that started posting under 4 weeks ago counts from then.
    const days = Math.min(RATE_DAYS, Math.max(7, reach));
    const perWeek = times.filter((t) => now - t <= days * DAY).length / (days / 7);
    return { value: perWeek > 0 && perWeek < 1 ? '<1' : String(Math.round(perWeek)) };
};
