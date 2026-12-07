// ... imports
const GRAPH_POINTS = 40;

import { Post, User } from '../types';
import UserHandle from './UserHandle';
import { getFeedInfo, getPopularFeeds, getTopicFeeds, getProfile, searchFeeds, searchPosts, searchUsers, agent, getTimeline } from '../services/atp';
import { useFollowMutation, useUnfollowMutation } from '../hooks/useQueries';
import { useHiddenPostUris, useModerationOpts } from '../hooks/usePreferences';
import { moderateLocalPost } from '../utils/moderation';
import { EXPLORE_TOPICS, MIX_ID, feedsFor, loadExplorePage, loadTopicChoices, saveTopicChoices, loadTopic, saveTopic, type FeedCursors, type TopicChoices } from '../services/exploreTopics';
import { ExploreTopicBar, ExploreTopicsSheet, FeedsTopicIsland, ALL_FEEDS_ID } from './ExploreTopics';
import { useAppStore } from '../store/useAppStore';
import { createPortal } from 'react-dom';
import { Icons, MOCK_ALL_FEEDS, MOCK_RECENT_SEARCHES, linkifyText } from '../constants';
import React, { useCallback, useEffect, useRef, useState, forwardRef, useImperativeHandle, useMemo } from 'react';
import { useBackState, useBackOverlay } from '../hooks/useBackState';
import { useSwipePager } from '../hooks/useSwipePager';
import FeedItem from './FeedItem';
import { TextPostThumbnail } from './TextPostThumbnail';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { useImagePreload } from '../hooks/useImagePreload';
import { OUT_OF_FOCUS_CLASS, TAB_SWIPE_SETTLE_MS } from '../config';
import type { SwipeDirection, SubTabSwipe } from '../hooks/useTabSwipe';
import type { DockLevels } from '../utils/dockTap';

// ... interfaces

export interface SearchTabHandle {
    scrollToTop: () => void;
    popState: () => boolean;
    /** Tapping Explore in the dock again (utils/dockTap.ts). */
    dock: DockLevels;
    /** What a horizontal swipe moves inside this tab (the Explore / Feeds /
     *  Trends sections). */
    subTabMover: (direction: SwipeDirection) => SubTabSwipe;
}

type SubTab = 'EXPLORE' | 'FEEDS' | 'TRENDS';
const SUB_TABS: SubTab[] = ['EXPLORE', 'FEEDS', 'TRENDS'];
const SUB_TAB_TRANSITION = `translate ${TAB_SWIPE_SETTLE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;

interface SearchTabProps {
    isAuthenticated: boolean;
    onOpenMenu?: () => void;
    onOpenNotifications?: () => void;
    activeTab: 'EXPLORE' | 'FEEDS' | 'TRENDS';
    onTabChange: (tab: 'EXPLORE' | 'FEEDS' | 'TRENDS') => void;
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
        const id = localStorage.getItem(FEEDS_TOPIC_KEY);
        if (id && EXPLORE_TOPICS.some(t => t.id === id)) return id;
    } catch { /* storage blocked */ }
    return ALL_FEEDS_ID;
};
const saveFeedsTopic = (id: string) => { try { localStorage.setItem(FEEDS_TOPIC_KEY, id); } catch { /* storage blocked */ } };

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

const UserResultCard: React.FC<{ user: User, onClick: () => void }> = ({ user, onClick }) => {
    const [isFollowing, setIsFollowing] = useState(!!user.viewer?.following);
    const [isLoading, setIsLoading] = useState(false);
    const followMutation = useFollowMutation();
    const unfollowMutation = useUnfollowMutation();

    const handleFollow = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isLoading) return;
        setIsLoading(true);
        try {
            if (isFollowing) {
                if (user.viewer?.following) await unfollowMutation.mutateAsync(user.viewer.following);
                setIsFollowing(false);
            } else {
                const res = await followMutation.mutateAsync(user.id);
                setIsFollowing(true);
                if (res && res.uri) user.viewer = { ...user.viewer, following: res.uri };
            }
        } catch (err) {
            console.error("Follow error", err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div onClick={onClick} className="flex items-center gap-3 p-2 bg-white/5 border border-white/5 rounded-xl hover:bg-white/10 transition-all group cursor-pointer active:scale-[0.98]">
            <img src={user.avatarUrl} className="w-11 h-11 rounded-full border border-white/10 object-cover" alt="" />
            <div className="flex-1 min-w-0">
                <h4 className="text-[13px] font-bold text-white truncate tracking-tight">{user.displayName}</h4>
                <div className="transform scale-[0.8] origin-left opacity-90 -mt-1">
                    <UserHandle handle={user.handle} />
                </div>
            </div>
            <button
                onClick={handleFollow}
                disabled={isLoading}
                className={`px-4 py-1.5 text-[10px] font-black rounded-full transition-all active:scale-95 ${isFollowing ? 'bg-white/10 text-white border border-white/20' : 'bg-white text-black hover:bg-gray-200'}`}
            >
                {isLoading ? '...' : (isFollowing ? 'Following' : 'Follow')}
            </button>
        </div>
    );
};

const PostResultCard: React.FC<{ post: Post, onClick: () => void, onUserClick?: (u: User) => void }> = ({ post, onClick, onUserClick }) => {
    const handleAvatarClick = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onUserClick) {
            try {
                const fullProfile = await getProfile(post.author.id);
                onUserClick(fullProfile || post.author);
            } catch {
                onUserClick(post.author);
            }
        }
    };

    return (
        <div onClick={onClick} className="bg-white/5 border border-white/5 rounded-xl p-2 flex gap-3 group hover:bg-white/10 transition-all cursor-pointer active:scale-[0.99] h-18 items-center overflow-hidden">
            {post.imageUrl && (
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-gray-800 flex-shrink-0 relative border border-white/5">
                    <img src={post.thumbUrl || post.imageUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt="" />
                    {post.videoUrl && <div className="absolute inset-0 flex items-center justify-center bg-black/20"><Icons.Play size={12} filled className="text-white" /></div>}
                </div>
            )}
            <div className="flex-1 min-w-0 flex-col justify-center gap-0.5 flex">
                <div className="flex items-center gap-1.5 leading-none mb-0.5">
                    <img onClick={handleAvatarClick} src={post.author.avatarUrl} className="w-3.5 h-3.5 rounded-full border border-white/10 object-cover cursor-pointer hover:scale-110 transition-transform" alt="" />
                    <div onClick={handleAvatarClick} className="text-[10px] font-bold text-blue-400 truncate cursor-pointer hover:underline">@{post.author.handle.split('.')[0]}</div>
                    <span className="text-[8px] text-gray-500 font-bold ml-auto">{post.createdAt}</span>
                </div>
                <p className="text-[12px] text-gray-300 leading-snug line-clamp-2 font-medium">
                    {linkifyText(post.text)}
                </p>
            </div>
        </div>
    );
};

const PostGalleryItem: React.FC<{ post: Post, onClick: () => void }> = ({ post, onClick }) => {
    const [hasError, setHasError] = useState(false);

    if (hasError || (!post.imageUrl && !post.videoUrl)) return (
        <div onClick={onClick} className="relative aspect-[3/4] bg-[#111] overflow-hidden rounded-lg border border-white/5 group cursor-pointer active:scale-[0.98] flex flex-col p-3">
            <TextPostThumbnail text={post.text} className="absolute inset-0 z-0" />
        </div>
    );

    return (
        <div onClick={onClick} className="relative aspect-[3/4] bg-gray-900 overflow-hidden rounded-lg border border-white/5 group cursor-pointer active:scale-[0.98]">
            <img
                src={post.thumbUrl || post.imageUrl}
                className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
                alt=""
                onError={() => setHasError(true)}
            />
            {post.videoUrl && (
                <div className="absolute top-1.5 right-1.5 p-1 rounded bg-black/50 backdrop-blur-sm border border-white/10">
                    <Icons.Play size={10} filled className="text-white" />
                </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2">
                <p className="text-[10px] text-white font-bold line-clamp-2 leading-tight">{post.text}</p>
            </div>
        </div>
    );
};

const Sparkline: React.FC<{ data?: number[]; color?: string; thickness?: number }> = ({ data = [], color, thickness = 2.5 }) => (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={`w-full h-full fill-none stroke-[${thickness}px] ${color || "stroke-blue-500"} opacity-100`}>
        <path d={`M0 ${30 - (data[0] / 100) * 30} ${data.map((v, i) => `L ${(i / (data.length - 1 || 1)) * 100} ${30 - (v / 100) * 30}`).join(' ')}`} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
);

const ProtocolWordCloud: React.FC<{ trends: any[], onWordClick: (word: string) => void }> = ({ trends, onWordClick }) => (
    <div className="w-full h-full flex flex-wrap content-center justify-center gap-2 p-4">
        {trends.map((t, i) => (
            <button key={i} onClick={() => onWordClick(t.topic || t.text)} className="text-xs font-bold text-white/60 hover:text-white bg-white/5 px-2 py-1 rounded-lg transition-colors">{t.topic || t.text}</button>
        ))}
    </div>
);

const StatCard: React.FC<{
    label: string,
    value: string,
    subLabel: string,
    icon: any,
    colorClass: string
}> = ({ label, value, subLabel, icon: Icon, colorClass }) => (
    <div className="bg-[#09090b] border border-white/10 rounded-2xl p-2.5 flex flex-col justify-between h-[64px] relative overflow-hidden group hover:border-white/20 transition-all shadow-lg">
        <div className={`absolute -right-4 -top-4 w-20 h-20 ${colorClass.replace('text-', 'bg-')}/10 blur-[40px] rounded-full group-hover:scale-125 transition-transform duration-700 pointer-events-none`} />

        <div className="relative z-10 flex justify-between items-start">
            <span className="text-[8px] font-bold text-zinc-600 uppercase tracking-wider">{label}</span>
            <Icon size={12} className={`${colorClass} opacity-80 group-hover:scale-110 transition-transform duration-500`} strokeWidth={2.5} />
        </div>
        <div className="relative z-10">
            <div className="text-[16px] font-black text-white leading-none tracking-tight mb-0.5">{value}</div>
            <div className={`text-[7px] font-bold uppercase tracking-wider ${colorClass}`}>{subLabel}</div>
        </div>
    </div>
);

/** E6 mosaic (owner 2026-12-07): a big 2 × 2 tile on the left, then one on the right, every 12 tiles. */
/**
 * Explore's "ambient light" (design "H2", owner 2026-12-07, docs/design/explore/options-4.png):
 * the content starts below the header, and the first photos' colors glow, blurred, behind
 * the header so its glass buttons always have color behind them. It scrolls away with
 * the content; then the content itself passes under the buttons (no extra glass band).
 */
const ExploreGlow = React.forwardRef<HTMLDivElement, { posts: Post[]; visible: boolean; style?: React.CSSProperties }>(({ posts, visible, style }, ref) => {
    const pics = posts.slice(0, 3).map(p => p.thumbUrl || p.imageUrl).filter(Boolean) as string[];
    if (!pics.length) return null;
    // Fades in and out with the header's background (300 ms) as Explore is entered / left.
    return (
        <div ref={ref} data-explore-glow data-visible={visible || undefined} aria-hidden className={`absolute top-0 inset-x-0 h-[150px] z-[5] overflow-hidden pointer-events-none transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`} style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 35%, transparent)', maskImage: 'linear-gradient(to bottom, #000 35%, transparent)', ...style }}>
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
                    className="absolute left-1.5 top-1.5 z-10 max-w-[85%] h-[18px] px-1.5 rounded-full bg-black/45 backdrop-blur-md text-[9px] font-bold text-white/90 flex items-center gap-1 active:scale-95"
                >
                    <Icons.Rss size={8} strokeWidth={3} className="shrink-0" /><span className="truncate">{source.name}</span>
                </button>
            )}
            {post.videoUrl && <Icons.Play size={11} filled className="absolute right-2 top-2 text-white drop-shadow" />}
            <div className="absolute left-1.5 right-1.5 bottom-1.5 flex items-center gap-1 text-[10px] font-bold text-white drop-shadow-lg">
                {post.author.avatarUrl
                    ? <img src={post.author.avatarUrl} alt="" className="w-[14px] h-[14px] rounded-full object-cover border border-white/40 shrink-0" loading="lazy" />
                    : <span className="w-[14px] h-[14px] rounded-full bg-gradient-to-br from-blue-500 to-violet-600 shrink-0" />}
                <span className="flex-1 min-w-0 truncate">{post.author.displayName || post.author.handle}</span>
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
    const { isFullScreenHeld, isExploreTopicsOpen: isTopicsSheetOpen, setIsExploreTopicsOpen: setIsTopicsSheetOpen, isFeedsTopicsOpen, setIsFeedsTopicsOpen } = useAppStore();
    const [isSearchMode, setIsSearchMode] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [postsViewMode, setPostsViewMode] = useState<'list' | 'gallery'>('list');
    const [searchCategory, setSearchCategory] = useState<'ALL' | 'FEEDS' | 'USERS' | 'POSTS'>('ALL');

    const [searchResults, setSearchResults] = useState<{ users: User[], feeds: any[], posts: Post[] }>({ users: [], feeds: [], posts: [] });
    const [searchCursors, setSearchCursors] = useState<{ users?: string, feeds?: string, posts?: string }>({});
    const [isLoadingMore, setIsLoadingMore] = useState<{ users: boolean, feeds: boolean, posts: boolean }>({ users: false, feeds: false, posts: false });

    const [realProtocolTrends, setRealProtocolTrends] = useState<any[]>([]);
    const [isFetchingTrends, setIsFetchingTrends] = useState(false);
    const [isDataAvailable, setIsDataAvailable] = useState(true);
    const [networkOps, setNetworkOps] = useState(0);
    // Raw ops/sec samples collected since session start (rolls at GRAPH_POINTS)
    const [networkHistory, setNetworkHistory] = useState<number[]>([]);
    const [stats, setStats] = useState({ latency: 45, pds: 814, health: 99.9 });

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

    const [exploreError, setExploreError] = useState<string | null>(null);
    const [feedsError, setFeedsError] = useState<string | null>(null);

    const inputRef = useRef<HTMLInputElement>(null);
    const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const exploreScrollRef = useRef<HTMLDivElement>(null);
    const exploreGlowRef = useRef<HTMLDivElement>(null);
    const feedsScrollRef = useRef<HTMLDivElement>(null);
    const trendsScrollRef = useRef<HTMLDivElement>(null);
    const searchResultsRef = useRef<HTMLDivElement>(null);
    const exploreFeedOverlayRef = useRef<HTMLDivElement>(null);
    const exploreSentinelRef = useRef<HTMLDivElement>(null);
    const hasInitialJumpedRef = useRef<boolean>(false);

    useBackState<any>('searchMode', {
        kind: 'overlay', tab: 1, key: isSearchMode ? 'open' : '', value: isSearchMode ? { query: searchQuery } : null,
        restore: (search) => { setIsSearchMode(!!search); setSearchQuery(search?.query ?? ''); },
    });
    const isViewingPost = selectedSearchPost !== null || selectedExploreIndex !== null;
    useBackState<any>('searchPost', {
        kind: 'overlay', tab: 1, key: isViewingPost ? 'open' : '',
        value: isViewingPost ? { post: selectedSearchPost, index: selectedExploreIndex } : null,
        restore: (viewer) => { setSelectedSearchPost(viewer?.post ?? null); setSelectedExploreIndex(viewer?.index ?? null); },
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
            if (isSearchMode || isViewingPost) return null;
            const target = subTabIndex + direction;
            if (target < 0 || target >= SUB_TABS.length) return 'edge';
            const panes = [exploreScrollRef.current, feedsScrollRef.current, trendsScrollRef.current];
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
            } else if (isSearchMode && searchQuery.trim()) {
                searchResultsRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                if (activeTab === 'EXPLORE') exploreScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                else if (activeTab === 'FEEDS') feedsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                else if (activeTab === 'TRENDS') trendsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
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
        if (isSearchMode && searchQuery.trim()) {
            await executeSearch(searchQuery);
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
        }
    };

    // Dynamic ref for gestures based on active context
    const activeScrollRef = isSearchMode ? searchResultsRef : 
                           activeTab === 'EXPLORE' ? exploreScrollRef : 
                           activeTab === 'FEEDS' ? feedsScrollRef : trendsScrollRef;

    const { pullY, isRefreshing, pullTransition, pullHandlers, refresh: refreshFromDock } = useGestures(handleRefresh, activeScrollRef);
    /** Style of the pane the pull moves (only the visible one moves). */
    const pullPaneStyle = (tab: SubTab, restTransform?: string): React.CSSProperties => {
        const active = activeTab === tab && !isSearchMode;
        return {
            transform: active && pullY > 0 ? `translateY(${pullY}px)` : restTransform,
            ...paneStyle(tab, active ? pullTransition : ''),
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

    const executeSearch = useCallback(async (query: string) => {
        if (!query.trim() || !isAuthenticated) return;
        setIsSearching(true);
        try {
            const limit = searchCategory === 'ALL' ? 5 : 25;
            let fetchedUsers: { items: User[], cursor?: string } = { items: [] };
            let fetchedPosts: { items: Post[], cursor?: string } = { items: [] };
            let fetchedFeeds: { items: any[], cursor?: string } = { items: [] };
            if (searchCategory === 'ALL' || searchCategory === 'USERS') {
                fetchedUsers = await searchUsers(query, limit);
            }
            if (searchCategory === 'ALL' || searchCategory === 'POSTS') {
                fetchedPosts = await searchPosts(query, limit);
            }
            if (searchCategory === 'ALL' || searchCategory === 'FEEDS') {
                fetchedFeeds = await searchFeeds(query, limit);
            }
            setSearchResults({ users: fetchedUsers.items, posts: fetchedPosts.items, feeds: fetchedFeeds.items });
            setSearchCursors({ users: fetchedUsers.cursor, posts: fetchedPosts.cursor, feeds: fetchedFeeds.cursor });
        } catch (e) { console.error("Search failed", e); }
        finally { setIsSearching(false); }
    }, [searchCategory, isAuthenticated]);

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

    useEffect(() => {
        if (isAuthenticated) {
            agent.resumeSession(agent.sessionManager.session).catch(console.error);
        }
    }, [isAuthenticated]);

    // Use explorePosts directly without re-sorting to ensure stability during infinite scroll
    const hiddenPostUris = useHiddenPostUris();
    // Explore mixes feeds from all over the network: the account's moderation applies,
    // and posts it would cover with a warning are left out of the grid.
    const moderationOpts = useModerationOpts(isAuthenticated);
    const gridPosts = useMemo(() => {
        return explorePosts.filter(p => {
            if (!p || hiddenPostUris.has(p.uri)) return false;
            const moderation = moderateLocalPost(p, moderationOpts);
            return !moderation.filter && !moderation.warning && !p.contentWarning;
        });
    }, [explorePosts, hiddenPostUris, moderationOpts]);

    useImagePreload(gridPosts, activeExploreViewIndex, 10);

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
            setSearchQuery(externalSearchQuery);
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

    useEffect(() => {
        let opCount = 0;
        let ws: WebSocket;
        try {
            ws = new WebSocket('wss://jetstream2.us-east.bsky.network/subscribe');
            ws.onopen = () => setIsDataAvailable(true);
            ws.onmessage = () => { opCount++; };
        } catch (e) { console.error("Could not connect to Jetstream"); }

        // Every second: record ops/sec into the rolling session history
        const tick = setInterval(() => {
            const count = opCount;
            opCount = 0;
            setNetworkOps(prev => count > 0 ? count : prev);
            setNetworkHistory(prev => {
                const next = [...prev, count];
                return next.length > GRAPH_POINTS ? next.slice(-GRAPH_POINTS) : next;
            });
        }, 1000);

        const latencyTimer = setInterval(async () => {
            if (isAuthenticated) {
                const ping = await checkLatency();
                setStats(prev => ({ ...prev, latency: ping }));
            }
        }, 10000);

        return () => {
            clearInterval(tick);
            clearInterval(latencyTimer);
            if (ws) ws.close();
        };
    }, [isAuthenticated]);

    // Normalize session history to 0-100 for the sparkline/bars, padded to GRAPH_POINTS
    const sparklineData = useMemo(() => {
        const peak = Math.max(...networkHistory, 1);
        const normalized = networkHistory.map(v => Math.round((v / peak) * 100));
        const pad = Array(Math.max(0, GRAPH_POINTS - normalized.length)).fill(0);
        return [...pad, ...normalized];
    }, [networkHistory]);

    const handleTabClick = (tab: 'EXPLORE' | 'FEEDS' | 'TRENDS') => {
        if (activeTab === tab) {
            if (tab === 'EXPLORE') {
                if (selectedExploreIndex !== null) setSelectedExploreIndex(null);
                else exploreScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }
            if (tab === 'FEEDS') feedsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            if (tab === 'TRENDS') trendsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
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
    // The grid belongs to the Feeds tab: it closes when the tab or the search takes over.
    useEffect(() => {
        if (activeTab !== 'FEEDS' || isSearchMode) setIsFeedsTopicsOpen(false);
    }, [activeTab, isSearchMode]);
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
    const islandCount = isTopicFeeds ? (topicFeeds ? topicFeeds.featured.length + topicFeeds.popular.length : null) : (discoverFeeds.length || null);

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
        if (isFetchingTrends || !agent.session || !isAuthenticated) return;
        setIsFetchingTrends(true);
        try {
            const res = await agent.app.bsky.unspecced.getTrendingTopics({
                limit: 25,
                viewer: agent.session.did,
            });
            const topics = res?.data?.topics ?? [];
            const suggested = res?.data?.suggested ?? [];
            const seen = new Set<string>();
            const merged = [...topics, ...suggested].filter(t => {
                if (seen.has(t.topic)) return false;
                seen.add(t.topic);
                return true;
            });
            setRealProtocolTrends(merged);
            setIsDataAvailable(true);
        } catch (e) {
            setRealProtocolTrends([]);
            setIsDataAvailable(true);
        } finally { setIsFetchingTrends(false); }
    };

    useEffect(() => {
        if (activeTab === 'TRENDS' && realProtocolTrends.length === 0 && !isFetchingTrends) {
            fetchProtocolTrends();
        }
    }, [activeTab]);

    useEffect(() => {
        if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        if (searchQuery.trim()) searchTimeoutRef.current = setTimeout(() => executeSearch(searchQuery), 400);
        else {
            setSearchResults({ users: [], feeds: [], posts: [] });
            setSearchCursors({});
        }
        return () => { if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current); };
    }, [searchQuery, executeSearch]);

    const handleLoadMoreSearchResults = async (type: 'USERS' | 'FEEDS' | 'POSTS') => {
        if (isLoadingMore[type.toLowerCase() as keyof typeof isLoadingMore] || !isAuthenticated) return;
        const cursor = searchCursors[type.toLowerCase() as keyof typeof searchCursors];
        if (!cursor) return;
        setIsLoadingMore(prev => ({ ...prev, [type.toLowerCase()]: true }));
        try {
            if (type === 'USERS') {
                const res = await searchUsers(searchQuery, 25, cursor);
                setSearchResults(prev => ({ ...prev, users: [...prev.users, ...res.items] }));
                setSearchCursors(prev => ({ ...prev, users: res.cursor }));
            } else if (type === 'POSTS') {
                const res = await searchPosts(searchQuery, 25, cursor);
                setSearchResults(prev => ({ ...prev, posts: [...prev.posts, ...res.items] }));
                setSearchCursors(prev => ({ ...prev, posts: res.cursor }));
            } else if (type === 'FEEDS') {
                const res = await searchFeeds(searchQuery, 25, cursor);
                setSearchResults(prev => ({ ...prev, feeds: [...prev.feeds, ...res.items] }));
                setSearchCursors(prev => ({ ...prev, feeds: res.cursor }));
            }
        } catch (e) { console.error(`Load more ${type} failed`, e); }
        finally { setIsLoadingMore(prev => ({ ...prev, [type.toLowerCase()]: false })); }
    };

    const handleSearchResultsScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop - clientHeight < 200) {
            if (searchCategory === 'USERS') handleLoadMoreSearchResults('USERS');
            else if (searchCategory === 'POSTS') handleLoadMoreSearchResults('POSTS');
            else if (searchCategory === 'FEEDS') handleLoadMoreSearchResults('FEEDS');
        }
    };

    const isFeedSaved = (feedUri: string) => savedFeeds?.some(f => f.uri === feedUri);

    const SectionHeader = ({ title, count, hasViewMode = false, isCollapsed, onToggleCollapse, onSeeAll }: any) => {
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
                className={`sticky top-0 z-[40] bg-[#050505]/80 backdrop-blur-2xl border-b border-white/5 py-2.5 px-3 flex items-center justify-between transition-all duration-300 ${onToggleCollapse ? 'cursor-pointer active:bg-[#111]/80' : ''}`}
            >
                <div className="flex items-center gap-3">
                    <div className={`w-1 h-3.5 rounded-full ${accentClass}`} />
                    <h3 className="text-[11px] font-black text-white uppercase tracking-[0.15em] drop-shadow-sm">{title}</h3>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-white/10 text-gray-300 font-mono tracking-tight">{count}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    {onSeeAll && <button onClick={(e) => { e.stopPropagation(); onSeeAll(); }} className="text-[9px] font-bold text-blue-400 hover:text-blue-300 uppercase tracking-wider mr-2 transition-colors">See All</button>}
                    {hasViewMode && !isCollapsed && (
                        <div className="flex bg-white/5 rounded-lg border border-white/10 h-7 items-center p-[2.5px] gap-0.5 mr-0.5" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => setPostsViewMode('list')} className={`h-full w-7 flex items-center justify-center rounded-md transition-all ${postsViewMode === 'list' ? 'bg-white text-black shadow-sm' : 'text-gray-500 hover:text-white'}`}><Icons.List size={11} /></button>
                            <button onClick={() => setPostsViewMode('gallery')} className={`h-full w-7 flex items-center justify-center rounded-md transition-all ${postsViewMode === 'gallery' ? 'bg-white text-black shadow-sm' : 'text-gray-500 hover:text-white'}`}><Icons.Grid size={11} /></button>
                        </div>
                    )}
                    {onToggleCollapse && (
                        <button onClick={handleToggle} className="w-7 h-7 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-all border border-white/5">
                            {isCollapsed ? <Icons.ChevronDown size={14} /> : <Icons.ChevronUp size={14} />}
                        </button>
                    )}
                </div>
            </div>
        );
    };

    const isTransparentHeader = activeTab === 'EXPLORE' && !isSearchMode;

    return (
        <div className="w-full h-full bg-[#050505] text-white flex flex-col relative overflow-hidden">
            <div className={`absolute top-0 left-0 right-0 z-[60] h-[52px] flex items-start pt-[7px] justify-center pointer-events-none px-[57px] transition-opacity duration-300 ${isFullScreen ? 'opacity-0' : 'opacity-100'}`}>
                <div className={`absolute inset-0 bg-[#0a0a0a]/90 backdrop-blur-xl border-b border-white/5 transition-all duration-300 pointer-events-auto ${isTransparentHeader ? 'opacity-0 !border-transparent pointer-events-none' : 'opacity-100'}`} />
                <div className={`pointer-events-auto relative z-10 h-[40px] flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl mx-auto transition-all duration-300 ${isSearchMode ? 'w-full px-2' : 'p-1 gap-1'}`}>

                    {isSearchMode ? (
                        <div className="flex items-center w-full h-full">
                            <Icons.Search size={16} className="text-gray-500 ml-2 mr-2 flex-shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search protocol..."
                                className="bg-transparent text-[13px] font-bold text-white placeholder-zinc-600 focus:outline-none w-full h-full"
                            />
                            <button
                                onClick={() => {
                                    setSearchQuery('');
                                    setIsSearchMode(false);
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
                                {(['EXPLORE', 'FEEDS', 'TRENDS'] as const).map((tab) => (
                                    <button key={tab} aria-label={tab.toLowerCase()} onClick={() => handleTabClick(tab)} className={`h-full rounded-full flex items-center justify-center gap-2 transition-all duration-300 whitespace-nowrap ${activeTab === tab ? 'bg-white text-black shadow-lg px-4' : 'text-white/70 w-[32px]'}`}>{tab === 'EXPLORE' ? <Icons.Compass size={18} /> : tab === 'FEEDS' ? <Icons.Grid size={18} /> : <Icons.TrendingUp size={18} />}{activeTab === tab && <span className="text-[13px] font-black capitalize">{tab.toLowerCase()}</span>}</button>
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
                <div className={`absolute top-[52px] bottom-0 left-0 right-0 bg-[#050505] z-50 flex flex-col transition-all duration-300 ${isSearchMode ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible translate-y-4 pointer-events-none'}`}>
                    {searchQuery.trim() && (
                        <div className="flex items-center gap-1 px-4 py-2 border-b border-white/5 overflow-x-auto no-scrollbar">
                            {(['ALL', 'FEEDS', 'USERS', 'POSTS'] as const).map(cat => (
                                <button key={cat} onClick={() => setSearchCategory(cat)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${searchCategory === cat ? 'bg-white text-black border-white' : 'bg-white/5 text-gray-400 border-white/5 hover:text-white'}`}>{cat}</button>
                            ))}
                        </div>
                    )}
                    {!searchQuery.trim() ? (
                        <div className="flex flex-col flex-1 px-3 space-y-5 overflow-hidden pb-4">
                            <div className="flex-shrink-0 pt-4">
                                <div className="flex justify-between items-center mb-3 px-1">
                                    <h3 className="text-[10px] font-black text-white/30 uppercase tracking-[0.2em]">Recent</h3>
                                    <button className="text-[10px] font-black text-blue-500 hover:text-blue-400 uppercase tracking-widest">Clear</button>
                                </div>
                                <div className="flex flex-wrap gap-1.5 px-0.5">
                                    {MOCK_RECENT_SEARCHES.slice(0, 5).map((term, i) => (
                                        <button key={i} onClick={() => { setSearchQuery(term); setIsSearchMode(true); }} className="px-3 py-1.5 bg-white/5 rounded-lg text-[11px] font-bold text-gray-400 hover:bg-white/10 hover:text-white border border-white/5 transition-all">{term}</button>
                                    ))}
                                </div>
                            </div>
                            <div className="flex-1 flex flex-col overflow-hidden min-h-0 relative">
                                <h3 className="text-[10px] font-black text-white/30 uppercase tracking-[0.2em] mb-2 px-1 flex-shrink-0">Protocol Pulse</h3>
                                <div className="flex-1 relative isolate overflow-hidden bg-black/5 rounded-3xl">
                                    {realProtocolTrends.length > 0 ? <ProtocolWordCloud trends={realProtocolTrends} onWordClick={(word) => setSearchQuery(word)} /> : <div className="h-full flex items-center justify-center text-gray-700 font-black text-[11px] uppercase tracking-[0.2em]">Syncing Pulse...</div>}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 min-h-0 flex flex-col relative">
                        {isSearchMode && <RefreshIndicator pullY={pullY} isRefreshing={isRefreshing} />}
                        <div
                            ref={searchResultsRef}
                            onScroll={handleSearchResultsScroll}
                            className="space-y-4 px-3 pb-24 overflow-y-auto no-scrollbar flex-1 scroll-container pt-2 relative z-20 bg-black"
                            style={{ overflowAnchor: 'none', transform: `translateY(${isSearchMode ? pullY : 0}px)`, transition: pullTransition ?? 'none' }}
                            {...pullHandlers}
                        >

                            {isSearching && searchResults.users.length === 0 && searchResults.posts.length === 0 && (<div className="flex justify-center py-10"><Icons.Loader2 className="animate-spin text-blue-500" size={24} /></div>)}
                            {(searchCategory === 'ALL' || searchCategory === 'FEEDS') && searchResults.feeds.length > 0 && (<div className="animate-slide-up"><SectionHeader title="Feed Generators" count={searchResults.feeds.length} onSeeAll={searchCategory === 'ALL' ? () => setSearchCategory('FEEDS') : undefined} /><div className="space-y-1 mt-1.5">{searchResults.feeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}{searchCategory === 'FEEDS' && isLoadingMore.feeds && <div className="py-4 flex justify-center"><Icons.Loader2 className="animate-spin text-gray-500" size={16} /></div>}</div></div>)}
                            {(searchCategory === 'ALL' || searchCategory === 'USERS') && searchResults.users.length > 0 && (<div className="animate-slide-up"><SectionHeader title="Community" count={searchResults.users.length} onSeeAll={searchCategory === 'ALL' ? () => setSearchCategory('USERS') : undefined} /><div className="space-y-1 mt-1.5">{searchResults.users.map(u => <UserResultCard key={u.id} user={u} onClick={() => onUserClick?.(u)} />)}{searchCategory === 'USERS' && isLoadingMore.users && <div className="py-4 flex justify-center"><Icons.Loader2 className="animate-spin text-gray-500" size={16} /></div>}</div></div>)}
                            {(searchCategory === 'ALL' || searchCategory === 'POSTS') && searchResults.posts.length > 0 && (<div className="animate-slide-up"><SectionHeader title="Public Posts" count={searchResults.posts.length} hasViewMode={true} onSeeAll={searchCategory === 'ALL' ? () => setSearchCategory('POSTS') : undefined} /><div className="mt-1.5">{postsViewMode === 'list' ? (<div className="space-y-1">{searchResults.posts.map(p => <PostResultCard key={p.id} post={p} onClick={() => onPostClick?.(p)} onUserClick={onUserClick} />)}</div>) : (<div className="grid grid-cols-3 gap-1">{searchResults.posts.map(p => <PostGalleryItem key={p.id} post={p} onClick={() => onPostClick?.(p)} />)}</div>)}{searchCategory === 'POSTS' && isLoadingMore.posts && <div className="py-4 flex justify-center"><Icons.Loader2 className="animate-spin text-gray-500" size={16} /></div>}</div></div>)}
                        </div>
                        </div>
                    )}
                </div>

                <ExploreGlow
                    ref={exploreGlowRef}
                    posts={gridPosts}
                    visible={isTransparentHeader && !exploreError}
                    style={{ transform: isTransparentHeader && pullY > 0 ? `translateY(${pullY}px)` : undefined, transition: `opacity 300ms${pullTransition ? `, ${pullTransition}` : ''}` }}
                />
                <div 
                    ref={exploreScrollRef} 
                    onScroll={onExploreScroll} 
                    className={`absolute inset-0 overflow-y-auto no-scrollbar pb-32 ${activeTab === 'EXPLORE' ? 'z-10' : 'z-0 pointer-events-none'}`}
                    style={pullPaneStyle('EXPLORE', activeTab === 'EXPLORE' ? 'translateY(0px)' : 'none')}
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
                    <FeedsTopicIsland topic={feedsTopic} count={islandCount} isOpen={isFeedsTopicsOpen} onOpen={() => setIsFeedsTopicsOpen(true)} onClose={closeFeedsTopics} onChoose={chooseFeedsTopic} />
                )}
                {/* Over the dock like every drawer: drawn at the top of the page. */}
                {createPortal(<ExploreTopicsSheet isOpen={isTopicsSheetOpen} choices={topicChoices} onChange={changeTopicChoices} onClose={() => setIsTopicsSheetOpen(false)} />, document.body)}

                <div
                    ref={feedsScrollRef}
                    onScroll={onFeedsScroll}
                    className={`absolute top-[52px] bottom-0 left-0 right-0 overflow-y-auto no-scrollbar pb-32 z-20 bg-black ${activeTab === 'FEEDS' ? '' : 'pointer-events-none'}`}
                    style={{ overflowAnchor: 'none', ...pullPaneStyle('FEEDS', 'translateY(0px)') }}
                    {...(activeTab === 'FEEDS' ? pullHandlers : {})}
                >
                    {showFeedsError ? (
                        <div onClick={handleRefresh} className="p-20 mt-10 flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform group">
                            <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:bg-red-500/20 transition-colors">
                                <Icons.WifiOff size={28} className="text-red-500" />
                            </div>
                            <div className="text-gray-400 text-sm font-bold text-center max-w-[200px] mb-5">{feedsError || "Failed to load feeds"}</div>
                            <button className="px-6 py-2.5 bg-white/5 hover:bg-white/10 rounded-full font-bold text-[11px] text-white uppercase tracking-[0.2em] transition-colors">Try Again</button>
                        </div>
                    ) : (
                        <div className="px-3 py-2 space-y-2">
                            {feedsLoading ? (
                                <div data-feeds-loading className="pt-24 flex justify-center"><Icons.Loader2 className="animate-spin text-blue-500" size={22} /></div>
                            ) : (<>
                            <div className="animate-slide-up"><SectionHeader title="Featured" count={featuredFeeds.length} isCollapsed={!sectionVisibility.featured} onToggleCollapse={() => setSectionVisibility(prev => ({ ...prev, featured: !prev.featured }))} />{sectionVisibility.featured && <div className="space-y-1.5 mt-2 transition-all duration-300">{featuredFeeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}</div>}</div>
                            <div className="animate-slide-up" style={{ animationDelay: '0.1s' }}><SectionHeader title="Popular" count={popularFeeds.length} isCollapsed={!sectionVisibility.popular} onToggleCollapse={() => setSectionVisibility(prev => ({ ...prev, popular: !prev.popular }))} />{sectionVisibility.popular && <div className="space-y-1.5 mt-2 transition-all duration-300">{popularFeeds.map(f => <FeedCard key={f.id} feed={f} isAdded={isFeedSaved(f.uri)} onClick={() => onFeedClick?.(f)} onInfo={onFeedInfo} onToggleSave={onToggleSave} />)}{moreFeedsCursor && <div className="py-8 flex justify-center"><Icons.Loader2 className={`animate-spin text-blue-500 ${isLoadingMoreFeeds ? 'opacity-100' : 'opacity-0'}`} size={20} /></div>}</div>}</div>
                            </>)}
                        </div>
                    )}
                </div>

                {/* Pull to refresh of the visible section: Feeds starts below the header,
                    Explore and Trends start under it (their pill goes below it). */}
                {!isSearchMode && <RefreshIndicator pullY={pullY} isRefreshing={isRefreshing} top={activeTab === 'FEEDS' ? 52 : 0} pillMinY={activeTab === 'FEEDS' ? 6 : 56} />}

                <div ref={trendsScrollRef} style={pullPaneStyle('TRENDS')} {...(activeTab === 'TRENDS' ? pullHandlers : {})} className={`absolute inset-0 overflow-y-auto no-scrollbar pb-[85px] bg-[#161618] ${activeTab === 'TRENDS' ? 'z-10' : 'z-0 pointer-events-none'}`}>
                    <div className="pt-[52px] flex flex-col min-h-full">
                        <div className="px-1 py-1">
                            <div className="bg-[#09090b] border border-white/10 rounded-2xl p-4 overflow-hidden relative group shadow-2xl">
                                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] opacity-100 pointer-events-none" />
                                <div className="absolute top-0 right-0 w-[200px] h-[200px] bg-blue-600/5 blur-[80px] rounded-full pointer-events-none" />

                                <div className="relative z-10">
                                    <div className="flex justify-between items-start mb-1">
                                        <div className="flex items-center gap-2">
                                            <div className="relative">
                                                <div className={`w-2 h-2 rounded-full ${isDataAvailable ? 'bg-emerald-500' : 'bg-amber-500'} z-10 relative`} />
                                                <div className={`absolute inset-0 rounded-full ${isDataAvailable ? 'bg-emerald-500' : 'bg-amber-500'} animate-ping opacity-75`} />
                                            </div>
                                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-[0.15em]">Network Load · Session</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 bg-white/5 px-2 py-1 rounded-md border border-white/5">
                                            <Icons.Activity size={10} className="text-blue-400" />
                                            <span className="text-[9px] font-mono font-bold text-blue-300">REALTIME</span>
                                        </div>
                                    </div>

                                    <div className="flex items-end justify-between mb-4">
                                        <div>
                                            <div className={`text-4xl sm:text-5xl font-black font-mono tracking-tighter leading-none ${isDataAvailable ? 'text-white' : 'text-amber-500'} tabular-nums`}>
                                                {isDataAvailable ? networkOps.toLocaleString() : '---'}
                                            </div>
                                            <div className="text-[10px] font-bold text-zinc-600 mt-1 uppercase tracking-wide">Operations / Second</div>
                                        </div>

                                        <div className="text-right mb-1">
                                            <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-0.5">Capacity</div>
                                            <div className="text-lg font-black text-emerald-400 font-mono leading-none">42%</div>
                                        </div>
                                    </div>

                                    <div className="h-20 w-full relative border-t border-white/5 pt-2">
                                        <div className="absolute inset-0 top-2 flex items-end justify-between gap-0.5 opacity-20 pointer-events-none">
                                            {sparklineData.map((v, i) => (
                                                <div
                                                    key={i}
                                                    className="w-full bg-blue-500 rounded-t-[1px]"
                                                    style={{ height: `${Math.max(2, v)}%` }}
                                                />
                                            ))}
                                        </div>
                                        <div className="absolute inset-0 top-2 flex items-end w-full h-full filter drop-shadow-[0_0_8px_rgba(59,130,246,0.5)]">
                                            <Sparkline
                                                data={sparklineData}
                                                color={isDataAvailable ? "stroke-blue-400" : "stroke-amber-500"}
                                                thickness={2}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2 mt-2">
                                <StatCard label="LATENCY" value={`${stats.latency}ms`} subLabel="REALTIME" colorClass="text-emerald-500" icon={Icons.Zap} />
                                <StatCard label="ACTIVE PDS" value={`${stats.pds}`} subLabel="ESTIMATED" colorClass="text-blue-500" icon={Icons.Layers} />
                                <StatCard label="HEALTH" value={`${stats.health}%`} subLabel="STABLE" colorClass="text-emerald-500" icon={Icons.Activity} />
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col mt-2">
                            <div className="sticky top-[52px] z-30 bg-black/60 backdrop-blur-3xl border-b border-white/10 px-4 py-3 flex items-center justify-between shadow-lg">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Trending Topics</h3>
                                    <span className="flex items-center gap-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded-full text-[8px] font-black"><span className={`w-1 h-1 ${isDataAvailable ? 'bg-blue-500 animate-pulse' : 'bg-red-500'} rounded-full shadow-[0_0_5px_#3b82f6]`} />LIVE</span>
                                </div>
                            </div>
                            <div className="flex flex-col bg-[#121214] min-h-full">
                                {isFetchingTrends ? (
                                    <div className="py-20 flex flex-col items-center justify-center gap-3 opacity-50"><Icons.Loader2 className="animate-spin text-blue-500" size={20} /><span className="text-[9px] font-black uppercase tracking-[0.2em]">Syncing Protocol Pulse...</span></div>
                                ) : realProtocolTrends.length > 0 ? (
                                    <>
                                        {realProtocolTrends.map((item, idx) => (
                                            <div key={idx} onClick={() => { setSearchQuery(item.displayName || item.topic); setIsSearchMode(true); }} className="flex items-start gap-3 px-4 py-3 bg-transparent hover:bg-white/[0.03] border-b border-white/[0.04] transition-all group cursor-pointer active:bg-white/[0.08]">
                                                <div className={`w-5 text-center font-black text-xs tabular-nums mt-0.5 ${idx < 3 ? 'text-blue-500 scale-110' : 'text-zinc-600'}`}>{idx + 1}</div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <div className="text-[14px] font-bold text-white tracking-tight group-hover:text-blue-400 transition-colors truncate">{item.displayName || item.topic}</div>
                                                        {idx < 3 && <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_5px_#3b82f6]" />}
                                                    </div>
                                                    {item.description && (
                                                        <div className="text-[11px] text-zinc-400 leading-snug mt-1 line-clamp-2">{item.description}</div>
                                                    )}
                                                </div>
                                                <div className="flex flex-col items-center justify-center w-6 h-full mt-1">
                                                    <Icons.ArrowUpRight size={14} className="text-zinc-600 group-hover:text-blue-500 transition-colors" />
                                                </div>
                                            </div>
                                        ))}
                                    </>
                                ) : null}
                            </div>
                        </div>
                    </div>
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
                                }
                                if (el.scrollHeight - el.scrollTop - el.clientHeight < 800) {
                                    handleLoadMoreExplore();
                                }
                            }}
                        >
                            {gridPosts.map((post, index) => {
                                const isVirtualVisible = Math.abs(index - activeExploreViewIndex) <= 2;
                                if (!isVirtualVisible) {
                                    return <div key={post.id} className="relative w-full h-full bg-black snap-start snap-stop-always flex-shrink-0" />;
                                }
                                return (
                                    <FeedItem
                                        key={post.id}
                                        post={post}
                                        isActive={index === activeExploreViewIndex}
                                        isNearActive={isVirtualVisible}
                                        onUserClick={onUserClick}
                                    />
                                );
                            })}
                            {exploreCursor && !isLoadingExplore && (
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
