import type { RefObject } from 'react';
import { useTabSwipe, type SwipeMover } from './useTabSwipe';
import type { SearchTabHandle } from '../components/search/SearchTab';
import type { ProfileSwipeHandle } from '../components/profile/ProfileTab';
import type { MessagesSwipeHandle } from '../components/messages/ActivityTab';

const TAB = { HOME: 0, SEARCH: 1, ACTIVITY: 2, PROFILE: 3 } as const;

/**
 * Horizontal swipes: only between the tabs of the page on screen (Explore → Feeds → Trends,
 * All → Unread → Requests, Posts → … → Lists). Pages change with the dock. Past the first tab the
 * side menu opens, past the last one the notifications panel; Home has no tabs, so both at once.
 * Moved out of App.tsx as it was.
 */
export function usePageSwipes(p: {
    mainScrollRef: RefObject<HTMLDivElement | null>;
    enabled: boolean;
    activeIndex: number;
    isChatOpen: boolean;
    sideMenuPanelRef: RefObject<HTMLElement | null>;
    notifMenuPanelRef: RefObject<HTMLElement | null>;
    onOpenMenu: () => void;
    onOpenNotifications: () => void;
    searchTabRef: RefObject<SearchTabHandle | null>;
    messagesSwipeRef: RefObject<MessagesSwipeHandle | null>;
    profileSwipeRef: RefObject<ProfileSwipeHandle | null>;
}) {
    const { mainScrollRef, enabled, activeIndex, isChatOpen, sideMenuPanelRef, notifMenuPanelRef,
        onOpenMenu, onOpenNotifications, searchTabRef, messagesSwipeRef, profileSwipeRef } = p;

    /** The side menu (from the left) or the notifications panel (from the
     *  right) follows the finger, then opens or slides back. */
    const panelMover = (side: 'left' | 'right'): SwipeMover | null => {
        const panel = (side === 'left' ? sideMenuPanelRef.current : notifMenuPanelRef.current) as HTMLElement | null;
        const open = side === 'left' ? onOpenMenu : onOpenNotifications;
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
            backdrop.style.visibility = '';
        };
        return {
            move: (dx) => {
                const shown = Math.min(dx, width);
                panel.style.transition = backdrop.style.transition = 'none';
                panel.style.visibility = 'visible';
                panel.style.opacity = '1';
                panel.style.transform = `translateX(${sign * (width - shown)}px)`;
                backdrop.style.opacity = String(shown / width);
                backdrop.style.visibility = 'visible';
            },
            settle: (go) => {
                if (go) open();
                // After React has applied the open/closed classes: the stylesheet's
                // transition then animates from where the finger left the menu.
                requestAnimationFrame(clear);
            },
        };
    };

    useTabSwipe(mainScrollRef, enabled,
        (direction) => {
            const page = mainScrollRef.current ? Math.round(mainScrollRef.current.scrollLeft / mainScrollRef.current.clientWidth) : activeIndex;
            // An open chat has no tabs: sideways = menu / notifications. Only on Messages: a chat left open there
            // (the dock went to another page) must not take that page's swipes (owner 2026-12-17).
            if (isChatOpen && page === TAB.ACTIVITY) return panelMover(direction === 1 ? 'right' : 'left');
            const tabs = page === TAB.SEARCH ? searchTabRef.current
                : page === TAB.ACTIVITY ? messagesSwipeRef.current
                : page === TAB.PROFILE ? profileSwipeRef.current
                : null;
            const sub = page === TAB.HOME ? 'edge' : tabs ? tabs.subTabMover(direction) : null;
            if (sub !== 'edge') return sub;
            return panelMover(direction === 1 ? 'right' : 'left');
        });
}
