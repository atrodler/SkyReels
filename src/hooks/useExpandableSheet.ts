import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { scrollersBetween } from './useSheetDrag';

/*
 * A bottom sheet that is as tall as its content and can be stretched to the full height by hand (owner
 * 2026-12-16, the Links drawer), like the comments drawer:
 *   - dragging its top (`[data-sheet-top]`) up stretches it from the top — or from anywhere once its content can't
 *     scroll further down (owner 2026-12-20); let go past 60 px and it stays full;
 *   - full, dragging down from its top, or from anywhere while the content is at its top, shrinks it back to
 *     its own height (let go past 80 px), and further down slides it away to close it;
 *   - at its own height, dragging down closes it (past 100 px or a quick flick), as every other sheet.
 * The sheet's height and position are moved inline while the finger moves; `expanded` is the resting state.
 * `growRef`: the part that takes the extra height (its own max-height is lifted while stretching).
 */
const IGNORED = '.no-drag, [data-no-sheet-drag], input, textarea, select';
const SLOP_PX = 6;
const EXPAND_PX = 60;
const SHRINK_PX = 80;
const CLOSE_PX = 100;
const CLOSE_VELOCITY = 0.5;
const VELOCITY_WINDOW_MS = 80;
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const SETTLE_MS = 400;

/** The full height: under the top pill, as the comments drawer and the composer (52 px + the safe area). */
export const SHEET_FULL_HEIGHT = 'calc(100% - 52px - env(safe-area-inset-top, 0px))';

export const useExpandableSheet = (
    sheetRef: RefObject<HTMLElement | null>,
    growRef: RefObject<HTMLElement | null>,
    enabled: boolean,
    onClose: () => void,
) => {
    const [expanded, setExpanded] = useState(false);
    const expandedRef = useRef(expanded);
    expandedRef.current = expanded;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => { if (!enabled) setExpanded(false); }, [enabled]);

    useEffect(() => {
        const sheet = sheetRef.current;
        if (!enabled || !sheet) return;
        let settleTimer = 0;
        /** The sheet's own (content) height, kept from the last time it rested there. */
        let ownHeight = 0;
        let touch: null | {
            id: number; x: number; y: number; lastY: number; fromTop: boolean; scrollers: HTMLElement[];
            decided: boolean; origin: number | null; dy: number; start: number; full: number;
            samples: { t: number; y: number }[];
        } = null;

        const fullPx = () => {
            const box = sheet.parentElement?.clientHeight ?? window.innerHeight;
            const probe = document.createElement('div');
            probe.style.cssText = `position:absolute;visibility:hidden;height:${SHEET_FULL_HEIGHT}`;
            sheet.parentElement?.appendChild(probe);
            const h = probe.offsetHeight || box - 52;
            probe.remove();
            return h;
        };
        const lift = (on: boolean) => { if (growRef.current) growRef.current.style.maxHeight = on ? 'none' : ''; };
        const clearInline = () => {
            sheet.style.transition = '';
            sheet.style.transform = '';
            // Full rests at the full height (the sheet's own style says so too); otherwise its content's height.
            sheet.style.height = expandedRef.current ? SHEET_FULL_HEIGHT : '';
            lift(false);
        };

        const onTouchStart = (e: TouchEvent) => {
            if (e.touches.length > 1) { touch = null; return; }
            const target = e.target as Element;
            if (target.closest(IGNORED)) return;
            const t = e.touches[0];
            touch = {
                id: t.identifier, x: t.clientX, y: t.clientY, lastY: t.clientY,
                fromTop: !!target.closest('[data-sheet-top]'), scrollers: scrollersBetween(target, sheet),
                decided: false, origin: null, dy: 0, start: 0, full: 0, samples: [{ t: e.timeStamp, y: t.clientY }],
            };
        };

        const onTouchMove = (e: TouchEvent) => {
            if (!touch) return;
            const t = Array.from(e.changedTouches).find((c) => c.identifier === touch!.id);
            if (!t) return;
            const y = t.clientY;
            if (!touch.decided) {
                const dx = Math.abs(t.clientX - touch.x), dy = Math.abs(y - touch.y);
                if (Math.max(dx, dy) < SLOP_PX) return;
                if (dx > dy) { touch = null; return; }
                touch.decided = true;
            }
            if (touch.origin === null) {
                const goingDown = y > touch.lastY;
                touch.lastY = y;
                // The top moves the sheet both ways. Elsewhere: down once the content is at its top; up (to stretch it)
                // once the content can't scroll further down (owner 2026-12-20: "permitir ampliar" from anywhere).
                const atTop = touch.scrollers.every((s) => s.scrollTop <= 0);
                const atBottom = touch.scrollers.every((s) => s.scrollTop + s.clientHeight >= s.scrollHeight - 1);
                if (!touch.fromTop && (goingDown ? !atTop : expandedRef.current || !atBottom)) return;
                if (touch.fromTop && !goingDown && expandedRef.current) return;
                touch.origin = y;
                touch.start = sheet.offsetHeight;
                touch.full = fullPx();
                if (!expandedRef.current) ownHeight = touch.start;
                window.clearTimeout(settleTimer);
                sheet.style.transition = 'none';
                lift(true);
            }
            const dy = y - touch.origin;
            touch.dy = dy;
            const own = Math.min(ownHeight || touch.start, touch.full);
            if (expandedRef.current) {
                const range = touch.full - own;
                const down = Math.max(dy, 0);
                sheet.style.height = `${Math.max(touch.full - down, own)}px`;
                sheet.style.transform = `translateY(${Math.max(0, down - range)}px)`;
            } else if (dy < 0) {
                sheet.style.height = `${Math.min(touch.start - dy, touch.full)}px`;
                sheet.style.transform = '';
            } else {
                sheet.style.height = '';
                sheet.style.transform = `translateY(${dy}px)`;
            }
            touch.samples.push({ t: e.timeStamp, y });
            while (touch.samples.length > 2 && e.timeStamp - touch.samples[0].t > VELOCITY_WINDOW_MS) touch.samples.shift();
            if (e.cancelable) e.preventDefault();
        };

        const release = (e: TouchEvent, cancelled = false) => {
            if (!touch) return;
            if (!cancelled && !Array.from(e.changedTouches).some((c) => c.identifier === touch!.id)) return;
            const { origin, dy, samples, full, start } = touch;
            touch = null;
            if (origin === null) return;
            const first = samples[0], last = samples[samples.length - 1];
            const velocity = e.timeStamp - last.t < VELOCITY_WINDOW_MS && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
            const own = Math.min(ownHeight || start, full);
            sheet.style.transition = `height ${SETTLE_MS}ms ${EASING}, transform ${SETTLE_MS}ms ${EASING}`;
            const settle = (then?: () => void) => {
                // The resting state first, then (once drawn) the inline height goes, so nothing jumps.
                settleTimer = window.setTimeout(() => { then?.(); requestAnimationFrame(() => requestAnimationFrame(clearInline)); }, SETTLE_MS + 30);
            };
            if (cancelled) {
                sheet.style.height = expandedRef.current ? `${full}px` : `${own}px`;
                sheet.style.transform = '';
                settle();
            } else if (expandedRef.current) {
                const range = full - own;
                if (dy > range + CLOSE_PX || (dy > range && velocity >= CLOSE_VELOCITY)) {
                    sheet.style.transform = 'translateY(100%)';
                    onCloseRef.current();
                    settle();
                } else if (dy > SHRINK_PX || velocity >= CLOSE_VELOCITY) {
                    sheet.style.height = `${own}px`;
                    sheet.style.transform = '';
                    settle(() => setExpanded(false));
                } else {
                    sheet.style.height = `${full}px`;
                    sheet.style.transform = '';
                    settle();
                }
            } else if (dy < -EXPAND_PX) {
                sheet.style.height = `${full}px`;
                settle(() => setExpanded(true));
            } else if (dy > CLOSE_PX || (dy > 0 && velocity >= CLOSE_VELOCITY)) {
                sheet.style.transform = 'translateY(100%)';
                onCloseRef.current();
                settle();
            } else {
                sheet.style.height = dy < 0 ? `${own}px` : '';
                sheet.style.transform = '';
                settle();
            }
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
    }, [sheetRef, growRef, enabled]);

    return expanded;
};
