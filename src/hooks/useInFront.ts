import { useEffect, useSyncExternalStore } from 'react';

/**
 * Drawers and prompts that live inside their own component, not among the store's flags (`isAnyDrawerOpen` in App.tsx): they say
 * here that they are open, so the post behind is paused like behind any other drawer (owner 2026-12-31).
 */
let open = 0;
const listeners = new Set<() => void>();
const change = (by: number) => { open += by; listeners.forEach((tell) => tell()); };
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** This drawer is in front of the app while `isOpen`. */
export const useInFront = (isOpen: boolean) => {
    useEffect(() => {
        if (!isOpen) return;
        change(1);
        return () => change(-1);
    }, [isOpen]);
};

/** Whether any of them is open. */
export const useSomethingInFront = () => useSyncExternalStore(subscribe, () => open > 0);
