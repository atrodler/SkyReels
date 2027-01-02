/** One row of the profile's Replies tab (docs/specs/profile.md). Split from ProfileTab.tsx 2026-12-19, unchanged. */
import { isAutomated, tickOf } from '../../utils/verification';
import React, { useState, useEffect } from 'react';
import { Icons, linkifyText } from '../../constants';
import { useLikeMutation, useUnlikeMutation } from '../../hooks/useQueries';
import { requireAccount } from '../../services/signIn';
import { useAppActions } from '../../store/appContext';
import UserHandle from '../shared/UserHandle';
import { User, Post } from '../../types';
import { shortTime, compactNumber, picturesOf, type RawEmbed } from '../../services/mappers';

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
 * docs/history/design/round-12-15/replies.png): the handle pill and the time, and on the right of the reply the likes ♥,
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
        if (!requireAccount('like', { post })) return;
        const was = like;
        setLike({ liked: !was.liked, count: was.count + (was.liked ? -1 : 1), uri: was.uri });
        try {
            if (was.liked && was.uri) { await unlikeMutation.mutateAsync({ postUri: post.uri, likeUri: was.uri }); setLike((l) => ({ ...l, uri: undefined })); }
            else if (!was.liked) { const res = await likeMutation.mutateAsync({ uri: post.uri, cid: post.cid }); if (res?.uri) setLike((l) => ({ ...l, uri: res.uri })); }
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
    const { openHandle, openHashtag } = useAppActions();
    const text = reply.text?.trim();
    // What the reply itself attached (a quote's own media is the quoted post's, not the reply's).
    const embed = reply.raw?.embed as RawEmbed | undefined;
    const own = embed?.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.media : embed;
    const external = (own?.$type === 'app.bsky.embed.external#view' ? own.external : undefined) as { uri?: string; title?: string } | undefined;
    // A GIF (Tenor, GIPHY, a .gif link) shows as media; any other link card as its title.
    const gifLink = !!external?.uri && /tenor\.com|giphy\.com|\.gif(\?|$)/i.test(external.uri);
    const hasMedia = !!picturesOf(own)?.length || own?.$type === 'app.bsky.embed.video#view'
        || (gifLink && !!(reply.thumbUrl || reply.imageUrl));
    const linkCard = external?.uri && !gifLink ? external : undefined;
    const quoted = reply.quotedPost;
    let site = '';
    try { site = external?.uri ? new URL(external.uri).hostname.replace(/^www\./, '') : ''; } catch { /* not a URL */ }
    return (
        <div className="pb-1">
            {text ? (
                <div className="flex gap-2.5 items-start">
                    <div className="flex-1 min-w-0 text-[13.5px] text-white leading-snug break-words">{linkifyText(reply.text, openHandle, reply.facets, (tag) => openHashtag(tag, reply.author))}</div>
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

export const ReplyRow: React.FC<{ reply: Post; onOpenReply: () => void; onOpenParent: (post: Post) => void; onUserClick?: (user: User) => void; onOpenMenu?: (post: Post) => void }> = ({ reply, onOpenReply, onOpenParent, onUserClick, onOpenMenu }) => {
    const parent = reply.replyParent;
    const face = (u: User) => (
        <img src={u.avatarUrl} alt="" onClick={(e) => { e.stopPropagation(); onUserClick?.(u); }}
            className="w-[26px] h-[26px] rounded-full object-cover bg-zinc-900 flex-shrink-0 cursor-pointer" />
    );
    const nameLine = (u: User, iso: string) => (
        <div className="flex items-center min-w-0">
            <div onClick={(e) => { e.stopPropagation(); onUserClick?.(u); }} className="cursor-pointer active:opacity-70 transition-opacity flex items-center gap-1.5 min-w-0">
                {/* The name first, then the handle pill (owner 2026-12-15). */}
                <span data-reply-name className="shrink-[1000] text-[12px] font-bold text-white truncate">{u.displayName || u.handle.replace('@', '')}</span>
                <div className="min-w-0" style={{ zoom: 0.8 }}><UserHandle overPicture="flat" handle={u.handle} did={u.id} tick={tickOf(u)} isBot={isAutomated(u.id, u)} /></div>
            </div>
            <span className="shrink-0 text-[9px] text-zinc-600 font-bold whitespace-nowrap pt-[1px] ml-2">{shortTime(iso)}</span>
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
