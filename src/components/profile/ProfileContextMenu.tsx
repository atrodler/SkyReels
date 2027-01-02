import { SheetGrip } from '../shared/SheetGrip';
import { NeedsAccount } from '../shared/NeedsAccount';
import React, { useState, useEffect, useRef } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { Icons, type IconType } from '../../constants';
import { User } from '../../types';
import { muteUser, blockUser } from '../../services/atp';
import { unmuteAccount, unblockAccount } from '../../services/preferences';
import { useQueryClient } from '@tanstack/react-query';
import { preferenceKeys } from '../../hooks/usePreferences';
import { queryKeys } from '../../hooks/useQueries';
import { hideAuthorNow, showAuthorAgain } from '../../utils/sessionHides';
import { useStoreSetters } from '../../store/useAppStore';
import { notify } from '../../services/notices';
interface ProfileContextMenuProps {
    isOpen: boolean;
    onClose: () => void;
    user: User | null;
    /** "Search posts": Search with `from:handle`, that account's posts. */
    onSearchPosts?: (query: string) => void;
}

const ProfileActionItem: React.FC<{
    icon?: IconType,
    label: React.ReactNode,
    onClick?: () => void,
    subLabel?: string,
    danger?: boolean
}> = ({ icon: Icon, label, onClick, subLabel, danger }) => (
    <button
        onClick={onClick}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10 transition-all group border-b border-white/5 last:border-0 active:scale-[0.99]"
    >
        <div className="flex items-center gap-3 min-w-0">
            {Icon && <Icon size={16} className={`flex-shrink-0 transition-colors ${danger ? 'text-red-500/70 group-hover:text-red-500' : 'text-zinc-500 group-hover:text-white'}`} />}
            <div className="text-left min-w-0">
                <div className={`text-[12.5px] font-bold transition-colors truncate ${danger ? 'text-red-500' : 'text-zinc-200 group-hover:text-white'}`}>
                    {label}
                </div>
                {subLabel && <div className="text-[9.5px] text-zinc-500 font-medium mt-0.5 truncate max-w-[200px]">{subLabel}</div>}
            </div>
        </div>
        <Icons.ChevronRight size={12} className={`opacity-20 group-hover:opacity-100 transition-all ${danger ? 'text-red-500' : 'text-white'}`} />
    </button>
);

/** The ⋯ menu of a profile (full profile and profile card). Comments have their own menu
 *  (CommentDrawer). Mute / block show the account's real state and undo it. */
const ProfileContextMenu: React.FC<ProfileContextMenuProps> = ({ isOpen, onClose, user, onSearchPosts }) => {
    const { setReportTarget, setMembershipTarget } = useStoreSetters();
    const queryClient = useQueryClient();
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    /** Muted / blocked as changed here (the profile object on screen keeps the state it was read with). */
    const [state, setState] = useState<{ did?: string; muted: boolean; blocking?: string }>({ muted: false });
    const drawerRef = useRef(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            if (user && state.did !== user.id) setState({ did: user.id, muted: !!user.viewer?.muted, blocking: user.viewer?.blocking });
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => {
                setIsRendered(false);
            }, 400); // 400ms
        }
        return () => clearTimeout(timeout);
    }, [isOpen, user?.id]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    const showFeedback = (msg: string, close = true) => {
        notify(msg);
        if (close) onClose();
    };

    if (!isRendered || !user) return null;
    const handle = user.handle.replace('@', '');

    /** After a change: the profile and Settings' lists read it again from Bluesky. */
    const refresh = (list: 'mute' | 'block') => {
        queryClient.invalidateQueries({ queryKey: queryKeys.profile(user.id) });
        queryClient.invalidateQueries({ queryKey: queryKeys.profile(handle) });
        queryClient.invalidateQueries({ queryKey: list === 'mute' ? preferenceKeys.mutedAccounts() : preferenceKeys.blockedAccounts() });
    };

    const handleMuteAction = async () => {
        try {
            if (state.muted) {
                await unmuteAccount(user.id);
                setState(s => ({ ...s, muted: false }));
                if (!state.blocking) showAuthorAgain(user.id);
                showFeedback(`@${handle} unmuted`);
            } else {
                if (!(await muteUser(user.id))) throw new Error('mute');
                setState(s => ({ ...s, muted: true }));
                hideAuthorNow(user.id);
                showFeedback(`@${handle} muted`);
            }
            refresh('mute');
        } catch {
            showFeedback(state.muted ? 'Failed to unmute account' : 'Failed to mute account', false);
        }
    };

    const handleBlockAction = async () => {
        try {
            if (state.blocking) {
                await unblockAccount(state.blocking);
                setState(s => ({ ...s, blocking: undefined }));
                if (!state.muted) showAuthorAgain(user.id);
                showFeedback(`@${handle} unblocked`);
            } else {
                const uri = await blockUser(user.id);
                if (!uri) throw new Error('block');
                setState(s => ({ ...s, blocking: uri }));
                hideAuthorNow(user.id);
                showFeedback(`@${handle} blocked`);
            }
            refresh('block');
        } catch {
            showFeedback(state.blocking ? 'Failed to unblock account' : 'Failed to block account', false);
        }
    };

    const handleReportAction = () => {
        setReportTarget({ kind: 'account', subject: { kind: 'account', did: user.id }, preview: { name: user.displayName || handle, avatarUrl: user.avatarUrl, text: `@${handle}` } });
        onClose();
    };

    const handleSearchPosts = () => {
        onClose();
        onSearchPosts?.(`from:${handle}`);
    };

    return (
        <div className="sheet-place absolute inset-0 z-[930] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />

            <div
                ref={drawerRef}
                role="dialog"
                aria-label="Profile options"
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col max-h-[90vh]`}
            >
                <SheetGrip space={24} />

                <div className="overflow-y-auto no-scrollbar px-4 pb-[max(40px,calc(16px+var(--sab)))] desk:pb-[18px] space-y-2 pt-1">
                    <div className="bg-white/5 rounded-2xl overflow-hidden border border-white/5">
                        <ProfileActionItem icon={Icons.Search} label="Search posts" onClick={handleSearchPosts} />
                    </div>

                    <NeedsAccount reason="any"><div className="bg-white/5 rounded-2xl overflow-hidden border border-white/5">
                        <ProfileActionItem icon={Icons.Sparkles} label="Add to starter packs" onClick={() => { setMembershipTarget({ kind: 'packs', user }); onClose(); }} />
                        <ProfileActionItem icon={Icons.ListPlus} label="Add to lists" onClick={() => { setMembershipTarget({ kind: 'lists', user }); onClose(); }} />
                    </div></NeedsAccount>

                    <NeedsAccount reason="moderate"><div className="bg-white/5 rounded-2xl overflow-hidden border border-white/5">
                        <ProfileActionItem icon={Icons.MicOff} label={state.muted ? 'Unmute account' : 'Mute account'} onClick={handleMuteAction} />
                        <ProfileActionItem icon={Icons.UserX} label={state.blocking ? 'Unblock account' : 'Block account'} danger onClick={handleBlockAction} />
                        <ProfileActionItem icon={Icons.Flag} label="Report account" danger onClick={handleReportAction} />
                    </div></NeedsAccount>
                </div>
            </div>
        </div>
    );
};

export default ProfileContextMenu;
