import { useEffect, useRef, useState } from 'react';
import { useOpeningSlide } from './useOpeningSlide';
import { useSheetDrag } from './useSheetDrag';
import { useBackOverlay } from './useBackState';

/** How long a drawer takes to slide away. */
const CLOSING_MS = 400;

/**
 * A drawer opened with what it is about (a post, a person, a #hashtag): `target` in the store opens it, null closes it.
 * It slides in and out, is dragged down to close, has its back step and closes with Escape before anything under it.
 * `shown`: what to draw, also while it slides away; null once it is gone. `onShow`: each time one is opened.
 */
export const useTargetSheet = <T,>(id: string, target: T | null, close: () => void, { onShow, transient }: { onShow?: (target: T) => void; transient?: boolean } = {}) => {
    const [kept, setKept] = useState<T | null>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const isOpen = !!target;

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (target) {
            setKept(target);
            onShow?.(target);
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), CLOSING_MS);
        }
        return () => clearTimeout(timeout);
    }, [target]); // eslint-disable-line react-hooks/exhaustive-deps -- `onShow` is only for a new target
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, close);
    useBackOverlay(id, isOpen, (open) => { if (!open) close(); }, { transient });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            close();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    return { shown: isRendered ? kept : null, isOpen, isAnimating, sheetRef };
};
