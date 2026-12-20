
import { useProfileLinks } from '../../hooks/useProfileLinks';
import { followLabel } from '../../utils/followLabel';
// ... imports ...
import React, { useEffect, useState, useRef } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { Icons, PUBLIC_SERVERS } from '../../constants';
import { User } from '../../types';
import ProfileGlow, { PROFILE_GLOW_HEIGHT, useGlow } from './ProfileGlow';
import ProfileSummary, { PROFILE_ACTION_BUTTON, PROFILE_ACTION_ICON, profileMainButton } from './ProfileSummary';
import UserHandle from '../shared/UserHandle';
import { agent, getProfile, prefetchProfile, recentProfile, type LibraryList } from '../../services/atp';
import { useFollowMutation, useUnfollowMutation } from '../../hooks/useQueries';
import { profileStatusOf, hidesPosts, statsModeOf, ProfileStatusCard, MutedStrip } from './ProfileStatus';
interface UserCardModalProps {
    user: User | null;
    onClose: () => void;
    onOpenProfileMenu?: (user: User) => void;
    onShareProfile?: (user: User) => void;
    onOpenIdentityDetails?: (user: User) => void;
    onNavigateToProfile?: (user: User) => void;
    /** A moderation list that mutes / blocks this account (ProfileStatus). */
    onOpenList?: (list: LibraryList) => void;
    onMessageUser?: (user: User) => void;
    onUserClick?: (user: User) => void;
    onOpenLinks?: (user: User) => void;
    onOpenFollows?: (type: 'followers' | 'following', user: User) => void;
    /** A #tag in the bio: search it. */
    onTagClick?: (tag: string) => void;
}

/** When their profile hasn't been read yet, the card waits for it at most this long before it opens anyway (then
 *  fills in): it opens with its bio, photo and counts instead of jumping as they arrive (owner 2026-12-18). */
const OPEN_WAIT_MS = 900;

const UserCardModal: React.FC<UserCardModalProps> = ({ user, onClose, onOpenProfileMenu, onShareProfile, onOpenIdentityDetails, onNavigateToProfile, onMessageUser, onUserClick, onOpenLinks, onOpenFollows, onTagClick, onOpenList }) => {
    const [internalUser, setInternalUser] = useState<User | null>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isNavigating, setIsNavigating] = useState(false);
    const [copiedDid, setCopiedDid] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    // Local Stats & Follow State
    const [isFollowing, setIsFollowing] = useState(false);
    const [followUri, setFollowUri] = useState<string | undefined>(undefined);
    const [followersCount, setFollowersCount] = useState(0);
    const [isBioExpanded, setIsBioExpanded] = useState(false);

    const followMutation = useFollowMutation();
    const unfollowMutation = useUnfollowMutation();

    const drawerRef = useRef<HTMLDivElement>(null);
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const startYRef = useRef<number>(0);
    const drawerMetricsRef = useRef({ top: 0, height: 0 });
    const [dragOffset, setDragOffset] = useState(0);
    // The pending step into the full profile: cancelled if the card closes first (back pressed while it grows).
    const navigateTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    // Turning into the full profile (owner 2026-12-14, docs/history/design/profile/options-10-header.png): the handle pill
    // flies from the name's line up to the centre of the top bar, where the full profile keeps it.
    const [flyFrom, setFlyFrom] = useState<{ x: number; y: number } | null>(null);
    const [flyGo, setFlyGo] = useState(false);
    // The glow ends where the full profile's grid will start: 52 px bar + 8 + the header + 24 (ProfileTab).
    // The full profile's glow (fixed height), so it matches when the card becomes the profile.
    const glowHeight = PROFILE_GLOW_HEIGHT;

    // Constants for Animation
    const ANIMATION_DURATION = 500;
    const ANIMATION_EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        let isMounted = true;

        let waitTimer: ReturnType<typeof setTimeout> | undefined;
        if (user) {
            const fill = (profile: User | null) => {
                if (!profile || !isMounted) return;
                setInternalUser(prev => prev ? { ...prev, ...profile, id: prev.id || profile.id } : profile);
                setFollowersCount(profile.followers);
                setIsFollowing(!!profile.viewer?.following);
                setFollowUri(profile.viewer?.following);
            };
            const open = (profile: User | null) => {
                if (!isMounted) return;
                const shown = profile ? { ...user, ...profile, id: user.id || profile.id } : user;
                setInternalUser(shown);
                setIsRendered(true);
                setIsNavigating(false);
                setIsFollowing(!!shown.viewer?.following);
                setFollowUri(shown.viewer?.following);
                setFollowersCount(shown.followers);
                setIsBioExpanded(false);
                setDragOffset(0);
                setFlyFrom(null);
                setFlyGo(false);
                // A touch the browser cut short, or one made while the card was turning into the profile, must not
                // leave the card stuck mid-drag when it comes back (back from the full profile).
                setIsDragging(false);
                pendingDragYRef.current = null;
                clearTimeout(navigateTimerRef.current);
                navigateTimerRef.current = undefined;
                if (drawerRef.current) drawerRef.current.style.transition = '';
            };
            // Their profile read lately (the post they wrote was on screen a moment): it opens complete at once.
            const known = recentProfile(user.id) || recentProfile(user.handle);
            if (known) open(known);
            else {
                // Not read yet: opens when it arrives (or after OPEN_WAIT_MS, then fills in).
                let opened = false;
                waitTimer = setTimeout(() => { opened = true; open(null); }, OPEN_WAIT_MS);
                prefetchProfile(user.handle || user.id).then((profile) => {
                    if (opened) fill(profile);
                    else { opened = true; clearTimeout(waitTimer); open(profile); }
                }).catch(() => { if (!opened) { opened = true; clearTimeout(waitTimer); open(null); } });
            }
        } else {
            // Exit Sequence
            const cancelled = isNavigating && navigateTimerRef.current !== undefined;
            clearTimeout(navigateTimerRef.current);
            navigateTimerRef.current = undefined;
            if (cancelled) setIsNavigating(false); // closed before it became the profile: slide down as usual
            if (isNavigating && !cancelled) {
                timeout = setTimeout(() => setIsRendered(false), ANIMATION_DURATION + 100);
            } else {
                setIsAnimating(false);
                timeout = setTimeout(() => setIsRendered(false), ANIMATION_DURATION);
            }
        }
        return () => {
            isMounted = false;
            clearTimeout(timeout);
            clearTimeout(waitTimer);
        };
    }, [user]);
    useOpeningSlide(!!user && isRendered, isAnimating, setIsAnimating);

    // ... (rest of component remains same) ...
    // Touch that began on scrolled content: once the content reaches its top
    // and the finger keeps going down, the card follows it (see useSheetDrag).
    const pendingDragYRef = useRef<number | null>(null);

    const beginDrag = (y: number) => {
        pendingDragYRef.current = null;
        setIsDragging(true);
        startYRef.current = y;

        if (drawerRef.current) {
            drawerRef.current.style.transition = 'none';
            const rect = drawerRef.current.getBoundingClientRect();
            drawerMetricsRef.current = { top: rect.top, height: rect.height };
        }
    };

    const handleTouchStart = (e: React.TouchEvent) => {
        pendingDragYRef.current = null;
        if (isNavigating || e.touches.length > 1 || (e.target as HTMLElement).closest('input, textarea')) return;
        const scrollEl = scrollContainerRef.current;
        if (scrollEl && scrollEl.scrollTop > 0) { pendingDragYRef.current = e.touches[0].clientY; return; }
        beginDrag(e.touches[0].clientY);
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (pendingDragYRef.current !== null) {
            const y = e.touches[0].clientY;
            const goingDown = y > pendingDragYRef.current;
            pendingDragYRef.current = y;
            if (goingDown && (scrollContainerRef.current?.scrollTop ?? 0) <= 0 && !isNavigating) beginDrag(y);
            return;
        }
        if (!isDragging || isNavigating) return;
        const currentY = e.touches[0].clientY;
        let deltaY = currentY - startYRef.current;
        const limit = drawerMetricsRef.current.top;

        if (deltaY < 0) {
            if (Math.abs(deltaY) > limit) {
                deltaY = -limit - ((Math.abs(deltaY) - limit) * 0.25);
            }
        }
        setDragOffset(deltaY);
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        pendingDragYRef.current = null;
        if (!isDragging || isNavigating) return;
        setIsDragging(false);

        if (dragOffset > 120) {
            if (drawerRef.current) {
                drawerRef.current.style.transition = 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1), height 0.4s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.4s ease';
            }
            onClose();
        } else if (dragOffset < -60) {
            if (drawerRef.current) {
                drawerRef.current.style.transition = `all ${ANIMATION_DURATION}ms ${ANIMATION_EASING}`;
            }
            handleExpandToProfile();
        } else {
            if (drawerRef.current) {
                drawerRef.current.style.transition = 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1), height 0.4s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.4s ease';
            }
            setDragOffset(0);
        }
    };

    /** The browser took the touch (a system gesture…): the card goes back to its place, as after a short drag. */
    const handleTouchCancel = () => {
        pendingDragYRef.current = null;
        if (!isDragging) return;
        setIsDragging(false);
        if (isNavigating) return;
        if (drawerRef.current) {
            drawerRef.current.style.transition = 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1), height 0.4s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.4s ease';
        }
        setDragOffset(0);
    };

    const handleExpandToProfile = () => {
        if (!internalUser || isNavigating) return;
        const drawer = drawerRef.current, row = drawer?.querySelector('[data-profile-name-row]');
        if (drawer && row) {
            const d = drawer.getBoundingClientRect(), r = row.getBoundingClientRect();
            setFlyFrom({ x: r.left - d.left, y: r.top - d.top });
            requestAnimationFrame(() => requestAnimationFrame(() => setFlyGo(true)));
        }
        setIsNavigating(true);
        clearTimeout(navigateTimerRef.current);
        navigateTimerRef.current = setTimeout(() => {
            navigateTimerRef.current = undefined;
            onNavigateToProfile?.(internalUser);
        }, ANIMATION_DURATION - 50);
    };

    const handleFollowToggle = async () => {
        if (!internalUser) return;
        const originalFollowing = isFollowing;
        const originalUri = followUri;
        const originalCount = followersCount;
        setIsFollowing(!originalFollowing);
        setFollowersCount(originalFollowing ? originalCount - 1 : originalCount + 1);
        try {
            if (originalFollowing && originalUri) {
                await unfollowMutation.mutateAsync(originalUri);
                setFollowUri(undefined);
            } else {
                const res = await followMutation.mutateAsync(internalUser.id);
                if (res && res.uri) setFollowUri(res.uri);
            }
        } catch (e) {
            setIsFollowing(originalFollowing);
            setFollowUri(originalUri);
            setFollowersCount(originalCount);
        }
    };

    const handleBioHandleClick = async (handle: string) => {
        if (onUserClick) {
            try {
                const profile = await getProfile(handle);
                if (profile) onUserClick(profile);
            } catch {}
        }
    };

    const status = profileStatusOf(internalUser, internalUser?.id === agent.did);
    const glow = useGlow(internalUser, !hidesPosts(status));
    const profileLinks = useProfileLinks(internalUser);
    if (!isRendered || !internalUser) return null;

    const cleanHandle = internalUser.handle.replace('@', '');
    const handleParts = cleanHandle.split('.');
    const hostServer = handleParts.length > 1 ? handleParts.slice(-2).join('.') : 'bsky.social';
    const isCustomDomain = !PUBLIC_SERVERS.includes(hostServer);
    const pdsHost = isCustomDomain ? cleanHandle : hostServer;
    const didDisplay = `${internalUser.id.substring(0, 15)}...${internalUser.id.substring(internalUser.id.length - 4)}`;
    const fullDid = internalUser.id;

    const handleCopyDid = () => {
        navigator.clipboard.writeText(fullDid);
        setCopiedDid(true);
        setTimeout(() => setCopiedDid(false), 2000);
    };

    const currentTransform = isNavigating
        ? `translate3d(0, 0, 0)`
        : `translate3d(0, ${isAnimating ? 0 : 100}%, 0) translateY(${dragOffset}px)`;

    const transitionString = isDragging ? 'none' : `transform ${ANIMATION_DURATION}ms ${ANIMATION_EASING}, height ${ANIMATION_DURATION}ms ${ANIMATION_EASING}, border-radius ${ANIMATION_DURATION}ms ${ANIMATION_EASING}, background-color 300ms ease`;

    // Only the real description: nothing is shown when there is none (owner 2026-12-08).
    // Shown as it is (owner 2026-12-14): links, hashtags and mentions stay in it.
    const bioText = internalUser.description || '';

    return (
        <div className={`absolute inset-0 z-[900] flex items-end justify-center overflow-hidden ${isNavigating ? 'pointer-events-auto' : 'pointer-events-none'}`}>
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-300 ease-out ${isAnimating && !isNavigating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={drawerRef}
                data-user-card
                className={`w-full md:max-w-md bg-[#0a0a0a]/95 backdrop-blur-3xl backdrop-saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform will-change-transform flex flex-col`}
                style={{
                    transform: currentTransform,
                    height: isNavigating ? '100%' : 'auto',
                    borderRadius: isNavigating ? '0px' : '35px 35px 0 0',
                    backgroundColor: isNavigating ? '#000000' : 'rgba(10, 10, 10, 0.95)',
                    transition: transitionString
                }}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchCancel}
            >
                {/* ... Content ... */}
                {/* Under the card (dragged up, or growing to the full profile): solid, the card's own black, never
                    see-through (owner 2026-12-08). Turns pure black with the card while it becomes the profile. */}
                <div
                    data-card-underlay
                    className="absolute top-[99%] left-0 right-0 h-[100vh] pointer-events-none -z-10"
                    style={{ backgroundColor: isNavigating ? '#000000' : '#0a0a0a', transition: 'background-color 300ms ease' }}
                />

                {/* The full profile's glow (design "T1", owner 2026-12-13): the card has none; it fades in as the card
                    is dragged up and is complete once the card has become the full profile. */}
                <div className="absolute inset-x-0 top-0 overflow-hidden pointer-events-none -z-10" style={{ borderRadius: 'inherit', height: glowHeight }}>
                    <ProfileGlow
                        glow={glow}
                        height={glowHeight}
                        amount={isNavigating ? 1 : Math.max(0, -dragOffset) / Math.max(1, drawerMetricsRef.current.top)}
                        transition={isDragging ? 'none' : `opacity ${ANIMATION_DURATION}ms ${ANIMATION_EASING}`}
                    />
                </div>

                {/* FAKE NAV HEADER: the full profile's top bar (ProfileTab), on the same grid:
                    menu x=12, back x=60, profile options 48 px left of the bell. */}
                <div
                    className={`flex items-start justify-between px-3 pt-[7px] absolute top-0 left-0 right-0 z-30 h-[52px] transition-opacity ease-out ${isNavigating ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                    style={{ transitionDuration: `${ANIMATION_DURATION}ms` }}
                    aria-hidden
                >
                    <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white shadow-2xl">
                            <Icons.Menu size={20} />
                        </div>
                        <div className="w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white shadow-2xl">
                            <Icons.ChevronLeft size={20} />
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white shadow-2xl">
                            <Icons.MoreHorizontal size={20} />
                        </div>
                        <div className="w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white shadow-2xl">
                            <Icons.Bell size={20} />
                        </div>
                    </div>
                </div>

                {flyFrom && (
                    <div
                        data-flying-pill
                        aria-hidden
                        className="absolute z-40 pointer-events-none"
                        style={{
                            // The full profile's bar: 7 px + (40 − 24) / 2 from the top, centred.
                            left: flyGo ? '50%' : flyFrom.x,
                            top: flyGo ? 15 : flyFrom.y,
                            transform: `translateX(${flyGo ? '-50%' : '0'})`,
                            opacity: flyGo ? 1 : 0,
                            transition: `left ${ANIMATION_DURATION}ms ${ANIMATION_EASING}, top ${ANIMATION_DURATION}ms ${ANIMATION_EASING}, transform ${ANIMATION_DURATION}ms ${ANIMATION_EASING}, opacity 250ms ease-out`,
                        }}
                    >
                        <UserHandle handle={internalUser.handle} />
                    </div>
                )}

                {/* Grab Handle */}
                <div className={`flex flex-col items-center pt-3 pb-2 flex-shrink-0 group cursor-grab active:cursor-grabbing transition-opacity duration-300 ${isNavigating ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
                    <div className={`w-10 h-1 rounded-full transition-all duration-300 ${dragOffset < -20 ? 'bg-blue-500 scale-x-125' : 'bg-white/20'}`} />
                </div>

                <div
                    ref={scrollContainerRef}
                    className={`flex-1 px-[25px] pb-10 pt-2 flex flex-col gap-0 overflow-visible transition-[padding] ease-out ${isNavigating ? 'pt-[35px]' : ''}`}
                    style={{ transitionDuration: `${ANIMATION_DURATION}ms` }}
                >
                    <div>
                    <ProfileSummary
                        pillInBar={isNavigating}
                        stats={statsModeOf(status)}
                        displayName={internalUser.displayName}
                        handle={internalUser.handle}
                        avatarUrl={internalUser.avatarUrl}
                        postsCount={internalUser.postsCount || 0}
                        followers={followersCount}
                        following={internalUser.following}
                        bio={bioText}
                        isBioExpanded={isBioExpanded}
                        onToggleBio={() => setIsBioExpanded(!isBioExpanded)}
                        onBioHandleClick={handleBioHandleClick}
                        onBioTagClick={onTagClick ? (tag) => { onClose(); onTagClick(tag); } : undefined}
                        onOpenIdentity={() => onOpenIdentityDetails?.(internalUser)}
                        onAvatarClick={() => handleExpandToProfile()}
                        onPostsClick={() => handleExpandToProfile()}
                        onFollowersClick={() => onOpenFollows ? onOpenFollows('followers', internalUser) : handleExpandToProfile()}
                        onFollowingClick={() => onOpenFollows ? onOpenFollows('following', internalUser) : handleExpandToProfile()}
                        profileLinks={status && status.kind !== 'muted' ? undefined : profileLinks.profile}
                        actions={hidesPosts(status) ? <>
                            {/* Hidden (ProfileStatus): only the profile options, so it can still be reported or unblocked. */}
                            <div className="flex-1" />
                            <button onClick={() => onOpenProfileMenu?.(internalUser)} aria-label="Profile options" className={PROFILE_ACTION_BUTTON}>
                                <Icons.MoreHorizontal size={PROFILE_ACTION_ICON} />
                            </button>
                        </> : <>
                            {!internalUser.cannotMessage && (
                                <button onClick={() => onMessageUser?.(internalUser)} aria-label="Message" className={PROFILE_ACTION_BUTTON}>
                                    <Icons.MessageCircle size={PROFILE_ACTION_ICON} />
                                </button>
                            )}
                            <button
                                onClick={handleFollowToggle}
                                className={profileMainButton(!isFollowing)}
                            >
                                {followLabel(isFollowing, internalUser)}
                            </button>
                            {profileLinks.total > 0 && (
                                <button onClick={(e) => { e.stopPropagation(); onOpenLinks?.(internalUser); }} aria-label="Links" className={PROFILE_ACTION_BUTTON}>
                                    <Icons.Link size={PROFILE_ACTION_ICON} />
                                </button>
                            )}
                            <button onClick={() => onShareProfile?.(internalUser)} aria-label="Share" className={PROFILE_ACTION_BUTTON}>
                                <Icons.Share2 size={PROFILE_ACTION_ICON} />
                            </button>
                            {/* On the full profile this button is in the top bar, so it folds away while the card turns into it. */}
                            <div
                                className="flex-shrink-0 overflow-hidden transition-all"
                                style={{ width: isNavigating ? 0 : 32, marginLeft: isNavigating ? -8 : 0, opacity: isNavigating ? 0 : 1, transitionDuration: `${ANIMATION_DURATION}ms`, transitionTimingFunction: ANIMATION_EASING }}
                            >
                                <button onClick={() => onOpenProfileMenu?.(internalUser)} aria-label="Profile options" className={PROFILE_ACTION_BUTTON}>
                                    <Icons.MoreHorizontal size={PROFILE_ACTION_ICON} />
                                </button>
                            </div>
                        </>}
                    >
                        {status && (status.kind === 'muted'
                            ? <MutedStrip status={status} user={internalUser} onOpenList={onOpenList ? (l) => { onClose(); onOpenList(l); } : undefined} />
                            : <ProfileStatusCard compact status={status} user={internalUser} onOpenList={onOpenList ? (l) => { onClose(); onOpenList(l); } : undefined} />)}
                        {/* Identity Info Box */}
                        {/* The box sits 12 px from the edges (the top grid's margin); its content (12 px padding + 1 px border) lines up
                            with the card's 25 px margins (owner 2026-12-09). */}
                        <div className={`-mx-[13px] bg-[#0a0a0a]/40 rounded-2xl border border-white/5 flex flex-col overflow-hidden transition-opacity duration-[400ms] ${isNavigating ? 'opacity-0' : 'opacity-100'}`}>
                            <div className="p-3 flex items-center justify-between border-b border-white/5">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-white/5 text-gray-400`}><Icons.Server size={14} /></div>
                                    <div className="min-w-0">
                                        <span className="text-[9px] uppercase font-bold text-gray-500 block">PDS Host</span>
                                        <div className="text-xs font-mono text-gray-300 truncate max-w-[150px]">{pdsHost}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 text-[9px] font-bold text-gray-500 uppercase bg-white/5 px-2 py-1 rounded border border-white/5"><Icons.Globe size={10} /><span>Federated</span></div>
                            </div>
                            <button onClick={handleCopyDid} className="p-3 flex items-center justify-between hover:bg-white/5 transition-colors group text-left relative">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-white/5 text-gray-400"><Icons.Hash size={14} /></div>
                                    <div className="min-w-0">
                                        <span className="text-[9px] uppercase font-bold text-gray-500 block">DID (Identity)</span>
                                        <div className="text-xs font-mono text-gray-300 truncate max-w-[200px] opacity-80">{didDisplay}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    {copiedDid ? <Icons.Check size={14} className="text-green-500" /> : <Icons.Copy size={14} className="text-gray-600 group-hover:text-white transition-colors" />}
                                </div>
                            </button>
                        </div>
                    </ProfileSummary>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserCardModal;
