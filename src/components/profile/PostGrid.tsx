/** The profile's post grid (Posts, Reposts, Media, Videos tabs) and what an empty tab says. Split from ProfileTab.tsx 2026-12-19, unchanged. */
import React, { useState, useEffect, useRef } from 'react';
import { isDesktop } from '../../utils/desktop';
import { Icons } from '../../constants';
import { useSelfThreadQuery } from '../../hooks/useQueries';
import { hasViews, useShowsViews } from '../../hooks/usePreferences';
import { compactNumber } from '../../services/mappers';
import { Post } from '../../types';
import { LiveTile } from '../desktop/LiveTile';
import { PaperTextThumbnail } from '../shared/TextPostThumbnail';

/** What an empty tab says (owner 2026-12-15, design E3 without the glow, docs/history/design/round-12-15/empty-tabs.png):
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

export const EmptyStateCTA: React.FC<{ tab: string, isCurrentUser: boolean, who?: string }> = ({ tab, isCurrentUser, who }) => {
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

/** The grid (owner 2026-12-14, docs/history/design/profile/options-10-grid.png): rounded tiles (12 px), 4 px apart and 6 px from the screen's edges. */
const GRID_CLASS = 'grid grid-cols-3 gap-1 px-1.5 w-full desk:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] desk:gap-2 desk:px-5';
const TILE_BADGE = 'absolute top-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white';

/**
 * Bottom right of a grid tile: a thread by the post's author (owner 2026-12-15) — the spool icon and how many of their
 * posts it has, `[data-tile-thread]` (a carousel says so only at the top right; its dots here were removed, owner 2026-12-15). A thread is only known by asking Bluesky
 * (`useSelfThreadQuery`, the same one the open post uses), so it is asked once the tile is on screen, and only for
 * posts with replies. On the line of the numbers; above it only when both don't fit side by side (the row wraps upwards).
 */
const TileThread: React.FC<{ post: Post }> = ({ post }) => {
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
        <span ref={ref} className="ml-auto pointer-events-none">
            {thread && thread.posts.length > 1 ? (
                <span data-tile-thread={thread.posts.length} aria-label={`Thread of ${thread.posts.length} posts`} className="-mb-[2px] flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">
                    <Icons.Spool size={10} strokeWidth={2.5} /> {thread.posts.length}
                </span>
            ) : null}
        </span>
    );
};

export const PostGrid: React.FC<{ posts: Post[]; isLoading: boolean; isFetchingMore: boolean; onPostClick?: (post: Post) => void; isCurrentUser: boolean; who?: string; tabName: string; accent: string }> = ({ posts, isLoading, isFetchingMore, onPostClick, isCurrentUser, who, tabName, accent }) => {
    // Reposts (owner 2026-12-13, docs/history/design/profile/options-6.png): whose post it is on top, its reposts below.
    const reposts = tabName === 'Reposts';
    const showsViews = useShowsViews(isCurrentUser && !reposts && posts.some(hasViews));
    if (isLoading && posts.length === 0) {
        return (
            <div className={GRID_CLASS}>
                {Array.from({ length: isDesktop() ? 15 : 9 }).map((_, i) => (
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
                    className="relative desk-tile group cursor-pointer overflow-hidden rounded-[12px] bg-[#1a1a1a] aspect-[3/4] hover:opacity-100 opacity-95 transition-opacity"
                >
                    {post.imageUrl ? (
                        <img loading="lazy" src={post.thumbUrl || post.imageUrl} className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${post.contentWarning ? 'blur-xl scale-110' : ''}`} alt="" />
                    ) : (
                        <PaperTextThumbnail text={post.contentWarning ? '' : post.text} accent={accent} />
                    )}
                    <LiveTile post={post} />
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
                        <span data-tile-video data-play-sign className={`${TILE_BADGE} right-1.5 px-[5px]`}>
                            <Icons.Play size={9} strokeWidth={0} className="fill-white" />
                        </span>
                    ) : null}
                    <div className="absolute bottom-2 left-2 right-1.5 flex flex-wrap-reverse items-end gap-y-1 gap-x-1 pointer-events-none">
                    <div className={`flex items-center gap-1 ${post.imageUrl || post.contentWarning ? 'text-white' : 'text-black/70'}`}>
                        {reposts ? <Icons.Repeat2 size={11} /> : <Icons.Heart size={10} strokeWidth={2.75} />}
                        <span className={`text-[10px] font-bold ${post.imageUrl ? 'drop-shadow-md' : ''}`}>{reposts ? (post.sharesCount ?? 0) : showsViews && hasViews(post) ? compactNumber(post.likesCount) : post.likesCount}</span>
                        {/* My posts' views (owner 2026-12-26, design "F"); a post without the number stays as it was. */}
                        {showsViews && hasViews(post) && (
                            <span data-tile-views aria-label={`${post.viewsCount} ${post.viewsCount === 1 ? 'view' : 'views'}`} className={`flex items-center gap-0.5 ml-0.5 text-[10px] font-bold ${post.imageUrl ? 'drop-shadow-md' : ''}`}>
                                <Icons.Eye size={11} strokeWidth={2.5} /> {compactNumber(post.viewsCount)}
                            </span>
                        )}
                    </div>
                    <TileThread post={post} />
                    </div>
                </div>
            ))}
            {isFetchingMore && Array.from({ length: 3 }).map((_, i) => (
                <div key={`more-${i}`} className="aspect-[3/4] bg-white/5 animate-pulse rounded-[12px]" />
            ))}
        </div>
    );
};
