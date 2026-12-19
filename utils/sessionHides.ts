// What the user just muted or blocked from a menu, so it leaves every list already on screen at once.
// Bluesky leaves muted / blocked accounts and muted threads out of what it sends next, but posts already
// loaded (and cached) still carry the old state. Kept for this visit only: after a reload Bluesky's own
// answers are fresh. Undoing (unmute / unblock) takes the account out again.
import { useSyncExternalStore } from 'react';
import type { Post } from '../types';
import type { RawPostRecord } from '../services/mappers';

let authors = new Set<string>();
let threads = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version++; listeners.forEach((l) => l()); };

export const hideAuthorNow = (did: string) => { authors = new Set(authors).add(did); changed(); };
export const showAuthorAgain = (did: string) => { if (!authors.has(did)) return; authors = new Set(authors); authors.delete(did); changed(); };
export const hideThreadNow = (rootUri: string) => { threads = new Set(threads).add(rootUri); changed(); };

/** The thread a post belongs to: its root, or the post itself when it is not a reply. */
export const threadRootOf = (post: Post): string => (post.raw?.record as RawPostRecord | undefined)?.reply?.root?.uri ?? post.uri;

const isHidden = (post: Post) => authors.has(post.author.id) || threads.has(threadRootOf(post));

let cached: { v: number; fn: (post: Post) => boolean } | null = null;
const currentTest = () => {
    if (!cached || cached.v !== version) cached = { v: version, fn: (post: Post) => isHidden(post) };
    return cached.fn;
};

/** A test for "the user just muted / blocked this"; a new function after each change, so lists re-filter. */
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useSessionHides = (): ((post: Post) => boolean) => useSyncExternalStore(subscribe, currentTest);
