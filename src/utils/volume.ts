import { useSyncExternalStore } from 'react';

/** How loud videos play, 0–1 (big screens: the bar over the Mute button; a phone has its own keys, so it stays at 1).
 *  Kept on this device. */
const KEY = 'skyreels_volume';
let volume = (() => {
    try { const v = Number(localStorage.getItem(KEY) ?? 1); return v > 0 && v <= 1 ? v : 1; } catch { return 1; }
})();
const listeners = new Set<() => void>();
export const setVolume = (v: number) => {
    volume = Math.min(1, Math.max(0.01, v));
    try { localStorage.setItem(KEY, String(volume)); } catch { /* only until the page closes */ }
    listeners.forEach((l) => l());
};
export const useVolume = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => volume);
