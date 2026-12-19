import React, { useState, useEffect, useRef, useLayoutEffect, useMemo, useImperativeHandle } from 'react';
import { followLabel } from '../utils/followLabel';
import { useProfileLinks } from '../hooks/useProfileLinks';
import { goBack } from '../services/backNavigation';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { flushSync } from 'react-dom';
import { useBackState } from '../hooks/useBackState';
import ProfileTabsBar from './ProfileTabsBar';
import ProfileGlow, { PROFILE_GLOW_HEIGHT, useGlow, useProfileAccent } from './ProfileGlow';
import { useSwipePager } from '../hooks/useSwipePager';
import { Icons, linkifyText } from '../constants';
import { getActorFeeds, getActorLists, getActorStarterPacks, followUser, unfollowUser, getProfile, signedInUser, agent, type StarterPackInfo } from '../services/atp';
import { useAuthorFeedQuery, useProfileQuery, useLikeMutation, useUnlikeMutation, useSelfThreadQuery } from '../hooks/useQueries';
import { useHiddenPostUris, useModerationOpts } from '../hooks/usePreferences';
import { moderateLocalPost, withWarning } from '../utils/moderation';
import ProfileSummary, { PROFILE_ACTION_BUTTON, PROFILE_ACTION_ICON, profileMainButton } from './ProfileSummary';
import UserHandle from './UserHandle';
import { User, Post } from '../types';
import { shortTime, compactNumber } from '../services/mappers';
import FeedItem from './FeedItem';
import { PaperTextThumbnail } from './TextPostThumbnail';
import { useImagePreload } from "../hooks/useImagePreload";
import { useAppStore } from '../store/useAppStore';
import { OUT_OF_FOCUS_CLASS, TAB_SWIPE_SETTLE_MS } from '../config';
import { animateValue, type SwipeDirection, type SubTabSwipe } from '../hooks/useTabSwipe';
import type { DockLevels } from '../utils/dockTap';
import { profileStatusOf, hidesPosts, statsModeOf, ProfileStatusCard, MutedStrip, useUndoStatus } from './ProfileStatus';
import { DEFAULT_AVATAR } from '../utils/defaultAvatar';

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
    /** A feed in the Feeds tab → its details drawer. */
    onFeedInfo?: (feed: any) => void;
    /** A list in the Lists tab → ListInfoDrawer. */
    onListInfo?: (list: any) => void;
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
    /** The Profile page is the one on screen: its post viewer plays only then. */
    isOnScreen?: boolean;
    isSaved?: boolean;
    checkIsSaved?: (post: Post) => boolean;
    onQuoteClick?: (post: Post) => void;
    isFocusLocked?: boolean;
    onToggleFocusLock?: (locked: boolean) => void;
    isDrawerOpen?: boolean;
}

/** What an empty tab says (owner 2026-12-15, design E3 without the glow, docs/design/round-12-15/empty-tabs.png):
 *  the tab's icon, a big white title and one short grey line, inside a glass card. Someone else's profile starts with their first name. */
const EMPTY_TABS: Record<string, { icon: React.ElementType; title: string; other: string; mine: string }> = {
    Posts: { icon: Icons.Grid, title: 'No posts yet', other: "hasn't shared anything yet.", mine: 'Share your first photo or video.' },
    Reposts: { icon: Icons.Repeat2, title: 'No reposts yet', other: "hasn't reposted anything yet.", mine: 'Posts you repost show up here.' },
    Replies: { icon: Icons.MessageCircle, title: 'No replies yet', other: "hasn't replied to anyone yet.", mine: 'Your replies show up here.' },
    Media: { icon: Icons.Image, title: 'No photos yet', other: "hasn't posted photos or videos yet.", mine: 'Your photos and videos show up here.' },
    Videos: { icon: Icons.Clapperboard, title: 'No videos yet', other: "hasn't posted videos yet.", mine: 'Your videos show up here.' },
    Feeds: { icon: Icons.Hash, title: 'No feeds yet', other: "hasn't made any feeds.", mine: 'Feeds you make show up here.' },
    Lists: { icon: Icons.List, title: 'No lists yet', other: "hasn't made any lists.", mine: 'Lists you make show up here.' },
    'Starter packs': { icon: Icons.Package, title: 'No starter packs yet', other: "hasn't made any starter packs.", mine: 'Starter packs you make show up here.' },
};

const EmptyStateCTA: React.FC<{ tab: string, isCurrentUser: boolean, who?: string }> = ({ tab, isCurrentUser, who }) => {
    const e = EMPTY_TABS[tab] || EMPTY_TABS.Posts;
    const Icon = e.icon;
    return (
        <div data-empty-tab={tab} className="w-full px-4 pt-12 pb-32 animate-fade-in">
            <div className="rounded-[22px] bg-white/[0.05] border border-white/10 px-5 py-6 flex flex-col items-center text-center">
                <div className="w-12 h-12 mb-3 rounded-full bg-black/40 border border-white/15 flex items-center justify-center text-white">
                    <Icon size={22} />
                </div>
                <h3 className="text-[18px] font-extrabold text-white leading-tight">{e.title}</h3>
                <p className="text-[12px] text-zinc-500 mt-1">{isCurrentUser ? e.mine : `${who || 'This user'} ${e.other}`}</p>
            </div>
        </div>
    );
};

/** The grid (owner 2026-12-14, docs/design/profile/options-10-grid.png): rounded tiles (12 px), 4 px apart and 6 px from the screen's edges. */
const GRID_CLASS = 'grid grid-cols-3 gap-1 px-1.5 w-full';
const TILE_BADGE = 'absolute top-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white';

/**
 * Bottom right of a grid tile: a thread by the post's author (owner 2026-12-15) — the spool icon and how many of their
 * posts it has, `[data-tile-thread]` (a carousel says so only at the top right; its dots here were removed, owner 2026-12-15). A thread is only known by asking Bluesky
 * (`useSelfThreadQuery`, the same one the open post uses), so it is asked once the tile is on screen, and only for
 * posts with replies.
 */
const TileBottomRight: React.FC<{ post: Post }> = ({ post }) => {
    const ref = useRef<HTMLSpanElement>(null);
    const [seen, setSeen] = useState(false);
    const could = (post.commentsCount ?? 0) > 0;
    useEffect(() => {
        const el = ref.current;
        if (!el || seen || !could) return;
        const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
        io.observe(el);
        return () => io.disconnect();
    }, [seen, could]);
    const thread = useSelfThreadQuery(post, seen).data;
    return (
        <span ref={ref} className="absolute bottom-0 right-0 pointer-events-none">
            {thread && thread.posts.length > 1 ? (
                <span data-tile-thread={thread.posts.length} aria-label={`Thread of ${thread.posts.length} posts`} className="absolute bottom-1.5 right-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">
                    <Icons.Spool size={10} strokeWidth={2.5} /> {thread.posts.length}
                </span>
            ) : null}
        </span>
    );
};

const PostGrid: React.FC<{ posts: Post[]; isLoading: boolean; isFetchingMore: boolean; onPostClick?: (post: Post) => void; isCurrentUser: boolean; who?: string; tabName: string; accent: string }> = ({ posts, isLoading, isFetchingMore, onPostClick, isCurrentUser, who, tabName, accent }) => {
    // Reposts (owner 2026-12-13, docs/design/profile/options-6.png): whose post it is on top, its reposts below.
    const reposts = tabName === 'Reposts';
    if (isLoading && posts.length === 0) {
        return (
            <div className={GRID_CLASS}>
                {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="aspect-[3/4] bg-white/5 animate-pulse rounded-[12px]" />
                ))}
            </div>
        );
    }

    if (!isLoading && posts.length === 0) {
        return <EmptyStateCTA tab={tabName} isCurrentUser={isCurrentUser} who={who} />;
    }

    return (
        <div data-profile-grid className={`${GRID_CLASS} pb-32`}>
            {posts.map((post) => (
                <div
                    data-profile-tile
                    data-post-uri={post.uri}
                    key={post.id}
                    onClick={() => onPostClick?.(post)}
                    className="relative group cursor-pointer overflow-hidden rounded-[12px] bg-[#1a1a1a] aspect-[3/4] hover:opacity-100 opacity-95 transition-opacity"
                >
                    {post.imageUrl ? (
                        <img loading="lazy" src={post.thumbUrl || post.imageUrl} className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${post.contentWarning ? 'blur-xl scale-110' : ''}`} alt="" />
                    ) : (
                        <PaperTextThumbnail text={post.contentWarning ? '' : post.text} accent={accent} />
                    )}
                    {/* Behind a warning (the account's moderation settings): covered, the reason on it. */}
                    {post.contentWarning && (
                        <span data-tile-warning className={`absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center ${post.imageUrl ? 'bg-black/30' : 'bg-[#141414]'}`}>
                            <Icons.EyeOff size={16} className="text-white/80" />
                            <span className="text-[9px] font-bold text-white/80 leading-tight">{post.contentWarning}</span>
                        </span>
                    )}
                    {post.imageUrl && <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-40 group-hover:opacity-60 transition-opacity" />}
                    {reposts && (
                        <span data-repost-author className="absolute top-1.5 left-1.5 max-w-[90%] flex items-center gap-1 h-[18px] pl-0.5 pr-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-bold text-white">
                            {post.author.avatarUrl
                                ? <img src={post.author.avatarUrl} alt="" className="w-3.5 h-3.5 rounded-full object-cover shrink-0" />
                                : <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 shrink-0" />}
                            <span className="truncate">@{post.author.handle.replace('@', '')}</span>
                        </span>
                    )}
                    {!reposts && post.isPinned && (
                        <span data-pinned className={`${TILE_BADGE} left-1.5`}>
                            <Icons.Pin size={9} strokeWidth={3} /> Pinned
                        </span>
                    )}
                    {/* What the post is, top right: a carousel and how many pictures it has, or a video. */}
                    {(post.images?.length ?? 0) > 1 ? (
                        <span data-tile-carousel className={`${TILE_BADGE} right-1.5`}>
                            <Icons.Copy size={10} strokeWidth={2.75} /> {post.images!.length}
                        </span>
                    ) : post.videoUrl ? (
                        <span data-tile-video className={`${TILE_BADGE} right-1.5 px-[5px]`}>
                            <Icons.Play size={9} strokeWidth={0} className="fill-white" />
                        </span>
                    ) : null}
                    <TileBottomRight post={post} />
                    <div className={`absolute bottom-2 left-2 flex items-center gap-1 ${post.imageUrl || post.contentWarning ? 'text-white' : 'text-black/70'}`}>
                        {reposts ? <Icons.Repeat2 size={11} /> : <Icons.Heart size={10} strokeWidth={2.75} />}
                        <span className={`text-[10px] font-bold ${post.imageUrl ? 'drop-shadow-md' : ''}`}>{reposts ? (post.sharesCount ?? 0) : post.likesCount}</span>
                    </div>
                </div>
            ))}
            {isFetchingMore && Array.from({ length: 3 }).map((_, i) => (
                <div key={`more-${i}`} className="aspect-[3/4] bg-white/5 animate-pulse rounded-[12px]" />
            ))}
        </div>
    );
};

/** A feed in the Feeds tab: a tap opens its details (FeedInfoModal: Save, Pin to Home, like, share...). */
const FeedRow: React.FC<{ feed: any; onOpen?: () => void }> = ({ feed, onOpen }) => (
    <button onClick={onOpen} data-profile-feed={feed.name} className="w-full bg-white/5 border border-white/5 rounded-2xl p-3 flex items-center gap-3 text-left active:scale-[0.98] hover:bg-white/10 transition-all">
        {feed.avatar ? (
            <img src={feed.avatar} className="w-10 h-10 rounded-xl object-cover border border-white/5 flex-shrink-0" alt="" />
        ) : (
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-blue-500/10 text-blue-400 border border-blue-500/20 flex-shrink-0">
                <Icons.Hash size={18} strokeWidth={2.5} />
            </div>
        )}
        <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm truncate text-white">{feed.name}</h3>
            {feed.description && <p className="text-[10.5px] text-gray-500 line-clamp-1">{feed.description}</p>}
        </div>
        <Icons.ChevronRight size={16} className="text-white/30 flex-shrink-0" />
    </button>
);

/** A list in the Lists tab: a tap opens it (ListInfoDrawer: its accounts, Save / Pin or Mute / Block). */
const ListRow: React.FC<{ list: any; onOpen?: () => void }> = ({ list, onOpen }) => (
    <button onClick={onOpen} data-profile-list={list.name} className="w-full bg-white/5 border border-white/5 rounded-2xl p-3 flex items-center gap-3 text-left active:scale-[0.98] hover:bg-white/10 transition-all">
        {list.avatar ? (
            <img src={list.avatar} className="w-10 h-10 rounded-xl object-cover flex-shrink-0" alt="" />
        ) : (
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${list.purpose === 'mod' ? 'bg-red-500/10 text-red-400' : 'bg-white/5 text-gray-400'}`}>
                {list.purpose === 'mod' ? <Icons.ShieldAlert size={18} /> : <Icons.List size={18} />}
            </div>
        )}
        <div className="flex-1 min-w-0">
            <h3 className="font-bold text-white text-sm truncate">{list.name}</h3>
            <p className="text-[10.5px] text-gray-500 truncate">{list.purpose === 'mod' ? 'Moderation list' : 'Curated list'} · {list.count} {list.count === 1 ? 'person' : 'people'}{list.description ? ` · ${list.description}` : ''}</p>
        </div>
        <Icons.ChevronRight size={16} className="text-white/30 flex-shrink-0" />
    </button>
);

/** A starter pack in the Starter packs tab, in the Lists tab's row look: people in it and how many
 *  joined Bluesky with it (Bluesky's own counts). */
const StarterPackRow: React.FC<{ pack: StarterPackInfo; onOpen?: () => void }> = ({ pack, onOpen }) => (
    <button onClick={onOpen} disabled={!onOpen} data-profile-starter-pack={pack.name} className="w-full bg-white/5 border border-white/5 rounded-2xl p-3 flex items-center gap-3 text-left active:scale-[0.98] hover:bg-white/10 transition-all">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-blue-500/15 text-blue-300">
            <Icons.Package size={18} />
        </div>
        <div className="flex-1 min-w-0">
            <h3 className="font-bold text-white text-sm truncate">{pack.name}</h3>
            <p className="text-[10.5px] text-gray-500 truncate">
                {pack.count} {pack.count === 1 ? 'person' : 'people'}
                {pack.joinedAllTime > 0 ? ` · ${pack.joinedAllTime} joined${pack.joinedWeek > 0 ? ` (${pack.joinedWeek} this week)` : ''}` : ''}
                {pack.description ? ` · ${pack.description}` : ''}
            </p>
        </div>
        {onOpen && <Icons.ChevronRight size={16} className="text-white/30 flex-shrink-0" />}
    </button>
);

/*
 * Profile → Replies, design "B · Thread" (owner 2026-12-08, docs/design/profile-replies/options-1.png):
 * the post being answered first — its author's photo with a thin line down to the reply, its text in
 * grey (2 lines) and a thumbnail of its photo/video on the right when it has one (▶ on videos, 1/n for
 * several photos); "in X's thread" when that post is itself a reply. Then the reply, with its author's
 * photo, white text, replies and likes. A tap on the reply opens the thread at it (post + comments
 * drawer, the reply highlighted); a tap on the post answered opens that post; a photo opens its card.
 */
/** A post's picture, video or GIF in a Replies row: 46 px beside text; `big` for a reply with no text, so a
 *  media-only reply never looks empty (owner 2026-12-17) — as tall as two lines of a post, its own shape. */
const ReplyThumb: React.FC<{ post: Post; big?: boolean; gif?: boolean }> = ({ post, big, gif }) => {
    const src = post.thumbUrl || post.imageUrl;
    if (!src && !post.videoUrl) return null;
    const count = post.images?.length ?? 0;
    const ratio = Math.min(Math.max(post.aspectRatio || 1, 0.6), 1.8);
    return (
        <div data-reply-thumb={big ? 'big' : ''} className={`relative flex-shrink-0 overflow-hidden bg-zinc-900 ${big ? 'h-[110px] rounded-xl' : 'w-[46px] h-[46px] rounded-lg'}`}
            style={big ? { width: Math.round(110 * ratio) } : undefined}>
            {src && <img src={src} alt="" className="w-full h-full object-cover" />}
            {post.videoUrl && (
                <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-5 h-5 rounded-full bg-black/50 backdrop-blur flex items-center justify-center"><Icons.Play size={10} strokeWidth={3} className="fill-white text-white" /></span>
                </span>
            )}
            {count > 1 && <span className="absolute top-1 right-1 text-[8px] font-black text-white bg-black/55 rounded px-1">1/{count}</span>}
            {gif && <span data-reply-gif className="absolute bottom-1 left-1 text-[8px] font-black text-white bg-black/55 rounded px-1">GIF</span>}
        </div>
    );
};

/**
 * A reply in the profile's Replies tab, in the comments drawer's layout (design "R1", owner 2026-12-15,
 * docs/design/round-12-15/replies.png): the handle pill and the time, and on the right of the reply the likes ♥,
 * reply and ⋯; the text under it. The post it answers sits above, dimmed, in the same layout without counts.
 */
// The classic ♥ (likes on its left) and ⋯, at the right of each person's line in a Replies row
// (design "E1", owner 2026-12-16): the post answered and the reply each get their own.
const ReplyLineActions: React.FC<{ post: Post; kind: 'reply' | 'post'; onOpenMenu?: (post: Post) => void }> = ({ post, kind, onOpenMenu }) => {
    const likeMutation = useLikeMutation();
    const unlikeMutation = useUnlikeMutation();
    const [like, setLike] = useState({ liked: !!post.isLiked, count: post.likesCount || 0, uri: post.likeUri });
    useEffect(() => { setLike({ liked: !!post.isLiked, count: post.likesCount || 0, uri: post.likeUri }); }, [post.isLiked, post.likesCount, post.likeUri]);
    const toggleLike = async () => {
        const was = like;
        setLike({ liked: !was.liked, count: was.count + (was.liked ? -1 : 1), uri: was.uri });
        try {
            if (was.liked && was.uri) { await unlikeMutation.mutateAsync({ postUri: post.uri, likeUri: was.uri }); setLike((l) => ({ ...l, uri: undefined })); }
            else if (!was.liked) { const res: any = await likeMutation.mutateAsync({ uri: post.uri, cid: post.cid }); if (res?.uri) setLike((l) => ({ ...l, uri: res.uri })); }
        } catch { setLike(was); }
    };
    const what = kind === 'reply' ? 'reply' : 'post';
    return (
        <div className="flex items-center flex-shrink-0" data-reply-actions={kind} onClick={(e) => e.stopPropagation()}>
            <button onClick={toggleLike} aria-label={like.liked ? `Unlike ${what}` : `Like ${what}`} aria-pressed={like.liked}
                className={`flex items-center gap-1 pl-2 pr-1.5 py-2.5 rounded-lg transition-all active:scale-95 ${like.liked ? 'text-pink-600' : 'text-zinc-600'}`}>
                {like.count > 0 && <span className="text-[9.5px] font-black tabular-nums">{compactNumber(like.count)}</span>}
                <Icons.Heart size={13} className={like.liked ? 'fill-current' : ''} />
            </button>
            <button onClick={() => onOpenMenu?.(post)} aria-label="More options" className="flex items-center justify-center pl-1.5 pr-1 py-2.5 text-zinc-600 rounded-lg active:scale-90">
                <Icons.MoreHorizontal size={13} />
            </button>
        </div>
    );
};

/** The reply's own content: its text with a thumbnail beside it, or — without text — its media big, else its link
 *  card's title or the post it quotes, so no reply shows empty (owner 2026-12-17). */
const ReplyBody: React.FC<{ reply: Post }> = ({ reply }) => {
    const text = reply.text?.trim();
    // What the reply itself attached (a quote's own media is the quoted post's, not the reply's).
    const embed = reply.raw?.embed;
    const own = embed?.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.media : embed;
    const external = (own?.$type === 'app.bsky.embed.external#view' ? own.external : undefined) as { uri?: string; title?: string } | undefined;
    // A GIF (Tenor, GIPHY, a .gif link) shows as media; any other link card as its title.
    const gifLink = !!external?.uri && /tenor\.com|giphy\.com|\.gif(\?|$)/i.test(external.uri);
    const hasMedia = own?.$type === 'app.bsky.embed.images#view' || own?.$type === 'app.bsky.embed.video#view'
        || (gifLink && !!(reply.thumbUrl || reply.imageUrl));
    const linkCard = external?.uri && !gifLink ? external : undefined;
    const quoted = reply.quotedPost;
    let site = '';
    try { site = external?.uri ? new URL(external.uri).hostname.replace(/^www\./, '') : ''; } catch { /* not a URL */ }
    return (
        <div className="pb-1">
            {text ? (
                <div className="flex gap-2.5 items-start">
                    <div className="flex-1 min-w-0 text-[13.5px] text-white leading-snug break-words">{linkifyText(reply.text)}</div>
                    {(hasMedia || (linkCard && (reply.thumbUrl || reply.imageUrl))) && <ReplyThumb post={reply} gif={gifLink} />}
                </div>
            ) : hasMedia ? (
                <ReplyThumb post={reply} big gif={gifLink} />
            ) : null}
            {!text && !hasMedia && linkCard && (
                <div data-reply-own-link className="flex items-center gap-1.5 text-[12.5px] text-sky-300/90 min-w-0">
                    <Icons.Link size={13} className="flex-shrink-0" />
                    <span className="truncate">{linkCard.title || site}</span>
                    {linkCard.title && site && <span className="text-zinc-500 flex-shrink-0">· {site}</span>}
                </div>
            )}
            {!text && quoted && (
                <div data-reply-own-quote className={`rounded-xl border border-white/10 bg-black/20 px-2.5 py-1.5 text-[12px] leading-snug ${hasMedia || linkCard ? 'mt-1.5' : ''}`}>
                    <span className="font-bold text-zinc-300">{quoted.author.displayName || quoted.author.handle.replace('@', '')}</span>
                    {quoted.text && <div className="text-zinc-400 line-clamp-2 break-words">{quoted.text}</div>}
                </div>
            )}
        </div>
    );
};

const ReplyRow: React.FC<{ reply: Post; onOpenReply: () => void; onOpenParent: (post: Post) => void; onUserClick?: (user: User) => void; onOpenMenu?: (post: Post) => void }> = ({ reply, onOpenReply, onOpenParent, onUserClick, onOpenMenu }) => {
    const parent = reply.replyParent;
    const face = (u: User) => (
        <img src={u.avatarUrl} alt="" onClick={(e) => { e.stopPropagation(); onUserClick?.(u); }}
            className="w-[26px] h-[26px] rounded-full object-cover bg-zinc-900 flex-shrink-0 cursor-pointer" />
    );
    const nameLine = (u: User, iso: string) => (
        <div className="flex items-center min-w-0">
            <div onClick={(e) => { e.stopPropagation(); onUserClick?.(u); }} className="cursor-pointer active:opacity-70 transition-opacity flex items-center gap-1.5 min-w-0">
                {/* The name first, then the handle pill (owner 2026-12-15). */}
                <span data-reply-name className="text-[12px] font-bold text-white truncate">{u.displayName || u.handle.replace('@', '')}</span>
                <div className="shrink-0" style={{ zoom: 0.8 }}><UserHandle handle={u.handle} variant="comment" /></div>
            </div>
            <span className="text-[9px] text-zinc-600 font-bold whitespace-nowrap pt-[1px] ml-2">{shortTime(iso)}</span>
        </div>
    );
    return (
        // Design "C1" (owner 2026-12-16): each set in a rounded glass box.
        <div data-reply-row={reply.uri} className="px-2.5 pt-2.5 pb-1 rounded-[18px] border border-white/[0.08] bg-white/[0.065]">
            {/* The post answered, with the line down to the reply. */}
            <div className="flex gap-2">
                <div className="flex flex-col items-center flex-shrink-0">
                    {parent?.post ? face(parent.post.author) : (
                        <span className="w-[26px] h-[26px] rounded-full bg-white/5 flex items-center justify-center text-zinc-600">
                            {parent ? <Icons.EyeOff size={12} /> : null}
                        </span>
                    )}
                    <span className="w-px flex-1 bg-white/15 mt-1" />
                </div>
                {parent?.post ? (
                    <div role="button" tabIndex={0} data-reply-parent onClick={() => onOpenParent(parent.post!)} onKeyDown={(e) => { if (e.key === 'Enter') onOpenParent(parent.post!); }} className="flex-1 min-w-0 pb-3 text-left cursor-pointer">
                        <div className="h-5 flex items-center justify-between">
                            <div className="opacity-70 min-w-0">{nameLine(parent.post.author, parent.post.createdAt)}</div>
                            <ReplyLineActions post={parent.post} kind="post" onOpenMenu={onOpenMenu} />
                        </div>
                        {parent.threadAuthor && <div className="text-[9.5px] text-zinc-500 truncate">in {parent.threadAuthor}’s thread</div>}
                        <div className="flex gap-2.5 items-start mt-0.5">
                            <div className="flex-1 min-w-0 text-[12px] text-zinc-500 leading-snug line-clamp-2 break-words">{parent.post.text}</div>
                            <ReplyThumb post={parent.post} />
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 min-w-0 pb-2.5 pt-1 flex items-center gap-2 text-[11.5px] text-zinc-500">
                        {parent ? <><Icons.EyeOff size={13} />Post deleted or not available</> : <span className="h-3 w-32 rounded bg-white/5" />}
                    </div>
                )}
            </div>
            {/* The reply. */}
            <div role="button" tabIndex={0} onClick={onOpenReply} onKeyDown={(e) => { if (e.key === 'Enter') onOpenReply(); }} data-reply-own className="flex gap-2 cursor-pointer">
                {face(reply.author)}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between h-5 mb-1">
                        {nameLine(reply.author, reply.createdAt)}
                        <ReplyLineActions post={reply} kind="reply" onOpenMenu={onOpenMenu} />
                    </div>
                    <ReplyBody reply={reply} />
                </div>
            </div>
        </div>
    );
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
    selectedPost, onSelectPost, onUserClick, onTagClick, onFeedInfo, onListInfo,
    onContextMenuClick, onSetFullScreen, onSetPaused, isSaved, checkIsSaved, onQuoteClick, isDrawerOpen, onCommentClick,
    swipeRef,
    isOnScreen = true,
}) => {
    const { isFullScreenHeld, isFocusLocked, setIsPaused: storeSetPaused, setIsUserPaused: storeSetUserPaused } = useAppStore();
    const [internalTab, setInternalTab] = useState('Posts');
    const [isFollowing, setIsFollowing] = useState(false);
    const [isBioExpanded, setIsBioExpanded] = useState(false);
    const [scrollY, setScrollY] = useState(0);

    const avatarRef = useRef<HTMLImageElement>(null);
    const [avatarRect, setAvatarRect] = useState<DOMRect | null>(null);

    // Changing between the profile's tabs is not a back step (owner 2026-12-08): back returns to
    // whatever was before (another page, a profile card...), never to the previous tab.

    useBackState<any>('avatar', {
        kind: 'overlay', tab: 3, key: avatarRect ? 'open' : '', value: avatarRect,
        restore: (rect) => setAvatarRect(rect ?? null),
    });

    // Touch gesture state removed - horizontal swipe is handled by the parent scroll container
    // const [isFocusLocked, setIsFocusLocked] = useState(false); // This line was moved to props

    const [feeds, setFeeds] = useState<any[]>([]);
    const [lists, setLists] = useState<any[]>([]);
    const [starterPacks, setStarterPacks] = useState<StarterPackInfo[]>([]);

    const [loadingFeedsLists, setLoadingFeedsLists] = useState<Record<string, boolean>>({});
    const [tabErrors, setTabErrors] = useState<Record<string, string>>({});

    const [profileFeedIndex, setProfileFeedIndex] = useState(0);
    const profileFeedRef = useRef<HTMLDivElement>(null);
    useSwipePager(profileFeedRef, !!selectedPost);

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


    const currentTabId = activeTab || internalTab;

    // Posts and Reposts share one list (Bluesky's "posts_no_replies" has both), split below (owner 2026-12-13).
    const activeFilter = currentTabId === 'Posts' || currentTabId === 'Reposts' ? 'posts_no_replies' : 
                         currentTabId === 'Replies' ? 'posts_with_replies' : 
                         currentTabId === 'Media' ? 'posts_with_media' :
                         currentTabId === 'Videos' ? 'posts_with_video' : null;

    const { data: feedData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, refetch } = useAuthorFeedQuery(user.id, activeFilter || 'posts_no_replies');
    const hiddenPostUris = useHiddenPostUris();
    // The account's moderation applies here too (owner 2026-12-09): left out or behind a warning,
    // as in Bluesky — except that a muted account's own profile still shows its posts.
    const moderationOpts = useModerationOpts();
    // The pinned post comes first and again in its own place: keep only the first one.
    const RQ_posts = useMemo(() => {
        const seen = new Set<string>();
        const out: Post[] = [];
        for (const p of feedData?.pages.flatMap(page => page.posts) || []) {
            if (hiddenPostUris.has(p.uri) || seen.has(p.uri)) continue;
            seen.add(p.uri);
            const moderation = moderateLocalPost(p, moderationOpts, { onProfile: true });
            if (moderation.filter) continue;
            out.push(withWarning(p, moderation.warning));
        }
        return out;
    }, [feedData, hiddenPostUris, moderationOpts]);

    const activeList = useMemo(() => {
        // Posts: only their own; Reposts: only what they reposted (owner 2026-12-13).
        if (currentTabId === 'Posts') return RQ_posts.filter(p => !p.repostedBy);
        if (currentTabId === 'Reposts') return RQ_posts.filter(p => !!p.repostedBy);
        if (currentTabId === 'Media' || currentTabId === 'Videos' || currentTabId === 'Replies') return RQ_posts;
        return [];
    }, [currentTabId, RQ_posts]);
    // Few of them among the posts loaded: read on by itself (at most 15 pages that way), as Replies does.
    useEffect(() => {
        if ((currentTabId === 'Posts' || currentTabId === 'Reposts') && activeList.length < 12 && hasNextPage && !isFetchingNextPage && !isFetching && (feedData?.pages.length ?? 0) < 15) fetchNextPage();
    }, [currentTabId, activeList.length, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage, feedData?.pages.length]);

    // Replies: only the profile's own replies (Bluesky's "posts_with_replies" also has their posts and reposts).
    const replyList = useMemo(() => currentTabId === 'Replies'
        ? RQ_posts.filter(p => !p.repostedBy && (p.replyParent || p.raw?.record?.reply))
        : [], [currentTabId, RQ_posts]);
    // Few replies among the posts loaded: read on by itself, so the tab never looks empty or short.
    useEffect(() => {
        // (at most 15 pages that way; scrolling reads on as usual)
        if (currentTabId === 'Replies' && replyList.length < 10 && hasNextPage && !isFetchingNextPage && !isFetching && (feedData?.pages.length ?? 0) < 15) fetchNextPage();
    }, [currentTabId, replyList.length, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage, feedData?.pages.length]);

    const isLoadingActiveTab = activeFilter ? (isFetching && !isFetchingNextPage && activeList.length === 0) : loadingFeedsLists[currentTabId];

    useEffect(() => {
        activeUserIdRef.current = user.id;
        setIsFollowing(!!user.viewer?.following);

        setFeeds([]);
        setLists([]);
        setStarterPacks([]);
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
        else setInternalTab(newTabId);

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

    useImagePreload(activeList, profileFeedIndex, 5);

    // A post opened here plays at once, even if a video was paused before (owner 2026-12-17).
    useEffect(() => {
        if (selectedPost) { storeSetPaused(false); storeSetUserPaused(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPost]);

    useEffect(() => {
        if (selectedPost && activeList.length > 0) {
            const index = activeList.findIndex(p => p.id === selectedPost.id);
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
    }, [selectedPost]);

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
        setScrollY(target.scrollTop);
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

    const handleBioHandleClick = async (handle: string) => {
        if (onUserClick) {
            try {
                const profile = await getProfile(handle);
                if (profile) onUserClick(profile);
            } catch {}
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
                        id: pack.listUri, uri: pack.listUri, name: pack.name, purpose: 'reference',
                        count: pack.count, creatorHandle: pack.creatorHandle, description: pack.description,
                    }) : undefined} />
                ))}
            </div>
        );
    };

    // A hook: before the early return for an open post.
    const profileLinks = useProfileLinks(user);
    const glow = useGlow(accountGone ? { ...user, bannerUrl: undefined, avatarUrl: DEFAULT_AVATAR } : fullProfile ? { ...user, bannerUrl: fullProfile.bannerUrl ?? user.bannerUrl, avatarUrl: fullProfile.avatarUrl || user.avatarUrl } : user, !hidden);
    const accent = useProfileAccent(user);

    if (selectedPost) {
        // A post that isn't in this profile's list (from a notification, a search,
        // an older post) shows on its own, never someone else's first post instead.
        const displayList = activeList.some(p => p.id === selectedPost.id) ? activeList : [selectedPost];
        return (
            <div className="absolute inset-0 z-50 bg-black animate-slide-up">
                <div className={`absolute top-[7px] left-[60px] z-[60] transition-opacity duration-300 ${(isFullScreenHeld || isFocusLocked) ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}>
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
                            return <div key={post.id} className="relative w-full h-full bg-black snap-start snap-stop-always" />;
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

    // Only the real description: nothing is shown when there is none (owner 2026-12-08).
    // Shown as it is (owner 2026-12-14): links, hashtags and mentions stay in it.
    const bioText = accountGone ? '' : user.description || '';

    // The glow (design "G2"): a fixed height from the top of the profile (owner 2026-12-15), whatever the description;
    // it fades out over the grid's first row.
    const glowHeight = PROFILE_GLOW_HEIGHT;
    // At the very top the bar is see-through over the glow; once anything scrolls under it, it turns to
    // glass and keeps a strip of the glow behind the name (owner 2026-12-13: "bar keeps the glow").
    const barIsGlass = scrollY > 2;
    // The name shows in the top bar once the big one (24 px tall, 8 px below
    // the 52 px bar) has gone under it.
    const showHeaderName = scrollY > 8 + 24;

    return (
        <div className="w-full h-full bg-black relative overflow-hidden">
            <div className="absolute top-[-100px] left-[-20%] right-[-20%] h-[600px] bg-gradient-to-b from-[#1a1a1a] via-[#0a0a0a] to-transparent opacity-80 pointer-events-none rounded-[100%] blur-3xl z-[-1]"></div>

            {/* Pull to refresh, like Feeds / Trends (owner 2026-12-10): the gap opens from the screen's top, under
                the toolbar, so the moving layer keeps the toolbar's height of room above the profile; drawn above the list. */}
            <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} className="z-[100]" />
            {/* IMPORTANT: Keyed container to force remount on user switch to clear scroll state */}
            <div
                key={user.id}
                ref={scrollContainerRef}
                className="relative w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar pb-20 overscroll-behavior-y-contain"
                onScroll={handleScroll}
                {...pullHandlers}
            >
                {/* Header Toolbar */}
                <div data-profile-bar data-glass={barIsGlass || undefined} className={`flex items-start justify-between px-3 pt-[7px] sticky top-0 z-[160] h-[52px] transition-colors duration-300 ${barIsGlass ? 'bg-[#050505]/[0.88] backdrop-blur-xl' : 'bg-transparent'} ${isFocusLocked ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}>
                    <div aria-hidden data-bar-glow className={`absolute inset-0 overflow-hidden -z-10 pointer-events-none transition-opacity duration-300 ${barIsGlass ? 'opacity-[0.28]' : 'opacity-0'}`}>
                        {/* The glow's own height, so the strip shows its top part as it is (the patches are placed in % of it). */}
                        <ProfileGlow glow={glow} height={glowHeight} strip />
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0 min-w-[88px]">
                        {onBack && !isCurrentUser && (
                            // ml-[48px]: one grid step right of the menu button (MainHeader, 12-52 px), drawn above this toolbar.
                            <button onClick={onBack} aria-label="Back" className={`ml-[48px] w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}>
                                <Icons.ChevronLeft size={20} />
                            </button>
                        )}
                    </div>

                    {/* Center (owner 2026-12-14, docs/design/profile/options-10-header.png): the handle pill (no arrow, so it
                        sits centred; a tap opens the identity details); once the name below has scrolled under this bar, the
                        name takes its place. */}
                    <div className="flex-1 h-[40px] overflow-hidden relative mx-2 flex items-center justify-center">
                        <button
                            type="button"
                            data-bar-pill
                            onClick={() => onOpenIdentityDetails?.(user)}
                            aria-label="Identity details"
                            aria-hidden={showHeaderName}
                            tabIndex={showHeaderName ? -1 : 0}
                            className={`absolute inset-0 flex items-center justify-center transition-all duration-300 ease-out active:opacity-70 ${showHeaderName ? 'opacity-0 -translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'}`}
                        >
                            <span className={`flex ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : ''}`}><UserHandle handle={user.handle} /></span>
                        </button>
                        <h2
                            className={`text-lg font-black text-white leading-tight truncate text-center pointer-events-none transition-all duration-300 ease-out ${showHeaderName ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
                            aria-hidden={!showHeaderName}
                        >
                            {user.displayName}
                        </h2>
                    </div>

                    {/* mr-[48px]: one grid step left of the notifications button (MainHeader), drawn above this toolbar. */}
                    <div className="flex items-center gap-2 flex-shrink-0 min-w-[88px] justify-end">
                        <button onClick={() => onOpenProfileMenu?.(user)} aria-label="Profile options" className={`mr-[48px] w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : ''}`}>
                            <Icons.MoreHorizontal size={20} />
                        </button>
                    </div>
                </div>

                {/* Everything below the toolbar follows a pull to refresh (the toolbar stays). */}
                <div className="relative" style={{ transform: pullTransform(), transition: pullTransitionCss }} {...pullTarget}>
                {/* The glow starts at the screen's top, behind the bar (this layer starts under it). */}
                <ProfileGlow glow={glow} top={-52} height={glowHeight} />
                {/* Same layout as the profile card (UserCardModal), so opening it from there is seamless. */}
                <div ref={summaryRef} className="relative z-10 px-[25px] pt-2 pb-6">
                    {status?.kind === 'suspended' && (
                        <div aria-hidden className="absolute -top-[52px] inset-x-0 h-[320px] pointer-events-none" style={{ background: 'radial-gradient(120% 80% at 10% 0%, rgba(220,38,38,0.35), transparent 70%)' }} />
                    )}
                    <ProfileSummary
                        pillInBar
                        stats={statsModeOf(status)}
                        displayName={accountGone ? (user.handle || '').split('.')[0] : user.displayName}
                        handle={user.handle}
                        avatarUrl={accountGone ? DEFAULT_AVATAR : user.avatarUrl}
                        postsCount={displayPostsCount || 0}
                        followers={displayFollowers}
                        following={displayFollowing}
                        bio={bioText}
                        isBioExpanded={isBioExpanded}
                        onToggleBio={() => setIsBioExpanded(!isBioExpanded)}
                        onBioHandleClick={handleBioHandleClick}
                        onBioTagClick={onTagClick}
                        onOpenIdentity={() => onOpenIdentityDetails?.(user)}
                        onAvatarClick={handleAvatarClick}
                        avatarRef={avatarRef}
                        onPostsClick={showPostsTab}
                        onFollowersClick={() => onOpenFollows?.('followers', user)}
                        onFollowingClick={() => onOpenFollows?.('following', user)}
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
                            {!isCurrentUser && !user.cannotMessage && (
                                <button onClick={() => onMessageUser?.(user)} aria-label="Message" className={PROFILE_ACTION_BUTTON}>
                                    <Icons.MessageCircle size={PROFILE_ACTION_ICON} />
                                </button>
                            )}
                            <button
                                onClick={isCurrentUser ? onEditProfile : handleFollowToggle}
                                className={profileMainButton(!isCurrentUser && !isFollowing)}
                            >
                                {isCurrentUser ? 'Edit profile' : followLabel(isFollowing, user)}
                            </button>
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

                <div ref={tabContentRef} data-profile-tab-content className="relative w-full min-h-screen">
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
                                    onPostClick={onSelectPost ? onSelectPost : onPostClick}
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
                                    onPostClick={onSelectPost ? onSelectPost : onPostClick}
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
                                    onPostClick={onSelectPost ? onSelectPost : onPostClick}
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
                                    onPostClick={onSelectPost ? onSelectPost : onPostClick}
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
                (owner 2026-12-13, docs/design/profile/options-6.png). */}
            <div ref={stickyHeaderRef} data-profile-tabs-layer className={`absolute left-0 right-0 bottom-3 z-30 flex justify-center px-3 pointer-events-none transition-[opacity,transform] duration-300 ${isFocusLocked || hidden ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'}`}>
                <div className={`max-w-full ${isFocusLocked || hidden ? '' : 'pointer-events-auto'}`} aria-hidden={hidden || undefined}>
                    <ProfileTabsBar floating tabs={PROFILE_TABS} active={currentTabId} onChange={handleTabChange} />
                </div>
            </div>
            {avatarRect && <AvatarLightbox rect={avatarRect} src={user.avatarUrl} onClose={() => setAvatarRect(null)} />}
        </div>
    );
};

export default React.memo(ProfileTab);
