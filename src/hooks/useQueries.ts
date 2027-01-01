import { useCallback } from 'react';
import type { Post, User } from '../types';
import type { RawPost, RawPostRecord } from '../services/mappers';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSuggestedPeople, getSuggestedStarterPacks, FIRST_SUGGESTIONS } from '../services/peopleSuggestions';
import { PROFILE_STALE_MS, SAVED_FEEDS_STALE_MS } from '../config';
import {
    getTimeline,
    getAuthorFeed,
    getProfile,
    getSavedFeeds,
    followUser,
    unfollowUser,
    countUnreadNotifications,
    likePost,
    unlikePost,
    repostPost,
    deleteRepost,
    getSelfThread,
    getPostSocial, getLikedByFollows,
    searchTopUsers, searchTopFeeds,
} from '../services/atp';
import { KEY_TIMELINE, KEY_AUTHOR_FEED, KEY_LIKED_POSTS } from './queryKeys';
import { updatePostInCache } from '../utils/cacheUtils';
import { countUnreadChats } from '../services/chat';

// Using constants for query keys to ensure consistency
export const queryKeys = {
    timeline: (feedUri?: string) => [KEY_TIMELINE, feedUri || 'following'] as const,
    authorFeed: (did: string, filter?: string) => [KEY_AUTHOR_FEED, did, filter] as const,
    profile: (handleOrDid: string) => ['profile', handleOrDid] as const,
    searchUsers: (term: string) => ['searchUsers', term] as const,
    searchPosts: (term: string) => ['searchPosts', term] as const,
    topUsers: (term: string) => ['searchTopUsers', term] as const,
    topFeeds: (term: string) => ['searchTopFeeds', term] as const,
    searchFeeds: (term: string) => ['searchFeeds', term] as const,
    postComments: (uri: string) => ['postComments', uri] as const,
    savedFeeds: () => ['savedFeeds'] as const,
    likedPosts: () => [KEY_LIKED_POSTS] as const,
    notifications: () => ['notifications'] as const,
    conversations: () => ['conversations'] as const,
    unreadChats: () => ['unreadChats'] as const,
    unreadNotifications: () => ['unreadNotifications'] as const,
    chatMessages: (convoId: string) => ['chatMessages', convoId] as const,
    followers: (actor: string) => ['followers', actor] as const,
    following: (actor: string) => ['following', actor] as const,
    suggestedPeople: () => ['suggestedPeoplePages'] as const,
    suggestedStarterPacks: () => ['suggestedStarterPackPages'] as const,
    selfThread: (uri: string) => ['selfThread', uri] as const,
    postSocial: (uri: string) => ['postSocial', uri] as const,
    likedByFollows: (uri: string) => ['likedByFollows', uri] as const,
    identity: (did: string, part: 'log' | 'handle' | 'server' | 'verification', of?: string) => ['identity', did, part, of] as const,
};

// -- TIMELINE & FEEDS --

export const useTimelineQuery = (feedUri?: string, enabled: boolean = true, refetchOnMount: boolean = true) => {
    return useInfiniteQuery({
        queryKey: queryKeys.timeline(feedUri),
        queryFn: ({ pageParam }) => getTimeline(pageParam, feedUri),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled,
        // 30s stale time: fresh enough to show new posts after a short break,
        // long enough to survive a feed switch and back without discarding data.
        staleTime: 30_000,
        refetchOnMount,
    });
};

export const useAuthorFeedQuery = (actor: string, filter: string = 'posts_no_replies') => {
    return useInfiniteQuery({
        queryKey: queryKeys.authorFeed(actor, filter),
        queryFn: ({ pageParam }) => getAuthorFeed(actor, filter, pageParam),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!actor,
    });
};

/** At most this many people's posts read ahead and not opened are kept, for this long. */
const POSTS_AHEAD_MAX = 8;
const POSTS_AHEAD_MS = 5 * 60_000;

/**
 * Reads the first page of someone's posts before their profile card needs it (owner 2026-12-22: the card's bottom box
 * and its glow come from them), into the same query, so nothing is asked twice. Read ahead it is `meta.ahead`: never
 * saved on the device (index.tsx) and soon forgotten, unless the card or the profile opens and uses it.
 */
export const useReadPostsAhead = () => {
    const queryClient = useQueryClient();
    return useCallback((did: string | undefined) => {
        if (!did?.startsWith('did:')) return;
        const queryKey = queryKeys.authorFeed(did, 'posts_no_replies');
        const cache = queryClient.getQueryCache();
        // Already there (opened before, even if old): the card shows it at once and renews it itself.
        if (cache.find({ queryKey })?.state.data) return;
        queryClient.prefetchInfiniteQuery({
            queryKey,
            queryFn: () => getAuthorFeed(did, 'posts_no_replies'),
            initialPageParam: undefined as string | undefined,
            getNextPageParam: (lastPage: { cursor?: string }) => lastPage.cursor || undefined,
            gcTime: POSTS_AHEAD_MS,
            meta: { ahead: true },
        }).then(() => {
            cache.findAll({ queryKey: [KEY_AUTHOR_FEED], type: 'inactive', predicate: (q) => !!q.meta?.ahead })
                .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
                .slice(POSTS_AHEAD_MAX)
                .forEach((q) => cache.remove(q));
        });
    }, [queryClient]);
};

export const useSavedFeedsQuery = (isAuthenticated: boolean = true) => {
    return useQuery({
        queryKey: queryKeys.savedFeeds(),
        queryFn: () => getSavedFeeds(),
        staleTime: SAVED_FEEDS_STALE_MS,
        refetchOnMount: true,
        enabled: isAuthenticated,
        // Without its feeds the app looks broken: keep trying (1 s, 2 s, 4 s...).
        retry: 5,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 15_000),
    });
};

// -- PROFILES & USERS --

export const useProfileQuery = (handleOrDid: string) => {
    return useQuery({
        queryKey: queryKeys.profile(handleOrDid),
        queryFn: () => getProfile(handleOrDid),
        enabled: !!handleOrDid,
        staleTime: PROFILE_STALE_MS,
    });
};

// -- SEARCH --

// -- POSTS & INTERACTIONS --

// -- CHAT --

/** Unread messages (no requests, no muted chats): the dock's red dot and the menu's badge. Asked again every minute while the app is on screen and when it comes back. */
export const useUnreadChatsQuery = (enabled: boolean, inBackground = false) => useQuery({
    queryKey: queryKeys.unreadChats(),
    queryFn: countUnreadChats,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: inBackground,
    refetchOnWindowFocus: true,
});

/** Notifications I haven't seen: the bell's red dot (only when there really are some). Asked every minute and when the app comes back. */
export const useUnreadNotificationsQuery = (enabled: boolean, inBackground = false) => useQuery({
    queryKey: queryKeys.unreadNotifications(),
    queryFn: countUnreadNotifications,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: inBackground,
    refetchOnWindowFocus: true,
});

// -- MUTATIONS --

export const useFollowMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (did: string) => followUser(did),
        onMutate: async (did) => {
            await queryClient.cancelQueries({ queryKey: queryKeys.profile(did) });
            const previousProfile = queryClient.getQueryData(queryKeys.profile(did));
            
            queryClient.setQueryData(queryKeys.profile(did), (old: User | undefined) => {
                if (!old) return old;
                return { ...old, viewer: { ...old.viewer, following: 'optimistic-uri' } };
            });

            return { previousProfile };
        },
        onError: (_err, did, context) => {
            if (context?.previousProfile) {
                queryClient.setQueryData(queryKeys.profile(did), context.previousProfile);
            }
        },
        onSettled: (_, __, did) => {
            queryClient.invalidateQueries({ queryKey: queryKeys.profile(did) });
        }
    });
};

export const useUnfollowMutation = () => {
    return useMutation({
        mutationFn: (followUri: string) => unfollowUser(followUri),
    });
};

export const useLikeMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ uri, cid }: { uri: string, cid: string }) => likePost(uri, cid),
        onMutate: async ({ uri }) => {
            // Cancel any outgoing refetches so they don't overwrite our optimistic update
            await queryClient.cancelQueries({ queryKey: [KEY_TIMELINE] });
            await queryClient.cancelQueries({ queryKey: [KEY_AUTHOR_FEED] });

            // Snapshot the previous value
            const previousTimeline = queryClient.getQueryData(queryKeys.timeline());

            // Optimistically update
            updatePostInCache(queryClient, uri, (post) => ({
                ...post,
                viewer: { ...post.viewer, like: 'optimistic-uri' },
                likesCount: (post.likesCount || 0) + 1
            }));

            return { previousTimeline };
        },
        onError: () => {
            // Every list may hold this post: they are asked again instead of undoing the like in each one.
            queryClient.invalidateQueries({ queryKey: [KEY_TIMELINE] });
            queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED] });
        }
    });
};

export const useUnlikeMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ likeUri }: { postUri: string, likeUri: string }) => unlikePost(likeUri),
        onMutate: async ({ postUri }) => {
            await queryClient.cancelQueries({ queryKey: [KEY_TIMELINE] });
            await queryClient.cancelQueries({ queryKey: [KEY_AUTHOR_FEED] });

            updatePostInCache(queryClient, postUri, (post) => ({
                ...post,
                viewer: { ...post.viewer, like: undefined },
                likesCount: Math.max((post.likesCount || 1) - 1, 0)
            }));
        },
        onError: () => {
            queryClient.invalidateQueries({ queryKey: [KEY_TIMELINE] });
            queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED] });
        }
    });
};

export const useRepostMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ uri, cid }: { uri: string, cid: string }) => repostPost(uri, cid),
        onMutate: async ({ uri }) => {
            await queryClient.cancelQueries({ queryKey: [KEY_TIMELINE] });
            await queryClient.cancelQueries({ queryKey: [KEY_AUTHOR_FEED] });

            updatePostInCache(queryClient, uri, (post) => ({
                ...post,
                viewer: { ...post.viewer, repost: 'optimistic-uri' },
                repostsCount: (post.repostsCount || 0) + 1
            }));
        },
        onError: () => {
             queryClient.invalidateQueries({ queryKey: [KEY_TIMELINE] });
             queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED] });
        }
    });
};

export const useDeleteRepostMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ repostUri }: { postUri: string, repostUri: string }) => deleteRepost(repostUri),
        onMutate: async ({ postUri }) => {
            await queryClient.cancelQueries({ queryKey: [KEY_TIMELINE] });
            await queryClient.cancelQueries({ queryKey: [KEY_AUTHOR_FEED] });

            updatePostInCache(queryClient, postUri, (post) => ({
                ...post,
                viewer: { ...post.viewer, repost: undefined },
                repostsCount: Math.max((post.repostsCount || 1) - 1, 0)
            }));
        },
        onError: () => {
            queryClient.invalidateQueries({ queryKey: [KEY_TIMELINE] });
            queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED] });
        }
    });
};

// -- EXPLORE · PEOPLE --

/** The search's Users by followers and Feeds by likes; asked only when that order is chosen. */
export const useTopUsersQuery = (term: string, enabled: boolean) => useQuery({ queryKey: queryKeys.topUsers(term), queryFn: () => searchTopUsers(term), enabled });
export const useTopFeedsQuery = (term: string, enabled: boolean) => useQuery({ queryKey: queryKeys.topFeeds(term), queryFn: () => searchTopFeeds(term), enabled });

/** Accounts and starter packs Bluesky suggests (Explore's People section). Asked only while it is on screen. */
export const useSuggestedPeopleQuery = (enabled: boolean) => useInfiniteQuery({
    queryKey: queryKeys.suggestedPeople(),
    queryFn: ({ pageParam }) => getSuggestedPeople(pageParam),
    initialPageParam: FIRST_SUGGESTIONS,
    getNextPageParam: (last) => last.next,
    enabled,
    // With more pages loaded, only a pull to refresh asks again: all of them would, and what is being read would move.
    staleTime: (query) => ((query.state.data?.pages.length ?? 0) > 1 ? Infinity : 10 * 60_000),
});

export const useSuggestedStarterPacksQuery = (enabled: boolean) => useInfiniteQuery({
    queryKey: queryKeys.suggestedStarterPacks(),
    queryFn: ({ pageParam }) => getSuggestedStarterPacks(pageParam),
    initialPageParam: FIRST_SUGGESTIONS,
    getNextPageParam: (last) => last.next,
    enabled,
    // With more pages loaded, only a pull to refresh asks again: all of them would, and what is being read would move.
    staleTime: (query) => ((query.state.data?.pages.length ?? 0) > 1 ? Infinity : 10 * 60_000),
});

// -- THREADS AS A CAROUSEL --

/** The thread its author wrote as several posts, when `post` is part of one (services/atp.ts `getSelfThread`).
 *  Asked only for the post on screen, and only when it could be: it has replies, or it answers another post. */
export const useSelfThreadQuery = (post: Post | null | undefined, enabled: boolean) => {
    const raw = post?.raw as RawPost | undefined;
    const could = !!post?.uri && ((post.commentsCount ?? 0) > 0 || !!(raw?.record as RawPostRecord | undefined)?.reply);
    return useQuery({
        queryKey: queryKeys.selfThread(post?.uri ?? ''),
        queryFn: () => getSelfThread(post!.uri),
        enabled: enabled && could,
        staleTime: 5 * 60_000,
        retry: false,
    });
};

// -- THE SOCIAL PILL UNDER A POST --

/** Who of my follows liked the post / follow its author, or the author's followers (`getPostSocial`). Only for the
 *  post on screen. */
export const usePostSocialQuery = (post: Post | null | undefined, enabled: boolean) => useQuery({
    queryKey: queryKeys.postSocial(post?.uri ?? ''),
    queryFn: () => getPostSocial(post!),
    enabled: enabled && !!post?.uri && !!post.author?.id,
    staleTime: 5 * 60_000,
    retry: false,
});

/** The people I follow among a post's first 100 likes (the profile card's "Post liked by"): one request. */
export const useLikedByFollowsQuery = (uri: string | undefined, enabled: boolean) => useQuery({
    queryKey: queryKeys.likedByFollows(uri ?? ''),
    queryFn: () => getLikedByFollows(uri!, 1),
    enabled: enabled && !!uri,
    staleTime: 5 * 60_000,
    retry: false,
});
