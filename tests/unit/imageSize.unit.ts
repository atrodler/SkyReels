import { afterEach, describe, expect, it, vi } from 'vitest';
import { feedImageSrc } from '../../src/utils/imageSize';

const screen = (innerWidth: number, innerHeight: number, devicePixelRatio: number) => vi.stubGlobal('window', { innerWidth, innerHeight, devicePixelRatio, matchMedia: () => ({ matches: innerWidth >= 768 }) });
afterEach(() => vi.unstubAllGlobals());

describe('feedImageSrc: the thumbnail only when it looks the same', () => {
    it('a phone (3 device pixels per CSS pixel) gets the original', () => {
        screen(390, 844, 3);
        expect(feedImageSrc('full', 'thumb', 0.8, 'cover')).toBe('full');
    });
    it('a big screen (1 device pixel) gets the thumbnail while it has enough pixels', () => {
        screen(1280, 800, 1);
        expect(feedImageSrc('full', 'thumb', 0.8, 'contain')).toBe('thumb');
    });
    it('a big screen shows a wide photo bigger than the thumbnail: the original', () => {
        screen(1920, 1080, 1);
        expect(feedImageSrc('full', 'thumb', 1.5, 'contain')).toBe('full');
    });
    it('a wide photo filling a tall screen needs the original', () => {
        screen(1280, 800, 1);
        expect(feedImageSrc('full', 'thumb', 2, 'cover')).toBe('full');
    });
    it('without a thumbnail or a shape: the original', () => {
        screen(1280, 800, 1);
        expect(feedImageSrc('full', undefined, 0.8, 'contain')).toBe('full');
        expect(feedImageSrc('full', 'thumb', undefined, 'contain')).toBe('full');
    });
});
