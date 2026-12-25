import { useEffect, useRef, useState, type RefObject } from 'react';
import { usePlayback, useStoreSetters, useUIState } from '../store/useAppStore';
import { getPostOnScreen, useDesktop, usePanelBeside, usePostOnScreen, useRoomy } from '../utils/desktop';
import { EDGE, PAGE_MIN, readCompact, readWidth, saveCompact, saveWidth, SIDEBAR_COMPACT, SIDEBAR_FULL, SIDE_PANEL, SIDE_PANEL_MIN } from '../components/desktop/layout';

/** The open comments change to the next post's once it has stayed a moment. */
const FOLLOW_MS = 300;

/**
 * Big screens (docs/specs/desktop.md): the frame around the pages, in columns. The menu on the left (two widths), the
 * page, and on the right the comments, the notifications or the Library while they are open: the page always fills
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
    const { isCommentDrawerOpen, isNotificationsOpen, isLibraryDrawerOpen, selectedPost } = useUIState();
    const { setCommentDrawerOpen, setIsNotificationsOpen, setIsLibraryDrawerOpen, setSelectedPost, setCommentFocus, setIsGlobalMuted } = useStoreSetters();
    const { isGlobalMuted, isFocusLocked } = usePlayback();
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

    // One column on the right at a time: the one just opened.
    useEffect(() => { if (desktop && isCommentDrawerOpen) { setIsNotificationsOpen(false); setIsLibraryDrawerOpen(false); } }, [desktop, isCommentDrawerOpen, setIsNotificationsOpen, setIsLibraryDrawerOpen]);
    useEffect(() => { if (desktop && isNotificationsOpen) { setCommentDrawerOpen(false); setIsLibraryDrawerOpen(false); } }, [desktop, isNotificationsOpen, setCommentDrawerOpen, setIsLibraryDrawerOpen]);
    useEffect(() => { if (desktop && isLibraryDrawerOpen) { setCommentDrawerOpen(false); setIsNotificationsOpen(false); } }, [desktop, isLibraryDrawerOpen, setCommentDrawerOpen, setIsNotificationsOpen]);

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

    const panelOpen = desktop && (isCommentDrawerOpen || isNotificationsOpen || isLibraryDrawerOpen);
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
        desktop, full, compact, setCompact, foldMenu: () => setUnfolded(false), isGlobalMuted, contentRef, panel,
        contentStyle: (desktop ? { marginLeft: left, marginRight: right } : undefined) as React.CSSProperties | undefined,
        toggleSound: () => setIsGlobalMuted(!isGlobalMuted),
        /** For what is placed by hand over the pages (a quoted post, a page's own back button) and the right column. */
        vars: (desktop ? { '--stage-left': `${left}px`, '--stage-right': right, '--panel-w': panelWidth } : {}) as React.CSSProperties,
    };
}
