import { useEffect, useMemo } from 'react';
import { useAuthorFeedQuery } from './useQueries';
import { useHiddenPostUris, useModerationOpts } from './usePreferences';
import { moderateLocalPost, withWarning } from '../utils/moderation';
import type { Post } from '../types';

/**
 * The posts of a profile's tab (Posts, Reposts, Replies, Media, Videos): one author feed, hidden and moderated
 * posts left out, the pinned post only once, and reading on by itself while a tab has few of them.
 * Moved out of components/profile/ProfileTab.tsx as it was (2026-12-19); called at the same place, so the order of
 * React's hooks is the same.
 */
export function useProfilePosts(userId: string, currentTabId: string) {
    // Posts and Reposts share one list (Bluesky's "posts_no_replies" has both), split below (owner 2026-12-13).
    const activeFilter = currentTabId === 'Posts' || currentTabId === 'Reposts' ? 'posts_no_replies' : 
                         currentTabId === 'Replies' ? 'posts_with_replies' : 
                         currentTabId === 'Media' ? 'posts_with_media' :
                         currentTabId === 'Videos' ? 'posts_with_video' : null;

    const { data: feedData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, refetch } = useAuthorFeedQuery(userId, activeFilter || 'posts_no_replies');
    const hiddenPostUris = useHiddenPostUris();
    // The account's moderation applies here too (owner 2026-12-09): left out or behind a warning,
    // as in Bluesky — except that a muted account's own profile still shows its posts.
    const moderationOpts = useModerationOpts();
    // The pinned post comes first and again in its own place: keep only the first one.
    const RQ_posts = useMemo(() => {
        const seen = new Set<string>();
        const out: Post[] = [];
        for (const p of feedData?.pages.flatMap(page => page.posts) || []) {
            if (hiddenPostUris.has(p.uri) || seen.has(p.uri)) continue;
            seen.add(p.uri);
            const moderation = moderateLocalPost(p, moderationOpts, { onProfile: true });
            if (moderation.filter) continue;
            out.push(withWarning(p, moderation.warning));
        }
        return out;
    }, [feedData, hiddenPostUris, moderationOpts]);

    const activeList = useMemo(() => {
        // Posts: only their own; Reposts: only what they reposted (owner 2026-12-13).
        if (currentTabId === 'Posts') return RQ_posts.filter(p => !p.repostedBy);
        if (currentTabId === 'Reposts') return RQ_posts.filter(p => !!p.repostedBy);
        if (currentTabId === 'Media' || currentTabId === 'Videos' || currentTabId === 'Replies') return RQ_posts;
        return [];
    }, [currentTabId, RQ_posts]);
    // Few of them among the posts loaded: read on by itself (at most 15 pages that way), as Replies does.
    useEffect(() => {
        if ((currentTabId === 'Posts' || currentTabId === 'Reposts') && activeList.length < 12 && hasNextPage && !isFetchingNextPage && !isFetching && (feedData?.pages.length ?? 0) < 15) fetchNextPage();
    }, [currentTabId, activeList.length, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage, feedData?.pages.length]);

    // Replies: only the profile's own replies (Bluesky's "posts_with_replies" also has their posts and reposts).
    const replyList = useMemo(() => currentTabId === 'Replies'
        ? RQ_posts.filter(p => !p.repostedBy && (p.replyParent || p.raw?.record?.reply))
        : [], [currentTabId, RQ_posts]);
    // Few replies among the posts loaded: read on by itself, so the tab never looks empty or short.
    useEffect(() => {
        // (at most 15 pages that way; scrolling reads on as usual)
        if (currentTabId === 'Replies' && replyList.length < 10 && hasNextPage && !isFetchingNextPage && !isFetching && (feedData?.pages.length ?? 0) < 15) fetchNextPage();
    }, [currentTabId, replyList.length, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage, feedData?.pages.length]);

    return { activeFilter, feedData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, refetch, activeList, replyList };
}
