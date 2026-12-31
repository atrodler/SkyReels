import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { usePlayback, useStoreSetters, useUIState } from '../store/useAppStore';
import { getPostOnScreen, useDesktop, usePanelBeside, usePostOnScreen, useRoomy, useRoomyWithTwo, useTwoAlways, useTwoColumns } from '../utils/desktop';
import { useSideModes, type SidePage } from '../utils/sideMode';
import { hasPlace, placeColumns, type ColumnId, type Slot } from '../utils/columnSlots';
import { isColumnWriting, lastColumnUse, markColumnUse, setOpenColumns } from '../utils/escapeOrder';
import { EDGE, PAGE_MIN, readCompact, readWidth, saveCompact, saveWidth, SIDEBAR_COMPACT, SIDEBAR_FULL, SIDE_PANEL, SIDE_PANEL_MIN } from '../components/desktop/layout';

/** The open comments change to the next post's once it has stayed a moment. */
const FOLLOW_MS = 300;
const SIDE_PAGES: SidePage[] = ['profile', 'messages', 'discover'];

/**
 * Big screens (docs/specs/desktop.md): the frame around the pages, in columns. The menu on the left (two widths), the
 * page, and on the right the comments, the notifications or a drawer in side mode (utils/sideMode.ts) while they are open: the page always fills
 * what is left, sliding to its new width (`.desk-col`, src/index.css). On a wide screen there can be two. Their edges can be dragged.
 * A page can be one of them too (hooks/usePageColumns.ts), and any of them can be pinned.
 */
export function useDesktopFrame({ pagerRef, page }: { pagerRef: RefObject<HTMLDivElement | null>; page: number }) {
    const desktop = useDesktop();
    const isWide = useRoomy();
    const fitsTwo = useRoomyWithTwo();
    const beside = usePanelBeside();
    const [chosen, setChosen] = useState(readCompact);
    const [unfolded, setUnfolded] = useState(false);
    const { isCommentDrawerOpen, isNotificationsOpen, isLibraryDrawerOpen, isSettingsOpen, isManageFeedsOpen, isCreateModalOpen, selectedPost } = useUIState();
    const { setCommentDrawerOpen, setIsNotificationsOpen, setIsLibraryDrawerOpen, setIsSettingsOpen, setIsManageFeedsOpen, setCreateModalOpen, setSelectedPost, setCommentFocus, setIsGlobalMuted, setIsPaused, setIsFocusLocked, setIsFullScreenHeld } = useStoreSetters();
    const { isGlobalMuted, isFocusLocked, isUserPaused } = usePlayback();
    /** Full screen: the pages take the whole window; the menu and the right column wait hidden (`[data-full]`, src/index.css). */
    const full = desktop && isFocusLocked;

    // The pages stay in place when their width changes (the window, a panel on the right).
    const pageRef = useRef(page);
    pageRef.current = page;
    const [pager, setPager] = useState<HTMLDivElement | null>(null);
    // The pages aren't there while the session is read.
    // Only a new one: told the same again after every drawing, React sometimes never stopped drawing (2026-12-31).
    useEffect(() => { if (pagerRef.current !== pager) setPager(pagerRef.current); });
    useEffect(() => {
        if (!pager) return;
        let width = pager.clientWidth;
        const observer = new ResizeObserver(() => {
            if (pager.clientWidth === width) return;
            width = pager.clientWidth;
            pager.scrollLeft = pageRef.current * width;
        });
        observer.observe(pager);
        return () => observer.disconnect();
    }, [pager]);

    // The columns on the right: the one just opened (or just moved there), on a wide screen two (utils/columnSlots.ts says which).
    // The composer keeps what was written.
    const side = useSideModes();
    /** The pages that are a column: only where there is room beside the page (narrower, they are pages again meanwhile). */
    const [sidePages, setSidePages] = useState<readonly SidePage[]>([]);
    const setSidePage = (id: SidePage, isOpen: boolean) => setSidePages((now) => (now.includes(id) === isOpen ? now : isOpen ? [...now, id] : now.filter((p) => p !== id)));
    const [pinned, setPinned] = useState<ReadonlySet<ColumnId>>(new Set());
    const columns: [id: ColumnId, open: boolean, close: (open: boolean) => void][] = [
        ['comments', isCommentDrawerOpen, setCommentDrawerOpen], ['notifications', isNotificationsOpen, setIsNotificationsOpen],
        ['library', isLibraryDrawerOpen && side.library, setIsLibraryDrawerOpen], ['settings', isSettingsOpen && side.settings, setIsSettingsOpen],
        ['myfeeds', isManageFeedsOpen && side.myfeeds, setIsManageFeedsOpen], ['composer', isCreateModalOpen && side.composer, setCreateModalOpen],
        ...SIDE_PAGES.map((id): [ColumnId, boolean, (open: boolean) => void] => [id, beside && sidePages.includes(id), (v) => setSidePage(id, v)]),
    ];
    const open = columns.filter(([, isOpen]) => desktop && isOpen).map(([id]) => id);
    const openNow = open.join();
    // The page and one column on a small screen; one more only when a column was pinned there (owner 2026-12-29).
    const fitsSecond = useTwoColumns(), twoAlways = useTwoAlways();
    const room = twoAlways || (fitsSecond && open.some((id) => pinned.has(id))) ? 2 : 1;
    /** How many the window alone allows: only its changes put one away for a while. */
    const windowRoom = twoAlways ? 2 : fitsSecond ? 1.5 : 1;
    // Worked out while drawing, so a column never shows first in another place.
    const [places, setPlaces] = useState<{ openNow: string; open: ColumnId[]; room: 1 | 2; slots: Slot[] }>({ openNow: '', open: [], room, slots: [] });
    let { slots } = places;
    if (places.openNow !== openNow || places.room !== room) {
        slots = placeColumns(slots, places.open, open, room, { pinned, lastUse: lastColumnUse, isWriting: isColumnWriting });
        setPlaces({ openNow, open, room, slots });
    }
    const openBefore = useRef(open);
    const roomBefore = useRef(windowRoom);
    /** Put away because the window got narrower: it comes back with the room. */
    const parked = useRef<ColumnId | null>(null);
    useEffect(() => {
        const opened = open.filter((id) => !openBefore.current.includes(id));
        openBefore.current = open;
        opened.forEach(markColumnUse);
        const gone = columns.filter(([id, isOpen]) => isOpen && open.includes(id) && !slots.some((c) => c.id === id));
        gone.forEach(([, , setOpen]) => setOpen(false));
        if (windowRoom < roomBefore.current) parked.current = gone[0]?.[0] ?? parked.current;
        else if (windowRoom > roomBefore.current && parked.current) {
            if (slots.length < room) { columns.find(([id]) => id === parked.current)?.[2](true); parked.current = null; }
        }
        roomBefore.current = windowRoom;
        // A pin lasts as long as its column.
        if ([...pinned].some((id) => !open.includes(id))) setPinned(new Set([...pinned].filter((id) => open.includes(id))));
        if (!opened.length) return;
        // Asked for from full screen (Comments, Quote…): there it would open hidden.
        if (full) { setIsFocusLocked(false); setIsFullScreenHeld(false); }
        // Opened from a menu, or as a drawer until now, it had paused the post: beside it, it goes on.
        if (opened.some((id) => id !== 'comments' && id !== 'notifications') && !isUserPaused) setIsPaused(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openNow, room, windowRoom]);
    const own = slots.filter((c) => !c.over);
    const two = own.length === 2;
    // Where there is little room (a tablet held upright, two columns on a notebook) the menu keeps to its icons; with names
    // it opens over the page and folds again once something is chosen (`foldMenu`).
    const roomy = isWide && (!two || fitsTwo);
    const compact = roomy ? chosen : !unfolded;
    const setCompact = (v: boolean) => { if (roomy) { setChosen(v); saveCompact(v); } else setUnfolded(!v); };
    setOpenColumns(slots.map((c) => c.id));
    /** The one that lies over the page, with every place pinned (src/index.css). */
    const over = slots.find((c) => c.over)?.id;
    useLayoutEffect(() => {
        const el = over && document.querySelector(`[data-side-panel="${over}"]`);
        if (!el) return;
        el.setAttribute('data-over-page', '');
        return () => el.removeAttribute('data-over-page');
    });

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

    const [widths, setWidths] = useState(() => [readWidth('panel', SIDE_PANEL), readWidth('panel2', SIDE_PANEL)]);
    const left = full ? 0 : desktop ? EDGE + (roomy && !compact ? SIDEBAR_FULL : SIDEBAR_COMPACT) + EDGE : 0;
    /** What the columns on the right can't take: the menu and a readable page (a narrow screen: they open over the page). */
    const kept = beside ? left + PAGE_MIN + EDGE : left + EDGE;
    const fit = (px: number, taken: string) => `max(${SIDE_PANEL_MIN}px, min(${px}px, calc(100vw - ${kept}px - ${taken})))`;
    const w0 = fit(widths[0], two ? `${SIDE_PANEL_MIN + EDGE}px` : '0px');
    const w1 = fit(widths[1], `${EDGE}px - ${w0}`);
    const right = own.length && beside && !full ? (two ? `calc(${w0} + ${w1} + ${2 * EDGE}px)` : `calc(${w0} + ${EDGE}px)`) : '0px';
    const contentRef = useRef<HTMLDivElement>(null);
    const parts = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
    const panelOf = (slot: 0 | 1) => own.filter((c) => c.slot === slot).flatMap((c) => parts(`[data-side-panel="${c.id}"]`));
    const widthOf = (slot: 0 | 1) => panelOf(slot)[0]?.offsetWidth ?? widths[slot];
    /** The edge of each column, to drag: written straight to what moves, nothing is drawn again until it is released. */
    const panels = full ? [] : own.map(({ id, slot }) => {
        const other = () => (two ? widthOf(slot ? 0 : 1) + EDGE : 0);
        const moves = (px: number | null) => {
            const css = (n: number) => (px === null ? '' : `${n}px`);
            const first = slot === 0 ? px ?? 0 : other() - EDGE;
            const all = (px ?? 0) + EDGE + other();
            for (const el of panelOf(slot)) el.style.width = css(px ?? 0);
            if (slot === 0) for (const el of panelOf(1)) el.style.marginRight = css(first + EDGE);
            const handles = parts('[data-column-handle].absolute');
            for (const el of handles) {
                const its = Number(el.dataset.slot);
                if (its >= slot) el.style.right = px === null ? handleRight(its as 0 | 1) : `${its ? all : first + EDGE}px`;
            }
            if (!beside) return;
            if (px !== null && contentRef.current) contentRef.current.style.marginRight = `${all}px`;
            for (const el of parts('[data-stage-box]')) el.style.right = css(all);
        };
        return {
            slot,
            pin: beside ? { on: pinned.has(id), toggle: () => setPinned((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next; }) } : undefined,
            right: handleRight(slot),
            width: () => widthOf(slot),
            max: () => window.innerWidth - kept - other(),
            onDrag: moves as (px: number) => void,
            onDone: (px: number) => {
                // From here on they follow the saved width again.
                moves(null);
                setWidths((w) => w.map((v, i) => (i === slot ? px : v)));
                saveWidth(slot ? 'panel2' : 'panel', px);
            },
        };
    });
    function handleRight(slot: 0 | 1) { return slot ? `calc(${w0} + ${w1} + ${2 * EDGE}px)` : `calc(${w0} + ${EDGE}px)`; }
    /** The column beside the page when there are two: its width, and how far it is from the far right (src/index.css). */
    const second = own.find((c) => c.slot === 1)?.id;
    return {
        desktop, full, side, compact, isMenuOver: !roomy && !compact, setCompact, foldMenu: () => setUnfolded(false), isGlobalMuted, contentRef, panels,
        contentStyle: (desktop ? { marginLeft: left, marginRight: right } : undefined) as React.CSSProperties | undefined,
        toggleSound: () => setIsGlobalMuted(!isGlobalMuted),
        /** There is room for a page beside the page. */
        beside: desktop && beside,
        isPageColumn: (id: SidePage) => slots.some((c) => c.id === id),
        setPageColumn: setSidePage,
        /** Not every place is pinned. */
        hasPlace: hasPlace(slots, room, pinned),
        /** For what is placed by hand over the pages (a quoted post, a page's own back button) and the right columns. */
        vars: (desktop ? { '--stage-left': `${left}px`, '--stage-right': right, '--panel-w': w0, ...(second ? { [`--w-${second}`]: w1, [`--shift-${second}`]: `calc(${w0} + ${EDGE}px)` } : {}),
            ...(over && own.length ? { [`--w-${over}`]: `min(${SIDE_PANEL}px, calc(100vw - ${left + 2 * EDGE}px - ${right}))`, [`--shift-${over}`]: right } : {}) } : {}) as React.CSSProperties,
    };
}
