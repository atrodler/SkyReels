import { describe, expect, it } from 'vitest';
import { dotsThatFit, dotWindow } from '../../src/utils/dotWindow';

describe('dotWindow', () => {
    it('all the dots when they fit; else as many as there is room for, shared between a thread and its photos', () => {
        expect(dotsThatFit(130, 0, 10)).toEqual([0, 10]);
        expect(dotsThatFit(130, 40, 0)).toEqual([10, 0]);
        expect(dotsThatFit(105, 3, 4)).toEqual([3, 4]);
        expect(dotsThatFit(105, 30, 10)).toEqual([4, 3]);
        // The short one keeps all its dots.
        expect(dotsThatFit(105, 30, 2)).toEqual([5, 2]);
        expect(dotsThatFit(105, 2, 10)).toEqual([2, 5]);
        expect(dotsThatFit(0, 30, 10)).toEqual([1, 1]);
    });
    it('goes along with the post on screen and says where there are more', () => {
        expect(dotWindow(20, 0, 7)).toEqual({ start: 0, end: 7, before: false, after: true });
        expect(dotWindow(20, 10, 7)).toEqual({ start: 7, end: 14, before: true, after: true });
        expect(dotWindow(20, 19, 7)).toEqual({ start: 13, end: 20, before: true, after: false });
        expect(dotWindow(3, 1, 3)).toEqual({ start: 0, end: 3, before: false, after: false });
    });
});
