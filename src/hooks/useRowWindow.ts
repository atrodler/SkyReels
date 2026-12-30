import { useEffect, useState } from 'react';

/** Rows kept ready above and below the screen, and how many the list moves on by. */
const AROUND = 16, STEP = 8;

/**
 * A long list whose rows all have the same height: only the rows near the screen exist, the others are one empty space of
 * their exact height, so the scroll bar and the place stay the same (owner 2026-12-30: thousands of followers were thousands
 * of rows, each with its picture). Draw `items.slice(from, to)` between a `before` and an `after` px high space, and call
 * `onScroll` with the list's `scrollTop`.
 */
export function useRowWindow(count: number, rowHeight: number) {
    const [first, setFirst] = useState(0);
    // An emptied list (another one loading, a search with no one) starts at its top again.
    useEffect(() => { if (!count) setFirst(0); }, [count]);
    const size = Math.ceil(window.innerHeight / rowHeight) + 2 * AROUND + STEP;
    const from = Math.min(first, Math.max(0, count - size));
    const to = Math.min(count, from + size);
    return {
        from, to,
        before: from * rowHeight,
        after: (count - to) * rowHeight,
        onScroll: (top: number) => setFirst(Math.max(0, Math.floor((top / rowHeight - AROUND) / STEP) * STEP)),
    };
}
