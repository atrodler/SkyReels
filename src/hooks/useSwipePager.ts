import { useEffect } from 'react';
import type { RefObject } from 'react';
import { isDesktop } from '../utils/desktop';
import {
    FEED_SWIPE_DURATION_MS, FEED_SWIPE_MIN_DURATION_MS, FEED_SWIPE_FLICK_VELOCITY, FEED_SWIPE_DISTANCE_RATIO, SWIPE_SLOP_PX,
} from '../config';

const IGNORED = '.progress-bar-container, [data-no-swipe]';
/** Only the end of the gesture counts as its speed (ms). */
const VELOCITY_WINDOW_MS = 80;

interface Drag {
    id: number;
    x: number;
    y: number;
    startTop: number;
    page: number;
    /** Scroll position of each post. Filled in when the drag starts. */
    tops: number[] | null;
    samples: { t: number; y: number }[];
}

/**
 * Moves a vertical, full-screen feed one post per swipe.
 *
 * Browsers don't let us change how long scroll-snap takes, so for TOUCH we turn
 * it off during the gesture and animate the last part ourselves. A new swipe
 * can start before the previous one ends. Mouse wheel, keyboard and
 * programmatic scrolling still use the browser's scroll-snap.
 *
 * `enabled` must be true only while the element is mounted. `place`: another value when the element is a new one.
 */
export const useSwipePager = (ref: RefObject<HTMLElement | null>, enabled: boolean, place?: unknown) => {
    // Big screens: the post on screen stays when the feed changes height (full screen, a resized window). It kept its
    // scroll in pixels, which in a taller feed is an earlier post, and that one played (owner 2026-12-27).
    useEffect(() => {
        const el = ref.current;
        if (!enabled || !el) return;
        let height = el.clientHeight;
        let at = height ? Math.round(el.scrollTop / height) : 0;
        const keep = () => {
            const now = el.clientHeight;
            if (!now || now === height) return false;
            height = now;
            if (isDesktop()) el.scrollTop = at * now;
            return true;
        };
        // Before the feed's own handler, which reads the post from the scroll and the height.
        const onScroll = (e: Event) => { if (e.target === el && !keep() && height) at = Math.round(el.scrollTop / height); };
        window.addEventListener('scroll', onScroll, true);
        const observer = new ResizeObserver(() => { keep(); });
        observer.observe(el);
        return () => { window.removeEventListener('scroll', onScroll, true); observer.disconnect(); };
    }, [ref, enabled, place]);

    useEffect(() => {
        const el = ref.current as HTMLElement | null;
        if (!enabled || !el) return;

        let drag: Drag | null = null;
        let frame = 0;
        /** Post we are moving towards, while the animation runs. */
        let animatingTo: number | null = null;

        const previousTouchAction = el.style.touchAction;
        // Otherwise the browser takes over the gesture and cancels our events.
        el.style.touchAction = 'none';

        const getTops = () => {
            const posts = Array.from(el.children as HTMLCollectionOf<HTMLElement>)
                .filter((child) => child.offsetHeight >= el.clientHeight / 2); // skips spinners
            const maxTop = el.scrollHeight - el.clientHeight;
            return posts.map((post) => Math.min(post.offsetTop - posts[0].offsetTop, maxTop));
        };

        const nearest = (tops: number[], top: number) => tops.reduce(
            (best, value, i) => (Math.abs(value - top) < Math.abs(tops[best] - top) ? i : best), 0);

        const stopAnimation = () => {
            cancelAnimationFrame(frame);
            animatingTo = null;
        };

        const finish = () => {
            stopAnimation();
            el.style.scrollSnapType = '';
        };

        const animateTo = (page: number, tops: number[]) => {
            cancelAnimationFrame(frame);
            const from = el.scrollTop;
            const distance = tops[page] - from;
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (Math.abs(distance) < 1 || reduceMotion) {
                el.scrollTop = tops[page];
                finish();
                return;
            }

            animatingTo = page;
            const duration = Math.max(
                FEED_SWIPE_MIN_DURATION_MS,
                FEED_SWIPE_DURATION_MS * Math.min(Math.abs(distance) / el.clientHeight, 1),
            );
            const start = performance.now();
            let expected = from;
            const step = (now: number) => {
                // Something else moved the feed (e.g. switching feeds): let it.
                if (Math.abs(el.scrollTop - expected) > 2) { finish(); return; }
                const progress = Math.min(Math.max(now - start, 0) / duration, 1);
                el.scrollTop = from + distance * (1 - Math.pow(1 - progress, 3));
                expected = el.scrollTop;
                if (progress < 1) frame = requestAnimationFrame(step);
                else finish();
            };
            frame = requestAnimationFrame(step);
        };

        const onPointerDown = (e: PointerEvent) => {
            if (e.pointerType === 'mouse') return;
            if (drag) { onPointerEnd(e, true); return; } // second finger
            if (!e.isPrimary || (e.target as Element).closest(IGNORED)) return;

            // Mid-animation, count from its destination: quick swipes add up.
            const page = animatingTo;
            const tops = page === null ? null : getTops();
            stopAnimation();
            drag = {
                id: e.pointerId, x: e.clientX, y: e.clientY,
                startTop: el.scrollTop, page: page ?? 0, tops,
                samples: [{ t: e.timeStamp, y: e.clientY }],
            };
        };

        let isDragging = false;

        const onPointerMove = (e: PointerEvent) => {
            if (!drag || e.pointerId !== drag.id) return;
            if (!isDragging) {
                const dx = Math.abs(e.clientX - drag.x);
                const dy = Math.abs(e.clientY - drag.y);
                if (Math.max(dx, dy) < SWIPE_SLOP_PX) return;
                if (dx > dy) { onPointerEnd(e, true); return; } // horizontal: not ours
                if (!drag.tops) {
                    drag.tops = getTops();
                    drag.page = nearest(drag.tops, el.scrollTop);
                }
                if (drag.tops.length === 0) { drag = null; return; }
                isDragging = true;
                // Discount only the slop, to avoid a jump. Never start from the current
                // point: a busy phone can deliver a whole flick as a single move.
                drag.y += Math.sign(e.clientY - drag.y) * SWIPE_SLOP_PX;
                drag.startTop = el.scrollTop;
                el.style.scrollSnapType = 'none';
                // Also makes the post receive `pointerleave`, which cancels its
                // hold, tap and double tap, as the browser's own scroll does.
                try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
            }

            const { tops, page } = drag;
            const min = tops![Math.max(page - 1, 0)];
            const max = tops![Math.min(page + 1, tops!.length - 1)];
            el.scrollTop = Math.min(Math.max(drag.startTop - (e.clientY - drag.y), min), max);

            drag.samples.push({ t: e.timeStamp, y: e.clientY });
            while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > VELOCITY_WINDOW_MS) drag.samples.shift();
        };

        const onPointerEnd = (e: PointerEvent, cancelled = false) => {
            if (!drag || (!cancelled && e.pointerId !== drag.id)) return;
            const { tops, page, samples, y: startY } = drag;
            const wasDragging = isDragging;
            drag = null;
            isDragging = false;

            if (!wasDragging) {
                // A touch that only stopped an animation: complete it.
                if (tops) animateTo(Math.min(page, tops.length - 1), tops);
                return;
            }

            const first = samples[0];
            const last = samples[samples.length - 1];
            const isRecent = e.timeStamp - last.t < VELOCITY_WINDOW_MS && last.t > first.t;
            // Positive = towards the next post, same sign as `moved`.
            const velocity = isRecent && !cancelled ? (first.y - last.y) / (last.t - first.t) : 0;
            // Towards the next post is positive, like `velocity`.
            const fingerMoved = startY - last.y;

            let direction = 0;
            if (Math.abs(velocity) >= FEED_SWIPE_FLICK_VELOCITY) {
                // Reversing before releasing means staying on the post.
                if (Math.sign(velocity) === Math.sign(fingerMoved)) direction = Math.sign(velocity);
            } else if (Math.abs(fingerMoved) > el.clientHeight * FEED_SWIPE_DISTANCE_RATIO) {
                direction = Math.sign(fingerMoved);
            }
            // Both rules use the finger, not the position: after interrupting an
            // animation the feed has not reached `page` yet, and its position
            // would point to the post we were leaving.
            animateTo(Math.min(Math.max(page + direction, 0), tops!.length - 1), tops!);
        };

        const onPointerUp = (e: PointerEvent) => onPointerEnd(e);
        const onPointerCancel = (e: PointerEvent) => {
            if (drag && e.pointerId === drag.id) onPointerEnd(e, true);
        };

        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('pointermove', onPointerMove);
        el.addEventListener('pointerup', onPointerUp);
        el.addEventListener('pointercancel', onPointerCancel);
        return () => {
            el.removeEventListener('pointerdown', onPointerDown);
            el.removeEventListener('pointermove', onPointerMove);
            el.removeEventListener('pointerup', onPointerUp);
            el.removeEventListener('pointercancel', onPointerCancel);
            finish();
            el.style.touchAction = previousTouchAction;
        };
    }, [ref, enabled, place]);
};
