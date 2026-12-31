import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { isDesktop } from '../utils/desktop';
import { useSheetResize } from './useSheetResize';

/** Touches that start here never move the sheet (inputs, reorder handles...). */
const IGNORED = '.no-drag, [data-no-sheet-drag], input, textarea, select';
/** Pulled further than this (px), the sheet closes when released. */
const CLOSE_DISTANCE_PX = 100;
/** ...or released going down at least this fast (px/ms). */
const CLOSE_VELOCITY = 0.5;
const SLOP_PX = 6;
const VELOCITY_WINDOW_MS = 80;
const SHEET_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const SETTLE_MS = 400;

/** Scrollable elements between the touch and the sheet (the sheet included). */
export const scrollersBetween = (target: Element, sheet: HTMLElement) => {
    const found: HTMLElement[] = [];
    for (let node: Element | null = target; node; node = node.parentElement) {
        const el = node as HTMLElement;
        if (el.scrollHeight > el.clientHeight + 1) {
            const { overflowY } = getComputedStyle(el);
            if (overflowY === 'auto' || overflowY === 'scroll') found.push(el);
        }
        if (el === sheet) break;
    }
    return found;
};

/**
 * Drag a bottom sheet down to close it. The drag only starts while everything
 * under the finger is scrolled to its top: if the content is scrolled, the
 * finger first scrolls it back up, and then (in the same gesture) the sheet
 * itself follows the finger down, like on iOS/Android.
 *
 * The sheet is moved with an inline `transform`; when released it slides back
 * up, or slides out and `onClose` is called. Its own classes do the opening.
 * Not on big screens, where it is in the middle of the window (`.sheet`, src/index.css) and grows from there (useSheetResize).
 */
export const useSheetDrag = (
    sheetRef: RefObject<HTMLElement | null>,
    enabled: boolean,
    onClose: () => void,
    /** true: a long pull springs the sheet back and calls `onClose` (e.g. "back to the previous view" inside the sheet). */
    stay = false,
) => {
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const stayRef = useRef(stay);
    stayRef.current = stay;
    useSheetResize(sheetRef, enabled);

    useEffect(() => {
        const sheet = sheetRef.current;
        if (!enabled || !sheet) return;

        let settleTimer = 0;
        let touch: {
            id: number; x: number; y: number; lastY: number;
            scrollers: HTMLElement[]; decided: boolean;
            origin: number | null; offset: number;
            samples: { t: number; y: number }[];
        } | null = null;

        const clearInline = () => {
            sheet.style.transition = '';
            sheet.style.transform = '';
        };

        const onTouchStart = (e: TouchEvent) => {
            if (isDesktop()) return;
            if (e.touches.length > 1) { if (touch) release(e, true); return; }
            const target = e.target as Element;
            if (target.closest(IGNORED)) return;
            const t = e.touches[0];
            touch = {
                id: t.identifier, x: t.clientX, y: t.clientY, lastY: t.clientY,
                scrollers: scrollersBetween(target, sheet), decided: false,
                origin: null, offset: 0, samples: [{ t: e.timeStamp, y: t.clientY }],
            };
        };

        const onTouchMove = (e: TouchEvent) => {
            if (!touch) return;
            const t = Array.from(e.changedTouches).find(c => c.identifier === touch!.id);
            if (!t) return;
            const y = t.clientY;

            if (!touch.decided) {
                const dx = Math.abs(t.clientX - touch.x);
                const dy = Math.abs(y - touch.y);
                if (Math.max(dx, dy) < SLOP_PX) return;
                // Horizontal: a strip of buttons, a slider... not ours.
                if (dx > dy) { touch = null; return; }
                touch.decided = true;
            }

            if (touch.origin === null) {
                const goingDown = y > touch.lastY;
                const atTop = touch.scrollers.every(s => s.scrollTop <= 0);
                touch.lastY = y;
                if (!goingDown || !atTop) return; // the content scrolls
                // Hand over from scrolling to dragging, without a jump.
                touch.origin = y;
                window.clearTimeout(settleTimer);
                sheet.style.transition = 'none';
            }

            touch.offset = Math.max(y - touch.origin, 0);
            sheet.style.transform = `translateY(${touch.offset}px)`;
            touch.samples.push({ t: e.timeStamp, y });
            while (touch.samples.length > 2 && e.timeStamp - touch.samples[0].t > VELOCITY_WINDOW_MS) touch.samples.shift();
            // Stops the content scrolling and the page's rubber band (when allowed).
            if (e.cancelable) e.preventDefault();
        };

        const release = (e: TouchEvent, cancelled = false) => {
            if (!touch) return;
            if (!cancelled && !Array.from(e.changedTouches).some(c => c.identifier === touch!.id)) return;
            const { origin, offset, samples } = touch;
            touch = null;
            if (origin === null) return;

            const first = samples[0];
            const last = samples[samples.length - 1];
            const isRecent = e.timeStamp - last.t < VELOCITY_WINDOW_MS && last.t > first.t;
            const velocity = isRecent ? (last.y - first.y) / (last.t - first.t) : 0;
            const close = !cancelled && offset > 0
                && (offset > CLOSE_DISTANCE_PX || velocity >= CLOSE_VELOCITY);

            sheet.style.transition = `transform ${SETTLE_MS}ms ${SHEET_EASING}`;
            // Closing: keep sliding down even if the sheet's own classes take a
            // moment to switch to "closed" (back navigation closes it a bit later).
            sheet.style.transform = close && !stayRef.current ? 'translateY(100%)' : '';
            settleTimer = window.setTimeout(clearInline, SETTLE_MS + 50);
            if (close) onCloseRef.current();
        };

        const onTouchEnd = (e: TouchEvent) => release(e);
        const onTouchCancel = (e: TouchEvent) => release(e, true);

        sheet.addEventListener('touchstart', onTouchStart, { passive: true });
        sheet.addEventListener('touchmove', onTouchMove, { passive: false });
        sheet.addEventListener('touchend', onTouchEnd);
        sheet.addEventListener('touchcancel', onTouchCancel);
        return () => {
            sheet.removeEventListener('touchstart', onTouchStart);
            sheet.removeEventListener('touchmove', onTouchMove);
            sheet.removeEventListener('touchend', onTouchEnd);
            sheet.removeEventListener('touchcancel', onTouchCancel);
            window.clearTimeout(settleTimer);
            clearInline();
        };
    }, [sheetRef, enabled]);
};
