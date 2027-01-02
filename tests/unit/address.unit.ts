import { describe, expect, it } from 'vitest';
import { feedAddress, postAddress, profileAddress, readAddress, searchAddress, settingsAddress } from '@/utils/address';

const DID = 'did:plc:abc';

describe('the addresses of the app', () => {
    it('says a profile, a post and a feed with the words of bsky.app', () => {
        expect(profileAddress({ id: DID, handle: '@ana.bsky.social' })).toBe('/profile/ana.bsky.social');
        expect(profileAddress({ id: DID, handle: 'handle.invalid' })).toBe(`/profile/${DID}`);
        expect(postAddress({ uri: `at://${DID}/app.bsky.feed.post/3k`, author: { id: DID, handle: 'ana.test' } })).toBe('/profile/ana.test/post/3k');
        expect(feedAddress(`at://${DID}/app.bsky.feed.generator/cats`, { creatorHandle: 'ana.test' })).toBe('/profile/ana.test/feed/cats');
        expect(feedAddress(`at://${DID}/app.bsky.feed.generator/cats`)).toBe(`/profile/${DID}/feed/cats`);
    });
    it('reads back what it writes', () => {
        for (const query of ['cats & dogs', '#Ñandú', '100%', 'a/b?c#d', '#two words', '']) expect(readAddress(searchAddress(query))).toEqual({ at: 'search', query });
        for (const page of ['main', 'textPosts', 'twoFactor', 'network']) expect(readAddress(settingsAddress(page))).toEqual({ at: 'settings', page });
        expect(readAddress('/profile/ana.test/feed/cats')).toEqual({ at: 'feed', actor: 'ana.test', rkey: 'cats' });
        expect(readAddress('/people')).toEqual({ at: 'discover', tab: 'PEOPLE' });
        expect(readAddress('/library/history')).toEqual({ at: 'library', tab: 'History' });
    });
    it('reads the addresses of before and the installed app\'s shortcuts', () => {
        expect(readAddress('/#/profile/ana.test/post/3k')).toEqual({ at: 'profile', actor: 'ana.test', rkey: '3k' });
        expect(readAddress('/?tab=search')).toEqual({ at: 'search', query: '' });
        expect(readAddress('/?tab=activity')).toEqual({ at: 'messages' });
    });
    it('takes Home and what isn\'t an address of the app as none', () => {
        for (const text of ['/', '/nothing', '/profile', '/profile/%E0%A4%A', '/?state=a&code=b']) expect(readAddress(text)).toBeNull();
    });
});
