import type { Tick } from '../../utils/verification';
import React from 'react';
import { Icons, linkifyText } from '../../constants';
import UserHandle from '../shared/UserHandle';
import type { ProfileLink } from '../../types';
import { ProfileLinkChips } from './ProfileLinkParts';

/** Shared look of the buttons in the profile's action row: compact 32 px squares (owner 2026-12-08). */
export const PROFILE_ACTION_BUTTON = 'h-8 w-8 flex-shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex items-center justify-center transition-all active:scale-90';
/** Size of the icons in those buttons. */
export const PROFILE_ACTION_ICON = 16;
/** The wide button of the row (Follow / Following / Edit profile), as tall as the squares. */
export const profileMainButton = (filled: boolean) =>
    `h-8 flex-1 rounded-xl font-bold text-[12px] active:scale-95 transition-all ${filled ? 'bg-white text-black' : 'bg-white/10 text-white border border-white/20'}`;

interface ProfileSummaryProps {
    displayName: string;
    handle: string;
    did: string;
    /** The blue tick on the handle pill. */
    tick?: Tick;
    /** The robot on it: an automated account. */
    isBot?: boolean;
    avatarUrl: string;
    postsCount: number;
    followers: number;
    following: number;
    bio: string;
    isBioExpanded: boolean;
    onToggleBio: () => void;
    onBioHandleClick?: (handle: string) => void;
    onBioTagClick?: (tag: string) => void;
    /** The handle pill: identity details (DID, PDS host) open only from here. */
    onOpenIdentity?: () => void;
    onAvatarClick?: (e: React.MouseEvent) => void;
    /** The photo wears a small arrow: it opens the full profile. */
    opensProfile?: boolean;
    avatarRef?: React.Ref<HTMLImageElement>;
    onPostsClick?: () => void;
    onFollowersClick?: () => void;
    onFollowingClick?: () => void;
    /** The buttons of the action row (message, follow, links, share...). */
    actions: React.ReactNode;
    /** Bluesky's profile links, as chips under the bio (design "A", owner 2026-12-20). */
    profileLinks?: ProfileLink[];
    /** Below the bio (the profile card adds its identity box here). */
    children?: React.ReactNode;
    /** The full profile (owner 2026-12-14): the handle pill is in the top bar, so the first line is only the name. */
    pillInBar?: boolean;
    /** 'dashes': counts shown as "—" and not tappable (a block between us); 'none': no stats box at all (a
     *  deactivated or suspended account). ProfileStatus decides. */
    stats?: 'shown' | 'dashes' | 'none';
    /** A big screen's full profile (docs/specs/desktop.md): the same pieces side by side, a bigger photo on the left. */
    wide?: boolean;
    /** The cover is behind it (the pill's glass). */
    hasCover?: boolean;
}

const Stat: React.FC<{ value: number | null; label: string; onClick?: () => void; last?: boolean }> = ({ value, label, onClick, last }) => (
    <button
        type="button"
        data-profile-stat={label.toLowerCase()}
        className={`h-full text-center flex-1 flex flex-col items-center justify-center ${last ? '' : 'border-r border-white/10'} ${onClick ? 'hover:bg-white/5 active:bg-white/10' : 'cursor-default'} transition-colors`}
        onClick={onClick}
    >
        <span className="text-[14px] font-black text-white leading-tight">{value === null ? '—' : (value || 0).toLocaleString()}</span>
        <span className="text-[8px] uppercase font-bold text-gray-500 leading-none">{label}</span>
    </button>
);

/**
 * Name, handle pill, avatar, stats, actions and bio of a profile. The profile
 * card (UserCardModal) and the full profile (ProfileTab) both use it, so going
 * from one to the other keeps every element in the same place.
 *
 * Design round 4 "A · Tight" (owner 2026-12-08, docs/history/design/profile/options-4.png): on the left the
 * name and the handle pill taking turns in one line, the stats box right under it; the photo on the
 * right as tall as both; then the action row; the real bio (never a made-up one), three lines ending in "…" — a tap anywhere on it
 * opens it whole, a tap on a link / @handle / #tag opens that instead.
 */
const ProfileSummary: React.FC<ProfileSummaryProps> = ({
    displayName, handle, did, tick, isBot, avatarUrl, postsCount, followers, following, bio,
    isBioExpanded, onToggleBio, onBioHandleClick, onBioTagClick, onOpenIdentity, onAvatarClick, avatarRef,
    onPostsClick, onFollowersClick, onFollowingClick, actions, profileLinks, children, pillInBar, stats = 'shown', wide, hasCover, opensProfile,
}) => {
    const dashes = stats === 'dashes';
    const text = bio.trim();
    const statsBox = (className: string) => stats !== 'none' && (
        <div data-profile-stats className={`flex items-stretch ${wide ? 'bg-black/45 rounded-full px-1.5' : 'bg-zinc-900/70 backdrop-blur-md rounded-xl'} border border-white/15 h-12 overflow-hidden ${className}`}>
            <Stat value={dashes ? null : postsCount} label="Posts" onClick={dashes ? undefined : onPostsClick} />
            <Stat value={dashes ? null : followers} label="Followers" onClick={dashes ? undefined : onFollowersClick} />
            <Stat value={dashes ? null : following} label="Following" onClick={dashes ? undefined : onFollowingClick} last />
        </div>
    );
    const photo = (size: string) => (
        <div
            data-profile-avatar
            className={`${size} flex-shrink-0 rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 overflow-hidden active:scale-95 transition-transform cursor-pointer`}
            onClick={onAvatarClick}
        >
            <img ref={avatarRef} src={avatarUrl} className="w-full h-full rounded-full object-cover bg-black" alt={displayName} />
        </div>
    );
    /** Big screens' profile card: a small arrow says that the photo opens the full profile (owner 2026-12-25). */
    const photoWithHint = (size: string) => !opensProfile ? photo(size) : (
        <div className="relative flex-shrink-0 self-start group/photo" title="Open full profile">
            {photo(size)}
            <span aria-hidden data-open-profile-hint className="absolute -right-0.5 -bottom-0.5 w-7 h-7 rounded-full bg-white text-black border-[3px] border-[#0a0a0a] flex items-center justify-center pointer-events-none transition-transform group-hover/photo:scale-110">
                <Icons.ArrowUpRight size={14} strokeWidth={3} />
            </span>
        </div>
    );
    const words = (className: string) => text && (
        <p
            data-profile-bio
            data-expanded={isBioExpanded || undefined}
            onClick={onToggleBio}
            className={`px-0.5 text-gray-300 leading-snug font-medium whitespace-pre-line break-words cursor-pointer ${className} ${isBioExpanded ? '' : 'line-clamp-3'}`}
        >
            {linkifyText(text, onBioHandleClick, undefined, onBioTagClick)}
        </p>
    );
    const chips = profileLinks && profileLinks.length > 0 && <ProfileLinkChips links={profileLinks} />;
    if (wide) return (
        <div className="flex items-start gap-6 pt-1">
            {photo('w-[124px] h-[124px]')}
            <div className="flex-1 min-w-0 flex flex-col items-start gap-2.5">
                <button type="button" onClick={onOpenIdentity} aria-label="Identity details" data-profile-name-row className="max-w-[calc(100%-56px)] flex items-center gap-3 text-left active:opacity-70 transition-opacity">
                    <h2 className="text-[26px] font-black text-white leading-8 truncate tracking-tight">{displayName}</h2>
                    <span className="flex min-w-0"><UserHandle overPicture={hasCover} handle={handle} did={did} tick={tick} isBot={isBot} /></span>
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                    {statsBox('w-[290px]')}
                    {/* All the same height; the wide one (Follow) is first, next to the counts (owner 2026-12-25). */}
                    {actions && <div data-profile-actions className="flex items-center gap-2.5 [&>button]:h-10 [&>button]:rounded-full [&>button:not(.flex-1)]:w-10 [&>button:not(.flex-1)]:bg-black/45 [&>button:not(.flex-1):hover]:bg-white/15 [&>button.flex-1]:flex-none [&>button.flex-1]:min-w-[104px] [&>button.flex-1]:px-6 [&>button.flex-1]:text-[13px]">{actions}</div>}
                </div>
                {/* Under the counts and buttons, as on a phone (owner 2026-12-27). */}
                {words('text-[13px] max-w-[680px]')}
                {chips}
                {children}
            </div>
        </div>
    );
    return (
        <div className="flex flex-col gap-2.5">
            {/* Line 1: the name and the handle pill take turns, sliding up (`animate-name-turn` /
                `animate-pill-turn`, index.html); a tap on either opens the identity details. Right under
                it the stats. The photo on the right is as tall as both (24 + 8 + 48 = 80 px; owner 2026-12-08:
                a bigger photo, a narrower and taller stats box, a slightly bigger name). */}
            <div className="flex items-stretch gap-4">
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <button
                        type="button"
                        onClick={onOpenIdentity}
                        aria-label="Identity details"
                        data-profile-name-row
                        className="relative h-6 w-full overflow-hidden text-left active:opacity-70 transition-opacity"
                    >
                        <span className={`absolute inset-0 flex items-center ${pillInBar ? '' : 'animate-name-turn'}`}>
                            <h2 className="text-[22px] font-black text-white leading-6 truncate tracking-tight">{displayName}</h2>
                        </span>
                        {/* Without the animation (reduced motion, screenshots) only the name shows. */}
                        {!pillInBar && (
                            <span data-profile-pill className="absolute inset-0 flex items-center gap-1 animate-pill-turn" style={{ transform: 'translateY(100%)', opacity: 0 }}>
                                <UserHandle handle={handle} did={did} tick={tick} isBot={isBot} /><Icons.ChevronRight size={12} className="flex-shrink-0 text-white/30" />
                            </span>
                        )}
                    </button>
                    {/* Dark grey glass (owner 2026-12-13): dark enough to stand out on the profile's glow, grey enough
                        to still show on the plain black card. */}
                    {statsBox('')}
                </div>
                {photoWithHint('w-[80px] h-[80px]')}
            </div>

            {actions && <div className="flex items-center gap-2">{actions}</div>}

            {words('text-[11.5px]')}

            {chips}

            {children}
        </div>
    );
};

export default ProfileSummary;
