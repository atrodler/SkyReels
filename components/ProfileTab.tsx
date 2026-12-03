import React, { useState, useEffect, useRef, useLayoutEffect, useMemo, useImperativeHandle } from 'react';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { flushSync } from 'react-dom';
import { useBackState } from '../hooks/useBackState';
import { useSwipePager } from '../hooks/useSwipePager';
import { Icons, CURRENT_USER, linkifyText, extractProfileLinks } from '../constants';
import { getAuthorFeed, getActorFeeds, getActorLists, followUser, unfollowUser, getProfile } from '../services/atp';
import { useAuthorFeedQuery, useProfileQuery } from '../hooks/useQueries';
import UserHandle from './UserHandle';
import { User, Post } from '../types';
import FeedItem from './FeedItem';
import { TextPostThumbnail } from './TextPostThumbnail';
import { useImagePreload } from "../hooks/useImagePreload";
import { useAppStore } from '../store/useAppStore';
import { OUT_OF_FOCUS_CLASS, TAB_SWIPE_SETTLE_MS } from '../config';
import { animateValue, type SwipeDirection, type SwipeMover } from '../hooks/useTabSwipe';

/** What App's horizontal swipe can ask the profile (hooks/useTabSwipe.ts). */
export interface ProfileSwipeHandle {
    /** Moves between Posts / Replies / Media / Feeds / Lists, or null at the
     *  ends (or while a post is open), so the swipe goes on to the next screen. */
    subTabMover: (direction: SwipeDirection) => SwipeMover | null;
}

const PROFILE_TAB_IDS = ['Posts', 'Replies', 'Media', 'Feeds', 'Lists'];

interface ProfileTabProps {
    swipeRef?: React.Ref<ProfileSwipeHandle>;
    user?: User | null;
    currentUser?: User | null;
    onBack?: () => void;
    activeTab?: string;
    onTabChange?: (tab: string) => void;
    onOpenProfileMenu?: (user: User) => void;
    onShareProfile?: (user: User) => void;
    onEditProfile?: () => void;
    onOpenIdentityDetails?: (user: User) => void;
    onOpenLinks?: () => void;
    onPostClick?: (post: Post) => void;
    onMessageUser?: (user: User) => void;
    onOpenFollows?: (type: 'followers' | 'following', user: User) => void;
    // FeedItem Props for Internal Navigation
    selectedPost?: Post | null;
    onSelectPost?: (post: Post | null) => void;
    onUserClick?: (user: User) => void;
    onTagClick?: (tag: string) => void;
    onCommentClick?: (post: Post) => void;
    onTogglePause?: () => void;
    isPaused?: boolean;
    isMuted?: boolean;
    onToggleMute?: () => void;
    onToggleSave?: (post: Post) => void;
    onContextMenuClick?: (post: Post) => void;
    onSetFullScreen?: (isFull: boolean) => void;
    onSetPaused?: (paused: boolean) => void;
    isSaved?: boolean;
    checkIsSaved?: (post: Post) => boolean;
    onQuoteClick?: (post: Post) => void;
    isFocusLocked?: boolean;
    onToggleFocusLock?: (locked: boolean) => void;
    isDrawerOpen?: boolean;
    onDiscover?: () => void;
}

const EmptyStateCTA: React.FC<{ tab: string, isCurrentUser: boolean, onDiscover?: () => void }> = ({ tab, isCurrentUser, onDiscover }) => {
    return (
        <div className="flex flex-col items-center justify-center pt-24 pb-32 px-10 text-center animate-fade-in w-full h-full">
            <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(59,130,246,0.15)]">
                {tab === 'Posts' && <Icons.VideoOff className="text-blue-400" size={28} strokeWidth={2.5} />}
                {tab === 'Replies' && <Icons.MessageCircle className="text-blue-400" size={28} strokeWidth={2.5} />}
                {tab === 'Feeds' && <Icons.Hash className="text-blue-400" size={28} strokeWidth={2.5} />}
                {tab === 'Lists' && <Icons.List className="text-blue-400" size={28} strokeWidth={2.5} />}
                {tab === 'Media' && <Icons.Image className="text-blue-400" size={28} strokeWidth={2.5} />}
            </div>
            <h3 className="text-xl font-black text-white mb-2 tracking-tight">
                {tab === 'Replies' ? 'No Replies Yet' : `No ${tab} Yet`}
            </h3>
            <p className="text-gray-400 text-[13px] font-medium mb-8 max-w-[240px] leading-relaxed">
                {tab === 'Posts' && (isCurrentUser ? "Share your first video or post with the world." : "This user hasn't posted anything yet.")}
                {tab === 'Replies' && (isCurrentUser ? "Join the conversation! Your replies will appear here." : "This user hasn't replied to anything yet.")}
                {tab === 'Feeds' && (isCurrentUser ? "Discover and pin custom algorithmic feeds." : "This user hasn't created or pinned any feeds.")}
                {tab === 'Lists' && (isCurrentUser ? "Create or follow lists to organize your community." : "This user doesn't have any lists.")}
                {tab === 'Media' && (isCurrentUser ? "Your photo and video posts will appear here." : "This user hasn't posted any media yet.")}
            </p>
            {isCurrentUser && onDiscover && (tab === 'Feeds' || tab === 'Lists' || tab === 'Posts' || tab === 'Media') && (
                <button onClick={onDiscover} className="group relative px-8 py-3.5 bg-white text-black rounded-full font-bold text-sm tracking-wide shadow-[0_0_20px_rgba(255,255,255,0.2)] hover:scale-105 active:scale-95 transition-all outline-none">
                    <span className="relative z-10 flex items-center gap-2">Discover content <Icons.ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" /></span>
                </button>
            )}
        </div>
    );
};

const PostGrid: React.FC<{ posts: Post[]; isLoading: boolean; isFetchingMore: boolean; onPostClick?: (post: Post) => void; isCurrentUser: boolean; onDiscover?: () => void; tabName: string }> = ({ posts, isLoading, isFetchingMore, onPostClick, isCurrentUser, onDiscover, tabName }) => {
    if (isLoading && posts.length === 0) {
        return (
            <div className="grid grid-cols-3 gap-0.5 w-full">
                {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="aspect-[3/4] bg-white/5 animate-pulse rounded-sm" />
                ))}
            </div>
        );
    }

    if (!isLoading && posts.length === 0) {
        return <EmptyStateCTA tab={tabName} isCurrentUser={isCurrentUser} onDiscover={onDiscover} />;
    }

    return (
        <div className="grid grid-cols-3 gap-0.5 w-full pb-32">
            {posts.map((post) => (
                <div
                    key={post.id}
                    onClick={() => onPostClick?.(post)}
                    className="relative group cursor-pointer overflow-hidden bg-[#1a1a1a] aspect-[3/4] hover:opacity-100 opacity-95 transition-opacity"
                >
                    {post.imageUrl ? (
                        <img loading="lazy" src={post.imageUrl} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" alt="" />
                    ) : (
                        <TextPostThumbnail text={post.text} className="absolute inset-0 z-0" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-40 group-hover:opacity-60 transition-opacity" />
                    <div className="absolute bottom-2 left-2 flex items-center gap-1">
                        {post.videoUrl ? (
                            <Icons.Play size={10} className="text-white fill-white" />
                        ) : post.imageUrl ? (
                            <Icons.Image size={10} className="text-white" />
                        ) : (
                            <Icons.MessageSquare size={10} className="text-white" />
                        )}
                        <span className="text-[10px] font-bold text-white drop-shadow-md">{post.likesCount}</span>
                    </div>
                </div>
            ))}
            {isFetchingMore && Array.from({ length: 3 }).map((_, i) => (
                <div key={`more-${i}`} className="aspect-[3/4] bg-white/5 animate-pulse" />
            ))}
        </div>
    );
};

interface FeedRowProps { feed: any; onTogglePin?: (id: string) => void; }
const FeedRow: React.FC<FeedRowProps> = ({ feed }) => {
    const Icon = Icons.Hash;
    return (
        <div className="bg-[#121212] border border-white/5 rounded-2xl p-3 flex items-center justify-between group hover:border-white/10 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
                {feed.avatar ? (
                    <img src={feed.avatar} className="w-10 h-10 rounded-xl object-cover border border-white/5" alt="" />
                ) : (
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        <Icon size={18} strokeWidth={2.5} />
                    </div>
                )}
                <div className="min-w-0">
                    <h3 className="font-bold text-sm truncate text-white">{feed.name}</h3>
                    <p className="text-[10px] text-gray-500 line-clamp-1">{feed.description}</p>
                </div>
            </div>
            <div className="flex items-center gap-2 pl-2">
                <button className="w-8 h-8 rounded-lg flex items-center justify-center transition-all bg-white/5 text-gray-600 hover:text-white hover:bg-white/10">
                    <Icons.AtSign size={14} className="rotate-45" />
                </button>
            </div>
        </div>
    )
};

const AvatarLightbox: React.FC<{ rect: DOMRect; src: string; onClose: () => void }> = ({ rect, src, onClose }) => {
    const [isActive, setIsActive] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const [imgStyle, setImgStyle] = useState<React.CSSProperties>({
        position: 'absolute',
        top: 0,
        left: 0,
        width: rect.width,
        height: rect.height,
        borderRadius: '50%',
        transform: 'translateZ(0)',
        opacity: 0
    });

    useLayoutEffect(() => {
        if (!containerRef.current) return;
        const containerRect = containerRef.current.getBoundingClientRect();
        const startTop = rect.top - containerRect.top;
        const startLeft = rect.left - containerRect.left;

        setImgStyle({
            position: 'absolute',
            top: startTop,
            left: startLeft,
            width: rect.width,
            height: rect.height,
            borderRadius: '50%',
            transform: 'translateZ(0)',
            transition: 'none',
            opacity: 1
        });

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                setIsActive(true);
                const size = Math.min(containerRect.width * 0.9, 380);
                const targetTop = (containerRect.height - size) / 2;
                const targetLeft = (containerRect.width - size) / 2;

                setImgStyle({
                    position: 'absolute',
                    top: targetTop,
                    left: targetLeft,
                    width: size,
                    height: size,
                    borderRadius: '50%',
                    transform: 'translateZ(0)',
                    opacity: 1,
                    transition: 'all 0.4s ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
                });
            });
        });
    }, [rect]);

    const handleClose = () => {
        if (!containerRef.current || isClosing) return;
        setIsClosing(true);
        setIsActive(false);

        const containerRect = containerRef.current.getBoundingClientRect();
        const endTop = rect.top - containerRect.top;
        const endLeft = rect.left - containerRect.left;

        setImgStyle({
            position: 'absolute',
            top: endTop,
            left: endLeft,
            width: rect.width,
            height: rect.height,
            borderRadius: '50%',
            transform: 'translateZ(0)',
            opacity: 1,
            transition: 'all 0.35s ease-[cubic-bezier(0.32,0.72,0,1)]',
            boxShadow: 'none'
        });
        setTimeout(onClose, 350);
    };

    return (
        <div ref={containerRef} className="absolute inset-0 z-[200] flex items-center justify-center" onClick={handleClose}>
            <div className={`absolute inset-0 bg-black/90 backdrop-blur-xl transition-opacity duration-300 ease-out ${isActive ? 'opacity-100' : 'opacity-0'}`} />
            <img
                src={src}
                className="z-[210] object-cover cursor-zoom-out"
                style={imgStyle}
                alt="Enlarged profile"
                onClick={(e) => { e.stopPropagation(); handleClose(); }}
            />
        </div>
    );
};

const ProfileTab: React.FC<ProfileTabProps> = ({
    user: propUser,
    currentUser,
    onBack,
    activeTab, onTabChange, onOpenProfileMenu, onShareProfile, onEditProfile,
    onOpenIdentityDetails, onOpenLinks, onPostClick, onMessageUser, onOpenFollows,
    selectedPost, onSelectPost, onUserClick, onTagClick,
    onContextMenuClick, onSetFullScreen, onSetPaused, isSaved, checkIsSaved, onQuoteClick, isDrawerOpen, onDiscover, onCommentClick,
    swipeRef,
}) => {
    const { isFullScreenHeld, isFocusLocked } = useAppStore();
    const [stats, setStats] = useState<any>(null);
    const [internalTab, setInternalTab] = useState('Posts');
    const [isFollowing, setIsFollowing] = useState(false);
    const [showHandle, setShowHandle] = useState(false);
    const [isBioExpanded, setIsBioExpanded] = useState(false);
    const [scrollY, setScrollY] = useState(0);

    const avatarRef = useRef<HTMLImageElement>(null);
    const [avatarRect, setAvatarRect] = useState<DOMRect | null>(null);

    // Back undoes swipes/taps between the profile's tabs too.
    useBackState<string>('profileSubTab', {
        kind: 'view', tab: 3, key: activeTab || internalTab, value: activeTab || internalTab,
        restore: (tab) => { if (tab) setInternalTab(tab); },
    });

    useBackState<any>('avatar', {
        kind: 'overlay', tab: 3, key: avatarRect ? 'open' : '', value: avatarRect,
        restore: (rect) => setAvatarRect(rect ?? null),
    });

    // Touch gesture state removed - horizontal swipe is handled by the parent scroll container
    // const [isFocusLocked, setIsFocusLocked] = useState(false); // This line was moved to props

    const [feeds, setFeeds] = useState<any[]>([]);
    const [lists, setLists] = useState<any[]>([]);

    const [loadingFeedsLists, setLoadingFeedsLists] = useState<Record<string, boolean>>({});
    const [tabErrors, setTabErrors] = useState<Record<string, string>>({});

    const [profileFeedIndex, setProfileFeedIndex] = useState(0);
    const profileFeedRef = useRef<HTMLDivElement>(null);
    useSwipePager(profileFeedRef, !!selectedPost);

    const user = propUser || currentUser || CURRENT_USER;
    const isCurrentUser = (currentUser && user.id === currentUser.id) || (!currentUser && user.id === CURRENT_USER.id);
    const activeUserIdRef = useRef<string>(user.id);

    const { data: profileQueryData, refetch: refetchProfile } = useProfileQuery(user.handle || user.id);
    const fullProfile = profileQueryData || null;

    const displayFollowers = fullProfile?.followers ?? user.followers;
    const displayFollowing = fullProfile?.following ?? user.following;
    const displayPostsCount = fullProfile?.postsCount ?? user.postsCount;

    useEffect(() => {
        const interval = setInterval(() => {
            setShowHandle(prev => !prev);
        }, 4000);
        return () => clearInterval(interval);
    }, []);

    const currentTabId = activeTab || internalTab;

    const activeFilter = currentTabId === 'Posts' ? 'posts_no_replies' : 
                         currentTabId === 'Replies' ? 'posts_with_replies' : 
                         currentTabId === 'Media' ? 'posts_with_media' : null;

    const { data: feedData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, isError, refetch } = useAuthorFeedQuery(user.id, activeFilter || 'posts_no_replies');
    const RQ_posts = useMemo(() => feedData?.pages.flatMap(p => p.posts) || [], [feedData]);

    const activeList = useMemo(() => {
        if (currentTabId === 'Posts' || currentTabId === 'Media' || currentTabId === 'Replies') return RQ_posts;
        return [];
    }, [currentTabId, RQ_posts]);

    const isLoadingActiveTab = activeFilter ? (isFetching && !isFetchingNextPage && activeList.length === 0) : loadingFeedsLists[currentTabId];

    useEffect(() => {
        activeUserIdRef.current = user.id;
        setIsFollowing(!!user.viewer?.following);

        setFeeds([]);
        setLists([]);
        setInternalTab('Posts');
        setIsBioExpanded(false);
        setLoadingFeedsLists({});

        if (onTabChange) onTabChange('Posts');

        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
        }
        setScrollY(0);
    }, [user.id]);

    const fetchTabData = async (tabId: string, isLoadMore = false) => {
        if (tabId !== 'Feeds' && tabId !== 'Lists') {
            if (activeFilter && !isLoadMore) refetch();
            else if (isLoadMore && hasNextPage && !isFetchingNextPage) fetchNextPage();
            return;
        }

        if (loadingFeedsLists[tabId] || isLoadMore) return; // Feeds and Lists don't paginate yet

        const targetUserId = user.id;
        setLoadingFeedsLists(prev => ({ ...prev, [tabId]: true }));
        setTabErrors(prev => ({ ...prev, [tabId]: '' }));
        try {
            if (tabId === 'Feeds') {
                const data = await getActorFeeds(targetUserId);
                if (activeUserIdRef.current !== targetUserId) return;
                setFeeds(data);
            } else if (tabId === 'Lists') {
                const data = await getActorLists(targetUserId);
                if (activeUserIdRef.current !== targetUserId) return;
                setLists(data);
            }
        } catch (e) {
            if (activeUserIdRef.current === targetUserId) {
                setTabErrors(prev => ({ ...prev, [tabId]: 'Failed to load content' }));
            }
        } finally {
            if (activeUserIdRef.current === targetUserId) {
                setLoadingFeedsLists(prev => ({ ...prev, [tabId]: false }));
            }
        }
    };

    const handleAvatarClick = (e: React.MouseEvent) => {
        if (avatarRef.current) {
            const rect = avatarRef.current.getBoundingClientRect();
            setAvatarRect(rect);
        }
    };

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    // Pull to refresh: the profile, its posts, and the open Feeds/Lists tab.
    const refreshProfile = () => Promise.all([
        refetchProfile(),
        activeFilter ? refetch() : fetchTabData(currentTabId),
    ]);
    const { pullY, isRefreshing, pullTransition, pullHandlers } = useGestures(refreshProfile, scrollContainerRef);
    const stickyHeaderRef = useRef<HTMLDivElement>(null);
    const isRestoringRef = useRef(false);

    const handleTabChange = (newTabId: string) => {
        if (onTabChange) onTabChange(newTabId);
        else setInternalTab(newTabId);

        if (newTabId === 'Feeds' && feeds.length === 0) fetchTabData('Feeds');
        if (newTabId === 'Lists' && lists.length === 0) fetchTabData('Lists');
    };

    // Horizontal swipes: only one tab's content exists at a time, so it follows
    // the finger, leaves to the side, and the next tab slides in from the other.
    const tabContentRef = useRef<HTMLDivElement>(null);
    useImperativeHandle(swipeRef, () => ({
        subTabMover: (direction) => {
            const el = tabContentRef.current;
            if (!el || selectedPost) return null;
            const target = PROFILE_TAB_IDS.indexOf(currentTabId) + direction;
            if (target < 0 || target >= PROFILE_TAB_IDS.length) return null;
            const width = el.clientWidth;
            const place = (x: number) => {
                el.style.transform = x ? `translateX(${x}px)` : '';
                el.style.opacity = x ? String(1 - Math.min(Math.abs(x) / width, 1) * 0.6) : '';
            };
            return {
                move: (dx) => place(-direction * Math.min(dx, width)),
                settle: (go) => {
                    const from = parseFloat(el.style.transform.replace('translateX(', '')) || 0;
                    if (!go) { animateValue(from, 0, TAB_SWIPE_SETTLE_MS, place); return; }
                    animateValue(from, -direction * width, TAB_SWIPE_SETTLE_MS / 2, place, () => {
                        // Render the new tab now, so it is what slides in.
                        flushSync(() => handleTabChange(PROFILE_TAB_IDS[target]));
                        animateValue(direction * width * 0.35, 0, TAB_SWIPE_SETTLE_MS, place);
                    });
                },
            };
        },
    }));

    useImagePreload(activeList, profileFeedIndex, 5);

    useEffect(() => {
        if (selectedPost && activeList.length > 0) {
            const index = activeList.findIndex(p => p.id === selectedPost.id);
            if (index !== -1) {
                setProfileFeedIndex(index);
                setTimeout(() => {
                    if (profileFeedRef.current) {
                        profileFeedRef.current.scrollTo({ top: index * profileFeedRef.current.clientHeight, behavior: 'auto' });
                    }
                }, 0);
            }
        }
    }, [selectedPost]);

    const handleProfileFeedScroll = () => {
        if (profileFeedRef.current) {
            const el = profileFeedRef.current;
            const index = Math.round(el.scrollTop / el.clientHeight);
            if (index !== profileFeedIndex) {
                setProfileFeedIndex(index);
            }
        }
    };

    const profileSentinelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const sentinel = profileSentinelRef.current;
        if (!sentinel) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) {
                    if (activeFilter && hasNextPage && !isFetchingNextPage) {
                        fetchNextPage();
                    }
                }
            },
            { threshold: 0.1 }
        );

        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [activeFilter, fetchNextPage, hasNextPage, isFetchingNextPage]);

    const PROFILE_TABS = [
        { id: 'Posts', label: 'Posts', icon: Icons.Grid },
        { id: 'Replies', label: 'Replies', icon: Icons.MessageCircle },
        { id: 'Media', label: 'Media', icon: Icons.Image },
        { id: 'Feeds', label: 'Feeds', icon: Icons.Hash },
        { id: 'Lists', label: 'Lists', icon: Icons.List }
    ];

    useLayoutEffect(() => {
        const scrollEl = scrollContainerRef.current;
        const stickyEl = stickyHeaderRef.current;
        if (scrollEl && stickyEl) {
            const stickyThreshold = stickyEl.offsetTop - 52;
            if (scrollEl.scrollTop > stickyThreshold) {
                scrollEl.scrollTo({ top: stickyThreshold, behavior: 'auto' });
            }
        }
    }, [currentTabId]);


    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        if (isRestoringRef.current) return;
        const target = e.currentTarget;
        setScrollY(target.scrollTop);

        if (target.scrollHeight - target.scrollTop - target.clientHeight < 200) {
            if (activeFilter && hasNextPage && !isFetchingNextPage) {
                fetchNextPage();
            }
        }
    };

    const tabsScrollRef = useRef<HTMLDivElement>(null);
    const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

    useEffect(() => {
        const tab = tabRefs.current[currentTabId];
        const container = tabsScrollRef.current;
        if (tab && container) container.scrollTo({ left: tab.offsetLeft - (container.clientWidth / 2) + (tab.offsetWidth / 2), behavior: 'smooth' });
    }, [currentTabId]);

    const handleFollowToggle = async () => {
        if (!user) return;
        const originalFollowing = isFollowing;
        setIsFollowing(!originalFollowing);
        try {
            if (originalFollowing && user.viewer?.following) {
                await unfollowUser(user.viewer.following);
            } else {
                await followUser(user.id);
            }
        } catch (e) {
            setIsFollowing(originalFollowing);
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

    const renderReplies = () => {
        if (isLoadingActiveTab && activeList.length === 0) {
            return <div className="p-10 text-center text-gray-500 text-xs font-bold uppercase tracking-widest">Loading replies...</div>;
        }
        if (activeList.length === 0) {
            return <EmptyStateCTA tab="Replies" isCurrentUser={isCurrentUser} onDiscover={onDiscover} />;
        }
        return (
            <div className="flex flex-col pb-32">
                {activeList.map((reply) => (
                    <div key={reply.id} className="p-4 border-b border-white/5 hover:bg-white/5 transition-colors group cursor-pointer flex gap-3 pb-3 pt-4" onClick={() => onCommentClick?.(reply)}>
                        <div className="flex flex-col items-center flex-shrink-0 relative z-10 pt-0.5">
                            <img src={reply.author?.avatarUrl || user.avatarUrl} className="w-[36px] h-[36px] rounded-full border border-black/40 object-cover bg-zinc-900" alt="" onClick={(e) => { e.stopPropagation(); onUserClick?.(reply.author || user); }} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0 h-5">
                                <div className="flex items-center min-w-0 mt-2">
                                    <span className="text-white font-bold text-[13px] truncate whitespace-nowrap mr-1.5">{reply.author?.displayName || user.displayName}</span>
                                    <div className="scale-[0.8] origin-left opacity-60 mt-0.5 max-w-[120px] truncate"><UserHandle handle={reply.author?.handle || user.handle} variant="comment" /></div>
                                    <span className="text-[9px] text-zinc-600 font-bold whitespace-nowrap ml-1 mt-0.5">· {reply.createdAt}</span>
                                </div>
                                <span className="text-[9px] text-zinc-600 uppercase font-black tracking-tight mt-1.5 ml-auto">Replied</span>
                            </div>
                            <div className="text-zinc-200 leading-snug font-normal break-words text-[13.5px] pb-1.5 mt-2">
                                {linkifyText(reply.text)}
                            </div>
                            <div className="flex items-center gap-5 mt-1.5 text-zinc-500">
                                <div className="flex items-center gap-1.5 hover:text-blue-400 transition-colors"><Icons.MessageCircle size={14} /> <span className="text-[11px] font-bold tabular-nums">{reply.commentsCount || 0}</span></div>
                                <div className="flex items-center gap-1.5 hover:text-pink-600 transition-colors"><Icons.Heart size={14} /> <span className="text-[11px] font-bold tabular-nums">{reply.likesCount || 0}</span></div>
                            </div>
                        </div>
                    </div>
                ))}
                {isFetchingNextPage && (
                    <div className="py-8 flex justify-center"><Icons.Loader2 className="animate-spin text-gray-700" size={20} /></div>
                )}
            </div>
        );
    };

    const renderFeedsShowcase = () => {
        if (loadingFeedsLists['Feeds'] && feeds.length === 0) {
            return <div className="p-10 text-center text-gray-500 text-xs font-bold uppercase tracking-widest">Loading feeds...</div>;
        }
        if (feeds.length === 0) {
            return <EmptyStateCTA tab="Feeds" isCurrentUser={isCurrentUser} onDiscover={onDiscover} />;
        }
        return (
            <div className="p-4 space-y-3 pb-32">
                {feeds.map(feed => (
                    <FeedRow key={feed.id} feed={feed} />
                ))}
            </div>
        );
    };

    const renderLists = () => {
        if (loadingFeedsLists['Lists'] && lists.length === 0) {
            return <div className="p-10 text-center text-gray-500 text-xs font-bold uppercase tracking-widest">Loading lists...</div>;
        }
        if (lists.length === 0) {
            return <EmptyStateCTA tab="Lists" isCurrentUser={isCurrentUser} onDiscover={onDiscover} />;
        }
        return (
            <div className="p-4 space-y-3 pb-32">
                {lists.map(list => (
                    <div key={list.id} className="bg-[#121212] border border-white/5 rounded-2xl p-4 flex items-center gap-4">
                        {list.avatar ? (
                            <img src={list.avatar} className="w-12 h-12 rounded-xl object-cover" alt="" />
                        ) : (
                            <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-gray-500">
                                <Icons.List size={24} />
                            </div>
                        )}
                        <div>
                            <h3 className="font-bold text-white text-sm">{list.name}</h3>
                            <p className="text-xs text-gray-500">{list.description || 'No description'}</p>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    if (selectedPost) {
        const displayList = activeList.length > 0 ? activeList : [selectedPost];
        return (
            <div className="absolute inset-0 z-50 bg-black animate-slide-up">
                <div className={`absolute top-[7px] left-[60px] z-[60] transition-opacity duration-300 ${(isFullScreenHeld || isFocusLocked) ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}>
                    <button
                        onClick={() => onSelectPost?.(null)}
                        aria-label="Back"
                        className={`w-[40px] h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : ''}`}
                    >
                        <Icons.ArrowLeft size={20} />
                    </button>
                </div>
                <div
                    ref={profileFeedRef}
                    className="w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-behavior-y-contain touch-pan-y"
                    style={{ overflowAnchor: 'none' }}
                    onScroll={handleProfileFeedScroll}
                >
                    {displayList.map((post, index) => {
                        if (Math.abs(index - profileFeedIndex) > 2) {
                            return <div key={post.id} className="relative w-full h-full bg-black snap-start snap-stop-always" />;
                        }
                        return (
                            <FeedItem
                                key={post.id}
                                post={post}
                                isActive={index === profileFeedIndex}
                                onUserClick={onUserClick}
                                onTagClick={onTagClick}
                            />
                        );
                    })}
                    {activeFilter && hasNextPage && !isFetchingNextPage && (
                        <div ref={profileSentinelRef} className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black">
                            <div className="w-2 h-2 rounded-full bg-white/10" />
                        </div>
                    )}
                    {isFetchingNextPage && (
                        <div className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black">
                            <Icons.Loader2 className="animate-spin text-white/40" size={28} />
                        </div>
                    )}
                </div>
            </div>
        );
    }

    const rawDescription = user.description || "Digital explorer on the open social web. 🌌 Building cool things for the future of social.";
    const { cleanBio: bioText, links: bioLinks } = extractProfileLinks(rawDescription);
    const shouldTruncate = bioText.length > 140;

    // When the tabs bar has become sticky (both header + tabs pinned), fuse them into one glass panel
    const tabsStickyThreshold = (stickyHeaderRef.current?.offsetTop ?? 160) - 52;
    const tabsAreFused = scrollY >= tabsStickyThreshold;

    return (
        <div className="w-full h-full bg-black relative overflow-hidden">
            <div className="absolute top-[-100px] left-[-20%] right-[-20%] h-[600px] bg-gradient-to-b from-[#1a1a1a] via-[#0a0a0a] to-transparent opacity-80 pointer-events-none rounded-[100%] blur-3xl z-[-1]"></div>

            {/* Pull to refresh: in the gap below the toolbar (drawn above the list, below the toolbar). */}
            <RefreshIndicator pullY={pullY} isRefreshing={isRefreshing} top={52} className="z-[100]" />
            {/* IMPORTANT: Keyed container to force remount on user switch to clear scroll state */}
            <div
                key={user.id}
                ref={scrollContainerRef}
                className="w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar pb-20 overscroll-behavior-y-contain"
                onScroll={handleScroll}
                {...pullHandlers}
            >
                {/* Header Toolbar */}
                <div className={`flex items-start justify-between px-3 pt-[7px] sticky top-0 z-[160] h-[52px] backdrop-blur-xl transition-colors duration-300 ${tabsAreFused ? 'bg-[#0a0a0a]/75' : 'bg-[#0a0a0a]/60'} ${isFocusLocked ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}>
                    <div className="flex items-center gap-1 flex-shrink-0 min-w-[88px]">
                        {onBack && !isCurrentUser && (
                            // ml-[48px]: one grid step right of the menu button (MainHeader, 12-52 px), drawn above this toolbar.
                            <button onClick={onBack} aria-label="Back" className={`ml-[48px] w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}>
                                <Icons.ChevronLeft size={20} />
                            </button>
                        )}
                    </div>

                    {/* Center: Interactive Identity */}
                    <div className={`flex-1 h-[40px] overflow-hidden relative mx-2`}>
                        <div
                            onClick={() => onOpenIdentityDetails?.(user)}
                            className={`w-full h-full flex flex-col transition-transform duration-700 cubic-bezier(0.4, 0, 0.2, 1) cursor-pointer group ${showHandle ? '-translate-y-[40px]' : 'translate-y-0'}`}
                            title="View Identity Details"
                        >
                            <div className="h-[40px] flex items-center justify-center flex-shrink-0">
                                <h2 className="text-lg font-black text-white leading-tight truncate w-full text-center group-hover:text-blue-400 transition-colors">{user.displayName}</h2>
                            </div>
                            <div className="h-[40px] flex items-center justify-center flex-shrink-0">
                                <div className="scale-90 opacity-90 group-hover:opacity-100 transition-opacity"><UserHandle handle={user.handle} /></div>
                            </div>
                        </div>
                    </div>

                    {/* mr-[48px]: one grid step left of the notifications button (MainHeader), drawn above this toolbar. */}
                    <div className="flex items-center gap-2 flex-shrink-0 min-w-[88px] justify-end">
                        <button onClick={() => onOpenProfileMenu?.(user)} aria-label="Profile options" className={`mr-[48px] w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : ''}`}>
                            <Icons.MoreHorizontal size={20} />
                        </button>
                    </div>
                </div>

                {/* Everything below the toolbar follows a pull to refresh (the toolbar stays). */}
                <div style={{ transform: pullY > 0 ? `translateY(${pullY}px)` : undefined, transition: pullTransition ?? 'none' }}>
                {/* Content Area */}
                <div className="px-6 pt-2 pb-6 flex flex-col gap-1.5">
                    {/* Layout: Stats Left, Avatar Right */}
                    <div className="flex items-center gap-4">
                        {/* Stats Pill */}
                        <div className="flex-1 flex items-center justify-between bg-white/5 rounded-2xl p-2.5 border border-white/5 shadow-inner h-[58px]">
                            <div className="text-center flex-1 border-r border-white/5 last:border-0"><div className="text-base font-black text-white">{displayPostsCount || 0}</div><div className="text-[9px] uppercase font-bold text-gray-500">Posts</div></div>
                            <div className="text-center flex-1 border-r border-white/5 last:border-0 cursor-pointer hover:bg-white/5 active:bg-white/10 rounded-lg transition-colors py-1" onClick={() => onOpenFollows?.('followers', user)}><div className="text-base font-black text-white">{displayFollowers.toLocaleString()}</div><div className="text-[9px] uppercase font-bold text-gray-500">Followers</div></div>
                            <div className="text-center flex-1 cursor-pointer hover:bg-white/5 active:bg-white/10 rounded-lg transition-colors py-1" onClick={() => onOpenFollows?.('following', user)}><div className="text-base font-black text-white">{displayFollowing.toLocaleString()}</div><div className="text-[9px] uppercase font-bold text-gray-500">Following</div></div>
                        </div>

                        {/* Avatar */}
                        <div className="flex-shrink-0 w-20 h-20">
                            <div className="w-full h-full rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 shadow-xl overflow-hidden active:scale-95 transition-transform cursor-zoom-in" onClick={handleAvatarClick}>
                                <img ref={avatarRef} src={user.avatarUrl} className="w-full h-full rounded-full object-cover bg-black" alt={user.displayName} />
                            </div>
                        </div>
                    </div>

                    {/* Actions - Tight Spacing (gap-1.5 = 6px) */}
                    <div className="flex items-center gap-2 mt-1">
                        {!isCurrentUser && !user.cannotMessage && (
                            <button
                                onClick={() => onMessageUser?.(user)}
                                className="h-11 w-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex items-center justify-center transition-all active:scale-90 shadow-lg"
                            >
                                <Icons.MessageCircle size={20} />
                            </button>
                        )}
                        <button
                            onClick={isCurrentUser ? onEditProfile : handleFollowToggle}
                            className={`h-11 flex-1 rounded-xl font-bold text-sm shadow-[0_0_15px_rgba(255,255,255,0.1)] hover:scale-[1.01] active:scale-95 transition-all ${isCurrentUser || isFollowing ? 'bg-white/10 text-white border border-white/20' : 'bg-white text-black'}`}
                        >
                            {isCurrentUser ? 'Edit profile' : (isFollowing ? 'Following' : 'Follow')}
                        </button>
                        {bioLinks.length > 0 && (
                            <button onClick={onOpenLinks} className="h-11 w-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex items-center justify-center transition-all active:scale-90 shadow-lg" title="Links">
                                <Icons.Link size={20} />
                            </button>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); onShareProfile?.(user); }} className="h-11 w-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex items-center justify-center transition-all active:scale-90 shadow-lg" title="Share">
                            <Icons.Share2 size={20} />
                        </button>
                    </div>

                    {/* Bio Section */}
                    <div className="px-1 mt-1">
                        <div
                            className="relative"
                            onClick={() => shouldTruncate && setIsBioExpanded(!isBioExpanded)}
                        >
                            <p className={`text-[13px] text-gray-300 leading-relaxed font-medium transition-all ${isBioExpanded ? '' : 'line-clamp-3 cursor-pointer'}`}>
                                {linkifyText(bioText, handleBioHandleClick)}
                            </p>
                            {shouldTruncate && !isBioExpanded && (
                                <span className="absolute bottom-0 right-0 bg-[#0a0a0a] pl-2 text-[12px] font-bold text-gray-500 hover:text-white cursor-pointer select-none">
                                    ...more
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div ref={stickyHeaderRef} className="sticky top-[52px] z-20 w-full">
                    <div ref={tabsScrollRef} className="bg-[#0a0a0a]/75 backdrop-blur-xl border-b border-white/5 w-full flex items-center px-2 py-2 gap-1 relative z-20 shadow-sm transition-all duration-300">
                        {PROFILE_TABS.map((tab) => {
                            const isActive = currentTabId === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    ref={(el) => { tabRefs.current[tab.id] = el; }}
                                    onClick={() => handleTabChange(tab.id)}
                                    className={`flex-1 flex justify-center px-2 py-2 text-sm font-bold tracking-wide rounded-full transition-all duration-200 relative items-center gap-1.5 ${isActive ? 'bg-white text-black shadow-lg' : 'bg-transparent text-gray-500 hover:text-white hover:bg-white/5'}`}
                                >
                                    <tab.icon size={16} strokeWidth={isActive ? 2.5 : 2} />
                                    <span>{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div ref={tabContentRef} className="w-full min-h-screen">
                    {tabErrors[currentTabId] ? (
                        <div onClick={() => fetchTabData(currentTabId)} className="p-20 mt-10 flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform group">
                            <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:bg-red-500/20 transition-colors">
                                <Icons.WifiOff size={28} className="text-red-500" />
                            </div>
                            <div className="text-gray-400 text-sm font-bold text-center max-w-[200px] mb-5">{tabErrors[currentTabId]}</div>
                            <button className="px-6 py-2.5 bg-white/5 hover:bg-white/10 rounded-full font-bold text-[11px] text-white uppercase tracking-[0.2em] transition-colors">Try Again</button>
                        </div>
                    ) : (
                        <>
                            {currentTabId === 'Posts' && (
                                <PostGrid
                                    posts={activeList}
                                    isLoading={isLoadingActiveTab}
                                    isFetchingMore={isFetchingNextPage}
                                    onPostClick={onSelectPost ? onSelectPost : onPostClick}
                                    isCurrentUser={isCurrentUser}
                                    onDiscover={onDiscover}
                                    tabName="Posts"
                                />
                            )}
                            {currentTabId === 'Media' && (
                                <PostGrid
                                    posts={activeList}
                                    isLoading={isLoadingActiveTab}
                                    isFetchingMore={isFetchingNextPage}
                                    onPostClick={onSelectPost ? onSelectPost : onPostClick}
                                    isCurrentUser={isCurrentUser}
                                    onDiscover={onDiscover}
                                    tabName="Media"
                                />
                            )}
                            {currentTabId === 'Replies' && renderReplies()}
                            {currentTabId === 'Feeds' && renderFeedsShowcase()}
                            {currentTabId === 'Lists' && renderLists()}
                        </>
                    )}
                </div>
                </div>
            </div>
            {avatarRect && <AvatarLightbox rect={avatarRect} src={user.avatarUrl} onClose={() => setAvatarRect(null)} />}
        </div>
    );
};

export default React.memo(ProfileTab);
