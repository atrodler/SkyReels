import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Post, User } from '../../types';
import { AUTO_SCROLL_STILL_MS } from '../../utils/deviceSettings';
import { agent, prefetchProfile } from '../../services/atp';
import { useStoreSetters, usePlayback, useAccountState } from '../../store/useAppStore';
import { PostActions } from './PostActions';
import { ImageGallery } from './ImageGallery';
import { useVideoPlayback } from '../../hooks/useVideoPlayback';
import { setPhotoZoom, usePhotoZoom } from '../../utils/photoZoom';
import { useGivePostLight } from '../../utils/postLight';
import { textBackgroundFor } from '../../utils/textFonts';
import { useDesktop, setPostOnScreen, getPostOnScreen } from '../../utils/desktop';
import { PostStage } from '../desktop/PostStage';
import { useReadPostsAhead } from '../../hooks/useQueries';
import { hasViews, useShowsViews } from '../../hooks/usePreferences';
import { usePostEngagement } from '../../hooks/usePostEngagement';
import { usePostPress } from '../../hooks/usePostPress';
import { slideAt, useThreadSwipe } from '../../hooks/useThreadSwipe';
import { useVideoScrub } from '../../hooks/useVideoScrub';
import { hapticLight } from '../../services/capacitor';
import { recordView, HISTORY_SEEN_MS } from '../../utils/viewHistory';
import { feedImageSrc } from '../../utils/imageSize';
import TextPostCard from './TextPostCard';
import { loadedSrcs, rememberPhoto, srcShapes } from './photoMemory';
import { PhotoFrame } from './PhotoFrame';
import { FullBox, type FullScreen } from './FullBox';
import { TextBox } from '../desktop/TextBox';
import { FOCUS_EASE, FOCUS_MS, fullBox, TEXT_SHAPE, UNKNOWN_SHAPE, STAGE_MOVE_MS, THREAD_SLIDE_MS, TEXT_POST_BOTTOM, VIEWS_ROOM, quoteRoom, quotesWordsOnly } from './postLayout';
import { PostInfo } from './PostInfo';
import { useAppActions } from '../../store/appContext';
import { RepostConfirm } from './RepostConfirm';
import { FeedbackFace, FACE_MS, pickFace, type Feedback } from './FeedbackFace';
import { askFeedFor, feedTakesFeedback } from '../../services/feedFeedback';
import { notify } from '../../services/notices';
import { VideoTimeBar } from './VideoTimeBar';
import { CounterPill } from './CounterPill';
import { SwipeHint, ContentWarningCover, HeartBurst, PausedControls } from './PostOverlays';

/** Big screens: a text post's card, and the widest it gets. */
const TEXT_CARD_SHAPE = 1.6, TEXT_CARD_WIDTH = 1080;
const stageLimits = (shape: number) => Math.min(2.6, Math.max(0.45, shape));
/** Big screens: the shape of a post's card, told from its data (and from what has already loaded): its photo's (a
 *  carousel's first or, coming back to it, last one), its video's, or a text post's. */
const shapeOf = (p: Post, dir: 1 | -1) => {
    if (!p.imageUrl && !p.videoUrl) return TEXT_CARD_SHAPE;
    if (p.videoUrl) return stageLimits(p.aspectRatio || srcShapes.get(p.imageUrl) || 9 / 16);
    const i = p.images && dir === -1 ? p.images.length - 1 : 0;
    const declared = p.images ? p.imageRatios?.[i] : p.aspectRatio;
    const src = p.images ? feedImageSrc(p.images[i], p.imageThumbs?.[i], declared, 'contain') : feedImageSrc(p.imageUrl, p.thumbUrl, declared, 'contain');
    return stageLimits((src && srcShapes.get(src)) || declared || 1);
};

/** How long a post stays on screen before its author's profile is read ahead (the History waits as long). */
const PROFILE_AHEAD_MS = 1500;
/** The author's latest posts (the card's bottom box and glow) weigh more, 7–20 KB: read after a longer look. */
const POSTS_AHEAD_MS = 3000;
const STORY_DURATION = 5000;

const checkHasScrolled = () => {
    try {
        return typeof window !== 'undefined' ? localStorage.getItem('skyreels_has_scrolled') : null;
    } catch {
        return null;
    }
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
    /** A #hashtag of the post, and who wrote it. */
    onTagClick?: (tag: string, author?: User) => void;
    objectFit?: 'cover' | 'contain';
    bottomOffset?: number;
    /** A carousel's counter inside the header bar (viewers with room there), not under it. */
    galleryCounterInHeader?: boolean;
}

/**
 * One post, filling the screen (docs/specs/feed.md): its middle (video, photo, carousel or text card), full screen
 * on a long press, a thread moved through sideways, and over it the buttons (PostActions), the author and words
 * (PostInfo) and the video's time bar. Its parts live in `components/feed/` and in the hooks it calls.
 */
const FeedItem: React.FC<FeedItemProps> = ({
    post: initialPost,
    stories,
    initialStoryIndex = 0,
    isActive,
    isNearActive = false,
    onQuoteClick,
    hideOverlay = false,
    onStoryComplete,
    onStoryPrevUser,
    onUserClick,
    onTagClick,
    objectFit = 'cover',
    bottomOffset = 0,
    galleryCounterInHeader = false,
}) => {
    const {
        setIsPaused, setIsUserPaused, setIsGlobalMuted, setIsFocusLocked, setIsFullScreenHeld, setIsScrubbing:
        onScrubStateChange, setContextMenuOpen, setSelectedPost, setShareTarget, setShareDrawerOpen,
        setCommentDrawerOpen
    } = useStoreSetters();
    const { isPaused, isGlobalMuted, isFocusLocked } = usePlayback();
    const { settings } = useAccountState();

    const desktop = useDesktop();

    const leaveFull = () => { setIsFocusLocked(false); setIsFullScreenHeld(false); };
    const onCommentClick = (post: Post) => {
        setSelectedPost(post);
        setCommentDrawerOpen(true);
        // On a big screen the comments open beside the post, which goes on playing (from full screen: it ends).
        if (desktop) leaveFull(); else setIsPaused(true);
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
    const onContextMenuClick = (post: Post) => {
        setSelectedPost(post);
        setContextMenuOpen(true);
    };
    const isMuted = isGlobalMuted;

    const isStoryMode = !!stories && stories.length > 0;
    const [currentStoryIndex, setCurrentStoryIndex] = useState(initialStoryIndex);
    const [, setStoryProgress] = useState(0);

    const containerRef = useRef<HTMLDivElement>(null);
    const panRef = useRef<HTMLImageElement>(null);
    const [containerDimensions, setContainerDimensions] = useState({
        width: typeof window !== 'undefined' ? Math.min(window.innerWidth, 480) : 0,
        height: typeof window !== 'undefined' ? window.innerHeight : 0
    });

    const {
        thread, threadAt, shownPost, hasThreadPost, goThread, threadTouch, slide, setSlide, threadFromEnd,
        galleryIndex, setGalleryIndex, panTimesRef,
    } = useThreadSwipe({ post: initialPost, isActive, enabled: !isStoryMode, containerRef, panRef, fallbackWidth: () => containerDimensions.width, stage: desktop });
    const activePost = isStoryMode ? (stories ? stories[currentStoryIndex] : null) : shownPost;

    const engagement = usePostEngagement(activePost, onQuoteClick);

    const [showHeartAnimation, setShowHeartAnimation] = useState(false);
    const [feedbackFace, setFeedbackFace] = useState<Feedback | null>(null);
    const { hidePost, openHandle: handleInTextHandleClick } = useAppActions();
    const [imageLoaded, setImageLoaded] = useState(false);
    const [aspectRatio, setAspectRatio] = useState<number | null>(null);
    const [showTutorial, setShowTutorial] = useState(false);
    const [isScrubbing, setIsScrubbing] = useState(false);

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
    const readPostsAhead = useReadPostsAhead();
    useEffect(() => {
        const author = activePost?.author?.id;
        if (!isActive || isStoryMode || !author) return;
        const timer = setTimeout(() => readPostsAhead(author), POSTS_AHEAD_MS);
        return () => clearTimeout(timer);
    }, [isActive, isStoryMode, activePost?.author?.id, readPostsAhead]);

    // Playback settings from the post menu (stored on this device, for every video).
    const playbackRate: number = isStoryMode ? 1 : (settings?.playbackRate ?? 1);
    // A big screen shows a photo whole: its card has the photo's own shape, so there is nothing to pan (owner 2026-12-25).
    const wholePhoto = desktop && !isStoryMode && !!activePost && !activePost.videoUrl && !!activePost.imageUrl;
    // Full screen on a big screen is the whole window with only the post, its light and its buttons (owner 2026-12-27, docs/specs/desktop.md).
    const isWindowFull = desktop && isFocusLocked;
    // A video too: its card has its shape, so nothing is cut (owner 2026-12-27).
    const wholeMedia = wholePhoto || (desktop && !isStoryMode && !!activePost?.videoUrl);
    const fit: 'cover' | 'contain' = wholeMedia || isWindowFull || settings?.videoFit === 'contain' ? 'contain' : (objectFit as 'cover' | 'contain');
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
        shouldRenderVideo,
        playbackRate,
        quality: settings?.videoQuality ?? 'auto',
    });
    const scrub = useVideoScrub({ videoRef, containerRef, isStoryMode, isScrubbing, setIsScrubbing, onScrubStateChange });

    /** Auto scroll: snap the feed this post is in to the next post. */
    const goToNextPost = useCallback(() => {
        const scroller = containerRef.current?.closest('.snap-y') as HTMLElement | null;
        if (!scroller) return;
        scroller.scrollBy({ top: scroller.clientHeight, behavior: 'smooth' });
    }, []);

    const isZoomed = !!usePhotoZoom();
    // Photos and text posts move on after a few seconds (videos when they end).
    useEffect(() => {
        if (!autoScroll || !isActive || isZoomed || hasVideo || isPaused || isCoveredByWarning) return;
        const timer = setTimeout(goToNextPost, AUTO_SCROLL_STILL_MS);
        return () => clearTimeout(timer);
    }, [autoScroll, isActive, isZoomed, hasVideo, isPaused, isCoveredByWarning, activePost?.id, goToNextPost]);

    // My own posts' views (owner 2026-12-26): Bluesky sends the number, and only to me.
    const showsViews = useShowsViews(!isStoryMode && (!!activePost && hasViews(activePost) || !!thread?.posts.some(hasViews)));
    const isTextOnly = activePost ? (!activePost.imageUrl && !activePost.videoUrl) : false;

    /** A double tap likes (never unlikes) and shows the big heart. */
    const handleDoubleTapLike = () => {
        if (!activePost) return;
        hapticLight();
        showHeart();
        engagement.likeOnDoubleTap();
    };
    const showHeart = () => {
        setShowHeartAnimation(true);
        setTimeout(() => setShowHeartAnimation(false), 1000);
    };
    const { isHolding, pendingPause, pressHandlers } = usePostPress({
        isActive, isPaused, isFocusLocked,
        tapToggles: !isStoryMode && !!activePost && (!!activePost.videoUrl || isTextOnly) && !isScrubbing,
        canFullScreen: !isWindowFull,
        lockAtOnce: desktop,
        tapLeaves: !desktop || wholePhoto,
        onTogglePause, onDoubleTap: handleDoubleTapLike, onSetFullScreen: setIsFullScreenHeld, onToggleFocusLock: setIsFocusLocked,
    });

    const prevImageRef = useRef(activePost?.imageUrl);
    /** The post `aspectRatio` was last set for. */
    const shapedRef = useRef<string | null>(null);
    const storyElapsedTimeRef = useRef(0);
    const lastFrameTimeRef = useRef<number | null>(null);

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
        // On a big screen CSS alone sizes it (a text post measures its own box, TextBox): measuring it here would draw
        // the post again on every step of a resize.
        if (!containerRef.current || desktop) return;
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setContainerDimensions({ width: entry.contentRect.width, height: entry.contentRect.height });
            }
        });
        observer.observe(containerRef.current);
        return () => observer.disconnect();
        // Again once the post is drawn: before that there is no element to measure.
    }, [!!activePost, desktop]);

    // Before the post is painted (a layout effect): a thread's next photo, already loaded beside it while sliding,
    // must not be drawn hidden or at the last post's shape for a frame and fade in again — it "blinked" (owner 2026-12-17).
    // (The like / repost counts and the folded words reset the same way, in usePostEngagement and PostInfo.)
    useLayoutEffect(() => {
        if (!activePost) return;
        scrub.setVideoProgress(0);
        // A photo already loaded (from the cache, before this ran) keeps the shape it was read with.
        const shown = panRef.current;
        const loadedShape = shown?.complete && shown.naturalWidth && shown.src === photoSrc ? shown.naturalWidth / shown.naturalHeight : null;
        shapedRef.current = activePost.id;
        setAspectRatio(loadedShape || (desktop && activePost.images ? shapeOf(activePost, threadFromEnd ? -1 : 1) : activePost.aspectRatio) || null);
        if (activePost.imageUrl !== prevImageRef.current) {
            setImageLoaded(!!photoSrc && loadedSrcs.has(photoSrc));
            prevImageRef.current = activePost.imageUrl;
        }
    }, [activePost?.id]);

    // Big screens: a video with no declared shape has its first picture's, known before it is reached.
    const shapelessCover = desktop && activePost?.videoUrl && !activePost.aspectRatio ? activePost.imageUrl : undefined;
    useEffect(() => {
        if (!shapelessCover || srcShapes.has(shapelessCover)) return;
        const img = new Image();
        img.onload = () => { rememberPhoto(img); setAspectRatio((now) => now ?? srcShapes.get(shapelessCover) ?? null); };
        img.src = shapelessCover;
        return () => { img.onload = null; };
    }, [shapelessCover]);

    // ── Stories (the ⚡ menu; Bluesky has none today; kept for now, owner 2026-12-14) ──
    useEffect(() => {
        if (isActive && isStoryMode) {
            setCurrentStoryIndex(initialStoryIndex);
            setStoryProgress(0);
            storyElapsedTimeRef.current = 0;
        }
    }, [initialStoryIndex, isActive, isStoryMode]);

    const handleNextStory = () => {
        if (!isStoryMode || !stories) return;
        if (currentStoryIndex < stories.length - 1) {
            setCurrentStoryIndex(prev => prev + 1);
            setStoryProgress(0);
            storyElapsedTimeRef.current = 0;
            lastFrameTimeRef.current = null;
        } else {
            onStoryComplete?.();
        }
    };
    useEffect(() => {
        if (!activePost) return;
        let animationFrameId: number;
        if (isActive && isStoryMode && !isPaused && !isHolding) {
            const animate = (time: number) => {
                if (lastFrameTimeRef.current === null) { lastFrameTimeRef.current = time; }
                const delta = time - lastFrameTimeRef.current;
                lastFrameTimeRef.current = time;
                const video = videoRef.current;
                if (activePost.videoUrl) {
                    if (video && video.duration > 0) {
                        setStoryProgress((video.currentTime / video.duration) * 100);
                    }
                } else {
                    storyElapsedTimeRef.current += delta;
                    const progress = Math.min((storyElapsedTimeRef.current / STORY_DURATION) * 100, 100);
                    setStoryProgress(progress);
                    if (progress >= 100) { handleNextStory(); return; }
                }
                animationFrameId = requestAnimationFrame(animate);
            };
            animationFrameId = requestAnimationFrame(animate);
        } else {
            lastFrameTimeRef.current = null;
        }
        return () => { if (animationFrameId) cancelAnimationFrame(animationFrameId); };
    }, [isActive, isStoryMode, isPaused, isHolding, currentStoryIndex, activePost?.videoUrl]);
    const handlePrevStory = () => {
        if (!isStoryMode || !stories) return;
        if (currentStoryIndex > 0) {
            setCurrentStoryIndex(prev => prev - 1);
            setStoryProgress(0);
            storyElapsedTimeRef.current = 0;
            lastFrameTimeRef.current = null;
        } else {
            onStoryPrevUser?.();
        }
    };
    const handleStoryTap = (e: React.MouseEvent, direction: 'NEXT' | 'PREV') => {
        e.stopPropagation();
        if (direction === 'NEXT') handleNextStory(); else handlePrevStory();
    };

    const handleVideoEnded = () => {
        if (isStoryMode) { handleNextStory(); } else if (autoScroll && isActive) { goToNextPost(); }
    };
    const handleInTextTagClick = (tag: string) => { onTagClick?.(tag, activePost?.author); };
    const handleVideoMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
        const v = e.currentTarget;
        if (v.videoWidth && v.videoHeight) setAspectRatio(v.videoWidth / v.videoHeight);
    };
    // A carousel tells the shape of the photo on screen itself (onActiveShape), not only the first one's.
    const handleGalleryLoad = () => setImageLoaded(true);
    const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        rememberPhoto(e.currentTarget);
        setImageLoaded(true);
        const img = e.currentTarget;
        if (img.naturalWidth && img.naturalHeight) setAspectRatio(img.naturalWidth / img.naturalHeight);
    };

    /** Going in or out of full screen now, on this same post (`FullScreen.moves`). */
    const focusedNow = isHolding || isFocusLocked;
    const focusMoveRef = useRef({ on: focusedNow, id: activePost?.id, until: 0 });
    if (focusMoveRef.current.id !== activePost?.id) focusMoveRef.current = { on: focusedNow, id: activePost?.id, until: 0 };
    else if (focusMoveRef.current.on !== focusedNow) focusMoveRef.current = { on: focusedNow, id: activePost?.id, until: performance.now() + FOCUS_MS + 200 };

    // Big screens: what the glow, the comments and the keyboard need of the post on screen (utils/desktop.ts).
    const galleryStepRef = useRef<((dir: 1 | -1) => void) | null>(null);
    const stageStepRef = useRef<((dir: 1 | -1) => void) | null>(null);
    const photoCount = activePost?.images && activePost.images.length > 1 ? activePost.images.length : 0;
    const photoAhead = (dir: 1 | -1) => galleryIndex + dir >= 0 && galleryIndex + dir < photoCount;
    const canGoSide = (dir: 1 | -1) => photoAhead(dir) || hasThreadPost(dir);
    const goSide = (dir: 1 | -1) => { if (photoAhead(dir)) galleryStepRef.current?.(dir); else goThread(dir); };
    const togglePauseHere = () => { if (activePost?.videoUrl || isTextOnly) onTogglePause(); };
    const press = {
        goSide, togglePauseHere,
        zoom: (at?: { x: number; y: number }) => {
            const src = !activePost || activePost.videoUrl || isCoveredByWarning ? undefined : photoCount ? activePost.images![galleryIndex] : activePost.imageUrl;
            if (src) setPhotoZoom({ src, alt: activePost!.imageAlts?.[photoCount ? galleryIndex : 0], at });
        },
        // The heart as with a double click; taking a like back has none.
        like: () => { if (!engagement.liked) showHeart(); engagement.handleToggleLike(); },
        feedback: async (kind: Feedback['kind']) => {
            if (!activePost || feedbackFace) return;
            // The same rule as in the post menu: only a feed that listens, never one's own post.
            if (activePost.author.id === agent.did || !(await feedTakesFeedback(activePost.feedOrigin).catch(() => false))) {
                notify(activePost.author.id === agent.did ? 'It isn\'t for your own posts' : 'This feed isn\'t taking “more / less like this”', 'CircleAlert');
                return;
            }
            askFeedFor(kind, activePost);
            setFeedbackFace(pickFace(kind));
            setTimeout(() => {
                setFeedbackFace(null);
                if (kind === 'less') hidePost(activePost.id);
            }, FACE_MS);
        },
        comments: () => { if (activePost) onCommentClick(activePost); },
        repost: () => { if (engagement.showRepostConfirmation) engagement.closeRepostConfirmation(); else engagement.handleToggleRepost(); },
        share: () => { if (activePost) onShareClick(activePost); },
        menu: () => { if (activePost) onContextMenuClick(activePost); },
    };
    const controlsRef = useRef(press);
    controlsRef.current = press;
    useEffect(() => {
        if (!desktop || !isActive || !activePost) return;
        const me = {
            post: activePost,
            step: (dir: 1 | -1) => stageStepRef.current?.(dir),
            side: (dir: 1 | -1) => controlsRef.current.goSide(dir),
            togglePause: () => controlsRef.current.togglePauseHere(),
            zoom: () => controlsRef.current.zoom(),
            video: () => (activePost.videoUrl ? videoRef.current : null),
            like: () => { controlsRef.current.like(); },
            comments: () => controlsRef.current.comments(),
            repost: () => controlsRef.current.repost(),
            share: () => controlsRef.current.share(),
            menu: () => controlsRef.current.menu(),
            feedback: (kind: Feedback['kind']) => { void controlsRef.current.feedback(kind); },
        };
        setPostOnScreen(me);
        return () => { if (getPostOnScreen() === me) setPostOnScreen(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [desktop, isActive, activePost?.id]);

    // What is behind the phone's status bar goes on with the post's top: the picture on screen, or a text post's colour.
    const topPicture = photoCount ? feedImageSrc(activePost!.images![galleryIndex], activePost!.imageThumbs?.[galleryIndex], activePost!.imageRatios?.[galleryIndex], fit) : photoSrc;
    useGivePostLight(!isActive || desktop ? undefined
        : isCoveredByWarning || (!topPicture && !isTextOnly) ? { colour: '#1b1b1f' }
        : isTextOnly || !topPicture ? { colour: textBackgroundFor(settings?.textBackground).color }
        : { picture: topPicture, isWhole: fit === 'contain', width: Math.round(containerDimensions.width), height: Math.round(containerDimensions.height) });

    if (!activePost) return null;

    const isFocused = isHolding || isFocusLocked;
    /** The phone's full screen: the picture in a box with a coloured light around it. */
    const isBoxed = isFocused && !desktop;
    const shouldHideOverlay = hideOverlay || isFocused || isScrubbing;
    const shouldHideControls = hideOverlay || isBoxed || isScrubbing;

    const currentAR = aspectRatio || (isTextOnly ? TEXT_SHAPE : UNKNOWN_SHAPE);
    const full: FullScreen = { screen: containerDimensions, on: isBoxed, moves: performance.now() < focusMoveRef.current.until };
    /** Full screen around a middle (phones; FullBox.tsx). Owner 2026-12-13: photos flickered going in and out, because
     *  phones can't keep up with layers that change size on every frame; so a photo of a known shape is only scaled. */
    const boxed = (middle: React.ReactNode, shape: number, whole: boolean) => desktop ? middle : <FullBox shape={shape} full={full} whole={whole}>{middle}</FullBox>;

    // Big screens: the card has its photo's or video's own shape; a text post is always wide, also in a thread (owner
    // 2026-12-26: it reads better). The author and words are always over it (owner 2026-12-25), so it never gets too
    // thin for them: a very long picture has black at its sides. While a thread slides it already takes the next one's.
    const nextUp = desktop && slide.to && thread ? thread.posts[threadAt + slide.to] : null;
    const stageShape = nextUp ? shapeOf(nextUp, slide.to!)
        : !isTextOnly && shapedRef.current === activePost.id && aspectRatio ? stageLimits(aspectRatio) : shapeOf(activePost, threadFromEnd ? -1 : 1);
    const isWideText = nextUp ? !nextUp.imageUrl && !nextUp.videoUrl : isTextOnly;

    /** A text post's middle (also a thread's neighbour post): its words as big as fit, in the style chosen in
     *  Settings (owner 2026-12-15, docs/specs/feed.md "Text-only posts"). Under them: the author line, and the
     *  quoted post's card when it quotes one. */
    const textCard = (p: Post, live: boolean) => desktop
        ? <TextBox>{(w, h) => words(p, live, w, h)}</TextBox> : words(p, live, containerDimensions.width, containerDimensions.height);
    const words = (p: Post, live: boolean, width: number, height: number) => (
        <TextPostCard
            post={quotesWordsOnly(p) ? { ...p, text: p.quotedPost!.text, facets: p.quotedPost!.facets, langs: p.quotedPost!.langs, tags: p.quotedPost!.tags } : p}
            live={live}
            textStyle={settings?.textStyle ?? 'sans'}
            align={settings?.textAlign ?? 'left'}
            fontFamily={settings?.textFonts?.[settings?.textStyle ?? 'sans']}
            textSize={settings?.textSize ?? 'fill'}
            lineSpacing={settings?.textLineSpacing ?? 'normal'}
            background={settings?.textBackground}
            width={width}
            height={height}
            bottom={TEXT_POST_BOTTOM + bottomOffset + quoteRoom(p) + (showsViews && hasViews(p) ? VIEWS_ROOM : 0)}
            focus={!isFocused || (desktop && !live) ? null : desktop ? { w: width, h: height } : fullBox(live ? currentAR : TEXT_SHAPE, containerDimensions)}
            onHandleClick={live ? handleInTextHandleClick : undefined}
            onTagClick={live ? handleInTextTagClick : undefined}
        />
    );
    const slideTransition = slide.animate ? `transform ${desktop ? STAGE_MOVE_MS : THREAD_SLIDE_MS}ms ${FOCUS_EASE}` : 'none';
    // Only while a thread slides: at rest the middle has no transform at all. On Android a video inside a
    // transformed layer stopped drawing (it froze, then wouldn't play) and the full screen card flickered and
    // showed see-through patches (owner 2026-12-16).
    const sliding = slide.x !== 0 || slide.animate || !!slide.ready;
    /** Where the post `dir` places from this one goes. By parts of the box where it changes width meanwhile. */
    const slideTo = (dir: number) => slide.to ? `translateX(${(dir - slide.to) * 100}%)` : slideAt(dir, slide.x);
    /** A thread's previous / next post beside this one while it slides: only its middle (photo, video's first frame,
     *  or text card), as it will show once it settles — the same picture, so it is already loaded then. */
    const threadPeek = (p: Post, dir: 1 | -1) => {
        const keep = (e: React.SyntheticEvent<HTMLImageElement>) => rememberPhoto(e.currentTarget);
        if (p.videoUrl) return boxed(p.imageUrl ? <img src={p.imageUrl} alt="" className={`block w-full h-full object-${fit}`} /> : <div className="w-full h-full bg-zinc-900" />, p.aspectRatio || UNKNOWN_SHAPE, false);
        if (!p.imageUrl) return boxed(textCard(p, false), TEXT_SHAPE, false);
        // A carousel comes in on its first photo (its last, going back), whose pan starts from the beginning.
        const many = p.images && p.images.length > 1, i = dir === 1 ? 0 : (p.images?.length ?? 1) - 1;
        const src = many ? feedImageSrc(p.images![i], p.imageThumbs?.[i], p.imageRatios?.[i], fit) : feedImageSrc(p.imageUrl, p.thumbUrl, p.aspectRatio, fit);
        const shape = srcShapes.get(src) ?? (many ? p.imageRatios?.[i] : p.aspectRatio);
        return boxed(
            <PhotoFrame key={src} src={src} shape={shape} fit={fit} full={desktop ? undefined : full} panMs={many ? 0 : panTimesRef.current.get(p.id) ?? 0} onLoad={keep} />,
            shape || UNKNOWN_SHAPE, !!shape,
        );
    };

    /** The post's middle: its video, carousel, photo or text card. */
    const isGallery = !activePost.videoUrl && !!activePost.images && activePost.images.length > 1;
    const media = activePost.videoUrl ? (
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
                onTimeUpdate={scrub.handleTimeUpdate}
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
            full={desktop ? undefined : full}
            onImageLoad={handleGalleryLoad}
            onActiveShape={setAspectRatio}
            fit={fit}
            counterInHeader={galleryCounterInHeader || desktop}
            passEdges={!!thread && thread.posts.length > 1}
            hideCounter={!!thread}
            onIndexChange={setGalleryIndex}
            stepRef={galleryStepRef}
            startAtEnd={!!thread && threadFromEnd}
        />
    ) : activePost.imageUrl ? (
        <PhotoFrame
            // Its own element per thread post, so each one has its own pan (carried on from
            // where it was left, `panTimesRef`), like a carousel's photos.
            key={activePost.id}
            main
            imgRef={panRef}
            src={photoSrc}
            alt={activePost.imageAlts?.[0] || `Post by ${activePost.author.displayName}`}
            shape={aspectRatio}
            fit={fit}
            full={desktop ? undefined : full}
            pans={isActive}
            panMs={panTimesRef.current.get(activePost.id) ?? 0}
            shown={photoShown}
            eager={isActive || desktop}
            onLoad={handleImageLoad}
        />
    ) : textCard(activePost, isActive);

    const actions = (
        <PostActions
            activePost={activePost}
            // On a big screen they stay in full screen (owner 2026-12-27).
            shouldHideOverlay={shouldHideControls}
            isStoryMode={isStoryMode}
            liked={engagement.liked}
            likesCount={engagement.likesCount}
            reposted={engagement.reposted}
            repostsCount={engagement.repostsCount}
            onContextMenuClick={(post) => onContextMenuClick(post)}
            onToggleLike={engagement.handleToggleLike}
            onToggleRepost={engagement.handleToggleRepost}
            onCommentClick={(post) => onCommentClick(post)}
            onShareClick={(post) => onShareClick(post)}
            bottomOffset={bottomOffset}
        />
    );
    const info = (
        <PostInfo
            post={activePost} isActive={isActive} isNearActive={isNearActive} isStoryMode={isStoryMode} isTextOnly={isTextOnly}
            hidden={shouldHideOverlay} bottomOffset={bottomOffset} showsViews={showsViews && hasViews(activePost)}
            onUserClick={onUserClick} onHandleClick={handleInTextHandleClick} onTagClick={handleInTextTagClick}
        />
    );
    const card = (
        // Each post covers its own top 1 px with a black strip (data-edge): on
        // phones the feed's height is not a whole number of screen pixels, so the
        // next post's first row used to show as a line under this one, near the
        // timeline. Not clip-path: that made phones repaint the whole post on every
        // frame of the full screen animation, which flickered.
        <div ref={containerRef} data-active={isActive || undefined} data-paused={isPaused || undefined} data-no-tab-swipe={thread ? true : undefined} {...threadTouch} style={{ containerType: 'size' }} className={`relative w-full h-full ${desktop ? '' : 'snap-start snap-stop-always'} bg-black desk:bg-transparent overflow-hidden flex-shrink-0 will-change-transform`}>
            <div aria-hidden="true" data-edge className="absolute top-0 left-0 right-0 h-px desk:hidden bg-black z-[80] pointer-events-none" />
            <div className={`absolute inset-0 z-0 bg-black desk:bg-transparent transition-opacity duration-[500ms] cubic-bezier(0.32, 0.72, 0, 1) ${isFocused ? 'opacity-100' : 'opacity-0'}`} />

            {isStoryMode && !isFocused && (
                <>
                    <div className="absolute top-[calc(64px+var(--sat))] bottom-0 left-0 w-[15%] z-40" onClick={(e) => handleStoryTap(e, 'PREV')} />
                    <div className="absolute top-[calc(64px+var(--sat))] bottom-0 right-0 w-[15%] z-40" onClick={(e) => handleStoryTap(e, 'NEXT')} />
                    <div className="absolute top-[calc(64px+var(--sat))] bottom-0 left-[15%] right-[15%] z-40" onClick={(e) => { e.stopPropagation(); onTogglePause(); }} />
                </>
            )}

            {showTutorial && <SwipeHint />}

            <div
                className={`absolute inset-0 flex items-center justify-center cursor-pointer select-none bg-black desk:bg-transparent`}
                {...pressHandlers}
                onContextMenu={(e) => e.preventDefault()}
            >
                {/* Nothing here changes size in full screen: each middle has its own box and light (`boxed`). */}
                <div className="relative z-10 overflow-hidden flex items-center justify-center w-full h-full will-change-transform">
                    {/* A thread's neighbour posts, beside this one while it slides (only their middle). */}
                    {thread && thread.posts.length > 1 && isActive && ([-1, 1] as const).map((dir) => hasThreadPost(dir) && (
                        <div key={`${thread.posts[threadAt + dir].id}`} aria-hidden="true" data-thread-peek={dir} className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden"
                            style={sliding ? { transform: slideTo(dir), transition: slideTransition } : { left: `${dir * 100}%`, right: `${-dir * 100}%` }}>
                            {threadPeek(thread.posts[threadAt + dir], dir)}
                        </div>
                    ))}
                    {/* Clipped at its edges in a thread (owner 2026-12-16): a photo wider than the screen pans
                        inside it, and while sliding to the next post the rest of it showed, moving on its own. */}
                    <div data-thread-slide className={`absolute inset-0 flex items-center justify-center ${thread ? 'overflow-hidden' : ''}`} style={thread && sliding ? { transform: slideTo(0), transition: slideTransition } : undefined}
                        onTransitionEnd={(e) => { if (e.target === e.currentTarget && slide.x === 0 && slide.animate) setSlide({ x: 0, animate: false }); }}>
                        {isGallery ? media : boxed(media, currentAR, !!activePost.imageUrl && !activePost.videoUrl && !!aspectRatio)}
                    </div>
                </div>
            </div>

            {thread && (
                <CounterPill
                    posts={thread.posts.length} postIndex={threadAt} className="z-[55]"
                    photos={activePost.images && activePost.images.length > 1 ? activePost.images.length : 0} photoIndex={galleryIndex}
                    inHeader={galleryCounterInHeader || desktop} isHidden={isBoxed}
                />
            )}

            {isCoveredByWarning && <ContentWarningCover warning={activePost.contentWarning!} onShow={() => setRevealedWarningFor(activePost.id)} />}

            {showHeartAnimation && <HeartBurst />}
            {feedbackFace && <FeedbackFace {...feedbackFace} className="inset-0 items-center z-30" />}

            {/* Not over a text post's words (they end above the author line; the shade greyed their last lines). */}
            {/* The bottom shade, one and the same on every post, text posts too (owner 2026-12-17: the shorter one
                text posts had ended in a hard edge). */}
            <div data-bottom-shade className={`absolute bottom-0 left-0 right-0 h-1/3 ${isTextOnly ? 'desk:h-[120px]' : 'desk:h-[max(34%,min(100%,210px))]'} bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none z-40 transition-opacity duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${shouldHideOverlay ? 'opacity-0' : 'opacity-100'}`} />

            <div className={`absolute inset-0 pointer-events-none z-50 transition-opacity duration-200 ${shouldHideControls ? 'opacity-0' : 'opacity-100'}`}>
                {activePost.videoUrl && (isPaused || pendingPause) && (
                    <PausedControls hidden={shouldHideControls} isMuted={isMuted} onPlay={onTogglePause} onToggleMute={() => setIsGlobalMuted(!isGlobalMuted)} />
                )}

                {!desktop && actions}
                {!isWindowFull && info}
            </div>

            {!isStoryMode && activePost.videoUrl && (
                <VideoTimeBar
                    barRef={scrub.progressContainerRef} video={videoRef.current} progress={scrub.videoProgress}
                    isScrubbing={isScrubbing} tooltipX={scrub.scrubTooltipX} isFocused={isBoxed} bottomOffset={bottomOffset}
                    onScrubStart={scrub.handleScrubStart}
                    preview={desktop && isActive && !isCoveredByWarning ? { src: activePost.videoUrl, poster: activePost.imageUrl, shape: currentAR } : undefined}
                />
            )}

            <RepostConfirm
                isOpen={engagement.showRepostConfirmation}
                onClose={engagement.closeRepostConfirmation}
                onRepost={engagement.confirmRepost}
                onQuote={() => { if (desktop) leaveFull(); engagement.handleQuote(); }}
            />
        </div>
    );
    return desktop
        ? <PostStage shape={stageShape} maxWidth={isWideText ? TEXT_CARD_WIDTH : undefined} isActive={isActive} actions={actions} stepRef={stageStepRef}
            onZoom={!activePost.videoUrl && !!activePost.imageUrl && !isCoveredByWarning ? press.zoom : undefined}
            side={photoCount > 1 || (thread && thread.posts.length > 1) ? { canGo: canGoSide, onGo: goSide } : undefined}>{card}</PostStage>
        : card;
};

export default React.memo(FeedItem);
