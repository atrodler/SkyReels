import { SheetGrip } from '../shared/SheetGrip';
import { askToSignIn, requireAccount } from '../../services/signIn';
import { isAutomated, tickOf } from '../../utils/verification';
import { safeTopPx } from '../../utils/safeArea';
import { notify } from '../../services/notices';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { scrollersBetween } from '../../hooks/useSheetDrag';
import { useDesktop } from '../../utils/desktop';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useBackState, useBackOverlay } from '../../hooks/useBackState';
import { DropArea } from '../desktop/DropArea';
import { Icons, linkifyText } from '../../constants';
import { Post, Comment, User, ErrorLike } from '../../types';
import type { AppBskyFeedDefs, AppBskyFeedPost } from '@atproto/api';
import { shortTime, mapPostToLocal, type RawPostRecord } from '../../services/mappers';
import { useAppActions } from '../../store/appContext';
import type { ReplySort } from '../../services/atp';
import { moderateReply, type ReplyModeration } from '../../utils/moderation';
import { hapticLight, hapticMedium } from '../../services/capacitor';
import { ReplyThumb, ReplyMediaBlock, ReplyLinkCard, ReplyQuoteCard, MediaViewer } from './ReplyMedia';
import ReplyMenu, { type ReplyChange } from './ReplyMenu';
import { getPostComments, getPostCommentsAt, getReplyContext, getReplyReplies, hasUnloadedReplies, isSignedOut, signedInUser, type ThreadRootInfo } from '../../services/atp';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { usePreferencesQuery, useModerationOpts, useHiddenPostUris } from '../../hooks/usePreferences';
import { useLikeMutation, useUnlikeMutation } from '../../hooks/useQueries';
import UserHandle from '../shared/UserHandle';
import { lazyOnOpen } from '../../utils/lazyOnOpen';
const EmojiDrawer = lazyOnOpen(() => import('../drawers/EmojiDrawer'));
import SubDrawer from '../composer/SubDrawer';
import GifPicker from '../composer/GifPicker';
import { gifExternal, type Gif } from '../../services/gifs';
interface CommentDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    post: Post | null;
    currentUser?: User | null;
    onUserClick?: (user: User) => void;
    onTagClick?: (tag: string, author?: User) => void;
    onOpenProfileMenu?: (user: User, text?: string, uri?: string, commentId?: string) => void;
    /** A quoted post inside a reply was tapped. */
    onOpenPost?: (post: Post) => void;
}

/** A photo or video waiting to be sent with a reply. */
interface Attachment { file: File; preview: string; alt: string; kind: 'image' | 'video'; size?: { width: number; height: number } }

/** A picked video's size (for Bluesky's aspect ratio). */
const videoSize = (src: string): Promise<{ width: number; height: number } | undefined> => new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(v.videoWidth && v.videoHeight ? { width: v.videoWidth, height: v.videoHeight } : undefined);
    v.onerror = () => resolve(undefined);
    setTimeout(() => resolve(undefined), 3000);
    v.src = src;
});

interface CommentItemProps {
    comment: Comment;
    isParent?: boolean;
    isLast?: boolean;
    onReply: (comment: Comment) => void;
    onViewThread: (comment: Comment) => void;
    onHandleClick?: (handle: string) => void;
    onUserClick?: (user: User) => void;
    onTagClick?: (tag: string, author?: User) => void;
    /** Its ⋯ menu (also a long press). */
    onOpenMenu: (comment: Comment) => void;
    /** Its photos / video / GIF in the viewer, at that one. */
    onOpenMedia: (comment: Comment, index: number) => void;
    onOpenPost?: (post: Post) => void;
    like: LikeState;
    onToggleLike: (comment: Comment, onlyLike?: boolean) => void;
    /** Written by the author of the post the drawer is about. */
    isAuthor?: boolean;
    moderation: ReplyModeration;
    showLine?: boolean;
    /** The reply a notification pointed at: marked and scrolled into view. */
    isFocused?: boolean;
}

interface LikeState { liked: boolean; count: number; likeUri?: string }

const DOUBLE_TAP_MS = 280;
/** The sheet's two heights. Full = the composer's full height (owner 2026-12-13): it ends under the top pill. */
const SMALL_FRACTION = 0.8;
const MAX_HEIGHT = 'calc(100% - 52px - var(--sat))';
const SMALL_HEIGHT = `min(80dvh, ${MAX_HEIGHT})`;
const maxHeightPx = (box: number) => box - 52 - safeTopPx();
const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE = 10;

/**
 * "View n replies" with arrow "B" (owner 2026-12-08, docs/history/design/comments/options-2.png): a thin line
 * in the words' blue comes down from under the reply's photo, turns with a round corner and ends in an
 * open chevron pointing at them.
 */
const ViewRepliesCurve: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
    // A tap on the arrow opens the level too (the whole "View n replies" line does).
    <div className="flex-1 w-full relative min-h-[14px] cursor-pointer" data-replies-arrow role="button" aria-hidden="true" tabIndex={-1} onClick={(e) => { e.stopPropagation(); onOpen(); }}>
        <div className="absolute left-[12.5px] top-1 bottom-[10.5px] w-[15px] border-l border-b border-blue-500/70 rounded-bl-[9px]">
            <svg width="6" height="8" viewBox="0 0 6 8" className="absolute -right-[4px] -bottom-[4.25px] text-blue-500" aria-hidden="true">
                <path d="M1 1 L5 4 L1 7" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </div>
    </div>
);

const CommentItem: React.FC<CommentItemProps> = ({
    comment,
    isParent,
    isLast,
    onReply,
    onViewThread,
    onHandleClick,
    onUserClick,
    onTagClick,
    onOpenMenu,
    onOpenMedia,
    onOpenPost,
    like,
    onToggleLike,
    isAuthor,
    moderation,
    showLine = false,
    isFocused = false,
}) => {
    const [unfolded, setUnfolded] = useState(false);
    const [burst, setBurst] = useState(0);
    const press = useRef<{ x: number; y: number; timer?: ReturnType<typeof setTimeout>; long: boolean }>({ x: 0, y: 0, long: false });
    const lastTap = useRef(0);

    // Replies 6 levels down aren't loaded with the thread: their number then comes from the post.
    const replyCount = comment.replies?.length || comment.raw?.replyCount || 0;
    const hasReplies = replyCount > 0;
    const showsViewReplies = hasReplies && !isParent;
    const media = comment.media ?? (comment.imageUrl ? [{ kind: comment.videoUrl ? 'video' as const : 'image' as const, thumb: comment.imageUrl, url: comment.videoUrl || comment.imageUrl }] : []);

    const lineColor = "bg-zinc-800";
    const lineLeftOffset = "left-[12px]";
    const topSegmentEnd = 4;
    const bottomSegmentStart = 30;

    // Long press = its menu; double tap = like (like a post in the feed). Buttons, links, photos and
    // the handle keep their own taps.
    const isOwnControl = (target: EventTarget | null) => !!(target as HTMLElement | null)?.closest('button, a, [role="button"], img, video, input, textarea');
    const onPointerDown = (e: React.PointerEvent) => {
        if (e.button !== 0 || isOwnControl(e.target)) return;
        const p = press.current;
        clearTimeout(p.timer);
        p.x = e.clientX; p.y = e.clientY; p.long = false;
        p.timer = setTimeout(() => { p.long = true; hapticMedium(); onOpenMenu(comment); }, LONG_PRESS_MS);
    };
    const onPointerMove = (e: React.PointerEvent) => {
        const p = press.current;
        if (p.timer && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE) { clearTimeout(p.timer); p.timer = undefined; }
    };
    const endPress = () => { clearTimeout(press.current.timer); press.current.timer = undefined; };
    const onBodyClick = (e: React.MouseEvent) => {
        if (press.current.long) { press.current.long = false; return; }
        if (isOwnControl(e.target)) return;
        const now = Date.now();
        if (now - lastTap.current < DOUBLE_TAP_MS) {
            lastTap.current = 0;
            onToggleLike(comment, true);
            setBurst(now);
            hapticLight();
        } else lastTap.current = now;
    };
    useEffect(() => () => clearTimeout(press.current.timer), []);

    if (moderation.fold && !unfolded) {
        return (
            <div data-comment={comment.uri} data-folded className="flex items-center gap-2 py-2 pl-[34px] pr-1 text-[10.5px] text-zinc-500">
                <Icons.EyeOff size={12} className="flex-shrink-0" />
                <span className="truncate">{moderation.fold}</span>
                <button onClick={() => setUnfolded(true)} className="ml-auto text-blue-400 font-bold px-1 py-1">Show</button>
            </div>
        );
    }

    const textPart = comment.text ? linkifyText(comment.text, onHandleClick, comment.facets, onTagClick && ((tag) => onTagClick(tag, comment.author))) : null;

    return (
        <div data-comment={comment.uri} data-focused={isFocused || undefined}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endPress} onPointerCancel={endPress} onPointerLeave={endPress}
            onClick={onBodyClick}
            onContextMenu={(e) => { if (!isOwnControl(e.target)) { e.preventDefault(); endPress(); onOpenMenu(comment); } }}
            className={`relative flex flex-col pt-1 pb-0.5 transform select-none ${isFocused ? 'before:absolute before:-inset-x-2 before:inset-y-0 before:rounded-xl before:bg-blue-500/10 before:ring-1 before:ring-blue-400/30 before:pointer-events-none' : ''}`}>
            {/* It answered a post that is gone: it hangs here, from the thread's first post (owner 2026-12-12). */}
            {comment.parentGone && (
                <div data-parent-gone={comment.parentGone} className="flex items-center gap-1.5 pl-[34px] pb-1 text-[10.5px] text-gray-500">
                    <Icons.CornerDownRight size={12} />
                    {comment.parentGone === 'deleted' ? 'Reply to a deleted post' : 'Reply to a post from a blocked account'}
                </div>
            )}
            <div className="flex gap-2 relative">
                {showLine && (
                    <>
                        {!isParent && (
                            <div
                                className={`absolute ${lineLeftOffset} w-[1px] ${lineColor} z-0 pointer-events-none`}
                                style={{ top: '0px', height: `${topSegmentEnd}px` }}
                            />
                        )}
                        {!isLast && (
                            <div
                                className={`absolute ${lineLeftOffset} w-[1px] ${lineColor} z-0 pointer-events-none`}
                                style={{
                                    top: `${bottomSegmentStart}px`,
                                    bottom: isParent ? '-6px' : '0px'
                                }}
                            />
                        )}
                    </>
                )}

                <div className="flex flex-col items-center flex-shrink-0 relative z-10">
                    <img
                        src={comment.author.avatarUrl}
                        className="w-[26px] h-[26px] rounded-full border border-black/40 object-cover bg-zinc-900 cursor-pointer"
                        alt=""
                        onClick={() => onUserClick?.(comment.author)}
                    />
                    {showsViewReplies && <ViewRepliesCurve onOpen={() => onViewThread(comment)} />}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1 h-5">
                        <div className="flex items-center min-w-0">
                            <div
                                onClick={(e) => { e.stopPropagation(); onUserClick?.(comment.author); }}
                                className="cursor-pointer active:opacity-70 transition-opacity flex items-center min-w-0"
                            >
                                {/* zoom, not scale: a scaled name kept its full width, so what followed sat far from it. */}
                                <div className="min-w-0" style={{ zoom: 0.8 }}>
                                    <UserHandle overPicture="flat" handle={comment.author.handle} did={comment.author.id} tick={tickOf(comment.author)} isBot={isAutomated(comment.author.id, comment.author)} />
                                </div>
                            </div>
                            {isAuthor && (
                                <span data-author-tag className="shrink-0 ml-1.5 text-[8px] font-black uppercase tracking-wide text-blue-400 bg-blue-500/15 rounded px-1 py-px whitespace-nowrap">Author</span>
                            )}
                            <span className="shrink-0 text-[9px] text-zinc-600 font-bold whitespace-nowrap pt-[1px] ml-2">
                                {shortTime(comment.createdIso ?? comment.createdAt)}
                            </span>
                        </div>

                        {/* Owner 2026-12-08: likes · ♥ · reply (no number: "View n replies" says it) · ⋯ */}
                        <div className="flex items-center flex-shrink-0" data-comment-actions>
                            <button
                                onClick={() => onToggleLike(comment)}
                                className={`flex items-center gap-1 pl-2 pr-1.5 py-2.5 rounded-lg transition-all active:scale-95 ${like.liked ? 'text-pink-600' : 'text-zinc-600'}`}
                                title="Like"
                                aria-label={like.liked ? 'Unlike comment' : 'Like comment'}
                                aria-pressed={like.liked}
                            >
                                {like.count > 0 && (
                                    <span className="text-[9.5px] font-black tabular-nums">{like.count}</span>
                                )}
                                <Icons.Heart size={13} className={like.liked ? 'fill-current' : ''} />
                            </button>

                            <button
                                onClick={() => onReply(comment)}
                                className="flex items-center px-1.5 py-2.5 rounded-lg text-zinc-600 hover:text-blue-400 active:scale-95"
                                title="Reply"
                                aria-label="Reply to comment"
                            >
                                <Icons.MessageCircle size={13} />
                            </button>

                            <button
                                onClick={(e) => { e.stopPropagation(); onOpenMenu(comment); }}
                                className="flex items-center justify-center pl-1.5 pr-1 py-2.5 text-zinc-600 hover:bg-white/5 rounded-lg active:scale-90"
                                aria-label="More options"
                            >
                                <Icons.MoreHorizontal size={13} />
                            </button>
                        </div>
                    </div>

                    {textPart && (
                        <div className="relative flex gap-2.5 items-start mt-0.5 mb-1 pr-1">
                            <div className="text-zinc-300 leading-snug font-normal break-words text-[12.5px] pb-0 flex-1 min-w-0">{textPart}</div>
                            {media.length > 0 && <ReplyThumb media={media} warning={moderation.mediaWarning} onOpen={(i) => onOpenMedia(comment, i)} />}
                        </div>
                    )}
                    {!textPart && media.length > 0 && <ReplyMediaBlock media={media} warning={moderation.mediaWarning} onOpen={(i) => onOpenMedia(comment, i)} />}
                    {comment.external && <ReplyLinkCard external={comment.external} />}
                    {comment.quote !== undefined && <ReplyQuoteCard quote={comment.quote} onOpen={onOpenPost} />}

                    {burst > 0 && (
                        <div key={burst} aria-hidden="true" className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                            <Icons.Heart size={34} className="text-pink-500 fill-current animate-heart-beat drop-shadow-[0_0_12px_rgba(236,72,153,0.6)]" onAnimationEnd={() => setBurst(0)} />
                        </div>
                    )}

                    {/* The whole line opens the level, to the right edge (the arrow on the left too). */}
                    {showsViewReplies && (
                        <button
                            onClick={() => onViewThread(comment)}
                            data-view-replies
                            className="relative w-full mt-1 mb-1 h-[14px] flex items-center text-blue-500 transition-all no-drag"
                        >
                            <span className="text-[9.5px] font-black uppercase tracking-tight">View {replyCount} {replyCount === 1 ? 'reply' : 'replies'}</span>
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

const CommentDrawer: React.FC<CommentDrawerProps> = ({ isOpen, onClose, post, currentUser, onUserClick, onTagClick, onOpenPost }) => {
    const [rootComments, setRootComments] = useState<Comment[]>([]);
    const [parentChain, setParentChain] = useState<Comment[]>([]);
    const [showParentChain, setShowParentChain] = useState(true);
    const [navigationStack, setNavigationStack] = useState<Comment[]>([]);
    const [hiddenCommentIds, setHiddenCommentIds] = useState<Set<string>>(new Set());
    const [newComment, setNewComment] = useState('');
    const [replyingTo, setReplyingTo] = useState<Comment | null>(null);
    const [isLoadingComments, setIsLoadingComments] = useState(false);
    const [isRendered, setIsRendered] = useState(false);
    const desktop = useDesktop();
    const [isAnimating, setIsAnimating] = useState(false);
    const [isMaximized, setIsMaximized] = useState(false);
    // The viewer: a reply's photos / video / GIF, at one of them.
    const [enlargedMedia, setEnlargedMedia] = useState<{ comment: Comment; index: number } | null>(null);
    // The ⋯ menu of a reply (also a long press).
    const [menuComment, setMenuComment] = useState<Comment | null>(null);
    // What the conversation's first post says (author, hidden replies, who can reply), and what changed here.
    const [rootInfo, setRootInfo] = useState<ThreadRootInfo | undefined>(undefined);
    const [hiddenForEveryone, setHiddenForEveryone] = useState<Set<string>>(new Set());
    const [shownHiddenLevels, setShownHiddenLevels] = useState<Set<string>>(new Set());
    const [threadMuted, setThreadMutedState] = useState(false);
    const [mutedDids, setMutedDids] = useState<Set<string>>(new Set());
    const [blockedDids, setBlockedDids] = useState<Set<string>>(new Set());
    const [likes, setLikes] = useState<Record<string, LikeState>>({});
    const [bookmarks, setBookmarks] = useState<Record<string, boolean>>({});
    // A reply with photos (up to 4, each with its ALT) or one video.
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [altEditing, setAltEditing] = useState<number | null>(null);
    const [isSending, setIsSending] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const moderationOpts = useModerationOpts(isOpen);
    const hiddenPostUris = useHiddenPostUris();
    const likeMutation = useLikeMutation();
    const unlikeMutation = useUnlikeMutation();
    const { setShareTarget, setShareDrawerOpen } = useStoreSetters();
    const [isEmojiDrawerOpen, setIsEmojiDrawerOpen] = useState(false);
    // A GIF from KLIPY instead of photos / a video (owner 2026-12-13); its ALT starts as its title.
    const [isGifOpen, setIsGifOpen] = useState(false);
    const [gif, setGif] = useState<{ gif: Gif; alt: string } | null>(null);
    const [gifAltEditing, setGifAltEditing] = useState(false);
    // From a notification: open the thread down to this reply, one level per back step.
    const { setCommentFocus } = useStoreSetters();
    const { commentFocus } = useUIState();
    const [focusedId, setFocusedId] = useState<string | null>(null);
    // Levels opened all at once (a reply deep in a thread, a notification): the drawer opens straight on
    // them, with no slide. They aren't back steps: the drawer's ← button goes up through them, the
    // system back closes the drawer (owner 2026-12-09). Levels opened afterwards are back steps.
    const [baseDepth, setBaseDepth] = useState(0);
    const baseDepthRef = useRef(0);
    baseDepthRef.current = baseDepth;
    const [jumpLevels, setJumpLevels] = useState(false);
    // Those levels and the reply they lead to: every new opening on the same post goes back to them,
    // wherever the levels were left (owner 2026-12-09).
    const openingLevelsRef = useRef<{ stack: Comment[]; focus: string | null } | null>(null);

    const lastPostUriRef = useRef<string | null>(null);
    // The post whose replies are the first level: the post itself, or the thread's first post when the
    // post is a reply (its thread opens as if from the first post, down to it).
    const threadPostRef = useRef<{ uri: string; cid: string } | null>(null);
    // Settings → Thread Sort Order (read when a post's replies load).
    const { data: accountPrefs } = usePreferencesQuery();
    const threadSortRef = useRef<ReplySort | undefined>(undefined);
    threadSortRef.current = accountPrefs?.threadViewPrefs?.sort as ReplySort | undefined;
    // Each level of replies is one step back.
    useBackState('commentThread', {
        kind: 'overlay', key: isOpen ? navigationStack.slice(baseDepth).map(c => c.id).join('|') : '', value: navigationStack,
        // No stored stack: back to the levels it opened on (or closing: they stay under the closing drawer).
        restore: (stack) => setNavigationStack(prev => stack ?? prev.slice(0, baseDepthRef.current)),
    });
    useBackState('commentMedia', {
        kind: 'overlay', key: isOpen && enlargedMedia ? `${enlargedMedia.comment.id}#${enlargedMedia.index}` : '', value: enlargedMedia,
        restore: (media) => setEnlargedMedia(media ?? null),
    });
    useBackState('replyMenu', {
        kind: 'overlay', transient: true, key: isOpen && menuComment ? menuComment.id : '', value: menuComment,
        restore: (c) => setMenuComment(c ?? null),
    });
    useBackOverlay('commentEmoji', isOpen && isEmojiDrawerOpen, setIsEmojiDrawerOpen);
    useBackOverlay('commentGif', isOpen && isGifOpen, setIsGifOpen);

    const scrollPositionsRef = useRef<Record<string, number>>({});
    const lastIsMaximizedRef = useRef(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const rootScrollRef = useRef<HTMLDivElement>(null);
    const stackScrollRefs = useRef<Record<string, HTMLDivElement | null>>({});

    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const startYRef = useRef(0);

    const applyRoot = (root?: ThreadRootInfo) => {
        setRootInfo(root);
        setHiddenForEveryone(new Set(root?.hiddenReplies ?? []));
        setThreadMutedState(!!root?.threadMuted);
    };

    const wasOpenRef = useRef(false);
    useEffect(() => () => { wasOpenRef.current = isOpen; });
    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            setDragOffset(0);

            const postUri = post?.uri ?? '';
            const focus = commentFocus;
            if (lastPostUriRef.current !== postUri || focus) {
                if (focus) setCommentFocus(null);
                setFocusedId(focus?.[focus.length - 1] ?? null);
                setBaseDepth(0);
                setNavigationStack([]);
                setIsMaximized(false);
                lastIsMaximizedRef.current = false;
                scrollPositionsRef.current = {};
                setHiddenCommentIds(new Set());
                setRootInfo(undefined);
                setHiddenForEveryone(new Set());
                setShownHiddenLevels(new Set());
                setThreadMutedState(false);
                setMutedDids(new Set());
                setBlockedDids(new Set());
                setLikes({});
                setBookmarks({});
                setMenuComment(null);
                lastPostUriRef.current = postUri;

                if (post) {
                    setIsLoadingComments(true);
                    setRootComments([]);
                    setParentChain([]);
                    setShowParentChain(true);
                    threadPostRef.current = { uri: post.uri, cid: post.cid };
                    openingLevelsRef.current = null;
                    const load = async () => {
                        const real = !!post.uri;
                        const sort = threadSortRef.current;
                        // A reply (e.g. saved, or opened from a profile): its whole thread from the first
                        // post, opened down to it and its own replies; back goes up one level at a time.
                        const rootRef = (post.raw?.record as RawPostRecord | undefined)?.reply?.root;
                        let path = focus ?? null;
                        let openLast = false;
                        if (real && !path && rootRef?.uri && rootRef.uri !== post.uri) {
                            try {
                                const context = await getReplyContext(post.uri);
                                if (context && context.root.uri !== post.uri) {
                                    threadPostRef.current = { uri: context.root.uri, cid: context.root.cid };
                                    path = context.path;
                                    openLast = true;
                                    setFocusedId(post.uri);
                                }
                            } catch { /* opens on the post itself */ }
                        }
                        if (real && path?.length) {
                            const res = await getPostCommentsAt(threadPostRef.current!.uri, path, sort, openLast);
                            setRootComments(res.comments);
                            setParentChain(res.parentChain);
                            applyRoot(res.root);
                            setJumpLevels(true);
                            setBaseDepth(res.stack.length);
                            setNavigationStack(res.stack);
                            // A notification opens its thread once; a reply's own comments, every time.
                            if (!focus) openingLevelsRef.current = { stack: res.stack, focus: post.uri };
                        } else if (real) {
                            const res = await getPostComments(post.uri, sort);
                            setRootComments(res.comments);
                            setParentChain(res.parentChain);
                            applyRoot(res.root);
                        } else {
                            setRootComments([]);
                        }
                        setIsLoadingComments(false);
                    };
                    load();
                }
            } else {
                setIsMaximized(lastIsMaximizedRef.current);
                const opening = openingLevelsRef.current;
                if (!wasOpenRef.current && opening) {
                    setJumpLevels(true);
                    setBaseDepth(opening.stack.length);
                    setNavigationStack(opening.stack);
                    setFocusedId(opening.focus);
                    scrollPositionsRef.current = {};
                }
                // Opened again on the same post: read its replies again (new ones, ones the first load
                // missed), keeping the open levels.
                const thread = threadPostRef.current;
                if (!wasOpenRef.current && thread) {
                    getPostComments(thread.uri, threadSortRef.current).then((res) => {
                        if (lastPostUriRef.current !== postUri || !res.comments.length) return;
                        setRootComments(res.comments);
                        const find = (list: Comment[], uri?: string): Comment | undefined => {
                            for (const c of list) {
                                if (c.uri === uri) return c;
                                const inner = c.replies && find(c.replies, uri);
                                if (inner) return inner;
                            }
                        };
                        setNavigationStack(prev => prev.map(level => {
                            const fresh = find(res.comments, level.uri);
                            return fresh && fresh.replies?.length ? fresh : level;
                        }));
                    }).catch(() => {});
                }
            }

        } else {
            setIsAnimating(false);
            lastIsMaximizedRef.current = isMaximized;
            if (rootScrollRef.current) {
                scrollPositionsRef.current['root'] = rootScrollRef.current.scrollTop;
            }
            Object.entries(stackScrollRefs.current).forEach(([id, el]) => {
                if (el) scrollPositionsRef.current[id] = el.scrollTop;
            });

            // Unmount after the closing animation
            timeout = setTimeout(() => {
                setIsRendered(false);
                setReplyingTo(null);
                setFocusedId(null);
                setNewComment('');
                setEnlargedMedia(null);
                setMenuComment(null);
                setAttachments((list) => { list.forEach((a) => URL.revokeObjectURL(a.preview)); return []; });
                setAltEditing(null);
                setIsGifOpen(false);
                setGif(null);
                setGifAltEditing(false);
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen, post, commentFocus]);
    // Opened straight on its levels: the slide's transition comes back once they're on screen.
    useEffect(() => {
        if (!jumpLevels) return;
        const frame = requestAnimationFrame(() => requestAnimationFrame(() => setJumpLevels(false)));
        return () => cancelAnimationFrame(frame);
    }, [jumpLevels]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    const keyboard = useKeyboardInset(isOpen) > 0;

    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.style.height = 'auto';
            inputRef.current.style.height = `${inputRef.current.scrollHeight}px`;
        }
    }, [newComment]);

    // 'header': dragged from the header (can also maximize). 'content': the
    // comments were at their top and the finger kept going down. 'pending': a
    // touch on the comments that may still turn into a drag.
    const dragModeRef = useRef<null | 'pending' | 'header' | 'content'>(null);
    const sizesRef = useRef({ small: 0, max: 0 });
    const contentTouchRef = useRef({ x: 0, y: 0, lastY: 0, decided: false, scrollers: [] as HTMLElement[] });

    const beginDrag = (mode: 'header' | 'content', y: number) => {
        dragModeRef.current = mode;
        startYRef.current = y;
        setIsDragging(true);
        if (drawerRef.current) drawerRef.current.style.transition = 'none';
        // The two heights in pixels, so a drag can stretch the sheet between them.
        const box = drawerRef.current?.parentElement?.clientHeight ?? window.innerHeight;
        sizesRef.current = { small: Math.min(window.innerHeight * SMALL_FRACTION, maxHeightPx(box)), max: maxHeightPx(box) };
    };

    const handleTouchStart = (e: React.TouchEvent) => {
        dragModeRef.current = null;
        if (enlargedMedia || menuComment || e.touches.length > 1 || !drawerRef.current) return;
        const target = e.target as HTMLElement;
        if (target.closest('.no-drag, input, textarea')) return;
        const { clientX, clientY } = e.touches[0];
        if (target.closest('.drawer-header')) { beginDrag('header', clientY); return; }
        dragModeRef.current = 'pending';
        contentTouchRef.current = { x: clientX, y: clientY, lastY: clientY, decided: false, scrollers: scrollersBetween(target, drawerRef.current) };
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        const { clientX, clientY: currentY } = e.touches[0];
        if (dragModeRef.current === 'pending') {
            const t = contentTouchRef.current;
            if (!t.decided) {
                const dx = Math.abs(clientX - t.x), dy = Math.abs(currentY - t.y);
                if (Math.max(dx, dy) < 6) return;
                if (dx > dy) { dragModeRef.current = null; return; }
                t.decided = true;
            }
            const goingDown = currentY > t.lastY;
            t.lastY = currentY;
            if (goingDown && t.scrollers.every(el => el.scrollTop <= 0)) beginDrag('content', currentY);
            return;
        }
        if (!isDragging || !dragModeRef.current) return;
        const deltaY = currentY - startYRef.current;

        if (deltaY > 0) setDragOffset(deltaY);
        else if (dragModeRef.current === 'content') setDragOffset(0);
        else if (!isMaximized && deltaY < 0) setDragOffset(deltaY);
    };

    // React's touch listeners can't stop the comments scrolling under a drag.
    useEffect(() => {
        const el = drawerRef.current;
        if (!isRendered || !el) return;
        const onMove = (e: TouchEvent) => {
            if ((dragModeRef.current === 'header' || dragModeRef.current === 'content') && e.cancelable) e.preventDefault();
        };
        el.addEventListener('touchmove', onMove, { passive: false });
        return () => el.removeEventListener('touchmove', onMove);
    }, [isRendered]);

    const handleTouchEnd = () => {
        const wasDragging = dragModeRef.current === 'header' || dragModeRef.current === 'content';
        dragModeRef.current = null;
        if (!isDragging || !wasDragging) return;
        setIsDragging(false);
        if (drawerRef.current) {
            drawerRef.current.style.transition = 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1), height 0.4s cubic-bezier(0.32, 0.72, 0, 1)';
        }

        const range = sizesRef.current.max - sizesRef.current.small;
        if (isMaximized) {
            if (dragOffset > range + 150) onClose();
            else if (dragOffset > 100) setIsMaximized(false);
        } else {
            if (dragOffset > 150) {
                onClose();
            }
            else if (dragOffset < -60) {
                setIsMaximized(true);
            }
        }

        setDragOffset(0);
    };

    const showToast = (text: string) => {
        notify(text);
    };

    const handlePickFiles = async (files: FileList | File[] | null) => {
        if (!files?.length) return;
        const picked = Array.from(files);
        setGif(null);
        setGifAltEditing(false);
        const video = picked.find((f) => f.type.startsWith('video/'));
        if (video) {
            // One video, on its own (Bluesky's rule).
            attachments.forEach((a) => URL.revokeObjectURL(a.preview));
            const preview = URL.createObjectURL(video);
            const size = await videoSize(preview);
            setAttachments([{ file: video, preview, alt: '', kind: 'video', size }]);
            if (picked.length > 1) showToast('A reply can have one video, or up to 4 photos');
            return;
        }
        const images = picked.filter((f) => f.type.startsWith('image/'));
        const keep = attachments.filter((a) => a.kind === 'image');
        const room = 4 - keep.length;
        if (images.length > room) showToast('Up to 4 photos in a reply');
        const added = images.slice(0, Math.max(0, room)).map((file) => ({ file, preview: URL.createObjectURL(file), alt: '', kind: 'image' as const }));
        if (keep.length !== attachments.length) attachments.forEach((a) => { if (a.kind === 'video') URL.revokeObjectURL(a.preview); });
        setAttachments([...keep, ...added]);
    };
    const removeAttachment = (index: number) => {
        setAttachments((list) => { URL.revokeObjectURL(list[index].preview); return list.filter((_, i) => i !== index); });
        setAltEditing(null);
    };

    const handlePostComment = async () => {
        if ((!newComment.trim() && attachments.length === 0 && !gif) || !post || isSending) return;
        const draftText = newComment;
        const draftFiles = attachments;
        const draftGif = gif;
        const gifLinkCard = draftGif ? gifExternal(draftGif.gif, draftGif.alt.trim()) : undefined;
        const target = replyingTo;
        const tempId = `local-${Date.now()}`;
        const comment: Comment = {
            id: tempId, author: currentUser || signedInUser(), text: draftText, createdAt: 'now', createdIso: new Date().toISOString(), likesCount: 0, isLiked: false,
            media: draftFiles.length ? draftFiles.map((a) => ({ kind: a.kind, thumb: a.kind === 'video' ? '' : a.preview, url: a.preview, alt: a.alt || undefined, aspectRatio: a.size ? a.size.width / a.size.height : undefined })) : undefined,
            external: gifLinkCard ? { uri: gifLinkCard.uri, title: gifLinkCard.title || gifLinkCard.uri, description: gifLinkCard.description || undefined, thumb: gifLinkCard.thumbUrl } : undefined,
        };
        const insert = (c: Comment) => {
            if (target) {
                setRootComments(prev => {
                    const updateReplies = (list: Comment[]): Comment[] => list.map(x => {
                        if (x.id === target.id) return { ...x, replies: [c, ...(x.replies || [])] };
                        if (x.replies) return { ...x, replies: updateReplies(x.replies) };
                        return x;
                    });
                    return updateReplies(prev);
                });
                // The level on screen holds its own copy of the reply it is about.
                setNavigationStack(prev => prev.map(x => x.id === target.id ? { ...x, replies: [c, ...(x.replies || [])] } : x));
            } else { setRootComments(prev => [c, ...prev]); }
        };
        const replace = (id: string, next: Comment | null) => {
            const walk = (list: Comment[]): Comment[] => list.flatMap(x => x.id === id ? (next ? [next] : []) : [{ ...x, replies: x.replies ? walk(x.replies) : x.replies }]);
            setRootComments(prev => walk(prev));
            setNavigationStack(prev => prev.map(x => ({ ...x, replies: x.replies ? walk(x.replies) : x.replies })));
        };
        insert(comment);
        setNewComment('');
        setAttachments([]);
        setAltEditing(null);
        setGif(null);
        setGifAltEditing(false);
        setReplyingTo(null);
        if (!post.uri) return;
        setIsSending(true);
        try {
            // No reply chosen: an answer to the post whose replies are the first level.
            const parentUri = target?.uri || threadPostRef.current?.uri || post.uri;
            const parentCid = target?.cid || threadPostRef.current?.cid || post.cid;
            // The conversation's first post: this post's own root when it is itself a reply.
            const threadRoot = (post.raw?.record as AppBskyFeedPost.Record | undefined)?.reply?.root ?? { uri: post.uri, cid: post.cid };
            const { createPost } = await import('../../services/atp');
            const video = draftFiles.find((a) => a.kind === 'video');
            const created = await createPost(
                draftText, undefined,
                { root: { uri: threadRoot.uri, cid: threadRoot.cid }, parent: { uri: parentUri, cid: parentCid } },
                undefined,
                video ? undefined : draftFiles.map((a) => a.file),
                video ? { video: { file: video.file, alt: video.alt || undefined, aspectRatio: video.size } } : { alts: draftFiles.map((a) => a.alt) },
                gifLinkCard ? { external: gifLinkCard } : undefined,
            );
            if (created) replace(tempId, { ...comment, id: created.uri, uri: created.uri, cid: created.cid });
        } catch (e) {
            console.error("Failed to post comment", e);
            replace(tempId, null);
            setNewComment(draftText);
            setAttachments(draftFiles);
            setGif(draftGif);
            const err = e as ErrorLike;
            showToast(err?.message && /video/i.test(err.message) ? err.message : "Couldn't send the reply");
        } finally {
            setIsSending(false);
        }
    };

    const askToComment = (to?: User) => askToSignIn('comment', { post, name: to && (to.displayName || `@${to.handle.replace('@', '')}`) });
    const likeOf = useCallback((c: Comment): LikeState => likes[c.id] ?? { liked: !!c.isLiked, count: c.likesCount || 0, likeUri: c.likeUri }, [likes]);
    const handleToggleLike = useCallback(async (c: Comment, onlyLike = false) => {
        if (!c.uri || !c.cid || !requireAccount('like', { post })) return;
        const was = likeOf(c);
        if (onlyLike && was.liked) return;
        setLikes(prev => ({ ...prev, [c.id]: { ...was, liked: !was.liked, count: Math.max(0, was.count + (was.liked ? -1 : 1)) } }));
        try {
            if (was.liked && was.likeUri) {
                await unlikeMutation.mutateAsync({ postUri: c.uri, likeUri: was.likeUri });
                setLikes(prev => ({ ...prev, [c.id]: { ...prev[c.id], likeUri: undefined } }));
            } else if (!was.liked) {
                const res = await likeMutation.mutateAsync({ uri: c.uri, cid: c.cid });
                if (res?.uri) setLikes(prev => ({ ...prev, [c.id]: { ...prev[c.id], likeUri: res.uri } }));
            }
        } catch {
            setLikes(prev => ({ ...prev, [c.id]: was }));
        }
    }, [likeOf, likeMutation, unlikeMutation]);

    const handleOpenMenu = useCallback((c: Comment) => setMenuComment(c), []);
    const handleOpenMedia = useCallback((c: Comment, index: number) => setEnlargedMedia({ comment: c, index }), []);

    const handleReplyChange = useCallback((change: ReplyChange, c: Comment) => {
        if (change === 'hiddenForMe' || change === 'deleted' || change === 'reported') setHiddenCommentIds(prev => new Set(prev).add(c.id));
        else if (change === 'hiddenForEveryone') setHiddenForEveryone(prev => new Set(prev).add(c.uri!));
        else if (change === 'shownForEveryone') setHiddenForEveryone(prev => { const n = new Set(prev); n.delete(c.uri!); return n; });
        else if (change === 'muted') setMutedDids(prev => new Set(prev).add(c.author.id));
        else if (change === 'blocked') setBlockedDids(prev => new Set(prev).add(c.author.id));
    }, []);

    const { openHandle: handleInTextHandleClick } = useAppActions();

    const handleViewThread = (c: Comment) => {
        if (navigationStack.length === 0) {
            if (rootScrollRef.current) scrollPositionsRef.current['root'] = rootScrollRef.current.scrollTop;
        } else {
            const last = navigationStack[navigationStack.length - 1];
            const el = stackScrollRefs.current[last.id];
            if (el) scrollPositionsRef.current[last.id] = el.scrollTop;
        }
        setNavigationStack(prev => [...prev, c]);
        // Six levels down the first load has no replies: read them now.
        if (hasUnloadedReplies(c) && c.uri) {
            const settle = (replies: Comment[]) => {
                // Its count follows what Bluesky gave (deleted or blocked replies aren't shown): no endless loading.
                const loaded = (x: Comment): Comment => ({ ...x, replies, raw: { ...(x.raw as AppBskyFeedDefs.PostView), replyCount: replies.length } });
                const walk = (list: Comment[]): Comment[] => list.map(x => x.id === c.id ? loaded(x) : (x.replies ? { ...x, replies: walk(x.replies) } : x));
                setRootComments(prev => walk(prev));
                setNavigationStack(prev => prev.map(x => x.id === c.id ? loaded(x) : { ...x, replies: x.replies ? walk(x.replies) : x.replies }));
            };
            getReplyReplies(c.uri, threadSortRef.current, rootInfo?.authorDid).then(settle)
                .catch(() => { settle([]); showToast("Couldn't load the replies"); });
        }
    };

    const handlePopThread = () => {
        const last = navigationStack[navigationStack.length - 1];
        if (last) {
            const el = stackScrollRefs.current[last.id];
            if (el) scrollPositionsRef.current[last.id] = el.scrollTop;
        }
        setNavigationStack(prev => prev.slice(0, -1));
        setBaseDepth(d => Math.min(d, navigationStack.length - 1));
    };


    useEffect(() => {
        const last = navigationStack[navigationStack.length - 1];
        const id = last ? last.id : 'root';
        const el = (last ? stackScrollRefs.current[last.id] : rootScrollRef.current);
        if (!el) return;
        const saved = scrollPositionsRef.current[id];
        el.scrollTop = saved || 0;
        // First time on the level of a notification's reply: centre it (not
        // scrollIntoView, which would also scroll the sideways stack).
        if (saved !== undefined) return;
        // Centred again a moment later while nobody has scrolled: new rows' sizes can still change
        // right after they're drawn (styles and pictures arriving), which would move it off screen.
        let placed: number | null = null;
        const centre = () => {
            const focused = el.querySelector<HTMLElement>(':scope [data-focused]');
            if (!focused || (placed !== null && Math.abs(el.scrollTop - placed) > 2)) return;
            const box = el.getBoundingClientRect();
            const item = focused.getBoundingClientRect();
            el.scrollTop += item.top - box.top - (el.clientHeight - item.height) / 2;
            placed = el.scrollTop;
        };
        centre();
        const timers = [150, 400, 900].map((ms) => setTimeout(centre, ms));
        return () => timers.forEach(clearTimeout);
    }, [navigationStack, isLoadingComments]);

    if (!isRendered) return null;

    // Use consistent height to prevent jumpiness, relying on transform for slide
    // Owner 2026-12-13: stretching or shrinking the sheet by hand changes its height from the
    // top; the reply bar stays at the bottom. Only a drag past the small height moves it down.
    const { small, max } = sizesRef.current;
    // The keyboard up (owner 2026-12-20): the app shrinks to the visible part (useKeyboardFrame in App.tsx) and the
    // drawer fills it, its reply bar right on the keys; only the comments scroll.
    let targetHeight = isMaximized || keyboard ? MAX_HEIGHT : SMALL_HEIGHT;
    let slide = dragOffset;
    if (isDragging && dragOffset < 0 && !isMaximized) {
        targetHeight = `${Math.min(small - dragOffset, max)}px`;
        slide = 0;
    } else if (isDragging && dragOffset > 0 && isMaximized) {
        targetHeight = `${Math.max(max - dragOffset, small)}px`;
        slide = Math.max(0, dragOffset - (max - small));
    }
    // A big screen: a panel at the right, beside the post (docs/specs/desktop.md); what is inside is the same.
    const currentTransform = desktop ? `translateX(${isAnimating ? '0px' : 'calc(100% + 24px)'})` : `translate3d(0, ${isAnimating ? 0 : 100}%, 0) translateY(${slide}px)`;
    const stackDepth = navigationStack.length;

    // Left out: hidden for me (here or in Settings), deleted, reported, blocked accounts, Bluesky's "hide".
    const moderationOf = (c: Comment): ReplyModeration => {
        const m = moderateReply(c.raw, moderationOpts);
        if (!m.fold && mutedDids.has(c.author.id)) return { ...m, fold: 'Reply from an account you muted' };
        return m;
    };
    const isLeftOut = (c: Comment) => hiddenCommentIds.has(c.id) || (!!c.uri && hiddenPostUris.has(c.uri)) || blockedDids.has(c.author.id) || moderationOf(c).remove;
    const visible = (list: Comment[]) => list.filter(c => !isLeftOut(c));
    const filteredRootComments = visible(rootComments);
    const rootAuthorDid = rootInfo?.authorDid ?? post?.author.id;

    const renderItem = (c: Comment, extra: Partial<CommentItemProps> = {}) => (
        <CommentItem
            key={c.id}
            comment={bookmarks[c.id] === undefined ? c : { ...c, isBookmarked: bookmarks[c.id] }}
            isFocused={c.id === focusedId}
            onReply={isSignedOut() ? (c) => askToComment(c.author) : setReplyingTo}
            onViewThread={handleViewThread}
            onHandleClick={handleInTextHandleClick}
            onUserClick={onUserClick}
            onTagClick={onTagClick}
            onOpenMenu={handleOpenMenu}
            onOpenMedia={handleOpenMedia}
            onOpenPost={onOpenPost}
            like={likeOf(c)}
            onToggleLike={handleToggleLike}
            isAuthor={!!rootAuthorDid && c.author.id === rootAuthorDid}
            moderation={moderationOf(c)}
            {...extra}
        />
    );

    /** One level: its replies, then the ones the post's author hid for everyone, folded. */
    const renderLevel = (levelId: string, list: Comment[], extra: (c: Comment, i: number, all: Comment[]) => Partial<CommentItemProps>) => {
        const shown = list.filter(c => !c.uri || !hiddenForEveryone.has(c.uri));
        const hidden = list.filter(c => c.uri && hiddenForEveryone.has(c.uri));
        const open = shownHiddenLevels.has(levelId);
        return (
            <>
                {shown.map((c, i) => renderItem(c, extra(c, i, shown)))}
                {hidden.length > 0 && (
                    <button
                        data-hidden-replies
                        onClick={() => setShownHiddenLevels(prev => { const n = new Set(prev); open ? n.delete(levelId) : n.add(levelId); return n; })}
                        className="w-full mt-1 mb-1 flex items-center gap-2 text-zinc-600 py-2"
                    >
                        <div className="flex-1 h-px bg-zinc-800" />
                        <span className="text-[9px] font-black uppercase tracking-[0.18em] flex items-center gap-1.5 whitespace-nowrap">
                            <Icons.EyeOff size={10} />{hidden.length} {hidden.length === 1 ? 'reply' : 'replies'} hidden by the author
                        </span>
                        <Icons.ChevronDown size={10} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                        <div className="flex-1 h-px bg-zinc-800" />
                    </button>
                )}
                {open && <div className="opacity-70">{hidden.map((c, i) => renderItem(c, extra(c, i, hidden)))}</div>}
            </>
        );
    };

    return (
        <div data-comments-panel={desktop || undefined} className={`absolute inset-0 flex pointer-events-none overflow-hidden ${desktop ? 'z-[69] justify-end p-3' : 'z-[250] items-end justify-center'}`}>
            {!desktop && <div
                className={`absolute inset-0 bg-black/60 transition-opacity duration-300 pointer-events-auto ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />}

            <div
                ref={drawerRef}
                data-side-panel={desktop ? 'comments' : undefined}
                className={`${desktop ? 'desk-glass rounded-[28px] border ' : 'w-full md:max-w-md bg-[#0a0a0a]/70 backdrop-blur-2xl rounded-t-[35px] border-t shadow-[0_-10px_40px_rgba(0,0,0,0.6)]'} pointer-events-auto border-white/10 flex flex-col ${desktop ? 'desk-panel' : 'transition-all duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)]'} overflow-hidden`}
                style={{ transform: currentTransform, height: desktop ? '100%' : targetHeight, contain: 'strict' }}
                onTouchStart={desktop ? undefined : handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={() => { dragModeRef.current = null; setIsDragging(false); setDragOffset(0); }}
            >
                <DropArea onFiles={handlePickFiles} />
                <div className="drawer-header flex-shrink-0 flex flex-col pt-3 pb-1 desk:pb-3 border-b border-white/5 cursor-grab active:cursor-grabbing desk:cursor-auto z-20">
                    <SheetGrip from={12} space={16} className="desk:hidden" />
                    <div className="px-5 w-full flex items-center justify-between h-8">
                        <div className="flex items-center gap-3">
                            {stackDepth > 0 && (
                                <button onClick={handlePopThread} aria-label="Up one level" className="p-1 -ml-1 text-zinc-400 hover:text-white transition-colors no-drag">
                                    <Icons.ChevronLeft size={20} />
                                </button>
                            )}
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black text-white/50 uppercase tracking-[0.2em] pointer-events-none">
                                    {stackDepth > 0 ? 'Replies' : 'Comments'}
                                </span>

                                {stackDepth > 0 && (
                                    <div className="flex items-center gap-1 bg-zinc-800 border border-white/5 px-2 py-0.5 rounded-full no-drag">
                                        <Icons.Layers size={8} className="text-zinc-500" strokeWidth={3} />
                                        <div className="flex items-center gap-[1px] px-0.5">
                                            {Array.from({ length: stackDepth }).map((_, i) => (
                                                <div key={i} className="w-[1.5px] h-[7px] bg-blue-500 rounded-full" />
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {stackDepth === 0 && <span className="ml-0 bg-white/5 px-1.5 py-0.5 rounded text-white/20 tabular-nums text-[9px] font-bold">[{filteredRootComments.length}]</span>}
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button onClick={() => setIsMaximized(!isMaximized)} className="desk:hidden w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400 hover:text-white transition-colors no-drag">
                                {isMaximized ? <Icons.ChevronDown size={18} /> : <Icons.ChevronUp size={18} />}
                            </button>
                            <button onClick={onClose} aria-label="Close comments" className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400 hover:text-white transition-colors no-drag">
                                <Icons.X size={15} strokeWidth={3} />
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex-1 relative overflow-hidden bg-transparent">
                    <div
                        className={`absolute inset-0 flex ${jumpLevels ? '' : 'transition-transform duration-300 ease-out'}`}
                        style={{ transform: `translateX(-${stackDepth * 100}%)` }}
                    >
                        <div className="w-full flex-shrink-0 h-full flex flex-col">
                            <div
                                ref={rootScrollRef}
                                onScroll={(e) => { scrollPositionsRef.current['root'] = e.currentTarget.scrollTop; }}
                                className="flex-1 overflow-y-auto no-scrollbar px-4 scroll-container relative"
                                style={{ WebkitOverflowScrolling: 'touch' }}
                            >
                                {isLoadingComments ? (
                                    <div className="flex flex-col items-center justify-center h-40 gap-3 opacity-20">
                                        <Icons.Loader2 className="animate-spin" size={18} />
                                        <span className="text-[9px] font-black uppercase tracking-[0.2em]">Syncing Feed</span>
                                    </div>
                                ) : (
                                    <div className="pb-32 pt-1">
                                        {/* Parent chain context (thread ancestors) */}
                                        {parentChain.length > 0 && (
                                            <div className="mb-3">
                                                <button
                                                    onClick={() => setShowParentChain(!showParentChain)}
                                                    className="w-full flex items-center gap-2 px-1 py-2 text-zinc-600 hover:text-zinc-400 transition-colors group"
                                                >
                                                    <div className="flex-1 h-[1px] bg-zinc-800/60 group-hover:bg-zinc-700 transition-colors" />
                                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                                        <Icons.GitBranch size={10} className="opacity-60" />
                                                        <span className="text-[9px] font-black uppercase tracking-[0.2em]">
                                                            {showParentChain ? 'Thread context' : `${parentChain.length} parent post${parentChain.length > 1 ? 's' : ''}`}
                                                        </span>
                                                        <Icons.ChevronDown size={10} className={`opacity-60 transition-transform duration-300 ${showParentChain ? 'rotate-180' : ''}`} />
                                                    </div>
                                                    <div className="flex-1 h-[1px] bg-zinc-800/60 group-hover:bg-zinc-700 transition-colors" />
                                                </button>

                                                {showParentChain && (
                                                    <div className="px-1 pb-2 border-b border-zinc-800/60 mb-2">
                                                        {parentChain.map((ancestor, idx) => renderItem(ancestor, {
                                                            isParent: idx < parentChain.length - 1,
                                                            isLast: idx === parentChain.length - 1,
                                                            showLine: idx < parentChain.length - 1,
                                                            isFocused: false,
                                                        }))}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {filteredRootComments.length > 0 ? (
                                            renderLevel('root', filteredRootComments, () => ({ showLine: false }))
                                        ) : (
                                            <div className="flex flex-col items-center justify-center h-60 text-zinc-800">
                                                <Icons.MessageCircle size={32} className="mb-3 opacity-10" />
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em]">No Protocol Activity</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {navigationStack.map((parent) => {
                            const filteredReplies = visible(parent.replies || []);
                            return (
                                <div key={parent.id} className="w-full flex-shrink-0 h-full flex flex-col border-l border-white/5">
                                    <div className="flex-shrink-0 z-30 bg-zinc-900/90 px-4 border-b border-white/5 py-2 relative overflow-hidden">
                                        {renderItem(parent, { isParent: true, showLine: true, isFocused: false })}
                                    </div>
                                    <div
                                        ref={(el) => { stackScrollRefs.current[parent.id] = el; }}
                                        onScroll={(e) => { scrollPositionsRef.current[parent.id] = e.currentTarget.scrollTop; }}
                                        className="flex-1 overflow-y-auto no-scrollbar px-4 scroll-container relative"
                                        style={{ WebkitOverflowScrolling: 'touch' }}
                                    >
                                        <div className="pb-32 pt-2">
                                            {renderLevel(parent.id, filteredReplies, (_c, i, all) => ({ isLast: i === all.length - 1, showLine: true }))}
                                            {hasUnloadedReplies(parent) && (
                                                <div data-replies-loading className="flex justify-center py-6 opacity-30"><Icons.Loader2 className="animate-spin" size={16} /></div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {isSignedOut() ? (
                <div data-reply-bar className={`px-2.5 py-2 bg-black/20 border-t border-white/5 ${keyboard || desktop ? 'pb-2' : 'pb-[max(32px,calc(10px+var(--sab)))]'} flex-shrink-0 z-50`}>
                    <button type="button" data-sign-in-to-reply onClick={() => askToComment(post?.author)} className="w-full h-[46px] pl-4 pr-[5px] flex items-center gap-3 rounded-full bg-white/[0.06] border border-white/10 text-left active:scale-[0.99] transition-transform">
                        <span className="flex-1 min-w-0 truncate text-[13.5px] text-zinc-400">Sign in to join the discussion</span>
                        <span className="h-9 px-4 flex items-center rounded-full bg-white text-black text-[13px] font-extrabold shrink-0">Sign in</span>
                    </button>
                </div>
                ) : (
                <div data-reply-bar className={`px-2.5 py-2 bg-black/20 border-t border-white/5 ${keyboard || desktop ? 'pb-2' : 'pb-[max(32px,calc(10px+var(--sab)))]'} flex-shrink-0 z-50`}>
                    {replyingTo && (
                        <div className="mb-2 px-3 py-1.5 bg-blue-600/20 rounded-xl flex items-center justify-between animate-slide-up">
                            <div className="flex items-center gap-2">
                                <Icons.Reply size={12} className="text-blue-400" />
                                <span className="text-[11px] font-bold text-blue-400">Replying to @{replyingTo.author.handle.split('.')[0]}</span>
                            </div>
                            <button onClick={() => setReplyingTo(null)} className="text-blue-400/60 hover:text-blue-400 p-1">
                                <Icons.X size={14} strokeWidth={3} />
                            </button>
                        </div>
                    )}

                    {gif && (
                        <div data-reply-gif className="mb-2 px-1">
                            <div className="flex items-center gap-2">
                                <div className="relative h-12 rounded-lg bg-zinc-900 flex-shrink-0" style={{ aspectRatio: `${gif.gif.width} / ${gif.gif.height}`, maxWidth: 96 }}>
                                    <img src={gif.gif.preview} alt={gif.alt} className="w-full h-full rounded-lg object-cover" />
                                    <button onClick={() => { setGif(null); setGifAltEditing(false); }} aria-label="Remove GIF" className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center text-white">
                                        <Icons.X size={10} strokeWidth={3} />
                                    </button>
                                    <button onClick={() => setGifAltEditing((v) => !v)} aria-label="Describe it (ALT)"
                                        className={`absolute bottom-0.5 left-0.5 text-[7.5px] font-black rounded px-1 py-[2px] ${gif.alt ? 'bg-white text-black' : 'bg-black/70 text-white'}`}>
                                        {gif.alt ? 'ALT' : '+ALT'}
                                    </button>
                                </div>
                                {!gifAltEditing && <span className="text-[10px] text-zinc-500 leading-tight">GIF · tap ALT to describe it</span>}
                            </div>
                            {gifAltEditing && (
                                <div className="mt-2 flex items-center gap-2">
                                    <input
                                        autoFocus
                                        aria-label="Description (ALT)"
                                        value={gif.alt}
                                        maxLength={2000}
                                        onChange={(e) => { const v = e.target.value; setGif((g) => g && { ...g, alt: v }); }}
                                        onKeyDown={(e) => { if (e.key === 'Enter') setGifAltEditing(false); }}
                                        placeholder="Describe this GIF"
                                        className="flex-1 min-w-0 bg-zinc-900 border border-white/10 rounded-xl px-3 h-9 text-[13px] text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500/40"
                                    />
                                    <button onClick={() => setGifAltEditing(false)} className="h-9 px-3 rounded-xl bg-white/10 text-[12px] font-bold">Done</button>
                                </div>
                            )}
                        </div>
                    )}

                    {attachments.length > 0 && (
                        <div data-reply-attachments className="mb-2 px-1">
                            <div className="flex items-center gap-2">
                                {attachments.map((a, i) => (
                                    <div key={a.preview} className="relative w-12 h-12 rounded-lg bg-zinc-900 flex-shrink-0">
                                        {a.kind === 'video'
                                            ? <video src={a.preview} muted playsInline className="w-full h-full rounded-lg object-cover" />
                                            : <img src={a.preview} alt={a.alt} className="w-full h-full rounded-lg object-cover" />}
                                        {a.kind === 'video' && <span className="absolute inset-0 flex items-center justify-center pointer-events-none"><Icons.Play size={12} className="fill-white text-white" /></span>}
                                        <button onClick={() => removeAttachment(i)} aria-label="Remove" className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center text-white">
                                            <Icons.X size={10} strokeWidth={3} />
                                        </button>
                                        <button onClick={() => setAltEditing(altEditing === i ? null : i)} aria-label="Describe it (ALT)"
                                            className={`absolute bottom-0.5 left-0.5 text-[7.5px] font-black rounded px-1 py-[2px] ${a.alt ? 'bg-white text-black' : 'bg-black/70 text-white'}`}>
                                            {a.alt ? 'ALT' : '+ALT'}
                                        </button>
                                    </div>
                                ))}
                                {altEditing === null && <span className="text-[10px] text-zinc-500 leading-tight">{attachments[0].kind === 'video' ? 'Video added' : `${attachments.length} photo${attachments.length > 1 ? 's' : ''}`} · tap ALT to describe {attachments.length > 1 ? 'them' : 'it'}</span>}
                            </div>
                            {altEditing !== null && attachments[altEditing] && (
                                <div className="mt-2 flex items-center gap-2">
                                    <input
                                        autoFocus
                                        aria-label="Description (ALT)"
                                        value={attachments[altEditing].alt}
                                        maxLength={2000}
                                        onChange={(e) => { const v = e.target.value; setAttachments(list => list.map((x, j) => j === altEditing ? { ...x, alt: v } : x)); }}
                                        onKeyDown={(e) => { if (e.key === 'Enter') setAltEditing(null); }}
                                        placeholder={attachments[altEditing].kind === 'video' ? 'Describe this video' : 'Describe this photo'}
                                        className="flex-1 min-w-0 bg-zinc-900 border border-white/10 rounded-xl px-3 h-9 text-[13px] text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500/40"
                                    />
                                    <button onClick={() => setAltEditing(null)} className="h-9 px-3 rounded-xl bg-white/10 text-[12px] font-bold">Done</button>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex items-center gap-2">
                        <input ref={fileInputRef} type="file" accept="image/*,video/*" multiple className="hidden" data-reply-file
                            onChange={(e) => { handlePickFiles(e.target.files); e.target.value = ''; }} />
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            aria-label="Add photos or a video"
                            className="p-2 pr-0 rounded-xl text-blue-400 hover:text-blue-300 transition-colors shrink-0"
                        >
                            {/* The composer's own picture button (owner 2026-12-17). */}
                            <Icons.ImagePlay size={22} />
                        </button>
                        <button
                            onClick={() => setIsGifOpen(true)}
                            aria-label="GIF"
                            data-reply-gif-button
                            className="h-9 px-1 rounded-xl flex items-center justify-center shrink-0 hover:bg-emerald-500/10 transition-colors"
                        >
                            <span className="text-[10px] font-black border-2 border-emerald-400 text-emerald-400 rounded-[5px] px-[3px] leading-[13px]">GIF</span>
                        </button>
                        <button
                            onClick={() => setIsEmojiDrawerOpen(true)}
                            className={`p-2 pl-1 rounded-xl transition-colors shrink-0 ${isEmojiDrawerOpen ? 'bg-yellow-500/20 text-yellow-300' : 'text-yellow-400 hover:bg-yellow-500/10'}`}
                        >
                            <Icons.Smile size={22} />
                        </button>

                        <div className="flex-1 min-w-0 bg-zinc-900 border border-white/10 rounded-[22px] px-4 py-2 flex items-center focus-within:border-blue-500/40 transition-all min-h-[42px]">
                            <label htmlFor="comment-input" className="sr-only">Add a comment</label>
                            <textarea
                                id="comment-input"
                                ref={inputRef}
                                rows={1}
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                placeholder="Join the discussion..."
                                className="flex-1 min-w-0 w-full bg-transparent text-[15px] text-zinc-100 focus:outline-none placeholder-zinc-700 resize-none max-h-80 leading-tight font-medium py-1"
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        handlePostComment();
                                    }
                                }}
                            />
                        </div>
                        <button
                            onClick={handlePostComment}
                            disabled={(!newComment.trim() && attachments.length === 0 && !gif) || isSending}
                            aria-label="Send reply"
                            className={`h-10 w-10 rounded-full flex items-center justify-center transition-all active:scale-90 flex-shrink-0 ${(newComment.trim() || attachments.length > 0 || gif) && !isSending ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20' : 'bg-white/5 text-zinc-800 border border-white/5 cursor-not-allowed'}`}
                        >
                            {isSending ? <Icons.Loader2 size={17} className="animate-spin" /> : <Icons.SendHorizontal size={17} strokeWidth={2.5} />}
                        </button>
                    </div>
                </div>
                )}
            </div>
            
            <EmojiDrawer 
                isOpen={isEmojiDrawerOpen} 
                onClose={() => setIsEmojiDrawerOpen(false)} 
                onSelectEmoji={(emoji: string) => setNewComment(prev => prev + emoji)} 
            />

            <SubDrawer isOutside id="replyGif" isOpen={isOpen && isGifOpen} onClose={() => setIsGifOpen(false)} label="Choose a GIF" height="78%">
                {isGifOpen && <GifPicker onPick={(g) => {
                    attachments.forEach((a) => URL.revokeObjectURL(a.preview));
                    setAttachments([]);
                    setAltEditing(null);
                    setGif({ gif: g, alt: g.title });
                    setIsGifOpen(false);
                }} />}
            </SubDrawer>

            {enlargedMedia && (() => {
                const c = enlargedMedia.comment;
                const media = c.media ?? (c.imageUrl ? [{ kind: c.videoUrl ? 'video' as const : 'image' as const, thumb: c.imageUrl, url: c.videoUrl || c.imageUrl }] : []);
                const like = likeOf(c);
                return (
                    <MediaViewer
                        media={media}
                        index={enlargedMedia.index}
                        onClose={() => setEnlargedMedia(null)}
                        likes={c.uri ? { count: like.count, liked: like.liked, onToggle: () => handleToggleLike(c) } : undefined}
                        onShare={c.raw ? () => { setShareTarget({ type: 'POST', data: mapPostToLocal(c.raw!) }); setShareDrawerOpen(true); } : undefined}
                    />
                );
            })()}

            <ReplyMenu
                comment={menuComment}
                root={rootInfo}
                isHiddenForEveryone={!!menuComment?.uri && hiddenForEveryone.has(menuComment.uri)}
                threadMuted={threadMuted}
                onThreadMuted={setThreadMutedState}
                onClose={() => setMenuComment(null)}
                onChange={handleReplyChange}
                onBookmarked={(c, saved) => setBookmarks(prev => ({ ...prev, [c.id]: saved }))}
            />
        </div>
    );
};

export default React.memo(CommentDrawer);
