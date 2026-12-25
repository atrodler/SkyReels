import { describe, expect, it } from 'vitest';
import { newTagMute, tagMutes } from '../../src/utils/tagMutes';

describe('tagMutes', () => {
    const now = Date.parse('2026-12-25T12:00:00Z');
    it('finds a mute of the hashtag, whatever the case; a mute of the words only is not one', () => {
        const mine = newTagMute('Landscape');
        const words = [mine, { value: 'landscape', targets: ['content'], actorTarget: 'all' }, newTagMute('cats')];
        expect(tagMutes(words, 'landscape', now)).toEqual([mine]);
        expect(tagMutes(undefined, 'landscape', now)).toEqual([]);
    });
    it('a mute whose time is over no longer counts', () => {
        const over = { ...newTagMute('cats'), expiresAt: '2026-12-24T12:00:00Z' };
        const still = { ...newTagMute('cats'), expiresAt: '2026-12-26T12:00:00Z' };
        expect(tagMutes([over, still], 'cats', now)).toEqual([still]);
    });
});
