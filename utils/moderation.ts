import { moderatePost, type ModerationOpts, type ModerationCause } from '@atproto/api';
import type { Post } from '../types';
import type { HomeFeedPrefs } from '../services/preferences';

/** What the account's settings say to do with one post. */
export interface PostModeration {
    /** Leave it out of lists and feeds (hidden post, muted word, "hide" label...). */
    filter: boolean;
    /** Show it behind a warning: the reason, e.g. "Graphic Media". */
    warning?: string;
}

const LABEL_TITLES: Record<string, string> = {
    porn: 'Adult Content',
    sexual: 'Sexually Suggestive',
    nudity: 'Non-sexual Nudity',
    'graphic-media': 'Graphic Media',
    gore: 'Graphic Media',
    '!warn': 'Content Warning',
};

const describe = (cause?: ModerationCause): string => {
    if (!cause) return 'Content Warning';
    if (cause.type === 'mute-word') return 'Post has a muted word';
    if (cause.type === 'hidden') return 'Hidden post';
    if (cause.type === 'muted') return 'Post by a muted account';
    if (cause.type === 'label') {
        const val = cause.label.val;
        const custom = cause.labelDef?.locales?.[0]?.name;
        return custom || LABEL_TITLES[val] || 'Content Warning';
    }
    return 'Content Warning';
};

/**
 * Applies the account's moderation settings (labels, adult content, muted
 * words, hidden posts, muted/blocked accounts) with Bluesky's own rules
 * (`moderatePost`), so the result matches the official app. Posts without
 * the original data (e.g. from an old cache) are left as they are.
 */
export const moderateLocalPost = (post: Post, opts?: ModerationOpts): PostModeration => {
    if (!opts || !post.raw?.author || !post.raw?.record) return { filter: false };
    try {
        const decision = moderatePost(post.raw, opts);
        const list = decision.ui('contentList');
        if (list.filter) return { filter: true };
        const media = decision.ui('contentMedia');
        const view = decision.ui('contentView');
        const blur = list.blurs[0] ?? media.blurs[0] ?? view.blurs[0];
        if (list.blur || media.blur || view.blur) return { filter: false, warning: describe(blur) };
        return { filter: false };
    } catch {
        return { filter: false };
    }
};

/** Same post with its warning set (or removed), only copied when it changes. */
const warnedCopies = new WeakMap<Post, Post>();
export const withWarning = (post: Post, warning?: string): Post => {
    if (post.contentWarning === warning) return post;
    // Keep the same copy across recalculations so FeedItem props stay stable.
    const cached = warnedCopies.get(post);
    if (cached && cached.contentWarning === warning) return cached;
    const copy = { ...post, contentWarning: warning };
    warnedCopies.set(post, copy);
    return copy;
};

/** The Following feed's own options (Settings → Content & Display). */
export const passesHomeFeedPrefs = (post: Post, prefs?: Partial<HomeFeedPrefs>): boolean => {
    if (!prefs) return true;
    if (prefs.hideReposts && post.repostedBy) return false;
    if (prefs.hideQuotePosts && post.quotedPost) return false;
    if (post.feedReply) {
        if (prefs.hideReplies) return false;
        if (prefs.hideRepliesByUnfollowed && !post.feedReply.parentAuthorFollowed) return false;
        if (prefs.hideRepliesByLikeCount && (post.likesCount ?? 0) < prefs.hideRepliesByLikeCount) return false;
    }
    return true;
};
