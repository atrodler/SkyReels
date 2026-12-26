import { useEffect, useRef, useState, type RefObject } from 'react';
import { usePlayback, useStoreSetters, useUIState } from '../store/useAppStore';
import { getPostOnScreen, useDesktop, usePanelBeside, usePostOnScreen, useRoomy } from '../utils/desktop';
import { useSideModes } from '../utils/sideMode';
import { EDGE, PAGE_MIN, readCompact, readWidth, saveCompact, saveWidth, SIDEBAR_COMPACT, SIDEBAR_FULL, SIDE_PANEL, SIDE_PANEL_MIN } from '../components/desktop/layout';

/** The open comments change to the next post's once it has stayed a moment. */
const FOLLOW_MS = 300;

/**
 * Big screens (docs/specs/desktop.md): the frame around the pages, in columns. The menu on the left (two widths), the
 * page, and on the right the comments, the notifications or a drawer in side mode (utils/sideMode.ts) while they are open: the page always fills
 * what is left, sliding to its new width (`.desk-col`, src/index.css). The right column's edge can be dragged.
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
    const { isCommentDrawerOpen, isNotificationsOpen, isLibraryDrawerOpen, isSettingsOpen, isManageFeedsOpen, isCreateModalOpen, selectedPost } = useUIState();
    const { setCommentDrawerOpen, setIsNotificationsOpen, setIsLibraryDrawerOpen, setIsSettingsOpen, setIsManageFeedsOpen, setCreateModalOpen, setSelectedPost, setCommentFocus, setIsGlobalMuted, setIsPaused, setIsFocusLocked, setIsFullScreenHeld } = useStoreSetters();
    const { isGlobalMuted, isFocusLocked, isUserPaused } = usePlayback();
    /** Full screen: the pages take the whole window; the menu and the right column wait hidden (`[data-full]`, src/index.css). */
    const full = desktop && isFocusLocked;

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

    // One column on the right at a time: the one just opened (or just moved there). The composer keeps what was written.
    const side = useSideModes();
    const columns: [open: boolean, close: (open: boolean) => void][] = [
        [isCommentDrawerOpen, setCommentDrawerOpen], [isNotificationsOpen, setIsNotificationsOpen],
        [isLibraryDrawerOpen && side.library, setIsLibraryDrawerOpen], [isSettingsOpen && side.settings, setIsSettingsOpen],
        [isManageFeedsOpen && side.myfeeds, setIsManageFeedsOpen], [isCreateModalOpen && side.composer, setCreateModalOpen],
    ];
    const openNow = columns.map(([open]) => (desktop && open ? '1' : '0')).join('');
    const openBefore = useRef(openNow);
    useEffect(() => {
        const last = openBefore.current;
        openBefore.current = openNow;
        const opened = [...openNow].findIndex((v, i) => v === '1' && last[i] !== '1');
        if (opened < 0) return;
        // Asked for from full screen (Comments, Quote…): there it would open hidden.
        if (full) { setIsFocusLocked(false); setIsFullScreenHeld(false); }
        columns.forEach(([open, close], i) => { if (open && i !== opened) close(false); });
        // Opened from a menu, or as a drawer until now, it had paused the post: beside it, it goes on.
        if (opened > 1 && !isUserPaused) setIsPaused(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openNow]);

    // The open comments are always the ones of the post on screen. With none they stay as they are beside the page (owner
    // 2026-12-27: only another column closes one); over the page they close.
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
            if (!now) { if (!beside) setCommentDrawerOpen(false); return; }
            if (now.uri === shownUri.current) return;
            setCommentFocus(null);
            setSelectedPost(now);
        }, FOLLOW_MS);
        return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [desktop, uri]);

    const panelOpen = openNow.includes('1');
    const [panelPx, setPanelPx] = useState(() => readWidth('panel', SIDE_PANEL));
    const left = full ? 0 : desktop ? EDGE + (roomy && !compact ? SIDEBAR_FULL : SIDEBAR_COMPACT) + EDGE : 0;
    /** What the column on the right can't take: the menu and a readable page (a narrow screen: it opens over the page). */
    const kept = beside ? left + PAGE_MIN + EDGE : left + EDGE;
    const panelWidth = `max(${SIDE_PANEL_MIN}px, min(${panelPx}px, calc(100vw - ${kept}px)))`;
    const right = panelOpen && beside && !full ? `calc(${panelWidth} + ${EDGE}px)` : '0px';
    const contentRef = useRef<HTMLDivElement>(null);
    const parts = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
    const panel = panelOpen && !full ? {
        width: () => parts('[data-side-panel]').find((el) => el.getBoundingClientRect().right <= window.innerWidth)?.offsetWidth ?? panelPx,
        max: () => window.innerWidth - kept,
        onDrag: (px: number) => {
            for (const el of parts('[data-side-panel]')) el.style.width = `${px}px`;
            for (const el of parts('[data-column-handle].absolute')) el.style.right = `${px + EDGE}px`;
            if (!beside) return;
            if (contentRef.current) contentRef.current.style.marginRight = `${px + EDGE}px`;
            for (const el of parts('[data-stage-box]')) el.style.right = `${px + EDGE}px`;
        },
        onDone: (px: number) => {
            // From here on they follow the saved width again.
            for (const el of parts('[data-side-panel]')) el.style.width = '';
            for (const el of parts('[data-column-handle].absolute')) el.style.right = `calc(var(--panel-w) + ${EDGE}px)`;
            for (const el of parts('[data-stage-box]')) el.style.right = '';
            setPanelPx(px);
            saveWidth('panel', px);
        },
    } : null;
    return {
        desktop, full, side, compact, setCompact, foldMenu: () => setUnfolded(false), isGlobalMuted, contentRef, panel,
        contentStyle: (desktop ? { marginLeft: left, marginRight: right } : undefined) as React.CSSProperties | undefined,
        toggleSound: () => setIsGlobalMuted(!isGlobalMuted),
        /** For what is placed by hand over the pages (a quoted post, a page's own back button) and the right column. */
        vars: (desktop ? { '--stage-left': `${left}px`, '--stage-right': right, '--panel-w': panelWidth } : {}) as React.CSSProperties,
    };
}
