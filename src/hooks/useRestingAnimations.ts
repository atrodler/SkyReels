import { useEffect, type RefObject } from 'react';

const FIRST_LOOK_MS = 400;
const LOOK_MS = 2000;
/** The animations of src/index.css that take something away. */
const ENDS_HIDDEN = /Exit$|Heart$/;

/**
 * The pages that aren't on screen (`inert`, App.tsx): their animations and transitions stop too. Out of sight, a single one of them
 * (a spinner, a placeholder, a list's entrance; also paused or finished) kept the browser working on every frame of the
 * page on screen (2026-12-28). The endless ones go on when the page is back; an entrance is taken as done.
 */
export function useRestingAnimations(pagesRef: RefObject<HTMLElement | null>, resting: string) {
    useEffect(() => {
        const pages = pagesRef.current;
        if (!pages) return;
        const held: CSSAnimation[] = [];
        const look = () => {
            for (const page of pages.children) {
                if (!(page as HTMLElement).inert) continue;
                for (const a of page.getAnimations({ subtree: true })) {
                    // What the page's own code pauses (a photo's pan, the full screen's aura) is left to it.
                    if (a.playState === 'paused') continue;
                    const endless = a.effect?.getTiming().iterations === Infinity;
                    // Ended first, so that who waits for its end hears of it.
                    if (!endless && a.playState === 'running') { a.finish(); continue; }
                    // How it ends is not how the element is without it: it stays.
                    if (a instanceof CSSAnimation && ENDS_HIDDEN.test(a.animationName)) continue;
                    a.cancel();
                    if (endless && a instanceof CSSAnimation) held.push(a);
                }
            }
        };
        // Once the page chosen is on screen; then, now and again: a page may be downloaded, or start loading a list,
        // while it rests (the browser sends no `animationstart` from a page that isn't drawn).
        const first = setTimeout(look, FIRST_LOOK_MS);
        const timer = setInterval(look, LOOK_MS);
        return () => {
            clearTimeout(first);
            clearInterval(timer);
            for (const a of held) {
                const { target, pseudoElement } = a.effect as KeyframeEffect;
                // Unless what it moved is gone, or no longer moves.
                if (target?.isConnected && a.playState === 'idle' && getComputedStyle(target, pseudoElement).animationName === a.animationName) a.play();
            }
        };
    }, [pagesRef, resting]);
}
