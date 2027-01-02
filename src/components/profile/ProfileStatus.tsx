import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Icons, type IconType } from '../../constants';
import { User } from '../../types';
import type { AppBskyGraphDefs } from '@atproto/api';
import type { LibraryList } from '../../services/atp';
import { unmuteAccount, unblockAccount } from '../../services/preferences';
import { preferenceKeys } from '../../hooks/usePreferences';
import { queryKeys } from '../../hooks/useQueries';
import { showAuthorAgain } from '../../utils/sessionHides';
import { askToSignIn } from '../../services/signIn';
import { notify } from '../../services/notices';

/*
 * What a profile says when it can't be seen as usual (owner 2026-12-18, docs/history/design/round-12-18/profile-status.png):
 * deactivated or suspended (Bluesky refuses the profile), a block either way (no posts can be seen), or muted
 * (the posts still show, with an amber strip above them). Through a moderation list the line names the list
 * and its button opens it, since only the list can be changed.
 */

type Kind = 'deactivated' | 'suspended' | 'signedInOnly' | 'blocking' | 'blockedBy' | 'muted';
interface ProfileStatus {
    kind: Kind;
    /** The moderation list that mutes / blocks them, when it is a list and not me. */
    list?: AppBskyGraphDefs.ListViewBasic & { creator?: { handle?: string } };
}

/** Why a profile is hidden or flagged, or null when it shows as usual. My own profile never is. */
export const profileStatusOf = (user: User | null | undefined, isMe = false): ProfileStatus | null => {
    if (!user || isMe) return null;
    if (user.accountStatus) return { kind: user.accountStatus };
    const v = user.viewer;
    if (!v) return null;
    if (v.blocking || v.blockingByList) return { kind: 'blocking', list: v.blocking ? undefined : v.blockingByList };
    if (v.blockedBy) return { kind: 'blockedBy' };
    if (v.muted) return { kind: 'muted', list: v.mutedByList };
    return null;
};

/** Hidden: no posts, no tabs (everything but a mute). */
export const hidesPosts = (s: ProfileStatus | null) => !!s && s.kind !== 'muted';
/** How ProfileSummary shows the counts. */
export const statsModeOf = (s: ProfileStatus | null): 'shown' | 'dashes' | 'none' =>
    !s || s.kind === 'muted' ? 'shown' : s.kind === 'deactivated' || s.kind === 'suspended' || s.kind === 'signedInOnly' ? 'none' : 'dashes';

/** The list as ListInfoDrawer opens it. */
const asLibraryList = (l: NonNullable<ProfileStatus['list']>) => ({
    uri: l.uri, name: l.name, avatar: l.avatar, count: l.listItemCount ?? 0, creatorHandle: l.creator?.handle ?? '', purpose: 'mod' as const,
});

/** Unmute / unblock right here; afterwards the profile and Settings' lists are read again. */
export const useUndoStatus = (user: User) => {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const handle = (user.handle || '').replace('@', '');
    const refresh = (list: 'mute' | 'block') => {
        queryClient.invalidateQueries({ queryKey: queryKeys.profile(user.id) });
        if (handle) queryClient.invalidateQueries({ queryKey: queryKeys.profile(handle) });
        queryClient.invalidateQueries({ queryKey: list === 'mute' ? preferenceKeys.mutedAccounts() : preferenceKeys.blockedAccounts() });
    };
    const run = async (list: 'mute' | 'block', action: () => Promise<unknown>, done: string, failed: string) => {
        if (busy) return;
        setBusy(true);
        try {
            await action();
            showAuthorAgain(user.id);
            notify(done);
            refresh(list);
        } catch { notify(failed); }
        finally { setBusy(false); }
    };
    return {
        busy,
        unblock: () => user.viewer?.blocking && run('block', () => unblockAccount(user.viewer!.blocking!), `@${handle} unblocked`, 'Failed to unblock account'),
        unmute: () => run('mute', () => unmuteAccount(user.id), `@${handle} unmuted`, 'Failed to unmute account'),
    };
};

const TEXT: Record<Exclude<Kind, 'muted'>, { icon: IconType; tone: string; title: string; body: string }> = {
    deactivated: { icon: Icons.Moon, tone: 'bg-white/10 text-gray-300', title: 'This account is deactivated', body: 'Its owner turned it off for now. It may come back; its posts are hidden until then.' },
    suspended: { icon: Icons.ShieldX, tone: 'bg-red-500/15 text-red-400', title: 'This account is suspended', body: "Bluesky's moderation took it down for breaking the rules. Its posts can't be seen." },
    signedInOnly: { icon: Icons.Lock, tone: 'bg-white/10 text-gray-300', title: 'Only for people signed in', body: 'This person asks Bluesky not to show their profile and posts to people without an account.' },
    blocking: { icon: Icons.Ban, tone: 'bg-red-500/15 text-red-400', title: 'You blocked this account', body: "You don't see each other's posts, and they can't reply to you or follow you." },
    blockedBy: { icon: Icons.Ban, tone: 'bg-white/10 text-gray-300', title: 'This account blocked you', body: "You can't see its posts or interact with it." },
};

/** The glass card in place of the posts (all kinds but a mute). `compact`: the profile card's smaller one. */
export const ProfileStatusCard: React.FC<{ status: ProfileStatus; user: User; compact?: boolean; onOpenList?: (list: LibraryList) => void }> = ({ status, user, compact, onOpenList }) => {
    const { busy, unblock } = useUndoStatus(user);
    if (status.kind === 'muted') return null;
    const t = TEXT[status.kind];
    const Icon = t.icon;
    const byList = status.kind === 'blocking' && status.list;
    const title = byList ? <>Blocked by the list <span className="italic">{status.list!.name}</span></> : t.title;
    const button = status.kind === 'signedInOnly' ? { label: 'Sign in', run: () => askToSignIn('any') } : status.kind !== 'blocking' ? null
        : byList ? { label: 'Open list', run: () => onOpenList?.(asLibraryList(status.list!)) }
        : { label: 'Unblock', run: unblock };
    return (
        <div
            data-profile-status={status.kind}
            className={`flex flex-col items-center text-center bg-zinc-900/70 backdrop-blur-md border border-white/10 ${compact ? 'rounded-2xl px-4 py-4 gap-1.5' : 'rounded-[22px] px-6 py-6 gap-2'}`}
        >
            <div className={`${compact ? 'w-9 h-9' : 'w-12 h-12'} rounded-full flex items-center justify-center ${t.tone}`}>
                <Icon size={compact ? 16 : 20} />
            </div>
            <h3 className={`${compact ? 'text-[14px] mt-1' : 'text-[17px] mt-2'} font-black text-white leading-tight`}>{title}</h3>
            <p className={`${compact ? 'text-[11px]' : 'text-[12.5px]'} text-gray-400 leading-snug max-w-[280px]`}>{t.body}</p>
            {button && (!byList || onOpenList) && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={button.run}
                    className={`${compact ? 'mt-1.5 h-8 px-5 text-[12px]' : 'mt-3 h-10 px-6 text-[13px]'} rounded-full bg-white text-black font-bold active:scale-95 transition-transform disabled:opacity-60`}
                >
                    {button.label}
                </button>
            )}
        </div>
    );
};

/** A muted profile: a strip above its posts, which still show. */
export const MutedStrip: React.FC<{ status: ProfileStatus; user: User; onOpenList?: (list: LibraryList) => void }> = ({ status, user, onOpenList }) => {
    const { busy, unmute } = useUndoStatus(user);
    if (status.kind !== 'muted') return null;
    const list = status.list;
    return (
        <div data-profile-status="muted" className="flex items-center gap-2.5 h-11 pl-3.5 pr-1.5 rounded-2xl bg-amber-500/10 border border-amber-400/30">
            <Icons.VolumeX size={15} className="text-amber-400 flex-shrink-0" />
            <span className="flex-1 min-w-0 truncate text-[12px] font-bold text-amber-300">
                {list ? <>Muted by the list <span className="italic">{list.name}</span></> : 'You muted this account'}
            </span>
            {(!list || onOpenList) && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={list ? () => onOpenList?.(asLibraryList(list)) : unmute}
                    className="h-8 px-4 rounded-full bg-white text-black text-[12px] font-bold flex-shrink-0 active:scale-95 transition-transform disabled:opacity-60"
                >
                    {list ? 'Open list' : 'Unmute'}
                </button>
            )}
        </div>
    );
};
