import { Post, User, Feed } from '../../types';
import type { TrendItem } from './TrendCards';
import { getTrendCover, type TrendCover } from '../../services/trendCovers';
import { isSignedOut, getFeedInfo, getPopularFeeds, getTopicFeeds, getProfile, searchFeeds, searchPosts, searchUsers, agent, type FeedCard as FeedCardData } from '../../services/atp';
import { PostsNeedAccount, SearchHistory, SearchSuggestions, SearchFilters, UserResult, FeedResult, PostResult, PostTile, loadPostsView, savePostsView, type PostsView, mixResults, rememberUser, type SearchFilter, type SearchSort, type FoundSort, SEARCH_FILTERS } from './SearchResults';
import { addSearchHistory, getSearchHistory } from '../../services/searchHistory';
import { useHiddenPostUris, useModerationOpts } from '../../hooks/usePreferences';
import { useSessionHides } from '../../utils/sessionHides';
import { moderateLocalPost, isProfileFiltered } from '../../utils/moderation';
import { EXPLORE_TOPICS, MIX_ID, feedsFor, loadExplorePage, loadTopicChoices, saveTopicChoices, loadTopic, saveTopic, type FeedCursors, type TopicChoices } from '../../services/exploreTopics';
import { ExploreTopicBar, ExploreTopicsSheet, FeedsTopicIsland, ALL_FEEDS_ID } from './ExploreTopics';
import { useStoreSetters, useUIState, usePlayback } from '../../store/useAppStore';
import { useAppActions } from '../../store/appContext';
import { createPortal } from 'react-dom';
import { PageColumn, useDesktop } from '../../utils/desktop';
import { OnPage, OpenAtSideButton } from '../app/PagePlace';
import { goBack } from '../../services/backNavigation';
import { SegmentTabs } from '../shared/SegmentTabs';
import PostGlow from '../desktop/PostGlow';
import { TileBoxes, boxesAfter } from '../shared/TileBoxes';
import { BackToTop } from '../desktop/BackToTop';
import { Icons } from '../../constants';
import { ExplorePeople } from './ExplorePeople';
import { queryKeys, useTopFeedsQuery, useTopUsersQuery } from '../../hooks/useQueries';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import React, { useCallback, useContext, useEffect, useRef, useLayoutEffect, useState, forwardRef, useImperativeHandle, useMemo } from 'react';
import { TrendsPane } from './TrendsPane';
import { useBackState, useBackOverlay } from '../../hooks/useBackState';
import { useAddressPart } from '../../utils/address';
import { useFillPage } from '../../hooks/useFillPage';
import { useSwipePager } from '../../hooks/useSwipePager';
import FeedItem from '../feed/FeedItem';
import { useGestures } from '../../hooks/useGestures';
import { RefreshIndicator } from '../shared/RefreshIndicator';
import { useImagePreload } from '../../hooks/useImagePreload';
import { OUT_OF_FOCUS_CLASS, TAB_SWIPE_SETTLE_MS, TOP_BUTTON_CLASS } from '../../config';
import { animateValue, type SwipeDirection, type SubTabSwipe } from '../../hooks/useTabSwipe';
import { flushSync } from 'react-dom';
import type { DockLevels } from '../../utils/dockTap';
import { loadFeedsTopic, addCounts, uniqueBy, saveFeedsTopic } from './searchData';
import { FeedCard } from './FeedCard';
import { ExploreGlow, exploreTileSpan, ExploreGridItem } from './ExploreGrid';


const getSearchHistoryUser = (did: string) => getSearchHistory().find((e): e is Extract<ReturnType<typeof getSearchHistory>[number], { kind: 'user' }> => e.kind === 'user' && e.did === did);

export interface SearchTabHandle {
    scrollToTop: () => void;
    popState: () => boolean;
    /** A post opened from the grid or the results. */
    isPostOpen: () => boolean;
    closePost: () => void;
    /** Leaves the search, whatever post is open on the page; false when nothing was being searched. */
    stopSearching: () => boolean;
    isSearching: () => boolean;
    /** Back to the sections, whatever is open over them (big screens' menu). */
    leaveSearch: () => void;
    /** Tapping Explore in the dock again (utils/dockTap.ts). */
    dock: DockLevels;
    /** What a horizontal swipe moves inside this tab (the Explore / Feeds /
     *  Trends sections). */
    subTabMover: (direction: SwipeDirection) => SubTabSwipe;
}

type SubTab = 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE';
/** People: suggested accounts and starter packs (owner 2026-12-15, design X1). */
const SUB_TABS: SubTab[] = ['EXPLORE', 'FEEDS', 'TRENDS', 'PEOPLE'];
/** A search made from a tab opens on what that tab shows (owner 2027-01-01). */
const TAB_FILTER: Record<SubTab, SearchFilter> = { EXPLORE: 'POSTS', FEEDS: 'FEEDS', TRENDS: 'POSTS', PEOPLE: 'USERS' };
const SUB_TAB_TRANSITION = `translate ${TAB_SWIPE_SETTLE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;

interface SearchTabProps {
    isAuthenticated: boolean;
    activeTab: SubTab;
    onTabChange: (tab: SubTab) => void;
    shouldFocusSearch?: boolean;
    onSearchFocusHandled?: () => void;
    externalSearchQuery?: string;
    /** That search opens on its Posts results. */
    externalSearchPosts?: boolean;
    onExternalSearchHandled?: () => void;
    onFeedClick?: (feed: Feed) => void;
    savedFeeds?: Feed[];
    isDrawerOpen?: boolean;
    /** This page is the one on screen (the dock's Explore). */
    isOnScreen?: boolean;
    /** Its page is the one on screen; not when only its column is (big screens): the post open on it plays then. */
    isPageOnScreen?: boolean;
    /** A post is about to open: its page has to be on screen. */
    onPostOpen?: () => void;
    onPostOpenChange?: (isOpen: boolean) => void;
    /** Big screens: this page becomes a column at the right. */
    onOpenAtSide?: () => void;
}


/** Waits before Explore's first page is asked again when it came back empty. */
const EXPLORE_EMPTY_RETRY_MS = [1200, 2500, 5000];

/** The two parts of Discover → Feeds: their name in the open, which goes up with the page; once under the header, the
 *  header's own glass grows and says it small (FeedsNow; owner 2026-12-31, docs/history/design/feeds/options-5.png, "4"). */
const FEED_SECTIONS = {
    featured: { title: 'Featured', accent: 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.5)]' },
    popular: { title: 'Popular', accent: 'bg-fuchsia-500 shadow-[0_0_10px_rgba(217,70,239,0.5)]' },
};
/** How much the header grows to say it: --feeds-now in src/index.css. */
const FEEDS_NOW_HEIGHT = 28;
type FeedSection = keyof typeof FEED_SECTIONS;

const byLikes = (feeds: FeedCardData[]) => [...feeds].sort((a, b) => b.likeCount - a.likeCount);

const SectionTitle: React.FC<{ id: FeedSection; count: number }> = ({ id, count }) => (
    <div data-section-title={id} className="flex items-center gap-2.5 px-[18px] desk:px-5 pt-5 pb-1.5">
        <div className={`w-1 h-[19px] rounded-full ${FEED_SECTIONS[id].accent}`} />
        <h2 className="text-[21px] leading-7 font-extrabold tracking-tight text-white">{FEED_SECTIONS[id].title}</h2>
        <span className="text-[15px] font-semibold text-gray-400 mt-1">{count}</span>
    </div>
);

/** The part being looked at, small, at the bottom of the header. Which one: `data-feeds-now` on the header (markFeedsNow). */
const FeedsNow: React.FC<{ counts: Record<FeedSection, number> }> = ({ counts }) => (
    <div aria-hidden data-feeds-strip>
        {(Object.keys(FEED_SECTIONS) as FeedSection[]).map((id) => (
            <div key={id} data-feeds-name={id} className="flex items-center gap-2.5 px-[18px] desk:px-5">
                <div className={`w-1 h-3 rounded-full ${FEED_SECTIONS[id].accent}`} />
                <span className="text-[13px] font-bold text-white">{FEED_SECTIONS[id].title}</span>
                <span className="text-[12px] font-semibold text-gray-400">{counts[id]}</span>
            </div>
        ))}
    </div>
);

const SearchTab = forwardRef<SearchTabHandle, SearchTabProps>((
    {
        isAuthenticated,
        isOnScreen,
        isPageOnScreen = isOnScreen,
        onPostOpen,
        onPostOpenChange,
        onOpenAtSide,
        activeTab,
        onTabChange,
        shouldFocusSearch,
        onSearchFocusHandled,
        externalSearchQuery,
        externalSearchPosts,
        onExternalSearchHandled,
        onFeedClick,
        savedFeeds,
        isDrawerOpen,
    },
    ref
) => {
    const { openUser: onUserClick, openListInfo: onListInfo, openFeedInfo: onFeedInfo, toggleSaveFeed: onToggleSave, openHashtag } = useAppActions();
    const {
        setIsPaused: storeSetPaused, setIsUserPaused: storeSetUserPaused, setIsExploreTopicsOpen:
        setIsTopicsSheetOpen, setIsFeedsTopicsOpen
    } = useStoreSetters();
    const { isExploreTopicsOpen: isTopicsSheetOpen, isFeedsTopicsOpen } = useUIState();
    const { isFullScreenHeld, isFocusLocked } = usePlayback();
    const isFullScreen = isFullScreenHeld || isFocusLocked;
    const [isSearchMode, setIsSearchMode] = useState(false);
    const desktop = useDesktop();
    /** Big screens: this page is a column at the right; its posts open on the page (components/app/PagePlace.tsx). */
    const isColumn = !!useContext(PageColumn);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    /** The search whose results are shown; while the box holds something else, suggestions show. */
    const [submittedQuery, setSubmittedQuery] = useState('');
    const [searchCategory, setSearchCategory] = useState<SearchFilter>('ALL');
    const [searchSort, setSearchSort] = useState<SearchSort>('top');
    const [usersSort, setUsersSort] = useState<FoundSort>('relevance');
    const [feedsSort, setFeedsSort] = useState<FoundSort>('relevance');
    const [postsView, setPostsView] = useState<PostsView>(loadPostsView);

    const [searchResults, setSearchResults] = useState<{ users: User[], feeds: FeedCardData[], posts: Post[] }>({ users: [], feeds: [], posts: [] });
    const [searchCursors, setSearchCursors] = useState<{ users?: string, feeds?: string, posts?: string }>({});
    const [isLoadingMore, setIsLoadingMore] = useState<{ users: boolean, feeds: boolean, posts: boolean }>({ users: false, feeds: false, posts: false });

    const [realProtocolTrends, setRealProtocolTrends] = useState<TrendItem[]>([]);
    const [trendCover, setTrendCover] = useState<TrendCover | null>(null);
    const [isFetchingTrends, setIsFetchingTrends] = useState(false);


    const [discoverFeeds, setDiscoverFeeds] = useState<FeedCardData[]>([]);
    const [discoverFeedsCursor, setDiscoverFeedsCursor] = useState<string | undefined>(undefined);
    const [isLoadingMoreFeeds, setIsLoadingMoreFeeds] = useState(false);
    // Feeds tab's topic (design "D3 · Island"): All = Bluesky's popular feeds; a topic =
    // its hand-picked feeds (Featured) + the popular feeds found by its name (Popular).
    const [feedsTopic, setFeedsTopic] = useState<string>(loadFeedsTopic);
    useBackOverlay('feedsTopics', isFeedsTopicsOpen, setIsFeedsTopicsOpen);
    const [topicFeeds, setTopicFeeds] = useState<{ topic: string; featured: FeedCardData[]; popular: FeedCardData[]; cursor?: string } | null>(null);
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

    const wasOnScreenRef = useRef(false);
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
    const hasInitialJumpedRef = useRef<HTMLDivElement | null>(null);

    useBackState('searchMode', {
        kind: 'overlay', tab: 1, key: isSearchMode ? 'open' : '', value: isSearchMode ? { query: searchQuery, submitted: submittedQuery } : null,
        restore: (search) => {
            setIsSearchMode(!!search); setSearchQuery(search?.query ?? '');
            if ((search?.submitted ?? '') !== submittedQuery) submitSearch(search?.submitted ?? '', false);
        },
    });
    useAddressPart('search', isSearchMode ? submittedQuery : null);
    const isViewingPost = selectedSearchPost !== null || selectedExploreIndex !== null;
    useBackState(isColumn ? 'sidePost' : 'searchPost', {
        kind: 'overlay', tab: 1, key: isViewingPost ? 'open' : '',
        value: isViewingPost ? { post: selectedSearchPost, index: selectedExploreIndex, source: viewerSource } : null,
        restore: (viewer) => {
            if (viewer?.source) setViewerSource(viewer.source);
            if (viewer) setActiveExploreViewIndex(viewer.index ?? 0);
            setSelectedSearchPost(viewer?.post ?? null); setSelectedExploreIndex(viewer?.index ?? null);
        },
    }, true);
    useEffect(() => onPostOpenChange?.(isViewingPost), [isViewingPost, onPostOpenChange]);

    useSwipePager(exploreFeedOverlayRef, isViewingPost, isColumn);

    // Sections sit side by side in one strip and slide horizontally, all of them always drawn: whatever is on screen at any
    // instant is a section, also when another tab is chosen half way. Hiding the ones out of sight, or bringing a far one in
    // from the side, left the page black for some frames (owner 2026-12-31, twice).
    const subTabIndex = SUB_TABS.indexOf(activeTab);
    const placeOf = (i: number, at: number) => `${(i - at) * 100}% 0`;
    const paneStyle = (tab: SubTab, extraTransition = ''): React.CSSProperties => ({
        translate: placeOf(SUB_TABS.indexOf(tab), subTabIndex),
        transition: [extraTransition, SUB_TAB_TRANSITION].filter(Boolean).join(', '),
        // The section behind the search isn't drawn where it is see-through: big screens and columns.
        ...((desktop || isColumn) && isSearchMode ? { visibility: 'hidden' } : {}),
    });

    // The loading signs of the sections out of sight stop once the slide ends (owner 2026-12-29, the app's speed;
    // `[data-pane-resting]`, src/index.css); a swipe or a tap on another one starts them again.
    const restTurn = useRef(0);
    const allPanes = () => [exploreScrollRef.current, feedsScrollRef.current, trendsScrollRef.current, peopleScrollRef.current];
    const wakePanes = (...which: number[]) => {
        restTurn.current++;
        allPanes().forEach((pane, i) => { if (pane) pane.toggleAttribute('data-pane-resting', !which.includes(i)); });
    };
    const restPanes = (at: number) => {
        const turn = ++restTurn.current;
        const slides = allPanes().flatMap((pane) => pane?.getAnimations() ?? []).filter((a) => (a as CSSTransition).transitionProperty === 'translate');
        void Promise.allSettled(slides.map((a) => a.finished)).then(() => {
            if (turn === restTurn.current) allPanes().forEach((pane, i) => { if (pane && i !== at) pane.dataset.paneResting = ''; });
        });
    };
    const lastSubTabRef = useRef(subTabIndex);
    React.useLayoutEffect(() => {
        wakePanes(lastSubTabRef.current, subTabIndex);
        lastSubTabRef.current = subTabIndex;
        restPanes(subTabIndex);
    }, [subTabIndex]); // eslint-disable-line react-hooks/exhaustive-deps -- both only read refs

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
            const panes = allPanes();
            if (panes.some((pane) => !pane)) return null;
            const transitions = panes.map((pane) => pane!.style.transition);
            const width = panes[0]!.clientWidth;
            wakePanes(subTabIndex, target);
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
                        pane!.style.translate = placeOf(i, final);
                    });
                    if (go) onTabChange(SUB_TABS[target]);
                    else restPanes(subTabIndex);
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
                allPanes()[subTabIndex]?.scrollTo({ top: 0, behavior: 'smooth' });
            }
        },
        leaveSearch: () => {
            setSelectedSearchPost(null);
            setSelectedExploreIndex(null);
            if (isSearchMode) closeSearch();
        },
        isSearching: () => isSearchMode,
        stopSearching: () => { if (!isSearchMode) return false; closeSearch(); return true; },
        isPostOpen: () => selectedSearchPost !== null || selectedExploreIndex !== null,
        closePost: () => { setSelectedSearchPost(null); setSelectedExploreIndex(null); },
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
            await Promise.all([executeSearch(submittedQuery, searchSort), ranked?.refetch()]);
        } else if (activeTab === 'EXPLORE') {
            await fetchExploreContent();
        } else if (activeTab === 'FEEDS' && feedsTopic !== ALL_FEEDS_ID) {
            await loadTopicFeeds(feedsTopic, false);
        } else if (activeTab === 'FEEDS') {
            setFeedsError(null);
            try {
                const feeds = await getPopularFeeds(undefined);
                setDiscoverFeeds(feeds.feeds || []);
                setDiscoverFeedsCursor(feeds.cursor);
            } catch {
                setFeedsError("Failed to load feeds");
            }
        } else if (activeTab === 'TRENDS') {
            await fetchProtocolTrends();
        } else if (activeTab === 'PEOPLE') {
            // Only the first page of each: the others come again as they are reached.
            await Promise.all([queryKeys.suggestedPeople(), queryKeys.suggestedStarterPacks()].map((queryKey) => {
                queryClient.setQueryData<InfiniteData<unknown, unknown>>(queryKey, (d) => d && { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) });
                return queryClient.refetchQueries({ queryKey });
            }));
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
        } catch (e) {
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
            const none = { items: [] as never[], cursor: undefined as string | undefined };
            const [users, posts, feeds] = await Promise.all([
                searchUsers(query, 25).catch(() => none),
                searchPosts(query, 25, undefined, sort).catch(() => none),
                searchFeeds(query, 25).catch(() => none),
            ]);
            if (run !== searchRunRef.current) return;
            setSearchResults({ users: uniqueBy(users.items as User[], (u) => u.id), posts: uniqueBy(posts.items as Post[], (p) => p.uri), feeds: uniqueBy(feeds.items as FeedCardData[], (f) => f.uri) });
            setSearchCursors({ users: users.cursor, posts: posts.cursor, feeds: feeds.cursor });
            const counted = await addCounts(users.items);
            if (run === searchRunRef.current) setSearchResults((prev) => ({ ...prev, users: counted }));
        } catch (e) { console.error("Search failed", e); }
        finally { if (run === searchRunRef.current) setIsSearching(false); }
    }, [isAuthenticated]);

    /** The search opened from a tab of this page. */
    const startSearch = () => { setIsSearchMode(true); setSearchCategory(TAB_FILTER[activeTab]); };
    const closeSearch = () => {
        setSearchQuery('');
        setIsSearchMode(false);
        submitSearch('', false);
        setSearchCategory('ALL');
    };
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
    /** A trend's posts, in the view used last (cards or gallery; owner 2026-12-31). */
    const openTrend = (trend: TrendItem) => {
        setIsSearchMode(true);
        setSearchCategory('POSTS');
        submitSearch(trend.displayName || trend.topic);
    };
    const openSearchUser = (user: User) => { rememberUser(user); onUserClick?.(user); };
    /** The viewer's post (opened, or swiped to) plays at once, like a feed's next post (owner 2026-12-17). */
    const playViewerPost = () => { storeSetPaused(false); storeSetUserPaused(false); };
    /** A post from the results opens here, in Search, and scrolls through the other posts found. */
    const openSearchPost = (post: Post) => {
        playViewerPost();
        onPostOpen?.();
        const i = Math.max(0, foundPosts.findIndex((p) => p.uri === post.uri));
        setViewerSource('search');
        setActiveExploreViewIndex(i);
        setSelectedExploreIndex(i);
        setSelectedSearchPost(post);
    };
    const searchLinks = {
        onTagClick: openHashtag,
        onHandleClick: (handle: string) => { getProfile(handle).then((u) => { if (u) openSearchUser(u); }).catch(() => {}); },
    };

    useEffect(() => {
        if (!isAuthenticated) return;

        if (explorePosts.length === 0 && !isLoadingExplore) fetchExploreContent();
        if (realProtocolTrends.length === 0) fetchProtocolTrends();

        if (discoverFeeds.length <= 3) {
            setFeedsError(null);
            getPopularFeeds(undefined).then(res => {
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

    // Before it is drawn: opened from the menu, Discover's tabs aren't seen first. A post open here makes way.
    React.useLayoutEffect(() => {
        if (shouldFocusSearch) {
            // Opened from the menu: on what the tab shows if the page was already on screen; from elsewhere, everything.
            if (!isSearchMode) setSearchCategory(wasOnScreenRef.current ? TAB_FILTER[activeTab] : 'ALL');
            setIsSearchMode(true);
            setSelectedSearchPost(null);
            setSelectedExploreIndex(null);
            onSearchFocusHandled?.();
        }
    }, [shouldFocusSearch, onSearchFocusHandled]);
    useEffect(() => { wasOnScreenRef.current = !!isOnScreen; }, [isOnScreen]);

    // Scroll jump when Explore overlay opens — fires before browser paint
    React.useLayoutEffect(() => {
        if (selectedExploreIndex === null) {
            hasInitialJumpedRef.current = null;
            return;
        }
        if (hasInitialJumpedRef.current === exploreFeedOverlayRef.current) return;
        const wasThere = hasInitialJumpedRef.current !== null;
        hasInitialJumpedRef.current = exploreFeedOverlayRef.current;

        const el = exploreFeedOverlayRef.current;
        if (!el) return;

        const jump = () => {
            // clientHeight may still be 0 if the container just mounted — use window.innerHeight as fallback
            const h = el.clientHeight || window.innerHeight;
            // Drawn again somewhere else (a resized window): the post it was on.
            el.scrollTop = (wasThere ? activeExploreViewIndex : selectedExploreIndex) * h;
        };

        // Set immediately (before paint) …
        jump();
        // … and confirm via rAF to survive any browser scroll-restore or reflow
        const raf = requestAnimationFrame(jump);
        return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedExploreIndex, isColumn]);

    useEffect(() => {
        if (externalSearchQuery) {
            setIsSearchMode(true);
            // A post open here (its hashtag was tapped) makes way for the results; back brings it back.
            setSelectedSearchPost(null);
            setSelectedExploreIndex(null);
            setSearchCategory(externalSearchPosts ? 'POSTS' : 'ALL');
            submitSearch(externalSearchQuery);
            onExternalSearchHandled?.();
        }
    }, [externalSearchQuery, externalSearchPosts, onExternalSearchHandled]);

    const handleTabClick = (tab: SubTab) => {
        if (activeTab === tab) {
            if (tab === 'EXPLORE' && selectedExploreIndex !== null) setSelectedExploreIndex(null);
            else allPanes()[subTabIndex]?.scrollTo({ top: 0, behavior: 'smooth' });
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
                keepFeedsPlace();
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
            const res = await getPopularFeeds(discoverFeedsCursor);
            if (res.feeds.length > 0) {
                keepFeedsPlace();
                setDiscoverFeeds(prev => uniqueBy([...prev, ...res.feeds], (f) => f.uri));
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

    const exploreBarRef = useRef<HTMLDivElement>(null);
    const onExploreScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        // The glow behind the header scrolls away with the content.
        if (exploreGlowRef.current) exploreGlowRef.current.style.translate = `0 ${-scrollTop}px`;
        exploreBarRef.current?.toggleAttribute('data-at-top', scrollTop <= 2);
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
    // Most likes first (owner 2026-12-07 and 2026-12-31); a topic's hand-picked ones keep their order.
    const featuredFeeds = isTopicFeeds ? (topicFeeds?.featured ?? []) : byLikes(discoverFeeds.slice(0, 4));
    const popularFeeds = byLikes(isTopicFeeds ? (topicFeeds?.popular ?? []) : discoverFeeds.slice(4));
    const moreFeedsCursor = isTopicFeeds ? topicFeeds?.cursor : discoverFeedsCursor;
    const feedsLoading = isTopicFeeds && !topicFeeds && !topicFeedsError;
    const showFeedsError = isTopicFeeds ? topicFeedsError && !topicFeeds : !!feedsError && discoverFeeds.length <= 3;

    /** Tells the header which part's title has gone under it (by hand: the page is not drawn again while it scrolls). */
    const markFeedsNow = useCallback(() => {
        const bar = exploreBarRef.current, pane = feedsScrollRef.current;
        if (!bar || !pane) return;
        const header = bar.parentElement!.getBoundingClientRect().bottom; // As it is at rest: the glass grows out of it.
        let now = '';
        pane.querySelectorAll<HTMLElement>('[data-section-title]').forEach((title) => {
            // The first one leaves under the header; the next ones, under the header with the small name.
            if (title.getBoundingClientRect().bottom < header + (now ? FEEDS_NOW_HEIGHT + 8 : 8)) now = title.dataset.sectionTitle!;
        });
        if ((bar.dataset.feedsNow || '') !== now) bar.dataset.feedsNow = now;
    }, []);
    useEffect(markFeedsNow, [markFeedsNow, activeTab, feedsTopic, feedsLoading, popularFeeds.length]);

    // More feeds take their place by likes, some of them above what is on screen: that stays where it is.
    const feedsAnchorRef = useRef<{ card: Element; top: number } | null>(null);
    const keepFeedsPlace = () => {
        const pane = feedsScrollRef.current, header = exploreBarRef.current?.getBoundingClientRect().bottom ?? 0;
        const card = pane && pane.scrollTop > 0 ? Array.from(pane.querySelectorAll('[data-feed-card]')).find((el) => el.getBoundingClientRect().top >= header) : undefined;
        feedsAnchorRef.current = card ? { card, top: card.getBoundingClientRect().top } : null;
    };
    useLayoutEffect(() => {
        const anchor = feedsAnchorRef.current;
        feedsAnchorRef.current = null;
        if (anchor?.card.isConnected && feedsScrollRef.current) feedsScrollRef.current.scrollTop += anchor.card.getBoundingClientRect().top - anchor.top;
    }, [popularFeeds.length]);

    const onFeedsScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        markFeedsNow();
        if (scrollHeight - scrollTop - clientHeight < 600) {
            handleLoadMoreFeeds();
        }
    };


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
        if (isFetchingTrends || (!agent.did && !isSignedOut()) || !isAuthenticated) return;
        setIsFetchingTrends(true);
        try {
            // getTrends: each trend with its post count, status, category, start and who posts.
            const res = await agent.app.bsky.unspecced.getTrends({ limit: 25 });
            const trends = res?.data?.trends ?? [];
            // Both at once, so nothing moves when the picture comes. Without it (or too slow) there is simply none.
            const cover = trends[0] ? await getTrendCover(trends[0]).catch(() => null) : null;
            setRealProtocolTrends(trends);
            setTrendCover(cover);
        } catch {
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

    /** In order of followers / likes the list comes whole: no more pages. */
    const isRanked = (searchCategory === 'USERS' && usersSort === 'top') || (searchCategory === 'FEEDS' && feedsSort === 'top');
    const searchMore = searchCategory === 'USERS' ? 'USERS' : searchCategory === 'FEEDS' ? 'FEEDS' : 'POSTS';
    const searchMoreKey = searchMore.toLowerCase() as 'users' | 'feeds' | 'posts';
    const isSearchShown = !!isOnScreen && isSearchMode && !!submittedQuery && searchQuery.trim() === submittedQuery;
    useFillPage(searchResultsRef, {
        next: isSearchShown && !isRanked && !isSearching && !isLoadingMore[searchMoreKey] && searchCursors[searchMoreKey] ? [submittedQuery, searchSort, searchMore, searchCursors[searchMoreKey]].join('|') : undefined,
        count: searchResults[searchMoreKey].length,
        load: () => handleLoadMoreSearchResults(searchMore),
    });
    useFillPage(feedsScrollRef, {
        next: isOnScreen && !isSearchMode && activeTab === 'FEEDS' && !isLoadingMoreFeeds && moreFeedsCursor ? `${feedsTopic}|${moreFeedsCursor}` : undefined,
        count: popularFeeds.length,
        load: handleLoadMoreFeeds,
    });
    useFillPage(exploreScrollRef, {
        next: isOnScreen && !isSearchMode && activeTab === 'EXPLORE' && !isLoadingExplore && !isExploreLoadingMore && exploreCursor ? `${exploreTopic}|${explorePosts.length}` : undefined,
        count: explorePosts.length,
        load: handleLoadMoreExplore,
    });

    const handleSearchResultsScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (!isRanked && scrollHeight - scrollTop - clientHeight < 200) {
            if (searchCategory === 'USERS') handleLoadMoreSearchResults('USERS');
            else if (searchCategory === 'POSTS' || searchCategory === 'ALL') handleLoadMoreSearchResults('POSTS');
            else if (searchCategory === 'FEEDS') handleLoadMoreSearchResults('FEEDS');
        }
    };

    const isFeedSaved = (feedUri: string) => !isSignedOut() && savedFeeds?.some(f => f.uri === feedUri);

    // People the account's moderation leaves out of lists (blocks, a "hide" label), like Bluesky.
    const foundUsers = useMemo(() => searchResults.users.filter((u) => !isProfileFiltered(u, moderationOpts)), [searchResults.users, moderationOpts]);
    const showsGallery = searchCategory === 'POSTS' && postsView === 'grid';
    const topUsers = useTopUsersQuery(submittedQuery, isSearchShown && searchCategory === 'USERS' && usersSort === 'top');
    const topFeeds = useTopFeedsQuery(submittedQuery, isSearchShown && searchCategory === 'FEEDS' && feedsSort === 'top');
    /** The list in order of followers / likes, when it is the one chosen. */
    const ranked = searchCategory === 'USERS' && usersSort === 'top' ? topUsers : searchCategory === 'FEEDS' && feedsSort === 'top' ? topFeeds : null;
    const isFinding = ranked ? ranked.isFetching : isSearching;
    const shownResults = useMemo(() => {
        const posts = foundPosts;
        if (searchCategory === 'USERS' && usersSort === 'top') return (topUsers.data ?? []).filter((u) => !isProfileFiltered(u, moderationOpts)).map((user) => ({ kind: 'user' as const, user }));
        if (searchCategory === 'FEEDS' && feedsSort === 'top') return (topFeeds.data ?? []).map((feed) => ({ kind: 'feed' as const, feed }));
        if (searchCategory === 'USERS') return foundUsers.map((user) => ({ kind: 'user' as const, user }));
        if (searchCategory === 'FEEDS') return searchResults.feeds.map((feed) => ({ kind: 'feed' as const, feed }));
        if (searchCategory === 'POSTS') return posts.map((post) => ({ kind: 'post' as const, post }));
        return mixResults(foundUsers, posts, searchResults.feeds);
    }, [foundUsers, searchResults.feeds, foundPosts, searchCategory, usersSort, feedsSort, topUsers.data, topFeeds.data, moderationOpts]);

    /** Bluesky doesn't search posts for people without an account. */
    const lacksPosts = isSignedOut() && (searchCategory === 'POSTS' || searchCategory === 'ALL');

    const isGlowShown = activeTab === 'EXPLORE' && !isSearchMode;

    // overflow: clip, not just hidden: a hidden box can still be scrolled sideways (a tap on a filter left the whole page 115 px off).
    return (
        <div className="w-full h-full bg-[#050505] desk-glass-over column-clear text-white flex flex-col relative overflow-clip desk:rounded-[28px] desk:border desk:border-white/10">
            <div data-bar-controls className={`absolute top-0 left-0 right-0 z-[60] h-[calc(52px+var(--sat))] flex items-start pt-[calc(7px+var(--sat))] justify-center pointer-events-none px-[57px] desk:px-4 desk:gap-3 transition-opacity duration-300 ${isFullScreen ? 'opacity-0' : 'opacity-100'}`}>
                {/* Glass like the full profile's header: the page scrolls under it (owner 2026-12-09); the
                    panes' scroll-padding keeps what is scrolled into view below it and their sticky headers. */}
                {/* A lit edge and a soft shadow (`data-bar-edge`); on Explore it
                    comes in once the page is scrolled (owner 2026-12-29). `data-at-top` is changed by hand (onExploreScroll). */}
                <div className="absolute inset-0 pointer-events-auto" />
                <div aria-hidden data-clock-shade />
                <div ref={exploreBarRef} data-explore-header data-at-top="" data-see-through={isGlowShown || undefined} data-feeds={(activeTab === 'FEEDS' && !isSearchMode) || undefined} data-bar-edge="on" className="absolute inset-0 border-b border-white/5 pointer-events-none">
                    <div data-bar-blur />
                    {activeTab === 'FEEDS' && !isSearchMode && <FeedsNow counts={{ featured: featuredFeeds.length, popular: popularFeeds.length }} />}
                </div>
                {desktop && (
                    <div className="pointer-events-auto relative z-10 flex-shrink-0">
                        <SegmentTabs label="Discover" active={isSearchMode ? '' : activeTab} onChange={(id) => { if (isSearchMode) closeSearch(); if (!isSearchMode || id !== activeTab) handleTabClick(id as SubTab); }}
                            tabs={SUB_TABS.map((tab) => ({ id: tab, label: tab[0] + tab.slice(1).toLowerCase(), icon: tab === 'EXPLORE' ? Icons.Compass : tab === 'FEEDS' ? Icons.Grid : tab === 'TRENDS' ? Icons.TrendingUp : Icons.Users }))} />
                    </div>
                )}
                <div data-tight-text className={`pointer-events-auto relative z-10 h-[40px] flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl transition-all duration-300 ${desktop ? 'flex-1 min-w-0 px-2' : `mx-auto ${isSearchMode ? 'w-full px-2' : 'p-1 gap-1'}`}`}>

                    {isSearchMode || desktop ? (
                        <div className="flex items-center w-full h-full">
                            <Icons.Search size={16} className="text-gray-500 ml-2 mr-2 flex-shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onFocus={() => { if (!isSearchMode) startSearch(); }}
                                onKeyDown={(e) => { if (e.key === 'Enter' && searchQuery.trim()) submitSearch(searchQuery); }}
                                enterKeyHint="search"
                                aria-label="Search"
                                placeholder="Search Bluesky"
                                className="bg-transparent text-[13px] font-bold text-white placeholder-zinc-600 focus:outline-none w-full h-full"
                            />
                            {isSearchMode && <button
                                aria-label="Close search"
                                onClick={closeSearch}
                                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 text-gray-400 hover:text-white transition-colors flex-shrink-0"
                            >
                                <Icons.X size={16} />
                            </button>}
                        </div>
                    ) : (
                        <>
                            <div className={`flex items-center gap-1 h-full overflow-hidden transition-all duration-300 max-w-[240px] opacity-100`}>
                                {SUB_TABS.map((tab) => (
                                    <button key={tab} aria-label={tab.toLowerCase()} onClick={() => handleTabClick(tab)} className={`h-full rounded-full flex items-center justify-center gap-2 transition-all duration-300 whitespace-nowrap ${activeTab === tab ? 'bg-white text-black shadow-lg px-4' : 'text-white/70 w-[32px]'}`}>{tab === 'EXPLORE' ? <Icons.Compass size={18} /> : tab === 'FEEDS' ? <Icons.Grid size={18} /> : tab === 'TRENDS' ? <Icons.TrendingUp size={18} /> : <Icons.Users size={18} />}{activeTab === tab && <span className="text-[13px] font-black capitalize">{tab.toLowerCase()}</span>}</button>
                                ))}
                            </div>
                            <div className="w-[1px] h-4 bg-white/10 mx-1 flex-shrink-0" />
                            <button aria-label="Search" onClick={startSearch} className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors flex-shrink-0 text-white/70 hover:text-white hover:bg-white/10`}>
                                <Icons.Search size={18} />
                            </button>
                        </>
                    )}
                </div>
                {onOpenAtSide && <OpenAtSideButton onClick={onOpenAtSide} className="pointer-events-auto relative z-10" />}
            </div>

            <div className="flex-1 relative w-full h-full">
                <div data-search-panel className={`absolute inset-0 bg-[#050505] desk:bg-transparent column-clear z-50 flex flex-col transition-all duration-300 ${isSearchMode ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible translate-y-4 pointer-events-none'}`}>
                    {!searchQuery.trim() ? (
                        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pt-[calc(52px+var(--sat))] desk:px-[max(0px,calc(50%-340px))]">
                            <SearchHistory onSearch={(q) => submitSearch(q)} onOpenUser={(did) => {
                                const e = getSearchHistoryUser(did);
                                if (e) openSearchUser({ id: e.did, handle: e.handle, displayName: e.name, avatarUrl: e.avatar || '', followers: 0, following: 0 });
                            }} />
                        </div>
                    ) : searchQuery.trim() !== submittedQuery ? (
                        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pt-[calc(52px+var(--sat))] desk:px-[max(0px,calc(50%-340px))]">
                            <SearchSuggestions query={searchQuery} onSearch={(q) => submitSearch(q)} onUserClick={openSearchUser} onOpenFeed={(f) => onFeedClick?.(f)} />
                        </div>
                    ) : (
                        <div className="flex-1 min-h-0 flex flex-col relative">
                        {isSearchMode && <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} />}
                        <div
                            ref={searchResultsRef}
                            data-search-results
                            onScroll={handleSearchResultsScroll}
                            className={`space-y-1.5 px-3 ${showsGallery ? 'desk:px-4' : 'desk:px-[max(12px,calc(50%-340px))]'} pb-20 overflow-y-auto no-scrollbar flex-1 scroll-container pt-[calc(62px+var(--sat))] scroll-pt-[calc(60px+var(--sat))] relative z-20 bg-[#050505] desk:bg-transparent column-clear`}
                            style={{ overflowAnchor: 'none', transform: isSearchMode ? pullTransform('translateY(0px)') : 'translateY(0px)', transition: pullTransitionCss }}
                            {...pullTarget} data-pull-pane
                            {...pullHandlers}
                        >
                            {showsGallery ? (
                                <div data-search-grid className="grid grid-cols-3 desk:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1 desk:gap-2">
                                    {shownResults.map((r) => r.kind === 'post' && <PostTile key={`p:${r.post.uri}`} post={r.post} blurred={!!r.post.contentWarning} onOpen={() => openSearchPost(r.post)} />)}
                                    {(isLoadingMore.posts || (isSearching && !shownResults.length)) && <TileBoxes count={shownResults.length ? boxesAfter(shownResults.length, desktop) : desktop ? 24 : 12} className="aspect-[3/4] rounded-lg" />}
                                </div>
                            ) : shownResults.map((r) => r.kind === 'user'
                                ? <UserResult key={`u:${r.user.id}`} user={r.user} onOpen={() => openSearchUser(r.user)} />
                                : r.kind === 'feed'
                                    ? <FeedResult key={`f:${r.feed.uri}`} feed={r.feed} saved={!!isFeedSaved(r.feed.uri)} onOpen={() => onFeedClick?.(r.feed)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />
                                    : <PostResult key={`p:${r.post.uri}`} post={r.post} blurred={!!r.post.contentWarning} onOpen={() => openSearchPost(r.post)} {...searchLinks} />)}
                            {isFinding && shownResults.length === 0 && !showsGallery && <div className="flex justify-center py-10"><Icons.Loader2 className="animate-spin text-blue-500" size={24} /></div>}
                            {ranked?.isError && shownResults.length === 0 && !isFinding && (
                                <div className="pt-16 flex flex-col items-center gap-3 text-[13px] text-gray-500">
                                    Couldn’t load these results.
                                    <button onClick={() => ranked.refetch()} className="h-9 px-4 rounded-full bg-white/10 border border-white/15 text-white text-[12.5px] font-bold">Try again</button>
                                </div>
                            )}
                            {lacksPosts && !isFinding && <PostsNeedAccount />}
                            {!isFinding && !ranked?.isError && shownResults.length === 0 && !lacksPosts && <div className="pt-16 text-center text-[13px] text-gray-500">No {searchCategory === 'ALL' ? 'results' : searchCategory.toLowerCase()} for “{submittedQuery}”.</div>}
                            {(isLoadingMore.posts || isLoadingMore.users || isLoadingMore.feeds) && !showsGallery && <div className="py-4 flex justify-center"><Icons.Loader2 className="animate-spin text-gray-500" size={16} /></div>}
                        </div>
                        {/* A soft shade rising from the dock, so the filters stand out over the results (owner 2026-12-09). */}
                        <div data-search-shade aria-hidden="true" className="absolute inset-x-0 bottom-0 h-24 z-20 pointer-events-none bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
                        <SearchFilters filter={searchCategory} onFilter={(f) => { setSearchCategory(f); searchResultsRef.current?.scrollTo({ top: 0 }); }} sort={searchSort} onSort={changeSort}
                            foundSort={searchCategory === 'FEEDS' ? feedsSort : usersSort} onFoundSort={(s) => { (searchCategory === 'FEEDS' ? setFeedsSort : setUsersSort)(s); searchResultsRef.current?.scrollTo({ top: 0 }); }}
                            view={postsView} onView={(v) => { setPostsView(v); savePostsView(v); }} />
                        </div>
                    )}
                </div>

                {!desktop && <ExploreGlow
                    ref={exploreGlowRef}
                    posts={gridPosts}
                    visible={isGlowShown && !exploreError}
                    style={{ transform: isGlowShown ? pullTransform() : undefined, transition: `opacity 300ms, ${pullTransitionCss}` }}
                    pullTarget={pullTarget}
                />}
                <div 
                    ref={exploreScrollRef} inert={activeTab !== 'EXPLORE'}
                    onScroll={onExploreScroll} 
                    className={`absolute inset-0 overflow-y-auto no-scrollbar pb-32 ${activeTab === 'EXPLORE' ? 'z-10' : 'z-0 pointer-events-none'}`}
                    style={pullPaneStyle('EXPLORE', activeTab === 'EXPLORE' ? 'translateY(0px)' : 'none')}
                    {...pullTarget} data-pull-pane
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
                        <div data-explore-grid className="relative grid grid-cols-3 grid-flow-dense auto-rows-[128px] gap-1.5 px-1.5 pt-[calc(52px+var(--sat))] desk:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] desk:auto-rows-[170px] desk:gap-2 desk:px-4 desk:pt-[calc(62px+var(--sat))]">
                            {isLoadingExplore && explorePosts.length === 0 ? (
                                <TileBoxes count={desktop ? 30 : 15} className={(i) => `rounded-xl ${exploreTileSpan(i)}`} />
                            ) : (
                                gridPosts.map((post, i) => (
                                    <ExploreGridItem
                                        key={post.id}
                                        post={post}
                                        index={i}
                                        onClick={() => {
                                            playViewerPost();
                                            onPostOpen?.();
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
                                <div className="col-span-3 desk:col-span-full pt-28 text-center text-[13px] text-gray-500">Nothing here right now. Pull down to try again.</div>
                            )}
                            {isExploreLoadingMore && <TileBoxes count={desktop ? 20 : 12} className={(i) => `rounded-xl ${exploreTileSpan(gridPosts.length + i)}`} />}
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
                    ref={feedsScrollRef} inert={activeTab !== 'FEEDS'}
                    onScroll={onFeedsScroll}
                    className={`absolute inset-0 scroll-pt-[calc(96px+var(--sat))] overflow-y-auto no-scrollbar pb-32 z-20 bg-black desk:bg-transparent column-clear ${activeTab === 'FEEDS' ? '' : 'pointer-events-none'}`}
                    style={{ overflowAnchor: 'none', ...pullPaneStyle('FEEDS', 'translateY(0px)') }}
                    {...pullTarget} data-pull-pane
                    {...(activeTab === 'FEEDS' ? pullHandlers : {})}
                >
                    {showFeedsError ? (
                        <div onClick={handleRefresh} className="p-20 mt-[calc(92px+var(--sat))] flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform group">
                            <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:bg-red-500/20 transition-colors">
                                <Icons.WifiOff size={28} className="text-red-500" />
                            </div>
                            <div className="text-gray-400 text-sm font-bold text-center max-w-[200px] mb-5">{feedsError || "Failed to load feeds"}</div>
                            <button className="px-6 py-2.5 bg-white/5 hover:bg-white/10 rounded-full font-bold text-[11px] text-white uppercase tracking-[0.2em] transition-colors">Try Again</button>
                        </div>
                    ) : (
                        <div className="pt-[calc(52px+var(--sat))] pb-2">
                            {feedsLoading ? (
                                <div className="pt-24 flex justify-center"><Icons.Loader2 className="animate-spin text-blue-500" size={22} /></div>
                            ) : (<>
                            <div className="animate-slide-up"><SectionTitle id="featured" count={featuredFeeds.length} /><div className="space-y-1.5 mt-2 transition-all duration-300 px-3 desk:px-4 desk:grid desk:grid-cols-[repeat(auto-fill,minmax(min(420px,100%),1fr))] desk:gap-2 desk:space-y-0 pb-2 desk:pb-3 col:pb-3">{featuredFeeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}</div></div>
                            <div className="animate-slide-up" style={{ animationDelay: '0.1s' }}><SectionTitle id="popular" count={popularFeeds.length} /><div className="space-y-1.5 mt-2 transition-all duration-300 px-3 desk:px-4 desk:grid desk:grid-cols-[repeat(auto-fill,minmax(min(420px,100%),1fr))] desk:gap-2 desk:space-y-0">{popularFeeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}{moreFeedsCursor && <div className="py-8 flex justify-center"><Icons.Loader2 className={`animate-spin text-blue-500 ${isLoadingMoreFeeds ? 'opacity-100' : 'opacity-0'}`} size={20} /></div>}</div></div>
                            </>)}
                        </div>
                    )}
                </div>

                {/* Pull to refresh of the visible section: every section starts under the glass header
                    (their pill goes below it). */}
                {!isSearchMode && <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} />}

                <div ref={trendsScrollRef} inert={activeTab !== 'TRENDS'} style={pullPaneStyle('TRENDS')} {...pullTarget} data-pull-pane {...(activeTab === 'TRENDS' ? pullHandlers : {})} className={`absolute inset-0 scroll-pt-[calc(52px+var(--sat))] overflow-y-auto no-scrollbar pb-[100px] desk:px-4 bg-[#0e0e11] desk:bg-transparent column-clear ${activeTab === 'TRENDS' ? 'z-10' : 'z-0 pointer-events-none'}`}>
                    <TrendsPane
                        isLoading={isFetchingTrends}
                        trends={realProtocolTrends}
                        cover={trendCover}
                        onOpenTrend={openTrend}
                    />
                </div>

                <div ref={peopleScrollRef} inert={activeTab !== 'PEOPLE'} data-people-pane style={pullPaneStyle('PEOPLE')} {...pullTarget} data-pull-pane {...(activeTab === 'PEOPLE' ? pullHandlers : {})} className={`absolute inset-0 overflow-y-auto no-scrollbar pb-32 desk:pt-1.5 desk:px-3 bg-[#050505] desk:bg-transparent column-clear ${activeTab === 'PEOPLE' ? 'z-10' : 'z-0 pointer-events-none'}`}>
                    <ExplorePeople enabled={!!isOnScreen && isAuthenticated && activeTab === 'PEOPLE'} onUserClick={onUserClick} onOpenPack={onListInfo} />
                </div>

                {desktop && <BackToTop scroller={activeScrollRef} overPill={isSearchMode || activeTab === 'EXPLORE' || activeTab === 'FEEDS'} />}

                {(selectedSearchPost !== null || selectedExploreIndex !== null) && (<OnPage>
                    <div className="post-view post-tall absolute inset-0 z-[200] bg-black animate-slide-up desk:animate-[desk-in_180ms_ease-out] overflow-hidden">
                        {(desktop || isColumn) && <PostGlow frame />}
                        <div className={`absolute top-[calc(7px+var(--sat))] left-[60px] desk:left-3 desk:top-3 z-[210] flex items-center gap-1 pointer-events-auto transition-opacity duration-300 ${isFocusLocked || isFullScreen || isFullScreenHeld ? 'opacity-0 pointer-events-none' : (isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'opacity-100')}`}>
                            <button
                                onClick={() => {
                                    // Back to the page it was opened over.
                                    if (isColumn && goBack()) return;
                                    setSelectedSearchPost(null);
                                    setSelectedExploreIndex(null);
                                }}
                                aria-label="Back"
                                className={TOP_BUTTON_CLASS}
                            >
                                <Icons.ChevronLeft size={20} />
                            </button>
                        </div>

                        <div
                            ref={exploreFeedOverlayRef}
                            className="post-stage relative w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-y-contain"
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
                                    return <div key={post.id} className="relative w-full h-full bg-black desk:bg-transparent snap-start snap-stop-always flex-shrink-0" />;
                                }
                                return (
                                    <FeedItem
                                        key={post.id}
                                        post={post}
                                        isActive={!!isPageOnScreen && index === activeExploreViewIndex}
                                        isNearActive={isVirtualVisible}
                                        onUserClick={onUserClick}
                                        onTagClick={openHashtag}
                                        galleryCounterInHeader
                                    />
                                );
                            })}
                            {viewerSource === 'search' && searchCursors.posts && (
                                <div className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black desk:bg-transparent">
                                    {isLoadingMore.posts ? <Icons.Loader2 className="animate-spin text-white/40" size={28} /> : <div className="w-2 h-2 rounded-full bg-white/10" />}
                                </div>
                            )}
                            {viewerSource === 'explore' && exploreCursor && !isLoadingExplore && (
                                <div ref={exploreSentinelRef} className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black desk:bg-transparent">
                                    {isExploreLoadingMore
                                        ? <Icons.Loader2 className="animate-spin text-white/40" size={28} />
                                        : <div className="w-2 h-2 rounded-full bg-white/10" />}
                                </div>
                            )}
                        </div>
                    </div>
                </OnPage>)}

            </div>
        </div>
    );
});

export default React.memo(SearchTab);
