/**
 * Big screens: the columns open at the right, in the order they were opened, and where each one is: slot 0 at the far right,
 * slot 1 beside the page. One at a time; two on a big screen, or beside a pinned one (`room` in useDesktopFrame; the page shrinks for them). When there is no place left
 * the least recently used one goes, never a pinned one, and one with unsent words the last (option B).
 */
export type ColumnId = 'comments' | 'notifications' | 'library' | 'settings' | 'myfeeds' | 'composer' | 'profile' | 'messages' | 'discover';
/** `over`: every place is pinned, so it lies over the page, beside the columns, without taking room. */
export interface Slot { id: ColumnId; slot: 0 | 1; over?: true }
export interface ColumnUse {
    /** When each one was last used: bigger is later. */
    lastUse?: (id: ColumnId) => number;
    pinned?: ReadonlySet<ColumnId>;
    /** Whether it has words written and not sent. */
    isWriting?: (id: ColumnId) => boolean;
}

/** Whether another column can have a place: there is one free, or one that isn't pinned. */
export const hasPlace = (slots: Slot[], room: 1 | 2, pinned: ReadonlySet<ColumnId>) => {
    const own = slots.filter((c) => !c.over);
    return own.length < room || own.some((c) => !pinned.has(c.id));
};

/** After some opened or closed (or the window changed): the ones not in the answer have to close. */
export const placeColumns = (before: Slot[], wasOpen: ColumnId[], open: ColumnId[], room: 1 | 2, use: ColumnUse = {}): Slot[] => {
    const { lastUse = () => 0, pinned, isWriting = () => false } = use;
    const stay = before.filter((c) => open.includes(c.id));
    const now = stay.filter((c) => !c.over);
    let over = stay.find((c) => c.over);
    /** The first to go. */
    const first = (from: Slot[]): Slot | undefined => [...from].sort((a, b) => Number(isWriting(a.id)) - Number(isWriting(b.id)) || lastUse(a.id) - lastUse(b.id))[0];
    const free = () => now.filter((c) => !pinned?.has(c.id));
    const put = (id: ColumnId) => {
        if (now.length < room) { now.push({ id, slot: now.some((c) => c.slot === 0) ? 1 : 0 }); return true; }
        const goes = first(free());
        if (!goes) return false;
        // The new one takes its place: the other stays where it is.
        now.splice(now.indexOf(goes), 1);
        now.push({ id, slot: goes.slot });
        return true;
    };
    // A narrower window: one has to go, even with both pinned.
    while (now.length > room) now.splice(now.indexOf(first(free()) ?? first(now)!), 1);
    if (over && now.length < room) { put(over.id); over = undefined; }
    for (const id of open) if (!wasOpen.includes(id) && !put(id)) over = { id, slot: 0, over: true };

    let placed = now.length === 1 ? [{ ...now[0], slot: 0 as const }] : now;
    // The comments are always the ones beside the post.
    if (placed.some((c) => c.id === 'comments' && c.slot === 0) && placed.length === 2) placed = placed.map((c) => ({ ...c, slot: c.slot ? 0 : 1 }));
    return over ? [...placed, over] : placed;
};
