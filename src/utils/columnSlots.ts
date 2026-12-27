/**
 * Big screens: the columns open at the right, oldest first, and where each one is: slot 0 at the far right, slot 1 beside the
 * page. One at a time; two from `useTwoColumns` on (owner 2026-12-27, idea 8).
 */
export type ColumnId = 'comments' | 'notifications' | 'library' | 'settings' | 'myfeeds' | 'composer';
export interface Slot { id: ColumnId; slot: 0 | 1 }

/** After some opened or closed (or the window changed): the ones not in the answer have to close. */
export const placeColumns = (before: Slot[], wasOpen: ColumnId[], open: ColumnId[], room: 1 | 2): Slot[] => {
    let now = before.filter((c) => open.includes(c.id));
    for (const id of open) {
        if (wasOpen.includes(id)) continue;
        // A third one takes the place of the oldest: the other stays where it is.
        const slot = now.length >= room ? now.shift()!.slot : now.some((c) => c.slot === 0) ? 1 : 0;
        now.push({ id, slot });
    }
    now = now.slice(-room);
    if (now.length === 1) return [{ ...now[0], slot: 0 }];
    // The comments are always the ones beside the post.
    if (now.some((c) => c.id === 'comments' && c.slot === 0)) return now.map((c) => ({ ...c, slot: c.slot ? 0 : 1 }));
    return now;
};
