import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PROFILE_STALE_MS, SAVED_FEEDS_STALE_MS, CHAT_POLL_INTERVAL_MS } from '../config';
import {
    getTimeline,
    getAuthorFeed,
    getProfile,
    searchUsers,
    searchPosts,
    searchFeeds,
    getPostComments,
    getSavedFeeds,
    getLikedPosts,
    getNotifications,
    getConversations,
    getChatMessages,
    getFollowers,
    getFollowing,
    followUser,
    unfollowUser,
    countUnreadNotifications,
    likePost,
    unlikePost,
    repostPost,
    deleteRepost,
    toggleSaveFeed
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
};

// -- TIMELINE & FEEDS --

export const useTimelineQuery = (feedUri?: string, enabled: boolean = true, refetchOnMount: boolean = true) => {
    return useInfiniteQuery({
        queryKey: queryKeys.timeline(feedUri),
        queryFn: ({ pageParam }) => getTimeline(pageParam as string | undefined, feedUri),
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
        queryFn: ({ pageParam }) => getAuthorFeed(actor, filter, pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!actor,
    });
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

export const useFollowersQuery = (actor: string) => {
    return useInfiniteQuery({
        queryKey: queryKeys.followers(actor),
        queryFn: ({ pageParam }) => getFollowers(actor, 50, pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!actor,
    });
};

export const useFollowingQuery = (actor: string) => {
    return useInfiniteQuery({
        queryKey: queryKeys.following(actor),
        queryFn: ({ pageParam }) => getFollowing(actor, 50, pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!actor,
    });
};

// -- SEARCH --

export const useSearchUsersQuery = (term: string) => {
    return useInfiniteQuery({
        queryKey: queryKeys.searchUsers(term),
        queryFn: ({ pageParam }) => searchUsers(term, 20, pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!term,
    });
};

export const useSearchPostsQuery = (term: string) => {
    return useInfiniteQuery({
        queryKey: queryKeys.searchPosts(term),
        queryFn: ({ pageParam }) => searchPosts(term, 20, pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!term,
    });
};

export const useSearchFeedsQuery = (term: string) => {
    return useInfiniteQuery({
        queryKey: queryKeys.searchFeeds(term),
        queryFn: ({ pageParam }) => searchFeeds(term, 20, pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
        enabled: !!term,
    });
};

// -- POSTS & INTERACTIONS --

export const usePostCommentsQuery = (uri: string) => {
    return useQuery({
        queryKey: queryKeys.postComments(uri),
        queryFn: () => getPostComments(uri),
        enabled: !!uri,
    });
};

export const useLikedPostsQuery = () => {
    return useInfiniteQuery({
        queryKey: queryKeys.likedPosts(),
        queryFn: ({ pageParam }) => getLikedPosts(pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
    });
};

export const useNotificationsQuery = () => {
    return useInfiniteQuery({
        queryKey: queryKeys.notifications(),
        queryFn: ({ pageParam }) => getNotifications(),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => (lastPage as any).cursor || undefined,
    });
};

// -- CHAT --

export const useConversationsQuery = () => {
    return useInfiniteQuery({
        queryKey: queryKeys.conversations(),
        queryFn: ({ pageParam }) => getConversations(pageParam as string | undefined),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.cursor || undefined,
    });
};

/** Unread messages (no requests, no muted chats): the dock's red dot and the menu's badge. Asked again every minute while the app is on screen and when it comes back. */
export const useUnreadChatsQuery = (enabled: boolean, withDemo: boolean) => useQuery({
    queryKey: [...queryKeys.unreadChats(), withDemo],
    queryFn: () => countUnreadChats(withDemo),
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
});

/** Notifications I haven't seen: the bell's red dot (only when there really are some). Asked every minute and when the app comes back. */
export const useUnreadNotificationsQuery = (enabled: boolean) => useQuery({
    queryKey: queryKeys.unreadNotifications(),
    queryFn: countUnreadNotifications,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
});

export const useChatMessagesQuery = (convoId: string) => {
    return useQuery({
        queryKey: queryKeys.chatMessages(convoId),
        queryFn: () => getChatMessages(convoId),
        enabled: !!convoId,
        refetchInterval: CHAT_POLL_INTERVAL_MS,
    });
};

// -- MUTATIONS --

export const useFollowMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (did: string) => followUser(did),
        onMutate: async (did) => {
            await queryClient.cancelQueries({ queryKey: queryKeys.profile(did) });
            const previousProfile = queryClient.getQueryData(queryKeys.profile(did));
            
            queryClient.setQueryData(queryKeys.profile(did), (old: any) => {
                if (!old) return old;
                return { ...old, viewer: { ...old.viewer, following: 'optimistic-uri' } };
            });

            return { previousProfile };
        },
        onError: (err, did, context) => {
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
        onError: (err, { uri }, context) => {
            // Rollback on failure. A robust implementation would snapshot EVERY query, 
            // but for simplicity we'll just invalidate to force a refetch if it fails.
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

export const useToggleSaveFeedMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (feedUri: string) => toggleSaveFeed(feedUri),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.savedFeeds() });
        }
    });
};
