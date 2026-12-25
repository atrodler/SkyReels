import { useEffect } from 'react';
import { getPostOnScreen } from '../utils/desktop';

/** Big screens, the keyboard on a post: ↓ ↑ next / previous, ← → its photos or thread, space plays / pauses, M sound,
 *  F full screen. */
export function useDesktopKeys(enabled: boolean, toggleSound: () => void, toggleFull: () => void) {
    useEffect(() => {
        if (!enabled) return;
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            const at = getPostOnScreen();
            if (!at || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || el.closest?.('input, textarea, [contenteditable], [role="dialog"], [role="listbox"]')) return;
            // Space on a focused button presses that button.
            if (e.key === ' ' && el.closest?.('button, a')) return;
            if (e.key === 'ArrowDown') at.step(1);
            else if (e.key === 'ArrowUp') at.step(-1);
            else if (e.key === 'ArrowRight') at.side(1);
            else if (e.key === 'ArrowLeft') at.side(-1);
            else if (e.key === ' ') at.togglePause();
            else if (e.key.toLowerCase() === 'm') toggleSound();
            else if (e.key.toLowerCase() === 'f') toggleFull();
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });
}
