import { describe, expect, it } from 'vitest';
import { groupNotifications, groupPeople, timeBucket } from '../../src/utils/notificationGroups';
import type { Notification, User } from '../../src/types';

const person = (id: string): User => ({ id, handle: `${id}.test`, displayName: id, avatarUrl: '', followers: 0, following: 0 });
let n = 0;
const notif = (type: Notification['type'], who: string, extra: Partial<Notification> = {}): Notification => ({
    id: `n${++n}`, type, user: person(who), createdAt: '', indexedAt: '2026-12-14T10:00:00Z', isRead: true, ...extra,
});

describe('groupNotifications (rules in the file, owner 2026-12-12)', () => {
    it('likes on one post the same day: one row; followers the same day: one row', () => {
        const g = groupNotifications([
            notif('LIKE', 'ana', { postUri: 'p1' }), notif('LIKE', 'bo', { postUri: 'p1' }),
            notif('FOLLOW', 'cy'), notif('FOLLOW', 'di'),
        ]);
        expect(g.map((x) => [x.kind, x.items.length])).toEqual([['post', 2], ['follows', 2]]);
    });
    it('replies are one row each, and a row is new when anything in it is', () => {
        const g = groupNotifications([notif('COMMENT', 'ana', { postUri: 'p1', isRead: false }), notif('COMMENT', 'bo', { postUri: 'p1' })]);
        expect(g).toHaveLength(2);
        expect(g[0].unread).toBe(true);
        expect(g[1].unread).toBe(false);
    });
    it('one person liking several of my posts (alone on each) the same day: one row for that person', () => {
        const g = groupNotifications([notif('LIKE', 'ana', { postUri: 'p1' }), notif('LIKE', 'ana', { postUri: 'p2' })]);
        expect(g).toHaveLength(1);
        expect(g[0].kind).toBe('person');
    });
    it('the same likes on another day are another row', () => {
        const g = groupNotifications([notif('LIKE', 'ana', { postUri: 'p1' }), notif('LIKE', 'bo', { postUri: 'p1', indexedAt: '2026-12-10T10:00:00Z' })]);
        expect(g).toHaveLength(2);
    });
    it('a filter keeps only its kind', () => {
        const g = groupNotifications([notif('LIKE', 'ana', { postUri: 'p1' }), notif('REPOST', 'bo', { postUri: 'p1' })], 'reposts');
        expect(g.flatMap((x) => x.items.map((i) => i.type))).toEqual(['REPOST']);
    });
    it('groupPeople: newest first, each once', () => {
        const [g] = groupNotifications([notif('LIKE', 'ana', { postUri: 'p1' }), notif('REPOST', 'ana', { postUri: 'p1' }), notif('LIKE', 'bo', { postUri: 'p1' })].filter((x) => x.type === 'LIKE'));
        expect(groupPeople(g).map((u) => u.id)).toEqual(['ana', 'bo']);
    });
});

describe('timeBucket', () => {
    const now = new Date('2026-12-14T12:00:00');
    it('Today, This week, This month, This year, then the year', () => {
        expect(timeBucket('2026-12-14T08:00:00', now)).toBe('Today');
        expect(timeBucket('2026-12-10T08:00:00', now)).toBe('This week');
        expect(timeBucket('2026-12-02T08:00:00', now)).toBe('This month');
        expect(timeBucket('2026-03-02T08:00:00', now)).toBe('This year');
        expect(timeBucket('2024-03-02T08:00:00', now)).toBe('2024');
    });
});
