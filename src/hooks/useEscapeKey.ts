import { isDesktop } from '../utils/desktop';
import { useEffect, type MutableRefObject, type RefObject } from 'react';
import { closePageStep, PROFILE_STATE_ID } from '../services/backNavigation';
import { columnWaits, isColumnInUse, setSomethingBefore, watchColumnUse } from '../utils/escapeOrder';
import { staysBeside } from '../utils/sideMode';
import type { PageColumns } from './usePageColumns';
import type { SearchTabHandle } from '../components/search/SearchTab';
import { useAppStore } from '../store/useAppStore';

const TAB_SEARCH = 1, TAB_ACTIVITY = 2, TAB_PROFILE = 3;

/**
 * Escape on a keyboard: closes the top thing that is open (full screen, a drawer, a chat, a
 * dropdown, a card, a post, someone's profile), one per press. Moved out of App.tsx as it was.
 * On a big screen the column beside the page has its own turn (utils/escapeOrder.ts).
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
    searchTabRef: RefObject<SearchTabHandle | null>;
    isFeedInfoOpen: boolean; closeFeedInfo: () => void;
    /** Big screens: the pages that are a column now. */
    pageColumns: PageColumns;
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
        viewingQuotedPost, setViewingQuotedPost, 
    } = useAppStore();
    const {
        activeIndex, drawerTriggerRef, showForYouMenu, setShowForYouMenu, showFollowingSortMenu, setShowFollowingSortMenu,
        showStoriesMenu, setShowStoriesMenu, isFollowsDrawerOpen, setIsFollowsDrawerOpen, previousTabIndex, setPreviousTabIndex,
        scrollToPage, searchTabRef, isFeedInfoOpen, closeFeedInfo, pageColumns,
    } = p;

    useEffect(watchColumnUse, []);

    useEffect(() => {
        /** Big screens: what the page went into, the last first; closes it, or only says whether there is one. */
        const pageStep = (close: boolean): boolean => {
            if (!isDesktop()) return false;
            const resume = () => { if (!isUserPaused) setIsPaused(false); };
            if (viewingQuotedPost) { if (close) { setViewingQuotedPost(null); resume(); } return true; }
            if (activeIndex === TAB_SEARCH && searchTabRef.current?.isPostOpen()) { if (close) { if (pageColumns.isColumn('discover')) pageColumns.closePagePost('discover'); else searchTabRef.current.closePost(); resume(); } return true; }
            if (activeIndex !== TAB_PROFILE) return false;
            if (profileSelectedPost) {
                if (close) { if (!closePageStep('profilePost')) setProfileSelectedPost(null); resume(); }
                return true;
            }
            if (!profileUser || pageColumns.isColumn('profile')) return false;
            if (close && !closePageStep(PROFILE_STATE_ID)) {
                setProfileUser(null);
                if (previousTabIndex !== null) { scrollToPage(previousTabIndex, true); setPreviousTabIndex(null); }
            }
            return true;
        };
        const drawerOver = () => isShareDrawerOpen || isContextMenuOpen || isEditProfileOpen || isIdentityDetailsOpen
            || isLinksDrawerOpen || isNotifDetailsOpen || isProfileMenuOpen || isFollowsDrawerOpen || !!viewingUser || isFeedInfoOpen;
        const overPage = () => isFocusLocked || isFullScreenHeld || drawerOver();
        setSomethingBefore(() => overPage() || (!isColumnInUse() && pageStep(false)));

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();

                // 1. Fullscreen states
                // (Big screens: a drawer opened in full screen, with the post's buttons, closes before it.)
                if ((isFocusLocked || isFullScreenHeld) && !(isDesktop() && drawerOver())) {
                    setIsFocusLocked(false);
                    setIsFullScreenHeld(false);
                    if (!isDesktop() || !isUserPaused) setIsPaused(false);
                    return;
                }

                // A video paused by hand stays paused when what closes was beside it (big screens).
                const resume = () => { if (!isDesktop() || !isUserPaused) setIsPaused(false); };

                // Big screens: a column beside the page waits for what is over the page and, unless it is the one being
                // used, for what the page went into. Of two columns, the one being used or the last opened closes first.
                const beside = (id: Parameters<typeof staysBeside>[0]) => staysBeside(id) && columnWaits(id);

                // 2. Modals and Drawers
                if (isCreateModalOpen && !beside('composer')) { setCreateModalOpen(false); resume(); return; }
                if (isCommentDrawerOpen && !beside('comments')) { setCommentDrawerOpen(false); resume(); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isShareDrawerOpen) { setShareDrawerOpen(false); if (!viewingUser) setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isContextMenuOpen) { setContextMenuOpen(false); setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isEditProfileOpen) { setIsEditProfileOpen(false); return; }
                if (isIdentityDetailsOpen) { setIsIdentityDetailsOpen(false); if (!viewingUser) setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isLinksDrawerOpen) { setIsLinksDrawerOpen(false); if (!viewingUser) setIsPaused(false); drawerTriggerRef.current?.focus(); drawerTriggerRef.current = null; return; }
                if (isFeedInfoOpen && !viewingUser) { closeFeedInfo(); return; }
                if (isManageFeedsOpen && !beside('myfeeds')) { setIsManageFeedsOpen(false); resume(); return; }
                if (isSettingsOpen && !beside('settings')) { setIsSettingsOpen(false); if (!isUserPaused) setIsPaused(false); return; }
                if (isLibraryDrawerOpen && !beside('library')) { setIsLibraryDrawerOpen(false); resume(); return; }
                if (isNotifDetailsOpen) { setIsNotifDetailsOpen(false); return; }
                if (isExploreTopicsOpen) { setIsExploreTopicsOpen(false); return; }
                if (isFeedsTopicsOpen) { setIsFeedsTopicsOpen(false); return; }
                if (isProfileMenuOpen) { setIsProfileMenuOpen(false); if (!viewingUser && !isUserPaused) setIsPaused(false); return; }
                if (isFollowsDrawerOpen) { setIsFollowsDrawerOpen(false); if (!isUserPaused && !viewingUser) setIsPaused(false); return; }
                if (isMenuOpen) { setIsMenuOpen(false); setIsPaused(false); return; }

                if (isNotificationsOpen && !beside('notifications')) { setIsNotificationsOpen(false); if (!isUserPaused) setIsPaused(false); return; }

                const pageColumn = pageColumns.open.find((id) => !columnWaits(id));
                if (pageColumn) { pageColumns.stepBack(pageColumn); return; }

                // The card opened over the page, then what the page went into (big screens).
                if (isDesktop() && viewingUser) { setViewingUser(null); if (!isUserPaused) setIsPaused(false); return; }
                if (pageStep(true)) return;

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
        profileUser, previousTabIndex, isChatOpen, isFollowsDrawerOpen, isUserPaused, activeIndex, viewingQuotedPost, isFeedInfoOpen, pageColumns
    ]);
}
