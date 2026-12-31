import { useEffect } from 'react';
import type { RefObject } from 'react';
import { isDesktop } from '../utils/desktop';

const RESIZE_MS = 260;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Big screens: a drawer in the middle of the window whose content gets taller or shorter (another view inside it, a list that
 * arrives, Show details) grows or shrinks from its middle, always in its place (owner 2026-12-31). Before, some jumped and the
 * feed details came from below, as on a phone. Every drawer has it through `useSheetDrag`. Not the ones in a column (their height
 * is the window's) nor the composer's.
 */
export const useSheetResize = (sheetRef: RefObject<HTMLElement | null>, enabled: boolean) => {
    useEffect(() => {
        const sheet = sheetRef.current;
        if (!enabled || !sheet || typeof ResizeObserver === 'undefined' || typeof sheet.animate !== 'function') return;
        if (sheet.closest('[data-side-panel], [data-composer-panel]') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        let last = sheet.offsetHeight;
        let slide: Animation | null = null;
        const look = () => {
            if (slide) return;
            const from = last, to = last = sheet.offsetHeight;
            if (!isDesktop() || sheet.classList.contains('translate-y-full') || Math.abs(to - from) < 2) return;
            slide = sheet.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: RESIZE_MS, easing: EASE });
            // What changed meanwhile is seen by the observer as soon as this one ends, and goes on from here.
            slide.onfinish = slide.oncancel = () => { slide = null; last = to; };
        };
        const watch = new ResizeObserver(look);
        watch.observe(sheet);
        // What is added or taken out, before it is drawn: the browser may tell its new size some frames late, and the drawer was
        // seen at its full height for an instant.
        const parts = new MutationObserver(look);
        parts.observe(sheet, { childList: true, subtree: true });
        return () => { watch.disconnect(); parts.disconnect(); slide?.cancel(); };
    }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps -- the drawer is there while it is enabled
};
