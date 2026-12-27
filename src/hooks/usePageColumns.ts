import { useEffect, useRef, useState, type RefObject } from 'react';
import type { User } from '../types';
import type { SearchTabHandle } from '../components/search/SearchTab';
import type { MessagesSwipeHandle } from '../components/messages/ActivityTab';
import type { useDesktopFrame } from './useDesktopFrame';
import { useStoreSetters, useUIState } from '../store/useAppStore';
import { closePageStep } from '../services/backNavigation';
import { notify } from '../services/notices';
import { setSideMode, type SidePage } from '../utils/sideMode';

const HOME = 0;
const PAGE_OF = { discover: 1, messages: 2, profile: 3 } as const satisfies Record<SidePage, number>;
const PAGES = Object.keys(PAGE_OF) as SidePage[];
export const pageIdOf = (index: number): SidePage | undefined => PAGES.find((id) => PAGE_OF[id] === index);

/**
 * Big screens: a page as a column at the right (docs/specs/desktop.md, *Pages as columns*; owner 2026-12-27, option B). Each
 * page is in one place at a time: on the page or in its column. It opens where it was last used (utils/sideMode.ts), and what
 * is opened from its column, a post, goes on the page. On a phone, or where nothing fits beside the page, all are pages.
 */
export function usePageColumns({ frame, settledTab, scrollToPage, searchTabRef, messagesRef }: {
    frame: ReturnType<typeof useDesktopFrame>;
    settledTab: number;
    scrollToPage: (index: number, immediate?: boolean) => void;
    searchTabRef: RefObject<SearchTabHandle | null>;
    messagesRef: RefObject<MessagesSwipeHandle | null>;
}) {
    const { profileUser, profileSelectedPost, activeChatConvo } = useUIState();
    const { setProfileUser, setProfileSelectedPost, setActiveChatConvo } = useStoreSetters();
    /** The profiles seen before in the profile's column, for its back button (null: mine). */
    const [trail, setTrail] = useState<(User | null)[]>([]);
    /** Draws App again when a post opens or closes on Discover's page. */
    const [, setSearchPostOpen] = useState(false);

    const isColumn = frame.isPageColumn;
    /** Whether it opens as a column now. */
    const goesBeside = (id: SidePage) => frame.beside && (isColumn(id) || (frame.side[id] && frame.hasPlace));
    const isPostOpen = (id: SidePage) => (id === 'profile' ? !!profileSelectedPost : id === 'discover' && !!searchTabRef.current?.isPostOpen());
    const closePost = (id: SidePage) => { if (id === 'profile') setProfileSelectedPost(null); else if (id === 'discover') searchTabRef.current?.closePost(); };

    /** The pages seen, the last one at the end: where to go when the one on screen leaves. */
    const seen = useRef<number[]>([HOME]);
    const canStay = (index: number) => { const id = pageIdOf(index); return !id || !isColumn(id) || isPostOpen(id); };
    const lastPage = (but: number) => [...seen.current].reverse().find((index) => index !== but && canStay(index)) ?? HOME;
    const tabBefore = useRef(settledTab);
    useEffect(() => {
        const before = tabBefore.current;
        tabBefore.current = settledTab;
        if (before !== settledTab) {
            seen.current = [...seen.current.filter((index) => index !== settledTab), settledTab];
            // A post opened from a column doesn't wait on a page nobody can go back to.
            const left = pageIdOf(before);
            if (left && isColumn(left) && isPostOpen(left)) closePost(left);
        }
        // Its post closed: a page whose content is in a column has nothing to show.
        if (!canStay(settledTab)) scrollToPage(lastPage(settledTab), true);
    });

    /** Opens a page where it goes; the page on screen stays when it is a column. */
    const show = (id: SidePage) => {
        if (goesBeside(id)) frame.setPageColumn(id, true);
        else scrollToPage(PAGE_OF[id], true);
    };
    const close = (id: SidePage) => {
        frame.setPageColumn(id, false);
        if (id === 'profile') { setTrail([]); setProfileUser(null); }
    };
    /** The page becomes a column, and the page goes back to what it showed before. */
    const toSide = (id: SidePage) => {
        if (!frame.hasPlace) { notify('Unpin a column first: there is no place at the side', 'Pin'); return; }
        setSideMode(id, true);
        setTrail([]);
        frame.setPageColumn(id, true);
        if (settledTab === PAGE_OF[id]) { closePost(id); scrollToPage(lastPage(settledTab), true); }
    };
    const toPage = (id: SidePage) => {
        setSideMode(id, false);
        setTrail([]);
        closePost(id);
        frame.setPageColumn(id, false);
        scrollToPage(PAGE_OF[id], true);
    };
    /** Someone's profile in its column (null: mine); the one that was there is a step back. */
    const showProfile = (user: User | null) => {
        if (!isColumn('profile')) setTrail([]);
        else if (user && user.id !== profileUser?.id) setTrail([...trail, profileUser]);
        else if (!user) setTrail([]);
        setProfileUser(user);
        frame.setPageColumn('profile', true);
    };
    const profileBack = () => { setProfileUser(trail.at(-1) ?? null); setTrail(trail.slice(0, -1)); };
    /** Escape in a column: one step up inside it, then it closes. */
    const stepBack = (id: SidePage) => {
        if (id === 'messages' && activeChatConvo) setActiveChatConvo(null);
        else if (id === 'messages' && messagesRef.current?.popState()) return;
        else if (id === 'profile' && trail.length) profileBack();
        else if (id === 'discover' && searchTabRef.current?.stopSearching()) return;
        else close(id);
    };
    /** Closes the post opened on the page from a column: back to the page it was opened over. */
    const closePagePost = (id: SidePage) => { if (!closePageStep(id === 'profile' ? 'profilePost' : 'sidePost')) closePost(id); };
    return {
        isColumn, goesBeside, show, close, toSide, toPage, showProfile, profileBack, stepBack, closePagePost, setSearchPostOpen, setTrail, trail,
        open: PAGES.filter(isColumn),
        /** A post opened in a page that is a column: its page comes to the front. */
        showPost: (id: SidePage) => { if (isColumn(id)) scrollToPage(PAGE_OF[id], true); },
    };
}
export type PageColumns = ReturnType<typeof usePageColumns>;
