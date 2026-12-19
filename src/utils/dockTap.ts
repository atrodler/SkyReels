/**
 * Tapping the dock icon of the page already on screen, once nothing is open
 * on top of it (owner, 2026-12-06), one step per tap:
 *   scrolled down → back to the top → refresh this tab → the page's first tab
 *   → (scrolled down → top) → refresh it → refresh again...
 */
export interface DockLevels {
    /** Which tab of the page is on screen (Home has only one). */
    tab: () => string;
    isAtTop: () => boolean;
    scrollToTop: () => void;
    /** Refreshes the tab on screen, with the pull-to-refresh look. */
    refresh: () => void;
    /** Goes to the page's first tab; false when it is already there. */
    goFirstTab: () => boolean;
}

/** Remembers the last dock refresh ("page:tab"), so the next tap moves on. */
export const createDockTap = () => {
    let refreshed: string | null = null;
    return {
        step: (page: number, levels: DockLevels) => {
            const key = `${page}:${levels.tab()}`;
            if (!levels.isAtTop()) { levels.scrollToTop(); refreshed = null; return; }
            if (refreshed === key && levels.goFirstTab()) { refreshed = null; return; }
            levels.refresh();
            refreshed = key;
        },
        /** Anything else happened (another page): start again. */
        reset: () => { refreshed = null; },
    };
};
