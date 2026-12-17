// ... imports

import { Post, User } from '../types';
import { getFeedInfo, getPopularFeeds, getTopicFeeds, getProfile, searchFeeds, searchPosts, searchUsers, getProfilesOf, agent } from '../services/atp';
import { SearchHistory, SearchSuggestions, SearchFilters, UserResult, FeedResult, PostResult, PostTile, loadPostsView, savePostsView, type PostsView, mixResults, rememberUser, type SearchFilter, type SearchSort, SEARCH_FILTERS } from './SearchResults';
import { addSearchHistory, getSearchHistory } from '../services/searchHistory';

import { useHiddenPostUris, useModerationOpts } from '../hooks/usePreferences';
import { useSessionHides } from '../utils/sessionHides';
import { moderateLocalPost, isProfileFiltered } from '../utils/moderation';
import { EXPLORE_TOPICS, MIX_ID, feedsFor, loadExplorePage, loadTopicChoices, saveTopicChoices, loadTopic, saveTopic, type FeedCursors, type TopicChoices } from '../services/exploreTopics';
import { NetworkCard, TrendRow } from './NetworkPulse';
import { JETSTREAM, isCreate, loadNetworkDay, getNetworkHosts, NetworkSample, NetworkHosts } from '../services/networkPulse';
import { ExploreTopicBar, ExploreTopicsSheet, FeedsTopicIsland, ALL_FEEDS_ID } from './ExploreTopics';
import { useAppStore } from '../store/useAppStore';
import { createPortal } from 'react-dom';
import { Icons } from '../constants';
import { ExplorePeople } from './ExplorePeople';
import { queryKeys } from '../hooks/useQueries';
import { useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useRef, useState, forwardRef, useImperativeHandle, useMemo } from 'react';
import { useBackState, useBackOverlay } from '../hooks/useBackState';
import { useSwipePager } from '../hooks/useSwipePager';
import FeedItem from './FeedItem';
import { TextPostThumbnail } from './TextPostThumbnail';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { useImagePreload } from '../hooks/useImagePreload';
import { OUT_OF_FOCUS_CLASS, TAB_SWIPE_SETTLE_MS } from '../config';
import { animateValue, type SwipeDirection, type SubTabSwipe } from '../hooks/useTabSwipe';
import { flushSync } from 'react-dom';
import type { DockLevels } from '../utils/dockTap';
import { accountLocal } from '../utils/accountStorage';

// ... interfaces

const getSearchHistoryUser = (did: string) => getSearchHistory().find((e): e is Extract<ReturnType<typeof getSearchHistory>[number], { kind: 'user' }> => e.kind === 'user' && e.did === did);

export interface SearchTabHandle {
    scrollToTop: () => void;
    popState: () => boolean;
    /** Tapping Explore in the dock again (utils/dockTap.ts). */
    dock: DockLevels;
    /** What a horizontal swipe moves inside this tab (the Explore / Feeds /
     *  Trends sections). */
    subTabMover: (direction: SwipeDirection) => SubTabSwipe;
}

type SubTab = 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE';
/** People: suggested accounts and starter packs (owner 2026-12-15, design X1). */
const SUB_TABS: SubTab[] = ['EXPLORE', 'FEEDS', 'TRENDS', 'PEOPLE'];
const SUB_TAB_TRANSITION = `translate ${TAB_SWIPE_SETTLE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;

interface SearchTabProps {
    isAuthenticated: boolean;
    onOpenMenu?: () => void;
    onOpenNotifications?: () => void;
    activeTab: SubTab;
    onTabChange: (tab: SubTab) => void;
    /** A starter pack opens its people (ListInfoDrawer). */
    onListInfo?: (list: any) => void;
    shouldFocusSearch?: boolean;
    onSearchFocusHandled?: () => void;
    externalSearchQuery?: string;
    onExternalSearchHandled?: () => void;
    onUserClick?: (user: User) => void;
    onPostClick?: (post: Post) => void;
    onFeedClick?: (feed: any) => void;
    onFeedInfo?: (feed: any) => void;
    savedFeeds?: any[];
    onToggleSave?: (uri: string) => void;
    onTogglePause?: () => void;
    isPaused?: boolean;
    isMuted?: boolean;
    onToggleMute?: () => void;
    onToggleSavePost?: (post: Post) => void;
    onContextMenuClick?: (post: Post) => void;
    isFullScreen?: boolean;
    onSetFullScreen?: (isFull: boolean) => void;
    isFocusLocked?: boolean;
    onToggleFocusLock?: (locked: boolean) => void;
    onQuoteClick?: (post: Post) => void;
    isDrawerOpen?: boolean;
    onTagClick?: (tag: string) => void;
    /** This page is the one on screen (the dock's Explore). */
    isOnScreen?: boolean;
}


/** Waits before Explore's first page is asked again when it came back empty. */
const EXPLORE_EMPTY_RETRY_MS = [1200, 2500, 5000];

/** The Feeds tab's topic, kept on this device. */
const FEEDS_TOPIC_KEY = 'skyreels_feeds_topic';
const loadFeedsTopic = () => {
    try {
        const id = accountLocal.getItem(FEEDS_TOPIC_KEY);
        if (id && EXPLORE_TOPICS.some(t => t.id === id)) return id;
    } catch { /* storage blocked */ }
    return ALL_FEEDS_ID;
};
/** Search results carry no counts: they are read with the full profiles (left without them if that fails). */
const addCounts = async (users: User[]): Promise<User[]> => {
    if (!users.length) return users;
    try {
        const full = new Map((await getProfilesOf(users.map((u) => u.id))).map((u) => [u.id, u]));
        return users.map((u) => {
            const f = full.get(u.id);
            return f ? { ...u, followers: f.followers, following: f.following, postsCount: f.postsCount } : u;
        });
    } catch { return users; }
};

/** Bluesky's search can send the same post / person / feed again on a later page: kept once
 *  (two cards with the same key leave stale cards on screen). */
const uniqueBy = <T,>(items: T[], key: (t: T) => string): T[] => {
    const seen = new Set<string>();
    return items.filter((t) => { const k = key(t); if (seen.has(k)) return false; seen.add(k); return true; });
};

const saveFeedsTopic = (id: string) => { try { accountLocal.setItem(FEEDS_TOPIC_KEY, id); } catch { /* storage blocked */ } };

const FeedCard: React.FC<{
    feed: any,
    isAdded?: boolean,
    onClick?: () => void,
    onInfo?: (feed: any) => void,
    onToggleSave?: (uri: string) => void
}> = ({ feed, isAdded, onClick, onInfo, onToggleSave }) => {
    const Icon = (Icons as any)[feed.icon] || Icons.Hash;
    const [isProcessing, setIsProcessing] = useState(false);

    const handleToggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isProcessing || !onToggleSave) return;
        setIsProcessing(true);
        await onToggleSave(feed.uri);
        setIsProcessing(false);
    };

    return (
        <div
            onClick={onClick}
            className={`relative flex items-center gap-3 p-2.5 rounded-xl border transition-all group cursor-pointer active:scale-[0.98] ${isAdded ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5 hover:bg-white/10'}`}
        >
            {feed.avatar ? (
                <img src={feed.avatar} alt={feed.name} className={`w-9 h-9 rounded-xl object-cover border flex-shrink-0 ${isAdded ? 'border-blue-500/30' : 'border-white/10'}`} />
            ) : (
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors border ${isAdded ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-white/5 text-gray-400 border-white/5 group-hover:text-white'}`}>
                    <Icon size={18} strokeWidth={2} />
                </div>
            )}
            <div className="min-w-0 flex-1">
                <h3 className={`text-[13px] font-bold truncate leading-tight ${isAdded ? 'text-white' : 'text-gray-200'}`}>
                    {feed.name}
                </h3>
                {feed.description && (
                    <p className="text-[10px] text-gray-400 truncate leading-tight mt-0.5">
                        {feed.description}
                    </p>
                )}
                <div className="flex items-center gap-1.5 mt-1 text-[9px] font-medium text-gray-600 uppercase tracking-wide">
                    <span className="text-blue-400">@{feed.creatorHandle || 'System'}</span>
                    {feed.subscribers && (
                        <>
                            <span className="w-0.5 h-0.5 bg-gray-600 rounded-full" />
                            <span>{feed.subscribers} subs</span>
                        </>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
                <button
                    onClick={(e) => { e.stopPropagation(); onInfo?.(feed); }}
                    className="p-2 rounded-lg transition-colors active:scale-95 text-gray-600 hover:text-white hover:bg-white/10"
                    title="Feed Info"
                >
                    <Icons.Info size={18} />
                </button>

                <button
                    onClick={handleToggle}
                    disabled={isProcessing}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all active:scale-95 border ${isAdded ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-900/20' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white border-white/5'}`}
                >
                    {isProcessing ? (
                        <Icons.Loader2 size={16} className="animate-spin" />
                    ) : (
                        <Icons.Bookmark size={18} filled={isAdded} className={isAdded ? "fill-white" : ""} />
                    )}
                </button>
            </div>
        </div>
    );
};

const ExploreGlow = React.forwardRef<HTMLDivElement, { posts: Post[]; visible: boolean; style?: React.CSSProperties; pullTarget?: Record<string, number> }>(({ posts, visible, style, pullTarget }, ref) => {
    const pics = posts.slice(0, 3).map(p => p.thumbUrl || p.imageUrl).filter(Boolean) as string[];
    if (!pics.length) return null;
    // Fades in and out with the header's background (300 ms) as Explore is entered / left.
    return (
        <div ref={ref} {...pullTarget} data-explore-glow data-visible={visible || undefined} aria-hidden className={`absolute top-0 inset-x-0 h-[150px] z-[5] overflow-hidden pointer-events-none transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`} style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 35%, transparent)', maskImage: 'linear-gradient(to bottom, #000 35%, transparent)', ...style }}>
            <div className="absolute inset-0 flex opacity-60 scale-125" style={{ filter: 'blur(28px) saturate(1.5)' }}>
                {pics.map((src, i) => <img key={i} src={src} alt="" className={`h-full object-cover ${i === 0 ? 'flex-[2]' : 'flex-1'} min-w-0`} />)}
            </div>
        </div>
    );
});

const exploreTileSpan = (index: number) => index % 12 === 0 ? 'col-span-2 row-span-2' : index % 12 === 7 ? 'col-span-2 row-span-2 col-start-2' : '';

const ExploreGridItem: React.FC<{ post: Post, index: number, onClick: () => void, onSourceClick?: (source: { uri: string; name: string }) => void }> = ({ post, index, onClick, onSourceClick }) => {
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [displayUrl, setDisplayUrl] = useState<string>(post.thumbUrl || post.imageUrl || '');
    const span = exploreTileSpan(index);

    const handleError = () => {
        if (displayUrl === post.thumbUrl && post.imageUrl && post.imageUrl !== post.thumbUrl) setDisplayUrl(post.imageUrl);
        else setStatus('error');
    };

    const source = post.exploreSource;
    const overlay = (
        <>
            {source && (
                <button
                    type="button"
                    data-explore-source={source.uri}
                    onClick={(e) => { e.stopPropagation(); onSourceClick?.(source); }}
                    aria-label={`From the feed ${source.name}`}
                    className={`absolute left-1.5 top-1.5 z-10 ${(post.images?.length ?? 0) > 1 || post.videoUrl ? 'max-w-[calc(100%-52px)]' : 'max-w-[85%]'} h-[18px] px-1.5 rounded-full bg-black/45 backdrop-blur-md text-[9px] font-bold text-white/90 flex items-center gap-1 active:scale-95`}
                >
                    <Icons.Rss size={8} strokeWidth={3} className="shrink-0" /><span className="truncate">{source.name}</span>
                </button>
            )}
            {/* Top right: a carousel and how many pictures it has (owner 2026-12-15), or a video. */}
            {(post.images?.length ?? 0) > 1 ? (
                <span data-explore-carousel className="absolute right-1.5 top-1.5 z-10 h-[18px] px-1.5 rounded-full bg-black/45 backdrop-blur-md text-[9px] font-black text-white flex items-center gap-1 pointer-events-none">
                    <Icons.Copy size={10} strokeWidth={2.75} /> {post.images!.length}
                </span>
            ) : post.videoUrl ? <Icons.Play size={11} filled className="absolute right-2 top-2 text-white drop-shadow" /> : null}
            {/* Only the feed's name (top left) and the likes (bottom left, owner 2026-12-15); no author (owner 2026-12-13). */}
            <div data-explore-likes className="absolute left-1.5 bottom-1.5 flex items-center gap-1 text-[10px] font-bold text-white drop-shadow-lg">
                <Icons.Heart size={9} strokeWidth={2.5} className="shrink-0" />{post.likesCount.toLocaleString()}
            </div>
        </>
    );

    if (status === 'error' || !displayUrl) {
        return (
            <div
                onClick={onClick}
                role="button"
                tabIndex={0}
                aria-label={post.text || "View Explore Post"}
                onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
                className={`relative rounded-xl overflow-hidden cursor-pointer bg-white/5 ${span}`}
            >
                <TextPostThumbnail text={post.text || "View Post"} className="absolute inset-0 z-0" />
                {overlay}
            </div>
        );
    }

    return (
        <div
            onClick={onClick}
            role="button"
            tabIndex={0}
            aria-label={post.text || "View Explore Post"}
            onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
            className={`relative rounded-xl bg-[#09090b] overflow-hidden group cursor-pointer ${span}`}
        >
            {status !== 'success' && <div className="absolute inset-0 bg-white/[0.05] animate-pulse" />}
            <img
                src={displayUrl}
                className={`w-full h-full object-cover transition-all duration-700 group-hover:scale-105 ${status === 'success' ? 'opacity-100' : 'opacity-0'}`}
                alt=""
                loading="lazy"
                onLoad={() => setStatus('success')}
                onError={handleError}
            />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
            {overlay}
        </div>
    );
};

const SearchTab = forwardRef<SearchTabHandle, SearchTabProps>((
    {
        isAuthenticated,
        isOnScreen,
        onOpenMenu,
        onOpenNotifications,
        activeTab,
        onTabChange,
        shouldFocusSearch,
        onSearchFocusHandled,
        externalSearchQuery,
        onExternalSearchHandled,
        onUserClick,
        onListInfo,
        onPostClick,
        onFeedClick,
        onFeedInfo,
        savedFeeds,
        onToggleSave,
        onTogglePause,
        isPaused,
        isMuted,
        onToggleMute,
        onToggleSavePost,
        onContextMenuClick,
        isFullScreen,
        onSetFullScreen,
        isFocusLocked,
        onToggleFocusLock,
        onQuoteClick,
        isDrawerOpen,
        onTagClick
    },
    ref
) => {
    const { setIsPaused: storeSetPaused, setIsUserPaused: storeSetUserPaused, isFullScreenHeld, isExploreTopicsOpen: isTopicsSheetOpen, setIsExploreTopicsOpen: setIsTopicsSheetOpen, isFeedsTopicsOpen, setIsFeedsTopicsOpen } = useAppStore();
    const [isSearchMode, setIsSearchMode] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    /** The search whose results are shown; while the box holds something else, suggestions show. */
    const [submittedQuery, setSubmittedQuery] = useState('');
    const [searchCategory, setSearchCategory] = useState<SearchFilter>('ALL');
    const [searchSort, setSearchSort] = useState<SearchSort>('top');
    const [postsView, setPostsView] = useState<PostsView>(loadPostsView);

    const [searchResults, setSearchResults] = useState<{ users: User[], feeds: any[], posts: Post[] }>({ users: [], feeds: [], posts: [] });
    const [searchCursors, setSearchCursors] = useState<{ users?: string, feeds?: string, posts?: string }>({});
    const [isLoadingMore, setIsLoadingMore] = useState<{ users: boolean, feeds: boolean, posts: boolean }>({ users: false, feeds: false, posts: false });

    const [realProtocolTrends, setRealProtocolTrends] = useState<any[]>([]);
    const [isFetchingTrends, setIsFetchingTrends] = useState(false);
    // Trends' network card (components/NetworkPulse.tsx): every number is read from the network.
    const [networkNow, setNetworkNow] = useState<number | null>(null);
    const [networkDay, setNetworkDay] = useState<NetworkSample[]>([]);
    const [networkHosts, setNetworkHosts] = useState<NetworkHosts | null>(null);
    const [latency, setLatency] = useState<number | null>(null);

    const [sectionVisibility, setSectionVisibility] = useState({ featured: true, popular: true });

    const [discoverFeeds, setDiscoverFeeds] = useState<any[]>([]);
    const [discoverFeedsCursor, setDiscoverFeedsCursor] = useState<string | undefined>(undefined);
    const [isLoadingMoreFeeds, setIsLoadingMoreFeeds] = useState(false);
    // Feeds tab's topic (design "D3 · Island"): All = Bluesky's popular feeds; a topic =
    // its hand-picked feeds (Featured) + the popular feeds found by its name (Popular).
    const [feedsTopic, setFeedsTopic] = useState<string>(loadFeedsTopic);
    useBackOverlay('feedsTopics', isFeedsTopicsOpen, setIsFeedsTopicsOpen);
    const [topicFeeds, setTopicFeeds] = useState<{ topic: string; featured: any[]; popular: any[]; cursor?: string } | null>(null);
    const [topicFeedsError, setTopicFeedsError] = useState(false);
    const topicFeedsLoadRef = useRef(0);
    /** Loads a topic's feeds from the start (`fresh`: clears the list first, for a new topic). Never throws. */
    const loadTopicFeeds = useCallback(async (topicId: string, fresh: boolean) => {
        const topic = EXPLORE_TOPICS.find(t => t.id === topicId);
        if (!topic) return;
        const id = ++topicFeedsLoadRef.current;
        setTopicFeedsError(false);
        if (fresh) setTopicFeeds(null);
        try {
            const res = await getTopicFeeds(topic.feeds.map(f => f.uri), topic.label);
            if (id !== topicFeedsLoadRef.current) return;
            const picked = new Set(res.featured.map(f => f.uri));
            setTopicFeeds({ topic: topicId, featured: res.featured, popular: res.popular.filter(f => !picked.has(f.uri)), cursor: res.cursor });
        } catch (e) {
            console.error('Failed to load topic feeds', e);
            if (id === topicFeedsLoadRef.current) setTopicFeedsError(true);
        }
    }, []);

    const [explorePosts, setExplorePosts] = useState<Post[]>([]);
    const [isLoadingExplore, setIsLoadingExplore] = useState(false);
    const [exploreCursor, setExploreCursor] = useState<string | undefined>(undefined);
    // Topics (designs V3 + K4): pinned to the bottom bar / in Mix, and the one on screen.
    const [topicChoices, setTopicChoices] = useState<TopicChoices>(loadTopicChoices);
    const [exploreTopic, setExploreTopic] = useState<string>(() => loadTopic(loadTopicChoices().pinned));
    useBackOverlay('exploreTopics', isTopicsSheetOpen, setIsTopicsSheetOpen);
    const exploreCursorsRef = useRef<FeedCursors>({});
    const exploreSeenRef = useRef<Set<string>>(new Set());
    /** Bumped on every fresh load, so a slower earlier load can't overwrite it. */
    const exploreLoadIdRef = useRef(0);
    const [isExploreLoadingMore, setIsExploreLoadingMore] = useState(false);
    const [selectedExploreIndex, setSelectedExploreIndex] = useState<number | null>(null);
    const [activeExploreViewIndex, setActiveExploreViewIndex] = useState<number>(0);
    const [selectedSearchPost, setSelectedSearchPost] = useState<Post | null>(null);
    /** Which list the post viewer scrolls through: Explore's grid or the search's posts. */
    const [viewerSource, setViewerSource] = useState<'explore' | 'search'>('explore');

    const [exploreError, setExploreError] = useState<string | null>(null);
    const [feedsError, setFeedsError] = useState<string | null>(null);

    const inputRef = useRef<HTMLInputElement>(null);

    const exploreScrollRef = useRef<HTMLDivElement>(null);
    const exploreGlowRef = useRef<HTMLDivElement>(null);
    const feedsScrollRef = useRef<HTMLDivElement>(null);
    const trendsScrollRef = useRef<HTMLDivElement>(null);
    const peopleScrollRef = useRef<HTMLDivElement>(null);
    const queryClient = useQueryClient();
    const searchResultsRef = useRef<HTMLDivElement>(null);
    const exploreFeedOverlayRef = useRef<HTMLDivElement>(null);
    const exploreSentinelRef = useRef<HTMLDivElement>(null);
    const hasInitialJumpedRef = useRef<boolean>(false);

    useBackState<any>('searchMode', {
        kind: 'overlay', tab: 1, key: isSearchMode ? 'open' : '', value: isSearchMode ? { query: searchQuery, submitted: submittedQuery } : null,
        restore: (search) => {
            setIsSearchMode(!!search); setSearchQuery(search?.query ?? '');
            if ((search?.submitted ?? '') !== submittedQuery) submitSearch(search?.submitted ?? '', false);
        },
    });
    const isViewingPost = selectedSearchPost !== null || selectedExploreIndex !== null;
    useBackState<any>('searchPost', {
        kind: 'overlay', tab: 1, key: isViewingPost ? 'open' : '',
        value: isViewingPost ? { post: selectedSearchPost, index: selectedExploreIndex, source: viewerSource } : null,
        restore: (viewer) => {
            if (viewer?.source) setViewerSource(viewer.source);
            if (viewer) setActiveExploreViewIndex(viewer.index ?? 0);
            setSelectedSearchPost(viewer?.post ?? null); setSelectedExploreIndex(viewer?.index ?? null);
        },
    });

    useSwipePager(exploreFeedOverlayRef, isViewingPost);

    // Sections sit side by side (Explore, Feeds, Trends) and slide horizontally.
    const subTabIndex = SUB_TABS.indexOf(activeTab);
    const paneStyle = (tab: SubTab, extraTransition = ''): React.CSSProperties => ({
        translate: `${(SUB_TABS.indexOf(tab) - subTabIndex) * 100}% 0`,
        transition: [extraTransition, SUB_TAB_TRANSITION].filter(Boolean).join(', '),
    });

    useImperativeHandle(ref, () => ({
        subTabMover: (direction) => {
            if (isSearchMode && !isViewingPost && submittedQuery && searchQuery.trim() === submittedQuery) {
                // On the results a swipe moves between the filters (owner 2026-12-09); nothing past the ends.
                const el = searchResultsRef.current;
                const order = SEARCH_FILTERS.map((f) => f.value);
                const target = order.indexOf(searchCategory) + direction;
                if (!el || target < 0 || target >= order.length) return null;
                const width = el.clientWidth;
                // `translate`, not `transform`: that one is pull to refresh's.
                const place = (x: number) => {
                    el.style.translate = x ? `${x}px 0` : '';
                    el.style.opacity = x ? String(1 - Math.min(Math.abs(x) / width, 1) * 0.6) : '';
                };
                return {
                    move: (dx) => place(-direction * Math.min(dx, width)),
                    settle: (go) => {
                        const from = parseFloat(el.style.translate) || 0;
                        if (!go) { animateValue(from, 0, TAB_SWIPE_SETTLE_MS, place); return; }
                        animateValue(from, -direction * width, TAB_SWIPE_SETTLE_MS / 2, place, () => {
                            flushSync(() => setSearchCategory(order[target]));
                            el.scrollTo({ top: 0 });
                            animateValue(direction * width * 0.35, 0, TAB_SWIPE_SETTLE_MS, place);
                        });
                    },
                };
            }
            if (isSearchMode || isViewingPost) return null;
            const target = subTabIndex + direction;
            if (target < 0 || target >= SUB_TABS.length) return 'edge';
            const panes = [exploreScrollRef.current, feedsScrollRef.current, trendsScrollRef.current, peopleScrollRef.current];
            if (panes.some((pane) => !pane)) return null;
            const transitions = panes.map((pane) => pane!.style.transition);
            const width = panes[0]!.clientWidth;
            // Leaving Explore: its glow fades as the finger moves (gone by 40% of the way),
            // instead of staying until the swipe ends (owner 2026-12-07).
            const glow = activeTab === 'EXPLORE' ? exploreGlowRef.current : null;
            return {
                move: (dx) => {
                    const shift = -direction * Math.min(dx, width);
                    panes.forEach((pane, i) => {
                        pane!.style.transition = 'none';
                        pane!.style.translate = `${(i - subTabIndex) * width + shift}px 0`;
                    });
                    if (glow) {
                        glow.style.transition = 'none';
                        glow.style.opacity = String(Math.max(0, 1 - Math.max(0, dx) / (width * 0.4)));
                    }
                },
                settle: (go) => {
                    if (glow) {
                        // Finish (or undo) the fade, then hand opacity back to the stylesheet.
                        glow.style.transition = 'opacity 300ms';
                        glow.style.opacity = go ? '0' : '1';
                        setTimeout(() => { glow.style.opacity = ''; }, 320);
                    }
                    const final = go ? target : subTabIndex;
                    // Back to the stylesheet's slide, which animates from where the finger left it.
                    panes.forEach((pane, i) => {
                        pane!.style.transition = transitions[i];
                        pane!.style.translate = `${(i - final) * 100}% 0`;
                    });
                    if (go) onTabChange(SUB_TABS[target]);
                },
            };
        },
        scrollToTop: () => {
            if (selectedSearchPost !== null || selectedExploreIndex !== null) {
                // Return to tab content if a video/post is maximized
                setSelectedSearchPost(null);
                setSelectedExploreIndex(null);
            } else if (isSearchMode && submittedQuery) {
                searchResultsRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                if (activeTab === 'EXPLORE') exploreScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                else if (activeTab === 'FEEDS') feedsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                else if (activeTab === 'TRENDS') trendsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                else if (activeTab === 'PEOPLE') peopleScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }
        },
        popState: () => {
            if (isFeedsTopicsOpen) { setIsFeedsTopicsOpen(false); return true; }
            if (selectedSearchPost !== null || selectedExploreIndex !== null) {
                setSelectedSearchPost(null);
                setSelectedExploreIndex(null);
                return true;
            }
            if (isSearchMode) {
                setIsSearchMode(false);
                setSearchQuery('');
                submitSearch('', false);
                return true;
            }
            return false;
        },
        dock: {
            tab: () => activeTab,
            isAtTop: () => (activeScrollRef.current?.scrollTop ?? 0) <= 0,
            scrollToTop: () => activeScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }),
            refresh: () => { refreshFromDock(); },
            goFirstTab: () => {
                if (activeTab === SUB_TABS[0]) return false;
                onTabChange(SUB_TABS[0]);
                return true;
            },
        },
    }));

    const handleRefresh = async () => {
        if (isSearchMode && submittedQuery) {
            await executeSearch(submittedQuery, searchSort);
        } else if (activeTab === 'EXPLORE') {
            await fetchExploreContent();
        } else if (activeTab === 'FEEDS' && feedsTopic !== ALL_FEEDS_ID) {
            await loadTopicFeeds(feedsTopic, false);
        } else if (activeTab === 'FEEDS') {
            setFeedsError(null);
            try {
                const feeds = await getPopularFeeds(undefined, 50);
                setDiscoverFeeds(feeds.feeds || []);
                setDiscoverFeedsCursor(feeds.cursor);
            } catch (e) {
                setFeedsError("Failed to load feeds");
            }
        } else if (activeTab === 'TRENDS') {
            await fetchProtocolTrends();
        } else if (activeTab === 'PEOPLE') {
            await queryClient.refetchQueries({ queryKey: queryKeys.suggestedPeople() });
            await queryClient.refetchQueries({ queryKey: queryKeys.suggestedStarterPacks() });
        }
    };

    // Dynamic ref for gestures based on active context
    const activeScrollRef = isSearchMode ? searchResultsRef : 
                           activeTab === 'EXPLORE' ? exploreScrollRef : 
                           activeTab === 'FEEDS' ? feedsScrollRef :
                           activeTab === 'PEOPLE' ? peopleScrollRef : trendsScrollRef;

    const { pull, isRefreshing, pullTransform, pullTransitionCss, pullTarget, pullHandlers, refresh: refreshFromDock } = useGestures(handleRefresh, activeScrollRef);
    /** Style of the pane the pull moves (only the visible one moves). */
    const pullPaneStyle = (tab: SubTab, restTransform?: string): React.CSSProperties => {
        const active = activeTab === tab && !isSearchMode;
        return {
            transform: active ? pullTransform(restTransform ?? 'none') : restTransform,
            ...paneStyle(tab, active ? pullTransitionCss : ''),
        };
    };

    /** Loads Explore from the start: the topic's community feeds, mixed (services/exploreTopics.ts). */
    const fetchExploreContent = async (topic: string = exploreTopic, mix: string[] = topicChoices.mix) => {
        if (!isAuthenticated) return;
        const id = ++exploreLoadIdRef.current;
        setIsLoadingExplore(true);
        setExploreCursor(undefined);
        setExploreError(null);
        try {
            let seen = new Set<string>();
            let page = await loadExplorePage(feedsFor(topic, mix), {}, seen);
            // The first visit can come back empty (the session still resuming, community
            // feeds waking up): try again by itself before saying there's nothing.
            for (const wait of EXPLORE_EMPTY_RETRY_MS) {
                if (page.posts.length || id !== exploreLoadIdRef.current) break;
                await new Promise(r => setTimeout(r, wait));
                if (id !== exploreLoadIdRef.current) return;
                seen = new Set<string>();
                page = await loadExplorePage(feedsFor(topic, mix), {}, seen);
            }
            if (id !== exploreLoadIdRef.current) return;
            exploreSeenRef.current = seen;
            exploreCursorsRef.current = page.cursors;
            setExplorePosts(page.posts);
            setExploreCursor(page.hasMore ? 'more' : undefined);
        } catch (e: any) {
            if (id !== exploreLoadIdRef.current) return;
            console.error("Explore fetch error", e);
            setExploreError("Failed to load explore content");
        } finally {
            if (id === exploreLoadIdRef.current) setIsLoadingExplore(false);
        }
    };

    const chooseExploreTopic = (topic: string) => {
        if (topic === exploreTopic) {
            exploreScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }
        setExploreTopic(topic);
        saveTopic(topic);
        setExplorePosts([]);
        exploreScrollRef.current?.scrollTo({ top: 0 });
        fetchExploreContent(topic);
    };

    /** A tile's feed label: that feed's details (save it, open it...). */
    const openExploreSource = async (source: { uri: string; name: string }) => {
        try { onFeedInfo?.(await getFeedInfo(source.uri)); }
        catch { onFeedInfo?.({ id: source.uri, uri: source.uri, name: source.name, type: 'Community' }); }
    };

    const changeTopicChoices = (choices: TopicChoices) => {
        const mixChanged = choices.mix.join() !== topicChoices.mix.join();
        setTopicChoices(choices);
        saveTopicChoices(choices);
        // Unpinning the topic on screen goes back to Mix.
        const topic = exploreTopic === MIX_ID || choices.pinned.includes(exploreTopic) ? exploreTopic : MIX_ID;
        if (topic !== exploreTopic) { setExploreTopic(topic); saveTopic(topic); }
        if (topic !== exploreTopic || (topic === MIX_ID && mixChanged)) {
            setExplorePosts([]);
            exploreScrollRef.current?.scrollTo({ top: 0 });
            fetchExploreContent(topic, choices.mix);
        }
    };

    /** Latest search run, so an older answer arriving late is dropped. */
    const searchRunRef = useRef(0);
    /** People, posts and feeds at once; then the people's counts (search gives none). */
    const executeSearch = useCallback(async (query: string, sort: SearchSort) => {
        const run = ++searchRunRef.current;
        if (!query.trim() || !isAuthenticated) { setSearchResults({ users: [], feeds: [], posts: [] }); setSearchCursors({}); return; }
        setIsSearching(true);
        try {
            const none = { items: [] as any[], cursor: undefined as string | undefined };
            const [users, posts, feeds] = await Promise.all([
                searchUsers(query, 25).catch(() => none),
                searchPosts(query, 25, undefined, sort).catch(() => none),
                searchFeeds(query, 25).catch(() => none),
            ]);
            if (run !== searchRunRef.current) return;
            setSearchResults({ users: uniqueBy(users.items as User[], (u) => u.id), posts: uniqueBy(posts.items as Post[], (p) => p.uri), feeds: uniqueBy(feeds.items as any[], (f) => f.uri) });
            setSearchCursors({ users: users.cursor, posts: posts.cursor, feeds: feeds.cursor });
            const counted = await addCounts(users.items);
            if (run === searchRunRef.current) setSearchResults((prev) => ({ ...prev, users: counted }));
        } catch (e) { console.error("Search failed", e); }
        finally { if (run === searchRunRef.current) setIsSearching(false); }
    }, [isAuthenticated]);

    /** Search for `query`: its results show (and it goes in the history when `remember`). */
    const submitSearch = (query: string, remember = true) => {
        const q = query.trim();
        setSubmittedQuery(q);
        setSearchQuery(q);
        searchResultsRef.current?.scrollTo({ top: 0 });
        if (q) {
            setSearchResults({ users: [], feeds: [], posts: [] });
            if (remember) addSearchHistory({ kind: q.startsWith('#') ? 'tag' : 'term', q });
            inputRef.current?.blur();
        }
        executeSearch(q, searchSort);
    };
    const changeSort = (sort: SearchSort) => {
        setSearchSort(sort);
        searchResultsRef.current?.scrollTo({ top: 0 });
        executeSearch(submittedQuery, sort);
    };
    const openSearchUser = (user: User) => { rememberUser(user); onUserClick?.(user); };
    /** The viewer's post (opened, or swiped to) plays at once, like a feed's next post (owner 2026-12-17). */
    const playViewerPost = () => { storeSetPaused(false); storeSetUserPaused(false); };
    /** A post from the results opens here, in Search, and scrolls through the other posts found. */
    const openSearchPost = (post: Post) => {
        playViewerPost();
        const i = Math.max(0, foundPosts.findIndex((p) => p.uri === post.uri));
        setViewerSource('search');
        setActiveExploreViewIndex(i);
        setSelectedExploreIndex(i);
        setSelectedSearchPost(post);
    };
    const searchLinks = {
        onTag: (tag: string) => submitSearch(tag),
        onHandle: (handle: string) => { getProfile(handle).then((u) => { if (u) openSearchUser(u); }).catch(() => {}); },
    };

    useEffect(() => {
        if (!isAuthenticated) return;

        if (explorePosts.length === 0 && !isLoadingExplore) fetchExploreContent();
        if (realProtocolTrends.length === 0) fetchProtocolTrends();

        if (discoverFeeds.length <= 3) {
            setFeedsError(null);
            getPopularFeeds(undefined, 50).then(res => {
                if (res.feeds.length > 0) {
                    setDiscoverFeeds(res.feeds);
                    setDiscoverFeedsCursor(res.cursor);
                }
            }).catch(() => {
                setFeedsError("Failed to load feeds");
            });
        }
    }, [isAuthenticated, explorePosts.length, realProtocolTrends.length, discoverFeeds.length]); // Added dependencies for useEffect

    // Opening Explore with nothing in it (the first load came back empty or failed) loads it again,
    // with fresh tries; a load still running in the background is replaced.
    useEffect(() => {
        if (isOnScreen && activeTab === 'EXPLORE' && isAuthenticated && explorePosts.length === 0) fetchExploreContent();
    }, [isOnScreen, activeTab, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps -- only when it comes on screen

    // Use explorePosts directly without re-sorting to ensure stability during infinite scroll
    const hiddenPostUris = useHiddenPostUris();
    const isSessionHidden = useSessionHides();
    // Explore mixes feeds from all over the network: the account's moderation applies,
    // and posts it would cover with a warning are left out of the grid.
    const moderationOpts = useModerationOpts(isAuthenticated);
    const gridPosts = useMemo(() => {
        return explorePosts.filter(p => {
            if (!p || hiddenPostUris.has(p.uri) || isSessionHidden(p)) return false;
            const moderation = moderateLocalPost(p, moderationOpts);
            return !moderation.filter && !moderation.warning && !p.contentWarning;
        });
    }, [explorePosts, hiddenPostUris, isSessionHidden, moderationOpts]);

    /** The search's posts as shown (hidden posts and what moderation filters left out). */
    const foundPosts = useMemo(
        () => searchResults.posts.filter((p) => !hiddenPostUris.has(p.uri) && !isSessionHidden(p) && !moderateLocalPost(p, moderationOpts).filter),
        [searchResults.posts, hiddenPostUris, isSessionHidden, moderationOpts]);
    const viewerPosts = viewerSource === 'search' ? foundPosts : gridPosts;
    useImagePreload(viewerPosts, activeExploreViewIndex, 10);

    useEffect(() => {
        if (isSearchMode && inputRef.current) setTimeout(() => inputRef.current?.focus(), 100);
    }, [isSearchMode]);

    useEffect(() => {
        if (shouldFocusSearch) {
            setIsSearchMode(true);
            onSearchFocusHandled?.();
        }
    }, [shouldFocusSearch, onSearchFocusHandled]);

    // Scroll jump when Explore overlay opens — fires before browser paint
    React.useLayoutEffect(() => {
        if (selectedExploreIndex === null) {
            hasInitialJumpedRef.current = false;
            return;
        }
        if (hasInitialJumpedRef.current) return;
        hasInitialJumpedRef.current = true;

        const el = exploreFeedOverlayRef.current;
        if (!el) return;

        const jump = () => {
            // clientHeight may still be 0 if the container just mounted — use window.innerHeight as fallback
            const h = el.clientHeight || window.innerHeight;
            el.scrollTop = selectedExploreIndex * h;
        };

        // Set immediately (before paint) …
        jump();
        // … and confirm via rAF to survive any browser scroll-restore or reflow
        const raf = requestAnimationFrame(jump);
        return () => cancelAnimationFrame(raf);
    }, [selectedExploreIndex]);

    useEffect(() => {
        if (externalSearchQuery) {
            setIsSearchMode(true);
            submitSearch(externalSearchQuery);
            onExternalSearchHandled?.();
        }
    }, [externalSearchQuery, onExternalSearchHandled]);

    const checkLatency = async () => {
        const start = performance.now();
        try {
            // Use resolveHandle instead of getProfile for a faster, lighter check
            await agent.resolveHandle({ handle: 'bsky.app' });
        } catch (e) {
            // If resolving standard handle fails, network might be down
        }
        const end = performance.now();
        return Math.round(end - start);
    };

    // While Trends is on screen: actions per second from the live stream (records created), the
    // last 24 h (read once an hour, kept on this device), servers/accounts and the latency.
    const isTrendsOnScreen = !!isOnScreen && activeTab === 'TRENDS';
    useEffect(() => {
        if (!isTrendsOnScreen) return;
        let created = 0;
        let ws: WebSocket | null = null;
        try {
            ws = new WebSocket(JETSTREAM);
            ws.onmessage = (m) => { if (isCreate(m.data)) created++; };
        } catch { /* no live number */ }
        // A 3 s window keeps the number steady without hiding real changes.
        const window: number[] = [];
        const tick = setInterval(() => {
            window.push(created);
            created = 0;
            if (window.length > 3) window.shift();
            if (window.length === 3) setNetworkNow(window.reduce((a, b) => a + b, 0) / 3);
        }, 1000);
        let alive = true;
        loadNetworkDay((list) => { if (alive) setNetworkDay(list); }).catch(() => { /* the chart says it is reading */ });
        getNetworkHosts().then((h) => { if (alive) setNetworkHosts(h); }).catch(() => { /* shows --- */ });
        const ping = async () => { if (isAuthenticated) { const ms = await checkLatency(); if (alive) setLatency(ms); } };
        ping();
        const latencyTimer = setInterval(ping, 10000);
        return () => {
            alive = false;
            clearInterval(tick);
            clearInterval(latencyTimer);
            try { ws?.close(); } catch { /* already closed */ }
        };
    }, [isTrendsOnScreen, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleTabClick = (tab: SubTab) => {
        if (activeTab === tab) {
            if (tab === 'EXPLORE') {
                if (selectedExploreIndex !== null) setSelectedExploreIndex(null);
                else exploreScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }
            if (tab === 'FEEDS') feedsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            if (tab === 'TRENDS') trendsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            if (tab === 'PEOPLE') peopleScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            onTabChange(tab);
        }
    };

    const handleLoadMoreFeeds = async () => {
        if (feedsTopic !== ALL_FEEDS_ID) {
            const current = topicFeeds;
            const topic = EXPLORE_TOPICS.find(t => t.id === feedsTopic);
            if (isLoadingMoreFeeds || !current?.cursor || !topic || !isAuthenticated) return;
            const id = topicFeedsLoadRef.current;
            setIsLoadingMoreFeeds(true);
            try {
                const res = await getTopicFeeds([], topic.label, current.cursor);
                if (id !== topicFeedsLoadRef.current) return;
                setTopicFeeds(prev => {
                    if (!prev) return prev;
                    const seen = new Set([...prev.featured, ...prev.popular].map(f => f.uri));
                    const more = res.popular.filter(f => !seen.has(f.uri));
                    return { ...prev, popular: [...prev.popular, ...more], cursor: more.length ? res.cursor : undefined };
                });
            } catch (e) { console.error('Failed to load more topic feeds', e); }
            finally { setIsLoadingMoreFeeds(false); }
            return;
        }
        if (isLoadingMoreFeeds || !discoverFeedsCursor || !isAuthenticated) return;
        setIsLoadingMoreFeeds(true);
        try {
            const res = await getPopularFeeds(discoverFeedsCursor, 50);
            if (res.feeds.length > 0) {
                setDiscoverFeeds(prev => [...prev, ...res.feeds]);
                setDiscoverFeedsCursor(res.cursor);
            } else setDiscoverFeedsCursor(undefined);
        } catch (e) { console.error("Failed to load more feeds", e); }
        finally { setIsLoadingMoreFeeds(false); }
    };

    const handleLoadMoreExplore = useCallback(async () => {
        if (isExploreLoadingMore || isLoadingExplore || !exploreCursor || !isAuthenticated) return;
        const id = exploreLoadIdRef.current;
        setIsExploreLoadingMore(true);
        try {
            const page = await loadExplorePage(feedsFor(exploreTopic, topicChoices.mix), exploreCursorsRef.current, exploreSeenRef.current);
            if (id !== exploreLoadIdRef.current) return;
            exploreCursorsRef.current = page.cursors;
            if (page.posts.length) setExplorePosts(prev => [...prev, ...page.posts]);
            setExploreCursor(page.hasMore ? 'more' : undefined);
        } catch (e) {
            console.error(e);
            if (id === exploreLoadIdRef.current) setExploreCursor(undefined);
        } finally {
            setIsExploreLoadingMore(false);
        }
    }, [isExploreLoadingMore, isLoadingExplore, exploreCursor, isAuthenticated, exploreTopic, topicChoices.mix]);

    const onExploreScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        // The glow behind the header scrolls away with the content.
        if (exploreGlowRef.current) exploreGlowRef.current.style.translate = `0 ${-scrollTop}px`;
        // Pre-emptive load when near bottom (800px)
        if (scrollHeight - scrollTop - clientHeight < 800) {
            handleLoadMoreExplore();
        }
    }, [handleLoadMoreExplore]);

    useEffect(() => {
        if (isAuthenticated && feedsTopic !== ALL_FEEDS_ID) loadTopicFeeds(feedsTopic, true);
    }, [isAuthenticated, feedsTopic, loadTopicFeeds]);
    // The grid belongs to the Feeds tab: it closes when the tab, the search or another page takes over.
    useEffect(() => {
        if (activeTab !== 'FEEDS' || isSearchMode || !isOnScreen) setIsFeedsTopicsOpen(false);
    }, [activeTab, isSearchMode, isOnScreen]);
    const closeFeedsTopics = useCallback(() => setIsFeedsTopicsOpen(false), []);
    const chooseFeedsTopic = (id: string) => {
        setIsFeedsTopicsOpen(false);
        if (id === feedsTopic) return;
        setFeedsTopic(id);
        saveFeedsTopic(id);
        feedsScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    const isTopicFeeds = feedsTopic !== ALL_FEEDS_ID;
    const featuredFeeds = isTopicFeeds ? (topicFeeds?.featured ?? []) : discoverFeeds.slice(0, 4);
    // Popular: most subscribers first (owner 2026-12-07); a feed's likes are its subscribers.
    const popularFeeds = [...(isTopicFeeds ? (topicFeeds?.popular ?? []) : discoverFeeds.slice(4))]
        .sort((a, b) => (Number(b.subscribers) || 0) - (Number(a.subscribers) || 0));
    const moreFeedsCursor = isTopicFeeds ? topicFeeds?.cursor : discoverFeedsCursor;
    const feedsLoading = isTopicFeeds && !topicFeeds && !topicFeedsError;
    const showFeedsError = isTopicFeeds ? topicFeedsError && !topicFeeds : !!feedsError && discoverFeeds.length <= 3;

    const onFeedsScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop - clientHeight < 600) {
            handleLoadMoreFeeds();
        }
    }, [handleLoadMoreFeeds]);


    useEffect(() => {
        const sentinel = exploreSentinelRef.current;
        if (!sentinel) return;
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && !isExploreLoadingMore && exploreCursor) {
                handleLoadMoreExplore();
            }
        }, { threshold: 0.1 });
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [selectedExploreIndex, isExploreLoadingMore, exploreCursor, handleLoadMoreExplore]);

    const fetchProtocolTrends = async () => {
        if (isFetchingTrends || !agent.did || !isAuthenticated) return;
        setIsFetchingTrends(true);
        try {
            // getTrends: each trend with its post count, status, category, start and who posts.
            const res = await agent.app.bsky.unspecced.getTrends({ limit: 25 });
            setRealProtocolTrends(res?.data?.trends ?? []);
        } catch (e) {
            setRealProtocolTrends([]);
        } finally { setIsFetchingTrends(false); }
    };

    useEffect(() => {
        if (activeTab === 'TRENDS' && realProtocolTrends.length === 0 && !isFetchingTrends) {
            fetchProtocolTrends();
        }
    }, [activeTab]);

    const handleLoadMoreSearchResults = async (type: 'USERS' | 'FEEDS' | 'POSTS') => {
        if (isLoadingMore[type.toLowerCase() as keyof typeof isLoadingMore] || !isAuthenticated) return;
        const cursor = searchCursors[type.toLowerCase() as keyof typeof searchCursors];
        if (!cursor) return;
        setIsLoadingMore(prev => ({ ...prev, [type.toLowerCase()]: true }));
        try {
            if (type === 'USERS') {
                const res = await searchUsers(submittedQuery, 25, cursor);
                const counted = await addCounts(res.items);
                setSearchResults(prev => ({ ...prev, users: uniqueBy([...prev.users, ...counted], (u) => u.id) }));
                setSearchCursors(prev => ({ ...prev, users: res.cursor }));
            } else if (type === 'POSTS') {
                const res = await searchPosts(submittedQuery, 25, cursor, searchSort);
                setSearchResults(prev => ({ ...prev, posts: uniqueBy([...prev.posts, ...res.items], (p) => p.uri) }));
                setSearchCursors(prev => ({ ...prev, posts: res.cursor }));
            } else if (type === 'FEEDS') {
                const res = await searchFeeds(submittedQuery, 25, cursor);
                setSearchResults(prev => ({ ...prev, feeds: uniqueBy([...prev.feeds, ...res.items], (f) => f.uri) }));
                setSearchCursors(prev => ({ ...prev, feeds: res.cursor }));
            }
        } catch (e) { console.error(`Load more ${type} failed`, e); }
        finally { setIsLoadingMore(prev => ({ ...prev, [type.toLowerCase()]: false })); }
    };

    const handleSearchResultsScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop - clientHeight < 200) {
            if (searchCategory === 'USERS') handleLoadMoreSearchResults('USERS');
            else if (searchCategory === 'POSTS' || searchCategory === 'ALL') handleLoadMoreSearchResults('POSTS');
            else if (searchCategory === 'FEEDS') handleLoadMoreSearchResults('FEEDS');
        }
    };

    const isFeedSaved = (feedUri: string) => savedFeeds?.some(f => f.uri === feedUri);

    const SectionHeader = ({ title, count, isCollapsed, onToggleCollapse, onSeeAll }: any) => {
        const handleToggle = (e?: React.MouseEvent) => {
            if (onToggleCollapse) {
                e?.stopPropagation();
                onToggleCollapse();
            }
        };
        const getAccentColor = () => {
            if (title === 'Featured') return 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.5)]';
            if (title === 'Popular') return 'bg-fuchsia-500 shadow-[0_0_10px_rgba(217,70,239,0.5)]';
            if (title.includes('Feed')) return 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.5)]';
            if (title.includes('Community')) return 'bg-violet-500 shadow-[0_0_10px_rgba(139,92,246,0.5)]';
            if (title.includes('Public')) return 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.5)]';
            return 'bg-white/50';
        };
        const accentClass = getAccentColor();
        return (
            <div
                onClick={onToggleCollapse ? handleToggle : undefined}
                className={`sticky top-[52px] z-[40] bg-[#050505]/80 backdrop-blur-2xl border-b border-white/5 py-2.5 px-3 flex items-center justify-between transition-all duration-300 ${onToggleCollapse ? 'cursor-pointer active:bg-[#111]/80' : ''}`}
            >
                <div className="flex items-center gap-3">
                    <div className={`w-1 h-3.5 rounded-full ${accentClass}`} />
                    <h3 className="text-[11px] font-black text-white uppercase tracking-[0.15em] drop-shadow-sm">{title}</h3>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-white/10 text-gray-300 font-mono tracking-tight">{count}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    {onSeeAll && <button onClick={(e) => { e.stopPropagation(); onSeeAll(); }} className="text-[9px] font-bold text-blue-400 hover:text-blue-300 uppercase tracking-wider mr-2 transition-colors">See All</button>}
                    {onToggleCollapse && (
                        <button onClick={handleToggle} className="w-7 h-7 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-all border border-white/5">
                            {isCollapsed ? <Icons.ChevronDown size={14} /> : <Icons.ChevronUp size={14} />}
                        </button>
                    )}
                </div>
            </div>
        );
    };

    // People the account's moderation leaves out of lists (blocks, a "hide" label), like Bluesky.
    const foundUsers = useMemo(() => searchResults.users.filter((u) => !isProfileFiltered(u, moderationOpts)), [searchResults.users, moderationOpts]);
    const shownResults = useMemo(() => {
        const posts = foundPosts;
        if (searchCategory === 'USERS') return foundUsers.map((user) => ({ kind: 'user' as const, user }));
        if (searchCategory === 'FEEDS') return searchResults.feeds.map((feed) => ({ kind: 'feed' as const, feed }));
        if (searchCategory === 'POSTS') return posts.map((post) => ({ kind: 'post' as const, post }));
        return mixResults(foundUsers, posts, searchResults.feeds);
    }, [foundUsers, searchResults.feeds, foundPosts, searchCategory]);

    const isTransparentHeader = activeTab === 'EXPLORE' && !isSearchMode;

    // overflow: clip, not just hidden: a hidden box can still be scrolled sideways (a tap on a filter left the whole page 115 px off).
    return (
        <div className="w-full h-full bg-[#050505] text-white flex flex-col relative overflow-clip">
            <div className={`absolute top-0 left-0 right-0 z-[60] h-[52px] flex items-start pt-[7px] justify-center pointer-events-none px-[57px] transition-opacity duration-300 ${isFullScreen ? 'opacity-0' : 'opacity-100'}`}>
                {/* Glass like the full profile's header: the page scrolls under it (owner 2026-12-09); the
                    panes' scroll-padding keeps what is scrolled into view below it and their sticky headers. */}
                <div data-explore-header className={`absolute inset-0 bg-[#0a0a0a]/60 backdrop-blur-xl border-b border-white/5 transition-all duration-300 pointer-events-auto ${isTransparentHeader ? 'opacity-0 !border-transparent pointer-events-none' : 'opacity-100'}`} />
                <div className={`pointer-events-auto relative z-10 h-[40px] flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl mx-auto transition-all duration-300 ${isSearchMode ? 'w-full px-2' : 'p-1 gap-1'}`}>

                    {isSearchMode ? (
                        <div className="flex items-center w-full h-full">
                            <Icons.Search size={16} className="text-gray-500 ml-2 mr-2 flex-shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && searchQuery.trim()) submitSearch(searchQuery); }}
                                enterKeyHint="search"
                                aria-label="Search"
                                placeholder="Search Bluesky"
                                className="bg-transparent text-[13px] font-bold text-white placeholder-zinc-600 focus:outline-none w-full h-full"
                            />
                            <button
                                aria-label="Close search"
                                onClick={() => {
                                    setSearchQuery('');
                                    setIsSearchMode(false);
                                    submitSearch('', false);
                                    setSearchCategory('ALL');
                                }}
                                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 text-gray-400 hover:text-white transition-colors flex-shrink-0"
                            >
                                <Icons.X size={16} />
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className={`flex items-center gap-1 h-full overflow-hidden transition-all duration-300 max-w-[240px] opacity-100`}>
                                {SUB_TABS.map((tab) => (
                                    <button key={tab} aria-label={tab.toLowerCase()} onClick={() => handleTabClick(tab)} className={`h-full rounded-full flex items-center justify-center gap-2 transition-all duration-300 whitespace-nowrap ${activeTab === tab ? 'bg-white text-black shadow-lg px-4' : 'text-white/70 w-[32px]'}`}>{tab === 'EXPLORE' ? <Icons.Compass size={18} /> : tab === 'FEEDS' ? <Icons.Grid size={18} /> : tab === 'TRENDS' ? <Icons.TrendingUp size={18} /> : <Icons.Users size={18} />}{activeTab === tab && <span className="text-[13px] font-black capitalize">{tab.toLowerCase()}</span>}</button>
                                ))}
                            </div>
                            <div className="w-[1px] h-4 bg-white/10 mx-1 flex-shrink-0" />
                            <button aria-label="Search" onClick={() => setIsSearchMode(true)} className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors flex-shrink-0 text-white/70 hover:text-white hover:bg-white/10`}>
                                <Icons.Search size={18} />
                            </button>
                        </>
                    )}
                </div>
            </div>

            <div className="flex-1 relative w-full h-full">
                <div data-search-panel className={`absolute inset-0 bg-[#050505] z-50 flex flex-col transition-all duration-300 ${isSearchMode ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible translate-y-4 pointer-events-none'}`}>
                    {!searchQuery.trim() ? (
                        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pt-[52px]">
                            <SearchHistory onSearch={(q) => submitSearch(q)} onOpenUser={(did) => {
                                const e = getSearchHistoryUser(did);
                                if (e) openSearchUser({ id: e.did, handle: e.handle, displayName: e.name, avatarUrl: e.avatar || '', followers: 0, following: 0 });
                            }} />
                        </div>
                    ) : searchQuery.trim() !== submittedQuery ? (
                        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pt-[52px]">
                            <SearchSuggestions query={searchQuery} onSearch={(q) => submitSearch(q)} onOpenUser={openSearchUser} onOpenFeed={(f) => onFeedClick?.(f)} />
                        </div>
                    ) : (
                        <div className="flex-1 min-h-0 flex flex-col relative">
                        {isSearchMode && <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} />}
                        <div
                            ref={searchResultsRef}
                            data-search-results
                            onScroll={handleSearchResultsScroll}
                            className="space-y-1.5 px-3 pb-20 overflow-y-auto no-scrollbar flex-1 scroll-container pt-[62px] scroll-pt-[60px] relative z-20 bg-[#050505]"
                            style={{ overflowAnchor: 'none', transform: isSearchMode ? pullTransform('translateY(0px)') : 'translateY(0px)', transition: pullTransitionCss }}
                            {...pullTarget}
                            {...pullHandlers}
                        >
                            {searchCategory === 'POSTS' && postsView === 'grid' ? (
                                <div data-search-grid className="grid grid-cols-3 gap-1">
                                    {shownResults.map((r) => r.kind === 'post' && <PostTile key={`p:${r.post.uri}`} post={r.post} blurred={!!r.post.contentWarning} onOpen={() => openSearchPost(r.post)} />)}
                                </div>
                            ) : shownResults.map((r) => r.kind === 'user'
                                ? <UserResult key={`u:${r.user.id}`} user={r.user} onOpen={() => openSearchUser(r.user)} />
                                : r.kind === 'feed'
                                    ? <FeedResult key={`f:${r.feed.uri}`} feed={r.feed} saved={!!isFeedSaved(r.feed.uri)} onOpen={() => onFeedClick?.(r.feed)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />
                                    : <PostResult key={`p:${r.post.uri}`} post={r.post} blurred={!!r.post.contentWarning} onOpen={() => openSearchPost(r.post)} {...searchLinks} />)}
                            {isSearching && shownResults.length === 0 && <div className="flex justify-center py-10"><Icons.Loader2 className="animate-spin text-blue-500" size={24} /></div>}
                            {!isSearching && shownResults.length === 0 && <div data-search-nothing className="pt-16 text-center text-[13px] text-gray-500">No {searchCategory === 'ALL' ? 'results' : searchCategory.toLowerCase()} for “{submittedQuery}”.</div>}
                            {(isLoadingMore.posts || isLoadingMore.users || isLoadingMore.feeds) && <div className="py-4 flex justify-center"><Icons.Loader2 className="animate-spin text-gray-500" size={16} /></div>}
                        </div>
                        {/* A soft shade rising from the dock, so the filters stand out over the results (owner 2026-12-09). */}
                        <div data-search-shade aria-hidden="true" className="absolute inset-x-0 bottom-0 h-24 z-20 pointer-events-none bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
                        <SearchFilters filter={searchCategory} onFilter={(f) => { setSearchCategory(f); searchResultsRef.current?.scrollTo({ top: 0 }); }} sort={searchSort} onSort={changeSort} view={postsView} onView={(v) => { setPostsView(v); savePostsView(v); }} />
                        </div>
                    )}
                </div>

                <ExploreGlow
                    ref={exploreGlowRef}
                    posts={gridPosts}
                    visible={isTransparentHeader && !exploreError}
                    style={{ transform: isTransparentHeader ? pullTransform() : undefined, transition: `opacity 300ms, ${pullTransitionCss}` }}
                    pullTarget={pullTarget}
                />
                <div 
                    ref={exploreScrollRef} 
                    onScroll={onExploreScroll} 
                    className={`absolute inset-0 overflow-y-auto no-scrollbar pb-32 ${activeTab === 'EXPLORE' ? 'z-10' : 'z-0 pointer-events-none'}`}
                    style={pullPaneStyle('EXPLORE', activeTab === 'EXPLORE' ? 'translateY(0px)' : 'none')}
                    {...pullTarget}
                    {...(activeTab === 'EXPLORE' ? pullHandlers : {})}
                >
                    {exploreError && gridPosts.length === 0 ? (
                        <div onClick={() => fetchExploreContent()} className="p-20 mt-20 flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform group">
                            <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:bg-red-500/20 transition-colors">
                                <Icons.WifiOff size={28} className="text-red-500" />
                            </div>
                            <div className="text-gray-400 text-sm font-bold text-center max-w-[200px] mb-5">{exploreError}</div>
                            <button className="px-6 py-2.5 bg-white/5 hover:bg-white/10 rounded-full font-bold text-[11px] text-white uppercase tracking-[0.2em] transition-colors">Try Again</button>
                        </div>
                    ) : (
                        <div data-explore-grid className="relative grid grid-cols-3 grid-flow-dense auto-rows-[128px] gap-1.5 px-1.5 pt-[52px]">
                            {isLoadingExplore && explorePosts.length === 0 ? (
                                Array.from({ length: 15 }).map((_, i) => <div key={i} className={`rounded-xl bg-white/5 animate-pulse ${exploreTileSpan(i)}`} />)
                            ) : (
                                gridPosts.map((post, i) => (
                                    <ExploreGridItem
                                        key={post.id}
                                        post={post}
                                        index={i}
                                        onClick={() => {
                                            playViewerPost();
                                            setViewerSource('explore');
                                            setActiveExploreViewIndex(i);
                                            setSelectedExploreIndex(i);
                                            setSelectedSearchPost(post);
                                        }}
                                        onSourceClick={openExploreSource}
                                    />
                                ))
                            )}
                            {!isLoadingExplore && !exploreError && gridPosts.length === 0 && (
                                <div className="col-span-3 pt-28 text-center text-[13px] text-gray-500">Nothing here right now. Pull down to try again.</div>
                            )}
                            {isExploreLoadingMore && <div className="col-span-3 py-10 flex justify-center"><Icons.Loader2 className="animate-spin text-blue-500" size={24} /></div>}
                        </div>
                    )}
                </div>

                {activeTab === 'EXPLORE' && !isSearchMode && (
                    <ExploreTopicBar topic={exploreTopic} pinned={topicChoices.pinned} order={topicChoices.order} onChoose={chooseExploreTopic} onEdit={() => setIsTopicsSheetOpen(true)} hidden={!!selectedSearchPost} />
                )}
                {activeTab === 'FEEDS' && !isSearchMode && (
                    <FeedsTopicIsland topic={feedsTopic} isOpen={isFeedsTopicsOpen} onOpen={() => setIsFeedsTopicsOpen(true)} onClose={closeFeedsTopics} onChoose={chooseFeedsTopic} />
                )}
                {/* Over the dock like every drawer: drawn at the top of the page. */}
                {createPortal(<ExploreTopicsSheet isOpen={isTopicsSheetOpen} choices={topicChoices} onChange={changeTopicChoices} onClose={() => setIsTopicsSheetOpen(false)} />, document.body)}

                <div
                    ref={feedsScrollRef}
                    onScroll={onFeedsScroll}
                    className={`absolute inset-0 scroll-pt-[96px] overflow-y-auto no-scrollbar pb-32 z-20 bg-black ${activeTab === 'FEEDS' ? '' : 'pointer-events-none'}`}
                    style={{ overflowAnchor: 'none', ...pullPaneStyle('FEEDS', 'translateY(0px)') }}
                    {...pullTarget}
                    {...(activeTab === 'FEEDS' ? pullHandlers : {})}
                >
                    {showFeedsError ? (
                        <div onClick={handleRefresh} className="p-20 mt-[92px] flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform group">
                            <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:bg-red-500/20 transition-colors">
                                <Icons.WifiOff size={28} className="text-red-500" />
                            </div>
                            <div className="text-gray-400 text-sm font-bold text-center max-w-[200px] mb-5">{feedsError || "Failed to load feeds"}</div>
                            <button className="px-6 py-2.5 bg-white/5 hover:bg-white/10 rounded-full font-bold text-[11px] text-white uppercase tracking-[0.2em] transition-colors">Try Again</button>
                        </div>
                    ) : (
                        <div className="px-3 pt-[60px] pb-2 space-y-2">
                            {feedsLoading ? (
                                <div data-feeds-loading className="pt-24 flex justify-center"><Icons.Loader2 className="animate-spin text-blue-500" size={22} /></div>
                            ) : (<>
                            <div className="animate-slide-up"><SectionHeader title="Featured" count={featuredFeeds.length} isCollapsed={!sectionVisibility.featured} onToggleCollapse={() => setSectionVisibility(prev => ({ ...prev, featured: !prev.featured }))} />{sectionVisibility.featured && <div className="space-y-1.5 mt-2 transition-all duration-300">{featuredFeeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}</div>}</div>
                            <div className="animate-slide-up" style={{ animationDelay: '0.1s' }}><SectionHeader title="Popular" count={popularFeeds.length} isCollapsed={!sectionVisibility.popular} onToggleCollapse={() => setSectionVisibility(prev => ({ ...prev, popular: !prev.popular }))} />{sectionVisibility.popular && <div className="space-y-1.5 mt-2 transition-all duration-300">{popularFeeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}{moreFeedsCursor && <div className="py-8 flex justify-center"><Icons.Loader2 className={`animate-spin text-blue-500 ${isLoadingMoreFeeds ? 'opacity-100' : 'opacity-0'}`} size={20} /></div>}</div>}</div>
                            </>)}
                        </div>
                    )}
                </div>

                {/* Pull to refresh of the visible section: every section starts under the glass header
                    (their pill goes below it). */}
                {!isSearchMode && <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} />}

                <div ref={trendsScrollRef} style={pullPaneStyle('TRENDS')} {...pullTarget} {...(activeTab === 'TRENDS' ? pullHandlers : {})} className={`absolute inset-0 scroll-pt-[100px] overflow-y-auto no-scrollbar pb-[85px] bg-[#161618] ${activeTab === 'TRENDS' ? 'z-10' : 'z-0 pointer-events-none'}`}>
                    <div className="pt-[52px] flex flex-col min-h-full">
                        <NetworkCard samples={networkDay} nowRate={networkNow} latency={latency} servers={networkHosts?.active ?? null} accounts={networkHosts?.accounts ?? null} />

                        <div className="flex-1 flex flex-col mt-2">
                            <div className="sticky top-[52px] z-30 bg-black/60 backdrop-blur-3xl border-b border-white/10 px-4 py-3 flex items-center justify-between shadow-lg">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Trending Topics</h3>
                                    <span className="flex items-center gap-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded-full text-[8px] font-black"><span className="w-1 h-1 bg-blue-500 animate-pulse rounded-full shadow-[0_0_5px_#3b82f6]" />LIVE</span>
                                </div>
                            </div>
                            <div className="flex flex-col bg-[#121214] min-h-full">
                                {isFetchingTrends ? (
                                    <div className="py-20 flex flex-col items-center justify-center gap-3 opacity-50"><Icons.Loader2 className="animate-spin text-blue-500" size={20} /><span className="text-[9px] font-black uppercase tracking-[0.2em]">Syncing Protocol Pulse...</span></div>
                                ) : realProtocolTrends.length > 0 ? (
                                    <>
                                        {realProtocolTrends.map((item, idx) => (
                                            <TrendRow key={item.topic ?? idx} item={item} rank={idx + 1} onOpen={(t) => { setSearchQuery(t.displayName || t.topic); setIsSearchMode(true); }} />
                                        ))}
                                    </>
                                ) : null}
                            </div>
                        </div>
                    </div>
                </div>

                <div ref={peopleScrollRef} data-people-pane style={pullPaneStyle('PEOPLE')} {...pullTarget} {...(activeTab === 'PEOPLE' ? pullHandlers : {})} className={`absolute inset-0 overflow-y-auto no-scrollbar pb-32 bg-[#050505] ${activeTab === 'PEOPLE' ? 'z-10' : 'z-0 pointer-events-none'}`}>
                    <ExplorePeople enabled={!!isOnScreen && isAuthenticated && activeTab === 'PEOPLE'} onUserClick={onUserClick} onOpenPack={onListInfo} />
                </div>

                {(selectedSearchPost !== null || selectedExploreIndex !== null) && (
                    <div className="absolute inset-0 z-[200] bg-black animate-slide-up overflow-hidden">
                        <div className={`absolute top-[7px] left-[60px] z-[210] flex items-center gap-1 pointer-events-auto transition-opacity duration-300 ${isFocusLocked || isFullScreen || isFullScreenHeld ? 'opacity-0 pointer-events-none' : (isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'opacity-100')}`}>
                            <button
                                onClick={() => {
                                    setSelectedSearchPost(null);
                                    setSelectedExploreIndex(null);
                                }}
                                className="w-[40px] h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-colors shadow-2xl"
                            >
                                <Icons.ChevronLeft size={20} />
                            </button>
                        </div>

                        <div
                            ref={exploreFeedOverlayRef}
                            className="w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-y-contain"
                            style={{ overflowAnchor: 'none', touchAction: 'pan-y' }}
                            onScroll={(e) => {
                                const el = e.currentTarget;
                                const currentIndex = Math.round(el.scrollTop / el.clientHeight);
                                if (currentIndex !== activeExploreViewIndex) {
                                    setActiveExploreViewIndex(currentIndex);
                                    playViewerPost();
                                }
                                if (el.scrollHeight - el.scrollTop - el.clientHeight < 800) {
                                    if (viewerSource === 'search') handleLoadMoreSearchResults('POSTS');
                                    else handleLoadMoreExplore();
                                }
                            }}
                        >
                            {viewerPosts.map((post, index) => {
                                const isVirtualVisible = Math.abs(index - activeExploreViewIndex) <= 2;
                                if (!isVirtualVisible) {
                                    return <div key={post.id} className="relative w-full h-full bg-black snap-start snap-stop-always flex-shrink-0" />;
                                }
                                return (
                                    <FeedItem
                                        key={post.id}
                                        post={post}
                                        isActive={!!isOnScreen && index === activeExploreViewIndex}
                                        isNearActive={isVirtualVisible}
                                        onUserClick={onUserClick}
                                        galleryCounterInHeader
                                    />
                                );
                            })}
                            {viewerSource === 'search' && searchCursors.posts && (
                                <div className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black">
                                    {isLoadingMore.posts ? <Icons.Loader2 className="animate-spin text-white/40" size={28} /> : <div className="w-2 h-2 rounded-full bg-white/10" />}
                                </div>
                            )}
                            {viewerSource === 'explore' && exploreCursor && !isLoadingExplore && (
                                <div ref={exploreSentinelRef} className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black">
                                    {isExploreLoadingMore
                                        ? <Icons.Loader2 className="animate-spin text-white/40" size={28} />
                                        : <div className="w-2 h-2 rounded-full bg-white/10" />}
                                </div>
                            )}
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
});

export default React.memo(SearchTab);
