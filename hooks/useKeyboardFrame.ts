import { useEffect, useState } from 'react';
import type React from 'react';

/**
 * While a chat is open and the on-screen keyboard is up, the app's frame follows the part of the screen
 * that is still visible (owner 2026-12-15: the chat's header must stay where it is when the keyboard opens).
 *
 * Phone browsers keep the page's size when the keyboard opens and slide the visible part up to show the
 * text field, so the top of the app (menu, bell, back, the person's name) went off screen. Here the app
 * becomes exactly as tall as what is visible and is moved down by as much as the browser slid it up:
 * the header stays on top and the text field sits right on the keyboard. The Android app resizes the page
 * itself, so nothing changes there (the keyboard never covers anything). Returns a style for the app's root.
 */
export const useKeyboardFrame = (enabled: boolean): React.CSSProperties | undefined => {
    const [frame, setFrame] = useState<{ height: number; top: number } | null>(null);
    useEffect(() => {
        const vv = window.visualViewport;
        if (!enabled || !vv) { setFrame(null); return; }
        const update = () => {
            const covered = window.innerHeight - vv.height;
            if (covered <= 60) { setFrame(null); return; }
            // The page itself must not stay scrolled (the browser may have scrolled it to show the field).
            if (window.scrollY) window.scrollTo(0, 0);
            setFrame({ height: Math.round(vv.height), top: Math.round(vv.offsetTop) });
        };
        update();
        vv.addEventListener('resize', update);
        vv.addEventListener('scroll', update);
        return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); setFrame(null); };
    }, [enabled]);
    if (!frame) return undefined;
    return { height: frame.height, transform: frame.top ? `translateY(${frame.top}px)` : undefined };
};
