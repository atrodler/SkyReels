/**
 * The phone's own bars drawn over the app (the Android app: status bar above, navigation bar below; docs/specs/navigation.md,
 * *The phone's bars*). In CSS they are `var(--sat)` and `var(--sab)` (src/index.css), 0 where nothing covers the app: a
 * browser, the app installed from Chrome. Here, the same in px for what is placed by hand on the whole screen.
 * The app itself starts under the status bar (App.tsx), so nothing inside it has to know about it.
 */
const read = (side: 'top' | 'bottom') => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:fixed;visibility:hidden;padding-top:var(${side === 'top' ? '--sat' : '--sab'})`;
    document.body.appendChild(probe);
    const px = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    probe.remove();
    return px;
};
export const safeTopPx = () => read('top');
export const safeBottomPx = () => read('bottom');
