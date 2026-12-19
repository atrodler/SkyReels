import { describe, expect, it } from 'vitest';
import { SWIPE_CLOSE_PX, swipeShouldClose } from '../../src/utils/swipeClose';

describe('swipeShouldClose', () => {
    const slow = [{ x: 0, t: 0 }, { x: 40, t: 400 }]; // 0.1 px/ms
    const quick = [{ x: 0, t: 0 }, { x: 30, t: 50 }]; // 0.6 px/ms
    it('closes past the distance, however slow', () => {
        expect(swipeShouldClose(SWIPE_CLOSE_PX, slow)).toBe(true);
        expect(swipeShouldClose(59, slow)).toBe(false);
    });
    it('closes with a quick flick past 20 px', () => {
        expect(swipeShouldClose(30, quick)).toBe(true);
        expect(swipeShouldClose(15, quick)).toBe(false);
    });
    it('needs at least two moves forward in time', () => {
        expect(swipeShouldClose(30, [{ x: 30, t: 10 }])).toBe(false);
        expect(swipeShouldClose(30, [{ x: 0, t: 10 }, { x: 30, t: 10 }])).toBe(false);
    });
});
