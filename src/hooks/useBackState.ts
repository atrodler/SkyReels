import { useContext, useEffect } from 'react';
import { PageColumn } from '../utils/desktop';
import { registerBackState, unregisterBackState, type BackStateOptions } from '../services/backNavigation';

/**
 * Makes a piece of UI state part of the back history. Anything that opens,
 * closes or switches views should use it, or back will skip over it.
 * `id` must be unique among the mounted components.
 */
export const useBackState = <T>(id: string, given: BackStateOptions<T>, onPage = false) => {
    // In a page that is a column (big screens) it is in sight on every page; not what it opens on the page itself (`onPage`).
    const column = useContext(PageColumn);
    const options = column && !onPage ? { ...given, tab: undefined } : given;
    // Every render, so `value` and `restore` are never stale. It is cheap: only
    // a new key makes the history module compare steps.
    useEffect(() => { registerBackState(id, options); });
    useEffect(() => () => unregisterBackState(id), [id]);
};

/** Shortcut for something that is simply open or closed. */
export const useBackOverlay = (
    id: string,
    isOpen: boolean,
    setOpen: (open: boolean) => void,
    extra: { tab?: number; transient?: boolean } = {},
) => useBackState<boolean>(id, {
    kind: 'overlay',
    key: isOpen ? 'open' : '',
    value: isOpen,
    restore: (open) => setOpen(!!open),
    ...extra,
});
