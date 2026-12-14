import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { HashRouter } from 'react-router-dom';
import FeedItem from './components/FeedItem';
import { type SearchTabHandle } from './components/SearchTab';
import type { ProfileSwipeHandle } from './components/ProfileTab';
import type { MessagesSwipeHandle } from './components/ActivityTab';
import ReportDrawer from './components/ReportDrawer';
import MembershipDrawer from './components/MembershipDrawer';
import AnimatedDropdown from './components/AnimatedDropdown';

// Lazy-loaded tabs — not needed on first paint; each becomes its own JS chunk
const SearchTab = React.lazy(() => import('./components/SearchTab'));
const ActivityTab = React.lazy(() => import('./components/ActivityTab'));
const ProfileTab = React.lazy(() => import('./components/ProfileTab'));
const SideMenu = React.lazy(() => import('./components/SideMenu'));
const NotificationsMenu = React.lazy(() => import('./components/NotificationsTab'));
import LoginOverlay from './components/LoginOverlay';
import MainHeader from './components/MainHeader';
import AppDock from './components/AppDock';
import GlobalModals from './components/GlobalModals';
import Notices from './components/Notices';

import { Icons } from './constants';
import { Post, User, GeminiSuggestion, StoryGroup, Conversation } from './types';
import {
    agent, getTimeline, getAuthorFeed, getPostByUri, getReplyContext, likePost, unlikePost,
    repostPost, deleteRepost, getPostComments, getSavedFeeds, toggleSaveFeed, togglePinFeed, saveFeedLayout, getProfile,
    getCurrentUserProfile, getNotifications, markNotificationsSeen, applyContentLanguages, createBookmark, deleteBookmark,
} from './services/atp';
import { flushFeedFeedback, rememberFeedOrigin, sendFeedInteraction } from './services/feedFeedback';

import { useAppInitialization } from './hooks/useAppInitialization';
import { useGestures } from './hooks/useGestures';
import { RefreshIndicator } from './components/RefreshIndicator';
import { useSwipePager } from './hooks/useSwipePager';
import { useImagePreload } from './hooks/useImagePreload';
import { useAppStore, HIDE_TEXT_ONLY_STORAGE_KEY } from './store/useAppStore';
import { useBackState, useBackOverlay } from './hooks/useBackState';
import { createDockTap, type DockLevels } from './utils/dockTap';
import { useTabSwipe, type SwipeDirection, type SwipeMover } from './hooks/useTabSwipe';
import { startBackNavigation, goBack, markPageSwitch, markNewStep, TAB_STATE_ID, PROFILE_STATE_ID } from './services/backNavigation';
import ExitHint from './components/ExitHint';
import { logger } from './services/logger';
import { useTimelineQuery, useSavedFeedsQuery, useUnreadChatsQuery, queryKeys } from './hooks/useQueries';
import { useQueryClient } from '@tanstack/react-query';
import { readResumeState, writeResumeState } from './utils/resumeState';
import { usePreferencesQuery, useModerationOpts, useHiddenPostUris } from './hooks/usePreferences';
import { useSessionHides } from './utils/sessionHides';
import { type DeviceSettings } from './utils/deviceSettings';
import { moderateLocalPost, withWarning, passesHomeFeedPrefs } from './utils/moderation';
import { initCapacitor, hideSplash, onHardwareBack } from './services/capacitor';
import { TAB_SCROLL_DURATION_MS, INFINITE_SCROLL_ROOT_MARGIN, FEED_VIRTUAL_WINDOW, FOCUS_HOLD_MS, FOCUS_LOCK_HOLD_MS, TAB_SETTLE_MS, OUT_OF_FOCUS_CLASS } from './config';
import { Cloud } from './components/AppLogo';

const ScrollingTabLabel: React.FC<{
    text: string;
    containerClass?: string;
    textClass?: string;
    fadeLeft?: boolean;
}> = ({ text, containerClass, textClass, fadeLeft = true }) => {
    const [shouldScroll, setShouldScroll] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        setShouldScroll(false);
        const checkOverflow = () => {
            if (containerRef.current && textRef.current) {
                const isOverflowing = textRef.current.offsetWidth > containerRef.current.clientWidth;
                setShouldScroll(isOverflowing);
            }
        };
        const frame1 = requestAnimationFrame(() => {
            const frame2 = requestAnimationFrame(checkOverflow);
            return () => cancelAnimationFrame(frame2);
        });
        window.addEventListener('resize', checkOverflow);
        return () => {
            cancelAnimationFrame(frame1);
            window.removeEventListener('resize', checkOverflow);
        };
    }, [text]);
    return (
        <div ref={containerRef} className={`relative overflow-hidden flex items-center justify-center ${shouldScroll ? (fadeLeft ? 'mask-gradient-both' : 'mask-gradient-right') : ''} ${containerClass || ''}`}>
            <style>
                {`
                @keyframes marquee-tab {
                    0% { transform: translateX(0); }
                    100% { transform: translateX(-50%); }
                }
                .animate-marquee-tab { animation: marquee-tab 8s linear infinite; }
                .mask-gradient-both { mask-image: linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%); -webkit-mask-image: linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%); }
                .mask-gradient-right { mask-image: linear-gradient(to right, black 85%, transparent 100%); -webkit-mask-image: linear-gradient(to right, black 85%, transparent 100%); }
                `}
            </style>
            <div className={`flex whitespace-nowrap gap-4 ${shouldScroll ? 'animate-marquee-tab pr-4' : ''}`}>
                <span ref={textRef} className={`${textClass} whitespace-nowrap block`}>{text}</span>
                {shouldScroll && (<><span className={`${textClass} whitespace-nowrap block`}>{text}</span><span className={`${textClass} whitespace-nowrap block`}>{text}</span></>)}
            </div>
        </div>
    );
};

const App: React.FC = () => {
    const { isAuthChecking, isAuthenticated, currentUserProfile, accounts: initAccounts, switchAccount: initSwitchAccount, handleLoginSuccess, checkSession } = useAppInitialization();

    const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(new Set());
    /** Saved (bookmarked) state changed in this session, by post uri; otherwise the post's own `isBookmarked`. */
    const [bookmarkedPosts, setBookmarkedPosts] = useState<Record<string, boolean>>({});
    const isPostSaved = useCallback((p: Post) => bookmarkedPosts[p.uri] ?? !!p.isBookmarked, [bookmarkedPosts]);
    // Where the user was before the phone reloaded the page in the background (this tab only).
    const [resume] = useState(readResumeState);
    // True until the feed is back on the post the user was looking at.
    const [isResuming, setIsResuming] = useState(() => !!resume?.postId);
    const [activeFeedType, setActiveFeedType] = useState<'FOLLOWING' | 'FOR_YOU' | 'STORIES'>(resume?.feedType ?? 'FOR_YOU');
    const [activeFeedUri, setActiveFeedUri] = useState<string | null>(resume?.feedUri ?? null);
    const [selectedFeedTitle, setSelectedFeedTitle] = useState(resume?.feedTitle ?? 'For You');
    const [activeIndex, setActiveIndex] = useState(0);
    // Destination tab. Unlike activeIndex, it skips the tabs a scroll passes through.
    const [settledTab, setSettledTab] = useState(0);
    const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 } as const;
    const [previousTabIndex, setPreviousTabIndex] = useState<number | null>(null);
    const [searchActiveTab, setSearchActiveTab] = useState<'EXPLORE' | 'FEEDS' | 'TRENDS'>('EXPLORE');
    const [shouldFocusSearch, setShouldFocusSearch] = useState(false);
    const [externalSearchQuery, setExternalSearchQuery] = useState('');
    const sideMenuPanelRef = useRef(null);
    const notifMenuPanelRef = useRef(null);
    const drawerTriggerRef = useRef<HTMLElement | null>(null);

    const {
        isMenuOpen, setIsMenuOpen,
        isNotificationsOpen, setIsNotificationsOpen,
        isCreateModalOpen, setCreateModalOpen,
        isCommentDrawerOpen, setCommentDrawerOpen,
        isShareDrawerOpen, setShareDrawerOpen,
        isContextMenuOpen, setContextMenuOpen,
        isEditProfileOpen, setIsEditProfileOpen,
        isIdentityDetailsOpen, setIsIdentityDetailsOpen,
        isLinksDrawerOpen, setIsLinksDrawerOpen,
        isManageFeedsOpen, setIsManageFeedsOpen,
        isSettingsOpen, setIsSettingsOpen,
        isLibraryDrawerOpen, setIsLibraryDrawerOpen,
        isExploreTopicsOpen, setIsExploreTopicsOpen, isFeedsTopicsOpen, setIsFeedsTopicsOpen, isNotifDetailsOpen, setIsNotifDetailsOpen,
        isProfileMenuOpen, setIsProfileMenuOpen,
        reportTarget,
        membershipTarget, setMembershipTarget,

        viewingUser, setViewingUser,
        profileUser, setProfileUser,
        profileMenuUser, setProfileMenuUser,
        identityUser, setIdentityUser,
        activeLinksUser, setActiveLinksUser,
        profileSelectedPost, setProfileSelectedPost,
        selectedPost, setSelectedPost, setCommentFocus, viewingQuotedPost, setViewingQuotedPost,
        quotePost, setQuotePost,
        shareTarget, setShareTarget,

        isChatOpen, setIsChatOpen,
        activeChatConvo, setActiveChatConvo,
        pendingChatUser, setPendingChatUser,

        isGlobalMuted, setIsGlobalMuted,
        isPaused, setIsPaused,
        isUserPaused, setIsUserPaused,
        isFullScreenHeld, setIsFullScreenHeld,
        isFocusLocked, setIsFocusLocked,
        isScrubbing, setIsScrubbing,

        settings, setSettings, updateDeviceSettings
    } = useAppStore();

    const [isFollowsDrawerOpen, setIsFollowsDrawerOpen] = useState(false);
    const [followsDrawerType, setFollowsDrawerType] = useState<'followers' | 'following'>('followers');
    const [followsDrawerUser, setFollowsDrawerUser] = useState<User | null>(null);

    const [wasDrawerOpenBeforeProfile, setWasDrawerOpenBeforeProfile] = useState(false);
    const [libraryInitialTab, setLibraryInitialTab] = useState('Saved');
    const [feeds, setFeeds] = useState<any[]>([]);
    const [temporaryFeedId, setTemporaryFeedId] = useState<string | null>(null);
    const [temporaryFeed, setTemporaryFeed] = useState<any | null>(null);
    const [followingSort, setFollowingSort] = useState<'RELEVANCE' | 'TIME'>('TIME');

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
    const { data: timelineData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, isError, refetch } = useTimelineQuery(
        timelineQueryUri,
        // Disable the query when FOR_YOU but no URI is known yet — wait until
        // savedFeeds loads and sets the initial feed URI.
        activeFeedType === 'FOR_YOU' && !activeFeedUri ? false : true,
        // Coming back after a reload: show the saved posts, not a new batch without our post.
        !isResuming
    );

    const { setAccounts, setSwitchAccount } = useAppStore();
    useEffect(() => {
        setAccounts(initAccounts);
    }, [initAccounts, setAccounts]);

    useEffect(() => {
        setSwitchAccount(() => initSwitchAccount);
    }, [initSwitchAccount, setSwitchAccount]);

    const [isAddingAccount, setIsAddingAccount] = useState(false);

    // Account settings stored on Bluesky: moderation (labels, muted words,
    // hidden posts, muted/blocked accounts) and the Following feed's options.
    const moderationOpts = useModerationOpts(isAuthenticated);
    // Unread messages (no requests, no muted chats): the dock's red dot and the menu's badge.
    const { data: unreadMessages = 0 } = useUnreadChatsQuery(!!isAuthenticated, !!settings.demoMessages);
    const hasUnreadChats = unreadMessages > 0;
    const { data: accountPrefs } = usePreferencesQuery(isAuthenticated);
    const homeFeedPrefs = accountPrefs?.feedViewPrefs?.home;
    const hiddenPostUris = useHiddenPostUris();
    const isSessionHidden = useSessionHides();

    const currentFeedPosts = useMemo(() => {
        if (!timelineData) return [];
        const allPosts = timelineData.pages.flatMap(page => page.posts);
        const uniquePosts: Post[] = [];
        const existingUris = new Set();
        for (const post of allPosts) {
            if (!existingUris.has(post.uri) && !hiddenPostIds.has(post.id) && !hiddenPostUris.has(post.uri) && !isSessionHidden(post)) {
                // Filter: Hide text-only posts if enabled.
                // Quote posts (quotedPost present) are never text-only — they
                // always render a visual card, even if neither post has media.
                if (settings.hideTextOnly && !post.imageUrl && !post.videoUrl && !post.quotedPost) {
                    continue;
                }
                if (activeFeedType === 'FOLLOWING' && !passesHomeFeedPrefs(post, homeFeedPrefs)) continue;
                const moderation = moderateLocalPost(post, moderationOpts);
                if (moderation.filter) continue;
                existingUris.add(post.uri);
                uniquePosts.push(withWarning(post, moderation.warning));
            }
        }
        
        if (activeFeedType === 'FOLLOWING' && followingSort === 'RELEVANCE') {
            uniquePosts.sort((a, b) => {
                const scoreA = (a.likesCount || 0) + (a.sharesCount || 0) + (a.commentsCount || 0);
                const scoreB = (b.likesCount || 0) + (b.sharesCount || 0) + (b.commentsCount || 0);
                return scoreB - scoreA;
            });
        }
        return uniquePosts;
    }, [timelineData, hiddenPostIds, hiddenPostUris, isSessionHidden, activeFeedType, followingSort, settings.hideTextOnly, moderationOpts, homeFeedPrefs]);
    const isLoadingFeed = isFetching && !isFetchingNextPage && currentFeedPosts.length === 0;
    const isFetchingMore = isFetchingNextPage;
    const feedError = isError ? "Failed to load feed. Tap here to retry." : null;

    const { data: savedFeedsData } = useSavedFeedsQuery(isAuthenticated);
    useEffect(() => {
        if (savedFeedsData) {
            setFeeds([...savedFeedsData]);
            // On first load, if the central tab has no feed URI yet, pick the first
            // pinned custom feed so the central tab doesn't silently show Following content.
            if (!lastForYouUriRef.current) {
                const firstPinned = savedFeedsData.find((f: any) => f.viewerState?.isPinned) ?? savedFeedsData[0];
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

    // ── Capacitor: init native APIs on mount ──
    useEffect(() => {
        initCapacitor();
    }, []);

    // ── PWA shortcut deep-link: ?tab=search|activity routes to correct tab on launch ──
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const tab = params.get('tab');
        if (tab === 'search') scrollToPage(TAB.SEARCH, true);
        else if (tab === 'activity') scrollToPage(TAB.ACTIVITY, true);
    }, []);

    // ── Capacitor: hide splash once first feed data arrives ──
    useEffect(() => {
        if (currentFeedPosts.length > 0) {
            hideSplash();
        }
    }, [currentFeedPosts.length > 0]);

    const [contextCommentText, setContextCommentText] = useState<string | undefined>(undefined);
    const [contextCommentUri, setContextCommentUri] = useState<string | undefined>(undefined);
    const [contextCommentId, setContextCommentId] = useState<string | undefined>(undefined);
    const [selectedFeedInfo, setSelectedFeedInfo] = useState<any>(null);
    /** A list opened from a profile's Lists tab (ListInfoDrawer). */
    const [selectedListInfo, setSelectedListInfo] = useState<any>(null);
    const [activeFeedItemIndex, setActiveFeedItemIndex] = useState(0);
    const [showFollowingSortMenu, setShowFollowingSortMenu] = useState(false);
    const [showForYouMenu, setShowForYouMenu] = useState(false);
    const [showStoriesMenu, setShowStoriesMenu] = useState(false);
    const [storyCursors, setStoryCursors] = useState<Record<string, number>>({});
    const mainScrollRef = useRef<HTMLDivElement>(null);
    const feedContainerRef = useRef<HTMLDivElement>(null);
    const searchTabRef = useRef<SearchTabHandle>(null);
    const profileSwipeRef = useRef<ProfileSwipeHandle>(null);
    const messagesSwipeRef = useRef<MessagesSwipeHandle>(null);
    const infiniteSentinelRef = useRef<HTMLDivElement>(null);
    const followingMenuRef = useRef(null);
    const forYouMenuRef = useRef(null);
    const forYouDropdownRef = useRef(null);
    const storiesMenuRef = useRef(null);
    const storiesDropdownRef = useRef(null);

    // Handle Click Outside for Pinned Feeds Submenu
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (showForYouMenu && forYouMenuRef.current && !(forYouMenuRef.current as any).contains(e.target)) {
                setShowForYouMenu(false);
            }
        };
        if (showForYouMenu) {
            window.addEventListener('mousedown', handleClickOutside);
        }
        return () => window.removeEventListener('mousedown', handleClickOutside);
    }, [showForYouMenu]);

    // Keyboard navigation for all three feed-selector dropdowns
    useEffect(() => {
        const anyOpen = showFollowingSortMenu || showForYouMenu || showStoriesMenu;
        if (!anyOpen) return;

        const getActiveRef = () => {
            if (showFollowingSortMenu) return followingMenuRef;
            if (showForYouMenu) return forYouDropdownRef;
            if (showStoriesMenu) return storiesDropdownRef;
            return null;
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) return;

            const containerRef = getActiveRef();
            const container = containerRef?.current as HTMLElement | null;
            if (!container) return;

            if (e.key === 'Escape') {
                e.preventDefault();
                setShowFollowingSortMenu(false);
                setShowForYouMenu(false);
                setShowStoriesMenu(false);
                // Return focus to the trigger button
                const triggerRef = showFollowingSortMenu ? followingMenuRef : showForYouMenu ? forYouMenuRef : storiesMenuRef;
                (triggerRef.current as HTMLElement | null)?.querySelector('button')?.focus();
                return;
            }

            const focusable = Array.from(container.querySelectorAll<HTMLElement>('button, [role="option"]'));
            if (!focusable.length) return;

            const current = document.activeElement as HTMLElement;
            const idx = focusable.indexOf(current);

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const next = idx < focusable.length - 1 ? focusable[idx + 1] : focusable[0];
                next.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prev = idx > 0 ? focusable[idx - 1] : focusable[focusable.length - 1];
                prev.focus();
            } else if (e.key === 'Tab') {
                // Close dropdown when tabbing out so focus doesn't get lost inside
                setShowFollowingSortMenu(false);
                setShowForYouMenu(false);
                setShowStoriesMenu(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [showFollowingSortMenu, showForYouMenu, showStoriesMenu]);

    const [storiesScrollState, setStoriesScrollState] = useState({ height: 0, show: false });
    const storiesListRef = useRef(null);
    const storiesThumbRef = useRef<HTMLDivElement>(null);
    const [feedsScrollState, setFeedsScrollState] = useState({ height: 0, show: false });
    const feedsListRef = useRef(null);
    const feedsThumbRef = useRef<HTMLDivElement>(null);

    // Refresh = a fresh first page, like Bluesky's app: the pages already loaded are dropped
    // first, so the feed is asked for what is new now (not the same pages again, one by one,
    // with their old cursors). The feed already knows what was seen (feedFeedback.ts).
    const queryClient = useQueryClient();
    const initializeRealData = useCallback(async () => {
        if (!isAuthenticated) return;
        await flushFeedFeedback();
        queryClient.setQueryData(queryKeys.timeline(timelineQueryUri), (old: any) =>
            old?.pages?.length > 1 ? { pages: old.pages.slice(0, 1), pageParams: old.pageParams.slice(0, 1) } : old);
        await refetch();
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
        if (isResuming || activeFeedType === 'STORIES') return;
        writeResumeState({ feedType: activeFeedType, feedUri: activeFeedUri, feedTitle: selectedFeedTitle, postId: activePostId });
    }, [isResuming, activeFeedType, activeFeedUri, selectedFeedTitle, activePostId]);

    // Per-feed scroll-position memory: feedKey → saved activeFeedItemIndex.
    // Written synchronously in the switch handlers so the value is never stale.
    const feedScrollPositions = useRef<Map<string, number>>(new Map());
    // Tracks whether the current feed's data has arrived at least once.
    const prevFeedLengthRef = useRef(0);



    const { pull, isRefreshing, pullContentStyle, pullHandlers, refresh: refreshHome } = useGestures(initializeRealData, feedContainerRef);

    useSwipePager(feedContainerRef, !isAuthChecking);

    // Settings that belong to this app (everything else in Settings is stored
    // on Bluesky and handled by SettingsDrawer itself).
    const handleUpdateSetting = (id: string, value: any) => {
        switch (id) {
            case 'resetTutorial':
                localStorage.removeItem('skyreels_has_scrolled');
                logger.info("Tutorial reset");
                return;
            case 'hideTextOnly':
                try { localStorage.setItem(HIDE_TEXT_ONLY_STORAGE_KEY, value ? '1' : '0'); } catch { /* private mode */ }
                setSettings(prev => ({ ...prev, hideTextOnly: !!value }));
                return;
            case 'device': {
                const next = updateDeviceSettings(value as Partial<DeviceSettings>);
                if ('contentLanguages' in value) applyContentLanguages(next.contentLanguages);
                return;
            }
            case 'editProfile':
                setIsSettingsOpen(false);
                setIsEditProfileOpen(true);
                return;
            case 'manageFeeds':
                setIsSettingsOpen(false);
                setIsManageFeedsOpen(true);
                return;
        }
    };

    // Global Keydown Listener (e.g. Escape key)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();

                // 1. Fullscreen states
                if (isFocusLocked || isFullScreenHeld) {
                    setIsFocusLocked(false);
                    setIsFullScreenHeld(false);
                    setIsPaused(false);
                    return;
                }

                // 2. Modals and Drawers
                if (isCreateModalOpen) { setCreateModalOpen(false); setIsPaused(false); return; }
                if (isCommentDrawerOpen) { setCommentDrawerOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isShareDrawerOpen) { setShareDrawerOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isContextMenuOpen) { setContextMenuOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isEditProfileOpen) { setIsEditProfileOpen(false); return; }
                if (isIdentityDetailsOpen) { setIsIdentityDetailsOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isLinksDrawerOpen) { setIsLinksDrawerOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isManageFeedsOpen) { setIsManageFeedsOpen(false); setIsPaused(false); return; }
                if (isSettingsOpen) { setIsSettingsOpen(false); if (!isUserPaused) setIsPaused(false); return; }
                if (isLibraryDrawerOpen) { setIsLibraryDrawerOpen(false); setIsPaused(false); return; }
                if (isNotifDetailsOpen) { setIsNotifDetailsOpen(false); return; }
                if (isExploreTopicsOpen) { setIsExploreTopicsOpen(false); return; }
                if (isFeedsTopicsOpen) { setIsFeedsTopicsOpen(false); return; }
                if (isProfileMenuOpen) { setIsProfileMenuOpen(false); if (!viewingUser && !isUserPaused) setIsPaused(false); return; }
                if (isFollowsDrawerOpen) { setIsFollowsDrawerOpen(false); if (!isUserPaused) setIsPaused(false); return; }
                if (isMenuOpen) { setIsMenuOpen(false); setIsPaused(false); return; }

                // 3. Profiles and Chats
                if (isChatOpen) {
                    setIsChatOpen(false);
                    if (!isMenuOpen && !isNotificationsOpen) setIsPaused(false);
                    return;
                }

                // 4. Dropdowns
                if (showForYouMenu) { setShowForYouMenu(false); return; }
                if (showFollowingSortMenu) { setShowFollowingSortMenu(false); return; }
                if (showStoriesMenu) { setShowStoriesMenu(false); return; }

                // 5. Overlaid View States (Posts, Users)
                if (viewingUser) {
                    setViewingUser(null);
                    setIsPaused(false);
                    return;
                }
                if (profileSelectedPost) {
                    setProfileSelectedPost(null);
                    setIsPaused(false);
                    return;
                }

                // 6. Active Screen State (e.g. viewing a profile page from another tab)
                if (profileUser) {
                    setProfileUser(null);
                    if (previousTabIndex !== null) {
                        scrollToPage(previousTabIndex);
                        setPreviousTabIndex(null);
                    }
                    return;
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        isFocusLocked, isFullScreenHeld, isCreateModalOpen, isCommentDrawerOpen, isShareDrawerOpen,
        isContextMenuOpen, isEditProfileOpen, isIdentityDetailsOpen, isLinksDrawerOpen, isManageFeedsOpen,
        isSettingsOpen, isLibraryDrawerOpen, isExploreTopicsOpen, isFeedsTopicsOpen, isNotifDetailsOpen, isProfileMenuOpen, isMenuOpen, isNotificationsOpen,
        showForYouMenu, showFollowingSortMenu, showStoriesMenu, viewingUser, profileSelectedPost,
        profileUser, previousTabIndex, isChatOpen, isFollowsDrawerOpen
    ]);

    // ── Capacitor: Android hardware back button (same history as the browser) ──
    useEffect(() => onHardwareBack(goBack), []);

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
        prevFeedLengthRef.current = 0;

        // When switching to a custom feed, remember its URI so the central tab
        // can restore it even after we switch away to Following (which sets activeFeedUri=null).
        if (type === 'FOR_YOU' && uri) lastForYouUriRef.current = uri;

        const nextKey = type === 'FOLLOWING' ? 'following' : (uri || 'for-you');
        const savedIndex = feedScrollPositions.current.get(nextKey) ?? 0;

        setActiveFeedType(type);
        setActiveFeedUri(uri);
        // Never overwrite selectedFeedTitle when switching to Following —
        // the central tab must keep showing whatever custom feed was last selected.
        if (type === 'FOR_YOU' && title) setSelectedFeedTitle(title);
        setActiveFeedItemIndex(savedIndex);

        requestAnimationFrame(() => {
            if (feedContainerRef.current) {
                feedContainerRef.current.scrollTop = savedIndex * feedContainerRef.current.clientHeight;
            }
        });
    };

    const handleSelectFeed = (feed: any) => {
        doSwitchFeed('FOR_YOU', feed.uri, feed.name);
        setShowForYouMenu(false);
    };

    /** A feed tapped in Search (Feeds tab or results): it plays on Home, which comes to
     *  the front. A normal back step, so back returns to the list (owner 2026-12-07). */
    const handleOpenFeedFromSearch = (feed: any) => {
        handleSelectFeed(feed);
        scrollToPage(0, true);
    };

    const handleSwitchFeed = (feedName: string) => {
        const feed = feeds.find(f => f.name === feedName);
        if (feed) handleSelectFeed(feed);
    };

    const handleHidePost = (postId: string) => {
        setHiddenPostIds(prev => new Set(prev).add(postId));
        setContextMenuOpen(false);
    };

    const handleHorizontalScroll = () => {
        if (!mainScrollRef.current) return;
        const scrollLeft = mainScrollRef.current.scrollLeft;
        const width = mainScrollRef.current.clientWidth;
        const newIndex = Math.round(scrollLeft / width);
        if (newIndex !== activeIndex) setActiveIndex(newIndex);
    };

    const handleOpenMenu = () => { setIsMenuOpen(true); setIsPaused(true); };
    const handleOpenNotifications = () => { setIsNotificationsOpen(true); setIsPaused(true); };
    const handleOpenSettings = () => { setIsSettingsOpen(true); setIsMenuOpen(false); };
    const handleManageFeeds = () => { setIsManageFeedsOpen(true); setIsMenuOpen(false); setShowForYouMenu(false); };
    const handleOpenSearch = () => { scrollToPage(1, true); setIsMenuOpen(false); };
    // Whatever the card was opened from (notifications panel, comments, a post
    // open on the Profile page) makes way for the profile; back brings it all back.
    /** Before an action takes the user to another page (a full profile, a chat, a tag search):
     *  nothing may stay drawn over that page (owner 2026-12-07: My Feeds → a feed's details → a list →
     *  an account → its full profile showed My Feeds again on top). Each of them is a back step, so
     *  back reopens them as they were. The composer stays (it holds a draft). */
    const closeOverlays = () => {
        setViewingUser(null); setIsNotificationsOpen(false); setIsMenuOpen(false); setCommentDrawerOpen(false);
        setShareDrawerOpen(false); setContextMenuOpen(false); setIsIdentityDetailsOpen(false); setIsLinksDrawerOpen(false);
        setIsManageFeedsOpen(false); setIsSettingsOpen(false); setIsLibraryDrawerOpen(false); setIsExploreTopicsOpen(false); setIsNotifDetailsOpen(false);
        setIsFeedsTopicsOpen(false); setIsProfileMenuOpen(false); setIsFollowsDrawerOpen(false); setSelectedFeedInfo(null);
        setSelectedListInfo(null); setViewingQuotedPost(null); setMembershipTarget(null);
    };
    const handleNavigateToProfile = (user: User) => { closeOverlays(); setProfileSelectedPost(null); setProfileUser(user); setPreviousTabIndex(activeIndex); scrollToPage(3, true); };
    const handleMessageUser = (user: User) => { closeOverlays(); setPendingChatUser(user); scrollToPage(2, true); };
    // Stable references: otherwise every post re-renders in the middle of a swipe.
    // Safe with no dependencies: they only use state setters and refs.
    const handleUserClick = useCallback((user: User) => { setViewingUser(user); setIsPaused(true); }, []);
    // Closing the panel together with what opens keeps it in the back history: back returns to it.
    const closeNotificationsPanel = () => { setIsNotificationsOpen(false); setIsNotifDetailsOpen(false); if (!isUserPaused) setIsPaused(false); };
    /** A post from a notification: the thread's first post behind (Profile page viewer) and, for a reply,
     *  its comments in front at that reply's level. Someone's card when it can't be read. */
    const openNotificationThread = async (target: string, user: User) => {
        try {
            const context = await getReplyContext(target);
            if (!context) {
                // Its thread can't be read (deleted, or blocked): the reply by itself, else who sent it.
                const alone = await getPostByUri(target).catch(() => null);
                if (!alone) { handleUserClick(user); return; }
                closeNotificationsPanel();
                setProfileUser(null);
                setProfileSelectedPost(alone);
                setIsPaused(true);
                scrollToPage(TAB.PROFILE, true);
                return;
            }
            closeNotificationsPanel();
            setProfileUser(null);
            setProfileSelectedPost(context.root);
            setIsPaused(true);
            scrollToPage(TAB.PROFILE, true);
            if (context.path.length > 0) {
                // Its own back step: back closes the comments, then the post.
                setTimeout(() => {
                    markNewStep();
                    setSelectedPost(context.root);
                    setCommentFocus(context.path);
                    setCommentDrawerOpen(true);
                }, 60);
            }
        } catch { handleUserClick(user); }
    };
    /** "Open post" in a notification's details: the post itself, no comments. A reply's: the post
     *  that started its thread (the one its picture shows, owner 2026-12-12). */
    const openNotificationPost = async (uri: string) => {
        try {
            const post = await getPostByUri(uri);
            if (!post) return;
            const rootUri = (post.raw as any)?.record?.reply?.root?.uri;
            const target = rootUri && rootUri !== post.uri ? (await getPostByUri(rootUri)) ?? post : post;
            closeNotificationsPanel();
            setProfileUser(null);
            setProfileSelectedPost(target);
            setIsPaused(true);
            scrollToPage(TAB.PROFILE, true);
        } catch { /* stays where it is */ }
    };
    const handleTagClick = useCallback((tag: string) => { closeOverlays(); setExternalSearchQuery(tag); setShouldFocusSearch(true); scrollToPage(1, true); }, []);
    const handleQuoteClick = useCallback((post: Post) => { setQuotePost(post); setCreateModalOpen(true); setIsPaused(true); }, []);
    const handleOpenComments = (post: Post) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setSelectedPost(post); setCommentDrawerOpen(true); setIsPaused(true); };
    const handleOpenShare = (post: Post) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setShareTarget({ type: 'POST', data: { ...post } }); setShareDrawerOpen(true); setIsPaused(true); };
    const handleOpenContextMenu = (post: Post) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setSelectedPost(post); setContextMenuOpen(true); setIsPaused(true); };
    const handleOpenIdentityDetails = (user: User) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setIdentityUser(user); setIsIdentityDetailsOpen(true); setIsPaused(true); };

    const [libraryOpenId, setLibraryOpenId] = useState(0);
    const handleLibrarySelect = (tabName: string) => { setLibraryInitialTab(tabName); setLibraryOpenId(n => n + 1); setIsLibraryDrawerOpen(true); };
    /** A post from the Library opens on the Profile page's viewer; back returns to the Library as it was. */
    /** Profile → Replies: a reply opens its thread like a reply notification does — the thread's post
     *  behind (the profile's post viewer, the profile stays), the comments drawer in front at the
     *  reply's level with the reply highlighted. Back: level by level → drawer → post → Replies. */
    const handleOpenProfileReply = async (reply: Post) => {
        try {
            const context = await getReplyContext(reply.uri);
            if (!context) { setProfileSelectedPost(reply); setIsPaused(true); return; }
            setProfileSelectedPost(context.root);
            setIsPaused(true);
            if (context.path.length > 0) {
                // Its own back step: back closes the comments, then the post.
                setTimeout(() => {
                    markNewStep();
                    setSelectedPost(context.root);
                    setCommentFocus(context.path);
                    setCommentDrawerOpen(true);
                }, 60);
            }
        } catch { setProfileSelectedPost(reply); setIsPaused(true); }
    };
    const handleOpenLibraryPost = (post: Post) => { closeOverlays(); setProfileSelectedPost(post); setIsPaused(true); scrollToPage(3, true); };
    const handleSearchNavigate = (tab: 'EXPLORE' | 'FEEDS' | 'TRENDS') => { scrollToPage(1, true); setTimeout(() => setSearchActiveTab(tab), 400); };

    const getFeedIcon = (feedName: string, defaultIcon?: string) => {
        const name = (feedName || '').toLowerCase();
        if (name.includes('discover') || name.includes('popular')) return Icons.Zap;
        if (name.includes('science') || name.includes('sky')) return Icons.Cloud;
        if (name.includes('for you') || name.includes('mixed')) return Icons.Layers;
        if (name.includes('art') || name.includes('design')) return Icons.Palette;
        if (name.includes('tech') || name.includes('code')) return Icons.Cpu;
        if (name.includes('photo')) return Icons.Camera;
        if (name.includes('garden')) return Icons.Sun;
        if (name.includes('keys')) return Icons.Keyboard;
        if (name.includes('cats') || name.includes('smile')) return Icons.Smile;
        if (name.includes('brutal')) return Icons.Box;
        if (name.includes('video') || name.includes('reel') || name.includes('media')) return Icons.Play;
        if (name.includes('news')) return Icons.Newspaper;
        if (name.includes('hot') || name.includes('trend')) return Icons.Flame;
        return defaultIcon ? (Icons as any)[defaultIcon] || Icons.Hash : Icons.Hash;
    };

    const scrollToPage = (index: number, immediate: boolean = false) => {
        if (mainScrollRef.current) {
            const scrollEl = mainScrollRef.current;
            const targetLeft = index * scrollEl.clientWidth;
            setSettledTab(index);

            if (immediate) {
                scrollEl.scrollLeft = targetLeft;
                return;
            }

            const startLeft = scrollEl.scrollLeft;
            const distance = targetLeft - startLeft;
            const duration = TAB_SCROLL_DURATION_MS;
            let startTime: number | null = null;

            const animateScroll = (currentTime: number) => {
                if (startTime === null) startTime = currentTime;
                const timeElapsed = currentTime - startTime;
                const progress = Math.min(timeElapsed / duration, 1);

                // Linear scroll: do not decrease speed before finishing
                scrollEl.scrollLeft = startLeft + (distance * progress);

                if (progress < 1) {
                    requestAnimationFrame(animateScroll);
                }
            };
            requestAnimationFrame(animateScroll);
        }
    };

    /** The user picks another page (dock, side menu): back then stays inside
     *  that page instead of replaying the pages visited (services/backNavigation.ts). */
    const switchToPage = (index: number, immediate: boolean = false) => {
        if (index !== activeIndex) markPageSwitch();
        scrollToPage(index, immediate);
    };

    // Swiping between tabs: it only counts once the scroll stops.
    useEffect(() => {
        const timer = setTimeout(() => setSettledTab(activeIndex), TAB_SETTLE_MS);
        return () => clearTimeout(timer);
    }, [activeIndex]);

    // ── Back history: everything that back must be able to undo ──
    useBackState<number>(TAB_STATE_ID, {
        kind: 'view', key: String(settledTab), value: settledTab,
        restore: (tab) => scrollToPage(tab ?? TAB.HOME, true),
    });
    useBackState<any>('feed', {
        kind: 'view', tab: TAB.HOME,
        key: activeFeedType === 'FOR_YOU' ? (activeFeedUri ?? '') : activeFeedType,
        value: { type: activeFeedType, uri: activeFeedUri, title: selectedFeedTitle },
        restore: (feed) => {
            if (!feed) return;
            if (feed.type === 'STORIES') setActiveFeedType('STORIES');
            else doSwitchFeed(feed.type, feed.uri, feed.title);
        },
    });
    useBackState<any>('searchTab', {
        kind: 'view', tab: TAB.SEARCH, key: searchActiveTab, value: searchActiveTab,
        restore: (tab) => { if (tab) setSearchActiveTab(tab); },
    });
    useBackState<boolean>('paused', {
        kind: 'data', key: '', value: isPaused,
        restore: (paused) => setIsPaused(isUserPaused || !!paused),
    });

    useBackOverlay('menu', isMenuOpen, setIsMenuOpen);
    useBackOverlay('notifications', isNotificationsOpen, setIsNotificationsOpen);
    useBackOverlay('notifDetails', isNotifDetailsOpen, setIsNotifDetailsOpen);
    useBackOverlay('createPost', isCreateModalOpen, (open) => {
        setCreateModalOpen(open);
        if (!open) setQuotePost(null);
    });
    useBackOverlay('editProfile', isEditProfileOpen, setIsEditProfileOpen);
    useBackOverlay('manageFeeds', isManageFeedsOpen, setIsManageFeedsOpen);
    useBackOverlay('settings', isSettingsOpen, setIsSettingsOpen);
    useBackOverlay('addAccount', isAddingAccount, setIsAddingAccount);
    useBackOverlay('focusLock', isFocusLocked, (open) => {
        setIsFocusLocked(open);
        if (!open) setIsFullScreenHeld(false);
    }, { transient: true });
    useBackOverlay('forYouMenu', showForYouMenu, setShowForYouMenu, { tab: TAB.HOME, transient: true });
    useBackOverlay('followingMenu', showFollowingSortMenu, setShowFollowingSortMenu, { tab: TAB.HOME, transient: true });
    useBackOverlay('storiesMenu', showStoriesMenu, setShowStoriesMenu, { tab: TAB.HOME, transient: true });

    // These show an item, so reopening them also needs that item. When closing,
    // it is left as is: the drawer still shows it during its closing animation.
    useBackState<any>('comments', {
        kind: 'overlay', key: isCommentDrawerOpen ? (selectedPost?.uri ?? 'open') : '', value: isCommentDrawerOpen ? selectedPost : null,
        restore: (post) => { if (post) setSelectedPost(post); setCommentDrawerOpen(!!post); },
    });
    // Menus are transient: an option that opens another sheet (Report, Settings...) takes the menu's step, so back doesn't reopen it.
    useBackState<any>('contextMenu', {
        kind: 'overlay', transient: true, key: isContextMenuOpen ? (selectedPost?.uri ?? 'open') : '', value: isContextMenuOpen ? selectedPost : null,
        restore: (post) => { if (post) setSelectedPost(post); setContextMenuOpen(!!post); },
    });
    useBackState<any>('share', {
        kind: 'overlay', key: isShareDrawerOpen ? (shareTarget?.data.id ?? 'open') : '', value: isShareDrawerOpen ? shareTarget : null,
        restore: (target) => { if (target) setShareTarget(target); setShareDrawerOpen(!!target); },
    });
    useBackState<any>('identity', {
        kind: 'overlay', key: isIdentityDetailsOpen ? (identityUser?.id ?? 'open') : '', value: isIdentityDetailsOpen ? identityUser : null,
        restore: (user) => { if (user) setIdentityUser(user); setIsIdentityDetailsOpen(!!user); },
    });
    useBackState<any>('links', {
        kind: 'overlay', key: isLinksDrawerOpen ? (activeLinksUser?.id ?? 'open') : '', value: isLinksDrawerOpen ? activeLinksUser : null,
        restore: (user) => { if (user) setActiveLinksUser(user); setIsLinksDrawerOpen(!!user); },
    });
    useBackState<any>('profileMenu', {
        kind: 'overlay', transient: true, key: isProfileMenuOpen ? (profileMenuUser?.id ?? 'open') : '', value: isProfileMenuOpen ? profileMenuUser : null,
        restore: (user) => { if (user) setProfileMenuUser(user); setIsProfileMenuOpen(!!user); },
    });
    useBackState<any>('library', {
        kind: 'overlay', key: isLibraryDrawerOpen ? libraryInitialTab : '', value: isLibraryDrawerOpen ? libraryInitialTab : null,
        restore: (tab) => { if (tab) setLibraryInitialTab(tab); setIsLibraryDrawerOpen(!!tab); },
    });
    useBackState<any>('follows', {
        kind: 'overlay',
        key: isFollowsDrawerOpen ? `${followsDrawerType}:${followsDrawerUser?.id ?? ''}` : '',
        value: isFollowsDrawerOpen ? { type: followsDrawerType, user: followsDrawerUser } : null,
        restore: (follows) => {
            if (follows) { setFollowsDrawerType(follows.type); setFollowsDrawerUser(follows.user); }
            setIsFollowsDrawerOpen(!!follows);
        },
    });
    useBackState<any>('feedInfo', {
        kind: 'overlay', key: selectedFeedInfo?.uri ?? (selectedFeedInfo ? 'open' : ''), value: selectedFeedInfo,
        restore: (feed) => setSelectedFeedInfo(feed ?? null),
    });
    useBackState<any>('listInfo', {
        kind: 'overlay', key: selectedListInfo?.uri ?? '', value: selectedListInfo,
        restore: (list) => setSelectedListInfo(list ?? null),
    });
    useBackState<any>('userCard', {
        kind: 'overlay', key: viewingUser?.id ?? '', value: viewingUser,
        restore: (user) => setViewingUser(user ?? null),
    });
    useBackState<any>('quotedPost', {
        kind: 'overlay', key: viewingQuotedPost?.uri ?? '', value: viewingQuotedPost,
        restore: (post) => setViewingQuotedPost(post ?? null),
    });
    useBackState<any>('profilePost', {
        kind: 'overlay', tab: TAB.PROFILE, key: profileSelectedPost?.uri ?? '', value: profileSelectedPost,
        restore: (post) => setProfileSelectedPost(post ?? null),
    });
    useBackState<any>(PROFILE_STATE_ID, {
        kind: 'overlay', tab: TAB.PROFILE, key: profileUser?.id ?? '', value: { user: profileUser, from: previousTabIndex },
        restore: (profile) => { setProfileUser(profile?.user ?? null); setPreviousTabIndex(profile?.from ?? null); },
    });

    // After the hooks above, so the first step already includes their state.
    useEffect(() => {
        if (isAuthenticated) startBackNavigation();
    }, [isAuthenticated]);

    // ── Horizontal swipes: only between the tabs of the page on screen ──
    // (Explore → Feeds → Trends, All → Unread → Requests, Posts → … → Lists).
    // Pages change with the dock. Past the first tab the side menu opens, past
    // the last one the notifications panel; Home has no tabs, so both at once.
    /** The side menu (from the left) or the notifications panel (from the
     *  right) follows the finger, then opens or slides back. */
    const panelMover = (side: 'left' | 'right'): SwipeMover | null => {
        const panel = (side === 'left' ? sideMenuPanelRef.current : notifMenuPanelRef.current) as HTMLElement | null;
        const open = side === 'left' ? handleOpenMenu : handleOpenNotifications;
        const sign = side === 'left' ? -1 : 1; // where the panel waits while closed
        const backdrop = panel?.previousElementSibling as HTMLElement | null;
        if (!panel || !backdrop) return null;
        const width = panel.offsetWidth;
        const clear = () => {
            for (const el of [panel, backdrop]) {
                el.style.transition = '';
                el.style.opacity = '';
            }
            panel.style.transform = '';
            panel.style.visibility = '';
        };
        return {
            move: (dx) => {
                const shown = Math.min(dx, width);
                panel.style.transition = backdrop.style.transition = 'none';
                panel.style.visibility = 'visible';
                panel.style.opacity = '1';
                panel.style.transform = `translateX(${sign * (width - shown)}px)`;
                backdrop.style.opacity = String(shown / width);
            },
            settle: (go) => {
                if (go) open();
                // After React has applied the open/closed classes: the stylesheet's
                // transition then animates from where the finger left the menu.
                requestAnimationFrame(clear);
            },
        };
    };
    // Only once the pager is on screen (not while "Loading..." shows).
    useTabSwipe(mainScrollRef, !isAuthChecking && isAuthenticated && !isFullScreenHeld && !isFocusLocked && !isMenuOpen && !isNotificationsOpen,
        (direction) => {
            // An open chat has no tabs: sideways = menu / notifications.
            if (isChatOpen) return panelMover(direction === 1 ? 'right' : 'left');
            const page = mainScrollRef.current ? Math.round(mainScrollRef.current.scrollLeft / mainScrollRef.current.clientWidth) : activeIndex;
            const tabs = page === TAB.SEARCH ? searchTabRef.current
                : page === TAB.ACTIVITY ? messagesSwipeRef.current
                : page === TAB.PROFILE ? profileSwipeRef.current
                : null;
            const sub = page === TAB.HOME ? 'edge' : tabs ? tabs.subTabMover(direction) : null;
            if (sub !== 'edge') return sub;
            return panelMover(direction === 1 ? 'right' : 'left');
        });

    const [dockTap] = useState(createDockTap);
    // Another page: the dock taps start again from the top step.
    /** Someone else's profile whose dock tap already refreshed it (next tap: mine). */
    const otherProfileRefreshed = useRef<string | null>(null);
    useEffect(() => { dockTap.reset(); otherProfileRefreshed.current = null; }, [activeIndex, dockTap]);

    const handleDockSameTap = (index: number) => {
        // 1. Close any open global drawers/modals first
        if (isMenuOpen) { setIsMenuOpen(false); return; }
        if (isNotifDetailsOpen) { setIsNotifDetailsOpen(false); return; }
        if (isNotificationsOpen) { setIsNotificationsOpen(false); return; }
        if (isFollowsDrawerOpen) { setIsFollowsDrawerOpen(false); return; }
        if (isProfileMenuOpen) { setIsProfileMenuOpen(false); return; }
        if (isShareDrawerOpen) { setShareDrawerOpen(false); return; }
        if (isCommentDrawerOpen) { setCommentDrawerOpen(false); return; }
        if (isContextMenuOpen) { setContextMenuOpen(false); return; }
        if (isLinksDrawerOpen) { setIsLinksDrawerOpen(false); return; }
        if (isEditProfileOpen) { setIsEditProfileOpen(false); return; }
        if (isIdentityDetailsOpen) { setIsIdentityDetailsOpen(false); return; }
        if (isLibraryDrawerOpen) { setIsLibraryDrawerOpen(false); return; }
        if (isExploreTopicsOpen) { setIsExploreTopicsOpen(false); return; }
        if (isFeedsTopicsOpen) { setIsFeedsTopicsOpen(false); return; }
        if (isManageFeedsOpen) { setIsManageFeedsOpen(false); return; }
        if (isSettingsOpen) { setIsSettingsOpen(false); return; }
        if (isCreateModalOpen) { setCreateModalOpen(false); return; }

        // 2. Same page again: one level up inside this page, never to another page
        //    (e.g. a chat → its inbox; another account's profile → mine). Then
        //    utils/dockTap.ts: top → refresh → first tab → refresh...
        if (index === TAB.HOME) {
            if (viewingUser) { setViewingUser(null); return; }
            dockTap.step(index, homeDockLevels);
        } else if (index === TAB.SEARCH) {
            if (viewingUser) { setViewingUser(null); return; }
            if (searchTabRef.current?.popState()) return;
            if (searchTabRef.current) dockTap.step(index, searchTabRef.current.dock);
        } else if (index === TAB.ACTIVITY) {
            if (viewingUser) { setViewingUser(null); return; }
            if (isChatOpen) { setActiveChatConvo(null); return; }
            if (messagesSwipeRef.current?.popState()) return;
            if (messagesSwipeRef.current) dockTap.step(index, messagesSwipeRef.current.dock);
        } else if (index === TAB.PROFILE) {
            if (viewingUser) { setViewingUser(null); return; }
            if (profileSelectedPost) { setProfileSelectedPost(null); return; }
            if (profileUser) {
                // Someone else's profile: its top (if scrolled), then refresh it, then my own profile.
                const levels = profileSwipeRef.current?.dock;
                if (levels && !levels.isAtTop()) { levels.scrollToTop(); otherProfileRefreshed.current = null; return; }
                if (levels && otherProfileRefreshed.current !== profileUser.id) {
                    otherProfileRefreshed.current = profileUser.id;
                    levels.refresh();
                    return;
                }
                otherProfileRefreshed.current = null;
                setProfileUser(null); setPreviousTabIndex(null); return;
            }
            if (profileSwipeRef.current) dockTap.step(index, profileSwipeRef.current.dock);
        }
    };
    // Home has one "tab": the feed. Its top is the first post.
    const homeDockLevels: DockLevels = {
        tab: () => 'feed',
        isAtTop: () => activeFeedItemIndex === 0 && (feedContainerRef.current?.scrollTop ?? 0) <= 0,
        scrollToTop: () => {
            feedContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            setActiveFeedItemIndex(0);
        },
        refresh: () => { refreshHome(); },
        goFirstTab: () => false,
    };

    /** Saves / unsaves a post with Bluesky's own bookmarks (private, shared with the official app).
     *  Optimistic; returns whether it worked (the post menu says so). */
    const handleToggleBookmark = async (post: Post): Promise<boolean> => {
        const wasSaved = isPostSaved(post);
        setBookmarkedPosts(prev => ({ ...prev, [post.uri]: !wasSaved }));
        try {
            if (wasSaved) await deleteBookmark(post.uri);
            else await createBookmark(post.uri, post.cid);
            return true;
        } catch (e) {
            logger.error('Bookmark failed', e);
            setBookmarkedPosts(prev => ({ ...prev, [post.uri]: wasSaved }));
            return false;
        }
    };

    const handleOpenProfileMenu = useCallback((user: User, text?: string, uri?: string, commentId?: string) => {
        setProfileMenuUser(user);
        setContextCommentText(text);
        setContextCommentUri(uri);
        setContextCommentId(commentId);
        setIsProfileMenuOpen(true);
        setIsPaused(true);
    }, []);

    const handleShareProfile = useCallback((user: User) => {
        setShareTarget({ type: 'PROFILE', data: user });
        setShareDrawerOpen(true);
        setIsPaused(true);
    }, []);

    const handleOpenLinks = useCallback((user: User) => {
        setActiveLinksUser(user);
        setIsLinksDrawerOpen(true);
    }, []);

    // The saved feeds query is kept on the device (IndexedDB): it must get the stored list too,
    // or the app opens again with the old one (owner 2026-12-13: pins came back).
    const storeSavedFeeds = (list: any[]) => {
        queryClient.setQueryData(queryKeys.savedFeeds(), list);
        setFeeds([...list]);
    };

    const handleToggleSaveFeed = async (uri: string) => {
        const success = await toggleSaveFeed(uri);
        if (success) {
            try { storeSavedFeeds(await getSavedFeeds()); } catch { queryClient.invalidateQueries({ queryKey: queryKeys.savedFeeds() }); }
        }
    };

    const handleTogglePinFeed = async (uri: string) => {
        try {
            await togglePinFeed(uri);
            storeSavedFeeds(await getSavedFeeds());
        } catch { /* the drawer shows the saved state again */ setFeeds(f => [...f]); }
    };

    /** Manage feeds closed with changes: store them on Bluesky; on failure show the stored list again. */
    const handleSaveFeedLayout = async (list: any[], openedWith: any[]) => {
        try {
            await saveFeedLayout(list.map((f) => ({ uri: f.uri, pinned: !!f.viewerState?.isPinned })), openedWith.map((f) => f.uri));
            queryClient.setQueryData(queryKeys.savedFeeds(), list);
        } catch {
            try { storeSavedFeeds(await getSavedFeeds()); } catch { setFeeds(openedWith); }
        }
    };

    /** The creator's name in the feed details drawer → their card. */
    const handleCreatorClickFromFeed = async (actor: string) => {
        const user = await getProfile(actor);
        if (!user) return;
        setSelectedFeedInfo(null);
        handleUserClick(user);
    };

    const storyGroups: StoryGroup[] = [];


    useImagePreload(currentFeedPosts, activeFeedItemIndex, 5);

    // Drawers other than the side menu / notifications panel (see MainHeader).
    const isOtherDrawerOpen = !!viewingUser || !!selectedFeedInfo || !!selectedListInfo || isCreateModalOpen || isCommentDrawerOpen || isShareDrawerOpen || isContextMenuOpen || isEditProfileOpen || isIdentityDetailsOpen || isLinksDrawerOpen || isManageFeedsOpen || isSettingsOpen || isLibraryDrawerOpen || isExploreTopicsOpen || isNotifDetailsOpen || isProfileMenuOpen || isFollowsDrawerOpen || !!reportTarget || !!membershipTarget;
    // The Feeds tab's topic grid (isFeedsTopicsOpen) is not in this list: it is part of the page, so the menu
    // and bell stay sharp over it (owner 2026-12-08).
    // An open chat is a screen of the Messages tab, not a drawer: the top buttons stay normal.
    const isAnyDrawerOpen = isMenuOpen || isNotificationsOpen || isOtherDrawerOpen;
    // Settings opens from menus that resume the video as they close: keep it paused while Settings
    // is open, and resume it when Settings closes (any way: X, swipe, Escape, back) with nothing else open.
    // The Report drawer opens from the post menu the same way.
    const keepsPaused = isSettingsOpen || !!reportTarget;
    const wasSettingsOpenRef = useRef(false);
    useEffect(() => {
        if (keepsPaused) {
            if (!isPaused) setIsPaused(true);
        } else if (wasSettingsOpenRef.current && !isAnyDrawerOpen && !isUserPaused) {
            setIsPaused(false);
        }
        wasSettingsOpenRef.current = keepsPaused;
    }, [keepsPaused, isPaused, isAnyDrawerOpen, isUserPaused]);

    if (isAuthChecking) return <div className="flex h-screen w-full bg-black items-center justify-center text-white">Loading...</div>;
    const isGlobalFocused = isFullScreenHeld || isFocusLocked;
    // Adding an account: only the login and an X where the bell is (owner 2026-12-09).
    const shouldHideBottomNav = isGlobalFocused || !isAuthenticated || isAddingAccount;
    const shouldHideTopHeader = isGlobalFocused || isAddingAccount;
    const shouldHideMainHeader = isGlobalFocused;
    const headerDockTransition = 'all 450ms cubic-bezier(0.32, 0.72, 0, 1)';

    return (
        <HashRouter>
            <div data-sound={isGlobalMuted ? "off" : "on"} className={`flex flex-col h-[100dvh] w-full dark:bg-black bg-white font-sans text-white overflow-hidden md:max-w-md mx-auto relative shadow-none border-none`}>
                {!isAuthenticated && <LoginOverlay onLoginSuccess={handleLoginSuccess} />}

                {isGlobalFocused && (
                    <div className="absolute top-4 left-4 z-[500] animate-fade-in pointer-events-auto">
                        <button onClick={(e) => { e.stopPropagation(); setIsFocusLocked(false); setIsFullScreenHeld(false); if (!isUserPaused) setIsPaused(false); }} className={`w-9 h-9 rounded-xl flex items-center justify-center backdrop-blur-xl border transition-all duration-[800ms] ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-90 relative overflow-hidden group ${isFocusLocked ? 'bg-blue-600/15 border-blue-400/15 shadow-[0_0_15px_rgba(59,130,246,0.25)]' : 'bg-white/5 border-white/5 opacity-50 hover:opacity-100'}`}>
                            <Cloud size={16} className={isFocusLocked ? 'text-blue-200' : 'text-white'} />
                        </button>
                    </div>
                )}

                {/* No z-index here: MainHeader places its own layers (z-[68] bar, z-[9999] close button). */}
                <div className="relative">
                    <MainHeader
                        isMenuOpen={isMenuOpen}
                        isNotificationsOpen={isNotificationsOpen}
                        handleOpenMenu={handleOpenMenu}
                        handleOpenNotifications={handleOpenNotifications}
                        setIsMenuOpen={setIsMenuOpen}
                        setIsNotificationsOpen={setIsNotificationsOpen}
                        shouldHideTopHeader={shouldHideMainHeader}
                        headerDockTransition={headerDockTransition}
                        isAnyDrawerOpen={isAnyDrawerOpen}
                        isOtherDrawerOpen={isOtherDrawerOpen}
                        isAuthenticated={isAuthenticated}
                        onCancelAddAccount={isAddingAccount ? () => setIsAddingAccount(false) : undefined}
                    />
                </div>

                {/* Back button for quoted post viewer — z-[65] sits below menu panels (z-[70]) but above feed */}
                {!!viewingQuotedPost && isAuthenticated && !shouldHideMainHeader && (
                    <div className="absolute top-0 left-0 right-0 z-[65] h-[52px] px-3 flex items-start pt-[7px] pointer-events-none">
                        <div className="flex items-center gap-2 ml-[48px] pointer-events-auto">
                            <button
                                aria-label="Close"
                                onClick={() => { setViewingQuotedPost(null); if (!isUserPaused) setIsPaused(false); }}
                                className={`h-[40px] w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl ${isAnyDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}
                            >
                                <Icons.ArrowLeft size={20} />
                            </button>
                        </div>
                    </div>
                )}

                <Suspense fallback={null}>
                <SideMenu
                    ref={sideMenuPanelRef}
                    isOpen={isMenuOpen}
                    onClose={() => { setIsMenuOpen(false); if (!isUserPaused) setIsPaused(false); }}
                    onTabChange={switchToPage}
                    unreadMessages={unreadMessages}
                    onLibrarySelect={handleLibrarySelect}
                    onSearchNavigate={handleSearchNavigate}
                    onOpenSettings={handleOpenSettings}
                    onManageFeeds={handleManageFeeds}
                    onOpenSearch={handleOpenSearch}
                    currentUser={currentUserProfile}
                    onAddAccount={() => { setIsMenuOpen(false); setIsAddingAccount(true); switchToPage(0, true); }}
                />
                </Suspense>
                <Suspense fallback={null}><NotificationsMenu
                    ref={notifMenuPanelRef}
                    isOpen={isNotificationsOpen}
                    onClose={() => { setIsNotificationsOpen(false); if (!isUserPaused) setIsPaused(false); }}
                    onUserClick={handleUserClick}
                    onOpenProfile={handleNavigateToProfile}
                    onOpenPost={(notif) => { const uri = notif.post ? notif.postUri : notif.goneRoot?.uri; if (uri) openNotificationPost(uri); }}
                    onNotificationClick={async (notif) => {
                        if (notif.type === 'FOLLOW') {
                            // Keep notifications open; open profile on top
                            handleUserClick(notif.user);
                            return;
                        }

                        // Each kind opens its post the same way (owner 2026-12-12): the post on the profile
                        // page's viewer; when that post is a reply, its thread behind with the comments in
                        // front at it, marked. A reply / quote / mention / new post: that post itself. A like /
                        // repost: the post it was on. Nothing to open: the person's card.
                        const own = notif.type === 'COMMENT' || notif.type === 'QUOTE' || notif.type === 'MENTION' || notif.type === 'POST';
                        const target = own ? notif.id : notif.type === 'LIKE' || notif.type === 'REPOST' ? notif.postUri : undefined;
                        if (target) await openNotificationThread(target, notif.user);
                        else handleUserClick(notif.user);
                    }}
                />
                </Suspense>

                <div className="flex-1 flex flex-col min-h-0 bg-black">
                    <div className="flex-1 min-h-0 rounded-b-[32px] overflow-hidden bg-black relative z-10 transition-all duration-300">
                        {/* The pager keeps the same scrolling in full screen (sideways swipes are off there via useTabSwipe):
                            switching it to overflow-hidden and back made phones redraw every tab, and photos and text posts flickered when leaving full screen. */}
                        {/* Pages change only with the dock / the app's own code (owner 2026-12-07), never with a
                            finger or a sideways wheel: overflow-x hidden can't be scrolled by the user, only by
                            scrollLeft. Before, a sideways swipe on a strip (topic bar, chips) that couldn't scroll
                            was passed on by the browser to this pager and moved to another page. Always hidden,
                            never switched (switching auto ⇄ hidden made phones redraw every tab). */}
                        <div ref={mainScrollRef} onScroll={handleHorizontalScroll} className="h-full w-full flex flex-row overflow-x-hidden snap-x snap-mandatory no-scrollbar">
                            <div className="min-w-full h-full snap-start snap-stop-always relative bg-black z-10">
                                <div className="w-full h-full relative">
                                    <div
                                        className={`absolute top-0 left-0 right-0 bottom-0 z-[200] transition-opacity duration-500 ${(!isAuthenticated || isAddingAccount) ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
                                    >
                                        {(!isAuthenticated || isAddingAccount) && (
                                            <LoginOverlay 
                                                onLoginSuccess={() => {
                                                    handleLoginSuccess();
                                                    setIsAddingAccount(false);
                                                }}
                                            />
                                        )}
                                    </div>

                                    <div
                                        className={`absolute top-0 left-0 right-0 z-50 pointer-events-none transition-all`}
                                        style={{ transition: headerDockTransition, opacity: shouldHideTopHeader ? 0 : 1, transform: shouldHideTopHeader ? 'translateY(-10px)' : 'translateY(0)' }}
                                    >
                                        <div className="absolute top-0 left-0 right-0 h-[52px] bg-gradient-to-b from-black/40 to-transparent pointer-events-none z-0" />
                                        <div className="flex justify-center items-center h-[52px] px-16 relative z-20">
                                            <div className={`relative z-10 h-[40px] flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full p-1 shadow-2xl mx-auto transition-all duration-300 gap-1 ${isAnyDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}>
                                                <div className="relative h-full flex items-center" ref={followingMenuRef}>
                                                    <button onClick={() => {
                                                        if (activeFeedType === 'FOLLOWING') setShowFollowingSortMenu(!showFollowingSortMenu);
                                                        else { doSwitchFeed('FOLLOWING', null); setShowFollowingSortMenu(false); setShowForYouMenu(false); setShowStoriesMenu(false); }
                                                    }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'FOLLOWING' && showFollowingSortMenu} className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 leading-none whitespace-nowrap ${activeFeedType === 'FOLLOWING' ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}>Following {activeFeedType === 'FOLLOWING' && (<Icons.ChevronDown size={10} className={`opacity-70 ${showFollowingSortMenu ? 'rotate-180' : ''} transition-transform`} />)}</button>
                                                    <AnimatedDropdown isOpen={showFollowingSortMenu} className="absolute top-full left-0 mt-2 z-50 origin-top-left"><div role="listbox" aria-label="Sort following feed" className="bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-1.5 min-w-[140px] overflow-hidden"><button role="option" aria-selected={followingSort === 'TIME'} onClick={() => { setFollowingSort('TIME'); setShowFollowingSortMenu(false); if (feedContainerRef.current) (feedContainerRef.current as any).scrollTop = 0; setActiveFeedItemIndex(0); }} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${followingSort === 'TIME' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}><span>Time</span>{followingSort === 'TIME' && <Icons.Check size={14} className="text-blue-500" />}</button><button role="option" aria-selected={followingSort === 'RELEVANCE'} onClick={() => { setFollowingSort('RELEVANCE'); setShowFollowingSortMenu(false); if (feedContainerRef.current) (feedContainerRef.current as any).scrollTop = 0; setActiveFeedItemIndex(0); }} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${followingSort === 'RELEVANCE' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}><span>Relevance</span>{followingSort === 'RELEVANCE' && <Icons.Check size={14} className="text-blue-500" />}</button></div></AnimatedDropdown>
                                                </div>
                                                <div className="relative h-full flex items-center" ref={forYouMenuRef}>
                                                    <button onClick={() => {
                                                        if (activeFeedType === 'FOR_YOU') setShowForYouMenu(!showForYouMenu);
                                                        else { doSwitchFeed('FOR_YOU', lastForYouUriRef.current); setShowForYouMenu(false); setShowFollowingSortMenu(false); setShowStoriesMenu(false); }
                                                    }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'FOR_YOU' && showForYouMenu} className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 leading-none whitespace-nowrap ${activeFeedType === 'FOR_YOU' ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}><ScrollingTabLabel text={selectedFeedTitle} containerClass="max-w-[100px]" textClass="text-[13px] font-bold leading-none" fadeLeft={true} />{activeFeedType === 'FOR_YOU' && (<Icons.ChevronDown size={10} className={`opacity-70 ${showForYouMenu ? 'rotate-180' : ''} transition-transform flex-shrink-0`} />)}</button>
                                                    <div ref={forYouDropdownRef}><AnimatedDropdown isOpen={showForYouMenu} className="fixed top-[46px] left-1/2 -translate-x-1/2 mt-0 z-[60] origin-top"><div className="bg-black/95 backdrop-blur-3xl saturate-150 border border-white/20 rounded-xl shadow-[0_20px_60px_rgba(0,0,0,1)] w-[240px] flex flex-col overflow-hidden relative"><div className="px-4 py-1.5 bg-black text-[8px] font-black text-zinc-400 uppercase tracking-[0.2em] text-center border-b border-white/5 select-none rounded-t-xl">Pinned Feeds</div><div role="listbox" aria-label="Pinned feeds" className="bg-transparent overflow-y-auto no-scrollbar py-0.5 relative scroll-smooth" style={{ maxHeight: 'calc(100dvh - 200px - env(safe-area-inset-bottom, 0px))' }} data-pinned-feeds-list>{feeds.filter(f => f.viewerState?.isPinned || f.name === 'For You' || activeFeedUri === f.uri).map(feed => { const FeedIcon = (Icons as any)[feed.icon || 'Hash'] || Icons.Hash; const isSelected = selectedFeedTitle === feed.name; return (<button key={feed.id || feed.uri} role="option" aria-selected={isSelected} onClick={() => { handleSwitchFeed(feed.name); setShowForYouMenu(false); }} className={`w-full flex items-center gap-3.5 px-5 py-2 transition-all group text-left bg-transparent border-0 ${isSelected ? 'bg-blue-500/10 border-l-[3px] border-blue-500' : 'hover:bg-white/5 border-l-[3px] border-transparent'}`}><div className={`flex-shrink-0 transition-all duration-300 ${isSelected ? 'text-blue-400 scale-110' : 'text-zinc-500 group-hover:text-white'}`}><FeedIcon size={17} strokeWidth={isSelected ? 3 : 2} /></div><div className={`flex-1 text-[13px] font-bold truncate ${isSelected ? 'text-blue-400' : 'text-zinc-300 group-hover:text-white'}`}>{feed.name}</div>{(!feed.viewerState?.isPinned && feed.name !== 'For You') && (<span onClick={(e) => { e.stopPropagation(); handleTogglePinFeed(feed.uri); }} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && handleTogglePinFeed(feed.uri)} className="p-1 transition-colors text-blue-500 hover:text-blue-400" title="Pin Feed"><Icons.Pin size={15} /></span>)}<span onClick={(e) => { e.stopPropagation(); setSelectedFeedInfo(feed); }} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelectedFeedInfo(feed)} className={`p-1 transition-colors ${isSelected ? 'text-blue-700 hover:text-blue-400' : 'text-zinc-700 hover:text-zinc-500'}`}><Icons.Info size={15} /></span></button>); })}</div><button onClick={() => { handleManageFeeds(); setShowForYouMenu(false); }} className="flex items-center justify-center gap-2 py-2.5 bg-black border-t border-white/5 hover:bg-white/10 transition-all group active:bg-white/15 rounded-b-xl"><Icons.Settings size={13} className="text-zinc-500 group-hover:text-white transition-colors" /><span className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400 group-hover:text-white transition-colors">Manage Feeds</span></button></div></AnimatedDropdown></div>
                                                </div>                                                <div className="relative h-full flex items-center" ref={storiesMenuRef}>
                                                    <button onClick={() => {
                                                        if (activeFeedType === 'STORIES') setShowStoriesMenu(!showStoriesMenu);
                                                        else { setActiveFeedType('STORIES'); setShowStoriesMenu(false); setShowFollowingSortMenu(false); setShowForYouMenu(false); }
                                                    }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'STORIES' && showStoriesMenu} aria-label="Stories" className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${activeFeedType === 'STORIES' ? 'bg-white shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}><Icons.Zap size={18} className={activeFeedType === 'STORIES' ? 'text-black' : ''} />{activeFeedType === 'STORIES' && (<Icons.ChevronDown size={10} className={`text-black opacity-100 ${showStoriesMenu ? 'rotate-180' : ''} transition-transform`} />)}</button>
                                                    <div ref={storiesDropdownRef}><AnimatedDropdown isOpen={showStoriesMenu} className="absolute top-full right-0 mt-2 z-50 origin-top-right"><div className="bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-1.5 w-[220px] flex flex-col max-h-[400px]"><div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center justify-between"><span>Recent Stories</span><span className="bg-white/10 px-1.5 py-0.5 rounded text-white">{storyGroups.length || 0}</span></div><div role="listbox" aria-label="Recent stories" className="overflow-y-auto no-scrollbar flex-1 space-y-0.5">{storyGroups.map((group, idx) => { const isActive = idx === activeFeedItemIndex && activeFeedType === 'STORIES'; return (<button role="option" aria-selected={isActive} key={group.user.id} onClick={() => { setActiveFeedItemIndex(idx); setShowStoriesMenu(false); }} className={`w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left transition-all group ${isActive ? 'bg-white/10' : 'hover:bg-white/5'}`}><div className={`relative p-[1.5px] rounded-full ${isActive ? 'bg-gradient-to-tr from-yellow-400 to-red-500' : 'bg-white/20 group-hover:bg-white/40'}`}><img src={group.user.avatarUrl} className="w-8 h-8 rounded-full border-2 border-[#1a1a1a] object-cover" alt="" /></div><div className="flex-1 min-w-0"><div className={`text-[12px] font-bold truncate ${isActive ? 'text-white' : 'text-gray-300'}`}>{group.user.displayName}</div><div className="text-[10px] text-gray-500 font-medium truncate">{group.lastUpdated || '2h'}</div></div>{isActive && <div className="w-2 h-2 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)] animate-pulse"></div>}</button>); })}</div></div></AnimatedDropdown></div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    {/* Pull to refresh: below the feed header and its buttons. */}
                                    <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} />
                                    <div
                                        ref={feedContainerRef}
                                        className="w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-behavior-y-contain touch-pan-y rounded-b-[20px] relative z-20 bg-black shadow-[0_-20px_60px_rgba(0,0,0,0.8)]"
                                        style={{ overflowAnchor: 'none', ...pullContentStyle }}
                                        {...pullHandlers}
                                        onScroll={(e) => {
                                            const el = e.currentTarget;
                                            const newIndex = Math.round(el.scrollTop / el.clientHeight);
                                            if (newIndex !== activeFeedItemIndex) {
                                                setActiveFeedItemIndex(newIndex);
                                                localStorage.setItem('skyreels_has_scrolled', 'true');
                                                setIsPaused(false);
                                                setIsUserPaused(false);
                                            }
                                        }}
                                    >
                                        {isLoadingFeed ? <div className="w-full h-full flex items-center justify-center"><Icons.Loader2 className="animate-spin" /></div> :
                                            feedError && currentFeedPosts.length === 0 ? (
                                                <div onClick={initializeRealData} className="w-full h-full flex flex-col items-center justify-center gap-4 cursor-pointer bg-black active:scale-[0.98] transition-transform">
                                                    <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-2">
                                                        <Icons.WifiOff size={28} className="text-red-500" />
                                                    </div>
                                                    <div className="text-white font-bold text-center px-8 text-[15px] max-w-[280px]">
                                                        {feedError}
                                                    </div>
                                                    <button className="px-6 py-2.5 bg-white/10 hover:bg-white/20 rounded-full font-bold text-sm text-white transition-colors mt-2 uppercase tracking-wider">Try Again</button>
                                                </div>
                                            ) : currentFeedPosts.map((post, index) => {
                                                const isVirtualVisible = Math.abs(index - activeFeedItemIndex) <= FEED_VIRTUAL_WINDOW;
                                                if (!isVirtualVisible) {
                                                    return <div key={post.id} className="relative w-full h-full bg-black snap-start snap-stop-always" />;
                                                }
                                                return (
                                                    <FeedItem
                                                        key={post.id}
                                                        post={post}
                                                        isActive={index === activeFeedItemIndex && activeIndex === TAB.HOME}
                                                        isNearActive={isVirtualVisible}
                                                        onUserClick={handleUserClick}
                                                        onTagClick={handleTagClick}
                                                        onQuoteClick={handleQuoteClick}
                                                    />
                                                );
                                            })}
                                        {/* Error indicator when fetching more */}
                                        {feedError && currentFeedPosts.length > 0 && (
                                            <div onClick={() => fetchNextPage()} className="w-full h-full snap-start snap-stop-always flex flex-col items-center justify-center bg-black cursor-pointer group">
                                                <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300">
                                                    <Icons.RefreshCw size={24} className="text-red-500" />
                                                </div>
                                                <div className="text-white/60 font-bold text-[14px] text-center px-8">{feedError}</div>
                                                <button className="px-6 py-2.5 mt-5 bg-white/10 group-hover:bg-white/20 rounded-full font-bold text-xs text-white transition-colors uppercase tracking-widest">Retry Loading</button>
                                            </div>
                                        )}
                                        {/* Loading indicator when fetching more */}
                                        {isFetchingMore && (
                                            <div className="w-full h-24 snap-start snap-stop-always flex items-center justify-center bg-black">
                                                <Icons.Loader2 className="animate-spin text-white/50" />
                                            </div>
                                        )}
                                        <div ref={infiniteSentinelRef} className="w-full h-px opacity-0 pointer-events-none" />
                                    </div>
                                </div>
                            </div>
                            <div className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20">
                                <Suspense fallback={<div className="w-full h-full bg-black" />}>
                                <SearchTab ref={searchTabRef} isAuthenticated={isAuthenticated} isOnScreen={activeIndex === TAB.SEARCH} onOpenMenu={handleOpenMenu} onOpenNotifications={handleOpenNotifications} activeTab={searchActiveTab} onTabChange={setSearchActiveTab} shouldFocusSearch={shouldFocusSearch} onSearchFocusHandled={() => setShouldFocusSearch(false)} externalSearchQuery={externalSearchQuery} onExternalSearchHandled={() => setExternalSearchQuery('')} onUserClick={handleUserClick} onPostClick={(post) => { setProfileSelectedPost(post); setIsPaused(true); scrollToPage(3, true); }} onFeedClick={handleOpenFeedFromSearch} onFeedInfo={setSelectedFeedInfo} savedFeeds={feeds} onToggleSave={handleToggleSaveFeed} isPaused={isPaused} isMuted={isGlobalMuted} onToggleMute={() => setIsGlobalMuted(!isGlobalMuted)} onContextMenuClick={handleOpenContextMenu} isFullScreen={isGlobalFocused} isFocusLocked={isFocusLocked} onToggleFocusLock={setIsFocusLocked} isDrawerOpen={isAnyDrawerOpen} />
                                </Suspense>
                            </div>
                            <div className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20">
                                <Suspense fallback={<div className="w-full h-full bg-black" />}>
                                <ActivityTab swipeRef={messagesSwipeRef} startChatWithUser={pendingChatUser} onChatStarted={() => setPendingChatUser(null)} onChatOpen={setIsChatOpen} onChatConvoChange={setActiveChatConvo} onUserInfoClick={(user) => handleNavigateToProfile(user)} isAuthenticated={isAuthenticated} activeConvoOverride={activeChatConvo} />
                                </Suspense>
                            </div>
                            <div className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20">
                                <Suspense fallback={<div className="w-full h-full bg-black" />}>
                                <ProfileTab
                                    swipeRef={profileSwipeRef}
                                    user={profileUser || currentUserProfile}
                                    currentUser={currentUserProfile}
                                    onBack={() => { setProfileUser(null); if (previousTabIndex !== null) { scrollToPage(previousTabIndex, true); setPreviousTabIndex(null); } }}
                                    onEditProfile={() => setIsEditProfileOpen(true)}
                                    onUserClick={handleUserClick}
                                    onOpenIdentityDetails={handleOpenIdentityDetails}
                                    onFeedInfo={setSelectedFeedInfo}
                                    onListInfo={setSelectedListInfo}
                                    onTagClick={handleTagClick}
                                    isPaused={isPaused}
                                    isMuted={isGlobalMuted}
                                    onToggleMute={() => setIsGlobalMuted(!isGlobalMuted)}
                                    onToggleSave={handleToggleBookmark}
                                    onContextMenuClick={handleOpenContextMenu}
                                    onSetFullScreen={setIsFullScreenHeld}
                                    onSetPaused={setIsPaused}
                                    checkIsSaved={isPostSaved}
                                    selectedPost={profileSelectedPost}
                                    onSelectPost={setProfileSelectedPost}
                                    onCommentClick={handleOpenProfileReply}
                                    onPostClick={(post) => { setProfileSelectedPost(post); setIsPaused(true); }}
                                    onOpenLinks={() => handleOpenLinks(profileUser || currentUserProfile as User)}
                                    onOpenProfileMenu={handleOpenProfileMenu}
                                    onShareProfile={handleShareProfile}
                                    isFocusLocked={isFocusLocked}
                                    onToggleFocusLock={setIsFocusLocked}
                                    isDrawerOpen={isAnyDrawerOpen}
                                    onDiscover={() => { setSearchActiveTab('EXPLORE'); scrollToPage(1, true); }}
                                    onOpenFollows={(type, u) => { setFollowsDrawerUser(u); setFollowsDrawerType(type); setIsFollowsDrawerOpen(true); setIsPaused(true); }}
                                />
                                </Suspense>
                            </div>
                        </div>
                    </div>

                    <AppDock
                        activeIndex={activeIndex}
                        shouldHideBottomNav={shouldHideBottomNav}
                        keepSpace={isAuthenticated}
                        headerDockTransition={headerDockTransition}
                        scrollToPage={switchToPage}
                        setCreateModalOpen={setCreateModalOpen}
                        setIsPaused={setIsPaused}
                        profileSelectedPost={profileSelectedPost}
                        setProfileSelectedPost={setProfileSelectedPost}
                        profileUser={profileUser}
                        setProfileUser={setProfileUser}
                        viewingUser={viewingUser}
                        setViewingUser={setViewingUser}
                        isChatOpen={isChatOpen}
                        hasUnreadChats={hasUnreadChats}
                        onChatClose={() => setActiveChatConvo(null)}
                        onReloadHome={() => {
                            if (feedContainerRef.current) feedContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                            setActiveFeedItemIndex(0);
                            initializeRealData();
                        }}
                        previousTabIndex={previousTabIndex}
                        onRestorePreviousTab={() => {
                            if (previousTabIndex !== null) {
                                scrollToPage(previousTabIndex);
                                setPreviousTabIndex(null);
                            }
                        }}
                        searchTabRef={searchTabRef}
                        onDockSameTap={handleDockSameTap}
                    />
                </div>

                <ExitHint />
                <ReportDrawer />
                <MembershipDrawer />

                <Notices />
                <GlobalModals
                    {...Object.assign({}, {
                        selectedFeedInfo, setSelectedFeedInfo, handleCreatorClickFromFeed,
                        selectedListInfo, setSelectedListInfo,
                        handleToggleSaveFeed, handleTogglePinFeed, viewingUser, setViewingUser,
                        isUserPaused, setIsPaused, handleOpenProfileMenu, handleShareProfile,
                        setProfileSelectedPost,
                        handleOpenIdentityDetails, handleNavigateToProfile, handleMessageUser,
                        handleUserClick, isContextMenuOpen, setContextMenuOpen, selectedPost,
                        handleHidePost, isPostSaved, setBookmarkedPosts, handleToggleBookmark, isProfileMenuOpen,
                        setIsProfileMenuOpen, profileMenuUser, contextCommentText: contextCommentText ?? '', contextCommentUri: contextCommentUri ?? '',
                        contextCommentId: contextCommentId ?? '', isEditProfileOpen, setIsEditProfileOpen, isIdentityDetailsOpen,
                        setIsIdentityDetailsOpen, identityUser, isLinksDrawerOpen, setIsLinksDrawerOpen,
                        isManageFeedsOpen, setIsManageFeedsOpen, feeds, setFeeds, handleSwitchFeed, handleSaveFeedLayout,
                        handleDiscoverFeeds: () => {
                            setIsLibraryDrawerOpen(false);
                            setIsManageFeedsOpen(false);
                            setSearchActiveTab('EXPLORE');
                            scrollToPage(1, true);
                        }, isSettingsOpen, setIsSettingsOpen, settings,
                        handleOpenLinks, activeLinksUser,
                        handleUpdateSetting, isLibraryDrawerOpen, setIsLibraryDrawerOpen, libraryOpenId, handleOpenLibraryPost,
                        libraryInitialTab, isCreateModalOpen, setCreateModalOpen, quotePost,
                        setQuotePost, currentUserProfile, isCommentDrawerOpen, setCommentDrawerOpen,
                        setWasDrawerOpenBeforeProfile, isShareDrawerOpen, setShareDrawerOpen,
                        shareTarget, handleTagClick, onProfileUpdated: checkSession, profileUser,
                        onOpenFollows: (type: 'followers' | 'following', u: User) => { setFollowsDrawerUser(u); setFollowsDrawerType(type); setIsFollowsDrawerOpen(true); setIsPaused(true); },
                        isFollowsDrawerOpen, setIsFollowsDrawerOpen, followsDrawerUser, followsDrawerType
                    })}
                />
            </div>
        </HashRouter>
    );
};

export default App;