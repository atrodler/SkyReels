/** What is new for the phone's notifications (services/phoneAlerts.ts): asked by the app while it is in the background, and by
 *  alerts.html when it is closed. Same account, same preferences (Settings → Push Notifications) and same moderation as the app. */
import { hasMutedWord, type AppBskyFeedPost } from '@atproto/api';
import { agent, getConversations, type RawNotification } from './atp';
import { fetchChatNotificationPreferences, fetchNotificationPreferences, fetchPreferences } from './preferences';
import { isNotificationFiltered } from '../utils/moderation';
import { profileAddress } from '../utils/address';
import { readSince, saveSince, type PhoneAlert } from './phoneAlerts';

const MOST = 8;
const SAYS: Record<string, string> = {
    like: 'liked your post', 'like-via-repost': 'liked your repost', repost: 'reposted your post', 'repost-via-repost': 'reposted your repost',
    reply: 'replied to you', quote: 'quoted you', mention: 'mentioned you', follow: 'followed you', 'subscribed-post': 'posted',
    'starterpack-joined': 'joined with your starter pack', verified: 'verified you', unverified: 'removed your verification',
};
/** Told together: several likes of one post are one alert. */
const TOGETHER = new Set(['like', 'like-via-repost', 'repost', 'repost-via-repost', 'follow']);
const TALK = new Set(['reply', 'quote', 'mention']);
/** `like-via-repost` is `likeViaRepost` in the account's preferences. */
const prefKey = (reason: string) => reason.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const nameOf = (a: { displayName?: string; handle: string }) => a.displayName?.trim() || a.handle;
export const namesOf = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`);
const pathOf = (uri?: string) => {
    const [, did, rkey] = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(uri ?? '') ?? [];
    return did ? `${profileAddress({ id: did, handle: '' })}/post/${rkey}` : '/notifications';
};

const newNotifications = async (since: string): Promise<PhoneAlert[]> => {
    const prefs = await fetchNotificationPreferences();
    const reasons = Object.keys(SAYS).filter((reason) => prefs[prefKey(reason)]?.push);
    if (!reasons.length) return [];
    const { data } = await agent.listNotifications({ limit: 50, reasons });
    const isNew = (n: RawNotification) => Date.parse(n.indexedAt) > Date.parse(since);
    let unread = (data.notifications as RawNotification[]).filter((n) => !n.isRead && reasons.includes(n.reason)
        && (prefs[prefKey(n.reason)]?.include !== 'follows' || n.author.viewer?.following));
    if (!unread.some(isNew)) return [];
    const account = await fetchPreferences();
    const opts = { userDid: agent.did, prefs: account.moderationPrefs, labelDefs: {} };
    // Muted words too: nobody asked to read this, it shows on the locked phone.
    const mutedWords = account.moderationPrefs.mutedWords;
    unread = unread.filter((n) => !isNotificationFiltered(n, opts)
        && !(n.record?.text && hasMutedWord({ mutedWords, text: n.record.text, facets: (n.record as Partial<AppBskyFeedPost.Record>).facets, languages: (n.record as Partial<AppBskyFeedPost.Record>).langs, actor: n.author })));

    // The newest first, as they come.
    const groups = new Map<string, RawNotification[]>();
    for (const n of unread) {
        const key = TOGETHER.has(n.reason) ? `${n.reason}:${n.reason === 'follow' ? '' : n.reasonSubject ?? ''}` : n.uri;
        groups.set(key, [...(groups.get(key) ?? []), n]);
    }
    const fresh = [...groups].filter(([, list]) => list.some(isNew)).slice(0, MOST);
    // What my liked or reposted posts say; without it the alert is the same, with no second line.
    const mine = [...new Set(fresh.flatMap(([, [n]]) => (TOGETHER.has(n.reason) && n.record?.subject?.uri?.includes('/app.bsky.feed.post/') ? [n.record.subject.uri] : [])))];
    const texts = new Map(mine.length ? (await agent.getPosts({ uris: mine }).catch(() => null))?.data.posts.map((p) => [p.uri, (p.record as AppBskyFeedPost.Record).text]) : []);
    return fresh.map(([key, list]) => {
        const [n] = list;
        const people = [...new Map(list.map((x) => [x.author.did, nameOf(x.author)])).values()];
        const subject = n.record?.subject?.uri;
        return {
            tag: `notification:${key}`,
            title: `${namesOf(people)} ${SAYS[n.reason]}`,
            body: (TOGETHER.has(n.reason) ? texts.get(subject ?? '') : n.record?.text) || undefined,
            picture: n.author.avatar,
            channel: TALK.has(n.reason) ? 'talk' : 'activity',
            at: n.indexedAt,
            opens: {
                did: agent.did!,
                path: n.reason === 'follow' ? (people.length > 1 ? '/notifications' : profileAddress({ id: n.author.did, handle: n.author.handle })) : pathOf(TOGETHER.has(n.reason) ? subject : n.uri),
                notification: n.reason === 'follow' ? undefined : n.uri,
            },
        } satisfies PhoneAlert;
    });
};

const newMessages = async (since: string): Promise<PhoneAlert[]> => {
    const prefs = await fetchChatNotificationPreferences();
    if (!prefs.chat.push && !prefs.chatRequest.push) return [];
    const { conversations } = await getConversations();
    return conversations.filter((c) => {
        const pref = c.status === 'request' ? prefs.chatRequest : prefs.chat;
        return c.unreadCount > 0 && !c.muted && !c.lastMessageMine && Date.parse(c.lastMessageDate ?? '') > Date.parse(since)
            && pref.push && (pref.include !== 'follows' || !!c.group || !!c.peer.viewer?.following);
    }).slice(0, MOST).map((c) => {
        const isRequest = c.status === 'request';
        const name = c.peer.displayName || c.peer.handle;
        return {
            tag: `chat:${c.id}`,
            title: isRequest ? `${name} wants to message you` : name,
            body: c.lastMessageBy ? `${c.lastMessageBy}: ${c.lastMessage}` : c.lastMessage,
            picture: c.peer.avatarUrl,
            channel: 'messages',
            at: c.lastMessageDate!,
            opens: { did: agent.did!, path: '/messages', chatWith: isRequest || c.group ? undefined : c.peer.id },
        };
    });
};

const newest = (alerts: PhoneAlert[], since: string) => alerts.reduce((last, a) => (Date.parse(a.at) > Date.parse(last) ? a.at : last), since);

/** What arrived since the last time, each told once. Chats and notifications apart: an app password may not see the chats. */
export const findAlerts = async (): Promise<PhoneAlert[]> => {
    if (!agent.did) return [];
    const since = readSince();
    if (!since) { const now = new Date().toISOString(); saveSince({ notifications: now, messages: now }); return []; }
    const [notifications, messages] = (await Promise.allSettled([newNotifications(since.notifications), newMessages(since.messages)]))
        .map((r) => (r.status === 'fulfilled' ? r.value : []));
    saveSince({ notifications: newest(notifications, since.notifications), messages: newest(messages, since.messages) });
    return [...notifications, ...messages];
};
