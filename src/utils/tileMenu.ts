import { useSyncExternalStore } from 'react';
import type { Post } from '../types';

/** A tile's own menu (right button on a big screen, `components/desktop/TileMenu.tsx`): the post and where. */
export interface TileMenuAt { post: Post; x: number; y: number; id: number }
let open: TileMenuAt | null = null;
const listeners = new Set<() => void>();
let count = 0;
export const setTileMenu = (m: Omit<TileMenuAt, 'id'> | null) => { open = m && { ...m, id: ++count }; listeners.forEach((l) => l()); };
export const useTileMenu = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => open);
