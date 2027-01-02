import { useCallback } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Post, User } from '../types';
import { deleteRepost, followUser, likePost, repostPost, unfollowUser, unlikePost } from '../services/atp';
import { notify } from '../services/notices';
import { settle, type Mark } from '../utils/settle';
import { updatePostInCache } from '../utils/cacheUtils';
import { KEY_AUTHOR_FEED, KEY_TIMELINE } from './queryKeys';
import { queryKeys } from './useQueries';

/**
 * Likes, reposts and follows, the same way everywhere (docs/specs/feed.md, *Likes, reposts and follows*): shown at once in every list
 * that holds the post or the person, and put back as it was, with a notice, if Bluesky doesn't take it. They answer how it stays.
 */
const withLike = <P extends Post>(p: P, { on, uri }: Mark): P => ({ ...p, isLiked: on, likeUri: uri, likesCount: Math.max(0, (p.likesCount || 0) + +on - +!!p.isLiked) });
const withRepost = <P extends Post>(p: P, { on, uri }: Mark): P => ({ ...p, isReposted: on, repostUri: uri, sharesCount: Math.max(0, (p.sharesCount || 0) + +on - +!!p.isReposted) });

interface Of { uri: string; cid: string }
const isPost = (p: Of): p is Post => 'sharesCount' in p;

const markPost = async (queryClient: QueryClient, post: Of, was: Mark, on: boolean, kind: 'like' | 'repost', send: () => ReturnType<typeof settle>) => {
    // Lists on their way would put back what they were asked before.
    void queryClient.cancelQueries({ queryKey: [KEY_TIMELINE] });
    void queryClient.cancelQueries({ queryKey: [KEY_AUTHOR_FEED] });
    const show = (mark: Mark) => {
        const mix = kind === 'like' ? withLike : withRepost;
        updatePostInCache(queryClient, post.uri, (p) => mix(p, mark));
        // And this very one, for the lists that aren't in the cache (a search, Explore).
        if (isPost(post) && !Object.isFrozen(post)) Object.assign(post, mix(post, mark));
    };
    show({ on, uri: on ? was.uri : undefined });
    const now = await send();
    show(now);
    return now;
};

export const useToggleLike = () => {
    const queryClient = useQueryClient();
    return useCallback(async (post: Of, was: Mark, on: boolean): Promise<Mark> => {
        const now = await markPost(queryClient, post, was, on, 'like', () => settle(`like:${post.uri}`, was, on, () => likePost(post.uri, post.cid), unlikePost));
        if (now.failed) notify(now.on ? "Couldn't remove the like" : "Couldn't like it", 'CircleAlert');
        return now;
    }, [queryClient]);
};

export const useToggleRepost = () => {
    const queryClient = useQueryClient();
    return useCallback(async (post: Of, was: Mark, on: boolean): Promise<Mark> => {
        const now = await markPost(queryClient, post, was, on, 'repost', () => settle(`repost:${post.uri}`, was, on, () => repostPost(post.uri, post.cid), deleteRepost));
        if (now.failed) notify(now.on ? "Couldn't undo the repost" : "Couldn't repost it", 'CircleAlert');
        return now;
    }, [queryClient]);
};

export const useToggleFollow = () => {
    const queryClient = useQueryClient();
    return useCallback(async (did: string, was: Mark, on: boolean): Promise<Mark> => {
        const queryKey = queryKeys.profile(did);
        void queryClient.cancelQueries({ queryKey });
        const show = (following?: string) => queryClient.setQueryData(queryKey, (old: User | undefined) => old && { ...old, viewer: { ...old.viewer, following } });
        show(on ? was.uri ?? 'pending' : undefined);
        const now = await settle(`follow:${did}`, was, on, () => followUser(did), unfollowUser);
        show(now.uri);
        void queryClient.invalidateQueries({ queryKey });
        if (now.failed) notify(now.on ? "Couldn't unfollow" : "Couldn't follow", 'CircleAlert');
        return now;
    }, [queryClient]);
};
