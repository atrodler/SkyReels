import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import { Feed, Post } from '../types';

/** A feed's pages as the query keeps them. */
type TimelineData = InfiniteData<{ posts: Post[]; cursor?: string }>;
import { requireAccount } from '../services/signIn';
import { getSavedFeeds, isSignedOut, toggleSaveFeed, togglePinFeed, saveFeedLayout } from '../services/atp';
import { notify } from '../services/notices';
import { sortFollowingPage } from '../utils/followingSort';
import { flushFeedFeedback, rememberFeedOrigin, sendFeedInteraction } from '../services/feedFeedback';
import { useTimelineQuery, useSavedFeedsQuery, queryKeys } from './useQueries';
import { usePreferencesQuery, useModerationOpts, useHiddenPostUris } from './usePreferences';
import { useSessionHides } from '../utils/sessionHides';
import { moderateLocalPost, withWarning, passesHomeFeedPrefs } from '../utils/moderation';
import { readResumeState, writeResumeState } from '../utils/resumeState';
import { hideSplash } from '../services/capacitor';
import { INFINITE_SCROLL_ROOT_MARGIN } from '../config';
import { useGestures } from './useGestures';
import { useSwipePager } from './useSwipePager';
import { useImagePreload } from './useImagePreload';

/** Pages in a row with nothing to show that are gone through before giving up. */
const MAX_EMPTY_PAGES = 8;

export type HomeFeedType = 'FOLLOWING' | 'FOR_YOU';

/**
 * The Home page's feed: which feed plays (Following or a custom feed), its posts (filtered by
 * hidden posts, moderation, "hide text-only" and the Following options), loading more, refreshing,
 * the post on screen, going back to it after a reload in the background, and the saved feeds list.
 * Moved out of App.tsx as it was (no change in behaviour).
 */
export function useHomeFeed({ isAuthenticated, isAuthChecking, hideTextOnly }: {
    isAuthenticated: boolean;
    isAuthChecking: boolean;
    hideTextOnly: boolean;
}) {
    const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(new Set());
    // Where the user was before the phone reloaded the page in the background (this tab only).
    const [resume] = useState(readResumeState);
    // True until the feed is back on the post the user was looking at.
    const [isResuming, setIsResuming] = useState(() => !!resume?.postId);
    const [activeFeedType, setActiveFeedType] = useState<HomeFeedType>(resume?.feedType ?? 'FOR_YOU');
    /** The Stories tab of the pill ("Coming soon", owner 2026-12-30); the feed waits behind it as it was. */
    const [isStoriesOpen, setIsStoriesOpen] = useState(false);
    const [activeFeedUri, setActiveFeedUri] = useState<string | null>(resume?.feedUri ?? null);
    const [selectedFeedTitle, setSelectedFeedTitle] = useState(resume?.feedTitle ?? 'For You');
    const [activeFeedItemIndex, setActiveFeedItemIndex] = useState(0);
    const [feeds, setFeeds] = useState<Feed[]>([]);
    const [followingSort, setFollowingSort] = useState<'RELEVANCE' | 'TIME'>('TIME');
    const feedContainerRef = useRef<HTMLDivElement>(null);
    const infiniteSentinelRef = useRef<HTMLDivElement>(null);

    // Remembers the last custom (FOR_YOU) feed URI across tab switches so the
    // central tab can restore it when coming back from Following.
    const lastForYouUriRef = useRef<string | null>(resume?.feedType === 'FOR_YOU' ? resume.feedUri : null);

    // Stable key for the active feed — used as cache key and position map key.
    // FOLLOWING always uses the string 'following'; FOR_YOU uses the AT URI.
    const activeFeedKey = activeFeedType === 'FOLLOWING' ? 'following' : (activeFeedUri || 'for-you');

    // The query argument: FOLLOWING → undefined (agent.getTimeline), FOR_YOU → AT URI.
    // When FOR_YOU but no URI yet (app just loaded), also use undefined so we don't
    // accidentally hit the same cache as Following — handled by enabled flag below.
    const timelineQueryUri = activeFeedType === 'FOLLOWING' ? undefined : (activeFeedUri || undefined);
    const { data: timelineData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, isPaused: isOffline, isError, error, refetch } = useTimelineQuery(
        timelineQueryUri,
        // Disable the query when FOR_YOU but no URI is known yet — wait until
        // savedFeeds loads and sets the initial feed URI.
        activeFeedType !== 'FOR_YOU' || !!activeFeedUri,
        // Coming back after a reload: show the saved posts, not a new batch without our post.
        !isResuming
    );

    // Account settings stored on Bluesky: moderation (labels, muted words,
    // hidden posts, muted/blocked accounts) and the Following feed's options.
    const moderationOpts = useModerationOpts(isAuthenticated);
    const { data: accountPrefs } = usePreferencesQuery(isAuthenticated);
    const homeFeedPrefs = accountPrefs?.feedViewPrefs?.home;
    const hiddenPostUris = useHiddenPostUris();
    const isSessionHidden = useSessionHides();

    const currentFeedPosts = useMemo(() => {
        if (!timelineData) return [];
        const isFollowing = activeFeedType === 'FOLLOWING';
        // Following: each page in the chosen order (utils/followingSort.ts).
        const allPosts = timelineData.pages.flatMap(page => isFollowing ? sortFollowingPage(page.posts, followingSort) : page.posts);
        const uniquePosts: Post[] = [];
        const existingUris = new Set();
        for (const post of allPosts) {
            if (!existingUris.has(post.uri) && !hiddenPostIds.has(post.id) && !hiddenPostUris.has(post.uri) && !isSessionHidden(post)) {
                // Filter: Hide text-only posts if enabled.
                // Quote posts (quotedPost present) are never text-only — they
                // always render a visual card, even if neither post has media.
                if (hideTextOnly && !post.imageUrl && !post.videoUrl && !post.quotedPost) {
                    continue;
                }
                if (isFollowing && !passesHomeFeedPrefs(post, homeFeedPrefs)) continue;
                const moderation = moderateLocalPost(post, moderationOpts);
                if (moderation.filter) continue;
                existingUris.add(post.uri);
                uniquePosts.push(withWarning(post, moderation.warning));
            }
        }
        return uniquePosts;
    }, [timelineData, hiddenPostIds, hiddenPostUris, isSessionHidden, activeFeedType, followingSort, hideTextOnly, moderationOpts, homeFeedPrefs]);
    const isLoadingFeed = isFetching && currentFeedPosts.length === 0;
    const isFetchingMore = isFetchingNextPage && currentFeedPosts.length > 0;
    // The feed answered and there is really nothing (owner 2027-01-01: "This feed is empty", as in Bluesky's app). Never while
    // it loads, after a failure, with no connection or before the account is ready; nor while there are pages left to look in.
    const pagesRead = timelineData?.pages.length ?? 0;
    const isDone = isAuthenticated && pagesRead > 0 && !isFetching && !isOffline && !isError && (!hasNextPage || pagesRead >= MAX_EMPTY_PAGES);
    /** 'feed': it sent no posts. 'mine': it did, and my own settings hide them all. */
    const emptyBecause = !isDone || currentFeedPosts.length > 0 ? null : timelineData!.pages.some((p) => p.posts.length > 0) ? 'mine' : 'feed';
    /** A feed made for each person ("Mutuals"): without an account it refuses. */
    const isPersonalFeed = isSignedOut() && (error as { status?: number } | null)?.status === 401;
    const feedError = isError ? "Failed to load feed. Tap here to retry." : null;

    const { data: savedFeedsData } = useSavedFeedsQuery(isAuthenticated);
    useEffect(() => {
        if (savedFeedsData) {
            setFeeds([...savedFeedsData]);
            // On first load, if the central tab has no feed URI yet, pick the first
            // pinned custom feed so the central tab doesn't silently show Following content.
            if (!lastForYouUriRef.current) {
                const firstPinned = savedFeedsData.find((f) => f.viewerState?.isPinned) ?? savedFeedsData[0];
                if (firstPinned) {
                    lastForYouUriRef.current = firstPinned.uri;
                    if (activeFeedType === 'FOR_YOU') {
                        setActiveFeedUri(firstPinned.uri);
                        setSelectedFeedTitle(firstPinned.name);
                    }
                }
            }
        }
    }, [savedFeedsData, activeFeedType]);

    // ── Capacitor: hide the splash once there is something to see: the login page, the feed's first posts, or that it has
    // none / failed. (Only the posts did until 2026-12-28: a new install, with no account, stayed black forever.)
    const hasSomethingToShow = !isAuthChecking && (!isAuthenticated || !isLoadingFeed);
    useEffect(() => {
        if (hasSomethingToShow) hideSplash();
    }, [hasSomethingToShow]);

    // Refresh = a fresh first page, like Bluesky's app: the pages already loaded are dropped
    // first, so the feed is asked for what is new now (not the same pages again, one by one,
    // with their old cursors). The feed already knows what was seen (feedFeedback.ts).
    const queryClient = useQueryClient();
    const initializeRealData = useCallback(async () => {
        if (!isAuthenticated) return;
        // Without an account there is no Following to ask for while the feeds are still coming (or couldn't come).
        if (!timelineQueryUri && isSignedOut()) { await queryClient.refetchQueries({ queryKey: queryKeys.savedFeeds() }); return; }
        await flushFeedFeedback();
        queryClient.setQueryData(queryKeys.timeline(timelineQueryUri), (old: TimelineData | undefined) =>
            (old?.pages?.length ?? 0) > 1 ? { pages: old!.pages.slice(0, 1), pageParams: old!.pageParams.slice(0, 1) } : old);
        const hadPosts = !!queryClient.getQueryData<TimelineData>(queryKeys.timeline(timelineQueryUri))?.pages?.[0]?.posts?.length;
        const result = await refetch();
        // A failed refresh keeps the old posts on screen: say so, with Bluesky's reason (owner 2026-12-15:
        // "Video" showed the same first video and didn't refresh, with nothing saying why). With no posts,
        // the feed's own error screen says it.
        if (result.isError && hadPosts) {
            const reason = result.error?.message;
            notify(reason ? `Couldn't refresh this feed: ${reason}` : "Couldn't refresh this feed", 'CircleAlert');
        }
    }, [isAuthenticated, refetch, queryClient, timelineQueryUri]);

    // Keep refs so the IntersectionObserver callback always reads the latest
    // values without needing to re-create the observer on every fetch state change.
    const hasNextPageRef = useRef(hasNextPage);
    const isFetchingNextPageRef = useRef(isFetchingNextPage);
    const fetchNextPageRef = useRef(fetchNextPage);
    useEffect(() => { hasNextPageRef.current = hasNextPage; }, [hasNextPage]);
    useEffect(() => { isFetchingNextPageRef.current = isFetchingNextPage; }, [isFetchingNextPage]);
    useEffect(() => { fetchNextPageRef.current = fetchNextPage; }, [fetchNextPage]);

    // Infinite scroll sentinel — observer is only recreated when the DOM nodes change,
    // not on every fetch state update (which was causing the observer to miss trigger windows).
    useEffect(() => {
        const sentinel = infiniteSentinelRef.current;
        if (!sentinel || !feedContainerRef.current) return;

        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && hasNextPageRef.current && !isFetchingNextPageRef.current) {
                fetchNextPageRef.current();
            }
        }, {
            root: feedContainerRef.current,
            rootMargin: INFINITE_SCROLL_ROOT_MARGIN,
        });

        observer.observe(sentinel);
        return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [infiniteSentinelRef.current, feedContainerRef.current]);

    useEffect(() => {
        initializeRealData();
    }, [initializeRealData]);

    // Proactive fetch: when hideTextOnly filters aggressively, a single API page
    // may yield very few visible posts. Fetch the next page automatically when
    // the user is within 5 posts of the end of the *filtered* list.
    useEffect(() => {
        const nearEnd = currentFeedPosts.length > 0 && activeFeedItemIndex >= currentFeedPosts.length - 5;
        if (nearEnd && hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
        }
    }, [activeFeedItemIndex, currentFeedPosts.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

    // Nothing of what has come can be shown (a page of text-only posts, hidden by default): the next one is asked for, a few
    // times. Following stayed black (owner 2026-12-31).
    useEffect(() => {
        if (pagesRead > 0 && pagesRead < MAX_EMPTY_PAGES && currentFeedPosts.length === 0 && hasNextPage && !isFetching && !isError) fetchNextPage();
    }, [pagesRead, currentFeedPosts.length, hasNextPage, isFetching, isError, fetchNextPage]);

    // After a reload in the background: go back to the post the user was looking at.
    useEffect(() => {
        if (!isResuming || !resume?.postId || currentFeedPosts.length === 0) return;
        const index = currentFeedPosts.findIndex((p) => p.id === resume.postId);
        setIsResuming(false);
        if (index <= 0) return;
        setActiveFeedItemIndex(index);
        // The posts can be ready before the feed is on screen (the app is still starting): wait for it.
        // (No cleanup: this effect re-runs at once because isResuming changed.)
        const startedAt = performance.now();
        const place = () => {
            const el = feedContainerRef.current as HTMLElement | null;
            if (el && el.clientHeight > 0 && el.scrollHeight > index * el.clientHeight) { el.scrollTop = index * el.clientHeight; return; }
            if (performance.now() - startedAt < 5000) requestAnimationFrame(place);
        };
        requestAnimationFrame(place);
    }, [isResuming, resume, currentFeedPosts]);

    // Tell the feed this post was seen, as Bluesky's app does: its ranked feeds (Discover,
    // Video...) use it to stop serving the same posts again on the next refresh.
    const activeFeedPost = currentFeedPosts[activeFeedItemIndex];
    useEffect(() => {
        const origin = activeFeedPost?.feedOrigin;
        if (!origin || !activeFeedPost.uri) return;
        rememberFeedOrigin(activeFeedPost.uri, origin);
        sendFeedInteraction(activeFeedPost.uri, 'interactionSeen', origin);
    }, [activeFeedPost]);

    // Remember where the user is, for the next reload of this tab.
    const activePostId = currentFeedPosts[activeFeedItemIndex]?.id ?? null;
    useEffect(() => {
        if (isResuming) return;
        writeResumeState({ feedType: activeFeedType, feedUri: activeFeedUri, feedTitle: selectedFeedTitle, postId: activePostId });
    }, [isResuming, activeFeedType, activeFeedUri, selectedFeedTitle, activePostId]);

    // Per-feed scroll-position memory: feedKey → saved activeFeedItemIndex.
    // Written synchronously in the switch handlers so the value is never stale.
    const feedScrollPositions = useRef<Map<string, number>>(new Map());

    // The post on screen and the scroll always say the same (owner 2026-12-31: Following came up black until a scroll, and
    // pulling to refresh changed nothing). When new posts go in above, the browser's scroll-snap goes after the post it was
    // on and may stop anywhere; and a list that isn't there yet can't be scrolled to where it was. So, each time the list
    // changes, the app decides: at the top it stays at the top, on what is new; further down, on the same post.
    /** The frame that gives the scroll back to the browser, while the list is held in its place. */
    const holdRef = useRef(0);
    const drawnRef = useRef<{ key: string; posts: Post[] }>({ key: activeFeedKey, posts: [] });
    useLayoutEffect(() => {
        const was = drawnRef.current;
        drawnRef.current = { key: activeFeedKey, posts: currentFeedPosts };
        const el = feedContainerRef.current;
        const last = currentFeedPosts.length - 1;
        const isNewFeed = was.key !== activeFeedKey;
        if (last < 0) { if (isNewFeed || was.posts.length) setActiveFeedItemIndex(0); return; }
        if (!el?.clientHeight || (!isNewFeed && !was.posts.length)) return;
        let to = Math.min(activeFeedItemIndex, last);
        if (!isNewFeed) {
            const post = was.posts[activeFeedItemIndex]?.id;
            // More posts at the end, or something changed in one: nothing moves.
            if (currentFeedPosts[activeFeedItemIndex]?.id === post) return;
            const same = activeFeedItemIndex > 0 ? currentFeedPosts.findIndex((p) => p.id === post) : -1;
            if (same >= 0) to = same;
        }
        // A finger is moving it (useSwipePager): where it ends up says which post it is.
        if (!isNewFeed && !holdRef.current && el.style.scrollSnapType === 'none') return;
        setActiveFeedItemIndex(to);
        const place = () => { el.scrollTop = to * el.clientHeight; };
        cancelAnimationFrame(holdRef.current);
        el.style.scrollSnapType = 'none';
        place();
        holdRef.current = requestAnimationFrame(() => {
            holdRef.current = requestAnimationFrame(() => { holdRef.current = 0; place(); el.style.scrollSnapType = ''; });
        });
        // Only when the list changes: the post on screen is read as it is then.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeFeedKey, currentFeedPosts]);

    const pullToRefresh = useGestures(initializeRealData, feedContainerRef, false);

    useSwipePager(feedContainerRef, !isAuthChecking);

    // Save the current feed's scroll position synchronously, then switch.
    // Using activeFeedItemIndex directly (not from closure) via the ref-captured
    // value from the onScroll handler which keeps it in sync.
    const doSwitchFeed = (
        type: 'FOLLOWING' | 'FOR_YOU',
        uri: string | null,
        title?: string  // only used when type === 'FOR_YOU'
    ) => {
        // Save departing feed's position synchronously before any state changes
        feedScrollPositions.current.set(activeFeedKey, activeFeedItemIndex);

        // When switching to a custom feed, remember its URI so the central tab
        // can restore it even after we switch away to Following (which sets activeFeedUri=null).
        if (type === 'FOR_YOU' && uri) lastForYouUriRef.current = uri;

        const nextKey = type === 'FOLLOWING' ? 'following' : (uri || 'for-you');
        const savedIndex = feedScrollPositions.current.get(nextKey) ?? 0;

        setIsStoriesOpen(false);
        setActiveFeedType(type);
        setActiveFeedUri(uri);
        // Never overwrite selectedFeedTitle when switching to Following —
        // the central tab must keep showing whatever custom feed was last selected.
        if (type === 'FOR_YOU' && title) setSelectedFeedTitle(title);
        // The list goes there once it is drawn (above).
        setActiveFeedItemIndex(savedIndex);
    };

    // The saved feeds query is kept on the device (IndexedDB): it must get the stored list too,
    // or the app opens again with the old one (owner 2026-12-13: pins came back).
    const storeSavedFeeds = (list: Feed[]) => {
        queryClient.setQueryData(queryKeys.savedFeeds(), list);
        setFeeds([...list]);
    };

    const handleToggleSaveFeed = async (uri: string) => {
        if (!requireAccount('feeds')) return;
        const success = await toggleSaveFeed(uri);
        if (success) {
            try { storeSavedFeeds(await getSavedFeeds()); } catch { queryClient.invalidateQueries({ queryKey: queryKeys.savedFeeds() }); }
        }
    };

    const handleTogglePinFeed = async (uri: string) => {
        if (!requireAccount('feeds')) return;
        try {
            await togglePinFeed(uri);
            storeSavedFeeds(await getSavedFeeds());
        } catch {
            notify("Couldn't pin or unpin this feed", 'CircleAlert');
            setFeeds(f => [...f]); // the drawer shows the saved state again
        }
    };

    /** Manage feeds closed with changes: store them on Bluesky; on failure show the stored list again. */
    const handleSaveFeedLayout = async (list: Feed[], openedWith: Feed[]) => {
        try {
            await saveFeedLayout(list.map((f) => ({ uri: f.uri, pinned: !!f.viewerState?.isPinned })), openedWith.map((f) => f.uri));
            queryClient.setQueryData(queryKeys.savedFeeds(), list);
        } catch {
            try { storeSavedFeeds(await getSavedFeeds()); } catch { setFeeds(openedWith); }
        }
    };

    useImagePreload(currentFeedPosts, activeFeedItemIndex, 5);

    return {
        activeFeedType, isStoriesOpen, setIsStoriesOpen, activeFeedUri, selectedFeedTitle,
        activeFeedItemIndex, setActiveFeedItemIndex, lastForYouUriRef, doSwitchFeed,
        feeds, setFeeds, areFeedsLoaded: !!savedFeedsData, followingSort, setFollowingSort,
        handleToggleSaveFeed, handleTogglePinFeed, handleSaveFeedLayout,
        currentFeedPosts, isLoadingFeed, isFetchingMore, feedError, isPersonalFeed, emptyBecause, fetchNextPage,
        initializeRealData, setHiddenPostIds,
        feedContainerRef, infiniteSentinelRef, pullToRefresh,
    };
}

export type HomeFeed = ReturnType<typeof useHomeFeed>;
