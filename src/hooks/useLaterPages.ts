import { startTransition, useEffect, useState } from 'react';

/** With no first post after this long (a slow connection, an empty feed), the pages don't wait any more. */
const AT_MOST_MS = 1500;

/**
 * Discover, Messages and Profile are made once the first post is on screen, one at a time and in the browser's free
 * moments: at start they took its time and their requests its connection (2026-12-28). Chosen before that, or in a column, all are made
 * at once (`now`). Returns how many of the three there are; it never goes down.
 */
export function useLaterPages(firstPost: boolean, now: boolean) {
    const [made, setMade] = useState(0);
    const [waited, setWaited] = useState(false);
    if (now && made < 3) setMade(3);
    useEffect(() => { const t = setTimeout(() => setWaited(true), AT_MOST_MS); return () => clearTimeout(t); }, []);
    const go = firstPost || waited;
    useEffect(() => {
        if (!go || made >= 3) return;
        const next = () => startTransition(() => setMade((n) => Math.min(3, n + 1)));
        // Not in every browser (Safari).
        const idle = (window as Partial<Pick<Window, 'requestIdleCallback' | 'cancelIdleCallback'>>);
        if (idle.requestIdleCallback) { const id = idle.requestIdleCallback(next, { timeout: 400 }); return () => idle.cancelIdleCallback?.(id); }
        const t = setTimeout(next, 100);
        return () => clearTimeout(t);
    }, [go, made]);
    return made;
}
