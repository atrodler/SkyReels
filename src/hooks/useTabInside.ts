import { useEffect } from 'react';
import { isDesktop } from '../utils/desktop';
import { isClosing, itemsOf } from './usePromptKeys';

/** What opens over the page. One with no `role` of its own says `data-keeps-tab`. */
const LAYERS = '[aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [data-user-card], [data-my-feeds], [data-composer], [data-crop-editor], [data-keeps-tab]';

/** The one on top, seen at its own middle. On big screens not the columns: the page goes on beside them. */
const layerOnTop = () => [...document.querySelectorAll<HTMLElement>(LAYERS)].reverse().find((el) => {
    if (isClosing(el) || (isDesktop() && el.closest('[data-side-panel]'))) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const hit = document.elementFromPoint((Math.max(0, r.left) + Math.min(window.innerWidth, r.right)) / 2, (Math.max(0, r.top) + Math.min(window.innerHeight, r.bottom)) / 2);
    return !!hit && el.contains(hit);
});

/**
 * Tab and Shift+Tab stay inside whatever is open on top (owner 2027-01-02): past its last button they go on from the first, never to
 * the page behind. Closed, Tab goes on from where it was before opening.
 */
export function useTabInside() {
    useEffect(() => {
        let before: HTMLElement | null = null;
        const onFocus = (e: FocusEvent) => { const el = e.target as HTMLElement; if (!el.closest?.(LAYERS)) before = el; };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            const at = document.activeElement as HTMLElement | null;
            const go = (el?: HTMLElement) => { if (el) { e.preventDefault(); el.focus({ preventScroll: !!el.closest('.sheet-place') && !at?.closest('.sheet-place') }); } };
            const layer = layerOnTop();
            if (!layer) {
                const lost = !at || at === document.body || !!at.closest(LAYERS);
                if (lost && before?.isConnected && !before.closest('[inert]') && before.getClientRects().length) go(before);
                return;
            }
            const items = itemsOf(layer);
            if (!items.length) { e.preventDefault(); return; }
            const last = items.length - 1, i = at ? items.indexOf(at) : -1;
            if (!layer.contains(at) || at === layer) go(items[e.shiftKey ? last : 0]);
            else if (e.shiftKey ? i === 0 : i === last) go(items[e.shiftKey ? last : 0]);
        };
        document.addEventListener('focusin', onFocus);
        window.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('focusin', onFocus); window.removeEventListener('keydown', onKey); };
    }, []);
}
