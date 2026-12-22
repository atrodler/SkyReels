import { describe, expect, it } from 'vitest';
import { joinedFact, lastPostFact, ownRecentPosts, postsPerWeekFact, topPost } from '../../src/utils/profileFacts';
import type { Post } from '../../src/types';

const NOW = Date.now();
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const post = (id: string, days: number, more: Partial<Post> = {}) => ({ uri: id, createdAt: daysAgo(days), likesCount: 0, ...more }) as Post;

describe('profile card facts', () => {
  it('own posts: no reposts, and the pinned one only when it is recent', () => {
    const repost = post('r', 1, { repostedBy: {} as Post['author'] });
    expect(ownRecentPosts([post('p', 400, { isPinned: true }), repost, post('a', 1), post('b', 5)]).map((p) => p.uri)).toEqual(['a', 'b']);
    expect(ownRecentPosts([post('p', 2, { isPinned: true }), post('a', 1), post('b', 5)]).map((p) => p.uri)).toEqual(['p', 'a', 'b']);
    expect(ownRecentPosts([post('p', 400, { isPinned: true })])).toHaveLength(1);
  });
  it('the top post is the most liked; none without likes', () => {
    expect(topPost([post('a', 1, { likesCount: 3 }), post('b', 2, { likesCount: 9 })])?.uri).toBe('b');
    expect(topPost([post('a', 1)])).toBeUndefined();
  });
  it('joined: the month, or the days of a new account as a warning', () => {
    expect(joinedFact('2023-04-15T12:00:00.000Z')).toEqual({ value: 'Apr 2023' });
    expect(joinedFact(daysAgo(5.5), NOW)).toEqual({ value: '5 days ago', warn: true });
    expect(joinedFact(daysAgo(1.5), NOW)).toEqual({ value: '1 day ago', warn: true });
    expect(joinedFact(undefined)).toBeUndefined();
  });
  it('last post: how long ago, or the month as a warning after 3 months', () => {
    expect(lastPostFact([post('a', 3), post('b', 1)], NOW)).toEqual({ value: '1d ago' });
    expect(lastPostFact([post('a', 200)], NOW)?.warn).toBe(true);
    expect(lastPostFact([])).toBeUndefined();
  });
  it('posts per week: an average of the last 4 weeks, "N+" when they are all from this week', () => {
    const every = (n: number, step: number) => Array.from({ length: n }, (_, i) => post(`p${i}`, i * step));
    expect(postsPerWeekFact(every(20, 0.1), true, NOW)?.value).toBe('20+');
    expect(postsPerWeekFact(every(20, 1), true, NOW)?.value).toBe('7');
    expect(postsPerWeekFact([post('a', 1), post('b', 60)], false, NOW)?.value).toBe('<1');
    expect(postsPerWeekFact([post('a', 200)], false, NOW)?.value).toBe('0');
    expect(postsPerWeekFact([post('a', 1), post('b', 3)], false, NOW)?.value).toBe('2');
  });
});
