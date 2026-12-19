import { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { Post } from '../types';

/** A cached post. Some optimistic updates in useQueries also write `viewer` / `repostsCount`, which the app doesn't read. */
type CachedPost = Post & { viewer?: { like?: string; repost?: string }; repostsCount?: number };
type PostPages = InfiniteData<{ posts: CachedPost[] }>;
import { KEY_TIMELINE, KEY_AUTHOR_FEED, KEY_LIKED_POSTS } from '../hooks/queryKeys';

/**
 * Walks all infinite-query page caches for the main post feeds and applies
 * `updater` to any post whose `uri` matches `postUri`. Uses prefix-only key
 * matching so a single call updates every mounted author feed simultaneously.
 */
export const updatePostInCache = (
    queryClient: QueryClient,
    postUri: string,
    updater: (post: CachedPost) => CachedPost
): void => {
    const prefixes = [KEY_TIMELINE, KEY_AUTHOR_FEED, KEY_LIKED_POSTS];

    prefixes.forEach(prefix => {
        queryClient.setQueriesData({ queryKey: [prefix] }, (oldData: PostPages | undefined) => {
            if (!oldData?.pages) return oldData;
            return {
                ...oldData,
                pages: oldData.pages.map((page) => ({
                    ...page,
                    posts: page.posts.map((post) =>
                        post.uri === postUri ? updater(post) : post
                    )
                }))
            };
        });
    });
};
