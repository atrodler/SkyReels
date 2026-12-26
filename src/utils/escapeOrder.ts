/**
 * Big screens: which of what is open Escape closes first (owner 2026-12-27; `useEscapeKey`). What is over the page, then
 * what the page itself went into (a post, someone's profile: the ones with a back button at the top left), and the
 * column beside it last — unless the column is the one being used: clicked, or written in.
 */
let usingColumn: Element | null = null;
let somethingBefore: () => boolean = () => false;

const onUse = (e: Event) => { usingColumn = (e.target as Element | null)?.closest?.('[data-side-panel]') ?? null; };
export const watchColumnUse = () => {
    window.addEventListener('pointerdown', onUse, true);
    window.addEventListener('focusin', onUse, true);
    return () => {
        window.removeEventListener('pointerdown', onUse, true);
        window.removeEventListener('focusin', onUse, true);
    };
};
export const isColumnInUse = () => !!usingColumn?.isConnected;
/** A shortcut moved the page: the page is the one being used again. */
export const backToPage = () => { usingColumn = null; };
/** Told by `useEscapeKey`: something else closes before the column. */
export const setSomethingBefore = (f: () => boolean) => { somethingBefore = f; };
/** For a column that has steps of its own (the Library's lists). */
export const columnWaits = () => somethingBefore();
