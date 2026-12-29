import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { SidePage } from './sideMode';

/**
 * What lights the strip behind the phone's status bar in the Android app (design "A", owner 2026-12-29:
 * docs/history/design/status-bar/, drawn by components/app/StatusBarLight.tsx). Whatever fills the top of the screen says so;
 * the last one that spoke for the page on screen wins, and when it goes, the one below is back.
 */
export type StatusLight = { pictures: string[] } | { colour: string };
/** The page it belongs to, or none: it is only given while on screen (a post). */
interface Entry { page?: SidePage; light: StatusLight }

const entries: Entry[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** `light` undefined: nothing to say for now. */
export const useGiveStatusLight = (light: StatusLight | undefined, page?: SidePage) => {
    const entry = useRef<Entry | null>(null);
    const key = light && JSON.stringify(light);
    useEffect(() => {
        if (!light) return;
        // Changed in place: what is open over it stays over it.
        if (entry.current) { entry.current.light = light; entry.current.page = page; }
        else entries.push(entry.current = { page, light });
        changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, page]);
    const isOn = !!light;
    useEffect(() => {
        if (!isOn) return;
        return () => {
            const i = entry.current ? entries.indexOf(entry.current) : -1;
            entry.current = null;
            if (i >= 0) { entries.splice(i, 1); changed(); }
        };
    }, [isOn]);
};

export const useStatusLight = (page: SidePage | undefined) => useSyncExternalStore(subscribe, () => entries.filter((e) => e.page === undefined || e.page === page).at(-1)?.light);
