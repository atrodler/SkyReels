import { describe, it, expect } from 'vitest';
import { hasPlace, placeColumns, type ColumnId, type Slot } from '@/utils/columnSlots';

/** Opens and closes one after the other, as the app does: the ones without a place close. */
const go = (room: 1 | 2, ...steps: ColumnId[][]) => {
    let at: Slot[] = [], was: ColumnId[] = [];
    for (const open of steps) { at = placeColumns(at, was, open, room); was = open; }
    return at.map((c) => `${c.id}:${c.slot}`);
};

describe('columns at the right', () => {
    it('one at a time: the one just opened', () => {
        expect(go(1, ['settings'], ['settings', 'library'])).toEqual(['library:0']);
    });
    it('two: the second goes beside the page, the first stays', () => {
        expect(go(2, ['settings'], ['settings', 'library'])).toEqual(['settings:0', 'library:1']);
    });
    it('the comments are always beside the post', () => {
        expect(go(2, ['comments'], ['comments', 'notifications'])).toEqual(['comments:1', 'notifications:0']);
        expect(go(2, ['notifications'], ['notifications', 'comments'])).toEqual(['notifications:0', 'comments:1']);
    });
    it('a third takes the place of the oldest', () => {
        expect(go(2, ['settings'], ['settings', 'library'], ['settings', 'library', 'myfeeds'])).toEqual(['library:1', 'myfeeds:0']);
    });
    it('the one left goes to the far right; a narrower window keeps the last one', () => {
        expect(go(2, ['settings'], ['settings', 'library'], ['library'])).toEqual(['library:0']);
        const two = placeColumns(placeColumns([], [], ['settings'], 2), ['settings'], ['settings', 'library'], 2);
        expect(placeColumns(two, ['settings', 'library'], ['settings', 'library'], 1)).toEqual([{ id: 'library', slot: 0 }]);
    });
    const two: Slot[] = [{ id: 'messages', slot: 0 }, { id: 'profile', slot: 1 }];
    const was: ColumnId[] = ['messages', 'profile'];
    const third = (use: Parameters<typeof placeColumns>[4]) => placeColumns(two, was, [...was, 'discover'], 2, use).map((c) => `${c.id}:${c.slot}${c.over ? ':over' : ''}`);
    it('a third takes the place of the least recently used, never of a pinned one', () => {
        const lastUse = (id: ColumnId) => ({ messages: 2, profile: 1 })[id as string] ?? 0;
        expect(third({ lastUse })).toEqual(['messages:0', 'discover:1']);
        expect(third({ lastUse, pinned: new Set<ColumnId>(['profile']) })).toEqual(['profile:1', 'discover:0']);
        expect(third({ lastUse, isWriting: (id) => id === 'profile' })).toEqual(['profile:1', 'discover:0']);
    });
    it('with every place pinned it lies over the page, until one closes', () => {
        const pinned = new Set<ColumnId>(was);
        expect(hasPlace(two, 2, pinned)).toBe(false);
        expect(third({ pinned })).toEqual(['messages:0', 'profile:1', 'discover:0:over']);
        const over: Slot[] = [...two, { id: 'discover', slot: 0, over: true }];
        expect(placeColumns(over, [...was, 'discover'], ['profile', 'discover'], 2, { pinned })).toEqual([{ id: 'profile', slot: 1 }, { id: 'discover', slot: 0 }]);
    });
});
