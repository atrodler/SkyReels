
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useId } from 'react';
import { Post, User } from '../types';
import { Icons, linkifyText } from '../constants';
import { AUTO_SCROLL_STILL_MS } from '../utils/deviceSettings';
import { getProfile, prefetchProfile } from '../services/atp';
import { useLikeMutation, useUnlikeMutation, useRepostMutation, useDeleteRepostMutation, useSelfThreadQuery, usePostSocialQuery } from '../hooks/useQueries';
import type { PostSocial } from '../services/atp';
import UserHandle from './UserHandle';
import { useAppStore } from '../store/useAppStore';
import { DOUBLE_TAP_MS, FOCUS_HOLD_MS, FOCUS_LOCK_HOLD_MS, LONG_PRESS_MOVE_TOLERANCE_PX, SWIPE_SLOP_PX } from '../config';
import { PostActions } from './PostActions';
import { ImageGallery, ThreadDots, PhotoDots } from './ImageGallery';
import { useVideoPlayback } from '../hooks/useVideoPlayback';
import { hapticLight } from '../services/capacitor';
import { useBackOverlay } from '../hooks/useBackState';
import { recordView, HISTORY_SEEN_MS } from '../utils/viewHistory';
import { feedImageSrc } from '../utils/imageSize';
import TextPostCard from './TextPostCard';
import { QuoteCard, QuoteTargetCard, QuoteChip } from './QuoteCard';

// Only access localStorage on client-side
const FOCUS_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** How long a post stays on screen before its author's profile is read ahead (the History waits as long). */
const PROFILE_AHEAD_MS = 1500;
/** Pictures already loaded in this visit: a thread's next post shows its photo at once, with no fade from black. */
const loadedSrcs = new Set<string>();
/** The shape (width / height) each loaded photo really has, so a thread's neighbour post is drawn the same size
 *  as once it settles. */
const srcShapes = new Map<string, number>();
const rememberPhoto = (img: HTMLImageElement) => {
    const src = img.getAttribute('src');
    if (!src) return;
    loadedSrcs.add(src);
    if (img.naturalWidth && img.naturalHeight) srcShapes.set(src, img.naturalWidth / img.naturalHeight);
};

/** A thread's neighbour photo while the post slides (owner 2026-12-16): drawn like the photo it becomes — the same
 *  size and the same point of its slow pan, held still — so it carries on from there once it settles, like a
 *  carousel's photos. `panMs` is where its pan was left (0 = its start). */
const PeekPhoto: React.FC<{ src: string; shape?: number; panMs: number }> = ({ src, shape, panMs }) => {
    const [known, setKnown] = useState<number | undefined>(srcShapes.get(src) ?? shape);
    if (!known) return <img src={src} alt="" className="block w-full h-full object-cover" onLoad={(e) => { rememberPhoto(e.currentTarget); setKnown(srcShapes.get(src)); }} />;
    const width = `max(100cqw, calc(100cqh * ${known}))`;
    return (
        <div className="absolute pointer-events-none" style={{ left: '50%', top: '50%', width, aspectRatio: `${known}`, transform: 'translate(-50%, -50%)' }}>
            <img src={src} alt="" className="block w-full h-full object-cover photo-pan"
                style={{ ['--pan' as any]: `calc((${width} - 100cqw) / 2)`, animationPlayState: 'paused', animationDelay: `${-panMs}ms` }}
                onLoad={(e) => { rememberPhoto(e.currentTarget); const k = srcShapes.get(src); if (k && Math.abs(k - known) > 0.01) setKnown(k); }} />
        </div>
    );
};
/** How long a thread's post takes to slide into place after the finger lets go. */
const THREAD_SLIDE_MS = 300;
/** A text post's words end this far above the post's bottom (+ bottomOffset): the author line and its margins. */
const TEXT_POST_BOTTOM = 76;
/** …and this much higher for what goes between the author line and the words: the quoted post's card, a thin
 *  "gone" card or a chip, and the "@x reposted" line above the name (docs/specs/feed.md "Quotes"). */
const quoteRoom = (p: Post) => {
    const q = p.quotedPost;
    const own = !!p.text?.trim() || !!q?.imageUrl || !!q?.videoUrl;
    const card = q ? (own ? 58 + (q.quotedPost || q.replyToDid ? 14 : 0) : 36)
        : p.quoteTarget ? (p.quoteTarget.kind === 'gone' ? 36 : 72) : 0;
    const chip = p.repostedBy && p.threadRoot ? 36 : 0;
    const above = p.repostedBy && (q || p.quoteTarget) ? 18 : 0;
    return card + chip + above;
};
/** A quote that adds nothing (no words, no media) of a post with only words: those words are the post. */
const quotesWordsOnly = (p: Post) => !!p.quotedPost && !p.quoterHasOwnMedia && !p.text?.trim() && !p.quotedPost.imageUrl && !p.quotedPost.videoUrl;

const checkHasScrolled = () => {
    try {
        return typeof window !== 'undefined' ? localStorage.getItem('skyreels_has_scrolled') : null;
    } catch {
        return null;
    }
};



const firstName = (u: User) => (u.displayName || '').trim().split(/\s+/)[0] || u.handle.split('.')[0];
/** "A", "A and B", "A, B and 3 others you follow". */
const namesLine = (people: User[], count: number) => {
    const [a, b] = people;
    const others = count - (b ? 2 : 1);
    if (!b || count <= 1) return <><b className="font-bold">{firstName(a)}</b>{others > 0 ? ` and ${others} ${others === 1 ? 'other' : 'others'} you follow` : ''}</>;
    if (others <= 0) return <><b className="font-bold">{firstName(a)}</b> and <b className="font-bold">{firstName(b)}</b></>;
    return <><b className="font-bold">{firstName(a)}</b>, <b className="font-bold">{firstName(b)}</b> and {others} {others === 1 ? 'other' : 'others'} you follow</>;
};

/** Under a post: who of my follows liked it → who of my follows follow its author → the author's followers. A tap
 *  opens those people (or the Followers drawer). */
const SocialPill: React.FC<{ social: PostSocial; interactive: boolean; onOpen: () => void }> = ({ social, interactive, onOpen }) => {
    const faces = social.kind === 'followers' ? [] : social.people.slice(0, 3);
    return (
        <button
            type="button"
            data-social-pill={social.kind}
            onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className={`mt-2 inline-flex max-w-full items-center gap-1.5 h-[22px] ${faces.length ? 'pl-1' : 'pl-2'} pr-2.5 rounded-full bg-white/5 backdrop-blur-md border border-white/5 text-[10px] font-medium text-white active:scale-95 transition-transform ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
            {faces.length > 0 ? (
                <span className="flex -space-x-1.5 shrink-0">
                    {faces.map((u) => <img key={u.id} src={u.avatarUrl} alt="" className="w-4 h-4 rounded-full object-cover border border-black/60 bg-zinc-800" />)}
                </span>
            ) : <Icons.Users size={10} className="shrink-0" />}
            <span className="truncate">
                {social.kind !== 'followers' ? <>{social.kind === 'liked' ? 'Liked' : 'Followed'} by {namesLine(social.people, social.count)}</>
                    : <>{social.following ? 'You follow · ' : ''}<b className="font-bold">{social.count.toLocaleString('en-US')}</b> {social.count === 1 ? 'follower' : 'followers'}</>}
            </span>
        </button>
    );
};

interface FeedItemProps {
    post: Post;
    stories?: Post[];
    initialStoryIndex?: number;
    isActive: boolean;
    isNearActive?: boolean;
    onQuoteClick?: (post: Post) => void;
    isStory?: boolean;
    onNavigateStory?: (targetId: string, behavior?: ScrollBehavior) => void;
    onStoryComplete?: () => void;
    onStoryPrevUser?: () => void;
    hideOverlay?: boolean;
    onUserClick?: (user: User) => void;
    onTagClick?: (tag: string) => void;
    objectFit?: 'cover' | 'contain';
    bottomOffset?: number;
    /** A carousel's counter inside the header bar (viewers with room there), not under it. */
    galleryCounterInHeader?: boolean;
}

const FeedItem: React.FC<FeedItemProps> = ({
    post: initialPost,
    stories,
    initialStoryIndex = 0,
    isActive,
    isNearActive = false,
    onQuoteClick,
    isStory = false,
    onNavigateStory,
    onStoryComplete,
    onStoryPrevUser,
    hideOverlay = false,
    onUserClick,
    onTagClick,
    objectFit = 'cover',
    bottomOffset = 0,
    galleryCounterInHeader = false,
}) => {
    const {
        isPaused, setIsPaused, setIsUserPaused,
        isGlobalMuted, setIsGlobalMuted,
        isFocusLocked, setIsFocusLocked,
        setIsFullScreenHeld,
        setIsScrubbing: onScrubStateChange,
        setContextMenuOpen, setSelectedPost,
        settings,
        setShareTarget, setShareDrawerOpen, setCommentDrawerOpen,
        setViewingQuotedPost
    } = useAppStore();

    // Map the local props that are now store calls
    const onCommentClick = (post: Post) => {
        setSelectedPost(post);
        setCommentDrawerOpen(true);
        setIsPaused(true);
    };
    
    const onShareClick = (post: Post) => {
        setShareTarget({ type: 'POST', data: { ...post } });
        setShareDrawerOpen(true);
        setIsPaused(true);
    };
    const onTogglePause = () => {
        const next = !isPaused;
        setIsPaused(next);
        setIsUserPaused(next);
    };
    const onToggleMute = () => setIsGlobalMuted(!isGlobalMuted);
    const onSetFullScreen = setIsFullScreenHeld;
    const isMuted = isGlobalMuted;
    const onToggleFocusLock = setIsFocusLocked;
    const onContextMenuClick = (post: Post) => {
        setSelectedPost(post);
        setContextMenuOpen(true);
    };
    const isStoryMode = !!stories && stories.length > 0;
    const [currentStoryIndex, setCurrentStoryIndex] = useState(initialStoryIndex);
    const [storyProgress, setStoryProgress] = useState(0);
    const [videoProgress, setVideoProgress] = useState(0);
    const [isScrubbing, setIsScrubbing] = useState(false);
    const [scrubTooltipX, setScrubTooltipX] = useState(0);
    // A thread one person wrote as several posts (owner 2026-12-15): swiping sideways moves through its posts, like a
    // carousel — the text, the media, the counts and the comments are the shown post's. `threadIndex` null = the post
    // the feed gave (kept as it came: its repost line, its feed context).
    const { data: thread } = useSelfThreadQuery(isStoryMode ? null : initialPost, isActive && !isStoryMode);
    const [threadIndex, setThreadIndex] = useState<number | null>(null);
    useEffect(() => setThreadIndex(null), [initialPost.id]);
    const threadAt = thread ? (threadIndex ?? thread.index) : 0;
    const activePost = isStoryMode ? (stories ? stories[currentStoryIndex] : null)
        : thread && threadAt !== thread.index ? thread.posts[threadAt] : initialPost;

    const likeMutation = useLikeMutation();
    const unlikeMutation = useUnlikeMutation();
    const repostMutation = useRepostMutation();
    const deleteRepostMutation = useDeleteRepostMutation();

    const [liked, setLiked] = useState(activePost?.isLiked || false);
    const [likesCount, setLikesCount] = useState(activePost?.likesCount || 0);
    const [likeUri, setLikeUri] = useState(activePost?.likeUri);

    const [reposted, setReposted] = useState(activePost?.isReposted || false);
    const [repostsCount, setRepostsCount] = useState(activePost?.sharesCount || 0);
    const [repostUri, setRepostUri] = useState(activePost?.repostUri);

    const [showRepostConfirmation, setShowRepostConfirmation] = useState(false);
    const [isRepostModalVisible, setIsRepostModalVisible] = useState(false);
    // The same post can be mounted more than once (feed, profile, search).
    const repostBackId = `repost:${useId()}`;
    useBackOverlay(repostBackId, showRepostConfirmation, setShowRepostConfirmation, { transient: true });
    const [shouldRenderRepostModal, setShouldRenderRepostModal] = useState(false);

    const [showHeartAnimation, setShowHeartAnimation] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const [imageLoaded, setImageLoaded] = useState(false);
    const [isHolding, setIsHolding] = useState(false);
    const [aspectRatio, setAspectRatio] = useState<number | null>(null);
    const panRef = useRef<HTMLImageElement>(null);
    const [showTutorial, setShowTutorial] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const progressContainerRef = useRef<HTMLDivElement>(null);

    const shouldRenderVideo = isActive || isNearActive;

    // Content warning from the account's moderation settings (labels, muted
    // words...): media stays covered, and a video stays paused, until "Show".
    const [revealedWarningFor, setRevealedWarningFor] = useState<string | null>(null);
    const isCoveredByWarning = !!activePost?.contentWarning && revealedWarningFor !== activePost.id;

    // Settings → Autoplay Videos off: each video waits, paused, for a tap.
    const hasVideo = !!activePost?.videoUrl;
    useEffect(() => {
        if (isActive && hasVideo && !isStoryMode && settings?.autoplayVideos === false) {
            setIsPaused(true);
            setIsUserPaused(true);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive, hasVideo, activePost?.id]);

    // History (Library): a post that stays on screen a moment is remembered on this device.
    useEffect(() => {
        if (!isActive || isStoryMode || !activePost?.uri) return;
        const timer = setTimeout(() => recordView(activePost), HISTORY_SEEN_MS);
        return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive, isStoryMode, activePost?.uri]);

    // The author's profile is read once the post has been on screen a moment (a small request, kept a few minutes
    // in memory; posts with photos or videos already read it for the social pill), so their profile card opens
    // complete (owner 2026-12-18).
    useEffect(() => {
        const author = activePost?.author?.id || activePost?.author?.handle;
        if (!isActive || isStoryMode || !author) return;
        const timer = setTimeout(() => { prefetchProfile(author).catch(() => {}); }, PROFILE_AHEAD_MS);
        return () => clearTimeout(timer);
    }, [isActive, isStoryMode, activePost?.author?.id, activePost?.author?.handle]);

    // Playback settings from the post menu (stored on this device, for every video).
    const playbackRate: number = isStoryMode ? 1 : (settings?.playbackRate ?? 1);
    const fit: 'cover' | 'contain' = settings?.videoFit === 'contain' ? 'contain' : (objectFit as 'cover' | 'contain');
    // The photo's small copy when it has enough pixels for this screen (utils/imageSize.ts): same look, less memory.
    const photoSrc = activePost && !activePost.videoUrl ? feedImageSrc(activePost.imageUrl, activePost.thumbUrl, activePost.aspectRatio, fit) : activePost?.imageUrl;
    // A picture already loaded in this visit (a thread's next post, seen beside it while sliding) is shown from the
    // very first draw, with no fade from black: the "blink" (owner 2026-12-17).
    const photoShown = imageLoaded || (!!photoSrc && loadedSrcs.has(photoSrc));
    const autoScroll = !isStoryMode && !!settings?.autoScroll;
    const loopVideo = !isStoryMode && !autoScroll;

    const { videoRef } = useVideoPlayback({
        videoUrl: activePost?.videoUrl,
        sourceKey: activePost?.id,
        isActive,
        isPaused: isPaused || isCoveredByWarning,
        isScrubbing,
        isStoryMode,
        shouldRenderVideo,
        playbackRate,
        quality: settings?.videoQuality ?? 'auto',
    });

    /** Auto scroll: snap the feed this post is in to the next post. */
    const goToNextPost = useCallback(() => {
        const scroller = containerRef.current?.closest('.snap-y') as HTMLElement | null;
        if (!scroller) return;
        scroller.scrollBy({ top: scroller.clientHeight, behavior: 'smooth' });
    }, []);

    // Photos and text posts move on after a few seconds (videos when they end).
    useEffect(() => {
        if (!autoScroll || !isActive || hasVideo || isPaused || isCoveredByWarning) return;
        const timer = setTimeout(goToNextPost, AUTO_SCROLL_STILL_MS);
        return () => clearTimeout(timer);
    }, [autoScroll, isActive, hasVideo, isPaused, isCoveredByWarning, activePost?.id, goToNextPost]);

    const [containerDimensions, setContainerDimensions] = useState({
        width: typeof window !== 'undefined' ? Math.min(window.innerWidth, 480) : 0,
        height: typeof window !== 'undefined' ? window.innerHeight : 0
    });

    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const wasLockedOnDownRef = useRef(false);
    const lastTapTimeRef = useRef(0);
    // A tap pauses/plays only once a second tap can no longer come (owner
    // 2026-12-06): a double tap likes without cutting the video. The pause icon
    // shows at once (`pendingPause`).
    const tapToggleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const skipTapUpRef = useRef(false);
    const [pendingPause, setPendingPause] = useState(false);
    const cancelTapToggle = () => {
        if (tapToggleTimerRef.current) { clearTimeout(tapToggleTimerRef.current); tapToggleTimerRef.current = null; }
        setPendingPause(false);
    };
    useEffect(() => () => { if (tapToggleTimerRef.current) clearTimeout(tapToggleTimerRef.current); }, []);
    useEffect(() => { if (!isActive) cancelTapToggle(); }, [isActive]);
    /** Fingers on the post right now. A second finger is not a second tap: a
     *  two-finger tap used to count as a double tap (like) and leave the first
     *  finger's hold timer running (full screen). */
    const activePointersRef = useRef(new Set<number>());
    const multiTouchRef = useRef(false);
    const isPointerDownRef = useRef(false);
    const pressStartRef = useRef({ x: 0, y: 0 });

    const prevImageRef = useRef(activePost?.imageUrl);
    const wasPlayingBeforeScrubRef = useRef(false);
    const storyElapsedTimeRef = useRef(0);
    const lastFrameTimeRef = useRef<number | null>(null);
    const STORY_DURATION = 5000;

    // We rely on hoisted videoUrl/imageUrl for displaying media
    const isTextOnly = activePost ? (!activePost.imageUrl && !activePost.videoUrl) : false;
    // A text post on a light background: dark counts, no dark shade at the bottom.

    // Check for tutorial visibility
    useEffect(() => {
        if (isActive && !checkHasScrolled()) {
            const timer = setTimeout(() => {
                if (!checkHasScrolled()) {
                    setShowTutorial(true);
                }
            }, 3000); // Wait 3s before showing hint to not overwhelm
            return () => clearTimeout(timer);
        } else {
            setShowTutorial(false);
        }
    }, [isActive]);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        if (showRepostConfirmation) {
            setShouldRenderRepostModal(true);
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    setIsRepostModalVisible(true);
                });
            });
        } else {
            setIsRepostModalVisible(false);
            timer = setTimeout(() => {
                setShouldRenderRepostModal(false);
            }, 200);
        }
        return () => clearTimeout(timer);
    }, [showRepostConfirmation]);

    useEffect(() => {
        if (!containerRef.current) return;
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setContainerDimensions({ width: entry.contentRect.width, height: entry.contentRect.height });
            }
        });
        observer.observe(containerRef.current);
        return () => observer.disconnect();
        // Again once the post is drawn: before that there is no element to measure.
    }, [!!activePost]);

    // Before the post is painted (a layout effect): a thread's next photo, already loaded beside it while sliding,
    // must not be drawn hidden or at the last post's shape for a frame and fade in again — it "blinked" (owner 2026-12-17).
    useLayoutEffect(() => {
        if (!activePost) return;
        setLiked(activePost.isLiked);
        setLikesCount(activePost.likesCount);
        setLikeUri(activePost.likeUri);
        setReposted(activePost.isReposted);
        setRepostsCount(activePost.sharesCount);
        setRepostUri(activePost.repostUri);
        setVideoProgress(0);
        setIsExpanded(false);
        // A photo already loaded (from the cache, before this ran) keeps the shape it was read with.
        const shown = panRef.current;
        const loadedShape = shown?.complete && shown.naturalWidth && shown.src === photoSrc ? shown.naturalWidth / shown.naturalHeight : null;
        setAspectRatio(loadedShape || activePost.aspectRatio || null);
        if (activePost.imageUrl !== prevImageRef.current) {
            setImageLoaded(!!photoSrc && loadedSrcs.has(photoSrc));
            prevImageRef.current = activePost.imageUrl;
        }
    }, [activePost?.id]);

    useEffect(() => {
        if (isActive && isStoryMode) {
            setCurrentStoryIndex(initialStoryIndex);
            setStoryProgress(0);
            storyElapsedTimeRef.current = 0;
        }
    }, [initialStoryIndex, isActive, isStoryMode]);

    const handleNextStory = () => { if (!isStoryMode || !stories) return; if (currentStoryIndex < stories.length - 1) { setCurrentStoryIndex(prev => prev + 1); setStoryProgress(0); storyElapsedTimeRef.current = 0; lastFrameTimeRef.current = null; } else { onStoryComplete?.(); } };
    useEffect(() => { if (!activePost) return; let animationFrameId: number; if (isActive && isStoryMode && !isPaused && !isHolding) { const animate = (time: number) => { if (lastFrameTimeRef.current === null) { lastFrameTimeRef.current = time; } const delta = time - lastFrameTimeRef.current; lastFrameTimeRef.current = time; const video = videoRef.current; if (activePost.videoUrl) { if (video && video.duration > 0) { const currentProgress = (video.currentTime / video.duration) * 100; setStoryProgress(currentProgress); } } else { storyElapsedTimeRef.current += delta; const progress = Math.min((storyElapsedTimeRef.current / STORY_DURATION) * 100, 100); setStoryProgress(progress); if (progress >= 100) { handleNextStory(); return; } } animationFrameId = requestAnimationFrame(animate); }; animationFrameId = requestAnimationFrame(animate); } else { lastFrameTimeRef.current = null; } return () => { if (animationFrameId) cancelAnimationFrame(animationFrameId); }; }, [isActive, isStoryMode, isPaused, isHolding, currentStoryIndex, activePost?.videoUrl]);
    const handlePrevStory = () => { if (!isStoryMode || !stories) return; if (currentStoryIndex > 0) { setCurrentStoryIndex(prev => prev - 1); setStoryProgress(0); storyElapsedTimeRef.current = 0; lastFrameTimeRef.current = null; } else { onStoryPrevUser?.(); } };
    const handleVideoEnded = () => { if (isStoryMode) { handleNextStory(); } else if (autoScroll && isActive) { goToNextPost(); } };
    const handleTimeUpdate = () => { if (videoRef.current && !isStoryMode && !isScrubbing) { const progress = (videoRef.current.currentTime / videoRef.current.duration) * 100; setVideoProgress(progress); } };

    const handleScrubbing = (e: React.PointerEvent | PointerEvent) => {
        if (!videoRef.current || isStoryMode || !progressContainerRef.current) return;
        const duration = videoRef.current.duration;
        if (!isFinite(duration) || isNaN(duration) || duration <= 0) return;

        const rect = progressContainerRef.current.getBoundingClientRect();
        const clientX = (e as any).clientX !== undefined ? (e as any).clientX : ((e as any).touches && (e as any).touches[0]?.clientX);
        if (clientX === undefined) return;

        const x = clientX - rect.left;
        const pos = Math.max(0, Math.min(1, x / rect.width));
        const seekTime = pos * duration;

        if (isFinite(seekTime)) {
            videoRef.current.currentTime = seekTime;
            setVideoProgress(pos * 100);
        }

        if (containerRef.current) {
            const containerRect = containerRef.current.getBoundingClientRect();
            const progressBarLeftOffset = rect.left - containerRect.left;
            const rawTooltipX = progressBarLeftOffset + (pos * rect.width);
            const containerW = containerRect.width;
            const halfTooltipW = 75;
            const margin = 16;
            const minX = halfTooltipW + margin;
            const maxX = containerW - halfTooltipW - margin;
            const clampedTooltipX = Math.max(minX, Math.min(rawTooltipX, maxX));
            setScrubTooltipX(clampedTooltipX);
        }
    };

    const handleScrubStart = (e: React.PointerEvent) => { e.stopPropagation(); if (!videoRef.current || isStoryMode) return; setIsScrubbing(true); onScrubStateChange?.(true); wasPlayingBeforeScrubRef.current = !videoRef.current.paused; videoRef.current.pause(); handleScrubbing(e); const onGlobalMove = (event: PointerEvent) => handleScrubbing(event); const onGlobalUp = (event: PointerEvent) => { setIsScrubbing(false); onScrubStateChange?.(false); if (wasPlayingBeforeScrubRef.current && videoRef.current) { videoRef.current.play().catch(err => console.debug("Scrub resume fail", err)); } window.removeEventListener('pointermove', onGlobalMove); window.removeEventListener('pointerup', onGlobalUp); }; window.addEventListener('pointermove', onGlobalMove); window.addEventListener('pointerup', onGlobalUp); };

    const handleToggleLike = async () => { if (!activePost) return; hapticLight(); const isNowLiked = !liked; setLiked(isNowLiked); setLikesCount(prev => isNowLiked ? prev + 1 : prev - 1); try { if (isNowLiked) { const res = await likeMutation.mutateAsync({ uri: activePost.uri, cid: activePost.cid }); if (res && res.uri) setLikeUri(res.uri); } else if (likeUri) { await unlikeMutation.mutateAsync({ postUri: activePost.uri, likeUri }); setLikeUri(undefined); } } catch (e) { setLiked(!isNowLiked); setLikesCount(prev => !isNowLiked ? prev + 1 : prev - 1); } };

    const handleToggleRepost = async () => {
        if (!activePost) return;
        if (reposted) {
            setReposted(false);
            setRepostsCount(prev => prev - 1);
            try {
                if (repostUri) {
                    await deleteRepostMutation.mutateAsync({ postUri: activePost.uri, repostUri });
                    setRepostUri(undefined);
                }
            } catch (e) {
                setReposted(true);
                setRepostsCount(prev => prev + 1);
            }
        } else {
            setShowRepostConfirmation(true);
        }
    };

    const confirmRepost = async () => {
        if (!activePost) return;
        setShowRepostConfirmation(false);
        setReposted(true);
        setRepostsCount(prev => prev + 1);
        try {
            const res = await repostMutation.mutateAsync({ uri: activePost.uri, cid: activePost.cid });
            if (res && res.uri) setRepostUri(res.uri);
        } catch (e) {
            setReposted(false);
            setRepostsCount(prev => prev - 1);
        }
    };

    const handleQuote = () => {
        if (!activePost) return;
        setShowRepostConfirmation(false);
        onQuoteClick?.(activePost);
    };

    const handleDoubleTapLike = async () => { if (!activePost) return; hapticLight(); setShowHeartAnimation(true); setTimeout(() => setShowHeartAnimation(false), 1000); if (!liked) { setLiked(true); setLikesCount(prev => prev + 1); try { const res = await likeMutation.mutateAsync({ uri: activePost.uri, cid: activePost.cid }); if (res && res.uri) setLikeUri(res.uri); } catch (e) { setLiked(false); setLikesCount(prev => prev - 1); } } };
    const toggleMute = (e: React.MouseEvent) => { e.stopPropagation(); onToggleMute?.(); };
    /** Cancels the press, the tap and the double tap; leaves full screen unless locked. */
    const cancelPress = () => {
        isPointerDownRef.current = false;
        lastTapTimeRef.current = 0;
        if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
        if (lockTimerRef.current) { clearTimeout(lockTimerRef.current); lockTimerRef.current = null; }
        if (isHolding && !isFocusLocked) { setIsHolding(false); onSetFullScreen?.(false); }
    };
    /** True while the touch involves (or involved) more than one finger. */
    const releasePointer = (e: React.PointerEvent) => {
        activePointersRef.current.delete(e.pointerId);
        const wasMulti = multiTouchRef.current;
        if (activePointersRef.current.size === 0) multiTouchRef.current = false;
        return wasMulti;
    };
    const handlePointerDown = (e: React.PointerEvent) => { activePointersRef.current.add(e.pointerId); if (activePointersRef.current.size > 1) { multiTouchRef.current = true; cancelPress(); return; } if ((e.target as HTMLElement).closest('.progress-bar-container')) return; isPointerDownRef.current = true; skipTapUpRef.current = false; pressStartRef.current = { x: e.clientX, y: e.clientY }; const now = Date.now(); if (now - lastTapTimeRef.current < DOUBLE_TAP_MS) { handleDoubleTapLike(); lastTapTimeRef.current = 0; cancelTapToggle(); skipTapUpRef.current = true; } else { lastTapTimeRef.current = now; } wasLockedOnDownRef.current = isFocusLocked; holdTimerRef.current = setTimeout(() => { setIsHolding(true); onSetFullScreen?.(true); }, FOCUS_HOLD_MS); lockTimerRef.current = setTimeout(() => { onToggleFocusLock?.(true); setIsHolding(false); if (lockTimerRef.current) { lockTimerRef.current = null; } }, FOCUS_LOCK_HOLD_MS); };
    const handlePointerUp = (e: React.PointerEvent) => { if (releasePointer(e)) { cancelPress(); return; } isPointerDownRef.current = false; if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; } const reachedLockThreshold = lockTimerRef.current === null; if (lockTimerRef.current) { clearTimeout(lockTimerRef.current); lockTimerRef.current = null; } if (isFocusLocked && wasLockedOnDownRef.current && !isHolding && !reachedLockThreshold) { onToggleFocusLock?.(false); onSetFullScreen?.(false); return; } if (isHolding) { setIsHolding(false); if (!isFocusLocked) { onSetFullScreen?.(false); } } else if (skipTapUpRef.current) { skipTapUpRef.current = false; } else if (!reachedLockThreshold && !isStoryMode && activePost && (activePost.videoUrl || isTextOnly) && !isScrubbing) { cancelTapToggle(); if (!isPaused) setPendingPause(true); tapToggleTimerRef.current = setTimeout(() => { tapToggleTimerRef.current = null; setPendingPause(false); onTogglePause?.(); }, DOUBLE_TAP_MS); } };
    // A long press must be still. Any movement beyond a tremble is another gesture
    // (scroll, pull to refresh, sideways): cancel the press and the tap/double tap,
    // and leave full screen if it had already turned on. A focus LOCK stays.
    const handlePointerMove = (e: React.PointerEvent) => {
        if (!isPointerDownRef.current) return;
        const { x, y } = pressStartRef.current;
        if (Math.hypot(e.clientX - x, e.clientY - y) <= LONG_PRESS_MOVE_TOLERANCE_PX) return;
        cancelPress();
    };
    // Leaving before releasing means it was a swipe. (A normal tap also leaves, but after releasing.)
    const handlePointerLeave = (e: React.PointerEvent) => { releasePointer(e); /* a swipe captures the finger elsewhere: its pointerup never comes here */ if (isPointerDownRef.current) { isPointerDownRef.current = false; lastTapTimeRef.current = 0; } if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; } if (lockTimerRef.current) { clearTimeout(lockTimerRef.current); lockTimerRef.current = null; } if (isHolding && !isFocusLocked) { setIsHolding(false); onSetFullScreen?.(false); } };
    const handleStoryTap = (e: React.MouseEvent, direction: 'NEXT' | 'PREV') => { e.stopPropagation(); if (direction === 'NEXT') handleNextStory(); else handlePrevStory(); };
    const handleInTextHandleClick = async (handle: string) => { if (onUserClick) { try { const profile = await getProfile(handle); if (profile) onUserClick(profile); } catch {} } };
    const handleInTextTagClick = (tag: string) => { if (onTagClick) { onTagClick(tag); } };
    const handleVideoMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) { setAspectRatio(v.videoWidth / v.videoHeight); } };
    // A carousel tells the shape of the photo on screen itself (onActiveShape), not only the first one's.
    const handleGalleryLoad = () => setImageLoaded(true);
    const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        rememberPhoto(e.currentTarget); setImageLoaded(true); const img = e.currentTarget; if (img.naturalWidth && img.naturalHeight) { setAspectRatio(img.naturalWidth / img.naturalHeight); } };

    // Full screen shows the whole photo: the pan glides back to the middle from where it was
    // (stopping it at once made the photo jump), and starts again from the middle afterwards.
    const wasFocusedRef = useRef(false);
    const focusedNow = isHolding || isFocusLocked;
    useLayoutEffect(() => {
        const img = panRef.current;
        const was = wasFocusedRef.current;
        wasFocusedRef.current = focusedNow;
        if (!img || !img.classList.contains('photo-pan') || was === focusedNow) return;
        if (focusedNow) {
            const at = getComputedStyle(img).transform;
            img.style.animation = 'none';
            img.style.transition = 'none';
            img.style.transform = at === 'none' ? '' : at;
            void img.offsetWidth;
            img.style.transition = `transform 600ms ${FOCUS_EASE}, opacity 200ms`;
            img.style.transform = 'translateX(0px)';
        } else {
            img.style.transition = '';
            img.style.transform = '';
            img.style.animation = 'photo-pan 20s linear -10s infinite alternate';
        }
    }, [focusedNow]);

    const social = usePostSocialQuery(isStoryMode ? null : activePost, (isActive || !!isNearActive) && !isStoryMode && !isTextOnly);
    const { setPeopleRequest } = useAppStore();
    const openSocial = () => {
        const s = social.data;
        if (!s || !activePost) return;
        setPeopleRequest(s.kind === 'liked'
            ? { type: 'likes', user: activePost.author, postUri: activePost.uri }
            : { type: 'followers', user: activePost.author });
    };

    /** Sideways swipe through a thread's posts (owner 2026-12-15, option "B"): only the post's middle — its photo,
     *  video or text card — follows the finger, with the next / previous post's beside it; the pill, the buttons and
     *  the description stay where they are and only change to the new post's when it settles. A gallery swipes its
     *  photos first and leaves the swipe past its first / last photo to the post (`passEdges`). */
    const [threadFromEnd, setThreadFromEnd] = useState(false);
    const [slide, setSlide] = useState<{ x: number; animate: boolean }>({ x: 0, animate: false });
    const slidingRef = useRef(false);
    const slideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => { if (slideTimerRef.current) clearTimeout(slideTimerRef.current); }, []);
    const hasThreadPost = (dir: 1 | -1) => !!thread && threadAt + dir >= 0 && threadAt + dir < thread.posts.length;
    // Where each thread post's photo was in its slow pan, so coming back carries on from there (like a carousel).
    const panTimesRef = useRef(new Map<string, number>());
    const savePan = () => {
        const t = panRef.current?.getAnimations?.()[0]?.currentTime;
        if (activePost && typeof t === 'number') panTimesRef.current.set(activePost.id, t);
    };
    const goThread = (dir: 1 | -1) => {
        if (!thread || slidingRef.current || !hasThreadPost(dir)) return false;
        slidingRef.current = true;
        setSlide({ x: -dir * (containerRef.current?.clientWidth || containerDimensions.width), animate: true });
        slideTimerRef.current = setTimeout(() => {
            savePan();
            setThreadIndex(threadAt + dir);
            // A thread's next post starts playing, like the next post of a feed (Settings → Autoplay off pauses it again).
            setIsPaused(false);
            setIsUserPaused(false);
            setThreadFromEnd(dir === -1);
            setGalleryIndex(0);
            setSlide({ x: 0, animate: false });
            slidingRef.current = false;
        }, THREAD_SLIDE_MS);
        return true;
    };
    // The photo shown in a thread post's gallery, for the one pill (thread + photos) the post draws itself.
    const [galleryIndex, setGalleryIndex] = useState(0);
    const threadTouchRef = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; dx: number } | null>(null);
    const threadTouch = thread && thread.posts.length > 1 ? {
        onTouchStart: (e: React.TouchEvent) => {
            // Not from the video's time bar: dragging it moves the time, not the thread.
            const onTimeBar = !!(e.target as Element).closest?.('.progress-bar-container');
            threadTouchRef.current = e.touches.length === 1 && !slidingRef.current && !onTimeBar ? { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null, dx: 0 } : null;
        },
        onTouchMove: (e: React.TouchEvent) => {
            const t = threadTouchRef.current;
            if (!t) return;
            const dx = e.touches[0].clientX - t.x, dy = e.touches[0].clientY - t.y;
            if (!t.axis) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_SLOP_PX) return;
                t.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            }
            if (t.axis !== 'x') return;
            t.dx = dx;
            // Past the thread's first / last post it only gives a little.
            setSlide({ x: hasThreadPost(dx < 0 ? 1 : -1) ? dx : dx * 0.25, animate: false });
        },
        onTouchEnd: () => {
            const t = threadTouchRef.current;
            threadTouchRef.current = null;
            if (t?.axis !== 'x') return;
            if (!(Math.abs(t.dx) > 60 && goThread(t.dx < 0 ? 1 : -1))) setSlide({ x: 0, animate: t.dx !== 0 });
        },
    } : {};

    if (!activePost) return null;

    const isFocused = isHolding || isFocusLocked;
    const shouldHideOverlay = hideOverlay || isFocused || isScrubbing;

    const currentAR = aspectRatio || (isTextOnly ? 0.8 : 9 / 16);
    /** The post's box in full screen: its whole picture, 12 px from the edges. */
    const focusSize = () => {
        const maxW = containerDimensions.width - 24; const maxH = containerDimensions.height - 24;
        let w = maxW; let h = w / currentAR;
        if (h > maxH) { h = maxH; w = h * currentAR; }
        return { w, h };
    };
    const getContainerStyle = () => {
        if (!isFocused) return { width: '100%', height: '100%' };
        const { w, h } = focusSize();
        return { width: `${w}px`, height: `${h}px` };
    };
    // Owner 2026-12-13: photos flickered entering and leaving full screen. Layers whose size
    // changes on every frame are drawn again on every frame, and phones can't keep up. So the
    // auras keep the full-screen box's size (they only fade), and the photo keeps one size and
    // is scaled (`photoFrame`): only the black box with rounded corners changes size.
    // Owner 2026-12-14: the coloured border showed at its final size before the photo got there. Out of full
    // screen the auras are scaled up to the whole post (a transform, still no redraw), so entering they shrink
    // with the photo on the same curve, and leaving they grow with it while they fade.
    const focusBoxStyle = (() => {
        const { w, h } = focusSize();
        const W = containerDimensions.width, H = containerDimensions.height;
        const grow = !isFocused && w > 0 && h > 0 && W > 0 && H > 0 ? ` scale(${W / w}, ${H / h})` : '';
        return { left: '50%', top: '50%', width: `${w}px`, height: `${h}px`, transform: `translate(-50%, -50%)${grow}` } as React.CSSProperties;
    })();
    const photoFrame = (() => {
        const W = containerDimensions.width, H = containerDimensions.height;
        if (!W || !H) return null;
        const cover = fit === 'cover';
        const wide = currentAR > W / H;
        // The photo at its own shape: covering the post (cut on the sides or top/bottom) or inside it.
        // Sized by CSS against the post (`container-type: size` on it), so it is right before any measuring.
        // Shape not known yet: the whole post, like a plain photo.
        if (!aspectRatio) return { width: '100cqw', height: '100cqh', ratio: undefined, scale: 1, pan: '0px', pans: false };
        const width = `${cover ? 'max' : 'min'}(100cqw, calc(100cqh * ${currentAR}))`;
        const pw = cover ? (wide ? H * currentAR : W) : (wide ? W : H * currentAR);
        return { width, height: undefined, ratio: `${currentAR}`, scale: focusSize().w / pw, pan: cover ? `calc((${width} - 100cqw) / 2)` : '0px', pans: cover };
    })();

    const focusTransition = `all 600ms ${FOCUS_EASE}`;
    const isRepost = !!activePost.repostedBy;
    const isQuote = !!activePost.quotedPost;
    const reposterHandle = activePost.repostedBy?.handle;
    const quotedHandle = activePost.quotedPost?.author?.handle;
    const primaryText = activePost.text;

    // Quotes, design Q1 (docs/specs/feed.md "Quotes"). The quoted post's picture is the big one when the
    // quoter added none (the mapper promoted it); with the quoter's own media the card shows a small one.
    const quoted = activePost.quotedPost;
    const quoteTarget = activePost.quoteTarget;
    const quoteThumb = !!activePost.quoterHasOwnMedia && !!(quoted?.videoUrl || quoted?.imageUrl);
    const wordsOnlyQuote = quotesWordsOnly(activePost);
    // A repost of a quote: "@x reposted" goes above the name, the arrow under it says what is quoted.
    const repostAbove = isRepost && (isQuote || !!quoteTarget);
    const subLine: React.ReactNode = quoted
        ? <>{quoted.author?.avatarUrl && <img src={quoted.author.avatarUrl} alt="" className="w-3 h-3 rounded-full object-cover" />}<span className="text-[10px] font-bold leading-none tracking-wide">Quoting @{quotedHandle?.split('.')[0] ?? ''}</span></>
        : quoteTarget ? <span className="text-[10px] font-bold leading-none tracking-wide">{quoteTarget.kind === 'gone' ? 'Quoting a post' : `Sharing a ${quoteTarget.kind === 'pack' ? 'starter pack' : quoteTarget.kind}`}</span>
        : isRepost ? <span className="text-[10px] font-bold leading-none tracking-wide">Reposted by @{reposterHandle?.split('.')[0]}</span>
        : null;
    const openQuoted = (p: Post) => { setViewingQuotedPost(p); setIsPaused(true); };

    /** A text post's middle (also a thread's neighbour post): its words as big as fit, in the style chosen in
     *  Settings (owner 2026-12-15, docs/specs/feed.md "Text-only posts"). Under them: the author line, and the
     *  quoted post's card when it quotes one. */
    const textCard = (p: Post, live: boolean) => (
        <TextPostCard
            post={quotesWordsOnly(p) ? { ...p, text: p.quotedPost!.text, facets: p.quotedPost!.facets, langs: p.quotedPost!.langs, tags: p.quotedPost!.tags } : p}
            live={live}
            textStyle={settings?.textStyle ?? 'sans'}
            align={settings?.textAlign ?? 'left'}
            fontFamily={settings?.textFonts?.[settings?.textStyle ?? 'sans']}
            textSize={settings?.textSize ?? 'fill'}
            background={settings?.textBackground}
            width={containerDimensions.width}
            height={containerDimensions.height}
            bottom={TEXT_POST_BOTTOM + bottomOffset + quoteRoom(p)}
            focus={live && isFocused ? focusSize() : null}
            onHandleClick={live ? handleInTextHandleClick : undefined}
            onTagClick={live ? handleInTextTagClick : undefined}
        />
    );
    const slideTransition = slide.animate ? `transform ${THREAD_SLIDE_MS}ms ${FOCUS_EASE}` : 'none';
    // Only while a thread slides: at rest the middle has no transform at all. On Android a video inside a
    // transformed layer stopped drawing (it froze, then wouldn't play) and the full screen card flickered and
    // showed see-through patches (owner 2026-12-16).
    const sliding = slide.x !== 0 || slide.animate;
    /** A thread's previous / next post beside this one while it slides: only its middle (photo, video's first frame,
     *  or text card), as it will show once it settles — the same picture, so it is already loaded then. */
    const threadPeek = (p: Post, dir: 1 | -1) => {
        const keep = (e: React.SyntheticEvent<HTMLImageElement>) => rememberPhoto(e.currentTarget);
        if (p.videoUrl) return p.imageUrl ? <img src={p.imageUrl} alt="" className={`block w-full h-full object-${fit}`} /> : <div className="w-full h-full bg-zinc-900" />;
        if (p.images && p.images.length > 1) {
            const i = dir === 1 ? 0 : p.images.length - 1;
            const src = feedImageSrc(p.images[i], p.imageThumbs?.[i], p.imageRatios?.[i], fit);
            // A carousel's photos start their pan from the beginning.
            if (fit === 'cover') return <PeekPhoto key={src} src={src} shape={p.imageRatios?.[i]} panMs={0} />;
            return <img src={src} alt="" className={`block w-full h-full object-${fit}`} onLoad={keep} />;
        }
        if (p.imageUrl) {
            const src = feedImageSrc(p.imageUrl, p.thumbUrl, p.aspectRatio, fit);
            if (fit === 'cover') return <PeekPhoto key={src} src={src} shape={p.aspectRatio} panMs={panTimesRef.current.get(p.id) ?? 0} />;
            return <img src={src} alt="" className={`block w-full h-full object-${fit}`} onLoad={keep} />;
        }
        return textCard(p, false);
    };

    return (
        // Each post covers its own top 1 px with a black strip (data-edge): on
        // phones the feed's height is not a whole number of screen pixels, so the
        // next post's first row used to show as a line under this one, near the
        // timeline. Not clip-path: that made phones repaint the whole post on every
        // frame of the full screen animation, which flickered.
        <div ref={containerRef} data-active={isActive || undefined} data-paused={isPaused || undefined} data-no-tab-swipe={thread ? true : undefined} {...threadTouch} style={{ containerType: 'size' }} className={`relative w-full h-full snap-start snap-stop-always bg-black overflow-hidden flex-shrink-0 will-change-transform`}>
            <div aria-hidden="true" data-edge className="absolute top-0 left-0 right-0 h-px bg-black z-[80] pointer-events-none" />
            <div className={`absolute inset-0 z-0 bg-black transition-opacity duration-[500ms] cubic-bezier(0.32, 0.72, 0, 1) ${isFocused ? 'opacity-100' : 'opacity-0'}`} />

            {isStoryMode && !isFocused && (
                <>
                    <div className="absolute top-16 bottom-0 left-0 w-[15%] z-40" onClick={(e) => handleStoryTap(e, 'PREV')} />
                    <div className="absolute top-16 bottom-0 right-0 w-[15%] z-40" onClick={(e) => handleStoryTap(e, 'NEXT')} />
                    <div className="absolute top-16 bottom-0 left-[15%] right-[15%] z-40" onClick={(e) => { e.stopPropagation(); onTogglePause?.(); }} />
                </>
            )}

            {showTutorial && (
                <div className="absolute inset-0 z-40 pointer-events-none flex flex-col justify-center items-center">
                    <div className="absolute top-[65%] flex flex-col items-center gap-3 animate-fade-in transition-opacity duration-500">
                        <div className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-md border border-white/20 flex flex-col items-center justify-center animate-bounce-slow text-white shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
                            <Icons.ChevronUp size={24} className="opacity-90 -mb-1" />
                            <Icons.ChevronUp size={24} className="opacity-50 -mt-3" />
                        </div>
                        <span className="text-white font-bold text-sm tracking-widest uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">Swipe Up</span>
                    </div>
                </div>
            )}

            <div
                className={`absolute inset-0 flex items-center justify-center cursor-pointer select-none transition-all duration-[600ms] cubic-bezier(0.32, 0.72, 0, 1) ${isFocused ? 'bg-black' : 'bg-[#050505]'}`}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                onPointerCancel={handlePointerLeave}
                onContextMenu={(e) => e.preventDefault()}
            >
                <div
                    className={`relative flex items-center justify-center transition-all overflow-visible will-change-[width,height,transform]`}
                    style={{ ...getContainerStyle(), transition: focusTransition }}
                >
                    {/* Background Aura */}
                    <div
                        className={`absolute z-0 transition-opacity pointer-events-none`}
                        style={{ ...focusBoxStyle, transition: focusTransition, opacity: isFocused ? 1 : 0, visibility: isFocused ? 'visible' : 'hidden' }}
                    >
                        <div className="absolute inset-[-6px] rounded-[32px] overflow-hidden blur-[14px] opacity-40 will-change-opacity">
                            <div className="absolute inset-[-150%] w-[400%] h-[400%] animate-plasma-swirl" style={{ animationPlayState: isFocused ? 'running' : 'paused' }}>
                                <div className="w-full h-full" style={{ background: 'conic-gradient(from 0deg, #3b82f6, #8b5cf6, #3730a3, #0ea5e9, #3b82f6)' }} />
                            </div>
                        </div>
                    </div>

                    {/* Content Layer */}
                    <div className={`relative z-10 overflow-hidden bg-black transition-all flex items-center justify-center w-full h-full will-change-[border-radius,box-shadow,transform] ${isFocused ? 'rounded-[28px] shadow-[0_40px_160px_rgba(0,0,0,1)]' : 'rounded-none shadow-none'}`} style={{ transition: focusTransition }}>
                        {/* A thread's neighbour posts, beside this one while it slides (only their middle). */}
                        {thread && thread.posts.length > 1 && isActive && ([-1, 1] as const).map((dir) => hasThreadPost(dir) && (
                            <div key={`${thread.posts[threadAt + dir].id}`} aria-hidden="true" data-thread-peek={dir} className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden"
                                style={sliding ? { transform: `translateX(calc(${dir * 100}% + ${slide.x}px))`, transition: slideTransition } : { left: `${dir * 100}%`, right: `${-dir * 100}%` }}>
                                {threadPeek(thread.posts[threadAt + dir], dir)}
                            </div>
                        ))}
                        {/* Clipped at its edges in a thread (owner 2026-12-16): a photo wider than the screen pans
                            inside it, and while sliding to the next post the rest of it showed, moving on its own. */}
                        <div data-thread-slide className={`absolute inset-0 flex items-center justify-center ${thread ? 'overflow-hidden' : ''}`} style={thread && sliding ? { transform: `translateX(${slide.x}px)`, transition: slideTransition } : undefined}
                            onTransitionEnd={(e) => { if (e.target === e.currentTarget && slide.x === 0 && slide.animate) setSlide({ x: 0, animate: false }); }}>
                        {activePost.videoUrl ? (
                            shouldRenderVideo ? (
                                <video
                                    key={activePost.id}
                                    ref={videoRef}
                                    poster={activePost.imageUrl}
                                    className={`pointer-events-none block w-full h-full transition-opacity duration-500 object-${fit}`}
                                    playsInline
                                    loop={loopVideo}
                                    muted={isMuted}
                                    onEnded={handleVideoEnded}
                                    onTimeUpdate={handleTimeUpdate}
                                    onLoadedMetadata={handleVideoMetadata}
                                />
                            ) : (
                                /* Off-screen placeholder — show poster image instead of mounting <video> + HLS */
                                activePost.imageUrl ? (
                                    <img src={activePost.imageUrl} alt="" className={`pointer-events-none block w-full h-full object-${fit}`} />
                                ) : (
                                    <div className="w-full h-full bg-zinc-900" />
                                )
                            )
                        ) : activePost.images && activePost.images.length > 1 ? (
                            // ── Multi-image gallery ──
                            <ImageGallery
                                key={activePost.id}
                                images={activePost.images}
                                thumbs={activePost.imageThumbs}
                                ratios={activePost.imageRatios}
                                alts={activePost.imageAlts}
                                isActive={isActive}
                                isFocused={isFocused}
                                onImageLoad={handleGalleryLoad}
                                onActiveShape={setAspectRatio}
                                fit={fit}
                                counterInHeader={galleryCounterInHeader}
                                passEdges={!!thread && thread.posts.length > 1}
                                hideCounter={!!thread}
                                onIndexChange={setGalleryIndex}
                                startAtEnd={!!thread && threadFromEnd}
                            />
                        ) : activePost.imageUrl && photoFrame ? (
                            <div
                                data-photo-frame
                                className="absolute pointer-events-none will-change-transform"
                                style={{ left: '50%', top: '50%', width: photoFrame.width, height: photoFrame.height, aspectRatio: photoFrame.ratio, transform: `translate(-50%, -50%) scale(${isFocused ? photoFrame.scale : 1})`, transition: `transform 600ms ${FOCUS_EASE}` }}
                            >
                                <img
                                    // Its own element per thread post, so each one has its own pan (carried on from
                                    // where it was left, `panTimesRef`), like a carousel's photos.
                                    key={activePost.id}
                                    ref={panRef}
                                    src={photoSrc}
                                    alt={activePost.imageAlts?.[0] || `Post by ${activePost.author.displayName}`}
                                    loading={isActive ? "eager" : "lazy"}
                                    className={`pointer-events-none block w-full h-full transition-opacity duration-200 ${photoShown ? 'opacity-100' : 'opacity-0'} object-${fit} ${photoFrame.pans ? 'photo-pan' : ''}`}
                                    // The slow pan moves the photo (a transform, not object-position: no redraw per frame).
                                    style={{ ['--pan' as any]: photoFrame.pan, animationPlayState: isActive && !isFocused ? 'running' : 'paused', animationDelay: `${-(panTimesRef.current.get(activePost.id) ?? 0)}ms` }}
                                    onLoad={handleImageLoad}
                                />
                            </div>
                        ) : activePost.imageUrl ? (
                            <img
                                src={photoSrc}
                                alt={activePost.imageAlts?.[0] || `Post by ${activePost.author.displayName}`}
                                loading={isActive ? "eager" : "lazy"}
                                className={`pointer-events-none block w-full h-full transition-opacity duration-200 ${photoShown ? 'opacity-100' : 'opacity-0'} object-${fit}`}
                                onLoad={handleImageLoad}
                            />
                        ) : textCard(activePost, isActive)}
                        </div>
                    </div>


                    {/* Border Aura */}
                    <div
                        className={`absolute z-20 transition-opacity pointer-events-none`}
                        style={{ ...focusBoxStyle, transition: focusTransition, opacity: isFocused ? 1 : 0, visibility: isFocused ? 'visible' : 'hidden' }}
                    >
                        <div
                            className="absolute inset-[-3px] rounded-[31px] will-change-opacity"
                            style={{ padding: '3px', overflow: 'hidden', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' } as any}
                        >
                            <div className="absolute inset-[-150%] w-[400%] h-[400%] animate-plasma-swirl opacity-100" style={{ animationPlayState: isFocused ? 'running' : 'paused' }}>
                                <div className="w-full h-full blur-[120px] saturate-[1.3] brightness-[1.02]" style={{ background: 'conic-gradient(from 0deg, #3b82f6, #8b5cf6, #3730a3, #0ea5e9, #3b82f6)' }} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* A thread's pill: always the same element (only its dots change), so it never redraws when the post
                changes; with several photos, the thread's dots, a thin line, then the photos' (design "D1"). */}
            {thread && (() => {
                const photos = activePost.images && activePost.images.length > 1 ? activePost.images.length : 0;
                const where = galleryCounterInHeader ? 'header' : 'under-header';
                return (
                    <div
                        data-thread-dots={photos ? undefined : where}
                        data-gallery-counter={photos ? where : undefined}
                        aria-label={photos ? `Photo ${Math.min(galleryIndex, photos - 1) + 1} of ${photos}` : `Post ${threadAt + 1} of ${thread.posts.length} in this thread`}
                        className={`absolute left-1/2 -translate-x-1/2 z-[55] flex items-center ${photos ? 'gap-1.5' : 'gap-1'} rounded-full bg-black/45 backdrop-blur-xl border border-white/15 text-white pointer-events-none transition-opacity duration-300 ${galleryCounterInHeader ? 'h-7 px-2.5' : 'h-6 px-2.5'} ${isFocused ? 'opacity-0' : 'opacity-100'}`}
                        style={{ top: `calc(${galleryCounterInHeader ? 13 : 51}px + env(safe-area-inset-top, 0px))` }}
                    >
                        <span data-thread-dots-in-gallery={photos ? true : undefined} className="flex"><ThreadDots count={thread.posts.length} index={threadAt} /></span>
                        {photos > 0 && <><span className="w-px h-3 bg-white/25 mx-0.5" /><PhotoDots count={photos} index={Math.min(galleryIndex, photos - 1)} /></>}
                    </div>
                );
            })()}

            {isCoveredByWarning && (
                <div data-testid="content-warning" className="absolute inset-0 z-[45] flex flex-col items-center justify-center gap-3 px-10 text-center bg-black/60 backdrop-blur-3xl" onClick={(e) => e.stopPropagation()}>
                    <Icons.EyeOff size={34} className="text-white/80" />
                    <div className="text-white font-bold text-[17px]">{activePost.contentWarning}</div>
                    <div className="text-white/60 text-[13px] leading-snug">Your moderation settings cover this post.</div>
                    <button onClick={(e) => { e.stopPropagation(); setRevealedWarningFor(activePost.id); }} className="mt-1 px-5 h-10 rounded-full bg-white/15 border border-white/20 text-white text-[14px] font-bold active:scale-95 transition-transform">Show</button>
                </div>
            )}

            {showHeartAnimation && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                    <div className="animate-heart-beat">
                        <svg width="130" height="130" viewBox="0 0 24 24" fill="#ef4444" stroke="none" style={{ filter: 'drop-shadow(0 0 15px rgba(239, 68, 68, 0.8)) drop-shadow(0 0 35px rgba(239, 68, 68, 0.4))' }}>
                            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                        </svg>
                    </div>
                </div>
            )}

            {/* Not over a text post's words (they end above the author line; the shade greyed their last lines). */}
            {/* The bottom shade, one and the same on every post, text posts too (owner 2026-12-17: the shorter one
                text posts had ended in a hard edge). */}
            <div data-bottom-shade className={`absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none z-40 transition-opacity duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${shouldHideOverlay ? 'opacity-0' : 'opacity-100'}`} />

            <div className={`absolute inset-0 pointer-events-none z-50 transition-opacity duration-200 ${shouldHideOverlay ? 'opacity-0' : 'opacity-100'}`}>
                {activePost.videoUrl && (isPaused || pendingPause) && (
                    <div className={`absolute top-[55px] left-[12px] flex flex-col gap-2 z-[60] ${shouldHideOverlay ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'} animate-slide-down origin-top`}>
                        <button aria-label="Play" onClick={(e) => { e.stopPropagation(); onTogglePause?.(); }} className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white/80 hover:bg-black/60 transition-colors border border-white/10"><Icons.Play size={18} className="ml-0.5" filled /></button>
                        <button aria-label={isMuted ? 'Unmute' : 'Mute'} onClick={toggleMute} className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white/80 hover:bg-black/60 transition-colors border border-white/10">{isMuted ? <Icons.VolumeX size={18} /> : <Icons.Volume2 size={18} />}</button>
                    </div>
                )}

                <PostActions
                    activePost={activePost}
                    shouldHideOverlay={shouldHideOverlay}
                    isStoryMode={isStoryMode}
                    liked={liked}
                    likesCount={likesCount}
                    reposted={reposted}
                    repostsCount={repostsCount}
                    onContextMenuClick={(post) => onContextMenuClick?.(post)}
                    handleToggleLike={handleToggleLike}
                    handleToggleRepost={handleToggleRepost}
                    onCommentClick={(post) => onCommentClick(post)}
                    onShareClick={(post) => onShareClick(post)}
                    bottomOffset={bottomOffset}
                />
                <div className={`absolute bottom-0 right-20 left-[13px] flex flex-col justify-end items-start transition-all duration-300 pointer-events-none`} style={{ paddingBottom: `${16 + bottomOffset}px` }}>
                    {repostAbove && (
                        <div data-repost-above="" className="flex items-center gap-1 mb-1.5 ml-12 pl-0.5 text-[10px] font-bold leading-none text-white/75 drop-shadow-md">
                            <Icons.Repeat2 size={11} className="stroke-[2.6]" />@{reposterHandle?.split('.')[0]} reposted
                        </div>
                    )}
                    <div className={`flex items-center space-x-3 mb-2 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                        <img src={activePost.author.avatarUrl} className="w-9 h-9 rounded-full border border-white/20 shadow-lg object-cover bg-black cursor-pointer" alt="User" onClick={(e) => { e.stopPropagation(); onUserClick?.(activePost.author); }} />
                        <div onClick={(e) => { e.stopPropagation(); onUserClick?.(activePost.author); }} className="cursor-pointer flex flex-col items-start">
                            <UserHandle handle={activePost.author.handle} variant="content" timestamp={activePost.createdAt} />
                            {subLine && (
                                <div data-post-subline="" className="flex items-center gap-1 mt-0.5 ml-1 text-white/80 drop-shadow-md">
                                    <Icons.CornerDownRight size={10} className="stroke-[3]" />
                                    {subLine}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* What is quoted, always above the quoter's own words. */}
                    {quoted && (wordsOnlyQuote
                        ? <QuoteChip testId="original" avatar={quoted.author?.avatarUrl} label="Open original post" interactive={!shouldHideOverlay} onOpen={() => openQuoted(quoted)} />
                        : <QuoteCard quoted={quoted} thumb={quoteThumb} live={isActive} interactive={!shouldHideOverlay} onOpen={() => openQuoted(quoted)} />)}
                    {!quoted && quoteTarget && <QuoteTargetCard target={quoteTarget} interactive={!shouldHideOverlay} />}
                    {/* A reposted reply: the way to the start of its thread. */}
                    {isRepost && activePost.threadRoot && (
                        <QuoteChip testId="thread" icon={<Icons.Reply size={12} className="stroke-[2.4]" />} label={`Reply in @${activePost.threadRoot.author?.handle?.split('.')[0] ?? ''}'s thread`} interactive={!shouldHideOverlay} onOpen={() => openQuoted(activePost.threadRoot!)} />
                    )}

                    <div className={`w-full text-white pr-2 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                        {/* A text-only post's words are in its middle now (TextPostCard), not repeated here. */}
                        {!isTextOnly && <div className={`text-[12.5px] leading-normal transition-all duration-300 font-normal drop-shadow-[0_2px_4px_rgba(0,0,0,1)] ${isExpanded ? '' : 'line-clamp-3'}`} onClick={(e) => { e.stopPropagation(); setIsExpanded(!isExpanded); }}>
                            {linkifyText(primaryText, handleInTextHandleClick, activePost.facets, handleInTextTagClick)}
                            {activePost.tags.map(tag => <span key={tag} className="font-medium text-white/80 ml-1.5">#{tag}</span>)}
                        </div>}
                    </div>
                    {/* The social pill (owner 2026-12-15, docs/design/round-12-15/social-pill.png) in place of "Original Sound":
                        its room is kept while it loads, so the name and text never jump. */}
                    {!isStoryMode && !isTextOnly && (social.data
                        ? <SocialPill social={social.data} interactive={!shouldHideOverlay} onOpen={openSocial} />
                        : social.isPending && isActive ? <div className="h-[22px] mt-2" aria-hidden="true" /> : null)}
                </div>
            </div>

            {!isStoryMode && activePost.videoUrl && (
                <div ref={progressContainerRef} className={`progress-bar-container absolute left-[13px] right-[13px] h-3 flex items-end cursor-pointer z-[60] touch-none group/bar transition-all duration-200 ${isScrubbing ? 'h-6' : 'hover:h-4'} ${isFocused && !isScrubbing ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`} style={{ bottom: `${1 + bottomOffset}px` }} onPointerDown={handleScrubStart}>
                    <div className={`w-full bg-white/20 backdrop-blur-md overflow-hidden relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] transition-all duration-200 ${isScrubbing ? 'h-2' : 'h-1 group-hover/bar:h-1.5'}`}>
                        <div className="h-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] relative" style={{ width: `${videoProgress}%` }}>
                            <div className={`absolute right-0 top-1/2 -translate-x-1/2 w-4 h-4 bg-white rounded-full shadow-[0_0_15px_rgba(255,255,255,0.8)] scale-0 transition-transform duration-200 ${isScrubbing ? 'scale-100' : 'group-hover/bar:scale-75'}`} />
                        </div>
                    </div>
                </div>
            )}

            {isScrubbing && !isStoryMode && videoRef.current && (
                <div
                    className="absolute bottom-[50px] pointer-events-none z-[100]"
                    style={{ left: `${scrubTooltipX}px`, transform: 'translateX(-50%)' }}
                >
                    <div className="bg-black/90 backdrop-blur-xl px-5 py-2.5 rounded-full border border-white/10 shadow-[0_12px_48px_rgba(0,0,0,0.9)] flex items-center justify-center gap-2 min-w-[120px] animate-slide-up origin-bottom">
                        <span className="text-[16px] font-bold text-white tabular-nums font-mono tracking-tighter">
                            {isNaN(videoRef.current.currentTime) ? '0:00' : `${Math.floor(videoRef.current.currentTime / 60)}:${Math.floor(videoRef.current.currentTime % 60).toString().padStart(2, '0')}`}
                        </span>
                        <span className="text-white/20 text-[16px] font-mono">/</span>
                        <span className="text-[16px] font-bold text-white/40 tabular-nums font-mono tracking-tighter">
                            {!isFinite(videoRef.current.duration) || isNaN(videoRef.current.duration) ? '--:--' : `${Math.floor(videoRef.current.duration / 60)}:${Math.floor(videoRef.current.duration % 60).toString().padStart(2, '0')}`}
                        </span>
                    </div>
                </div>
            )}

            {shouldRenderRepostModal && (
                <div data-no-swipe className={`absolute inset-0 z-[100] bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center cursor-default transition-opacity duration-200 ease-out touch-pan-x ${isRepostModalVisible ? 'opacity-100' : 'opacity-0'}`} onClick={(e) => { e.stopPropagation(); setShowRepostConfirmation(false); }}>
                    <div className={`bg-zinc-900/85 backdrop-blur-3xl border border-white/10 rounded-3xl p-5 w-[280px] shadow-2xl flex flex-col transition-all duration-200 ease-[cubic-bezier(0.18,0.89,0.32,1.28)] ${isRepostModalVisible ? 'scale-100 opacity-100 translate-y-0' : 'scale-90 opacity-0 translate-y-2'}`} onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-4 mb-4">
                            <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center text-green-400 border border-green-500/30 shadow-[0_0_15px_rgba(74,222,128,0.2)] flex-shrink-0"><Icons.Repeat size={24} /></div>
                            <div className="flex flex-col items-start min-w-0"><h3 className="text-base font-bold text-white text-left">Repost or Quote</h3><p className="text-gray-400 text-left text-xs leading-relaxed">Share this with your followers</p></div>
                        </div>
                        <div className="flex flex-col gap-2 w-full">
                            <button onClick={(e) => { e.stopPropagation(); confirmRepost(); }} className="w-full py-3 rounded-xl bg-green-500 text-black font-bold text-xs hover:bg-green-400 transition-colors shadow-[0_0_20px_rgba(34,197,94,0.4)] flex items-center justify-center gap-2"><Icons.Repeat size={16} /> Repost</button>
                            <button onClick={(e) => { e.stopPropagation(); handleQuote(); }} className="w-full py-3 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-500 transition-colors shadow-[0_0_20px_rgba(37,99,235,0.4)] flex items-center justify-center gap-2"><Icons.Quote size={16} fill="currentColor" /> Quote Post</button>
                            <button onClick={(e) => { e.stopPropagation(); setShowRepostConfirmation(false); }} className="w-full py-3 rounded-xl bg-white/5 text-white font-bold text-xs hover:bg-white/10 transition-colors mt-1">Cancel</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default React.memo(FeedItem);
