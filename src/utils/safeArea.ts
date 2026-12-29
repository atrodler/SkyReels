/**
 * The phone's own bars drawn over the app (the Android app: status bar above, navigation bar below; docs/specs/navigation.md,
 * *The phone's bars*). In CSS they are `var(--sat)` and `var(--sab)` (src/index.css), 0 where nothing covers the app: a
 * browser, the app installed from Chrome. Here, the same in px for what is placed by hand.
 */
const probes: Partial<Record<'top' | 'bottom', HTMLElement>> = {};
const read = (side: 'top' | 'bottom') => {
    // One for good: putting it in and out of the page made the browser arrange the page again at each reading.
    const probe = probes[side] ??= document.createElement('div');
    if (!probe.isConnected) {
        probe.style.cssText = `position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;contain:strict;height:var(${side === 'top' ? '--sat' : '--sab'})`;
        document.body.appendChild(probe);
    }
    return probe.getBoundingClientRect().height;
};
export const safeTopPx = () => read('top');
export const safeBottomPx = () => read('bottom');
