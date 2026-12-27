import { useEffect, useRef, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useBigScreen } from '../../utils/desktop';

/**
 * Big screens: a drawer opened from another one or from a column at the right (the composer, the comments) is drawn on the
 * whole window, so that it goes in the middle of it like every other one (`.sheet`, src/index.css), and Escape closes only
 * it. On a phone, it is drawn where it is.
 */
export const useOnWindow = (isOpen: boolean, onClose: () => void) => {
    const big = useBigScreen();
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        if (!big || !isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close.current(); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [big, isOpen]);
    return (drawer: ReactElement) => (big ? createPortal(drawer, document.body) : drawer);
};
