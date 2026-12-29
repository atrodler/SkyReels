import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { isDesktop } from '../utils/desktop';

/** This close to the end (px) counts as the end. */
const NEAR_END = 600;
/** Pages in a row that may add nothing (all of it filtered out) before it waits for the user to scroll. */
const EMPTY_PAGES = 5;

/**
 * Big screens: a list asks for its next page as soon as there is empty room under it (owner 2026-12-27). There a whole
 * page of a grid can fit without filling the window, and then there is nothing to scroll, which is what loads more.
 * Looks again when the list grows, or changes size (a panel opened, the window resized).
 *
 * `next`: what would be asked for, different each time (the search, its cursor…); none = there is no more, or it is
 * loading. Each is asked for once by itself: one that failed waits for a scroll, it is never repeated in a loop.
 */
export function useFillPage(ref: RefObject<HTMLElement | null>, { next, count, load }: { next: string | undefined; count: number; load: () => void }) {
    const now = useRef({ next, count, load });
    now.current = { next, count, load };
    const asked = useRef('');
    const empty = useRef({ count: -1, pages: 0 });
    const look = useCallback(() => {
        const el = ref.current;
        const { next: key, count: shown, load: ask } = now.current;
        if (!el || !key || !el.clientHeight || !isDesktop() || el.scrollHeight - el.scrollTop - el.clientHeight > NEAR_END) return;
        if (asked.current === key) return;
        empty.current = empty.current.count === shown ? { count: shown, pages: empty.current.pages + 1 } : { count: shown, pages: 0 };
        if (empty.current.pages > EMPTY_PAGES) return;
        asked.current = key;
        ask();
    }, [ref]);
    useEffect(look, [look, next, count]);
    const on = !!next;
    useEffect(() => {
        const el = ref.current;
        if (!on || !el) return;
        const observer = new ResizeObserver(look);
        observer.observe(el);
        return () => observer.disconnect();
    }, [ref, on, look]);
}
