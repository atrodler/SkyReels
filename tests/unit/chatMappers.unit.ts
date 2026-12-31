import { describe, expect, it } from 'vitest';
import type { ChatBskyConvoDefs } from '@atproto/api';
import { noticeOf, toChatMessages, toConversation } from '@/services/chatMappers';

const ME = 'did:plc:me';
const D = 'chat.bsky.convo.defs#';
const person = (id: string, displayName: string, role = 'standard', extra = {}) =>
    ({ did: `did:plc:${id}`, handle: `${id}.test`, displayName, kind: { $type: 'chat.bsky.actor.defs#groupConvoMember', role, ...extra } });
const mateo = person('mateo', 'Mateo Ruiz', 'owner');
const sofi = person('sofi', 'Sofi R.');
const me = person('me', 'Me', 'standard', { addedBy: mateo });
const group = (patch = {}, kind = {}) => ({
    id: 'g1', rev: '1', members: [mateo, me, sofi], muted: false, unreadCount: 2, status: 'accepted',
    kind: { $type: `${D}groupConvo`, name: 'Salida', createdAt: '2026-12-20T10:00:00Z', memberCount: 6, memberLimit: 100, lockStatus: 'unlocked', lockStatusModerationOverride: false, ...kind },
    ...patch,
}) as unknown as ChatBskyConvoDefs.ConvoView;
const msg = (id: string, text: string, did: string, extra = {}) => ({ $type: `${D}messageView`, id, rev: '1', text, sender: { did }, sentAt: '2026-12-27T10:00:00Z', ...extra });

describe('a group is never taken for one of its people', () => {
    it('has its own name and an id that is no account', () => {
        const c = toConversation(group({ lastMessage: msg('1', 'Hola', mateo.did) }), ME);
        expect(c.peer.displayName).toBe('Salida');
        expect(c.peer.id.startsWith('did:')).toBe(false);
        expect(c.group).toMatchObject({ memberCount: 6, mine: false, closed: false, owner: { id: mateo.did }, addedBy: { id: mateo.did } });
        expect(c.group!.people.map((p) => p.id)).toEqual([mateo.did, sofi.did]);
        expect([c.lastMessageBy, c.lastMessage]).toEqual(['Mateo', 'Hola']);
    });
    it('a chat with one person stays as it was', () => {
        const c = toConversation(group({ kind: { $type: `${D}directConvo` }, members: [{ did: ME, handle: 'me.test' }, sofi], lastMessage: msg('1', 'Hola', sofi.did) }), ME);
        expect(c.group).toBeUndefined();
        expect(c.peer.id).toBe(sofi.did);
        expect(c.lastMessageBy).toBeUndefined();
    });
    it('knows when it is mine, closed, or closed for good', () => {
        const mine = [{ ...me, kind: { ...me.kind, role: 'owner' } }, sofi];
        expect(toConversation(group({ members: mine }, { lockStatus: 'locked' }), ME).group).toMatchObject({ mine: true, closed: true, ended: false });
        expect(toConversation(group({}, { lockStatus: 'locked-permanently' }), ME).group).toMatchObject({ closed: true, ended: true });
    });
});

describe('what happens in a group, in words', () => {
    const people = new Map(toConversation(group(), ME).group!.people.map((p) => [p.id, p]));
    const say = (type: string, data = {}) => noticeOf({ $type: `${D}systemMessageData${type}`, ...data }, ME, people).text;
    it('names people, me as "you", and someone unknown', () => {
        expect(say('AddMember', { addedBy: { did: mateo.did }, member: { did: sofi.did } })).toBe('Mateo added Sofi');
        expect(say('AddMember', { addedBy: { did: mateo.did }, member: { did: ME } })).toBe('Mateo added you');
        expect(say('RemoveMember', { removedBy: { did: ME }, member: { did: sofi.did } })).toBe('You removed Sofi');
        expect(say('MemberLeave', { member: { did: 'did:plc:gone' } })).toBe('Someone left the group');
        expect(say('EditGroup', { oldName: 'A', newName: 'B' })).toBe('The group is now called “B”');
        expect(say('SomethingNew')).toBe('The group was updated');
    });
});

describe('a request is somebody writing to me', () => {
    const direct = (lastMessage?: unknown) => toConversation(group({ kind: { $type: `${D}directConvo` }, status: 'request', members: [{ did: ME, handle: 'me.test' }, sofi], lastMessage }), ME);
    it('theirs is; one I opened is not, with something of mine in it or still empty', () => {
        expect(direct(msg('1', 'Hola', sofi.did))).toMatchObject({ status: 'request' });
        expect(direct(msg('1', 'Hola', ME))).toMatchObject({ status: 'accepted' });
        expect(direct(msg('1', 'Hola', ME)).isUnwritten).toBeUndefined();
        expect(direct()).toMatchObject({ status: 'accepted', isUnwritten: true });
    });
    it('being added to a group always is', () => {
        expect(toConversation(group({ status: 'request' }), ME).status).toBe('request');
    });
});

describe('messages', () => {
    it('come oldest first, with who wrote them, notices and what they answer', () => {
        const list = toChatMessages([
            msg('4', 'De antes', sofi.did, { replyTo: { $type: `${D}messageBeforeUserJoinedGroupView` } }),
            msg('3', 'Esa sirve', sofi.did, { replyTo: msg('1', 'Tengo dos linternas', ME) }),
            { $type: `${D}systemMessageView`, id: '2', rev: '1', sentAt: '2026-12-27T10:00:00Z', data: { $type: `${D}systemMessageDataMemberJoin`, member: { did: sofi.did }, role: 'standard' } },
            msg('1', 'Tengo dos linternas', ME),
        ] as { $type?: string }[], [mateo, sofi], ME);
        expect(list.map((m) => m.id)).toEqual(['1', '2', '3', '4']);
        expect(list[0].isSelf).toBe(true);
        expect(list[1]).toMatchObject({ notice: 'joined', text: 'Sofi joined the group', isSelf: false });
        expect(list[2].sender.user?.displayName).toBe('Sofi R.');
        expect(list[2].replyTo).toMatchObject({ name: 'You', text: 'Tengo dos linternas' });
        expect(list[3].replyTo).toEqual({ text: 'A message from before you joined' });
    });
});
