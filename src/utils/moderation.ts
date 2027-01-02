import {
    moderatePost, moderateNotification, moderateProfile, type ModerationOpts, type ModerationCause,
    type AppBskyActorDefs, type AppBskyFeedDefs, type AppBskyNotificationListNotifications,
} from '@atproto/api';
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
export const moderateLocalPost = (post: Post, opts?: ModerationOpts, { onProfile = false } = {}): PostModeration => {
    // Without an account, neither the people who ask not to be shown then nor what they repost.
    if (post.author.accountStatus === 'signedInOnly' || post.repostedBy?.accountStatus === 'signedInOnly') return { filter: true };
    if (!opts || !post.raw?.author || !post.raw?.record) return { filter: false };
    try {
        const decision = moderatePost(post.raw, opts);
        const list = decision.ui('contentList');
        // On a profile its own posts show even if you muted the account (like Bluesky's profile page).
        const counts = (c: ModerationCause) => !(onProfile && c.type === 'muted');
        if (list.filter && list.filters.some(counts)) return { filter: true };
        const media = decision.ui('contentMedia');
        const view = decision.ui('contentView');
        const blur = [...list.blurs, ...media.blurs, ...view.blurs].find(counts);
        if (blur) return { filter: false, warning: describe(blur) };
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

/** What the account's settings say about one reply in the comments drawer. */
export interface ReplyModeration {
    /** Left out (a hidden post, a blocked account). */
    remove: boolean;
    /** Folded into one line with "Show": the reason (muted account, muted word, a label). */
    fold?: string;
    /** Its photos / video covered until tapped: the reason (adult content, graphic media...). */
    mediaWarning?: string;
}

/** Bluesky's own rules (`moderatePost`) for a reply; replies without the original data are left as they are. */
export const moderateReply = (raw: AppBskyFeedDefs.PostView | undefined, opts?: ModerationOpts): ReplyModeration => {
    if (!opts || !raw?.author || !raw?.record) return { remove: false };
    try {
        const decision = moderatePost(raw, opts);
        const list = decision.ui('contentList');
        const cause = list.filters[0] ?? list.blurs[0];
        if (cause && (cause.type === 'hidden' || cause.type === 'blocking' || cause.type === 'blocked-by' || cause.type === 'block-other')) return { remove: true };
        // Without an account: who asks not to be shown to people signed out is left out, as everywhere.
        if (cause?.type === 'label' && cause.label.val === '!no-unauthenticated') return { remove: true };
        if (list.filter || list.blur) return { remove: false, fold: cause?.type === 'muted' ? 'Reply from an account you muted' : describe(cause) };
        const media = decision.ui('contentMedia');
        if (media.blur) return { remove: false, mediaWarning: describe(media.blurs[0]) };
        return { remove: false };
    } catch {
        return { remove: false };
    }
};

/** Notifications Bluesky would leave out (muted / blocked accounts, muted words, hidden posts...). */
export const isNotificationFiltered = (raw: AppBskyNotificationListNotifications.Notification | undefined, opts?: ModerationOpts): boolean => {
    if (!opts || !raw?.author) return false;
    try { return moderateNotification(raw, opts).ui('contentList').filter; } catch { return false; }
};

/** People Bluesky would leave out of a list of accounts (blocking, a "hide" label...). */
export const isProfileFiltered = (user: { id: string; handle: string; viewer?: object; labels?: unknown[] }, opts?: ModerationOpts): boolean => {
    if (!opts || !user?.id) return false;
    try {
        return moderateProfile({ did: user.id, handle: user.handle, viewer: user.viewer, labels: user.labels ?? [] } as AppBskyActorDefs.ProfileViewBasic, opts).ui('profileList').filter;
    } catch { return false; }
};

/** A cover Bluesky would blur or leave out (an "adult" label...). */
export const isBannerCovered = (user: { id: string; handle: string; viewer?: object; labels?: unknown[] }, opts?: ModerationOpts): boolean => {
    if (!opts) return !!user.labels?.length;
    try {
        const ui = moderateProfile({ did: user.id, handle: user.handle, viewer: user.viewer, labels: user.labels ?? [] } as AppBskyActorDefs.ProfileViewBasic, opts).ui('banner');
        return ui.blur || ui.filter;
    } catch { return false; }
};
