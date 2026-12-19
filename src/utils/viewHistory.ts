import type { Post } from '../types';
import { accountLocal } from './accountStorage';

/*
 * History (Library drawer): the posts I looked at, kept only on this device — Bluesky keeps no
 * history (owner 2026-12-08). A post counts once it stays on screen `HISTORY_SEEN_MS`; seeing it
 * again moves it to the top. Only a light summary is kept (no photos or videos themselves), at most
 * `HISTORY_MAX` posts, newest first (~a few hundred KB). It can be switched off ("Keep history").
 */

export interface HistoryEntry {
    uri: string;
    /** When I last saw it (ms). */
    seenAt: number;
    authorName: string;
    authorHandle: string;
    authorAvatar?: string;
    text: string;
    thumb?: string;
    isVideo?: boolean;
}

export const HISTORY_MAX = 500;
export const HISTORY_SEEN_MS = 1500;
const KEY = 'skyreels_view_history';
const OFF_KEY = 'skyreels_history_off';
/** Fired on window when the history changes. */
export const HISTORY_EVENT = 'skyreels-history';

export const getHistory = (): HistoryEntry[] => {
    try { return JSON.parse(accountLocal.getItem(KEY) || '[]'); } catch { return []; }
};

const save = (entries: HistoryEntry[]) => {
    try { accountLocal.setItem(KEY, JSON.stringify(entries.slice(0, HISTORY_MAX))); } catch { /* storage full or blocked */ }
    window.dispatchEvent(new Event(HISTORY_EVENT));
};

export const isHistoryOn = () => {
    try { return accountLocal.getItem(OFF_KEY) !== '1'; } catch { return true; }
};

export const setHistoryOn = (on: boolean) => {
    try { on ? accountLocal.removeItem(OFF_KEY) : accountLocal.setItem(OFF_KEY, '1'); } catch { /* ignore */ }
    window.dispatchEvent(new Event(HISTORY_EVENT));
};

export const recordView = (post: Post) => {
    if (!post?.uri || !post.uri.startsWith('at://') || !isHistoryOn()) return;
    const entry: HistoryEntry = {
        uri: post.uri,
        seenAt: Date.now(),
        authorName: post.author?.displayName || post.author?.handle || '',
        authorHandle: post.author?.handle || '',
        authorAvatar: post.author?.avatarUrl,
        text: (post.text || '').slice(0, 200),
        thumb: post.thumbUrl || post.imageUrl || undefined,
        isVideo: !!post.videoUrl,
    };
    save([entry, ...getHistory().filter(e => e.uri !== post.uri)]);
};

export const removeFromHistory = (uris: Set<string>) => save(getHistory().filter(e => !uris.has(e.uri)));

export const clearHistory = () => save([]);
