import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { FEED_SWIPE_FLICK_VELOCITY, FEED_SWIPE_DISTANCE_RATIO, SWIPE_SLOP_PX } from '../config';

/** Touches that start here are left alone: they have their own horizontal
 *  gesture (photo galleries, the video progress bar...). */
const IGNORED = '.progress-bar-container, [data-no-swipe], [data-no-tab-swipe], input, textarea';
const ROOT_CLASS = 'tab-swipe-root';
const STRIPS = '.overflow-x-auto, .overflow-x-scroll';
const ensureTouchActionStyle = () => {
    if (document.getElementById('tab-swipe-style')) return;
    const style = document.createElement('style');
    style.id = 'tab-swipe-style';
    // Only strips INSIDE the pager count: the pager itself is one too.
    const strip = `.${ROOT_CLASS} :is(${STRIPS})`;
    style.textContent = `.${ROOT_CLASS}, .${ROOT_CLASS} :not(${strip}, ${strip} *) { touch-action: pan-y; }`;
    document.head.appendChild(style);
};
/** Only the end of the gesture counts as its speed (ms). */
const VELOCITY_WINDOW_MS = 80;

/** What a horizontal swipe moves: the tabs, the Explore sections or the side
 *  menu. `dx` is how far the finger went in the swipe's direction (>= 0). */
export interface SwipeMover {
    move: (dx: number) => void;
    /** `go` = the swipe was long or fast enough to change screen. */
    settle: (go: boolean) => void;
}

/** What a page's tabs answer for a swipe: a mover to the next tab, 'edge' when
 *  there is no tab that way (the side menu / notifications panel opens instead),
 *  or null when swipes are off there (e.g. a post viewer is open). */
export type SubTabSwipe = SwipeMover | 'edge' | null;

/** 1 = finger moving left (towards the next screen), -1 = moving right. */
export type SwipeDirection = 1 | -1;

/** Horizontal strips (same ones as the touch-action rule) keep their own swipe.
 *  Vertical scrollers don't count, even if something inside is a bit too wide. */
const insideHorizontalStrip = (target: Element, root: HTMLElement) => {
    const strip = target.closest(STRIPS);
    return !!strip && strip !== root && root.contains(strip);
};

/**
 * Horizontal TOUCH swipes on the main pager. The browser can't do this one by
 * itself: the vertical feeds take every touch (`touch-action: none`), and the
 * Explore sections and the side menu are not pages of the pager. `resolve`
 * says what a swipe in each direction moves, or null for nothing.
 *
 * Vertical swipes are left to the browser and to `useSwipePager`.
 */
export const useTabSwipe = (
    ref: RefObject<HTMLElement | null>,
    enabled: boolean,
    resolve: (direction: SwipeDirection) => SwipeMover | null,
) => {
    // Always the latest: App state changes between swipes.
    const resolveRef = useRef(resolve);
    resolveRef.current = resolve;

    // Vertical scrolling stays native; horizontal is ours. It must be set on
    // every scroller inside too: each one would otherwise let the browser
    // pan the pager itself and cancel our touch. Horizontal strips (e.g.
    // filter chips) keep their own native swipe. Kept while swipes are off
    // too (a chat, full screen...): the pager must never pan by itself.
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.classList.add(ROOT_CLASS);
        ensureTouchActionStyle();
        return () => el.classList.remove(ROOT_CLASS);
    }, [ref.current]); // eslint-disable-line react-hooks/exhaustive-deps -- the pager appears after loading

    useEffect(() => {
        const el = ref.current;
        if (!enabled || !el) return;

        let drag: {
            id: number; x: number; y: number;
            mover: SwipeMover | null; direction: SwipeDirection | 0;
            samples: { t: number; x: number }[];
        } | null = null;

        const onPointerDown = (e: PointerEvent) => {
            if (e.pointerType === 'mouse') return;
            if (drag) { end(e, true); return; } // second finger
            const target = e.target as Element;
            if (!e.isPrimary || target.closest(IGNORED) || insideHorizontalStrip(target, el)) return;
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, mover: null, direction: 0, samples: [{ t: e.timeStamp, x: e.clientX }] };
        };

        const onPointerMove = (e: PointerEvent) => {
            if (!drag || e.pointerId !== drag.id) return;
            if (!drag.direction) {
                const dx = Math.abs(e.clientX - drag.x);
                const dy = Math.abs(e.clientY - drag.y);
                if (Math.max(dx, dy) < SWIPE_SLOP_PX) return;
                if (dy >= dx) { drag = null; return; } // vertical: not ours
                const direction: SwipeDirection = e.clientX < drag.x ? 1 : -1;
                const mover = resolveRef.current(direction);
                if (!mover) { drag = null; return; }
                drag.direction = direction;
                drag.mover = mover;
                // Discount only the slop, to avoid a jump (same as useSwipePager).
                drag.x -= direction * SWIPE_SLOP_PX;
                // Also makes the post receive `pointerleave`, which cancels its
                // hold, tap and double tap.
                try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
            }
            drag.mover!.move(Math.max((drag.x - e.clientX) * drag.direction, 0));
            drag.samples.push({ t: e.timeStamp, x: e.clientX });
            while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > VELOCITY_WINDOW_MS) drag.samples.shift();
        };

        const end = (e: PointerEvent, cancelled = false) => {
            if (!drag || (!cancelled && e.pointerId !== drag.id)) return;
            const { mover, direction, samples, x: startX } = drag;
            drag = null;
            if (!mover || !direction) return;

            const first = samples[0];
            const last = samples[samples.length - 1];
            const isRecent = e.timeStamp - last.t < VELOCITY_WINDOW_MS && last.t > first.t;
            // In the swipe's direction: positive = towards the next screen.
            const velocity = isRecent && !cancelled ? ((first.x - last.x) * direction) / (last.t - first.t) : 0;
            const moved = (startX - last.x) * direction;
            const go = !cancelled && (velocity >= FEED_SWIPE_FLICK_VELOCITY
                || (velocity > -FEED_SWIPE_FLICK_VELOCITY && moved > el.clientWidth * FEED_SWIPE_DISTANCE_RATIO));
            mover.settle(go);
        };

        const onPointerUp = (e: PointerEvent) => end(e);
        const onPointerCancel = (e: PointerEvent) => { if (drag && e.pointerId === drag.id) end(e, true); };

        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('pointermove', onPointerMove);
        el.addEventListener('pointerup', onPointerUp);
        el.addEventListener('pointercancel', onPointerCancel);
        return () => {
            el.removeEventListener('pointerdown', onPointerDown);
            el.removeEventListener('pointermove', onPointerMove);
            el.removeEventListener('pointerup', onPointerUp);
            el.removeEventListener('pointercancel', onPointerCancel);
            if (drag?.mover) drag.mover.settle(false);
            drag = null;
        };
    }, [ref, enabled]);
};

/** Animates a number with the app's easing; returns a function that stops it. */
export const animateValue = (from: number, to: number, durationMs: number, apply: (value: number) => void, done?: () => void) => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (Math.abs(to - from) < 1 || reduceMotion) { apply(to); done?.(); return () => {}; }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
        const progress = Math.min(Math.max(now - start, 0) / durationMs, 1);
        apply(from + (to - from) * (1 - Math.pow(1 - progress, 3)));
        if (progress < 1) frame = requestAnimationFrame(step);
        else done?.();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
};
