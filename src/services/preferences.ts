import type { BskyPreferences, AppBskyActorDefs, AppBskyActorPutPreferences, AppBskyLabelerDefs } from '@atproto/api';
import { agent } from './atp';

/** Bluesky answered that the record isn't there (nothing saved yet: its defaults apply). */
const isRecordNotFound = (e: unknown) => {
    const err = e as { error?: string; message?: string } | null | undefined;
    return err?.error === 'RecordNotFound' || /could not locate record/i.test(err?.message || '');
};

/**
 * Account settings stored on Bluesky (they sync with the official app and any
 * other client). Every function throws on failure: TanStack Query must never
 * cache a failed read as "the user has no settings".
 */

const CHAT_PROXY = { headers: { 'atproto-proxy': 'did:web:api.bsky.chat#bsky_chat' } };

const requireSession = () => {
    if (!agent.did) throw new Error('Not signed in');
    return { did: agent.did };
};

// -- app.bsky.actor preferences (feeds, moderation, threads, muted words...) --

export const fetchPreferences = async (): Promise<BskyPreferences> => {
    requireSession();
    return agent.getPreferences();
};

export const CONTENT_LABELS = [
    { id: 'porn', title: 'Adult Content', description: 'Explicit sexual images.', adult: true },
    { id: 'sexual', title: 'Sexually Suggestive', description: 'Does not include nudity.', adult: true },
    { id: 'nudity', title: 'Non-sexual Nudity', description: 'E.g. artistic nudes.', adult: true },
    { id: 'graphic-media', title: 'Graphic Media', description: 'Explicit or potentially disturbing media.', adult: true },
] as const;
export type LabelVisibility = 'ignore' | 'warn' | 'hide';

export const setAdultContentEnabled = async (enabled: boolean) => { requireSession(); await agent.setAdultContentEnabled(enabled); };
export const setContentLabelPref = async (label: string, visibility: LabelVisibility) => { requireSession(); await agent.setContentLabelPref(label, visibility); };

export const addMutedWord = async (word: AppBskyActorDefs.MutedWord) => { requireSession(); await agent.addMutedWord(word); };
export const removeMutedWord = async (word: AppBskyActorDefs.MutedWord) => { requireSession(); await agent.removeMutedWord(word); };

export const hidePost = async (uri: string) => { requireSession(); await agent.hidePost(uri); };
export const unhidePost = async (uri: string) => { requireSession(); await agent.unhidePost(uri); };

export const setVerificationHideBadges = async (hideBadges: boolean) => { requireSession(); await agent.setVerificationPrefs({ hideBadges }); };

/** "Show views on my posts", the same setting as Bluesky's app (`hidePostViewCounts` in its app state), and whether the
 *  account says it is an adult's: Bluesky's app shows views to nobody else. Read as it is stored, the API package drops the field. */
export type ViewCountPrefs = { show: boolean; adult: boolean };
const APP_STATE = 'app.bsky.actor.defs#bskyAppStatePref';
type StoredPref = { $type?: string; hidePostViewCounts?: boolean; isOverAge18?: boolean; birthDate?: string };
const storedPreferences = async () => (await agent.app.bsky.actor.getPreferences({})).data.preferences as StoredPref[];
export const fetchViewCountPrefs = async (): Promise<ViewCountPrefs> => {
    requireSession();
    const prefs = await storedPreferences();
    const find = (name: string) => prefs.filter((p) => p.$type === `app.bsky.actor.defs#${name}`).at(-1);
    const birth = find('personalDetailsPref')?.birthDate;
    const isAdult = (date: string) => { const d = new Date(date); d.setFullYear(d.getFullYear() + 18); return d.getTime() <= Date.now(); };
    return { show: find('bskyAppStatePref')?.hidePostViewCounts !== true, adult: find('declaredAgePref')?.isOverAge18 ?? (!!birth && isAdult(birth)) };
};
export const setShowViewCounts = async (show: boolean) => {
    requireSession();
    const prefs = await storedPreferences();
    const state = { ...(prefs.filter((p) => p.$type === APP_STATE).at(-1) ?? { $type: APP_STATE }), hidePostViewCounts: !show };
    await agent.app.bsky.actor.putPreferences({ preferences: [...prefs.filter((p) => p.$type !== APP_STATE), state] as AppBskyActorPutPreferences.InputSchema['preferences'] });
};

export type ThreadSort = 'oldest' | 'newest' | 'most-likes' | 'hotness' | 'random';
export const setThreadSort = async (sort: ThreadSort) => { requireSession(); await agent.setThreadViewPrefs({ sort }); };

/** Following ("home") feed options, same key as the official app. */
export type HomeFeedPrefs = { hideReplies: boolean; hideRepliesByUnfollowed: boolean; hideRepliesByLikeCount?: number; hideReposts: boolean; hideQuotePosts: boolean };
export const setHomeFeedPrefs = async (changes: Partial<HomeFeedPrefs>) => { requireSession(); await agent.setFeedViewPrefs('home', changes); };

/** Who can reply to / quote new posts by default. */
export type ReplyAudience = 'everybody' | 'nobody' | 'mentioned' | 'following' | 'followers';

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

const rulesFromReplyAudience = (audience: ReplyAudience): { $type: string }[] | undefined => {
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
        ? (changes.allowQuotes ? [] : [{ $type: 'app.bsky.feed.postgate#disableRule' as const }])
        : current.postgateEmbeddingRules;
    await agent.setPostInteractionSettings({ threadgateAllowRules, postgateEmbeddingRules });
};

// -- Notification preferences (app.bsky.notification, server-side filters + push) --

export type NotificationPrefs = Record<string, { include?: string; list?: boolean; push?: boolean }>;

export const fetchNotificationPreferences = async (): Promise<NotificationPrefs> => {
    requireSession();
    const res = await agent.app.bsky.notification.getPreferences({});
    return res.data.preferences as unknown as NotificationPrefs;
};

/** Saves one or more kinds at once (e.g. "In-app notifications" turns every kind's list on or off). */
export const saveNotificationPreferences = async (changes: Record<string, { include?: string; list?: boolean; push?: boolean }>): Promise<NotificationPrefs> => {
    requireSession();
    const res = await agent.app.bsky.notification.putPreferencesV2(changes);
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
    const res = await agent.chat.bsky.notification.putPreferences({ [key]: value }, CHAT_PROXY);
    return res.data.preferences as unknown as ChatNotificationPrefs;
};

export type ChatAudience = 'all' | 'following' | 'none';
export type ChatDeclaration = { allowIncoming: ChatAudience; allowGroupInvites: ChatAudience };

/** Who may message you / invite you to group chats. No record = Bluesky's defaults. */
export const fetchChatDeclaration = async (): Promise<ChatDeclaration> => {
    const session = requireSession();
    try {
        const { data } = await agent.com.atproto.repo.getRecord({ repo: session.did, collection: 'chat.bsky.actor.declaration', rkey: 'self' });
        const value = data.value as { allowIncoming?: ChatAudience; allowGroupInvites?: ChatAudience };
        return { allowIncoming: value?.allowIncoming ?? 'following', allowGroupInvites: value?.allowGroupInvites ?? value?.allowIncoming ?? 'following' };
    } catch (e) {
        if (isRecordNotFound(e)) {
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

// -- More actor preferences -------------------------------------------------

/** Following feed: hide replies with fewer likes than this (0 = off). */
export const setHideRepliesByLikeCount = async (count: number) => {
    requireSession();
    await agent.setFeedViewPrefs('home', { hideRepliesByLikeCount: count > 0 ? count : undefined });
};

export const setBirthDate = async (birthDate: string) => { requireSession(); await agent.setPersonalDetails({ birthDate }); };

export const setInterests = async (tags: string[]) => { requireSession(); await agent.setInterestsPref({ tags }); };

export const toggleHideLiveEvents = async () => { requireSession(); await agent.updateLiveEventPreferences({ type: 'toggleHideAllFeeds' }); };

/** Topics Bluesky uses to suggest feeds and accounts (same list as the official app). */
export const INTEREST_TAGS: { id: string; label: string }[] = [
    { id: 'animals', label: 'Animals' }, { id: 'art', label: 'Art' }, { id: 'books', label: 'Books' },
    { id: 'comedy', label: 'Comedy' }, { id: 'comics', label: 'Comics' }, { id: 'culture', label: 'Culture' },
    { id: 'dev', label: 'Software Dev' }, { id: 'education', label: 'Education' }, { id: 'finance', label: 'Finance' },
    { id: 'food', label: 'Food' }, { id: 'gaming', label: 'Video Games' }, { id: 'journalism', label: 'Journalism' },
    { id: 'movies', label: 'Movies' }, { id: 'music', label: 'Music' }, { id: 'nature', label: 'Nature' },
    { id: 'news', label: 'News' }, { id: 'pets', label: 'Pets' }, { id: 'photography', label: 'Photography' },
    { id: 'politics', label: 'Politics' }, { id: 'science', label: 'Science' }, { id: 'sports', label: 'Sports' },
    { id: 'tech', label: 'Tech' }, { id: 'tv', label: 'TV' }, { id: 'writers', label: 'Writers' },
];

// -- Moderation services (labelers) ---------------------------------------

/** Bluesky's own moderation service: always on, can't be removed. */
export const BSKY_LABELER_DID = 'did:plc:ar7c4by46qjdydhdevvrndac';

export const fetchLabelers = async (dids: string[]) => {
    requireSession();
    if (dids.length === 0) return [];
    const res = await agent.app.bsky.labeler.getServices({ dids, detailed: true });
    return res.data.views as AppBskyLabelerDefs.LabelerViewDetailed[];
};

export const addLabeler = async (did: string) => { requireSession(); await agent.addLabeler(did); };
export const removeLabeler = async (did: string) => { requireSession(); await agent.removeLabeler(did); };
export const setLabelerLabelPref = async (labelerDid: string, label: string, visibility: LabelVisibility) => {
    requireSession();
    await agent.setContentLabelPref(label, visibility, labelerDid);
};

/** Finds a moderation service by handle (e.g. "moderation.example.com") or DID. */
export const findLabeler = async (handleOrDid: string) => {
    requireSession();
    const input = handleOrDid.trim().replace(/^@/, '');
    const did = input.startsWith('did:') ? input : (await agent.resolveHandle({ handle: input })).data.did;
    const res = await agent.app.bsky.labeler.getServices({ dids: [did], detailed: true });
    return (res.data.views[0] as AppBskyLabelerDefs.LabelerViewDetailed | undefined) ?? null;
};

// -- Muted / blocked accounts and moderation lists --------------------------

export const fetchMutedAccounts = async () => { requireSession(); return (await agent.app.bsky.graph.getMutes({ limit: 100 })).data.mutes; };
export const fetchBlockedAccounts = async () => { requireSession(); return (await agent.app.bsky.graph.getBlocks({ limit: 100 })).data.blocks; };
export const fetchMutedLists = async () => { requireSession(); return (await agent.app.bsky.graph.getListMutes({ limit: 100 })).data.lists; };
export const fetchBlockedLists = async () => { requireSession(); return (await agent.app.bsky.graph.getListBlocks({ limit: 100 })).data.lists; };

export const unmuteAccount = async (did: string) => { requireSession(); await agent.unmute(did); };
export const unblockAccount = async (blockUri: string) => {
    const session = requireSession();
    const rkey = blockUri.split('/').pop()!;
    await agent.app.bsky.graph.block.delete({ repo: session.did, rkey });
};
export const unmuteList = async (uri: string) => { requireSession(); await agent.unmuteModList(uri); };
export const unblockList = async (uri: string) => { requireSession(); await agent.unblockModList(uri); };

// -- Activity subscriptions ("notify me when they post") --------------------

export type SubscriptionAudience = 'followers' | 'mutuals' | 'none';

/** Who may subscribe to your posts. No record = "followers" (Bluesky's default). */
export const fetchActivityDeclaration = async (): Promise<SubscriptionAudience> => {
    const session = requireSession();
    try {
        const { data } = await agent.com.atproto.repo.getRecord({ repo: session.did, collection: 'app.bsky.notification.declaration', rkey: 'self' });
        return ((data.value as { allowSubscriptions?: SubscriptionAudience })?.allowSubscriptions ?? 'followers');
    } catch (e) {
        if (isRecordNotFound(e)) return 'followers';
        throw e;
    }
};

export const saveActivityDeclaration = async (allowSubscriptions: SubscriptionAudience) => {
    const session = requireSession();
    await agent.com.atproto.repo.putRecord({
        repo: session.did, collection: 'app.bsky.notification.declaration', rkey: 'self',
        record: { $type: 'app.bsky.notification.declaration', allowSubscriptions },
    });
    return allowSubscriptions;
};

export const fetchActivitySubscriptions = async () => {
    requireSession();
    return (await agent.app.bsky.notification.listActivitySubscriptions({ limit: 100 })).data.subscriptions;
};

export const setActivitySubscription = async (did: string, subscription: { post: boolean; reply: boolean }) => {
    requireSession();
    await agent.app.bsky.notification.putActivitySubscription({ subject: did, activitySubscription: subscription });
};

// -- Profile: visibility to logged-out users ---------------------------------

const NO_UNAUTHENTICATED = '!no-unauthenticated';

/** True when the profile asks apps not to show it to people who aren't signed in. */
export const fetchHiddenFromLoggedOut = async (): Promise<boolean> => {
    const session = requireSession();
    try {
        const { data } = await agent.com.atproto.repo.getRecord({ repo: session.did, collection: 'app.bsky.actor.profile', rkey: 'self' });
        const labels = (data.value as { labels?: { values?: { val: string }[] } })?.labels?.values ?? [];
        return labels.some((l) => l.val === NO_UNAUTHENTICATED);
    } catch (e) {
        if (isRecordNotFound(e)) return false;
        throw e;
    }
};

export const setHiddenFromLoggedOut = async (hidden: boolean) => {
    requireSession();
    await agent.upsertProfile((existing) => {
        const profile = { ...(existing ?? {}) };
        const labels = profile.labels as { values?: { val: string }[] } | undefined;
        const others = (labels?.values ?? []).filter((l) => l.val !== NO_UNAUTHENTICATED);
        const values = hidden ? [...others, { val: NO_UNAUTHENTICATED }] : others;
        profile.labels = values.length ? { $type: 'com.atproto.label.defs#selfLabels' as const, values } : undefined;
        return profile;
    });
};

// -- Account: two-factor sign-in by email, data export ----------------------

export type AccountStatus = { email?: string; emailConfirmed: boolean; emailAuthFactor: boolean };

export const fetchAccountStatus = async (): Promise<AccountStatus> => {
    requireSession();
    const { data } = await agent.com.atproto.server.getSession();
    return { email: data.email, emailConfirmed: !!data.emailConfirmed, emailAuthFactor: !!data.emailAuthFactor };
};

/** Step 1 to change email settings: Bluesky emails a code when the email is confirmed. */
export const requestEmailCode = async (): Promise<boolean> => {
    requireSession();
    const { data } = await agent.com.atproto.server.requestEmailUpdate();
    return !!data.tokenRequired;
};

export const setEmailTwoFactor = async (email: string, enabled: boolean, token?: string) => {
    requireSession();
    await agent.com.atproto.server.updateEmail({ email, emailAuthFactor: enabled, token: token || undefined });
};

export const requestEmailConfirmation = async () => { requireSession(); await agent.com.atproto.server.requestEmailConfirmation(); };
export const confirmEmail = async (email: string, token: string) => { requireSession(); await agent.com.atproto.server.confirmEmail({ email, token }); };

/** Your whole repository (posts, likes, follows, profile...) as a CAR file. */
export const exportRepository = async (): Promise<Blob> => {
    const session = requireSession();
    const { data } = await agent.com.atproto.sync.getRepo({ did: session.did });
    return new Blob([data as BlobPart], { type: 'application/vnd.ipld.car' });
};
