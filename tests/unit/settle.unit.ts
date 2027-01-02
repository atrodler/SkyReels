import { describe, expect, it, vi } from 'vitest';
import { settle } from '../../src/utils/settle';

const later = <T,>(value: T) => new Promise<T>((r) => setTimeout(() => r(value), 5));

describe('settle: a like, a repost or a follow', () => {
    it('sends one request at a time and the last thing asked wins', async () => {
        const add = vi.fn(() => later({ uri: 'mine' })), remove = vi.fn(() => later(undefined));
        const taps = [true, false, true, false].map((on) => settle('a', { on: false }, on, add, remove));
        expect(await Promise.all(taps)).toEqual(taps.map(() => ({ on: false, failed: false })));
        expect([add.mock.calls.length, remove.mock.calls.length]).toEqual([1, 1]);
        expect(remove).toHaveBeenCalledWith('mine');
    });
    it('refused, it answers how it was, and only the first one asked says it failed', async () => {
        const no = () => Promise.reject(new Error('no'));
        const first = settle('b', { on: false }, true, no, no), again = settle('b', { on: false }, true, no, no);
        expect(await first).toEqual({ on: false, failed: true });
        expect(await again).toEqual({ on: false, failed: false });
        expect(await settle('b', { on: true, uri: 'x' }, false, no, no)).toEqual({ on: true, uri: 'x', failed: true });
    });
    it('refused, but no longer wanted: nothing failed', async () => {
        const first = settle('c', { on: false }, true, async () => { await later(0); throw new Error('no'); }, async () => undefined);
        void settle('c', { on: false }, false, async () => undefined, async () => undefined);
        expect(await first).toEqual({ on: false, failed: false });
    });
});
