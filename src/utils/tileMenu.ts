import { useSyncExternalStore } from 'react';
import type { Post } from '../types';

/** A tile's own menu (right button on a big screen, `components/desktop/TileMenu.tsx`): the post and where. */
export interface TileMenuAt { post: Post; x: number; y: number }
let open: TileMenuAt | null = null;
const listeners = new Set<() => void>();
export const setTileMenu = (m: TileMenuAt | null) => { open = m; listeners.forEach((l) => l()); };
export const useTileMenu = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => open);
