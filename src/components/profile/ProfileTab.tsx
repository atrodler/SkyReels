import { useGiveStatusLight } from '../../utils/statusLight';
import { isAutomated, tickOf } from '../../utils/verification';
import { readMoreOpened, setOpenedList, useOpenedList } from '../../utils/openedList';
import { useModerationOpts } from '../../hooks/usePreferences';
import ProfileBanner, { useCover } from '../desktop/ProfileBanner';
import { isBannerCovered } from '../../utils/moderation';
import React, { useContext, useState, useEffect, useRef, useLayoutEffect, useImperativeHandle } from 'react';
import { followLabel } from '../../utils/followLabel';
import { useProfileLinks } from '../../hooks/useProfileLinks';
import { goBack } from '../../services/backNavigation';
import { useGestures } from '../../hooks/useGestures';
import { RefreshIndicator } from '../shared/RefreshIndicator';
import { flushSync } from 'react-dom';
import { useBackState } from '../../hooks/useBackState';
import { SegmentTabs } from '../shared/SegmentTabs';
import { PageColumn, useBigScreen, useDesktop } from '../../utils/desktop';
import { OnPage, OpenAtSideButton } from '../app/PagePlace';
import ProfileTabsBar from './ProfileTabsBar';
import ProfileGlow, { PROFILE_GLOW_HEIGHT, useGlow, useProfileAccent } from './ProfileGlow';
import { useSwipePager } from '../../hooks/useSwipePager';
import { Icons } from '../../constants';
import { getActorFeeds, getActorLists, getActorStarterPacks, followUser, unfollowUser, signedInUser, agent, type StarterPackInfo } from '../../services/atp';
import { useProfileQuery } from '../../hooks/useQueries';
import ProfileSummary, { PROFILE_ACTION_BUTTON, PROFILE_ACTION_ICON, profileMainButton } from './ProfileSummary';
import UserHandle from '../shared/UserHandle';
import { User, Post } from '../../types';
import FeedItem from '../feed/FeedItem';
import { useImagePreload } from "../../hooks/useImagePreload";
import { useStoreSetters, usePlayback } from '../../store/useAppStore';
import { useAppActions } from '../../store/appContext';
import { OUT_OF_FOCUS_CLASS, TAB_SWIPE_SETTLE_MS } from '../../config';
import { animateValue, type SwipeDirection, type SubTabSwipe } from '../../hooks/useTabSwipe';
import type { DockLevels } from '../../utils/dockTap';
import { profileStatusOf, hidesPosts, statsModeOf, ProfileStatusCard, MutedStrip, useUndoStatus } from './ProfileStatus';
import { DEFAULT_AVATAR } from '../../utils/defaultAvatar';
import { EmptyStateCTA, PostGrid } from './PostGrid';
import { FeedRow, ListRow, StarterPackRow } from './ProfileRows';
import { ReplyRow } from './ReplyRow';
import { AvatarLightbox } from './AvatarLightbox';
import { useProfilePosts } from '../../hooks/useProfilePosts';

/** What App's horizontal swipe can ask the profile (hooks/useTabSwipe.ts). */
export interface ProfileSwipeHandle {
    /** Moves between Posts / Replies / Media / Feeds / Lists; 'edge' at the
     *  ends, null while a post is open. */
    subTabMover: (direction: SwipeDirection) => SubTabSwipe;
    /** Tapping Profile in the dock again (utils/dockTap.ts). */
    dock: DockLevels;
}

// Bluesky's profile tabs, in its order (owner 2026-12-09).
const PROFILE_TAB_IDS = ['Posts', 'Reposts', 'Replies', 'Media', 'Videos', 'Feeds', 'Lists', 'Starter packs'];

interface ProfileTabProps {
    swipeRef?: React.Ref<ProfileSwipeHandle>;
    user?: User | null;
    currentUser?: User | null;
    onBack?: () => void;
    activeTab?: string;
    onTabChange?: (tab: string) => void;
    onEditProfile?: () => void;
    onOpenLinks?: () => void;
    onPostClick?: (post: Post) => void;
    selectedPost?: Post | null;
    onSelectPost?: (post: Post | null) => void;
    onCommentClick?: (post: Post) => void;
    /** The Profile page is the one on screen: its post viewer plays only then. */
    isOnScreen?: boolean;
    /** Big screens: the profile becomes a column at the right. */
    onOpenAtSide?: () => void;
    isDrawerOpen?: boolean;
}

const ProfileTab: React.FC<ProfileTabProps> = ({
    user: propUser,
    currentUser,
    onBack,
    activeTab, onTabChange, onEditProfile, onOpenLinks, onPostClick,
    selectedPost, onSelectPost, isDrawerOpen, onCommentClick,
    swipeRef,
    isOnScreen = true,
    onOpenAtSide,
}) => {
    // What opens from here (a card, a menu, a drawer...) comes from App's actions (store/appContext.tsx).
    const {
        openProfileMenu: onOpenProfileMenu, shareProfile: onShareProfile, openIdentityDetails: onOpenIdentityDetails,
        messageUser: onMessageUser, openFollows: onOpenFollows, openUser: onUserClick, openHashtag: onTagClick,
        openFeedInfo: onFeedInfo, openListInfo: onListInfo, openPostMenu: onContextMenuClick,
        openHandle: handleBioHandleClick,
    } = useAppActions();
    const { setIsPaused: storeSetPaused, setIsUserPaused: storeSetUserPaused } = useStoreSetters();
    const { isFullScreenHeld, isFocusLocked } = usePlayback();
    /** The tab chosen, and whose profile it was chosen on: another profile starts on Posts. */
    const [chosenTab, setChosenTab] = useState<{ user: string; tab: string } | null>(null);
    const [isFollowing, setIsFollowing] = useState(false);
    const desktop = useDesktop();
    /** Big screens: the profile is a column at the right; its posts open on the page (components/app/PagePlace.tsx). */
    const isColumn = !!useContext(PageColumn);
    /** From here on the big name is under the top bar. */
    const nameHiddenAt = desktop ? 60 : 8 + 24;
    const [isBioExpanded, setIsBioExpanded] = useState(false);
    const [scrollY, setScrollY] = useState(0);
    const [isFarDown, setIsFarDown] = useState(false);

    const avatarRef = useRef<HTMLImageElement>(null);
    const [avatarRect, setAvatarRect] = useState<DOMRect | null>(null);


    useBackState('avatar', {
        kind: 'overlay', tab: 3, key: avatarRect ? 'open' : '', value: avatarRect,
        restore: (rect) => setAvatarRect(rect ?? null),
    });

    const [feeds, setFeeds] = useState<Awaited<ReturnType<typeof getActorFeeds>>>([]);
    const [lists, setLists] = useState<Awaited<ReturnType<typeof getActorLists>>>([]);
    const [starterPacks, setStarterPacks] = useState<StarterPackInfo[]>([]);

    const [loadingFeedsLists, setLoadingFeedsLists] = useState<Record<string, boolean>>({});
    const [tabErrors, setTabErrors] = useState<Record<string, string>>({});

    const [profileFeedIndex, setProfileFeedIndex] = useState(0);
    const profileFeedRef = useRef<HTMLDivElement>(null);
    useSwipePager(profileFeedRef, !!selectedPost, isColumn);

    const user = propUser || currentUser || signedInUser();
    /** Someone else's empty tab starts with their first name ("Bob hasn't…"). */
    const firstName = (user.displayName || '').trim().split(/\s+/)[0] || `@${user.handle}`;
    const isCurrentUser = user.id === (currentUser?.id ?? agent.did);
    const activeUserIdRef = useRef<string>(user.id);

    const { data: profileQueryData, refetch: refetchProfile } = useProfileQuery(user.handle || user.id);
    const fullProfile = profileQueryData || null;

    // Deactivated, suspended, a block or a mute (ProfileStatus): read from the profile just asked for, not the post's copy.
    const status = profileStatusOf(fullProfile ? { ...user, ...fullProfile, viewer: fullProfile.viewer } : user, isCurrentUser);
    const hidden = hidesPosts(status);
    const accountGone = !!fullProfile?.accountStatus && !isCurrentUser;
    const { unblock, busy: undoBusy } = useUndoStatus(user);

    const displayFollowers = fullProfile?.followers ?? user.followers;
    const displayFollowing = fullProfile?.following ?? user.following;
    const displayPostsCount = fullProfile?.postsCount ?? user.postsCount;


    const internalTab = chosenTab?.user === user.id ? chosenTab.tab : 'Posts';
    const currentTabId = activeTab || internalTab;
    // Any tab but Posts is one step: back returns to Posts, never to the previous tab (owner 2026-12-20).
    // The key names the profile, so changing between other tabs stays the same step.
    useBackState<{ user: string; tab: string }>('profileSubTab', {
        kind: 'overlay', tab: 3, key: internalTab === 'Posts' ? '' : user.id, value: { user: user.id, tab: internalTab },
        restore: (saved) => setChosenTab(saved ?? null),
    });

    const { activeFilter, feedData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, refetch, activeList, replyList } = useProfilePosts(user.id, currentTabId);

    const isLoadingActiveTab = activeFilter ? (isFetching && !isFetchingNextPage && activeList.length === 0) : loadingFeedsLists[currentTabId];

    // Before the profile is painted: the button never says "Follow" for an instant to someone I follow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useLayoutEffect(() => setIsFollowing(!!user.viewer?.following), [user.id]);
    useEffect(() => {
        activeUserIdRef.current = user.id;

        setFeeds([]);
        setLists([]);
        setStarterPacks([]);
        setIsBioExpanded(false);
        setLoadingFeedsLists({});

        if (onTabChange) onTabChange('Posts');

        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
        }
        setScrollY(0);
    }, [user.id]);
    // Back to a profile shown on Feeds / Lists / Starter packs (its lists were cleared above): load them again.
    useEffect(() => {
        if (['Feeds', 'Lists', 'Starter packs'].includes(currentTabId)) fetchTabData(currentTabId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.id]);

    const fetchTabData = async (tabId: string, isLoadMore = false) => {
        if (tabId !== 'Feeds' && tabId !== 'Lists' && tabId !== 'Starter packs') {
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
            } else if (tabId === 'Starter packs') {
                const data = await getActorStarterPacks(targetUserId);
                if (activeUserIdRef.current !== targetUserId) return;
                setStarterPacks(data);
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

    const handleAvatarClick = () => {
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
    const { pull, isRefreshing, pullTransform, pullTransitionCss, pullTarget, pullHandlers, refresh: refreshFromDock } = useGestures(refreshProfile, scrollContainerRef);
    const stickyHeaderRef = useRef<HTMLDivElement>(null);
    const summaryRef = useRef<HTMLDivElement>(null);
    const isRestoringRef = useRef(false);
    // While a post is open the profile's list is not drawn, so it would come back at the top: keep where it was
    // and go back to the same place when the post closes (owner 2026-12-17).
    const savedScrollRef = useRef<{ userId: string; top: number } | null>(null);
    const wasPostOpenRef = useRef(!!selectedPost);
    useLayoutEffect(() => {
        const wasOpen = wasPostOpenRef.current;
        wasPostOpenRef.current = !!selectedPost;
        const saved = savedScrollRef.current;
        if (!wasOpen || selectedPost || !saved || saved.userId !== user.id) return;
        let frame = 0;
        const started = performance.now();
        const restore = () => {
            const el = scrollContainerRef.current;
            if (!el) return;
            el.scrollTop = saved.top;
            setScrollY(el.scrollTop);
            // Pictures still sizing the tiles can make the list too short for a moment: try again briefly.
            if (Math.abs(el.scrollTop - saved.top) > 1 && performance.now() - started < 600) frame = requestAnimationFrame(restore);
        };
        restore();
        return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPost, user.id]);

    const handleTabChange = (newTabId: string) => {
        if (onTabChange) onTabChange(newTabId);
        else setChosenTab({ user: user.id, tab: newTabId });

        if (newTabId === 'Feeds' && feeds.length === 0) fetchTabData('Feeds');
        if (newTabId === 'Lists' && lists.length === 0) fetchTabData('Lists');
        if (newTabId === 'Starter packs' && starterPacks.length === 0) fetchTabData('Starter packs');
    };

    // "Posts" in the stats: the Posts tab, scrolled so the tabs sit under the top bar.
    const showPostsTab = () => {
        if (currentTabId !== 'Posts') handleTabChange('Posts');
        scrollContainerRef.current?.scrollTo({ top: Math.max(0, tabsJoinAt()), behavior: 'smooth' });
    };

    // Horizontal swipes: only one tab's content exists at a time, so it follows
    // the finger, leaves to the side, and the next tab slides in from the other.
    const tabContentRef = useRef<HTMLDivElement>(null);
    useImperativeHandle(swipeRef, () => ({
        subTabMover: (direction) => {
            const el = tabContentRef.current;
            // A post open on screen (e.g. from the Library): no tabs to change, but the side menu /
            // notifications still open with a swipe (owner 2026-12-08).
            if (selectedPost) return 'edge';
            if (!el) return null;
            const target = PROFILE_TAB_IDS.indexOf(currentTabId) + direction;
            if (target < 0 || target >= PROFILE_TAB_IDS.length) return 'edge';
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
        dock: {
            tab: () => currentTabId,
            isAtTop: () => (scrollContainerRef.current?.scrollTop ?? 0) <= 0,
            scrollToTop: () => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' }),
            refresh: () => { refreshFromDock(); },
            goFirstTab: () => {
                if (currentTabId === PROFILE_TAB_IDS[0]) return false;
                handleTabChange(PROFILE_TAB_IDS[0]);
                return true;
            },
        },
    }));

    // The post open: among the posts of the list it was opened from (the Library, big screens), or of this profile. One that
    // is in neither (a notification, a search, an older post) shows on its own, never someone else's first post instead.
    const openedList = useOpenedList();
    const fromList = !!selectedPost && !!openedList?.posts.some(p => p.id === selectedPost.id);
    /** From a column, the page keeps the posts it was opened among when the column goes on to another tab or profile. */
    const gridKey = `${user.id}|${currentTabId}`;
    const openedGrid = useRef<{ key: string; posts: Post[] } | null>(null);
    if (openedGrid.current?.key === gridKey) openedGrid.current.posts = activeList;
    const kept = isColumn && !fromList && selectedPost && openedGrid.current?.posts.some(p => p.id === selectedPost.id) ? openedGrid.current : null;
    const viewerPosts = fromList ? openedList!.posts : kept?.posts ?? activeList;
    /** The open post's list is the one this profile is reading. */
    const readsHere = !fromList && (!kept || kept.key === gridKey);
    useImagePreload(viewerPosts, profileFeedIndex, 5);
    useEffect(() => {
        if (fromList && profileFeedIndex >= viewerPosts.length - 4) readMoreOpened();
    }, [fromList, profileFeedIndex, viewerPosts.length]);
    /** From this profile's own grid: its next posts, whatever was open before. */
    const openFromGrid = (post: Post) => { setOpenedList(null); openedGrid.current = { key: gridKey, posts: activeList }; (onSelectPost ?? onPostClick)?.(post); };

    // A post opened here plays at once, even if a video was paused before (owner 2026-12-17).
    useEffect(() => {
        if (selectedPost) { storeSetPaused(false); storeSetUserPaused(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPost]);

    useEffect(() => {
        // Also with nothing in this profile's list (or not read yet): the post is shown alone, first and only. It kept the
        // place of the last post seen in another profile, and nothing showed (from the Library, owner 2026-12-25).
        if (selectedPost) {
            const index = viewerPosts.findIndex(p => p.id === selectedPost.id);
            if (index === -1) setProfileFeedIndex(0);
            else {
                setProfileFeedIndex(index);
                setTimeout(() => {
                    if (profileFeedRef.current) {
                        profileFeedRef.current.scrollTo({ top: index * profileFeedRef.current.clientHeight, behavior: 'auto' });
                    }
                }, 0);
            }
        }
    // The list's own reader is new each time it is opened: the same post opened again from the Library, after going on to others.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPost, openedList?.load, isColumn]);

    const handleProfileFeedScroll = () => {
        if (profileFeedRef.current) {
            const el = profileFeedRef.current;
            const index = Math.round(el.scrollTop / el.clientHeight);
            if (index !== profileFeedIndex) {
                setProfileFeedIndex(index);
                // The next post plays at once, like a feed's (owner 2026-12-17).
                storeSetPaused(false);
                storeSetUserPaused(false);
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
        { id: 'Reposts', label: 'Reposts', icon: Icons.Repeat2 || Icons.Repeat },
        { id: 'Replies', label: 'Replies', icon: Icons.MessageCircle },
        { id: 'Media', label: 'Media', icon: Icons.Image },
        { id: 'Videos', label: 'Videos', icon: Icons.Clapperboard },
        { id: 'Feeds', label: 'Feeds', icon: Icons.Hash },
        { id: 'Lists', label: 'Lists', icon: Icons.List },
        { id: 'Starter packs', label: 'Starter packs', icon: Icons.Package },
    ];

    /** Scroll position where the tabs reach the top bar and join it. Measured from the header above
     *  them, never from the sticky tabs themselves: once stuck, their own position follows the scroll. */
    const tabsJoinAt = () => {
        const scrollEl = scrollContainerRef.current, summary = summaryRef.current;
        if (!scrollEl || !summary) return 160;
        return summary.getBoundingClientRect().bottom - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop - 52;
    };
    // Another tab starts at its beginning (owner 2026-12-08): scrolled past the header, the page goes
    // back to where the tabs have just joined the top bar; above that, nothing moves.
    useLayoutEffect(() => {
        const scrollEl = scrollContainerRef.current;
        if (!scrollEl) return;
        const joinAt = tabsJoinAt();
        if (scrollEl.scrollTop > joinAt) scrollEl.scrollTo({ top: joinAt, behavior: 'auto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentTabId]);


    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        if (isRestoringRef.current) return;
        const target = e.currentTarget;
        // Only what the top bar shows depends on it: not a new draw per step of the scroll.
        setIsFarDown(target.scrollTop > target.clientHeight * 0.4);
        setScrollY(target.scrollTop > nameHiddenAt ? nameHiddenAt + 1 : target.scrollTop > 2 ? 3 : 0);
        savedScrollRef.current = { userId: user.id, top: target.scrollTop };

        if (target.scrollHeight - target.scrollTop - target.clientHeight < 200) {
            if (activeFilter && hasNextPage && !isFetchingNextPage) {
                fetchNextPage();
            }
        }
    };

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


    const renderReplies = () => {
        if (isLoadingActiveTab && replyList.length === 0) {
            return <div className="p-10 text-center text-gray-500 text-xs font-bold uppercase tracking-widest">Loading replies...</div>;
        }
        if (replyList.length === 0 && !isFetchingNextPage && !(hasNextPage && (feedData?.pages.length ?? 0) < 15)) {
            return <EmptyStateCTA tab="Replies" isCurrentUser={isCurrentUser} who={firstName} />;
        }
        return (
            <div className="flex flex-col gap-1.5 px-2 pt-1.5 pb-32" data-profile-replies>
                {replyList.map((reply) => (
                    <ReplyRow key={reply.id} reply={reply} onUserClick={onUserClick}
                        onOpenReply={() => onCommentClick?.(reply)}
                        onOpenParent={(post) => onSelectPost?.(post)} onOpenMenu={onContextMenuClick} />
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
            return <EmptyStateCTA tab="Feeds" isCurrentUser={isCurrentUser} who={firstName} />;
        }
        return (
            <div className="p-4 space-y-3 pb-32">
                {feeds.map(feed => (
                    <FeedRow key={feed.id} feed={feed} onOpen={() => onFeedInfo?.(feed)} />
                ))}
            </div>
        );
    };

    const renderLists = () => {
        if (loadingFeedsLists['Lists'] && lists.length === 0) {
            return <div className="p-10 text-center text-gray-500 text-xs font-bold uppercase tracking-widest">Loading lists...</div>;
        }
        if (lists.length === 0) {
            return <EmptyStateCTA tab="Lists" isCurrentUser={isCurrentUser} who={firstName} />;
        }
        return (
            <div className="p-4 space-y-3 pb-32">
                {lists.map(list => (
                    <ListRow key={list.id} list={list} onOpen={() => onListInfo?.(list)} />
                ))}
            </div>
        );
    };

    // A starter pack opens like a list: its people (Bluesky's starter pack list), in the list sheet.
    const renderStarterPacks = () => {
        if (loadingFeedsLists['Starter packs'] && starterPacks.length === 0) {
            return <div className="p-10 text-center text-gray-500 text-xs font-bold uppercase tracking-widest">Loading starter packs...</div>;
        }
        if (starterPacks.length === 0) {
            return <EmptyStateCTA tab="Starter packs" isCurrentUser={isCurrentUser} who={firstName} />;
        }
        return (
            <div className="p-4 space-y-3 pb-32">
                {starterPacks.map(pack => (
                    <StarterPackRow key={pack.uri} pack={pack} onOpen={pack.listUri ? () => onListInfo?.({
                        id: pack.listUri!, uri: pack.listUri!, name: pack.name, purpose: 'reference',
                        count: pack.count, creatorHandle: pack.creatorHandle, description: pack.description,
                    }) : undefined} />
                ))}
            </div>
        );
    };

    // A hook: before the early return for an open post.
    const profileLinks = useProfileLinks(fullProfile?.profileLinks ? { ...user, profileLinks: fullProfile.profileLinks } : user);
    const glow = useGlow(accountGone ? { ...user, avatarUrl: DEFAULT_AVATAR } : fullProfile ? { ...user, avatarUrl: fullProfile.avatarUrl || user.avatarUrl } : user, !hidden);
    const accent = useProfileAccent(user);
    // A big screen shows the cover itself behind the header (owner 2026-12-25), also as a column (2026-12-27); not one
    // Bluesky's settings would cover.
    const moderation = useModerationOpts();
    const cover = !hidden && !accountGone ? (fullProfile ?? user).bannerUrl : undefined;
    const [banner, dropCover] = useCover(cover && !isBannerCovered(fullProfile ? { ...user, ...fullProfile } : user, moderation) ? cover : undefined);
    const bigScreen = useBigScreen();
    // The phone's status bar goes on with what the header has on top.
    useGiveStatusLight(banner ? { pictures: [banner] } : glow ? { pictures: glow.pictures.slice(0, 2) } : glow === null ? { colour: '#4a4a4c' } : undefined, 'profile');

    const renderPost = () => {
        if (!selectedPost) return null;
        const displayList = viewerPosts.some(p => p.id === selectedPost.id) ? viewerPosts : [selectedPost];
        return (
            <div className="post-tall absolute inset-0 z-50 bg-black desk:bg-transparent animate-slide-up desk:animate-[desk-in_180ms_ease-out]">
                <div className={`absolute top-[7px] left-[60px] desk:left-0 z-[60] transition-opacity duration-300 ${(isFullScreenHeld || isFocusLocked) ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}>
                    <button
                        // The same as the system back (owner 2026-12-12): back to wherever the post was
                        // opened from (notifications, search…), not always to the profile.
                        onClick={() => { if (!goBack()) onSelectPost?.(null); }}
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
                            return <div key={post.id} className="relative w-full h-full bg-black desk:bg-transparent snap-start snap-stop-always" />;
                        }
                        return (
                            <FeedItem
                                key={post.id}
                                post={post}
                                isActive={isOnScreen && index === profileFeedIndex}
                                onUserClick={onUserClick}
                                onTagClick={onTagClick}
                                galleryCounterInHeader
                            />
                        );
                    })}
                    {readsHere && activeFilter && hasNextPage && !isFetchingNextPage && (
                        <div ref={profileSentinelRef} className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black desk:bg-transparent">
                            <div className="w-2 h-2 rounded-full bg-white/10" />
                        </div>
                    )}
                    {readsHere && isFetchingNextPage && (
                        <div className="w-full h-screen snap-start snap-stop-always flex items-center justify-center bg-black desk:bg-transparent">
                            <Icons.Loader2 className="animate-spin text-white/40" size={28} />
                        </div>
                    )}
                </div>
            </div>
        );
    };
    // On a page of its own it takes the profile's place; from a column it goes on the page and the column stays.
    if (selectedPost && !isColumn) return renderPost();

    // Only the real description: nothing is shown when there is none (owner 2026-12-08).
    // Shown as it is (owner 2026-12-14): links, hashtags and mentions stay in it.
    const bioText = accountGone ? '' : user.description || '';

    // The glow (design "G2"): a fixed height from the top of the profile (owner 2026-12-15), whatever the description;
    // it fades out over the grid's first row.
    const glowHeight = PROFILE_GLOW_HEIGHT;
    // At the very top the bar is see-through over the glow; once anything scrolls under it, it turns to
    // glass and keeps a strip of the glow behind the name (owner 2026-12-13: "bar keeps the glow").
    const barIsGlass = scrollY > 2;
    const barGlow = (
        <div aria-hidden data-bar-glow className={`absolute inset-0 overflow-hidden -z-10 pointer-events-none transition-opacity duration-300 ${barIsGlass ? 'opacity-[0.28]' : 'opacity-0'}`}>
            {/* The glow's own height, so the strip shows its top part as it is (the patches are placed in % of it). */}
            {!banner && <ProfileGlow glow={glow} height={glowHeight} strip />}
        </div>
    );
    // The name shows in the top bar once the big one (24 px tall, 8 px below
    // the 52 px bar) has gone under it.
    const showHeaderName = scrollY > nameHiddenAt;

    // Left of Follow on phones, right of it on a big screen.
    const messageButton = !isCurrentUser && !user.cannotMessage && (
        <button onClick={() => onMessageUser?.(user)} aria-label="Message" className={PROFILE_ACTION_BUTTON}>
            <Icons.MessageCircle size={PROFILE_ACTION_ICON} />
        </button>
    );

    return (
        <div className="w-full h-full bg-black desk-glass-over profile-glass column-clear relative overflow-hidden desk:rounded-[28px] desk:border desk:border-white/10">
            <div className="absolute top-[-100px] left-[-20%] right-[-20%] h-[600px] bg-gradient-to-b from-[#1a1a1a] via-[#0a0a0a] to-transparent opacity-80 pointer-events-none rounded-[100%] blur-3xl z-[-1] desk:hidden col:hidden"></div>

            {/* Pull to refresh, like Feeds / Trends (owner 2026-12-10): the gap opens from the screen's top, under
                the toolbar, so the moving layer keeps the toolbar's height of room above the profile; drawn above the list. */}
            <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} className="z-[100]" />
            {/* IMPORTANT: Keyed container to force remount on user switch to clear scroll state */}
            <div
                key={user.id}
                ref={scrollContainerRef}
                className="relative w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar pb-20 overscroll-behavior-y-contain desk:animate-[desk-in_220ms_ease-out]"
                onScroll={handleScroll}
                {...pullHandlers}
            >
                {/* Header Toolbar */}
                <div data-profile-bar data-tight-text data-glass={barIsGlass || undefined} className={`flex items-start justify-between px-3 pt-[7px] sticky top-0 z-[160] h-[52px] transition-colors duration-300 ${barIsGlass && bigScreen ? 'bg-[#050505]/[0.88] backdrop-blur-xl' : 'bg-transparent'} ${isFocusLocked ? 'opacity-0 pointer-events-none' : `opacity-100 pointer-events-auto ${barIsGlass ? '' : 'desk:pointer-events-none'}`}`}>
                    {/* Phones: the glass is a layer of its own, whose sides curve down around the page. */}
                    {bigScreen ? barGlow : <div aria-hidden data-bar-glass="profile" data-bar-curve="on" className={`absolute inset-x-0 top-0 -z-10 pointer-events-none ${barIsGlass ? 'opacity-100' : 'opacity-0'}`}>{barGlow}</div>}
                    <div className="flex items-center gap-1 flex-shrink-0 min-w-[88px]">
                        {onBack && !isCurrentUser && (
                            // ml-[48px]: one grid step right of the menu button (MainHeader, 12-52 px), drawn above this toolbar.
                            <button onClick={onBack} aria-label="Back" className={`ml-[48px] desk:ml-0 w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}>
                                <Icons.ChevronLeft size={20} />
                            </button>
                        )}
                    </div>

                    {/* Center (owner 2026-12-14, docs/history/design/profile/options-10-header.png): the handle pill (no arrow, so it
                        sits centred; a tap opens the identity details); once the name below has scrolled under this bar, the
                        name takes its place. */}
                    <div className="flex-1 min-w-0 h-[40px] relative mx-2 flex items-center justify-center">
                        {!desktop && <button
                            type="button"
                            data-bar-pill
                            onClick={() => onOpenIdentityDetails?.(user)}
                            aria-label="Identity details"
                            aria-hidden={showHeaderName}
                            tabIndex={showHeaderName ? -1 : 0}
                            className={`absolute inset-y-0 right-0 ${onBack && !isCurrentUser ? 'left-0' : '-left-9'} flex items-center transition-all duration-300 ease-out active:opacity-70 ${showHeaderName ? 'opacity-0 -translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'}`}
                        >
                            {/* Centred; without a back button a long pill also takes that button's empty place before it shortens. */}
                            <span aria-hidden className={`grow ${onBack && !isCurrentUser ? 'basis-0' : 'basis-9 shrink-[1000]'}`} />
                            <span className={`flex min-w-0 ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : ''}`}><UserHandle handle={user.handle} did={user.id} tick={tickOf(user)} isBot={isAutomated(user.id, user)} /></span>
                            <span aria-hidden className="grow basis-0" />
                        </button>}
                        <h2
                            className={`text-lg font-black text-white leading-tight truncate text-center pointer-events-none transition-all duration-300 ease-out ${showHeaderName ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
                            aria-hidden={!showHeaderName}
                        >
                            {user.displayName}
                        </h2>
                    </div>

                    {/* mr-[48px]: one grid step left of the notifications button (MainHeader), drawn above this toolbar. */}
                    <div className="flex items-center gap-2 flex-shrink-0 min-w-[88px] justify-end">
                        {onOpenAtSide && <OpenAtSideButton onClick={onOpenAtSide} className="pointer-events-auto" />}
                        <button onClick={() => onOpenProfileMenu?.(user)} aria-label="Profile options" className={`mr-[48px] desk:mr-0 w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'desk:pointer-events-auto'}`}>
                            <Icons.MoreHorizontal size={20} />
                        </button>
                    </div>
                </div>

                {/* Everything below the toolbar follows a pull to refresh (the toolbar stays). */}
                <div className="relative" style={{ transform: pullTransform(), transition: pullTransitionCss }} {...pullTarget}>
                {/* The glow starts at the screen's top, behind the bar (this layer starts under it). */}
                {banner ? <ProfileBanner url={banner} onUnusable={dropCover} isLow={!desktop} /> : <ProfileGlow glow={glow} top="-52px" height={glowHeight} />}
                {/* Same layout as the profile card (UserCardModal), so opening it from there is seamless. */}
                <div ref={summaryRef} className="relative z-10 px-[25px] pt-2 pb-6 desk:pt-0 desk:-mt-7 desk:pb-4">
                    {status?.kind === 'suspended' && (
                        <div aria-hidden className="absolute top-[-52px] inset-x-0 h-[320px] pointer-events-none" style={{ background: 'radial-gradient(120% 80% at 10% 0%, rgba(220,38,38,0.35), transparent 70%)' }} />
                    )}
                    <ProfileSummary
                        pillInBar
                        wide={desktop}
                        stats={statsModeOf(status)}
                        displayName={accountGone ? (user.handle || '').split('.')[0] : user.displayName}
                        handle={user.handle}
                        did={user.id}
                        tick={tickOf(user)}
                        isBot={isAutomated(user.id, user)}
                        avatarUrl={accountGone ? DEFAULT_AVATAR : user.avatarUrl}
                        postsCount={displayPostsCount || 0}
                        followers={displayFollowers}
                        following={displayFollowing}
                        bio={bioText}
                        isBioExpanded={isBioExpanded}
                        onToggleBio={() => setIsBioExpanded(!isBioExpanded)}
                        onBioHandleClick={handleBioHandleClick}
                        onBioTagClick={(tag) => onTagClick(tag, user)}
                        onOpenIdentity={() => onOpenIdentityDetails?.(user)}
                        onAvatarClick={handleAvatarClick}
                        avatarRef={avatarRef}
                        onPostsClick={showPostsTab}
                        onFollowersClick={() => onOpenFollows?.('followers', user)}
                        onFollowingClick={() => onOpenFollows?.('following', user)}
                        profileLinks={hidden || accountGone ? undefined : profileLinks.profile}
                        actions={status?.kind === 'deactivated' || status?.kind === 'suspended' || status?.kind === 'blockedBy' ? null
                            : status?.kind === 'blocking' ? <>
                            {/* Blocked through a list: the card below opens the list instead. */}
                            {user.viewer?.blocking || fullProfile?.viewer?.blocking ? (
                                <button onClick={unblock} disabled={undoBusy} className={profileMainButton(false)}>Unblock</button>
                            ) : <div className="flex-1" />}
                            <button onClick={(e) => { e.stopPropagation(); onShareProfile?.(user); }} aria-label="Share" className={PROFILE_ACTION_BUTTON}>
                                <Icons.Share2 size={PROFILE_ACTION_ICON} />
                            </button>
                        </> : <>
                            {!desktop && messageButton}
                            <button
                                onClick={isCurrentUser ? onEditProfile : handleFollowToggle}
                                className={profileMainButton(!isCurrentUser && !isFollowing)}
                            >
                                {isCurrentUser ? 'Edit profile' : followLabel(isFollowing, user)}
                            </button>
                            {desktop && messageButton}
                            {profileLinks.total > 0 && (
                                <button onClick={onOpenLinks} aria-label="Links" className={PROFILE_ACTION_BUTTON}>
                                    <Icons.Link size={PROFILE_ACTION_ICON} />
                                </button>
                            )}
                            <button onClick={(e) => { e.stopPropagation(); onShareProfile?.(user); }} aria-label="Share" className={PROFILE_ACTION_BUTTON}>
                                <Icons.Share2 size={PROFILE_ACTION_ICON} />
                            </button>
                        </>}
                    >
                        {status?.kind === 'muted' && <MutedStrip status={status} user={fullProfile ? { ...user, ...fullProfile } : user} onOpenList={onListInfo} />}
                    </ProfileSummary>
                </div>

                {/* Big screens: the tabs with their names under the summary, staying under the bar as the page scrolls. */}
                {desktop && !hidden && (
                    <div data-profile-tabs className="sticky top-[58px] z-[150] px-5 pb-3 pointer-events-none">
                        <div className="w-fit max-w-full overflow-x-auto no-scrollbar rounded-full pointer-events-auto"><SegmentTabs label="Profile tabs" tabs={PROFILE_TABS} active={currentTabId} onChange={handleTabChange} /></div>
                    </div>
                )}
                <div ref={tabContentRef} data-profile-tab-content className={`relative w-full min-h-screen ${['Posts', 'Reposts', 'Media', 'Videos'].includes(currentTabId) ? '' : 'desk:max-w-[680px] desk:mx-auto'}`}>
                    {hidden ? (
                        <div className="px-3">
                            <ProfileStatusCard status={status!} user={fullProfile ? { ...user, ...fullProfile } : user} onOpenList={onListInfo} />
                        </div>
                    ) : tabErrors[currentTabId] ? (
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
                                    onPostClick={openFromGrid}
                                    isCurrentUser={isCurrentUser}
                                    who={firstName}
                                    tabName="Posts"
                                    accent={accent}
                                />
                            )}
                            {currentTabId === 'Reposts' && (
                                <PostGrid
                                    posts={activeList}
                                    isLoading={isLoadingActiveTab}
                                    isFetchingMore={isFetchingNextPage}
                                    onPostClick={openFromGrid}
                                    isCurrentUser={isCurrentUser}
                                    who={firstName}
                                    tabName="Reposts"
                                    accent={accent}
                                />
                            )}
                            {currentTabId === 'Media' && (
                                <PostGrid
                                    posts={activeList}
                                    isLoading={isLoadingActiveTab}
                                    isFetchingMore={isFetchingNextPage}
                                    onPostClick={openFromGrid}
                                    isCurrentUser={isCurrentUser}
                                    who={firstName}
                                    tabName="Media"
                                    accent={accent}
                                />
                            )}
                            {currentTabId === 'Videos' && (
                                <PostGrid
                                    posts={activeList}
                                    isLoading={isLoadingActiveTab}
                                    isFetchingMore={isFetchingNextPage}
                                    onPostClick={openFromGrid}
                                    isCurrentUser={isCurrentUser}
                                    who={firstName}
                                    tabName="Videos"
                                    accent={accent}
                                />
                            )}
                            {currentTabId === 'Replies' && renderReplies()}
                            {currentTabId === 'Feeds' && renderFeedsShowcase()}
                            {currentTabId === 'Lists' && renderLists()}
                            {currentTabId === 'Starter packs' && renderStarterPacks()}
                        </>
                    )}
                </div>
                </div>
            </div>
            {/* The tabs: a glass pill floating over the grid, right above the dock, like Explore's topic bar
                (owner 2026-12-13, docs/history/design/profile/options-6.png). */}
            {!desktop && <div ref={stickyHeaderRef} data-profile-tabs-layer className={`absolute left-0 right-0 bottom-3 z-30 flex justify-center px-3 pointer-events-none transition-[opacity,transform] duration-300 ${isFocusLocked || hidden ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'}`}>
                <div className={`max-w-full ${isFocusLocked || hidden ? '' : 'pointer-events-auto'}`} aria-hidden={hidden || undefined}>
                    <ProfileTabsBar floating tabs={PROFILE_TABS} active={currentTabId} onChange={handleTabChange} />
                </div>
            </div>}
            {/* Big screens (a phone has its dock for this): back to the top, once scrolled (owner 2026-12-26). */}
            {desktop && (
                <button data-profile-top aria-label="Back to top" title="Back to top" tabIndex={isFarDown ? 0 : -1} aria-hidden={!isFarDown}
                    onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                    className={`absolute bottom-5 right-5 z-[155] w-11 h-11 flex items-center justify-center rounded-full bg-white text-black shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-zinc-200 active:scale-90 transition-all duration-300 ${isFarDown ? 'opacity-100' : 'opacity-0 translate-y-3 pointer-events-none'}`}>
                    <Icons.ArrowUp size={20} strokeWidth={2.5} />
                </button>
            )}
            {selectedPost && <OnPage>{renderPost()}</OnPage>}
            {avatarRect && <AvatarLightbox rect={avatarRect} src={user.avatarUrl} onClose={() => setAvatarRect(null)} />}
        </div>
    );
};

export default React.memo(ProfileTab);
