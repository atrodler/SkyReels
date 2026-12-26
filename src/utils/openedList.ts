import { useSyncExternalStore } from 'react';
import type { Post } from '../types';

/**
 * The list an opened post belongs to, when it isn't the profile's own (big screens, owner 2026-12-26): a post opened
 * from the Library goes on to the next one of that same tab, in its order. A copy taken when the post is opened, that
 * then reads further by itself: the Library can change tab, filter or close meanwhile.
 */
interface Page { posts: Post[]; cursor?: string }
export interface PostList {
    posts: Post[];
    /** Where the next page starts; none = there are no more. */
    cursor?: string;
    load: (cursor: string) => Promise<Page>;
}

let opened: PostList | null = null;
let loading: PostList | null = null;
const listeners = new Set<() => void>();
const set = (list: PostList | null) => { opened = list; listeners.forEach((l) => l()); };

export const setOpenedList = (list: PostList | null) => { if (list !== opened) set(list && { ...list }); };
export const useOpenedList = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => opened);

/** A filter can leave a page empty: it goes on, up to this many. */
const PAGES_AT_ONCE = 10;
/** The next posts of the open list, added at its end. */
export const readMoreOpened = async () => {
    const list = opened;
    if (!list?.cursor || loading) return;
    loading = list;
    try {
        const seen = new Set(list.posts.map((p) => p.uri));
        let cursor: string | undefined = list.cursor;
        const more: Post[] = [];
        for (let i = 0; i < PAGES_AT_ONCE && cursor && !more.length; i++) {
            const page: Page = await list.load(cursor);
            for (const p of page.posts) if (!seen.has(p.uri)) { seen.add(p.uri); more.push(p); }
            cursor = page.cursor;
        }
        if (opened === list) set({ ...list, posts: [...list.posts, ...more], cursor });
    } catch { /* asked again with the next post */ }
    finally { loading = null; }
};
