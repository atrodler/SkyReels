import { useState, useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Post } from '../types';
import { useSelfThreadQuery } from './useQueries';
import { useStoreSetters } from '../store/useAppStore';
import { SWIPE_SLOP_PX } from '../config';
import { STAGE_MOVE_MS, THREAD_SLIDE_MS } from '../components/feed/postLayout';

/** Where the post `dir` places from the one on screen is, with the finger at `x`. */
export const slideAt = (dir: number, x: number) => dir ? `translateX(calc(${dir * 100}% + ${x}px))` : `translateX(${x}px)`;

/**
 * A thread one person wrote as several posts (owner 2026-12-15): swiping sideways moves through its posts, like a
 * carousel — the text, the media, the counts and the comments are the shown post's. `threadIndex` null = the post
 * the feed gave (kept as it came: its repost line, its feed context).
 *
 * Sideways swipe (option "B"): only the post's middle — its photo, video or text card — follows the finger, with the
 * next / previous post's beside it; the pill, the buttons and the description stay where they are and only change to
 * the new post's when it settles. A gallery swipes its photos first and leaves the swipe past its first / last photo
 * to the post (`passEdges`).
 */
export function useThreadSwipe({ post, isActive, containerRef, panRef, fallbackWidth, stage }: {
    post: Post;
    isActive: boolean;
    containerRef: RefObject<HTMLDivElement | null>;
    /** The photo on screen, whose slow pan is remembered per post. */
    panRef: RefObject<HTMLImageElement | null>;
    fallbackWidth: () => number;
    /** A big screen: the post's box changes shape with the slide, so it is measured in parts of the box (`slide.to`). */
    stage: boolean;
}) {
    const { setIsPaused, setIsUserPaused } = useStoreSetters();
    const { data: thread } = useSelfThreadQuery(post, isActive);
    const [threadIndex, setThreadIndex] = useState<number | null>(null);
    useEffect(() => setThreadIndex(null), [post.id]);
    const threadAt = thread ? (threadIndex ?? thread.index) : 0;
    /** The post shown: the thread's post the user moved to, else the one the feed gave. */
    const shownPost = thread && threadAt !== thread.index ? thread.posts[threadAt] : post;

    const [threadFromEnd, setThreadFromEnd] = useState(false);
    const [slide, setSlide] = useState<{ x: number; animate: boolean; ready?: boolean; to?: 1 | -1 }>({ x: 0, animate: false });
    const slidingRef = useRef(false);
    const slideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => { if (slideTimerRef.current) clearTimeout(slideTimerRef.current); }, []);
    const hasThreadPost = (dir: 1 | -1) => !!thread && threadAt + dir >= 0 && threadAt + dir < thread.posts.length;
    // Where each thread post's photo was in its slow pan, so coming back carries on from there (like a carousel).
    const panTimesRef = useRef(new Map<string, number>());
    const savePan = () => {
        const pan = panRef.current?.getAnimations?.()[0], t = pan?.currentTime;
        // Its clock starts at 0 each time; where it started from is its (negative) delay.
        if (shownPost && typeof t === 'number') panTimesRef.current.set(shownPost.id, t - (pan?.effect?.getTiming().delay ?? 0));
    };
    // The photo shown in a thread post's gallery, for the one pill (thread + photos) the post draws itself.
    const [galleryIndex, setGalleryIndex] = useState(0);
    const goThread = (dir: 1 | -1) => {
        if (!thread || slidingRef.current || !hasThreadPost(dir)) return false;
        slidingRef.current = true;
        // The neighbour goes to its starting place first: the slide needs somewhere to start from.
        if (stage && slide.x === 0) { flushSync(() => setSlide({ x: 0, animate: false, ready: true })); void containerRef.current?.offsetWidth; }
        setSlide({ to: stage ? dir : undefined, x: -dir * (containerRef.current?.clientWidth || fallbackWidth()), animate: true });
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
        }, stage ? STAGE_MOVE_MS : THREAD_SLIDE_MS);
        return true;
    };
    const threadTouchRef = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; dx: number; moved?: boolean } | null>(null);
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
            const x = hasThreadPost(dx < 0 ? 1 : -1) ? dx : dx * 0.25;
            if (!t.moved) { t.moved = true; setSlide({ x, animate: false }); return; }
            // Then straight on the elements: drawing the whole post again at each step of the finger was heavy
            // (owner 2026-12-29). Letting go, `setSlide` takes over from where they are.
            containerRef.current?.querySelectorAll<HTMLElement>('[data-thread-slide], [data-thread-peek]').forEach((el) => {
                el.style.transform = slideAt(Number(el.dataset.threadPeek ?? 0), x);
            });
        },
        onTouchEnd: () => {
            const t = threadTouchRef.current;
            threadTouchRef.current = null;
            if (t?.axis !== 'x') return;
            if (!(Math.abs(t.dx) > 60 && goThread(t.dx < 0 ? 1 : -1))) setSlide({ x: 0, animate: t.dx !== 0 });
        },
    } : {};

    return {
        thread, threadAt, shownPost, hasThreadPost, goThread, threadTouch, slide, setSlide, threadFromEnd,
        galleryIndex, setGalleryIndex, panTimesRef,
    };
}
