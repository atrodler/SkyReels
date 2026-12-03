import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { BskyPreferences, ModerationOpts } from '@atproto/api';
import { agent } from '../services/atp';
import {
    fetchPreferences, fetchNotificationPreferences, fetchChatNotificationPreferences, fetchChatDeclaration,
    saveNotificationPreference, saveChatNotificationPreference, saveChatDeclaration,
    type NotificationPrefs, type ChatNotificationPrefs, type ChatDeclaration,
} from '../services/preferences';

/** Per account: a switch reloads the page, but the persisted cache survives it. */
const did = () => agent.session?.did ?? 'none';

export const preferenceKeys = {
    preferences: () => ['preferences', did()] as const,
    notifications: () => ['notificationPreferences', did()] as const,
    chatNotifications: () => ['chatNotificationPreferences', did()] as const,
    chatDeclaration: () => ['chatDeclaration', did()] as const,
};

const SETTINGS_STALE_MS = 60_000;

/** All app.bsky.actor preferences (feeds, moderation, threads, muted words...). */
export const usePreferencesQuery = (enabled = true) => useQuery({
    queryKey: preferenceKeys.preferences(),
    queryFn: fetchPreferences,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.session,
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
    enabled: enabled && !!agent.session,
    retry: 2,
});

export const useNotificationPreferenceMutation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ key, value }: { key: string; value: { include?: string; list?: boolean; push?: boolean } }) => saveNotificationPreference(key, value),
        onMutate: async ({ key, value }) => {
            const qk = preferenceKeys.notifications();
            await queryClient.cancelQueries({ queryKey: qk });
            const previous = queryClient.getQueryData<NotificationPrefs>(qk);
            if (previous) queryClient.setQueryData(qk, { ...previous, [key]: { ...previous[key], ...value } });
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
    enabled: enabled && !!agent.session,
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

export const useChatDeclarationQuery = (enabled = true) => useQuery({
    queryKey: preferenceKeys.chatDeclaration(),
    queryFn: fetchChatDeclaration,
    staleTime: SETTINGS_STALE_MS,
    enabled: enabled && !!agent.session,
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

/** Options for `moderateLocalPost`: the account's moderation settings plus the
 *  label definitions of any extra moderation services it subscribes to. */
export const useModerationOpts = (enabled = true): ModerationOpts | undefined => {
    const { data: prefs } = usePreferencesQuery(enabled);
    const { data: labelDefs } = useQuery({
        queryKey: ['labelDefinitions', did(), prefs?.moderationPrefs.labelers.map(l => l.did).join(',')],
        queryFn: () => agent.getLabelDefinitions(prefs!),
        enabled: enabled && !!prefs,
        staleTime: 60 * 60_000,
        retry: 1,
    });
    return useMemo(() => prefs ? {
        userDid: agent.session?.did,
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
        enabled: !!agent.session,
        retry: 2,
        select: (prefs: BskyPreferences) => !!prefs.verificationPrefs?.hideBadges,
    });
    return !!data;
};
