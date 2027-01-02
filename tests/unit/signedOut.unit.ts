import { describe, expect, it } from 'vitest';
import { mapForSignedOut, mapPostToLocal, mapProfileToUser } from '../../src/services/mappers';
import { moderateLocalPost } from '../../src/utils/moderation';

// Without an account, the people who ask Bluesky not to be shown then are left out (docs/specs/signed-out.md).
const shy = { did: 'did:plc:shy', handle: 'shy.test', labels: [{ src: 'did:plc:shy', uri: 'at://did:plc:shy/app.bsky.actor.profile/self', val: '!no-unauthenticated', cts: '2026-01-01T00:00:00Z' }] };
const bo = { did: 'did:plc:bo', handle: 'bo.test' };
const post = (author: any, embed?: any): any => ({ uri: `at://${author.did}/app.bsky.feed.post/1`, cid: 'bafy', author, record: { $type: 'app.bsky.feed.post', text: 'Hi', createdAt: '2026-12-01T10:00:00.000Z' }, embed, indexedAt: '2026-12-01T10:00:01.000Z' });
const quoting = post(bo, { $type: 'app.bsky.embed.record#view', record: { $type: 'app.bsky.embed.record#viewRecord', uri: 'at://did:plc:shy/app.bsky.feed.post/9', cid: 'bafy9', author: shy, value: { text: 'Quoted', createdAt: '2026-11-30T00:00:00.000Z' }, embeds: [] } });

describe('people who ask to be seen only by accounts', () => {
    it('with an account they are as anybody, and without one they are left out, also when quoted or reposting', () => {
        expect(mapProfileToUser(shy).accountStatus).toBeUndefined();
        expect(moderateLocalPost(mapPostToLocal(post(shy)))).toEqual({ filter: false });
        expect(mapPostToLocal(quoting).quotedPost).toBeTruthy();

        mapForSignedOut();
        expect(mapProfileToUser(shy).accountStatus).toBe('signedInOnly');
        expect(mapProfileToUser(bo).accountStatus).toBeUndefined();
        expect(moderateLocalPost(mapPostToLocal(post(shy)))).toEqual({ filter: true });
        expect(moderateLocalPost({ ...mapPostToLocal(post(bo)), repostedBy: mapProfileToUser(shy) })).toEqual({ filter: true });
        expect(moderateLocalPost(mapPostToLocal(post(bo)))).toEqual({ filter: false });
        expect(mapPostToLocal(quoting).quotedPost).toBeFalsy();
    });
});
