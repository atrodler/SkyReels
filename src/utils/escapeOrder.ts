/**
 * Big screens: which of what is open Escape closes first (owner 2026-12-27; `useEscapeKey`). What is over the page, then
 * what the page itself went into (a post, someone's profile: the ones with a back button at the top left), and the
 * column beside it last — unless the column is the one being used: clicked, or written in.
 */
let usingColumn: HTMLElement | null = null;
/** The columns open now, oldest first. */
let openColumns: string[] = [];
/** When each column was last opened, clicked or written in: the one unused the longest is the first to give its place. */
const lastUse = new Map<string, number>();
let uses = 0;
export const markColumnUse = (id: string) => { lastUse.set(id, ++uses); };
export const lastColumnUse = (id: string) => lastUse.get(id) ?? 0;
/** Words written in it and not sent yet. */
export const isColumnWriting = (id: string) => [...document.querySelectorAll<HTMLTextAreaElement>(`[data-side-panel="${id}"] textarea`)].some((t) => !!t.value.trim());
let somethingBefore: () => boolean = () => false;

const onUse = (e: Event) => {
    usingColumn = (e.target as Element | null)?.closest?.<HTMLElement>('[data-side-panel]') ?? null;
    if (usingColumn?.dataset.sidePanel) markColumnUse(usingColumn.dataset.sidePanel);
};
export const watchColumnUse = () => {
    window.addEventListener('pointerdown', onUse, true);
    window.addEventListener('focusin', onUse, true);
    return () => {
        window.removeEventListener('pointerdown', onUse, true);
        window.removeEventListener('focusin', onUse, true);
    };
};
export const isColumnInUse = () => !!usingColumn?.isConnected;
export const setOpenColumns = (ids: string[]) => { openColumns = ids; };
/** With two columns: whether the other one closes first (the one being used, else the last opened). */
const otherFirst = (id: string) => {
    const used = isColumnInUse() ? usingColumn?.dataset.sidePanel : undefined;
    const first = used && openColumns.includes(used) ? used : openColumns.at(-1);
    return openColumns.length > 1 && openColumns.includes(id) && first !== id;
};
/** A shortcut moved the page: the page is the one being used again. */
export const backToPage = () => { usingColumn = null; };
/** Told by `useEscapeKey`: something else closes before the column. */
export const setSomethingBefore = (f: () => boolean) => { somethingBefore = f; };
/** Whether something else closes before this column. */
export const columnWaits = (id: string) => somethingBefore() || otherFirst(id);
