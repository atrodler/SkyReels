import { useSyncExternalStore } from 'react';
import { useDesktop } from './desktop';

/**
 * Big screens (docs/specs/desktop.md): the drawers that can also be a column at the right, beside the page, and which
 * way each one opens. Chosen with the small button in their header (`SideModeButton`) and kept on this device.
 */
export type SideDrawer = 'settings' | 'composer' | 'myfeeds' | 'library';
type Modes = Readonly<Record<SideDrawer, boolean>>;

/** All of them start as drawers but the Library (owner 2026-12-26). */
const FIRST: Modes = { settings: false, composer: false, myfeeds: false, library: true };
const NONE: Modes = { settings: false, composer: false, myfeeds: false, library: false };
const key = (id: SideDrawer) => `skyreels_side_${id}`;

let modes: Modes = (() => {
    const read = { ...FIRST };
    for (const id of Object.keys(FIRST) as SideDrawer[]) {
        try { const v = localStorage.getItem(key(id)); if (v) read[id] = v === '1'; } catch { /* as they come */ }
    }
    return read;
})();
const listeners = new Set<() => void>();
export const setSideMode = (id: SideDrawer, side: boolean) => {
    modes = { ...modes, [id]: side };
    try { localStorage.setItem(key(id), side ? '1' : '0'); } catch { /* only until the page closes */ }
    listeners.forEach((l) => l());
};
/** Which of them open as a column now: none on a phone. */
export const useSideModes = (): Modes => {
    const now = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => modes);
    return useDesktop() ? now : NONE;
};
export const useSideMode = (id: SideDrawer) => useSideModes()[id];
