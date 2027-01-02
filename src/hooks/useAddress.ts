import { useEffect, useRef } from 'react';
import { onAddressTyped, setAddress, wasOnHome } from '../services/backNavigation';
import { onAddressPart, postAddress, postShowing, readAddress, type Place } from '../utils/address';
import { readResumeState } from '../utils/resumeState';

/** What the page was opened with, before the app changes anything. A reload on Home goes back to its feed and its post by
 *  itself (utils/resumeState.ts): its address is only for opening it somewhere else. */
const first = wasOnHome() && readResumeState() ? null : readAddress(location.href);

/** Swiping fast leaves the posts passed by out of the address, and of the browser's history. */
const POST_WAIT_MS = 400;

export interface Showing {
    /** A drawer over the page; '' for none. */
    over: string;
    /** The columns beside the page (big screens). */
    beside: string[];
    page: string;
    /** The post on screen has its own address. */
    hasPost: boolean;
    isHome: boolean;
}

/** The address bar follows what is on screen (owner 2026-12-27 on big screens, 2027-01-02 everywhere), and an address opened
 *  with the app, or written in the bar, opens what it says. `read` is asked each time App draws and each time a part moves. */
export function useAddress({ ready, read, onOpen }: { ready: boolean; read: () => Showing; onOpen: (place: Place) => Promise<void> }) {
    const now = useRef({ ready, read, onOpen });
    now.current = { ready, read, onOpen };
    const isOpening = useRef(false);
    const before = useRef<{ page: string; beside: string[]; column: string }>({ page: '', beside: [], column: '' });
    const follow = useRef(() => {
        if (!now.current.ready || isOpening.current) return;
        const { over, beside, page, hasPost, isHome } = now.current.read();
        const post = hasPost ? postShowing() : undefined;
        const main = post ? postAddress(post) : page;
        // Beside the page: a column counts from when it opens (or changes) until something moves on the page.
        const was = before.current;
        const opened = beside.find((path) => !was.beside.includes(path));
        const column = opened ?? (beside.includes(was.column) && main === was.page ? was.column : '');
        before.current = { page: main, beside, column };
        setAddress(over || column || main, isHome && !over && !column, post && !over && !column ? POST_WAIT_MS : 0);
    }).current;

    const used = useRef(false);
    useEffect(() => {
        if (!ready) return;
        const open = (place: Place) => {
            isOpening.current = true;
            void now.current.onOpen(place).finally(() => { isOpening.current = false; follow(); });
        };
        if (first && !used.current) { used.current = true; open(first); }
        onAddressTyped((hash) => { const place = readAddress(hash); if (place) open(place); });
        return onAddressPart(follow);
    }, [ready, follow]);
    useEffect(follow);
}
