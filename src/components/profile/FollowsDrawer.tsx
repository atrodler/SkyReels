import { revealRow } from '../../hooks/useTileReveal';
import { RowBoxes } from '../shared/TileBoxes';
import { SheetGrip } from '../shared/SheetGrip';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { followLabel } from '../../utils/followLabel';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useRowWindow } from '../../hooks/useRowWindow';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { User } from '../../types';
import { Icons } from '../../constants';
import { agent, getFollowers, getFollowing, getKnownFollowers, getLikedByFollows } from '../../services/atp';
import { useFollowMutation, useUnfollowMutation } from '../../hooks/useQueries';

/*
 * Followers / Following of a profile (owner 2026-12-08): two separate drawers (no tabs), each with
 * its title, in the "New message" drawer's look — glass sheet, a search field, and the people in one
 * rounded box that scrolls inside itself, so its top and bottom corners stay round while scrolling.
 * The people I already follow come first: for Followers Bluesky lists them whole
 * (`getKnownFollowers`); for Following they are moved up as pages load.
 * A third kind (owner 2026-12-15, from a post's social pill): the people I follow who liked a post (`postUri`).
 */

interface FollowsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user: User | null;
    /** Which drawer this is. */
    initialType: 'followers' | 'following' | 'likes';
    /** With 'likes': the post. */
    postUri?: string;
    onUserClick?: (user: User) => void;
}

const PAGE = 100;
/** Every row's height (`h-[60px]`): only the ones near the screen are drawn. */
const ROW = 60;
const followedByMe = (u: User) => !!u.viewer?.following;

/** People I follow first, otherwise in Bluesky's order; no one twice. */
const orderPeople = (known: User[], list: User[]) => {
    const seen = new Set<string>();
    const unique = [...known, ...list].filter(u => !seen.has(u.id) && !!seen.add(u.id));
    return [...unique.filter(followedByMe), ...unique.filter(u => !followedByMe(u))];
};

const FollowsDrawer: React.FC<FollowsDrawerProps> = ({ isOpen, onClose, user, initialType, postUri, onUserClick }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const followMutation = useFollowMutation();
    const unfollowMutation = useUnfollowMutation();

    const type = initialType;
    const [known, setKnown] = useState<User[]>([]);
    const [list, setList] = useState<User[]>([]);
    const [cursor, setCursor] = useState<string | undefined>(undefined);
    const [isLoading, setIsLoading] = useState(false);
    const [isFetchingMore, setIsFetchingMore] = useState(false);
    const [failed, setFailed] = useState(false);
    /** My follow record per person (uri), or '' while following without one yet / null when not following. */
    const [followState, setFollowState] = useState<Record<string, string | null>>({});
    const [query, setQuery] = useState('');
    const observerTarget = useRef<HTMLDivElement>(null);
    const loadId = useRef(0);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            timeout = setTimeout(() => { setIsRendered(false); setQuery(''); }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    const remember = (users: User[]) => setFollowState(prev => {
        const next = { ...prev };
        users.forEach(u => { if (!(u.id in next)) next[u.id] = u.viewer?.following ?? null; });
        return next;
    });

    const load = async (more: boolean) => {
        if (!user) return;
        const id = more ? loadId.current : ++loadId.current;
        if (more) setIsFetchingMore(true);
        else { setKnown([]); setList([]); setCursor(undefined); setFollowState({}); setFailed(false); setIsLoading(true); }
        try {
            if (type === 'likes') {
                const people = postUri ? await getLikedByFollows(postUri) : [];
                if (id !== loadId.current) return;
                setList(people);
                remember(people);
                return;
            }
            const [page, knownPage] = await Promise.all([
                type === 'followers' ? getFollowers(user.id || user.handle, PAGE, more ? cursor : undefined) : getFollowing(user.id || user.handle, PAGE, more ? cursor : undefined),
                // The followers I follow, complete, so they can all go first.
                !more && type === 'followers' ? getKnownFollowers(user.id || user.handle).catch(() => [] as User[]) : Promise.resolve(null),
            ]);
            if (id !== loadId.current) return;
            if (knownPage) setKnown(knownPage);
            setList(prev => more ? [...prev, ...page.users] : page.users);
            setCursor(page.cursor);
            remember([...(knownPage ?? []), ...page.users]);
        } catch (e) {
            console.error('FollowsDrawer fetch error', e);
            if (id === loadId.current && !more) setFailed(true);
        } finally {
            if (id === loadId.current) { setIsLoading(false); setIsFetchingMore(false); }
        }
    };

    useEffect(() => {
        if (isOpen && user) load(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, user?.id, type, postUri]);

    const people = useMemo(() => {
        const all = orderPeople(known, list);
        const term = query.trim().toLowerCase();
        return term ? all.filter(u => [u.displayName, u.handle].some(v => (v || '').toLowerCase().includes(term))) : all;
    }, [known, list, query]);

    useEffect(() => {
        const target = observerTarget.current;
        if (!target) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && cursor && !isFetchingMore && !isLoading) load(true);
        }, { root: target.parentElement, rootMargin: '0px 0px 600px 0px' });
        observer.observe(target);
        return () => observer.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cursor, isFetchingMore, isLoading, list.length, people.length === 0]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, onClose]);

    const rows = useRowWindow(people.length, ROW);

    const toggleFollow = async (e: React.MouseEvent, person: User) => {
        e.stopPropagation();
        const before = followState[person.id] ?? null;
        if (before !== null) {
            setFollowState(prev => ({ ...prev, [person.id]: null }));
            try { if (before) await unfollowMutation.mutateAsync(before); else throw new Error('No follow record'); }
            catch { setFollowState(prev => ({ ...prev, [person.id]: before })); }
        } else {
            setFollowState(prev => ({ ...prev, [person.id]: '' }));
            try {
                const res = await followMutation.mutateAsync(person.id);
                setFollowState(prev => ({ ...prev, [person.id]: res?.uri ?? '' }));
            } catch { setFollowState(prev => ({ ...prev, [person.id]: null })); }
        }
    };

    if (!isRendered) return null;
    const title = type === 'followers' ? 'Followers' : type === 'likes' ? 'Liked by people you follow' : 'Following';
    const me = agent.did;

    return (
        <div className="sheet-place absolute inset-0 z-[950] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                data-follows-drawer={type}
                className={`sheet relative w-full md:max-w-md h-[85dvh] flex flex-col rounded-t-[28px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="px-4 pt-2 shrink-0">
                    <SheetGrip from={8} space={18} />
                    <div className="flex items-center justify-between gap-3 h-[40px]">
                        <div className="min-w-0">
                            <h2 className="text-[18px] font-black text-white leading-tight">{title}</h2>
                            <p className="text-[11.5px] text-gray-500 truncate leading-tight">{user?.displayName || user?.handle}</p>
                        </div>
                        <button onClick={onClose} className="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black uppercase tracking-wide active:scale-95 transition-transform shrink-0">Done</button>
                    </div>
                    <div className="mt-3 h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 focus-within:bg-white/10 transition-colors">
                        <Icons.Search size={16} className="text-gray-500 flex-shrink-0" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={type === 'likes' ? 'Search people' : `Search ${title.toLowerCase()}`}
                            className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-gray-200"
                        />
                        {query && (
                            <button onClick={() => setQuery('')} aria-label="Clear search" className="text-gray-500 hover:text-white"><Icons.X size={14} strokeWidth={3} /></button>
                        )}
                    </div>
                </div>

                {/* Only the list scrolls, inside its own rounded box, so its corners stay. */}
                <div className="flex-1 min-h-0 flex flex-col px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
                    {isLoading ? (
                        <div className="min-h-0 overflow-hidden flex flex-col gap-1"><RowBoxes count={12} className="h-14 shrink-0 rounded-[14px]" /></div>
                    ) : failed ? (
                        <button onClick={() => load(false)} className="py-8 text-center text-[13px] text-gray-400">Couldn't load. <span className="font-bold text-white">Try again</span></button>
                    ) : people.length === 0 ? (
                        <p className="py-8 text-center text-[13px] text-gray-500">
                            {query ? 'No one found' : type === 'followers' ? 'No followers yet' : type === 'likes' ? 'No one you follow liked it yet' : 'Not following anyone yet'}
                        </p>
                    ) : (
                        <div className="min-h-0 overflow-y-auto no-scrollbar rounded-[18px] bg-white/5 border border-white/10" data-follows-list onScroll={(e) => rows.onScroll(e.currentTarget.scrollTop)}>
                            {rows.before > 0 && <div style={{ height: rows.before }} />}
                            {people.slice(rows.from, rows.to).map((person) => {
                                const following = (followState[person.id] ?? null) !== null;
                                return (
                                    <div
                                        key={person.id}
                                        ref={revealRow(`${type}:${person.id}`)}
                                        data-follows-row={person.handle}
                                        onClick={() => { onUserClick?.(person); onClose(); }}
                                        className="w-full h-[60px] px-3.5 flex items-center gap-3 text-left border-b border-white/[0.06] cursor-pointer active:bg-white/10 transition-colors"
                                    >
                                        <img src={person.avatarUrl} alt="" className="w-[38px] h-[38px] rounded-full object-cover bg-gray-800 border border-white/10 shrink-0" />
                                        <span className="flex-1 min-w-0 leading-tight">
                                            <span className="block text-[14px] font-bold text-white truncate">{person.displayName || person.handle}</span>
                                            <span className="block text-[12px] text-gray-400 truncate">@{person.handle}</span>
                                        </span>
                                        {person.id !== me && (
                                            <button
                                                onClick={(e) => toggleFollow(e, person)}
                                                aria-pressed={following}
                                                className={`h-7 px-3.5 rounded-full font-bold text-[11px] shrink-0 transition-all active:scale-95 border ${following ? 'bg-transparent text-white border-white/15' : 'bg-white text-black border-transparent'}`}
                                            >
                                                {followLabel(following, person)}
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                            {rows.after > 0 && <div style={{ height: rows.after }} />}
                            {isFetchingMore && <RowBoxes count={2} className="h-[60px]" />}
                            <div ref={observerTarget} className="h-px w-full" />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default FollowsDrawer;
