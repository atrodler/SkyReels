import { getActiveDid } from './atp';

/**
 * What the account searched, newest first (owner 2026-12-09, docs/history/design/search/options-2.png): words,
 * #tags and people opened from the search. Kept on this device only, one list per account.
 */
export type SearchHistoryEntry =
    | { kind: 'term'; q: string }
    | { kind: 'tag'; q: string }
    | { kind: 'user'; did: string; handle: string; name: string; avatar?: string };

const MAX = 100;
const keyOf = () => `SKYREELS_SEARCH_HISTORY_${getActiveDid() || 'anon'}`;
const sameEntry = (a: SearchHistoryEntry, b: SearchHistoryEntry) =>
    a.kind === 'user' ? b.kind === 'user' && a.did === b.did : b.kind === a.kind && b.q.toLowerCase() === a.q.toLowerCase();
const listeners = new Set<() => void>();

export const getSearchHistory = (): SearchHistoryEntry[] => {
    try {
        const list = JSON.parse(localStorage.getItem(keyOf()) || '[]');
        return Array.isArray(list) ? list : [];
    } catch { return []; }
};

const save = (list: SearchHistoryEntry[]) => {
    try { localStorage.setItem(keyOf(), JSON.stringify(list.slice(0, MAX))); } catch { /* full or blocked: the list just isn't kept */ }
    listeners.forEach((l) => l());
};

/** Puts an entry first (moved up if it was already there). A query starting with # is a tag. */
export const addSearchHistory = (entry: SearchHistoryEntry) => {
    if (entry.kind !== 'user' && !entry.q.trim()) return;
    const clean: SearchHistoryEntry = entry.kind === 'user' ? entry : { kind: entry.q.trim().startsWith('#') ? 'tag' : 'term', q: entry.q.trim() };
    save([clean, ...getSearchHistory().filter((e) => !sameEntry(e, clean))]);
};

export const removeSearchHistory = (entry: SearchHistoryEntry) => save(getSearchHistory().filter((e) => !sameEntry(e, entry)));
export const clearSearchHistory = () => save([]);
export const onSearchHistoryChange = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
