import type { BskyPreferences, AppBskyActorDefs } from '@atproto/api';
import { agent } from './atp';

/**
 * Account settings stored on Bluesky (they sync with the official app and any
 * other client). Every function throws on failure: TanStack Query must never
 * cache a failed read as "the user has no settings".
 */

const CHAT_PROXY = { headers: { 'atproto-proxy': 'did:web:api.bsky.chat#bsky_chat' } };

const requireSession = () => {
    if (!agent.session) throw new Error('Not signed in');
    return agent.session;
};

// -- app.bsky.actor preferences (feeds, moderation, threads, muted words...) --

export const fetchPreferences = async (): Promise<BskyPreferences> => {
    requireSession();
    return agent.getPreferences();
};

/** The labels Bluesky's own moderation service applies that users can
 *  choose to show, warn about or hide (same list as the official app). */
export const ADULT_LABELS = ['porn', 'sexual', 'nudity'] as const;
export const CONTENT_LABELS = [
    { id: 'porn', title: 'Adult Content', description: 'Explicit sexual images.', adult: true },
    { id: 'sexual', title: 'Sexually Suggestive', description: 'Does not include nudity.', adult: true },
    { id: 'nudity', title: 'Non-sexual Nudity', description: 'E.g. artistic nudes.', adult: true },
    { id: 'graphic-media', title: 'Graphic Media', description: 'Explicit or potentially disturbing media.', adult: false },
] as const;
export type LabelVisibility = 'ignore' | 'warn' | 'hide';

export const setAdultContentEnabled = async (enabled: boolean) => { requireSession(); await agent.setAdultContentEnabled(enabled); };
export const setContentLabelPref = async (label: string, visibility: LabelVisibility) => { requireSession(); await agent.setContentLabelPref(label, visibility); };

export const addMutedWord = async (word: AppBskyActorDefs.MutedWord) => { requireSession(); await agent.addMutedWord(word); };
export const removeMutedWord = async (word: AppBskyActorDefs.MutedWord) => { requireSession(); await agent.removeMutedWord(word); };

export const hidePost = async (uri: string) => { requireSession(); await agent.hidePost(uri); };
export const unhidePost = async (uri: string) => { requireSession(); await agent.unhidePost(uri); };

export const setVerificationHideBadges = async (hideBadges: boolean) => { requireSession(); await agent.setVerificationPrefs({ hideBadges }); };

export type ThreadSort = 'oldest' | 'newest' | 'most-likes' | 'hotness' | 'random';
export const setThreadSort = async (sort: ThreadSort) => { requireSession(); await agent.setThreadViewPrefs({ sort }); };

/** Following ("home") feed options, same key as the official app. */
export type HomeFeedPrefs = { hideReplies: boolean; hideRepliesByUnfollowed: boolean; hideReposts: boolean; hideQuotePosts: boolean };
export const setHomeFeedPrefs = async (changes: Partial<HomeFeedPrefs>) => { requireSession(); await agent.setFeedViewPrefs('home', changes); };

/** Who can reply to / quote new posts by default. */
export type ReplyAudience = 'everybody' | 'nobody' | 'mentioned' | 'following' | 'followers';
export const REPLY_AUDIENCES: ReplyAudience[] = ['everybody', 'followers', 'following', 'mentioned', 'nobody'];

/** threadgate allow rules → one simple choice (several rules show as the first). */
export const replyAudienceFromRules = (rules?: { $type: string }[]): ReplyAudience => {
    if (!rules) return 'everybody';
    if (rules.length === 0) return 'nobody';
    const type = rules[0].$type;
    if (type.endsWith('#followerRule')) return 'followers';
    if (type.endsWith('#followingRule')) return 'following';
    if (type.endsWith('#mentionRule')) return 'mentioned';
    return 'everybody';
};

export const rulesFromReplyAudience = (audience: ReplyAudience): { $type: string }[] | undefined => {
    switch (audience) {
        case 'everybody': return undefined;
        case 'nobody': return [];
        case 'followers': return [{ $type: 'app.bsky.feed.threadgate#followerRule' }];
        case 'following': return [{ $type: 'app.bsky.feed.threadgate#followingRule' }];
        case 'mentioned': return [{ $type: 'app.bsky.feed.threadgate#mentionRule' }];
    }
};

export const quotesAllowed = (rules?: { $type: string }[]) =>
    !(rules || []).some(r => r.$type === 'app.bsky.feed.postgate#disableRule');

export const setPostInteractionDefaults = async (current: AppBskyActorDefs.PostInteractionSettingsPref, changes: { replies?: ReplyAudience; allowQuotes?: boolean }) => {
    requireSession();
    const threadgateAllowRules = changes.replies !== undefined ? rulesFromReplyAudience(changes.replies) : current.threadgateAllowRules;
    const postgateEmbeddingRules = changes.allowQuotes !== undefined
        ? (changes.allowQuotes ? [] : [{ $type: 'app.bsky.feed.postgate#disableRule' }])
        : current.postgateEmbeddingRules;
    await agent.setPostInteractionSettings({ threadgateAllowRules: threadgateAllowRules as any, postgateEmbeddingRules: postgateEmbeddingRules as any });
};

// -- Notification preferences (app.bsky.notification, server-side filters + push) --

export type NotificationPrefs = Record<string, { include?: string; list?: boolean; push?: boolean }>;

export const fetchNotificationPreferences = async (): Promise<NotificationPrefs> => {
    requireSession();
    const res = await agent.app.bsky.notification.getPreferences({});
    return res.data.preferences as unknown as NotificationPrefs;
};

export const saveNotificationPreference = async (key: string, value: { include?: string; list?: boolean; push?: boolean }): Promise<NotificationPrefs> => {
    requireSession();
    const res = await agent.app.bsky.notification.putPreferencesV2({ [key]: value } as any);
    return res.data.preferences as unknown as NotificationPrefs;
};

// -- Chat (chat.bsky.*, through Bluesky's chat service) --

export type ChatNotificationPrefs = Record<'chat' | 'chatRequest', { include: string; push: boolean }>;

export const fetchChatNotificationPreferences = async (): Promise<ChatNotificationPrefs> => {
    requireSession();
    const res = await agent.chat.bsky.notification.getPreferences({}, CHAT_PROXY);
    return res.data.preferences as unknown as ChatNotificationPrefs;
};

export const saveChatNotificationPreference = async (key: 'chat' | 'chatRequest', value: { include: string; push: boolean }): Promise<ChatNotificationPrefs> => {
    requireSession();
    const res = await agent.chat.bsky.notification.putPreferences({ [key]: value } as any, CHAT_PROXY);
    return res.data.preferences as unknown as ChatNotificationPrefs;
};

export type ChatAudience = 'all' | 'following' | 'none';
export type ChatDeclaration = { allowIncoming: ChatAudience; allowGroupInvites: ChatAudience };

/** Who may message you / invite you to group chats. No record = Bluesky's defaults. */
export const fetchChatDeclaration = async (): Promise<ChatDeclaration> => {
    const session = requireSession();
    try {
        const { data } = await agent.com.atproto.repo.getRecord({ repo: session.did, collection: 'chat.bsky.actor.declaration', rkey: 'self' });
        const value = data.value as any;
        return { allowIncoming: value?.allowIncoming ?? 'following', allowGroupInvites: value?.allowGroupInvites ?? value?.allowIncoming ?? 'following' };
    } catch (e: any) {
        if (e?.error === 'RecordNotFound' || /could not locate record/i.test(e?.message || '')) {
            return { allowIncoming: 'following', allowGroupInvites: 'following' };
        }
        throw e;
    }
};

export const saveChatDeclaration = async (current: ChatDeclaration, changes: Partial<ChatDeclaration>): Promise<ChatDeclaration> => {
    const session = requireSession();
    const next = { ...current, ...changes };
    await agent.com.atproto.repo.putRecord({
        repo: session.did,
        collection: 'chat.bsky.actor.declaration',
        rkey: 'self',
        record: { $type: 'chat.bsky.actor.declaration', ...next },
    });
    return next;
};
