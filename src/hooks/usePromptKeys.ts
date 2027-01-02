import { useEffect } from 'react';

/** What can open over the page. Not the drawers in side mode (the page goes on beside them) nor the composer. */
const LAYERS = '[aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [data-user-card], [data-my-feeds]';
const NOT_LAYERS = '[data-side-panel], [data-composer], [data-media-viewer]';
const ITEMS = 'button, a[href], [role="button"], [role="radio"], [role="option"], input:not([type="hidden"]), textarea, select';
const WRITING = 'textarea, select, [contenteditable="true"], input[type="range"]';
const TYPED = 'input, textarea, select, [contenteditable="true"]';
/** How long a prompt may take to be there (its slide, or its code still downloading). */
const OPENING_MS = 1200;

/** Room left around the lit choice at a list's ends (px). */
const EDGE = 12;

/** Sliding away: no longer in the way. */
export const isClosing = (el: Element) => el.classList.contains('translate-y-full') || el.hasAttribute('data-closing');

/** The one on top: seen at its own middle. While it still slides in, the last one opened. */
const topLayer = () => {
    const all = [...document.querySelectorAll<HTMLElement>(LAYERS)].filter((el) => !el.closest(NOT_LAYERS) && !isClosing(el) && el.getClientRects().length).reverse();
    return all.find((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, (Math.max(0, r.top) + Math.min(window.innerHeight, r.bottom)) / 2);
        return !!hit && el.contains(hit);
    }) ?? all[0];
};
/** What can be chosen in it, in order. */
export const itemsOf = (layer: HTMLElement) => [...layer.querySelectorAll<HTMLElement>(ITEMS)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert]');
});
const light = (layer: HTMLElement, el: HTMLElement) => {
    // Its lit look (src/index.css): until the mouse is used.
    layer.setAttribute('data-with-keys', '');
    el.focus({ preventScroll: true });
    // Only the prompt's own lists scroll: `scrollIntoView` would move the page behind too.
    for (let box = el.parentElement; box && layer.contains(box); box = box.parentElement) {
        if (box.scrollHeight <= box.clientHeight || !/auto|scroll/.test(getComputedStyle(box).overflowY)) continue;
        const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
        if (r.top < b.top + EDGE) box.scrollTop -= b.top + EDGE - r.top;
        else if (r.bottom > b.bottom - EDGE) box.scrollTop += r.bottom - b.bottom + EDGE;
    }
};
const first = (items: HTMLElement[]) => items.find((el) => !el.matches(TYPED)) ?? items[0];

let waiting = 0;
/** Lights the first choice of the prompt about to open (by a shortcut, or by Enter on something of another prompt). */
export const lightNextPrompt = () => {
    cancelAnimationFrame(waiting);
    const until = performance.now() + OPENING_MS;
    const look = () => {
        const layer = topLayer(), at = document.activeElement;
        // Something is being written: it keeps the keyboard.
        if (at?.matches(TYPED)) return;
        if (layer && !layer.contains(at)) {
            const items = itemsOf(layer);
            if (items.length > 1) { light(layer, first(items)); return; }
        }
        if (performance.now() < until) waiting = requestAnimationFrame(look);
    };
    waiting = requestAnimationFrame(look);
};

const STEP = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] } as Record<string, [number, number]>;

/** The nearest one that way: down / up prefer what is in line, right / left stay in the row. */
const nextItem = (items: HTMLElement[], from: HTMLElement, [dx, dy]: [number, number]) => {
    const a = from.getBoundingClientRect();
    let best: HTMLElement | null = null, least = Infinity;
    for (const el of items) {
        if (el === from || el.contains(from) || from.contains(el)) continue;
        const b = el.getBoundingClientRect();
        const x = b.left + b.width / 2 - (a.left + a.width / 2), y = b.top + b.height / 2 - (a.top + a.height / 2);
        const sameRow = Math.abs(y) < Math.max(a.height, b.height) / 2;
        const ahead = dx ? x * dx : y * dy;
        if (ahead <= 1 || (dx ? !sameRow : sameRow)) continue;
        const aside = dx ? Math.abs(y) : Math.max(0, a.left - b.right, b.left - a.right) * 2 + Math.abs(x) * 0.2;
        if (ahead + aside < least) { least = ahead + aside; best = el; }
    }
    return best;
};

/**
 * Big screens: the arrow keys inside whatever is open over the page (owner 2026-12-27) — a menu, "Repost or Quote", a
 * drawer. They go from one choice to the next, Enter or Space chooses, Escape closes it (each one's own), and the page
 * behind doesn't move until it is closed.
 */
export function usePromptKeys(enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            const step = STEP[e.key];
            if (!step && e.key !== 'Enter' && e.key !== ' ') return;
            const target = e.target as HTMLElement;
            if (target.closest?.('[data-composer]')) return;
            const layer = topLayer();
            if (!layer) return;
            if (!step) { if (layer.contains(target) && !target.matches(TYPED)) lightNextPrompt(); return; }
            if (target.matches?.(WRITING) || (target.matches?.('input') && step[0])) return;
            e.preventDefault();
            cancelAnimationFrame(waiting);
            const items = itemsOf(layer);
            if (!items.length) return;
            const at = document.activeElement as HTMLElement | null;
            const to = at && items.includes(at) ? nextItem(items, at, step) : first(items);
            if (to) { light(layer, to); return; }
            // Nothing more that way: what is left of the text can still be read.
            const box = step[1] ? (at?.closest<HTMLElement>('.overflow-y-auto') ?? null) : null;
            if (box && layer.contains(box)) box.scrollBy({ top: step[1] * 80 });
        };
        const onMouse = () => document.querySelectorAll('[data-with-keys]').forEach((el) => el.removeAttribute('data-with-keys'));
        window.addEventListener('keydown', onKey);
        window.addEventListener('pointerdown', onMouse, true);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('pointerdown', onMouse, true);
        };
    }, [enabled]);
}

/** What closed gives the keyboard back to the page (its lit button would still answer to Space). */
export const letGoOfClosed = () => {
    const at = document.activeElement as HTMLElement | null;
    const layer = at?.closest(LAYERS);
    if (at && layer && isClosing(layer)) at.blur();
};
