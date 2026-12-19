import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { HashRouter } from 'react-router-dom';
import { type SearchTabHandle } from './components/SearchTab';
import type { ProfileSwipeHandle } from './components/ProfileTab';
import type { MessagesSwipeHandle } from './components/ActivityTab';
import ReportDrawer from './components/ReportDrawer';
import MembershipDrawer from './components/MembershipDrawer';
import AccountsDrawer from './components/AccountsDrawer';
import HomeFeedSelector from './components/HomeFeedSelector';
import HomeFeed from './components/HomeFeed';

// Lazy-loaded tabs — not needed on first paint; each becomes its own JS chunk
const SearchTab = React.lazy(() => import('./components/SearchTab'));
const ActivityTab = React.lazy(() => import('./components/ActivityTab'));
const ProfileTab = React.lazy(() => import('./components/ProfileTab'));
const SideMenu = React.lazy(() => import('./components/SideMenu'));
const NotificationsMenu = React.lazy(() => import('./components/NotificationsTab'));
import LoginOverlay from './components/LoginOverlay';
import MainHeader from './components/MainHeader';
import { useKeyboardFrame } from './hooks/useKeyboardFrame';
import AppDock from './components/AppDock';
import GlobalModals from './components/GlobalModals';
import Notices from './components/Notices';

import { Icons } from './constants';
import { Post, User, StoryGroup } from './types';
import { getProfile, canMessage } from './services/atp';
import { notify } from './services/notices';

import { useAppInitialization } from './hooks/useAppInitialization';
import { useHomeFeed } from './hooks/useHomeFeed';
import { useBookmarks } from './hooks/useBookmarks';
import { useFollowsDrawer } from './hooks/useFollowsDrawer';
import { usePostOpeners } from './hooks/usePostOpeners';
import { useEscapeKey } from './hooks/useEscapeKey';
import { useAppBackHistory } from './hooks/useAppBackHistory';
import { usePageSwipes } from './hooks/usePageSwipes';
import { useDockSameTap } from './hooks/useDockSameTap';
import { useUpdateSetting } from './hooks/useUpdateSetting';
import { useAppStore } from './store/useAppStore';
import { goBack, markPageSwitch } from './services/backNavigation';
import ExitHint from './components/ExitHint';
import { useUnreadChatsQuery } from './hooks/useQueries';
import { initCapacitor, onHardwareBack } from './services/capacitor';
import { TAB_SCROLL_DURATION_MS, TAB_SETTLE_MS, OUT_OF_FOCUS_CLASS } from './config';
import { Cloud } from './components/AppLogo';

/**
 * The app's frame: the four pages side by side (Home, Search, Messages, Profile), the header, the dock,
 * the side menu and notifications panel, and every drawer (GlobalModals). Each part's own logic lives in
 * its hook: the Home feed (useHomeFeed), back history (useAppBackHistory), Escape (useEscapeKey), sideways
 * swipes (usePageSwipes), dock taps (useDockSameTap), opening posts (usePostOpeners).
 */
const App: React.FC = () => {
    const { isAuthChecking, isAuthenticated, currentUserProfile, accounts: initAccounts, switchAccount: initSwitchAccount, handleLoginSuccess, checkSession } = useAppInitialization();

    const [activeIndex, setActiveIndex] = useState(0);
    // Destination tab. Unlike activeIndex, it skips the tabs a scroll passes through.
    const [settledTab, setSettledTab] = useState(0);
    const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 } as const;
    const [previousTabIndex, setPreviousTabIndex] = useState<number | null>(null);
    const [searchActiveTab, setSearchActiveTab] = useState<'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE'>('EXPLORE');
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
        isExploreTopicsOpen, setIsExploreTopicsOpen, setIsFeedsTopicsOpen, isNotifDetailsOpen, setIsNotifDetailsOpen,
        isProfileMenuOpen, setIsProfileMenuOpen,
        reportTarget,
        membershipTarget, setMembershipTarget, isAccountsOpen, setIsAccountsOpen,

        viewingUser, setViewingUser,
        profileUser, setProfileUser,
        profileMenuUser, setProfileMenuUser,
        identityUser, setIdentityUser,
        activeLinksUser, setActiveLinksUser,
        profileSelectedPost, setProfileSelectedPost,
        selectedPost, setSelectedPost, viewingQuotedPost, setViewingQuotedPost,
        quotePost, setQuotePost,
        shareTarget, setShareTarget,

        isChatOpen, setIsChatOpen,
        activeChatConvo, setActiveChatConvo,
        pendingChatUser, setPendingChatUser,

        isGlobalMuted, setIsGlobalMuted,
        isPaused, setIsPaused,
        isUserPaused,
        isFullScreenHeld, setIsFullScreenHeld,
        isFocusLocked, setIsFocusLocked,

        settings,
    } = useAppStore();

    const follows = useFollowsDrawer();
    const [libraryInitialTab, setLibraryInitialTab] = useState('Saved');

    const { setAccounts, setSwitchAccount } = useAppStore();
    useEffect(() => {
        setAccounts(initAccounts);
    }, [initAccounts, setAccounts]);

    useEffect(() => {
        setSwitchAccount(() => initSwitchAccount);
    }, [initSwitchAccount, setSwitchAccount]);

    const [isAddingAccount, setIsAddingAccount] = useState(false);

    // Unread messages (no requests, no muted chats): the dock's red dot and the menu's badge.
    const { data: unreadMessages = 0 } = useUnreadChatsQuery(!!isAuthenticated, !!settings.demoMessages);
    const hasUnreadChats = unreadMessages > 0;

    // ── Capacitor: init native APIs on mount ──
    useEffect(() => {
        initCapacitor();
    }, []);

    // The Home page's feed: its posts, loading more, refreshing, the post on screen, the saved feeds.
    const homeFeed = useHomeFeed({ isAuthenticated, isAuthChecking, hideTextOnly: settings.hideTextOnly });
    const {
        activeFeedType, setActiveFeedType, activeFeedUri, selectedFeedTitle, feeds, setFeeds, followingSort, setFollowingSort,
        doSwitchFeed, lastForYouUriRef, activeFeedItemIndex, setActiveFeedItemIndex, feedContainerRef,
        handleToggleSaveFeed, handleTogglePinFeed, handleSaveFeedLayout, initializeRealData, setHiddenPostIds,
    } = homeFeed;
    const { isPostSaved, setBookmarkedPosts, handleToggleBookmark } = useBookmarks();

    // ── PWA shortcut deep-link: ?tab=search|activity routes to correct tab on launch ──
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const tab = params.get('tab');
        if (tab === 'search') scrollToPage(TAB.SEARCH, true);
        else if (tab === 'activity') scrollToPage(TAB.ACTIVITY, true);
    }, []);

    const [selectedFeedInfo, setSelectedFeedInfo] = useState<any>(null);
    /** A list opened from a profile's Lists tab (ListInfoDrawer). */
    const [selectedListInfo, setSelectedListInfo] = useState<any>(null);
    const [showFollowingSortMenu, setShowFollowingSortMenu] = useState(false);
    const [showForYouMenu, setShowForYouMenu] = useState(false);
    const [showStoriesMenu, setShowStoriesMenu] = useState(false);
    const mainScrollRef = useRef<HTMLDivElement>(null);
    const searchTabRef = useRef<SearchTabHandle>(null);
    const profileSwipeRef = useRef<ProfileSwipeHandle>(null);
    const messagesSwipeRef = useRef<MessagesSwipeHandle>(null);

    const handleUpdateSetting = useUpdateSetting();

    useEscapeKey({
        activeIndex, drawerTriggerRef, showForYouMenu, setShowForYouMenu, showFollowingSortMenu, setShowFollowingSortMenu,
        showStoriesMenu, setShowStoriesMenu, isFollowsDrawerOpen: follows.isOpen, setIsFollowsDrawerOpen: follows.setIsOpen,
        previousTabIndex, setPreviousTabIndex, scrollToPage: (index, immediate) => scrollToPage(index, immediate),
    });

    // ── Capacitor: Android hardware back button (same history as the browser) ──
    useEffect(() => onHardwareBack(goBack), []);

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
        setIsFeedsTopicsOpen(false); setIsProfileMenuOpen(false); follows.setIsOpen(false); setSelectedFeedInfo(null);
        setSelectedListInfo(null); setViewingQuotedPost(null); setMembershipTarget(null); setIsAccountsOpen(false);
    };
    const handleNavigateToProfile = (user: User) => { closeOverlays(); setProfileSelectedPost(null); setProfileUser(user); setPreviousTabIndex(activeIndex); scrollToPage(3, true); };
    /** A profile's Message button: their chat on Messages, or a notice (and we stay on the profile) when
     *  they don't take messages from me. If Bluesky can't tell, Messages tries and says why it couldn't. */
    const handleMessageUser = async (user: User) => {
        const open = await canMessage(user.id).catch(() => true);
        if (!open) { notify(`@${user.handle} doesn't accept messages`, 'CircleAlert'); return; }
        closeOverlays(); setPendingChatUser(user); scrollToPage(2, true);
    };
    // Stable references: otherwise every post re-renders in the middle of a swipe.
    // Safe with no dependencies: they only use state setters and refs.
    const handleUserClick = useCallback((user: User) => { setViewingUser(user); setIsPaused(true); }, []);
    const { playOpenedPost, openNotificationThread, openNotificationPost, openProfileReply } =
        usePostOpeners({ scrollToPage: (index, immediate) => scrollToPage(index, immediate), onUserClick: handleUserClick });
    const handleTagClick = useCallback((tag: string) => { closeOverlays(); setExternalSearchQuery(tag); setShouldFocusSearch(true); scrollToPage(1, true); }, []);
    const handleQuoteClick = useCallback((post: Post) => { setQuotePost(post); setCreateModalOpen(true); setIsPaused(true); }, []);
    const handleOpenContextMenu = (post: Post) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setSelectedPost(post); setContextMenuOpen(true); setIsPaused(true); };
    const handleOpenIdentityDetails = (user: User) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setIdentityUser(user); setIsIdentityDetailsOpen(true); setIsPaused(true); };

    const [libraryOpenId, setLibraryOpenId] = useState(0);
    const handleLibrarySelect = (tabName: string) => { setLibraryInitialTab(tabName); setLibraryOpenId(n => n + 1); setIsLibraryDrawerOpen(true); };
    /** A post from the Library opens on the Profile page's viewer; back returns to the Library as it was. */
    const handleOpenLibraryPost = (post: Post) => { closeOverlays(); setProfileSelectedPost(post); playOpenedPost(); scrollToPage(3, true); };
    const handleSearchNavigate = (tab: 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE') => { scrollToPage(1, true); setTimeout(() => setSearchActiveTab(tab), 400); };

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
    useAppBackHistory({
        isAuthenticated, settledTab, scrollToPage, homeFeed, searchActiveTab, setSearchActiveTab,
        isAddingAccount, setIsAddingAccount, showForYouMenu, setShowForYouMenu,
        showFollowingSortMenu, setShowFollowingSortMenu, showStoriesMenu, setShowStoriesMenu,
        libraryInitialTab, setLibraryInitialTab, follows, selectedFeedInfo, setSelectedFeedInfo,
        selectedListInfo, setSelectedListInfo, previousTabIndex, setPreviousTabIndex,
    });

    // ── Horizontal swipes: only between the tabs of the page on screen ──
    // Only once the pager is on screen (not while "Loading..." shows).
    usePageSwipes({
        mainScrollRef, enabled: !isAuthChecking && isAuthenticated && !isFullScreenHeld && !isFocusLocked && !isMenuOpen && !isNotificationsOpen,
        activeIndex, isChatOpen, sideMenuPanelRef, notifMenuPanelRef, onOpenMenu: handleOpenMenu, onOpenNotifications: handleOpenNotifications,
        searchTabRef, messagesSwipeRef, profileSwipeRef,
    });

    const handleDockSameTap = useDockSameTap({
        activeIndex, homeFeed, isFollowsDrawerOpen: follows.isOpen, setIsFollowsDrawerOpen: follows.setIsOpen,
        setPreviousTabIndex, searchTabRef, messagesSwipeRef, profileSwipeRef,
    });

    const handleOpenProfileMenu = useCallback((user: User) => {
        setProfileMenuUser(user);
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

    /** The creator's name in the feed details drawer → their card. */
    const handleCreatorClickFromFeed = async (actor: string) => {
        const user = await getProfile(actor);
        if (!user) return;
        setSelectedFeedInfo(null);
        handleUserClick(user);
    };

    const storyGroups: StoryGroup[] = [];

    // Drawers other than the side menu / notifications panel (see MainHeader).
    const isOtherDrawerOpen = !!viewingUser || !!selectedFeedInfo || !!selectedListInfo || isCreateModalOpen || isCommentDrawerOpen || isShareDrawerOpen || isContextMenuOpen || isEditProfileOpen || isIdentityDetailsOpen || isLinksDrawerOpen || isManageFeedsOpen || isSettingsOpen || isLibraryDrawerOpen || isExploreTopicsOpen || isNotifDetailsOpen || isProfileMenuOpen || follows.isOpen || !!reportTarget || !!membershipTarget || isAccountsOpen;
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

    // A chat with the keyboard up: the app follows the visible part of the screen (hooks/useKeyboardFrame.ts).
    const keyboardFrame = useKeyboardFrame(isChatOpen && activeIndex === TAB.ACTIVITY);
    if (isAuthChecking) return <div className="flex h-screen w-full bg-black items-center justify-center text-white">Loading...</div>;
    const isGlobalFocused = isFullScreenHeld || isFocusLocked;
    // Adding an account: only the login and an X where the bell is (owner 2026-12-09).
    const shouldHideBottomNav = isGlobalFocused || !isAuthenticated || isAddingAccount;
    const shouldHideTopHeader = isGlobalFocused || isAddingAccount;
    const shouldHideMainHeader = isGlobalFocused;
    const headerDockTransition = 'all 450ms cubic-bezier(0.32, 0.72, 0, 1)';

    return (
        <HashRouter>
            <div data-sound={isGlobalMuted ? "off" : "on"} style={keyboardFrame} className={`flex flex-col h-[100dvh] w-full dark:bg-black bg-white font-sans text-white overflow-hidden md:max-w-md mx-auto relative shadow-none border-none`}>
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
                                                    // Reloading for the new account: leave the login screen as it is.
                                                    if (!handleLoginSuccess()) setIsAddingAccount(false);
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
                                            <HomeFeedSelector
                                                activeFeedType={activeFeedType} setActiveFeedType={setActiveFeedType} activeFeedUri={activeFeedUri}
                                                selectedFeedTitle={selectedFeedTitle} feeds={feeds} followingSort={followingSort} setFollowingSort={setFollowingSort}
                                                doSwitchFeed={doSwitchFeed} lastForYouUriRef={lastForYouUriRef} handleSwitchFeed={handleSwitchFeed}
                                                handleTogglePinFeed={handleTogglePinFeed} handleManageFeeds={handleManageFeeds} setSelectedFeedInfo={setSelectedFeedInfo}
                                                storyGroups={storyGroups} activeFeedItemIndex={activeFeedItemIndex} setActiveFeedItemIndex={setActiveFeedItemIndex}
                                                feedContainerRef={feedContainerRef} isAnyDrawerOpen={isAnyDrawerOpen}
                                                showFollowingSortMenu={showFollowingSortMenu} setShowFollowingSortMenu={setShowFollowingSortMenu}
                                                showForYouMenu={showForYouMenu} setShowForYouMenu={setShowForYouMenu}
                                                showStoriesMenu={showStoriesMenu} setShowStoriesMenu={setShowStoriesMenu}
                                            />
                                        </div>
                                    </div>
                                    <HomeFeed feed={homeFeed} isOnScreen={activeIndex === TAB.HOME} onUserClick={handleUserClick} onTagClick={handleTagClick} onQuoteClick={handleQuoteClick} />
                                </div>
                            </div>
                            <div className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20">
                                <Suspense fallback={<div className="w-full h-full bg-black" />}>
                                <SearchTab ref={searchTabRef} isAuthenticated={isAuthenticated} isOnScreen={activeIndex === TAB.SEARCH} onOpenMenu={handleOpenMenu} onOpenNotifications={handleOpenNotifications} activeTab={searchActiveTab} onTabChange={setSearchActiveTab} shouldFocusSearch={shouldFocusSearch} onSearchFocusHandled={() => setShouldFocusSearch(false)} externalSearchQuery={externalSearchQuery} onExternalSearchHandled={() => setExternalSearchQuery('')} onUserClick={handleUserClick} onListInfo={setSelectedListInfo} onPostClick={(post) => { setProfileSelectedPost(post); playOpenedPost(); scrollToPage(3, true); }} onFeedClick={handleOpenFeedFromSearch} onFeedInfo={setSelectedFeedInfo} savedFeeds={feeds} onToggleSave={handleToggleSaveFeed} isPaused={isPaused} isMuted={isGlobalMuted} onToggleMute={() => setIsGlobalMuted(!isGlobalMuted)} onContextMenuClick={handleOpenContextMenu} isFullScreen={isGlobalFocused} isFocusLocked={isFocusLocked} onToggleFocusLock={setIsFocusLocked} isDrawerOpen={isAnyDrawerOpen} />
                                </Suspense>
                            </div>
                            <div className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20">
                                <Suspense fallback={<div className="w-full h-full bg-black" />}>
                                <ActivityTab swipeRef={messagesSwipeRef} startChatWithUser={pendingChatUser} onChatStarted={() => setPendingChatUser(null)} onChatOpen={setIsChatOpen} onChatConvoChange={setActiveChatConvo} onUserInfoClick={handleUserClick} isAuthenticated={isAuthenticated} activeConvoOverride={activeChatConvo} />
                                </Suspense>
                            </div>
                            <div className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20">
                                <Suspense fallback={<div className="w-full h-full bg-black" />}>
                                <ProfileTab
                                    swipeRef={profileSwipeRef}
                                    isOnScreen={activeIndex === TAB.PROFILE}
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
                                    onCommentClick={openProfileReply}
                                    onPostClick={(post) => { setProfileSelectedPost(post); playOpenedPost(); }}
                                    onOpenLinks={() => handleOpenLinks(profileUser || currentUserProfile as User)}
                                    onMessageUser={handleMessageUser}
                                    onOpenProfileMenu={handleOpenProfileMenu}
                                    onShareProfile={handleShareProfile}
                                    isFocusLocked={isFocusLocked}
                                    onToggleFocusLock={setIsFocusLocked}
                                    isDrawerOpen={isAnyDrawerOpen}
                                    onOpenFollows={follows.open}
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
                <AccountsDrawer
                    currentUser={currentUserProfile}
                    onAddAccount={() => { setIsAccountsOpen(false); setIsMenuOpen(false); setIsAddingAccount(true); switchToPage(0, true); }}
                    onViewProfile={(user, isActive) => {
                        if (isActive) { closeOverlays(); switchToPage(TAB.PROFILE, true); }
                        else handleNavigateToProfile(user);
                    }}
                />

                <Notices />
                <GlobalModals
                    {...Object.assign({}, {
                        selectedFeedInfo, setSelectedFeedInfo, handleCreatorClickFromFeed,
                        selectedListInfo, setSelectedListInfo,
                        handleToggleSaveFeed, handleTogglePinFeed, viewingUser, setViewingUser,
                        isUserPaused, setIsPaused, handleOpenProfileMenu, handleShareProfile,
                        handleOpenIdentityDetails, handleNavigateToProfile, handleMessageUser,
                        handleUserClick, isContextMenuOpen, setContextMenuOpen, selectedPost,
                        handleHidePost, isPostSaved, setBookmarkedPosts, handleToggleBookmark, isProfileMenuOpen,
                        setIsProfileMenuOpen, profileMenuUser, isEditProfileOpen, setIsEditProfileOpen, isIdentityDetailsOpen,
                        setIsIdentityDetailsOpen, identityUser, isLinksDrawerOpen, setIsLinksDrawerOpen,
                        isManageFeedsOpen, setIsManageFeedsOpen, feeds, setFeeds, handleSaveFeedLayout,
                        // A feed chosen in My Feeds plays on Home, from any page (owner 2026-12-16).
                        handleSwitchFeed: (name: string) => { handleSwitchFeed(name); scrollToPage(TAB.HOME, true); },
                        handleOpenFollowing: () => { doSwitchFeed('FOLLOWING', null); scrollToPage(TAB.HOME, true); },
                        handleDiscoverFeeds: () => {
                            setIsLibraryDrawerOpen(false);
                            setIsManageFeedsOpen(false);
                            setSearchActiveTab('FEEDS'); // owner 2026-12-18: straight to Discover's Feeds tab
                            scrollToPage(1, true);
                        }, isSettingsOpen, setIsSettingsOpen, settings,
                        handleOpenLinks, activeLinksUser,
                        handleUpdateSetting, isLibraryDrawerOpen, setIsLibraryDrawerOpen, libraryOpenId, handleOpenLibraryPost,
                        libraryInitialTab, isCreateModalOpen, setCreateModalOpen, quotePost,
                        setQuotePost, currentUserProfile, isCommentDrawerOpen, setCommentDrawerOpen,
                        isShareDrawerOpen, setShareDrawerOpen,
                        shareTarget, handleTagClick, onProfileUpdated: checkSession, profileUser,
                        onOpenFollows: follows.open,
                        isFollowsDrawerOpen: follows.isOpen, setIsFollowsDrawerOpen: follows.setIsOpen, followsDrawerUser: follows.user, followsDrawerType: follows.type, followsDrawerPost: follows.postUri
                    })}
                />
            </div>
        </HashRouter>
    );
};

export default App;
