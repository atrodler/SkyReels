import type { AppBskyEmbedRecord, ChatBskyActorDefs, ChatBskyConvoDefs, ChatBskyEmbedJoinLink, ChatBskyGroupDefs } from '@atproto/api';
import type { ChatMessage, ChatNoticeKind, Conversation, GroupInfo, GroupLink, GroupMember, User } from '../types';
import { DEFAULT_AVATAR } from '../utils/defaultAvatar';
import { formatRelativeTime, mapPostToLocal, mapProfileToUser } from './mappers';

/*
 * Bluesky's chat answers → the app's `Conversation` / `ChatMessage`: chats with one person and
 * group chats (docs/specs/messages.md, *Group chats*). Pure functions (tests/unit/chatMappers.unit.ts).
 */

type Profile = ChatBskyActorDefs.ProfileViewBasic;
type AnyMessage = { $type?: string } & Partial<Omit<ChatBskyConvoDefs.MessageView, '$type'>> & Partial<Pick<ChatBskyConvoDefs.SystemMessageView, 'data'>>;

const DEFS = 'chat.bsky.convo.defs#';
const memberKind = (p: Profile) => (p.kind?.$type === 'chat.bsky.actor.defs#groupConvoMember' ? p.kind as ChatBskyActorDefs.GroupConvoMember : undefined);

/** "Mateo" for "Mateo Ruiz"; the handle when there is no name. */
export const shortName = (user: Pick<User, 'displayName' | 'handle'>) => (user.displayName || user.handle).trim().split(/\s+/)[0] || user.handle;

/** What happened in a group, in words. `me` is "You" / "you". */
export const noticeOf = (data: { $type?: string } | undefined, me: string | undefined, people: Map<string, User>): { kind: ChatNoticeKind; text: string } => {
    const d = (data ?? {}) as { $type?: string } & Partial<Record<'member' | 'addedBy' | 'removedBy' | 'lockedBy' | 'unlockedBy', { did: string }>> & { newName?: string };
    const who = (ref?: { did: string }) => {
        if (ref?.did && ref.did === me) return 'You';
        const user = ref && people.get(ref.did);
        return user ? shortName(user) : 'Someone';
    };
    const whom = (ref?: { did: string }) => { const name = who(ref); return name === 'You' ? 'you' : name === 'Someone' ? 'someone' : name; };
    switch (d.$type?.replace(`${DEFS}systemMessageData`, '')) {
        case 'AddMember': return { kind: 'joined', text: `${who(d.addedBy)} added ${whom(d.member)}` };
        case 'RemoveMember': return { kind: 'left', text: `${who(d.removedBy)} removed ${whom(d.member)}` };
        case 'MemberJoin': return { kind: 'joined', text: `${who(d.member)} joined the group` };
        case 'MemberLeave': return { kind: 'left', text: `${who(d.member)} left the group` };
        case 'LockConvo': return { kind: 'closed', text: `${who(d.lockedBy)} closed the group` };
        case 'UnlockConvo': return { kind: 'opened', text: `${who(d.unlockedBy)} opened the group again` };
        case 'LockConvoPermanently': return { kind: 'closed', text: `${who(d.lockedBy)} closed the group for good` };
        case 'EditGroup': return { kind: 'renamed', text: d.newName ? `The group is now called “${d.newName}”` : 'The group changed its name' };
        case 'CreateJoinLink': return { kind: 'link', text: 'The group has an invite link' };
        case 'EditJoinLink': return { kind: 'link', text: 'The invite link changed' };
        case 'EnableJoinLink': return { kind: 'link', text: 'The invite link is on' };
        case 'DisableJoinLink': return { kind: 'link', text: 'The invite link is off' };
        // A kind of notice Bluesky adds one day.
        default: return { kind: 'other', text: 'The group was updated' };
    }
};

/** A message's words when it has none of its own: what it carries. */
const embedText = (embed: { $type?: string } | undefined): string => {
    if (!embed) return '';
    if (String(embed.$type ?? '').startsWith('app.bsky.embed.record')) return 'Shared a post';
    if (embed.$type === 'chat.bsky.embed.joinLink#view') {
        const name = ((embed as ChatBskyEmbedJoinLink.View).joinLinkPreview as ChatBskyGroupDefs.JoinLinkPreviewView | undefined)?.name;
        return name ? `Invitation to the group “${name}”` : 'Invitation to a group';
    }
    return 'Sent an attachment';
};

const peopleMap = (profiles: Profile[] | undefined) => new Map((profiles ?? []).map((p) => [p.did, mapProfileToUser(p)]));

export const toGroupLink = (link: ChatBskyGroupDefs.JoinLinkView): GroupLink => ({
    code: link.code,
    enabled: link.enabledStatus === 'enabled',
    requireApproval: !!link.requireApproval,
    followedOnly: link.joinRule === 'followedByOwner',
});

export const toGroupMember = (p: Profile): GroupMember => {
    const kind = memberKind(p);
    return { user: mapProfileToUser(p), isOwner: kind?.role === 'owner', addedBy: kind?.addedBy ? mapProfileToUser(kind.addedBy) : undefined };
};

const toGroup = (convo: ChatBskyConvoDefs.ConvoView, me: string | undefined): GroupInfo | undefined => {
    if (convo.kind?.$type !== `${DEFS}groupConvo`) return undefined;
    const g = convo.kind as ChatBskyConvoDefs.GroupConvo;
    const mine = convo.members.find((m) => m.did === me);
    const owner = convo.members.find((m) => memberKind(m)?.role === 'owner');
    const addedBy = mine && memberKind(mine)?.addedBy;
    return {
        name: g.name || 'Group',
        memberCount: g.memberCount,
        memberLimit: g.memberLimit,
        createdAt: g.createdAt,
        closed: g.lockStatus !== 'unlocked',
        ended: g.lockStatus === 'locked-permanently',
        closedByModerators: !!g.lockStatusModerationOverride,
        mine: !!mine && owner?.did === me,
        owner: owner && mapProfileToUser(owner),
        // Who has left may still come (they wrote the last message): not in the picture.
        people: convo.members.filter((m) => m.did !== me && m.kind?.$type !== 'chat.bsky.actor.defs#pastGroupConvoMember').map(mapProfileToUser),
        addedBy: addedBy ? mapProfileToUser(addedBy) : undefined,
        link: g.joinLink && toGroupLink(g.joinLink),
        joinRequests: g.joinRequestCount ?? 0,
    };
};

export const toConversation = (convo: ChatBskyConvoDefs.ConvoView, me: string | undefined): Conversation => {
    const group = toGroup(convo, me);
    const other = convo.members.find((m) => m.did !== me);
    const nobody = { followers: 0, following: 0, avatarUrl: DEFAULT_AVATAR };
    const peer: User = group
        // Never one of its people: whatever is meant for a person can't reach the group, nor the other way round.
        ? { ...nobody, id: `group:${convo.id}`, handle: '', displayName: group.name, avatarUrl: group.people[0]?.avatarUrl ?? DEFAULT_AVATAR }
        : other ? mapProfileToUser(other) : { ...nobody, id: 'unknown', handle: 'unknown', displayName: 'Unknown User' };

    // Last message: its text, or what it is when it has none.
    const last = convo.lastMessage as AnyMessage | undefined;
    const isNotice = last?.$type === `${DEFS}systemMessageView`;
    const isDeleted = last?.$type === `${DEFS}deletedMessageView`;
    const isPost = !!last?.embed && String(last.embed.$type ?? '').startsWith('app.bsky.embed.record');
    const people = peopleMap(convo.members);
    const text = isNotice ? noticeOf(last?.data, me, people).text : isDeleted ? 'Message deleted' : last?.text || embedText(last?.embed);
    const when = last?.sentAt || (convo as { updatedAt?: string }).updatedAt || (convo as { indexedAt?: string }).indexedAt;
    const mine = !!last?.sender?.did && last.sender.did === me;
    const writer = group && last?.sender && !mine ? people.get(last.sender.did) : undefined;
    // A request is somebody writing to me. Bluesky also calls so a chat I have just opened with someone new, until I write in it
    // (owner 2026-12-31: that one is a chat like the others).
    const isMine = !group && convo.status === 'request' && (!last || mine);
    return {
        id: convo.id,
        peer,
        group,
        lastMessage: text,
        lastMessageBy: writer && shortName(writer),
        lastMessageAt: formatRelativeTime(when),
        lastMessageDate: when,
        lastMessageMine: mine,
        lastMessageId: !isDeleted && !isNotice && last?.id ? last.id : undefined,
        lastMessageIsPost: isPost,
        unreadCount: convo.unreadCount,
        muted: !!convo.muted,
        status: isMine ? 'accepted' : convo.status,
        isUnwritten: (isMine && !last) || undefined,
        rev: convo.rev,
    };
};

/** An answer of `getMessages`, oldest first. */
export const toChatMessages = (messages: { $type?: string }[], related: Profile[] | undefined, me: string | undefined): ChatMessage[] => {
    const people = peopleMap(related);
    return messages.map((m): ChatMessage => {
        const msg = m as AnyMessage;
        const base = { id: msg.id ?? '', sentAt: formatRelativeTime(msg.sentAt), sentAtIso: msg.sentAt };
        if (msg.$type === `${DEFS}systemMessageView`) {
            const { kind, text } = noticeOf(msg.data, me, people);
            return { ...base, text, notice: kind, sender: { did: '' }, isSelf: false };
        }
        const did = msg.sender?.did ?? '';
        const sender = { did, user: people.get(did) };
        const isSelf = !!did && did === me;
        if (msg.$type === `${DEFS}deletedMessageView`) return { ...base, text: 'Message deleted', sender, isSelf, deleted: true };

        // A shared post: record#view whose record is a viewRecord (mapped like a quoted post).
        let post: ChatMessage['post'];
        const shared = msg.embed?.$type === 'app.bsky.embed.record#view' ? (msg.embed as AppBskyEmbedRecord.View).record : null;
        if (shared?.$type === 'app.bsky.embed.record#viewRecord') {
            const view = shared as AppBskyEmbedRecord.ViewRecord;
            try { post = mapPostToLocal({ ...view, record: view.value }); } catch { post = undefined; }
        }
        return {
            ...base,
            text: msg.text || (post ? '' : msg.embed ? (shared ? 'Sent an attachment' : embedText(msg.embed)) : ''),
            sender,
            isSelf,
            reactions: (msg.reactions ?? []).map((r) => ({ value: r.value, mine: r.sender?.did === me })),
            post,
            replyTo: msg.replyTo && toReply(msg.replyTo, people, me),
        };
    }).reverse();
};

const toReply = (parent: AnyMessage, people: Map<string, User>, me: string | undefined): NonNullable<ChatMessage['replyTo']> => {
    // Written before I came into the group: Bluesky doesn't say what it was.
    if (parent.$type === `${DEFS}messageBeforeUserJoinedGroupView`) return { text: 'A message from before you joined' };
    const did = parent.sender?.did;
    const user = did ? people.get(did) : undefined;
    return {
        text: parent.$type === `${DEFS}deletedMessageView` ? 'Message deleted' : parent.text || embedText(parent.embed) || 'Message',
        name: did && did === me ? 'You' : user && shortName(user),
        user,
    };
};
