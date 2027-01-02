import { useBackOverlay } from './hooks/useBackState';
import { getPostOnScreen } from './utils/desktop';
import { setTileMenu, useTileMenu } from './utils/tileMenu';
import { useAddress } from './hooks/useAddress';
import { addressPart, feedAddress, profileAddress, searchAddress, settingsAddress, readAddress, type Place } from './utils/address';
import { useMiniVideo } from './hooks/useMiniVideo';
import { setPhotoZoom, usePhotoZoom } from './utils/photoZoom';
import { loadPart } from './utils/newVersion';
import { desktopPart, preloadDesktopParts } from './utils/lazyOnOpen';
import { staysBeside, type SidePage } from './utils/sideMode';
import { setOpenedList, type PostList } from './utils/openedList';
import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { HashRouter } from 'react-router-dom';
import { type SearchTabHandle } from './components/search/SearchTab';
import type { ProfileSwipeHandle } from './components/profile/ProfileTab';
import type { MessagesSwipeHandle } from './components/messages/ActivityTab';
import ReportDrawer from './components/drawers/ReportDrawer';
import MembershipDrawer from './components/profile/MembershipDrawer';
import HashtagMenu from './components/drawers/HashtagMenu';
import ViewsDrawer from './components/drawers/ViewsDrawer';
import AiDrawer from './components/drawers/AiDrawer';
import AccountsDrawer from './components/app/AccountsDrawer';
import HomeFeedSelector from './components/feed/HomeFeedSelector';
import HomeFeed from './components/feed/HomeFeed';
import StoriesSoon from './components/feed/StoriesSoon';

// Lazy-loaded tabs — not needed on first paint; each becomes its own JS chunk
const pageCode = {
    search: () => loadPart(() => import('./components/search/SearchTab')),
    messages: () => loadPart(() => import('./components/messages/ActivityTab')),
    profile: () => loadPart(() => import('./components/profile/ProfileTab')),
};
const SearchTab = React.lazy(pageCode.search);
const ActivityTab = React.lazy(pageCode.messages);
const ProfileTab = React.lazy(pageCode.profile);
const SideMenu = React.lazy(() => loadPart(() => import('./components/app/SideMenu')));
const NotificationsMenu = React.lazy(() => loadPart(() => import('./components/notifications/NotificationsTab')));
const DesktopFrame = desktopPart(() => import('./components/desktop/DesktopFrame'));
const ShortcutsDialog = desktopPart(() => import('./components/desktop/ShortcutsDialog'));
const AddAccountScreen = desktopPart(() => import('./components/desktop/AddAccountScreen'));
const PhotoZoom = desktopPart(() => import('./components/desktop/PhotoZoom'));
const GoAnywhere = desktopPart(() => import('./components/desktop/GoAnywhere'));
const TileMenu = desktopPart(() => import('./components/desktop/TileMenu'));
const MiniPlayer = desktopPart(() => import('./components/desktop/MiniPlayer'));
const FullScreen = desktopPart(() => import('./components/desktop/FullScreen'));
import LoginOverlay from './components/app/LoginOverlay';
import { SignInDrawer } from './components/app/SignIn';
import { closeSignIn, requireAccount, useSignInAsk, type SignInReason } from './services/signIn';
import { rememberSignInPlace } from './utils/queryCache';
import MainHeader from './components/app/MainHeader';
import { useSomethingInFront } from './hooks/useInFront';
import { useKeyboardFrame } from './hooks/useKeyboardFrame';
import AppDock from './components/app/AppDock';
import GlobalModals from './components/app/GlobalModals';
import { AppContextProvider, useStableActions, type AppActions, type AppData } from './store/appContext';
import Notices from './components/app/Notices';

import { Icons } from './constants';
import { Feed, Notification, Post, User } from './types';
import { usePhoneAlerts, type AlertTarget } from './services/phoneAlerts';
import { getProfile, getPostByUri, getNotifications, getFeedInfo, signedInUser, canMessage, type LibraryList } from './services/atp';
import { notify } from './services/notices';

import { useAccountOff } from './services/accountOff';
import { useAppInitialization } from './hooks/useAppInitialization';
import { useHomeFeed } from './hooks/useHomeFeed';
import { useBookmarks } from './hooks/useBookmarks';
import { useFollowsDrawer } from './hooks/useFollowsDrawer';
import { usePostOpeners } from './hooks/usePostOpeners';
import { useEscapeKey } from './hooks/useEscapeKey';
import { useAppBackHistory } from './hooks/useAppBackHistory';
import { usePageSwipes } from './hooks/usePageSwipes';
import { useDockSameTap } from './hooks/useDockSameTap';
import { useDesktopFrame } from './hooks/useDesktopFrame';
import { pageIdOf, usePageColumns } from './hooks/usePageColumns';
import PagePlace from './components/app/PagePlace';
import { useDesktopKeys } from './hooks/useDesktopKeys';
import { useTabInside } from './hooks/useTabInside';
import { usePromptKeys } from './hooks/usePromptKeys';
import { useUpdateSetting } from './hooks/useUpdateSetting';
import { useAppStore } from './store/useAppStore';
import { useLaterPages } from './hooks/useLaterPages';
import { useRestingAnimations } from './hooks/useRestingAnimations';
import { goBack, markPageSwitch } from './services/backNavigation';
import ExitHint from './components/app/ExitHint';
import { useUnreadChatsQuery } from './hooks/useQueries';
import { listenForSignInReturn } from './services/oauth';
import { initCapacitor, onHardwareBack } from './services/capacitor';
import { TAB_SCROLL_DURATION_MS, TAB_SETTLE_MS, OUT_OF_FOCUS_CLASS, TOP_BUTTON_CLASS } from './config';
import { Cloud } from './components/app/AppLogo';

/**
 * The app's frame: the four pages side by side (Home, Search, Messages, Profile), the header, the dock,
 * the side menu and notifications panel, and every drawer (GlobalModals). Each part's own logic lives in
 * its hook: the Home feed (useHomeFeed), back history (useAppBackHistory), Escape (useEscapeKey), sideways
 * swipes (usePageSwipes), dock taps (useDockSameTap), opening posts (usePostOpeners).
 */
/** Places of the menus and the shortcuts that need an account: what they ask for, and where signing in goes. */
const ACCOUNT_PLACES: Record<string, [SignInReason, string?]> = {
    notifications: ['any', '/notifications'], profile: ['profile'], messages: ['message', '/messages'], new: ['post'], myfeeds: ['feeds', '/my-feeds'],
    Saved: ['save', '/library/saved'], Likes: ['save', '/library/likes'], Lists: ['save', '/library/lists'], History: ['save', '/library/history'],
};

/** A page that isn't on screen is not styled, laid out or painted: nothing in it costs anything while another is used. */
const RESTING_PAGE: React.CSSProperties = { contentVisibility: 'hidden' };

const App: React.FC = () => {
    const { isAuthChecking, isAuthenticated, isGuest, currentUserProfile, accounts: initAccounts, switchAccount: initSwitchAccount, handleLoginSuccess, checkSession } = useAppInitialization();
    /** There is an app to see: with an account, or without one (docs/specs/signed-out.md). Neither: a stored account that couldn't be resumed. */
    const isReady = isAuthenticated || isGuest;
    /** Turned off somewhere else: Home says so instead of a feed. */
    const isMyAccountOff = !!useAccountOff();

    const [activeIndex, setActiveIndex] = useState(0);
    // Destination tab. Unlike activeIndex, it skips the tabs a scroll passes through.
    const [settledTab, setSettledTab] = useState(0);
    const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 } as const;
    const [previousTabIndex, setPreviousTabIndex] = useState<number | null>(null);
    const [searchActiveTab, setSearchActiveTab] = useState<'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE'>('EXPLORE');
    const [shouldFocusSearch, setShouldFocusSearch] = useState(false);
    const [externalSearchQuery, setExternalSearchQuery] = useState('');
    /** The search asked for from outside opens on its Posts results (from a hashtag's menu). */
    const [externalSearchPosts, setExternalSearchPosts] = useState(false);
    const sideMenuPanelRef = useRef(null);
    const notifMenuPanelRef = useRef(null);
    const drawerTriggerRef = useRef<HTMLElement | null>(null);

    const {
        isMenuOpen, setIsMenuOpen,
        isNotificationsOpen, setIsNotificationsOpen,
        isCreateModalOpen, setCreateModalOpen,
        isCommentDrawerOpen, setCommentDrawerOpen,
        isShareDrawerOpen, setShareDrawerOpen,
        isContextMenuOpen, setContextMenuOpen, setPostMenuFromTile,
        isEditProfileOpen, setIsEditProfileOpen,
        isIdentityDetailsOpen, setIsIdentityDetailsOpen,
        isLinksDrawerOpen, setIsLinksDrawerOpen,
        isManageFeedsOpen, setIsManageFeedsOpen,
        isSettingsOpen, setIsSettingsOpen, settingsPage, setSettingsPage,
        isLibraryDrawerOpen, setIsLibraryDrawerOpen,
        isExploreTopicsOpen, setIsExploreTopicsOpen, setIsFeedsTopicsOpen, isNotifDetailsOpen, setIsNotifDetailsOpen,
        isProfileMenuOpen, setIsProfileMenuOpen,
        reportTarget,
        membershipTarget, setMembershipTarget, hashtagTarget, setHashtagTarget, viewsPost, setViewsPost, aiAnswer, setAiAnswer, setComposerText, isAccountsOpen, setIsAccountsOpen,

        viewingUser, setViewingUser,
        profileUser, setProfileUser,
        setProfileMenuUser,
        setIdentityUser,
        setActiveLinksUser,
        profileSelectedPost, setProfileSelectedPost,
        setSelectedPost, viewingQuotedPost, setViewingQuotedPost,
        setQuotePost,
        setShareTarget,

        isChatOpen, setIsChatOpen,
        activeChatConvo, setActiveChatConvo,
        pendingChatUser, setPendingChatUser,

        isGlobalMuted,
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
    /** Big screens: the list of keyboard shortcuts (Shift + ?). */
    const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

    /** Big screens: Ctrl + K, go anywhere by writing. */
    const [isGoOpen, setIsGoOpen] = useState(false);

    // Unread messages (no requests, no muted chats): the dock's red dot and the menu's badge.
    const { data: unreadMessages = 0 } = useUnreadChatsQuery(!!isAuthenticated);
    const hasUnreadChats = unreadMessages > 0;

    // ── Capacitor: init native APIs on mount ──
    useEffect(() => {
        initCapacitor();
        listenForSignInReturn();
    }, []);

    // The Home page's feed: its posts, loading more, refreshing, the post on screen, the saved feeds.
    const homeFeed = useHomeFeed({ isAuthenticated: isReady && !isMyAccountOff, isAuthChecking, hideTextOnly: settings.hideTextOnly });
    const {
        activeFeedType, isStoriesOpen, setIsStoriesOpen, activeFeedUri, selectedFeedTitle, feeds, setFeeds, followingSort, setFollowingSort,
        doSwitchFeed, lastForYouUriRef, setActiveFeedItemIndex, feedContainerRef,
        handleToggleSaveFeed, handleTogglePinFeed, handleSaveFeedLayout, setHiddenPostIds,
    } = homeFeed;
    const { isPostSaved, setBookmarkedPosts, handleToggleBookmark } = useBookmarks();

    const [selectedFeedInfo, setSelectedFeedInfo] = useState<Feed | null>(null);
    /** A list opened from a profile's Lists tab (ListInfoDrawer). */
    const [selectedListInfo, setSelectedListInfo] = useState<LibraryList | null>(null);
    const [showFollowingSortMenu, setShowFollowingSortMenu] = useState(false);
    const [showForYouMenu, setShowForYouMenu] = useState(false);
    const mainScrollRef = useRef<HTMLDivElement>(null);
    const searchTabRef = useRef<SearchTabHandle>(null);
    const profileSwipeRef = useRef<ProfileSwipeHandle>(null);
    const messagesSwipeRef = useRef<MessagesSwipeHandle>(null);

    const handleUpdateSetting = useUpdateSetting();
    // Tablets and computers: the menu always in sight, panels at the sides (docs/specs/desktop.md).
    const frame = useDesktopFrame({ pagerRef: mainScrollRef, page: settledTab });
    const { desktop } = frame;
    // Big screens: Discover, Messages and the profile can also be a column at the right.
    const pageColumns = usePageColumns({
        frame, settledTab, scrollToPage: (index, immediate) => scrollToPage(index, immediate), searchTabRef, messagesRef: messagesSwipeRef,
    });
    const pageColumnsRef = useRef(pageColumns);
    pageColumnsRef.current = pageColumns;

    useEscapeKey({
        activeIndex, drawerTriggerRef, showForYouMenu, setShowForYouMenu, showFollowingSortMenu, setShowFollowingSortMenu,
        isFollowsDrawerOpen: follows.isOpen, setIsFollowsDrawerOpen: follows.setIsOpen,
        previousTabIndex, setPreviousTabIndex, scrollToPage: (index, immediate) => scrollToPage(index, immediate),
        searchTabRef, isFeedInfoOpen: !!selectedFeedInfo, closeFeedInfo: () => setSelectedFeedInfo(null), pageColumns,
    });

    // ── Capacitor: Android hardware back button (same history as the browser) ──
    useEffect(() => onHardwareBack(goBack), []);

    const handleSelectFeed = (feed: Feed) => {
        doSwitchFeed('FOR_YOU', feed.uri, feed.name);
        setShowForYouMenu(false);
    };

    /** A feed tapped in Search (Feeds tab or results): it plays on Home, which comes to
     *  the front. A normal back step, so back returns to the list (owner 2026-12-07). */
    const handleOpenFeedFromSearch = (feed: Feed) => {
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
    const handleOpenNotifications = () => { if (!requireAccount('any', { place: '/notifications' })) return; setIsNotificationsOpen(true); if (!desktop) setIsPaused(true); };
    const handleOpenSettings = () => { setIsSettingsOpen(true); setIsMenuOpen(false); };
    const handleManageFeeds = () => { if (!requireAccount('feeds', { place: '/my-feeds' })) return; setIsManageFeedsOpen(true); setIsMenuOpen(false); setShowForYouMenu(false); };
    const handleOpenSearch = () => { setShouldFocusSearch(true); scrollToPage(TAB.SEARCH, true); setIsMenuOpen(false); };
    // Whatever the card was opened from (notifications panel, comments, a post
    // open on the Profile page) makes way for the profile; back brings it all back.
    /** Before an action takes the user to another page (a full profile, a chat, a tag search):
     *  nothing may stay drawn over that page (owner 2026-12-07: My Feeds → a feed's details → a list →
     *  an account → its full profile showed My Feeds again on top). Each of them is a back step, so
     *  back reopens them as they were. The composer stays (it holds a draft), and so does what is a column beside
     *  the page on a big screen (owner 2026-12-27: only another column closes it). */
    const closeOverlays = () => {
        closeSignIn();
        setViewingUser(null); setIsMenuOpen(false);
        if (!staysBeside('notifications')) setIsNotificationsOpen(false);
        if (!staysBeside('comments')) setCommentDrawerOpen(false);
        if (!staysBeside('myfeeds')) setIsManageFeedsOpen(false);
        if (!staysBeside('settings')) setIsSettingsOpen(false);
        if (!staysBeside('library')) setIsLibraryDrawerOpen(false);
        setShareDrawerOpen(false); setContextMenuOpen(false); setIsIdentityDetailsOpen(false); setIsLinksDrawerOpen(false);
        setIsExploreTopicsOpen(false); setIsNotifDetailsOpen(false);
        setIsFeedsTopicsOpen(false); setIsProfileMenuOpen(false); follows.setIsOpen(false); setSelectedFeedInfo(null);
        setSelectedListInfo(null); setViewingQuotedPost(null); setMembershipTarget(null); setHashtagTarget(null); setViewsPost(null); setAiAnswer(null); setIsAccountsOpen(false); setIsShortcutsOpen(false); setIsGoOpen(false);
    };
    const handleNavigateToProfile = (user: User) => {
        closeOverlays();
        if (pageColumns.goesBeside('profile')) { pageColumns.showProfile(user.id === signedInUser().id ? null : user); return; }
        setProfileSelectedPost(null); setProfileUser(user); setPreviousTabIndex(activeIndex); scrollToPage(3, true);
    };
    /** A profile's Message button: their chat on Messages, or a notice (and we stay on the profile) when
     *  they don't take messages from me. If Bluesky can't tell, Messages tries and says why it couldn't. */
    const handleMessageUser = async (user: User) => {
        if (!requireAccount('message', { place: profileAddress(user) })) return;
        const open = await canMessage(user.id).catch(() => true);
        if (!open) { notify(`@${user.handle} doesn't accept messages`, 'CircleAlert'); return; }
        closeOverlays(); setPendingChatUser(user); pageColumns.show('messages');
    };
    // Stable references: otherwise every post re-renders in the middle of a swipe.
    // Safe with no dependencies: they only use state setters and refs.
    const handleUserClick = useCallback((user: User) => { setViewingUser(user); setIsPaused(true); }, []);
    const { playOpenedPost, openNotificationThread, openNotificationPost, openProfileReply } =
        usePostOpeners({ scrollToPage: (index, immediate) => scrollToPage(index, immediate), onUserClick: handleUserClick, isProfileColumn: () => pageColumnsRef.current.isColumn('profile') });
    const handleTagClick = useCallback((tag: string) => { closeOverlays(); setExternalSearchQuery(tag); setShouldFocusSearch(true); pageColumnsRef.current.show('discover'); }, []);
    const handleHashtagClick = useCallback((tag: string, author?: User) => { setHashtagTarget({ tag: tag.replace(/^#/, ''), author }); }, []);
    const handleSearchPosts = (query: string) => { setExternalSearchPosts(true); handleTagClick(query); };
    const handlePostWithText = (text: string) => { if (!requireAccount('post')) return; closeOverlays(); setComposerText(text); setCreateModalOpen(true); setIsPaused(true); };
    const handleQuoteClick = useCallback((post: Post) => { if (!requireAccount('repost', { post })) return; setQuotePost(post); setCreateModalOpen(true); setIsPaused(true); }, []);
    const handleOpenContextMenu = (post: Post, fromTile = false) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setSelectedPost(post); setPostMenuFromTile(fromTile); setContextMenuOpen(true); setIsPaused(true); };
    const handleOpenIdentityDetails = (user: User) => { drawerTriggerRef.current = document.activeElement as HTMLElement; setIdentityUser(user); setIsIdentityDetailsOpen(true); setIsPaused(true); };

    const [libraryOpenId, setLibraryOpenId] = useState(0);
    const handleLibrarySelect = (tabName: string) => { if (!requireAccount('save', { place: `/library/${tabName.toLowerCase()}` })) return; setLibraryInitialTab(tabName); setLibraryOpenId(n => n + 1); setIsLibraryDrawerOpen(true); };
    /** A post from the Library opens on the Profile page's viewer; back returns to the Library as it was. */
    const handleOpenLibraryPost = (post: Post, list?: PostList) => {
        const beside = frame.side.library && isLibraryDrawerOpen;
        closeOverlays();
        // As a column (big screens) it stays beside the post.
        if (beside) setIsLibraryDrawerOpen(true);
        setOpenedList(list ?? null);
        // Without an account there is no profile of mine behind it: its author's.
        if (isGuest && !profileUser) { setProfileUser(post.author); setPreviousTabIndex(activeIndex); }
        setProfileSelectedPost(post); playOpenedPost(); scrollToPage(3, true);
    };
    /** The side menu's sections of Discover. A search, or a post open there, makes way (owner 2027-01-01). */
    const handleSearchNavigate = (tab: 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE') => { searchTabRef.current?.leaveSearch(); scrollToPage(1, true); setTimeout(() => setSearchActiveTab(tab), 400); };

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
    useBackOverlay('shortcuts', isShortcutsOpen, setIsShortcutsOpen);
    useBackOverlay('go-anywhere', isGoOpen, setIsGoOpen, { transient: true });
    const zoomed = usePhotoZoom();
    useBackOverlay('photo-zoom', !!zoomed, (open) => { if (!open) setPhotoZoom(null); });
    const tileMenu = useTileMenu();
    useBackOverlay('tile-menu', !!tileMenu, (open) => { if (!open) setTileMenu(null); }, { transient: true });
    useAppBackHistory({
        isAuthenticated: isReady, settledTab, scrollToPage, homeFeed, searchActiveTab, setSearchActiveTab,
        isAddingAccount, setIsAddingAccount, showForYouMenu, setShowForYouMenu,
        showFollowingSortMenu, setShowFollowingSortMenu,
        libraryInitialTab, setLibraryInitialTab, follows, selectedFeedInfo, setSelectedFeedInfo,
        selectedListInfo, setSelectedListInfo, previousTabIndex, setPreviousTabIndex, pageColumns, setPageColumn: frame.setPageColumn,
    });

    // ── Horizontal swipes: only between the tabs of the page on screen ──
    // Only once the pager is on screen (not while "Loading..." shows).
    usePageSwipes({
        mainScrollRef, enabled: !desktop && !isAuthChecking && isReady && !isFullScreenHeld && !isFocusLocked && !isMenuOpen && !isNotificationsOpen,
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

    /** An @mention anywhere → the account's card. */
    const openHandle = async (actor: string) => {
        const user = await getProfile(actor).catch(() => null);
        if (user) handleUserClick(user);
        else notify('Couldn\'t open that account', 'CircleAlert');
    };
    /** The creator's name, or an @mention, in the feed details drawer → their card. */
    const handleCreatorClickFromFeed = async (actor: string) => {
        const user = await getProfile(actor).catch(() => null);
        if (!user) { notify('Couldn\'t open that account', 'CircleAlert'); return; }
        setSelectedFeedInfo(null);
        handleUserClick(user);
    };

    // Drawers other than the side menu / notifications panel (see MainHeader).
    const isSignInOpen = !!useSignInAsk();
    const isOtherDrawerOpen = isSignInOpen || (isGuest && isAddingAccount) || !!viewingUser || !!selectedFeedInfo || !!selectedListInfo || (isCreateModalOpen && !frame.side.composer) || (isCommentDrawerOpen && !desktop) || isShareDrawerOpen || isContextMenuOpen || isEditProfileOpen || isIdentityDetailsOpen || isLinksDrawerOpen || (isManageFeedsOpen && !frame.side.myfeeds) || (isSettingsOpen && !frame.side.settings) || (isLibraryDrawerOpen && !frame.side.library) || isExploreTopicsOpen || isNotifDetailsOpen || isProfileMenuOpen || follows.isOpen || !!reportTarget || !!membershipTarget || !!hashtagTarget || !!viewsPost || !!aiAnswer || isAccountsOpen || isShortcutsOpen || isGoOpen;
    // The Feeds tab's topic grid (isFeedsTopicsOpen) is not in this list: it is part of the page, so the menu
    // and bell stay sharp over it (owner 2026-12-08).
    // An open chat is a screen of the Messages tab, not a drawer: the top buttons stay normal.
    // On a big screen the comments, the notifications and the drawers in side mode are columns beside the page: nothing is behind them.
    const isAnyDrawerOpen = isMenuOpen || (isNotificationsOpen && !desktop) || isOtherDrawerOpen;
    // Behind any drawer the post is paused (owner 2026-12-31: a few forgot to), whatever opened it or resumed the video meanwhile
    // (a menu that closes as it opens another one); it goes on when the last one closes, unless the user had paused it.
    const isInFront = useSomethingInFront();
    const keepsPaused = isAnyDrawerOpen || isInFront || isAddingAccount;
    const wasPausedByDrawer = useRef(false);
    useEffect(() => {
        if (keepsPaused) {
            if (!isPaused) setIsPaused(true);
        } else if (wasPausedByDrawer.current && !isUserPaused) {
            setIsPaused(false);
        }
        wasPausedByDrawer.current = keepsPaused;
    }, [keepsPaused, isPaused, isUserPaused]);

    // A chat, Edit Profile or the comments with the keyboard up: the app follows the visible part of the screen (hooks/useKeyboardFrame.ts).
    const keyboardFrame = useKeyboardFrame((isChatOpen && activeIndex === TAB.ACTIVITY) || isEditProfileOpen || isCommentDrawerOpen);
    // Big screens: another page never stays in the last one's full screen (its tabs and buttons were hidden, owner 2026-12-25).
    const leaveFullScreen = () => { setIsFocusLocked(false); setIsFullScreenHeld(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (desktop) leaveFullScreen(); }, [desktop, activeIndex, searchActiveTab, profileUser?.id]);
    const DISCOVER = { explore: 'EXPLORE', feeds: 'FEEDS', trends: 'TRENDS', people: 'PEOPLE' } as const;
    /** Discover on one of its tabs, or searching, wherever it is now. */
    const setDiscoverTab = (id: string) => {
        if (id === 'search') { setShouldFocusSearch(true); return; }
        searchTabRef.current?.leaveSearch();
        setSearchActiveTab(DISCOVER[id as keyof typeof DISCOVER]);
    };
    /** The small button of a page's row in the big screens' menu: the page goes to its other place. */
    const handleSidebarMove = (id: string) => {
        frame.foldMenu();
        leaveFullScreen();
        const page: SidePage = id === 'profile' || id === 'messages' ? id : 'discover';
        const { isColumn, toPage, toSide } = pageColumns;
        if (page === 'profile' && !isColumn(page)) { setProfileUser(null); setPreviousTabIndex(null); }
        if (page === 'discover') setDiscoverTab(id);
        if (isColumn(page)) toPage(page); else toSide(page);
    };
    /** A row of the big screens' menu: what the side menu, the dock and the bell do on a phone. `canClose`: its open column closes. */
    const handleSidebarSelect = (id: string, canClose = true) => {
        frame.foldMenu();
        const needs = ACCOUNT_PLACES[id];
        if (needs && !requireAccount(needs[0], { place: needs[1] })) return;
        leaveFullScreen();
        if (id === 'notifications') { if (isNotificationsOpen) setIsNotificationsOpen(false); else handleOpenNotifications(); return; }
        if (id === 'new') { if (!frame.side.composer) setIsPaused(true); setCreateModalOpen(true); return; }
        if (id === 'settings') { if (isSettingsOpen) setIsSettingsOpen(false); else handleOpenSettings(); return; }
        if (id === 'myfeeds') { if (isManageFeedsOpen) setIsManageFeedsOpen(false); else handleManageFeeds(); return; }
        if (['Saved', 'Likes', 'Lists', 'History'].includes(id)) { handleLibrarySelect(id); return; }
        const page = id === 'home' ? TAB.HOME : id === 'messages' ? TAB.ACTIVITY : id === 'profile' ? TAB.PROFILE : TAB.SEARCH;
        const samePage = page === activeIndex;
        closeOverlays();
        const sidePage = pageIdOf(page);
        if (sidePage && pageColumns.goesBeside(sidePage)) {
            // Where it was last used: a column. The same row again closes it, like Notifications or Settings.
            const isShown = pageColumns.isColumn(sidePage) && (sidePage === 'profile' ? !profileUser
                : sidePage === 'messages' || (id !== 'search' && !searchTabRef.current?.isSearching() && DISCOVER[id as keyof typeof DISCOVER] === searchActiveTab));
            if (isShown) { if (canClose) pageColumns.close(sidePage); return; }
            if (sidePage === 'profile') pageColumns.showProfile(null); else pageColumns.show(sidePage);
            if (sidePage === 'discover') setDiscoverTab(id);
            return;
        }
        if (page === TAB.PROFILE && profileUser) { setProfileUser(null); setProfileSelectedPost(null); setPreviousTabIndex(null); switchToPage(page, true); return; }
        if (page !== TAB.SEARCH) { if (samePage) handleDockSameTap(page); else switchToPage(page, true); return; }
        switchToPage(page, true);
        if (id === 'search') { setShouldFocusSearch(true); return; }
        const tab = DISCOVER[id as keyof typeof DISCOVER];
        // While searching it is another place, also with a post found open (owner 2027-01-01).
        if (samePage && tab === searchActiveTab && !searchTabRef.current?.isSearching()) { handleDockSameTap(page); return; }
        searchTabRef.current?.leaveSearch();
        setSearchActiveTab(tab);
    };
    useTabInside();
    usePromptKeys(desktop && !!isReady && !isAddingAccount);
    /** What a keyboard shortcut does (components/desktop/shortcuts.ts); a row of the menu has its own id. */
    useDesktopKeys(desktop && !!isReady && !isAddingAccount && !isAnyDrawerOpen, (id) => {
        const at = getPostOnScreen();
        if (id === 'sound') { frame.toggleSound(); return; }
        // Stories has no post to fill the window with.
        if (id === 'full' && isStoriesOpen && activeIndex === TAB.HOME) return;
        if (id === 'full') { setIsFullScreenHeld(!isFocusLocked); setIsFocusLocked(!isFocusLocked); return; }
        // The post's own buttons are there in full screen; what they open goes over it.
        const wasFull = frame.full;
        if (!['post:repost', 'post:share', 'post:menu', 'post:save'].includes(id)) leaveFullScreen();
        if (id === 'post:comments') { if (isCommentDrawerOpen && !wasFull) setCommentDrawerOpen(false); else at?.comments(); }
        else if (id === 'post:repost') at?.repost();
        else if (id === 'post:share') at?.share();
        else if (id === 'post:menu') at?.menu();
        else if (id === 'post:save') {
            if (!at || !requireAccount('save', { post: at.post })) return;
            const wasSaved = isPostSaved(at.post);
            handleToggleBookmark(at.post).then((ok) => notify(ok ? (wasSaved ? 'Removed from saved' : 'Saved to your library') : wasSaved ? 'Couldn\'t remove it from saved' : 'Couldn\'t save it', ok ? 'Bookmark' : 'CircleAlert'));
        }
        else if (id === 'post:author') { if (at) handleUserClick(at.post.author); }
        else if (id === 'accounts') { if (requireAccount('any')) setIsAccountsOpen(true); }
        else if (id === 'menu') frame.setCompact(!frame.compact);
        else if (id === 'help') setIsShortcutsOpen(true);
        else handleSidebarSelect(id);
    });
    const isAppReady = !!isReady && !isAuthChecking && !isAddingAccount;
    const isGoAllowed = isGoOpen || !isAnyDrawerOpen;
    /** Ctrl + K anywhere, also while writing, but not over a drawer that darkens the page. A file dropped where it can't be attached doesn't leave the app for it. */
    useEffect(() => {
        if (!desktop || !isAppReady) return;
        const onKey = (e: KeyboardEvent) => {
            if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (isGoAllowed) setIsGoOpen((v) => !v);
        };
        const noDrop = (e: DragEvent) => {
            if (e.defaultPrevented || !e.dataTransfer?.types.includes('Files')) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'none';
        };
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('dragover', noDrop);
        window.addEventListener('drop', noDrop);
        return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('dragover', noDrop); window.removeEventListener('drop', noDrop); };
    }, [desktop, isAppReady, isGoAllowed]);
    /** A link to a post or to a profile, of the app or of bsky.app. */
    const openLink = async ({ actor, rkey }: { actor: string; rkey?: string }) => {
        const user = await getProfile(actor).catch(() => null);
        if (!user) { notify('Couldn\'t open that account', 'CircleAlert'); return; }
        if (rkey && !user.accountStatus) {
            const post = await getPostByUri(`at://${user.id}/app.bsky.feed.post/${rkey}`).catch(() => null);
            if (post) handleOpenLibraryPost(post); else notify('Couldn\'t open that post', 'CircleAlert');
        } else if (user.id === signedInUser().id) {
            closeOverlays();
            if (pageColumns.goesBeside('profile')) { pageColumns.showProfile(null); return; }
            setProfileUser(null); setProfileSelectedPost(null); scrollToPage(TAB.PROFILE, true);
        }
        else handleNavigateToProfile(user);
    };
    /** An address of the app, opened with it or written in the browser's bar. */
    const openAddress = async (place: Place) => {
        switch (place.at) {
            case 'profile': return openLink(place);
            case 'feed': {
                const did = place.actor.startsWith('did:') ? place.actor : (await getProfile(place.actor).catch(() => null))?.id;
                const feed = did && await getFeedInfo(`at://${did}/app.bsky.feed.generator/${place.rkey}`).catch(() => null);
                if (feed) handleOpenFeedFromSearch(feed); else notify('Couldn\'t open that feed', 'CircleAlert');
                return;
            }
            case 'following': if (!requireAccount('feeds', { place: '/following' })) return; doSwitchFeed('FOLLOWING', null); scrollToPage(TAB.HOME, true); return;
            case 'stories': if (isGuest) return; setIsStoriesOpen(true); scrollToPage(TAB.HOME, true); return;
            case 'discover': setSearchActiveTab(place.tab); pageColumns.show('discover'); return;
            case 'search': if (place.query) handleTagClick(place.query); else { setShouldFocusSearch(true); pageColumns.show('discover'); } return;
            case 'messages': if (!requireAccount('message', { place: '/messages' })) return; pageColumns.show('messages'); return;
            case 'notifications': handleOpenNotifications(); return;
            case 'my-feeds': handleManageFeeds(); return;
            case 'library': handleLibrarySelect(place.tab); return;
            case 'settings': setSettingsPage(place.page); handleOpenSettings();
        }
    };
    const shownUser = profileUser || currentUserProfile;
    const profilePath = shownUser ? profileAddress(shownUser) : '/';
    /** A tap on one of the phone's notifications (Android app): what the same row of the panel opens, or its place. */
    const openAlert = async ({ did, path, notification, chatWith }: AlertTarget) => {
        if (did !== signedInUser().id) return;
        closeOverlays();
        const notif = notification && (await getNotifications().catch(() => null))?.notifications.find((n) => n.id === notification);
        if (notif) { await give.openNotification(notif); return; }
        const user = chatWith && await getProfile(chatWith).catch(() => null);
        if (user) setPendingChatUser(user);
        const place = readAddress(path);
        if (place) await openAddress(place);
    };
    usePhoneAlerts(isAppReady && !isGuest, async () => (await loadPart(() => import('./services/alertCheck'))).findAlerts(), (target) => void openAlert(target));
    useAddress({
        ready: isAppReady, onOpen: openAddress,
        read: () => {
            const search = addressPart('search');
            const discover = search === null ? `/${searchActiveTab.toLowerCase()}` : searchAddress(search);
            const drawers = [
                { path: settingsAddress(settingsPage), isOpen: isSettingsOpen, isBeside: frame.side.settings },
                { path: `/library/${(addressPart('library') ?? libraryInitialTab).toLowerCase()}`, isOpen: isLibraryDrawerOpen, isBeside: frame.side.library },
                { path: '/my-feeds', isOpen: isManageFeedsOpen, isBeside: frame.side.myfeeds },
                { path: '/notifications', isOpen: isNotificationsOpen, isBeside: desktop },
            ].filter((d) => d.isOpen);
            const columns = { profile: profilePath, messages: '/messages', discover };
            const isHome = settledTab === TAB.HOME;
            // The feed the app starts with is plain Home.
            const isFirstFeed = !activeFeedUri || activeFeedUri === (feeds.find((f) => f.viewerState?.isPinned) ?? feeds[0])?.uri;
            const home = isStoriesOpen ? '/stories' : activeFeedType === 'FOLLOWING' ? '/following' : isFirstFeed ? '/' : feedAddress(activeFeedUri, feeds.find((f) => f.uri === activeFeedUri));
            return {
                over: drawers.find((d) => !d.isBeside)?.path ?? '',
                beside: [...drawers.filter((d) => d.isBeside).map((d) => d.path), ...pageColumns.open.map((id) => columns[id])],
                // Who is talked to stays out of the browser's history.
                page: isHome ? home : settledTab === TAB.SEARCH ? discover : settledTab === TAB.ACTIVITY ? '/messages' : profilePath,
                // A feed on its first post shows its own address.
                hasPost: !!viewingQuotedPost || (isHome ? !isStoriesOpen && homeFeed.activeFeedItemIndex > 0 : settledTab !== TAB.ACTIVITY),
                isHome: isHome && !isStoriesOpen && !viewingQuotedPost,
            };
        },
    });
    const mini = useMiniVideo(desktop && !!isReady && !isAddingAccount, settledTab, isUserPaused);
    // What the pages and the notifications panel are given: always the same functions, so they are not drawn again each
    // time the feed changes post (App draws then).
    const give = useStableActions({
        searchFocused: () => setShouldFocusSearch(false),
        externalSearchDone: () => { setExternalSearchQuery(''); setExternalSearchPosts(false); },
        openFeedFromSearch: handleOpenFeedFromSearch,
        chatStarted: () => setPendingChatUser(null),
        leaveProfile: () => { if (pageColumns.isColumn('profile')) { pageColumns.profileBack(); return; } setProfileUser(null); if (previousTabIndex !== null) { scrollToPage(previousTabIndex, true); setPreviousTabIndex(null); } else if (isGuest) scrollToPage(TAB.HOME, true); },
        editProfile: () => setIsEditProfileOpen(true),
        openReply: openProfileReply,
        /** A post of the profile's own list: from its column, the page comes to the front with it. */
        selectProfilePost: (post: Post | null) => { setProfileSelectedPost(post); if (post) pageColumns.showPost('profile'); },
        openSearchPost: () => pageColumns.showPost('discover'),
        profileToSide: () => pageColumns.toSide('profile'),
        messagesToSide: () => pageColumns.toSide('messages'),
        discoverToSide: () => pageColumns.toSide('discover'),
        openProfilePost: (post: Post) => { setOpenedList(null); setProfileSelectedPost(post); playOpenedPost(); pageColumns.showPost('profile'); },
        openShownLinks: () => handleOpenLinks(profileUser || currentUserProfile as User),
        closeNotifications: () => { setIsNotificationsOpen(false); if (!isUserPaused) setIsPaused(false); },
        openNotifiedProfile: handleNavigateToProfile,
        openNotifiedPost: (notif: Notification) => { const uri = notif.post ? notif.postUri : notif.goneRoot?.uri; if (uri) openNotificationPost(uri); },
        openNotification: async (notif: Notification) => {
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
        },
    });
    /** A page that isn't on screen rests (RESTING_PAGE), and the Tab key must not reach it (the browser would slide to it). */
    const offScreen = (page: number) => settledTab !== page && (desktop || activeIndex !== page);
    /** The same for a page's content: never while it is a column. */
    const isResting = (page: number, id: SidePage) => offScreen(page) && !pageColumns.isColumn(id);
    useRestingAnimations(mainScrollRef, [offScreen(TAB.HOME), isResting(TAB.SEARCH, 'discover'), isResting(TAB.ACTIVITY, 'messages'), isResting(TAB.PROFILE, 'profile')].join() + isAuthChecking);
    // Their code comes at once all the same: were the connection lost meanwhile, they would be missing.
    useEffect(() => { Object.values(pageCode).forEach((load) => load().catch(() => { /* asked again when the page is made */ })); }, []);
    useEffect(() => (desktop ? preloadDesktopParts() : undefined), [desktop]);
    const laterPages = useLaterPages(!isAuthChecking && (!isReady || isMyAccountOff || homeFeed.currentFeedPosts.length > 0),
        activeIndex !== TAB.HOME || (['discover', 'messages', 'profile'] as const).some((id) => pageColumns.isColumn(id)));
    if (isAuthChecking) return <div className="flex h-screen w-full bg-black items-center justify-center text-white">Loading...</div>;
    const isGlobalFocused = isFullScreenHeld || isFocusLocked;
    // Adding an account: only the login and an X where the bell is (owner 2026-12-09).
    const shouldHideBottomNav = isGlobalFocused || !isReady || isAddingAccount;
    const shouldHideTopHeader = isGlobalFocused || (isAddingAccount && !isGuest);
    const shouldHideMainHeader = isGlobalFocused;
    const headerDockTransition = 'all 450ms cubic-bezier(0.32, 0.72, 0, 1)';

    const place = (id: SidePage, page: number) => ({
        id, isColumn: pageColumns.isColumn(id), isResting: offScreen(page), isDrawerOpen: isAnyDrawerOpen,
        onOpenInPage: () => pageColumns.toPage(id), onClose: () => pageColumns.close(id),
    });

    // What the drawers (and, bit by bit, the pages) read instead of props (store/appContext.tsx).
    const appActions: AppActions = {
        openUser: handleUserClick,
        openHandle,
        openTag: handleTagClick,
        openHashtag: handleHashtagClick,
        searchPosts: handleSearchPosts,
        postWithText: handlePostWithText,
        openProfile: handleNavigateToProfile,
        messageUser: handleMessageUser,
        openProfileMenu: handleOpenProfileMenu,
        shareProfile: handleShareProfile,
        openIdentityDetails: handleOpenIdentityDetails,
        openLinks: handleOpenLinks,
        openFollows: follows.open,
        openPost: handleOpenLibraryPost,
        openFeedInfo: setSelectedFeedInfo,
        openListInfo: setSelectedListInfo,
        openFeedCreator: handleCreatorClickFromFeed,
        openPostMenu: handleOpenContextMenu,
        hidePost: handleHidePost,
        toggleBookmark: handleToggleBookmark,
        isPostSaved,
        bookmarksRemoved: (uris) => setBookmarkedPosts(prev => ({ ...prev, ...Object.fromEntries(uris.map(u => [u, false])) })),
        toggleSaveFeed: handleToggleSaveFeed,
        togglePinFeed: handleTogglePinFeed,
        saveFeedLayout: handleSaveFeedLayout,
        // A feed chosen in My Feeds plays on Home, from any page (owner 2026-12-16).
        switchFeed: (name) => { handleSwitchFeed(name); scrollToPage(TAB.HOME, true); },
        openFollowing: () => { doSwitchFeed('FOLLOWING', null); scrollToPage(TAB.HOME, true); },
        discoverFeeds: () => {
            setIsLibraryDrawerOpen(false);
            setIsManageFeedsOpen(false);
            searchTabRef.current?.leaveSearch();
            setSearchActiveTab('FEEDS'); // owner 2026-12-18: straight to Discover's Feeds tab
            pageColumns.show('discover');
        },
        updateSetting: handleUpdateSetting,
        profileUpdated: checkSession,
    };
    const appData: AppData = {
        currentUserProfile, feeds, setFeeds, selectedFeedInfo, setSelectedFeedInfo, selectedListInfo, setSelectedListInfo,
        follows, libraryInitialTab, libraryOpenId,
    };

    return (
        <AppContextProvider actions={appActions} data={appData}>
        <HashRouter>
            <div data-sound={isGlobalMuted ? "off" : "on"} data-full={frame.full || undefined} data-bare={isGlobalFocused || undefined} data-drawer-open={isAnyDrawerOpen || undefined} data-quote-open={!!viewingQuotedPost || undefined} style={{ ...keyboardFrame, ...frame.vars }} className={`flex flex-col h-[100dvh] w-full dark:bg-black bg-white font-sans text-white overflow-hidden ${desktop ? '' : 'md:max-w-md'} mx-auto relative shadow-none border-none`}>
                {!isReady && <LoginOverlay onLoginSuccess={handleLoginSuccess} />}

                {desktop && isReady && !isAddingAccount && (
                    <Suspense fallback={null}>
                        <DesktopFrame
                            firstLight={activeIndex === TAB.HOME ? undefined : homeFeed.currentFeedPosts.map((p) => p.thumbUrl || p.imageUrl).find(Boolean)}
                            isGuest={isGuest} compact={frame.compact} isOver={frame.isMenuOver} onCompactChange={frame.setCompact} user={currentUserProfile}
                            openRows={[isNotificationsOpen && 'notifications', pageColumns.isColumn('messages') && 'messages', pageColumns.isColumn('profile') && !profileUser && 'profile', pageColumns.isColumn('discover') && searchActiveTab.toLowerCase()].filter((r) => r !== false)}
                            onMove={frame.beside ? handleSidebarMove : undefined}
                            place={pageIdOf(activeIndex) && pageColumns.isColumn(pageIdOf(activeIndex)!) ? '' : activeIndex === TAB.HOME ? 'home' : activeIndex === TAB.ACTIVITY ? 'messages' : activeIndex === TAB.PROFILE ? (profileUser ? '' : 'profile') : searchActiveTab.toLowerCase() as 'explore' | 'feeds' | 'trends' | 'people'}
                            unreadMessages={unreadMessages} onSelect={handleSidebarSelect} panels={frame.panels}
                            tab={{
                                name: settledTab !== TAB.PROFILE ? '' : (profileSelectedPost?.author ?? profileUser)?.displayName ?? '',
                                onOpenNotification: (n) => { closeOverlays(); give.openNotification(n); }, onOpenMessages: () => handleSidebarSelect('messages', false),
                            }}
                        />
                    </Suspense>
                )}
                {desktop && isShortcutsOpen && <Suspense fallback={null}><ShortcutsDialog onClose={() => setIsShortcutsOpen(false)} /></Suspense>}
                {desktop && isGoOpen && <Suspense fallback={null}><GoAnywhere
                    feeds={feeds} onClose={() => setIsGoOpen(false)}
                    onFeed={(feed) => { closeOverlays(); leaveFullScreen(); handleOpenFeedFromSearch(feed); }}
                    onFollowing={() => { closeOverlays(); leaveFullScreen(); appActions.openFollowing(); }}
                    onPerson={(user) => { leaveFullScreen(); if (user.id === signedInUser().id) handleSidebarSelect('profile', false); else handleNavigateToProfile(user); }}
                    onPlace={(id) => { if (id === 'help') setIsShortcutsOpen(true); else if (id === 'accounts') setIsAccountsOpen(true);
                        else if (!(id === 'notifications' ? isNotificationsOpen : id === 'settings' ? isSettingsOpen : id === 'myfeeds' && isManageFeedsOpen)) handleSidebarSelect(id, false); }}
                    onSearch={(text) => { leaveFullScreen(); handleTagClick(text); }}
                    onAddress={(to) => { leaveFullScreen(); void openLink(to); }}
                /></Suspense>}
                {desktop && zoomed && <Suspense fallback={null}><PhotoZoom photo={zoomed} /></Suspense>}
                {desktop && tileMenu && <Suspense fallback={null}><TileMenu key={tileMenu.id} {...tileMenu} /></Suspense>}
                {mini.video && <Suspense fallback={null}>
                    <MiniPlayer key={mini.video.post.uri} video={mini.video} isMuted={isGlobalMuted} onToggleMute={frame.toggleSound} waits={keepsPaused} lifted={activeIndex === TAB.ACTIVITY} onClose={mini.close}
                        onBack={() => { const { post, from } = mini.video!; if (from === TAB.HOME) switchToPage(TAB.HOME, true); else handleOpenLibraryPost(post); }} />
                </Suspense>}
                {(desktop || isGuest) && isAddingAccount && <Suspense fallback={null}><AddAccountScreen onLoginSuccess={() => { if (!handleLoginSuccess()) setIsAddingAccount(false); }} onClose={() => { rememberSignInPlace(null); setIsAddingAccount(false); }} /></Suspense>}
                {frame.full && <Suspense fallback={null}><FullScreen onLeave={leaveFullScreen} /></Suspense>}
                {isGlobalFocused && !desktop && (
                    <div className="absolute top-[calc(16px+var(--sat))] left-4 z-[500] animate-fade-in pointer-events-auto">
                        <button onClick={(e) => { e.stopPropagation(); setIsFocusLocked(false); setIsFullScreenHeld(false); if (!isUserPaused) setIsPaused(false); }} className={`w-9 h-9 rounded-xl flex items-center justify-center backdrop-blur-xl border transition-all duration-[800ms] ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-90 relative overflow-hidden group ${isFocusLocked ? 'bg-blue-600/15 border-blue-400/15 shadow-[0_0_15px_rgba(59,130,246,0.25)]' : 'bg-white/5 border-white/5 opacity-50 hover:opacity-100'}`}>
                            <Cloud size={16} className={isFocusLocked ? 'text-blue-200' : 'text-white'} />
                        </button>
                    </div>
                )}

                {/* No z-index here: MainHeader places its own layers (z-[68] bar, z-[9999] close button). */}
                {(!desktop || !isReady) && <div className="relative">
                    <MainHeader
                        isGuest={isGuest}
                        isMenuOpen={isMenuOpen}
                        isNotificationsOpen={isNotificationsOpen}
                        onOpenMenu={handleOpenMenu}
                        onOpenNotifications={handleOpenNotifications}
                        shouldHideTopHeader={shouldHideMainHeader}
                        headerDockTransition={headerDockTransition}
                        isAnyDrawerOpen={isAnyDrawerOpen}
                        isOtherDrawerOpen={isOtherDrawerOpen}
                        isAuthenticated={isReady}
                        onCancelAddAccount={isAddingAccount && !isGuest ? () => setIsAddingAccount(false) : undefined}
                    />
                </div>}

                {/* Back button for quoted post viewer — z-[65] sits below menu panels (z-[70]) but above feed */}
                {!!viewingQuotedPost && isReady && !shouldHideMainHeader && (
                    <div className="absolute top-0 left-0 desk:left-[var(--stage-left)] desk-col right-0 z-[65] h-[calc(52px+var(--sat))] px-3 flex items-start pt-[calc(7px+var(--sat))] desk:pt-6 pointer-events-none">
                        <div className="flex items-center gap-2 ml-[48px] desk:ml-0 pointer-events-auto">
                            <button
                                aria-label="Close"
                                onClick={() => { setViewingQuotedPost(null); if (!isUserPaused) setIsPaused(false); }}
                                className={`${TOP_BUTTON_CLASS} ${isAnyDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}
                            >
                                <Icons.ArrowLeft size={20} />
                            </button>
                        </div>
                    </div>
                )}

                {!desktop && <Suspense fallback={null}>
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
                    isGuest={isGuest}
                />
                </Suspense>}
                {!isGuest && <Suspense fallback={null}><NotificationsMenu
                    ref={notifMenuPanelRef}
                    isOpen={isNotificationsOpen}
                    onClose={give.closeNotifications}
                    onUserClick={handleUserClick}
                    onOpenProfile={give.openNotifiedProfile}
                    onOpenPost={give.openNotifiedPost}
                    onNotificationClick={give.openNotification}
                />
                </Suspense>}

                <div className="flex-1 flex flex-col min-h-0 bg-black desk:bg-transparent desk-col" ref={frame.contentRef} style={frame.contentStyle}>
                    <div className="flex-1 min-h-0 rounded-b-[32px] desk:rounded-none overflow-hidden bg-black desk:bg-transparent relative z-10 transition-all duration-300">
                        {/* The pager keeps the same scrolling in full screen (sideways swipes are off there via useTabSwipe):
                            switching it to overflow-hidden and back made phones redraw every tab, and photos and text posts flickered when leaving full screen. */}
                        {/* Pages change only with the dock / the app's own code (owner 2026-12-07), never with a
                            finger or a sideways wheel: overflow-x hidden can't be scrolled by the user, only by
                            scrollLeft. Before, a sideways swipe on a strip (topic bar, chips) that couldn't scroll
                            was passed on by the browser to this pager and moved to another page. Always hidden,
                            never switched (switching auto ⇄ hidden made phones redraw every tab). */}
                        <div ref={mainScrollRef} data-pages onScroll={handleHorizontalScroll} className="h-full w-full flex flex-row overflow-x-hidden snap-x snap-mandatory no-scrollbar">
                            <div inert={offScreen(TAB.HOME)} style={offScreen(TAB.HOME) ? RESTING_PAGE : undefined} className="min-w-full h-full snap-start snap-stop-always relative bg-black desk:bg-transparent z-10">
                                <div className="post-view w-full h-full relative">
                                    <div
                                        className={`absolute top-0 left-0 right-0 bottom-0 z-[200] transition-opacity duration-500 ${(!isReady || (isAddingAccount && !desktop && !isGuest)) ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
                                    >
                                        {(!isReady || (isAddingAccount && !desktop && !isGuest)) && (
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
                                        <div className="absolute top-0 left-0 right-0 h-[calc(52px+var(--sat))] desk:hidden bg-gradient-to-b from-black/40 to-transparent pointer-events-none z-0" />
                                        <div className="flex justify-center items-center h-[calc(52px+var(--sat))] pt-[var(--sat)] px-16 relative z-20">
                                            <HomeFeedSelector
                                                isGuest={isGuest}
                                                activeFeedType={isStoriesOpen ? 'STORIES' : activeFeedType} onOpenStories={() => setIsStoriesOpen(true)} activeFeedUri={activeFeedUri}
                                                selectedFeedTitle={selectedFeedTitle} feeds={feeds} areFeedsLoaded={homeFeed.areFeedsLoaded} followingSort={followingSort} onFollowingSortChange={setFollowingSort}
                                                onSelectFeed={doSwitchFeed} lastForYouUriRef={lastForYouUriRef}
                                                onTogglePinFeed={handleTogglePinFeed} onManageFeeds={handleManageFeeds} onFeedInfo={setSelectedFeedInfo}
                                                onActiveIndexChange={setActiveFeedItemIndex}
                                                feedContainerRef={feedContainerRef} isDrawerOpen={isAnyDrawerOpen}
                                                showFollowingSortMenu={showFollowingSortMenu} onFollowingSortMenuChange={setShowFollowingSortMenu}
                                                showForYouMenu={showForYouMenu} onForYouMenuChange={setShowForYouMenu}
                                            />
                                        </div>
                                    </div>
                                    <HomeFeed feed={homeFeed} isOnScreen={activeIndex === TAB.HOME && !isStoriesOpen} isCovered={isStoriesOpen} onUserClick={handleUserClick} onTagClick={handleHashtagClick} onQuoteClick={handleQuoteClick} />
                                    {isStoriesOpen && <StoriesSoon />}
                                </div>
                            </div>
                            <div inert={isResting(TAB.SEARCH, 'discover')} style={isResting(TAB.SEARCH, 'discover') ? RESTING_PAGE : undefined} className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20 desk-page desk:relative">
                                <PagePlace {...place('discover', TAB.SEARCH)}>
                                <Suspense fallback={<div className="w-full h-full bg-black desk:bg-transparent" />}>
                                {laterPages >= 1 && <SearchTab ref={searchTabRef} isAuthenticated={isReady} isOnScreen={activeIndex === TAB.SEARCH || pageColumns.isColumn('discover')} isPageOnScreen={activeIndex === TAB.SEARCH} onPostOpen={give.openSearchPost} onPostOpenChange={pageColumns.setSearchPostOpen} onOpenAtSide={give.discoverToSide} activeTab={searchActiveTab} onTabChange={setSearchActiveTab} shouldFocusSearch={shouldFocusSearch} onSearchFocusHandled={give.searchFocused} externalSearchQuery={externalSearchQuery} externalSearchPosts={externalSearchPosts} onExternalSearchHandled={give.externalSearchDone} onFeedClick={give.openFeedFromSearch} savedFeeds={feeds} isDrawerOpen={isAnyDrawerOpen} />}
                                </Suspense>
                                </PagePlace>
                            </div>
                            <div inert={isResting(TAB.ACTIVITY, 'messages')} style={isResting(TAB.ACTIVITY, 'messages') ? RESTING_PAGE : undefined} className="min-w-full h-full snap-start snap-stop-always overflow-hidden z-20 desk-page">
                                <PagePlace {...place('messages', TAB.ACTIVITY)}>
                                <Suspense fallback={<div className="w-full h-full bg-black desk:bg-transparent" />}>
                                {laterPages >= 2 && !isGuest && <ActivityTab swipeRef={messagesSwipeRef} startChatWithUser={pendingChatUser} onChatStarted={give.chatStarted} onChatOpenChange={setIsChatOpen} onChatConvoChange={setActiveChatConvo} onUserClick={handleUserClick} isAuthenticated={isAuthenticated} activeConvoOverride={activeChatConvo} onOpenAtSide={give.messagesToSide} />}
                                </Suspense>
                                </PagePlace>
                            </div>
                            {/* `relative`: an open post fills this page, not the whole app. */}
                            <div inert={isResting(TAB.PROFILE, 'profile')} style={isResting(TAB.PROFILE, 'profile') ? RESTING_PAGE : undefined} className="relative min-w-full h-full snap-start snap-stop-always overflow-hidden z-20 desk-page">
                                <PagePlace {...place('profile', TAB.PROFILE)}>
                                <Suspense fallback={<div className="w-full h-full bg-black desk:bg-transparent" />}>
                                {laterPages >= 3 && (!isGuest || profileUser) && <ProfileTab
                                    swipeRef={profileSwipeRef}
                                    isOnScreen={activeIndex === TAB.PROFILE}
                                    user={profileUser || currentUserProfile}
                                    currentUser={currentUserProfile}
                                    onBack={pageColumns.isColumn('profile') && !pageColumns.trail.length ? undefined : give.leaveProfile}
                                    onOpenAtSide={give.profileToSide}
                                    onEditProfile={give.editProfile}
                                    selectedPost={profileSelectedPost}
                                    onSelectPost={give.selectProfilePost}
                                    onCommentClick={give.openReply}
                                    onPostClick={give.openProfilePost}
                                    onOpenLinks={give.openShownLinks}
                                    isDrawerOpen={isAnyDrawerOpen}
                                />}
                                </Suspense>
                                </PagePlace>
                            </div>
                        </div>
                    </div>

                    {!desktop && <AppDock
                        isGuest={isGuest}
                        activeIndex={activeIndex}
                        shouldHideBottomNav={shouldHideBottomNav}
                        keepSpace={isReady}
                        headerDockTransition={headerDockTransition}
                        onGoToPage={switchToPage}
                        hasUnreadChats={hasUnreadChats}
                        searchTabRef={searchTabRef}
                        onDockSameTap={handleDockSameTap}
                    />}
                </div>

                <ExitHint />
                <ReportDrawer />
                <MembershipDrawer />
                <HashtagMenu />
                <ViewsDrawer />
                <AiDrawer />
                <SignInDrawer onUseAppPassword={() => setIsAddingAccount(true)} />
                {!isGuest && <AccountsDrawer
                    currentUser={currentUserProfile}
                    onAddAccount={() => { setIsAccountsOpen(false); setIsMenuOpen(false); setIsAddingAccount(true); if (!desktop) switchToPage(0, true); }}
                    onViewProfile={(user, isActive) => {
                        if (isActive) { closeOverlays(); if (pageColumns.goesBeside('profile')) pageColumns.showProfile(null); else switchToPage(TAB.PROFILE, true); }
                        else handleNavigateToProfile(user);
                    }}
                />}

                <Notices />
                <GlobalModals />
            </div>
        </HashRouter>
        </AppContextProvider>
    );
};

export default App;
