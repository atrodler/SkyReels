import type { Conversation, ErrorLike, GroupLink, GroupMember, User } from '../types';
import { agent, PROXY_CHAT_DID } from './atp';
import { mapProfileToUser } from './mappers';
import { toConversation, toGroupLink, toGroupMember } from './chatMappers';

/*
 * Group chats (`chat.bsky.group.*`; docs/specs/messages.md, *Group chats*). All of them throw on
 * failure (`groupErrorText` says why in words). Only the group's owner may call the ones below
 * "The owner's"; whoever is added has to accept (`acceptConversation`) before being in.
 */

const headers = { 'atproto-proxy': PROXY_CHAT_DID };
const opts = { headers, encoding: 'application/json' as const };
const chat = () => {
    if (!agent.did) throw new Error('Not signed in');
    return agent.chat.bsky;
};

/** One conversation as it is now (its name, whether it is closed, how many people). */
export const getConversation = async (convoId: string): Promise<Conversation> =>
    toConversation((await chat().convo.getConvo({ convoId }, { headers })).data.convo, agent.did);

/** Everyone in a group, its owner first (up to 100 people, Bluesky's limit). */
export const getGroupMembers = async (convoId: string): Promise<GroupMember[]> => {
    const members: GroupMember[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
        const { data } = await chat().convo.getConvoMembers({ convoId, limit: 100, cursor }, { headers });
        members.push(...data.members.map(toGroupMember));
        cursor = data.cursor;
        if (!cursor) break;
    }
    return members.sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
};

export const GROUP_NAME_MAX = 50;
export const createGroup = async (name: string, dids: string[]): Promise<Conversation> =>
    toConversation((await chat().group.createGroup({ name, members: dids }, opts)).data.convo, agent.did);

// ── The owner's ──
export const renameGroup = async (convoId: string, name: string) =>
    toConversation((await chat().group.editGroup({ convoId, name }, opts)).data.convo, agent.did);
export const addToGroup = async (convoId: string, dids: string[]) =>
    toConversation((await chat().group.addMembers({ convoId, members: dids }, opts)).data.convo, agent.did);
export const removeFromGroup = async (convoId: string, did: string) =>
    toConversation((await chat().group.removeMembers({ convoId, members: [did] }, opts)).data.convo, agent.did);
/** Closed = nobody can write; it can be opened again. */
export const setGroupClosed = async (convoId: string, closed: boolean) =>
    toConversation((await (closed ? chat().convo.lockConvo({ convoId }, opts) : chat().convo.unlockConvo({ convoId }, opts))).data.convo, agent.did);

/** Turns the invite link on (made the first time: anyone, approved one by one) or off. */
export const setGroupLinkOn = async (convoId: string, link: GroupLink | undefined, on: boolean): Promise<GroupLink> => {
    const group = chat().group;
    const { data } = !on ? await group.disableJoinLink({ convoId }, opts)
        : link ? await group.enableJoinLink({ convoId }, opts)
            : await group.createJoinLink({ convoId, joinRule: 'anyone', requireApproval: true }, opts);
    return toGroupLink(data.joinLink);
};
export const editGroupLink = async (convoId: string, rules: Pick<GroupLink, 'requireApproval' | 'followedOnly'>): Promise<GroupLink> =>
    toGroupLink((await chat().group.editJoinLink({ convoId, requireApproval: rules.requireApproval, joinRule: rules.followedOnly ? 'followedByOwner' : 'anyone' }, opts)).data.joinLink);
/** The address of an invite link: Bluesky's own, so it opens for anyone. */
export const groupLinkUrl = (link: GroupLink) => `https://bsky.app/chat/${link.code}`;

export const getJoinRequests = async (convoId: string): Promise<User[]> => {
    const users: User[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
        const { data } = await chat().group.listJoinRequests({ convoId, limit: 50, cursor }, { headers });
        users.push(...data.requests.map((r) => mapProfileToUser(r.requestedBy)));
        cursor = data.cursor;
        if (!cursor) break;
    }
    return users;
};
export const answerJoinRequest = async (convoId: string, did: string, approve: boolean) => {
    const body = { convoId, member: did };
    await (approve ? chat().group.approveJoinRequest(body, opts) : chat().group.rejectJoinRequest(body, opts));
};
export const markJoinRequestsRead = async (convoId: string) => { await chat().group.updateJoinRequestsRead({ convoId }, opts); };

/** Leaves a group. Bluesky lets its owner leave only once it is closed, and then it stays closed for good. */
export const leaveGroup = async (convo: Conversation) => {
    if (convo.group?.mine && !convo.group.closed) await setGroupClosed(convo.id, true);
    await chat().convo.leaveConvo({ convoId: convo.id }, opts);
};

/** Why Bluesky said no, in words; `fallback` when it gives no reason we know. */
export const groupErrorText = (e: unknown, fallback: string): string => {
    switch ((e as ErrorLike & { error?: string })?.error) {
        case 'UserForbidsGroups': return "Someone you chose doesn't take group invites";
        case 'NotFollowedBySender': return 'Someone you chose only takes invites from people they follow';
        case 'BlockedActor': return 'Someone you chose has blocked you';
        case 'BlockedSubject': return 'You have blocked someone you chose';
        case 'RecipientNotFound': return 'Someone you chose has no account any more';
        case 'NewAccountCannotCreateGroup': return 'Your account is too new to create groups';
        case 'AccountSuspended': return "Your account can't do this right now";
        case 'MemberLimitReached': return 'The group is full';
        case 'ConvoLocked': return 'The group is closed';
        case 'ConvoLockedByModeration': return 'Closed by the moderators';
        case 'InsufficientRole': return "Only the group's owner can do that";
        default: return fallback;
    }
};
