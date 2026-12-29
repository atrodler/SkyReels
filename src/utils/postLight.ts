import { useEffect, useRef, useSyncExternalStore } from 'react';

/**
 * What the post on screen shows at its top, for the strip behind the phone's status bar in the Android app
 * (components/app/PostGlass.tsx; docs/specs/navigation.md, *The phone's bars*). `width` / `height`: the post's.
 */
export type PostLight = { picture: string; isWhole: boolean; width: number; height: number } | { colour: string };

const lights: { light: PostLight }[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Undefined while it is not the post on screen. A post opened over another speaks last, and wins. */
export const useGivePostLight = (light: PostLight | undefined) => {
    const entry = useRef<{ light: PostLight } | null>(null);
    const isOn = !!light;
    useEffect(() => {
        if (!isOn) return;
        return () => {
            const i = entry.current ? lights.indexOf(entry.current) : -1;
            entry.current = null;
            if (i >= 0) { lights.splice(i, 1); changed(); }
        };
    }, [isOn]);
    const key = light && JSON.stringify(light);
    useEffect(() => {
        if (!light) return;
        // Changed in place: what is open over it stays over it.
        if (entry.current) entry.current.light = light; else lights.push(entry.current = { light });
        changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
};

export const usePostLight = () => useSyncExternalStore(subscribe, () => lights.at(-1)?.light);
