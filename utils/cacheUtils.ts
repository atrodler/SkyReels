import { QueryClient } from '@tanstack/react-query';
import { KEY_TIMELINE, KEY_AUTHOR_FEED, KEY_LIKED_POSTS } from '../hooks/queryKeys';

/**
 * Walks all infinite-query page caches for the main post feeds and applies
 * `updater` to any post whose `uri` matches `postUri`. Uses prefix-only key
 * matching so a single call updates every mounted author feed simultaneously.
 */
export const updatePostInCache = (
    queryClient: QueryClient,
    postUri: string,
    updater: (post: any) => any
): void => {
    const prefixes = [KEY_TIMELINE, KEY_AUTHOR_FEED, KEY_LIKED_POSTS];

    prefixes.forEach(prefix => {
        queryClient.setQueriesData({ queryKey: [prefix] }, (oldData: any) => {
            if (!oldData?.pages) return oldData;
            return {
                ...oldData,
                pages: oldData.pages.map((page: any) => ({
                    ...page,
                    posts: page.posts.map((post: any) =>
                        post.uri === postUri ? updater(post) : post
                    )
                }))
            };
        });
    });
};
