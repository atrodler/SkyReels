import { useSyncExternalStore } from 'react';

/** A photo looked at closely (big screens, `components/desktop/PhotoZoom.tsx`). `at`: the point of the window to go into
 *  (the wheel's), else its middle. */
export interface ZoomedPhoto { src: string; alt?: string; at?: { x: number; y: number } }
let zoomed: ZoomedPhoto | null = null;
const listeners = new Set<() => void>();
export const setPhotoZoom = (p: ZoomedPhoto | null) => { zoomed = p; listeners.forEach((l) => l()); };
export const usePhotoZoom = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => zoomed);
