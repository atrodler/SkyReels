import { useEffect, useSyncExternalStore } from 'react';

/** Whether a post fills the screen (Home, or one opened from a grid): the phone's status bar has a strip of glass of its own
 *  there, as no header does it (components/app/MainHeader.tsx; docs/specs/navigation.md, *The phone's bars*). */
let posts = 0;
const listeners = new Set<() => void>();
const add = (n: number) => { posts += n; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useSayPostOnTop = (isOnTop: boolean) => useEffect(() => {
    if (!isOnTop) return;
    add(1);
    return () => add(-1);
}, [isOnTop]);

export const usePostOnTop = () => useSyncExternalStore(subscribe, () => posts > 0);
