import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { useBackState, useBackOverlay } from './useBackState';
import { useDrawerBackHistory } from './useDrawerBackHistory';
import { startBackNavigation, TAB_STATE_ID, PROFILE_STATE_ID } from '../services/backNavigation';
import type { HomeFeed } from './useHomeFeed';
import type { FollowsDrawer } from './useFollowsDrawer';
import type { Feed } from '../types';
import type { PageColumns } from './usePageColumns';
import type { SidePage } from '../utils/sideMode';
import type { LibraryList } from '../services/atp';

const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 } as const;

type SearchSection = 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE';

/**
 * Everything App owns that back must be able to undo (services/backNavigation.ts,
 * docs/specs/navigation.md): the page, the Home feed, Search's section, the paused state, the menus,
 * the drawers and the views opened on top. Registered in this order; moved out of App.tsx as it was.
 */
export function useAppBackHistory(p: {
    isAuthenticated: boolean;
    settledTab: number;
    scrollToPage: (index: number, immediate?: boolean) => void;
    homeFeed: HomeFeed;
    searchActiveTab: SearchSection; setSearchActiveTab: (tab: SearchSection) => void;
    isAddingAccount: boolean; setIsAddingAccount: (v: boolean) => void;
    showForYouMenu: boolean; setShowForYouMenu: (v: boolean) => void;
    showFollowingSortMenu: boolean; setShowFollowingSortMenu: (v: boolean) => void;
    showStoriesMenu: boolean; setShowStoriesMenu: (v: boolean) => void;
    libraryInitialTab: string; setLibraryInitialTab: (tab: string) => void;
    follows: FollowsDrawer;
    selectedFeedInfo: Feed | null; setSelectedFeedInfo: (feed: Feed | null) => void;
    selectedListInfo: LibraryList | null; setSelectedListInfo: (list: LibraryList | null) => void;
    previousTabIndex: number | null; setPreviousTabIndex: (v: number | null) => void;
    /** Big screens: what is a column at the right is in sight on every page. */
    pageColumns: PageColumns; setPageColumn: (id: SidePage, isOpen: boolean) => void;
}) {
    const {
        isMenuOpen, setIsMenuOpen, isNotificationsOpen, setIsNotificationsOpen, isNotifDetailsOpen, setIsNotifDetailsOpen,
        isCreateModalOpen, setCreateModalOpen, setQuotePost, isEditProfileOpen, setIsEditProfileOpen,
        isManageFeedsOpen, setIsManageFeedsOpen, isSettingsOpen, setIsSettingsOpen,
        isFocusLocked, setIsFocusLocked, setIsFullScreenHeld, isLibraryDrawerOpen, setIsLibraryDrawerOpen,
        isPaused, setIsPaused, isUserPaused,
        viewingUser, setViewingUser, viewingQuotedPost, setViewingQuotedPost,
        profileSelectedPost, setProfileSelectedPost, profileUser, setProfileUser,
    } = useAppStore();
    const { activeFeedType, activeFeedUri, selectedFeedTitle, setActiveFeedType, doSwitchFeed } = p.homeFeed;
    const { follows } = p;

    useBackState<number>(TAB_STATE_ID, {
        kind: 'view', key: String(p.settledTab), value: p.settledTab,
        restore: (tab) => p.scrollToPage(tab ?? TAB.HOME, true),
    });
    useBackState('feed', {
        kind: 'view', tab: TAB.HOME,
        key: activeFeedType === 'FOR_YOU' ? (activeFeedUri ?? '') : activeFeedType,
        value: { type: activeFeedType, uri: activeFeedUri, title: selectedFeedTitle },
        restore: (feed) => {
            if (!feed) return;
            if (feed.type === 'STORIES') setActiveFeedType('STORIES');
            else doSwitchFeed(feed.type, feed.uri, feed.title);
        },
    });
    // Explore's sections: any section but the first is one step, so back returns to Explore (owner 2026-12-20).
    useBackState('searchTab', {
        kind: 'overlay', tab: p.pageColumns.isColumn('discover') ? undefined : TAB.SEARCH, key: p.searchActiveTab === 'EXPLORE' ? '' : 'away', value: p.searchActiveTab,
        restore: (tab) => p.setSearchActiveTab(tab ?? 'EXPLORE'),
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
    useBackOverlay('addAccount', p.isAddingAccount, p.setIsAddingAccount);
    useBackOverlay('focusLock', isFocusLocked, (open) => {
        setIsFocusLocked(open);
        if (!open) setIsFullScreenHeld(false);
    }, { transient: true });
    useBackOverlay('forYouMenu', p.showForYouMenu, p.setShowForYouMenu, { tab: TAB.HOME, transient: true });
    useBackOverlay('followingMenu', p.showFollowingSortMenu, p.setShowFollowingSortMenu, { tab: TAB.HOME, transient: true });
    useBackOverlay('storiesMenu', p.showStoriesMenu, p.setShowStoriesMenu, { tab: TAB.HOME, transient: true });

    // The drawers kept in the store (comments, menus, share...).
    useDrawerBackHistory();
    useBackState('library', {
        kind: 'overlay', key: isLibraryDrawerOpen ? p.libraryInitialTab : '', value: isLibraryDrawerOpen ? p.libraryInitialTab : null,
        restore: (tab) => { if (tab) p.setLibraryInitialTab(tab); setIsLibraryDrawerOpen(!!tab); },
    });
    useBackState('follows', {
        kind: 'overlay',
        key: follows.isOpen ? `${follows.type}:${follows.user?.id ?? ''}:${follows.postUri ?? ''}` : '',
        value: follows.isOpen ? { type: follows.type, user: follows.user, postUri: follows.postUri } : null,
        restore: (saved) => {
            if (saved) { follows.setType(saved.type); follows.setUser(saved.user); follows.setPostUri(saved.postUri); }
            follows.setIsOpen(!!saved);
        },
    });
    useBackState('feedInfo', {
        kind: 'overlay', key: p.selectedFeedInfo?.uri ?? (p.selectedFeedInfo ? 'open' : ''), value: p.selectedFeedInfo,
        restore: (feed) => p.setSelectedFeedInfo(feed ?? null),
    });
    useBackState('listInfo', {
        kind: 'overlay', key: p.selectedListInfo?.uri ?? '', value: p.selectedListInfo,
        restore: (list) => p.setSelectedListInfo(list ?? null),
    });
    useBackState('userCard', {
        kind: 'overlay', key: viewingUser?.id ?? '', value: viewingUser,
        restore: (user) => setViewingUser(user ?? null),
    });
    useBackState('quotedPost', {
        kind: 'overlay', key: viewingQuotedPost?.uri ?? '', value: viewingQuotedPost,
        restore: (post) => setViewingQuotedPost(post ?? null),
    });
    useBackState('profilePost', {
        kind: 'overlay', tab: TAB.PROFILE, key: profileSelectedPost?.uri ?? '', value: profileSelectedPost,
        restore: (post) => setProfileSelectedPost(post ?? null),
    });
    useBackState(PROFILE_STATE_ID, {
        kind: 'overlay', tab: p.pageColumns.isColumn('profile') ? undefined : TAB.PROFILE, key: profileUser?.id ?? '', value: { user: profileUser, from: p.previousTabIndex, trail: p.pageColumns.trail },
        restore: (profile) => { setProfileUser(profile?.user ?? null); p.setPreviousTabIndex(profile?.from ?? null); p.pageColumns.setTrail(profile?.trail ?? []); },
    });
    useBackOverlay('columnProfile', p.pageColumns.isColumn('profile'), (open) => p.setPageColumn('profile', open));
    useBackOverlay('columnMessages', p.pageColumns.isColumn('messages'), (open) => p.setPageColumn('messages', open));
    useBackOverlay('columnDiscover', p.pageColumns.isColumn('discover'), (open) => p.setPageColumn('discover', open));

    // After the hooks above, so the first step already includes their state.
    useEffect(() => {
        if (p.isAuthenticated) startBackNavigation();
    }, [p.isAuthenticated]);
}
