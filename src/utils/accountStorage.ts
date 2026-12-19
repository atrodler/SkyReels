/**
 * What the app keeps on the device is kept **per account** (owner 2026-12-17: "todo separado por cuenta, no se deben
 * mezclar"): the History, drafts, recent emojis and post languages, Explore / Feeds topics, the search view, the
 * settings stored on this device, where the home feed was. Each value lives under `<name>:<account did>`.
 * The active account can't change while a page is open (switching or adding one loads the page again,
 * `utils/queryCache.ts`), so the key is read when used.
 *
 * Values written before this, shared by every account, under the bare `<name>`: the first read takes such a
 * value over for the account active then, and removes it.
 */
import { get, set, del } from 'idb-keyval';

const activeDid = (): string => {
    try { return localStorage.getItem('SKYREELS_ACTIVE_DID') || 'signed-out'; } catch { return 'signed-out'; }
};

const accountKey = (name: string) => `${name}:${activeDid()}`;

const adopt = (store: Storage, name: string) => {
    const shared = store.getItem(name);
    if (shared === null) return;
    store.setItem(accountKey(name), shared);
    store.removeItem(name);
};

/** localStorage (or sessionStorage) for the active account. Never throws: blocked storage reads as empty. */
const accountStorage = (kind: 'local' | 'session' = 'local') => {
    const store = () => (kind === 'local' ? localStorage : sessionStorage);
    return {
        getItem: (name: string): string | null => {
            try { adopt(store(), name); return store().getItem(accountKey(name)); } catch { return null; }
        },
        setItem: (name: string, value: string) => {
            try { store().setItem(accountKey(name), value); } catch { /* full, private mode or blocked */ }
        },
        removeItem: (name: string) => {
            try { store().removeItem(accountKey(name)); } catch { /* blocked */ }
        },
    };
};

export const accountLocal = accountStorage('local');
export const accountSession = accountStorage('session');

/** IndexedDB (idb-keyval) for the active account, with the same take-over of a shared value. */
export const accountGetIdb = async <T>(name: string): Promise<T | undefined> => {
    const shared = await get<T>(name);
    if (shared !== undefined) {
        await set(accountKey(name), shared);
        await del(name);
    }
    return get<T>(accountKey(name));
};
export const accountSetIdb = (name: string, value: unknown) => set(accountKey(name), value);
