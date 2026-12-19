import { describe, it, expect } from 'vitest';
import { sortFollowingPage } from '../../src/utils/followingSort';
import type { Post } from '../../src/types';

const post = (id: string, at: string, likes = 0): Post => ({ id, uri: id, cid: '', author: {} as any, text: '', imageUrl: '', likesCount: likes, commentsCount: 0, sharesCount: 0, createdAt: at, isLiked: false, tags: [], feedSortAt: at });

describe('sortFollowingPage', () => {
    const page = [post('a', '2026-12-15T10:00:00Z', 1), post('b', '2026-12-15T12:00:00Z', 9), post('c', '2026-12-15T11:00:00Z', 5)];
    it('Time: newest first', () => {
        expect(sortFollowingPage(page, 'TIME').map(p => p.id)).toEqual(['b', 'c', 'a']);
    });
    it('Relevance: most interactions first', () => {
        expect(sortFollowingPage([page[0], page[2], page[1]], 'RELEVANCE').map(p => p.id)).toEqual(['b', 'c', 'a']);
    });
    it('keeps the order when there is no time (old saved pages)', () => {
        const old = page.map(p => ({ ...p, feedSortAt: undefined }));
        expect(sortFollowingPage(old, 'TIME').map(p => p.id)).toEqual(['a', 'b', 'c']);
    });
    it('does not change the page it was given', () => {
        sortFollowingPage(page, 'TIME');
        expect(page.map(p => p.id)).toEqual(['a', 'b', 'c']);
    });
});
