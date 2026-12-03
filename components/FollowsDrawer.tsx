import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { User } from '../types';
import { Icons } from '../constants';
import { getFollowers, getFollowing } from '../services/atp';
import { useFollowMutation, useUnfollowMutation } from '../hooks/useQueries';
interface FollowsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user: User | null;
    initialType: 'followers' | 'following';
    onUserClick?: (user: User) => void;
}

const TABS: { id: 'followers' | 'following'; label: string }[] = [
    { id: 'followers', label: 'Followers' },
    { id: 'following', label: 'Following' },
];

const FollowsDrawer: React.FC<FollowsDrawerProps> = ({ isOpen, onClose, user, initialType, onUserClick }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const startYRef = useRef(0);

    const followMutation = useFollowMutation();
    const unfollowMutation = useUnfollowMutation();

    const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialType);
    const [users, setUsers] = useState<User[]>([]);
    const [cursor, setCursor] = useState<string | undefined>(undefined);
    const [isLoading, setIsLoading] = useState(false);
    const [isFetchingMore, setIsFetchingMore] = useState(false);
    const [followingCache, setFollowingCache] = useState<Record<string, boolean>>({});
    const scrollRef = useRef<HTMLDivElement>(null);
    const observerTarget = useRef<HTMLDivElement>(null);

    // Search state
    const [isSearchActive, setIsSearchActive] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Sliding pill tab refs
    const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const pillRef = useRef<HTMLDivElement>(null);
    const tabsContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const updatePill = () => {
            const activeEl = tabRefs.current[activeTab];
            const pillEl = pillRef.current;
            if (activeEl && pillEl) {
                pillEl.style.transform = `translateX(${activeEl.offsetLeft}px)`;
                pillEl.style.width = `${activeEl.offsetWidth}px`;
            }
        };
        requestAnimationFrame(updatePill);
    }, [activeTab, isRendered]);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            setIsSearchActive(false);
            setSearchQuery('');
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);

    useEffect(() => {
        if (isOpen && user) {
            setActiveTab(initialType);
            fetchData(initialType, true);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, user?.id, initialType]);

    useEffect(() => {
        if (isSearchActive) setTimeout(() => searchInputRef.current?.focus(), 50);
    }, [isSearchActive]);

    const fetchData = async (type: 'followers' | 'following', reset = false) => {
        if (!user) return;
        if (reset) { setUsers([]); setCursor(undefined); setIsLoading(true); }
        else setIsFetchingMore(true);
        try {
            const prevCursor = reset ? undefined : cursor;
            const data = type === 'followers'
                ? await getFollowers(user.handle, 50, prevCursor)
                : await getFollowing(user.handle, 50, prevCursor);
            setUsers(prev => reset ? data.users : [...prev, ...data.users]);
            setCursor(data.cursor);
            const newCache: Record<string, boolean> = {};
            data.users.forEach(u => { newCache[u.id] = !!(u as any).viewer?.following; });
            setFollowingCache(prev => reset ? newCache : { ...prev, ...newCache });
        } catch (e) {
            console.error('FollowsDrawer fetch error', e);
        } finally {
            setIsLoading(false);
            setIsFetchingMore(false);
        }
    };

    useEffect(() => {
        const target = observerTarget.current;
        if (!target) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && cursor && !isFetchingMore && !isLoading) fetchData(activeTab, false);
        }, { threshold: 0.1 });
        observer.observe(target);
        return () => observer.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cursor, isFetchingMore, isLoading, activeTab]);

    const filteredUsers = useMemo(() => {
        if (!searchQuery.trim()) return users;
        const q = searchQuery.toLowerCase();
        return users.filter(u => u.displayName?.toLowerCase().includes(q) || u.handle?.toLowerCase().includes(q));
    }, [users, searchQuery]);

    const handleTabSwitch = (type: 'followers' | 'following') => {
        if (activeTab === type) return;
        setSearchQuery('');
        setActiveTab(type);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
        fetchData(type, true);
    };

    const handleToggleFollow = async (e: React.MouseEvent, targetUser: User) => {
        e.stopPropagation();
        const isCurrentlyFollowing = followingCache[targetUser.id] || false;
        setFollowingCache(prev => ({ ...prev, [targetUser.id]: !isCurrentlyFollowing }));
        try {
            if (isCurrentlyFollowing && (targetUser as any).viewer?.following) await unfollowMutation.mutateAsync((targetUser as any).viewer.following);
            else await followMutation.mutateAsync(targetUser.id);
        } catch {
            setFollowingCache(prev => ({ ...prev, [targetUser.id]: isCurrentlyFollowing }));
        }
    };

    const handleTouchStart = (e: React.TouchEvent) => {
        setIsDragging(true);
        startYRef.current = e.touches[0].clientY;
        const el = drawerRef.current as any;
        if (el) el.style.transition = 'none';
    };
    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isDragging) return;
        const delta = e.touches[0].clientY - startYRef.current;
        const el = drawerRef.current as any;
        if (delta > 0 && el) el.style.transform = `translateY(${delta}px)`;
    };
    const handleTouchEnd = (e: React.TouchEvent) => {
        if (!isDragging) return;
        setIsDragging(false);
        const el = drawerRef.current as any;
        const delta = e.changedTouches[0].clientY - startYRef.current;
        if (el) { el.style.transition = 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)'; el.style.transform = ''; }
        if (delta > 100) onClose();
    };

    if (!isRendered) return null;

    return (
        <div className="absolute inset-0 z-[950] flex items-end justify-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/50 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* Drawer Panel — upload drawer glass style */}
            <div
                ref={drawerRef}
                className={`w-full max-w-md bg-zinc-900/50 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/20 shadow-[0_-10px_40px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.1)] transform will-change-transform ${isAnimating ? 'translate-y-0' : 'translate-y-full'} relative h-[calc(100dvh-70px)] overflow-hidden`}
                style={{ transition: isDragging ? 'none' : 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)' }}
            >
                {/* Sticky Header */}
                <div
                    className="absolute top-0 left-0 right-0 z-30 pt-3 px-5 pb-3 border-b border-white/5"
                    onTouchStart={!isSearchActive ? handleTouchStart : undefined}
                    onTouchMove={!isSearchActive ? handleTouchMove : undefined}
                    onTouchEnd={!isSearchActive ? handleTouchEnd : undefined}
                >
                    <div className="w-12 h-1 bg-white/20 rounded-full mx-auto mb-3 pointer-events-none" />
                    <div className="flex items-center gap-2 h-[36px]">
                        {isSearchActive ? (
                            <>
                                <div className="flex-1 flex items-center gap-2 bg-white/8 border border-white/10 rounded-full px-3 h-full">
                                    <Icons.Search size={13} className="text-gray-500 flex-shrink-0" />
                                    <input
                                        ref={searchInputRef}
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        placeholder={`Search ${activeTab}…`}
                                        className="flex-1 bg-transparent text-[13px] text-white placeholder-gray-600 outline-none font-medium min-w-0"
                                    />
                                    {searchQuery && (
                                        <button onClick={() => setSearchQuery('')} className="text-gray-500 hover:text-white transition-colors">
                                            <Icons.X size={12} strokeWidth={3} />
                                        </button>
                                    )}
                                </div>
                                <button
                                    onClick={() => { setIsSearchActive(false); setSearchQuery(''); }}
                                    className="text-[13px] font-bold text-blue-400 hover:text-blue-300 transition-colors px-1 whitespace-nowrap"
                                >
                                    Cancel
                                </button>
                            </>
                        ) : (
                            <>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[15px] font-black text-white truncate leading-none">
                                        {user?.displayName || user?.handle || 'Connections'}
                                    </p>
                                    {user?.handle && (
                                        <p className="text-[11px] text-gray-500 font-medium mt-0.5 truncate">@{user.handle}</p>
                                    )}
                                </div>
                                <button
                                    onClick={() => setIsSearchActive(true)}
                                    className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors flex-shrink-0"
                                >
                                    <Icons.Search size={15} />
                                </button>
                                <button
                                    onClick={onClose}
                                    className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors flex-shrink-0"
                                >
                                    <Icons.X size={16} strokeWidth={3} />
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* Scrollable Content */}
                <div ref={scrollRef} className="absolute top-[84px] bottom-0 left-0 right-0 overflow-y-auto no-scrollbar">
                    {/* User list */}
                    {isLoading ? (
                        <div className="flex items-center justify-center h-40">
                            <Icons.Loader2 className="animate-spin text-white/30" size={24} />
                        </div>
                    ) : filteredUsers.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-40 text-center px-8">
                            <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-center mb-3 text-gray-600">
                                {searchQuery ? <Icons.Search size={20} /> : <Icons.Users size={20} />}
                            </div>
                            <p className="text-white font-bold text-[13px]">
                                {searchQuery ? 'No results' : `No ${activeTab}`}
                            </p>
                            <p className="text-gray-600 text-xs mt-1 font-medium">
                                {searchQuery ? `Nothing matched "${searchQuery}"` : activeTab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
                            </p>
                        </div>
                    ) : (
                        <div className="px-3 pt-2 pb-20 flex flex-col gap-px">
                            {filteredUsers.map(u => {
                                const isFollowing = followingCache[u.id] || false;
                                return (
                                    <div
                                        key={u.id}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] transition-colors cursor-pointer active:scale-[0.99]"
                                        onClick={() => { onUserClick?.(u); onClose(); }}
                                    >
                                        <img
                                            src={u.avatarUrl || `https://api.dicebear.com/7.x/avatars/svg?seed=${u.handle}`}
                                            className="w-10 h-10 rounded-full border border-white/10 object-cover bg-black flex-shrink-0"
                                            alt={u.displayName}
                                        />
                                        <div className="flex-1 min-w-0">
                                            <div className="text-[13px] font-bold text-white truncate leading-tight">{u.displayName || u.handle}</div>
                                            <div className="text-[11px] text-gray-500 font-medium truncate">@{u.handle}</div>
                                        </div>
                                        <button
                                            onClick={e => handleToggleFollow(e, u)}
                                            className={`h-7 px-3.5 rounded-full font-bold text-[11px] tracking-wide shrink-0 transition-all active:scale-95 border ${isFollowing
                                                ? 'bg-transparent text-white border-white/15 hover:border-red-500/50 hover:text-red-400'
                                                : 'bg-white text-black border-transparent hover:bg-white/90'
                                            }`}
                                        >
                                            {isFollowing ? 'Following' : 'Follow'}
                                        </button>
                                    </div>
                                );
                            })}
                            {isFetchingMore && (
                                <div className="py-3 flex justify-center">
                                    <Icons.Loader2 className="animate-spin text-white/30" size={18} />
                                </div>
                            )}
                            <div ref={observerTarget} className="h-4 w-full" />
                        </div>
                    )}
                </div>

                {/* Tab bar — always fixed at the bottom of the drawer */}
                <div className="absolute bottom-0 left-0 right-0 z-30 flex justify-center pb-4 pt-2 bg-gradient-to-t from-zinc-900/80 to-transparent pointer-events-none">
                    <div ref={tabsContainerRef} className="pointer-events-auto flex items-center h-[40px] bg-black/50 backdrop-blur-3xl border border-white/20 rounded-full p-1 shadow-2xl gap-1 relative">
                        <div
                            ref={pillRef}
                            className="absolute h-[32px] bg-white rounded-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
                        />
                        {TABS.map(tab => {
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    ref={el => { tabRefs.current[tab.id] = el; }}
                                    onClick={() => handleTabSwitch(tab.id)}
                                    className={`relative z-10 h-[32px] px-4 flex items-center rounded-full text-[13px] font-bold transition-colors duration-300 whitespace-nowrap ${isActive ? 'text-black' : 'text-white/70 hover:text-white'}`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FollowsDrawer;
