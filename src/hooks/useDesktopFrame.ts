import { useEffect, useRef, useState, type RefObject } from 'react';
import { usePlayback, useStoreSetters, useUIState } from '../store/useAppStore';
import { getPostOnScreen, useDesktop, usePanelBeside, usePostOnScreen, useRoomy } from '../utils/desktop';
import { readCompact, saveCompact, SIDEBAR_COMPACT, SIDEBAR_FULL, SIDE_PANEL } from '../components/desktop/layout';

const EDGE = 12;
/** The open comments change to the next post's once it has stayed a moment. */
const FOLLOW_MS = 300;

/**
 * Big screens (docs/specs/desktop.md): the frame around the pages. The menu's room on the left never changes with
 * its two widths, so nothing moves; the comments or the notifications take a room on the right while they are open.
 */
export function useDesktopFrame({ pagerRef, page }: { pagerRef: RefObject<HTMLDivElement | null>; page: number }) {
    const desktop = useDesktop();
    const roomy = useRoomy();
    const beside = usePanelBeside();
    // Where there is little room (a tablet held upright) the menu keeps to its icons; with names it opens over the page
    // and folds again once something is chosen (`foldMenu`).
    const [chosen, setChosen] = useState(readCompact);
    const [unfolded, setUnfolded] = useState(false);
    const compact = roomy ? chosen : !unfolded;
    const setCompact = (v: boolean) => { if (roomy) { setChosen(v); saveCompact(v); } else setUnfolded(!v); };
    const { isCommentDrawerOpen, isNotificationsOpen, selectedPost } = useUIState();
    const { setCommentDrawerOpen, setIsNotificationsOpen, setSelectedPost, setCommentFocus, setIsGlobalMuted } = useStoreSetters();
    const { isGlobalMuted } = usePlayback();

    // The pages stay in place when their width changes (the window, a panel on the right).
    const pageRef = useRef(page);
    pageRef.current = page;
    useEffect(() => {
        const pager = pagerRef.current;
        if (!pager) return;
        let width = pager.clientWidth;
        const observer = new ResizeObserver(() => {
            if (pager.clientWidth === width) return;
            width = pager.clientWidth;
            pager.scrollLeft = pageRef.current * width;
        });
        observer.observe(pager);
        return () => observer.disconnect();
    });

    // One panel on the right at a time: the one just opened.
    useEffect(() => { if (desktop && isCommentDrawerOpen) setIsNotificationsOpen(false); }, [desktop, isCommentDrawerOpen, setIsNotificationsOpen]);
    useEffect(() => { if (desktop && isNotificationsOpen) setCommentDrawerOpen(false); }, [desktop, isNotificationsOpen, setCommentDrawerOpen]);

    // The open comments are always the ones of the post on screen, and close when there is none.
    const uri = usePostOnScreen()?.post.uri;
    const shownUri = useRef(selectedPost?.uri);
    shownUri.current = selectedPost?.uri;
    const lastUri = useRef(uri);
    useEffect(() => {
        const before = lastUri.current;
        lastUri.current = uri;
        if (!desktop || !isCommentDrawerOpen || before === uri) return;
        const timer = setTimeout(() => {
            const now = getPostOnScreen()?.post;
            if (!now) { setCommentDrawerOpen(false); return; }
            if (now.uri === shownUri.current) return;
            setCommentFocus(null);
            setSelectedPost(now);
        }, FOLLOW_MS);
        return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [desktop, uri]);

    const panelOpen = isCommentDrawerOpen || isNotificationsOpen;
    const left = desktop ? EDGE + (roomy ? SIDEBAR_FULL : SIDEBAR_COMPACT) + EDGE : 0;
    const right = desktop && beside && panelOpen ? SIDE_PANEL + EDGE : 0;
    return {
        desktop, compact, setCompact, foldMenu: () => setUnfolded(false), left, right, isGlobalMuted,
        toggleSound: () => setIsGlobalMuted(!isGlobalMuted),
        /** For what is placed by hand over the pages (a quoted post, a page's own back button). */
        vars: (desktop ? { '--stage-left': `${left}px`, '--stage-right': `${right}px` } : {}) as React.CSSProperties,
    };
}
