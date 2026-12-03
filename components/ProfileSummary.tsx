import React from 'react';
import { Icons, linkifyText } from '../constants';
import UserHandle from './UserHandle';

/** Shared look of the buttons in the profile's action row (44 px squares). */
export const PROFILE_ACTION_BUTTON = 'h-11 w-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex items-center justify-center transition-all active:scale-90 shadow-lg';

interface ProfileSummaryProps {
    displayName: string;
    handle: string;
    avatarUrl: string;
    postsCount: number;
    followers: number;
    following: number;
    bio: string;
    isBioExpanded: boolean;
    onToggleBio: () => void;
    onBioHandleClick?: (handle: string) => void;
    /** The handle pill: identity details (DID, PDS host) open only from here. */
    onOpenIdentity?: () => void;
    onAvatarClick?: (e: React.MouseEvent) => void;
    avatarRef?: React.Ref<HTMLImageElement>;
    onPostsClick?: () => void;
    onFollowersClick?: () => void;
    onFollowingClick?: () => void;
    /** The buttons of the action row (message, follow, links, share...). */
    actions: React.ReactNode;
    /** Below the bio (the profile card adds its identity box here). */
    children?: React.ReactNode;
}

const Stat: React.FC<{ value: number; label: string; onClick?: () => void; last?: boolean }> = ({ value, label, onClick, last }) => (
    <div
        className={`text-center flex-1 ${last ? '' : 'border-r border-white/5'} ${onClick ? 'cursor-pointer hover:bg-white/5 active:bg-white/10 rounded-lg transition-colors' : ''}`}
        onClick={onClick}
    >
        <div className="text-base font-black text-white">{(value || 0).toLocaleString()}</div>
        <div className="text-[9px] uppercase font-bold text-gray-500">{label}</div>
    </div>
);

/**
 * Name, handle pill, avatar, stats, actions and bio of a profile. The profile
 * card (UserCardModal) and the full profile (ProfileTab) both use it, so going
 * from one to the other keeps every element in the same place.
 */
const ProfileSummary: React.FC<ProfileSummaryProps> = ({
    displayName, handle, avatarUrl, postsCount, followers, following, bio,
    isBioExpanded, onToggleBio, onBioHandleClick, onOpenIdentity, onAvatarClick, avatarRef,
    onPostsClick, onFollowersClick, onFollowingClick, actions, children,
}) => {
    const shouldTruncate = bio.length > 140;
    return (
        <div className="flex flex-col">
            {/* Name + avatar on top, stats below */}
            <div className="relative w-full h-[146px] mb-1">
                <div className="absolute top-0 left-0 right-[76px] flex flex-col justify-center items-start text-left">
                    <h2 className="text-2xl font-black text-white leading-tight truncate tracking-tighter w-full">{displayName}</h2>
                    <button
                        onClick={onOpenIdentity}
                        aria-label="Identity details"
                        className="mt-1 transform active:scale-[0.95] inline-flex items-center gap-1 cursor-pointer group hover:opacity-80 transition-opacity origin-left"
                    >
                        <UserHandle handle={handle} /><Icons.ChevronRight size={12} className="text-white/30 group-hover:text-white/60 transition-colors" />
                    </button>
                </div>

                <div className="absolute top-[76px] left-0 w-full">
                    <div className="flex items-center justify-between bg-white/5 rounded-2xl p-2.5 border border-white/5 shadow-inner h-[58px]">
                        <Stat value={postsCount} label="Posts" onClick={onPostsClick} />
                        <Stat value={followers} label="Followers" onClick={onFollowersClick} />
                        <Stat value={following} label="Following" onClick={onFollowingClick} last />
                    </div>
                </div>

                <div className="absolute top-0 right-0 w-16 h-16">
                    <div
                        className="w-full h-full rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 shadow-xl overflow-hidden active:scale-95 transition-transform cursor-pointer"
                        onClick={onAvatarClick}
                    >
                        <img ref={avatarRef} src={avatarUrl} className="w-full h-full rounded-full object-cover bg-black" alt={displayName} />
                    </div>
                </div>
            </div>

            <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">{actions}</div>

                <div className="px-1 mt-1">
                    <p className={`text-[13px] text-gray-300 leading-relaxed font-medium ${isBioExpanded ? '' : 'line-clamp-3'}`}>
                        {linkifyText(bio, onBioHandleClick)}
                    </p>
                    {shouldTruncate && (
                        <button
                            onClick={onToggleBio}
                            className="text-[11px] font-bold text-gray-500 hover:text-white mt-1 uppercase tracking-wide flex items-center gap-1"
                        >
                            {isBioExpanded ? 'Show less' : 'Show more'}
                            <Icons.ChevronDown size={10} className={`transition-transform ${isBioExpanded ? 'rotate-180' : ''}`} />
                        </button>
                    )}
                </div>

                {children}
            </div>
        </div>
    );
};

export default ProfileSummary;
