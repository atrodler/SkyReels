import { staysBeside } from '../utils/sideMode';
import { useState, useEffect, useRef, type RefObject } from 'react';
import { useAppStore } from '../store/useAppStore';
import { createDockTap, type DockLevels } from '../utils/dockTap';
import type { SearchTabHandle } from '../components/search/SearchTab';
import type { ProfileSwipeHandle } from '../components/profile/ProfileTab';
import type { MessagesSwipeHandle } from '../components/messages/ActivityTab';
import type { HomeFeed } from './useHomeFeed';

const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 } as const;

/**
 * Tapping the dock's button of the page already on screen: first closes what is open, then goes
 * one level up inside the page, then top → refresh → first tab (utils/dockTap.ts). Moved out of
 * App.tsx as it was.
 */
export function useDockSameTap(p: {
    activeIndex: number;
    homeFeed: HomeFeed;
    isFollowsDrawerOpen: boolean; setIsFollowsDrawerOpen: (v: boolean) => void;
    setPreviousTabIndex: (v: number | null) => void;
    searchTabRef: RefObject<SearchTabHandle | null>;
    messagesSwipeRef: RefObject<MessagesSwipeHandle | null>;
    profileSwipeRef: RefObject<ProfileSwipeHandle | null>;
}) {
    const {
        isMenuOpen, setIsMenuOpen, isNotificationsOpen, setIsNotificationsOpen,
        isNotifDetailsOpen, setIsNotifDetailsOpen, isProfileMenuOpen, setIsProfileMenuOpen,
        isShareDrawerOpen, setShareDrawerOpen, isCommentDrawerOpen, setCommentDrawerOpen,
        isContextMenuOpen, setContextMenuOpen, isLinksDrawerOpen, setIsLinksDrawerOpen,
        isEditProfileOpen, setIsEditProfileOpen, isIdentityDetailsOpen, setIsIdentityDetailsOpen,
        isLibraryDrawerOpen, setIsLibraryDrawerOpen, isExploreTopicsOpen, setIsExploreTopicsOpen,
        isFeedsTopicsOpen, setIsFeedsTopicsOpen, isManageFeedsOpen, setIsManageFeedsOpen,
        isSettingsOpen, setIsSettingsOpen, isCreateModalOpen, setCreateModalOpen,
        viewingUser, setViewingUser, isChatOpen, setActiveChatConvo,
        profileSelectedPost, setProfileSelectedPost, profileUser, setProfileUser,
    } = useAppStore();
    const { activeIndex, homeFeed, isFollowsDrawerOpen, setIsFollowsDrawerOpen, setPreviousTabIndex,
        searchTabRef, messagesSwipeRef, profileSwipeRef } = p;
    const { activeFeedItemIndex, setActiveFeedItemIndex, feedContainerRef } = homeFeed;
    const refreshHome = homeFeed.pullToRefresh.refresh;

    const [dockTap] = useState(createDockTap);
    // Another page: the dock taps start again from the top step.
    /** Someone else's profile whose dock tap already refreshed it (next tap: mine). */
    const otherProfileRefreshed = useRef<string | null>(null);
    useEffect(() => { dockTap.reset(); otherProfileRefreshed.current = null; }, [activeIndex, dockTap]);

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

    return (index: number) => {
        // 1. Close any open global drawers/modals first (not a big screen's columns)
        if (isMenuOpen) { setIsMenuOpen(false); return; }
        if (isNotifDetailsOpen) { setIsNotifDetailsOpen(false); return; }
        if (isNotificationsOpen && !staysBeside('notifications')) { setIsNotificationsOpen(false); return; }
        if (isFollowsDrawerOpen) { setIsFollowsDrawerOpen(false); return; }
        if (isProfileMenuOpen) { setIsProfileMenuOpen(false); return; }
        if (isShareDrawerOpen) { setShareDrawerOpen(false); return; }
        if (isCommentDrawerOpen && !staysBeside('comments')) { setCommentDrawerOpen(false); return; }
        if (isContextMenuOpen) { setContextMenuOpen(false); return; }
        if (isLinksDrawerOpen) { setIsLinksDrawerOpen(false); return; }
        if (isEditProfileOpen) { setIsEditProfileOpen(false); return; }
        if (isIdentityDetailsOpen) { setIsIdentityDetailsOpen(false); return; }
        if (isLibraryDrawerOpen && !staysBeside('library')) { setIsLibraryDrawerOpen(false); return; }
        if (isExploreTopicsOpen) { setIsExploreTopicsOpen(false); return; }
        if (isFeedsTopicsOpen) { setIsFeedsTopicsOpen(false); return; }
        if (isManageFeedsOpen && !staysBeside('myfeeds')) { setIsManageFeedsOpen(false); return; }
        if (isSettingsOpen && !staysBeside('settings')) { setIsSettingsOpen(false); return; }
        if (isCreateModalOpen && !staysBeside('composer')) { setCreateModalOpen(false); return; }

        // 2. Same page again: one level up inside this page, never to another page
        //    (e.g. a chat → its inbox; another account's profile → mine). Then
        //    utils/dockTap.ts: top → refresh → first tab → refresh...
        if (index === TAB.HOME) {
            if (viewingUser) { setViewingUser(null); return; }
            // Stories has nothing to go up to nor to refresh.
            if (!homeFeed.isStoriesOpen) dockTap.step(index, homeDockLevels);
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
}
