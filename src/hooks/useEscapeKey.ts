import { isDesktop } from '../utils/desktop';
import { useEffect, type MutableRefObject } from 'react';
import { useAppStore } from '../store/useAppStore';

const TAB_ACTIVITY = 2;

/**
 * Escape on a keyboard: closes the top thing that is open (full screen, a drawer, a chat, a
 * dropdown, a card, a post, someone's profile), one per press. Moved out of App.tsx as it was.
 */
export function useEscapeKey(p: {
    activeIndex: number;
    drawerTriggerRef: MutableRefObject<HTMLElement | null>;
    showForYouMenu: boolean; setShowForYouMenu: (v: boolean) => void;
    showFollowingSortMenu: boolean; setShowFollowingSortMenu: (v: boolean) => void;
    showStoriesMenu: boolean; setShowStoriesMenu: (v: boolean) => void;
    isFollowsDrawerOpen: boolean; setIsFollowsDrawerOpen: (v: boolean) => void;
    previousTabIndex: number | null; setPreviousTabIndex: (v: number | null) => void;
    scrollToPage: (index: number, immediate?: boolean) => void;
}) {
    const {
        isMenuOpen, setIsMenuOpen, isNotificationsOpen, setIsNotificationsOpen,
        isCreateModalOpen, setCreateModalOpen, isCommentDrawerOpen, setCommentDrawerOpen,
        isShareDrawerOpen, setShareDrawerOpen, isContextMenuOpen, setContextMenuOpen,
        isEditProfileOpen, setIsEditProfileOpen, isIdentityDetailsOpen, setIsIdentityDetailsOpen,
        isLinksDrawerOpen, setIsLinksDrawerOpen, isManageFeedsOpen, setIsManageFeedsOpen,
        isSettingsOpen, setIsSettingsOpen, isLibraryDrawerOpen, setIsLibraryDrawerOpen,
        isExploreTopicsOpen, setIsExploreTopicsOpen, isFeedsTopicsOpen, setIsFeedsTopicsOpen,
        isNotifDetailsOpen, setIsNotifDetailsOpen, isProfileMenuOpen, setIsProfileMenuOpen,
        viewingUser, setViewingUser, profileUser, setProfileUser, profileSelectedPost, setProfileSelectedPost,
        isChatOpen, setIsChatOpen, setIsPaused, isUserPaused,
        isFullScreenHeld, setIsFullScreenHeld, isFocusLocked, setIsFocusLocked,
    } = useAppStore();
    const {
        activeIndex, drawerTriggerRef, showForYouMenu, setShowForYouMenu, showFollowingSortMenu, setShowFollowingSortMenu,
        showStoriesMenu, setShowStoriesMenu, isFollowsDrawerOpen, setIsFollowsDrawerOpen, previousTabIndex, setPreviousTabIndex,
        scrollToPage,
    } = p;

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();

                // 1. Fullscreen states
                if (isFocusLocked || isFullScreenHeld) {
                    setIsFocusLocked(false);
                    setIsFullScreenHeld(false);
                    if (!isDesktop() || !isUserPaused) setIsPaused(false);
                    return;
                }

                // A video paused by hand stays paused when what closes was beside it (big screens).
                const resume = () => { if (!isDesktop() || !isUserPaused) setIsPaused(false); };

                // 2. Modals and Drawers
                if (isCreateModalOpen) { setCreateModalOpen(false); resume(); return; }
                if (isCommentDrawerOpen) { setCommentDrawerOpen(false); resume(); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isShareDrawerOpen) { setShareDrawerOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isContextMenuOpen) { setContextMenuOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isEditProfileOpen) { setIsEditProfileOpen(false); return; }
                if (isIdentityDetailsOpen) { setIsIdentityDetailsOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isLinksDrawerOpen) { setIsLinksDrawerOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isManageFeedsOpen) { setIsManageFeedsOpen(false); resume(); return; }
                if (isSettingsOpen) { setIsSettingsOpen(false); if (!isUserPaused) setIsPaused(false); return; }
                if (isLibraryDrawerOpen) { setIsLibraryDrawerOpen(false); resume(); return; }
                if (isNotifDetailsOpen) { setIsNotifDetailsOpen(false); return; }
                if (isExploreTopicsOpen) { setIsExploreTopicsOpen(false); return; }
                if (isFeedsTopicsOpen) { setIsFeedsTopicsOpen(false); return; }
                if (isProfileMenuOpen) { setIsProfileMenuOpen(false); if (!viewingUser && !isUserPaused) setIsPaused(false); return; }
                if (isFollowsDrawerOpen) { setIsFollowsDrawerOpen(false); if (!isUserPaused) setIsPaused(false); return; }
                if (isMenuOpen) { setIsMenuOpen(false); setIsPaused(false); return; }

                if (isNotificationsOpen) { setIsNotificationsOpen(false); if (!isUserPaused) setIsPaused(false); return; }

                // 3. Profiles and Chats
                if (isChatOpen && activeIndex === TAB_ACTIVITY) {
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
        profileUser, previousTabIndex, isChatOpen, isFollowsDrawerOpen, isUserPaused
    ]);
}
