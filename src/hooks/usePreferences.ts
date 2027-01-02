import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { DEFAULT_LABEL_SETTINGS, type BskyPreferences, type ModerationOpts } from '@atproto/api';
import type { Post } from '../types';
import { agent, applyLabelers, isSignedOut } from '../services/atp';
import {
    BSKY_LABELER_DID, fetchPreferences, fetchNotificationPreferences, fetchChatNotificationPreferences, fetchChatDeclaration,
    fetchViewCountPrefs, setShowViewCounts, type ViewCountPrefs,
    saveNotificationPreferences, saveChatNotificationPreference, saveChatDeclaration,
    type NotificationPrefs, type ChatNotificationPrefs, type ChatDeclaration,
} from '../services/preferences';

/** Per account: a switch reloads the page, but the persisted cache survives it. */
const did = () => agent.did ?? 'none';

const SETTINGS_STALE_MS = 60_000;

export const preferenceKeys = {
    preferences: () => ['preferences', did()] as const,
    viewCounts: () => ['viewCounts', did()] as const,
    notifications: () => ['notificationPreferences', did()] as const,
    chatNotifications: () => ['chatNotificationPreferences', did()] as const,
    chatDeclaration: () => ['chatDeclaration', did()] as const,
    activityDeclaration: () => ['activityDeclaration', did()] as const,
    hiddenFromLoggedOut: () => ['hiddenFromLoggedOut', did()] as const,
    hiddenFromAlgorithms: () => ['hiddenFromAlgorithms', did()] as const,
    accountStatus: () => ['accountStatus', did()] as const,
    mutedAccounts: () => ['mutedAccounts', did()] as const,
    blockedAccounts: () => ['blockedAccounts', did()] as const,
    moderationLists: () => ['moderationLists', did()] as const,
    activitySubscriptions: () => ['activitySubscriptions', did()] as const,
    labelers: (dids: string[]) => ['labelers', did(), dids.join(',')] as const,
};

/** A setting read from Bluesky (re-read each time Settings opens it). */
export const useSettingQuery = <T,>(queryKey: readonly unknown[], queryFn: () => Promise<T>, enabled = true) => useQuery({
    queryKey,
    queryFn,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.did,
    retry: 2,
});

/**
 * Saves a setting and updates the cached value at once (`optimistic`); on
 * failure the old value comes back. The query is read again afterwards.
 */
export const useSettingMutation = <T, V>(queryKey: () => readonly unknown[], run: (value: V) => Promise<unknown>, optimistic?: (current: T | undefined, value: V) => T) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: run,
        onMutate: async (value: V) => {
            const key = queryKey();
            await queryClient.cancelQueries({ queryKey: key });
            const previous = queryClient.getQueryData<T>(key);
            if (optimistic) queryClient.setQueryData(key, optimistic(previous, value));
            return { previous };
        },
        onError: (_e, _v, context) => { if (context) queryClient.setQueryData(queryKey(), context.previous); },
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKey() }),
    });
};


/** All app.bsky.actor preferences (feeds, moderation, threads, muted words...). */
export const usePreferencesQuery = (enabled = true) => useQuery({
    queryKey: preferenceKeys.preferences(),
    queryFn: fetchPreferences,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.did,
    retry: 2,
});

/**
 * Changes one or more preferences on Bluesky. `optimistic` updates the screen
 * at once; whatever happens, the real stored preferences are read back after.
 */
export const usePreferencesMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ run }: { run: () => Promise<unknown>; optimistic?: (prefs: BskyPreferences) => BskyPreferences }) => run(),
        onMutate: async ({ optimistic }) => {
            const key = preferenceKeys.preferences();
            await queryClient.cancelQueries({ queryKey: key });
            const previous = queryClient.getQueryData<BskyPreferences>(key);
            if (previous && optimistic) queryClient.setQueryData(key, optimistic(previous));
            return { previous };
        },
        onError: (_e, _vars, context) => {
            if (context?.previous) queryClient.setQueryData(preferenceKeys.preferences(), context.previous);
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: preferenceKeys.preferences() }),
    });
};

export const useNotificationPreferencesQuery = (enabled = true) => useQuery({
    queryKey: preferenceKeys.notifications(),
    queryFn: fetchNotificationPreferences,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.did,
    retry: 2,
});

export const useNotificationPreferenceMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (changes: Record<string, { include?: string; list?: boolean; push?: boolean }>) => saveNotificationPreferences(changes),
        onMutate: async (changes) => {
            const qk = preferenceKeys.notifications();
            await queryClient.cancelQueries({ queryKey: qk });
            const previous = queryClient.getQueryData<NotificationPrefs>(qk);
            if (previous) queryClient.setQueryData(qk, { ...previous, ...Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, { ...previous[key], ...value }])) });
            return { previous };
        },
        onError: (_e, _v, context) => { if (context?.previous) queryClient.setQueryData(preferenceKeys.notifications(), context.previous); },
        onSuccess: (prefs) => queryClient.setQueryData(preferenceKeys.notifications(), prefs),
    });
};

export const useChatNotificationPreferencesQuery = (enabled = true) => useQuery({
    queryKey: preferenceKeys.chatNotifications(),
    queryFn: fetchChatNotificationPreferences,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.did,
    retry: 2,
});

export const useChatNotificationPreferenceMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ key, value }: { key: 'chat' | 'chatRequest'; value: { include: string; push: boolean } }) => saveChatNotificationPreference(key, value),
        onMutate: async ({ key, value }) => {
            const qk = preferenceKeys.chatNotifications();
            await queryClient.cancelQueries({ queryKey: qk });
            const previous = queryClient.getQueryData<ChatNotificationPrefs>(qk);
            if (previous) queryClient.setQueryData(qk, { ...previous, [key]: value });
            return { previous };
        },
        onError: (_e, _v, context) => { if (context?.previous) queryClient.setQueryData(preferenceKeys.chatNotifications(), context.previous); },
        onSuccess: (prefs) => queryClient.setQueryData(preferenceKeys.chatNotifications(), prefs),
    });
};

/** Push for chats and message requests, both at once. */
export const useChatPushMutation = () => {
    const queryClient = useQueryClient();
    const qk = preferenceKeys.chatNotifications;
    return useMutation({
        mutationFn: async (on: boolean) => {
            const now = await fetchChatNotificationPreferences();
            await saveChatNotificationPreference('chat', { ...now.chat, push: on });
            return saveChatNotificationPreference('chatRequest', { ...now.chatRequest, push: on });
        },
        onMutate: async (on) => {
            await queryClient.cancelQueries({ queryKey: qk() });
            const previous = queryClient.getQueryData<ChatNotificationPrefs>(qk());
            if (previous) queryClient.setQueryData(qk(), { chat: { ...previous.chat, push: on }, chatRequest: { ...previous.chatRequest, push: on } });
        },
        onError: () => queryClient.invalidateQueries({ queryKey: qk() }),
        onSuccess: (prefs) => queryClient.setQueryData(qk(), prefs),
    });
};

export const useChatDeclarationQuery = (enabled = true) => useQuery({
    queryKey: preferenceKeys.chatDeclaration(),
    queryFn: fetchChatDeclaration,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.did,
    retry: 2,
});

export const useChatDeclarationMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (changes: Partial<ChatDeclaration>) => {
            const current = queryClient.getQueryData<ChatDeclaration>(preferenceKeys.chatDeclaration())
                ?? { allowIncoming: 'following', allowGroupInvites: 'following' };
            return saveChatDeclaration(current, changes);
        },
        onMutate: async (changes) => {
            const qk = preferenceKeys.chatDeclaration();
            await queryClient.cancelQueries({ queryKey: qk });
            const previous = queryClient.getQueryData<ChatDeclaration>(qk);
            if (previous) queryClient.setQueryData(qk, { ...previous, ...changes });
            return { previous };
        },
        onError: (_e, _v, context) => { if (context?.previous) queryClient.setQueryData(preferenceKeys.chatDeclaration(), context.previous); },
        onSuccess: (next) => queryClient.setQueryData(preferenceKeys.chatDeclaration(), next),
    });
};

/** Without an account: Bluesky's own rules for somebody signed out. Nothing for adults, and not the people who ask not to
 *  be shown to who isn't signed in (`!no-unauthenticated`). */
const SIGNED_OUT_OPTS: ModerationOpts = {
    userDid: undefined,
    prefs: { adultContentEnabled: false, labels: DEFAULT_LABEL_SETTINGS, labelers: [{ did: BSKY_LABELER_DID, labels: {} }], mutedWords: [], hiddenPosts: [] },
    labelDefs: {},
};

/** Options for `moderateLocalPost`: the account's moderation settings plus the
 *  label definitions of any extra moderation services it subscribes to. */
export const useModerationOpts = (enabled = true): ModerationOpts | undefined => {
    const { data: prefs } = usePreferencesQuery(enabled);
    // Ask Bluesky for the labels of every moderation service you subscribe to.
    const labelerDids = prefs?.moderationPrefs.labelers.map(l => l.did).join(',');
    useEffect(() => { if (labelerDids !== undefined) applyLabelers(labelerDids ? labelerDids.split(',') : []); }, [labelerDids]);
    const { data: labelDefs } = useQuery({
        queryKey: ['labelDefinitions', did(), prefs?.moderationPrefs.labelers.map(l => l.did).join(',')],
        queryFn: () => agent.getLabelDefinitions(prefs!),
        enabled: enabled && !!prefs,
        staleTime: 60 * 60_000,
        retry: 1,
    });
    return useMemo(() => isSignedOut() ? SIGNED_OUT_OPTS : prefs ? {
        userDid: agent.did,
        prefs: prefs.moderationPrefs,
        labelDefs: labelDefs ?? {},
    } : undefined, [prefs, labelDefs]);
};

/** Settings → Hide Verification Badges (shared with the official app). */
export const useHideVerificationBadges = (): boolean => {
    const { data } = useQuery({
        queryKey: preferenceKeys.preferences(),
        queryFn: fetchPreferences,
        staleTime: SETTINGS_STALE_MS,
        enabled: !!agent.did,
        retry: 2,
        select: (prefs: BskyPreferences) => !!prefs.verificationPrefs?.hideBadges,
    });
    return !!data;
};

/** "Show views on my posts" (Bluesky's own setting). `enabled`: asked only once there is a number to show. */
export const useViewCountPrefs = (enabled = true) => useSettingQuery(preferenceKeys.viewCounts(), fetchViewCountPrefs, enabled);
export const useShowViewCountsMutation = () => useSettingMutation<ViewCountPrefs, boolean>(preferenceKeys.viewCounts, setShowViewCounts, (now, show) => ({ adult: !!now?.adult, show }));
/** Whether a post is mine and came with its views (Bluesky sends them to nobody else). */
export const hasViews = (post: Post): post is Post & { viewsCount: number } => !!post.viewsCount && post.author.id === agent.did;
/** Whether views are shown at all: false until the setting is known. `any`: there is a number to show. */
export const useShowsViews = (any: boolean): boolean => {
    const { data } = useViewCountPrefs(any);
    return any && !!data?.show && data.adult;
};

const NO_HIDDEN = new Set<string>();
/** Posts hidden with "Hide" (Settings → Hidden Posts), for lists that don't
 *  run the full moderation (profiles, search). Updates as soon as one is hidden or unhidden. */
export const useHiddenPostUris = (): Set<string> => {
    const { data } = useQuery({
        queryKey: preferenceKeys.preferences(),
        queryFn: fetchPreferences,
        staleTime: SETTINGS_STALE_MS,
        enabled: !!agent.did,
        retry: 2,
        select: (prefs: BskyPreferences) => prefs.moderationPrefs.hiddenPosts.join('\n'),
    });
    return useMemo(() => (data ? new Set(data.split('\n')) : NO_HIDDEN), [data]);
};

/** Settings stored on Bluesky are read again every time the app starts: the
 *  copy kept on the device can be older (a change made just before closing,
 *  or in the official app). */
export const isSettingQuery = (queryKey: readonly unknown[]): boolean =>
    Object.values(preferenceKeys).some(key => (key as () => readonly unknown[])()[0] === queryKey[0]);
