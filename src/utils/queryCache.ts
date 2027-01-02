/**
 * The query cache saved on the device (feeds, notifications, profiles… `index.tsx`) is kept **per account**
 * (owner 2026-12-17: with two accounts, "Popular with friends" showed what the other account would see). Its key
 * is chosen once, when the page loads, from the active account; whenever the app ends up acting as another account
 * (switching, adding one, coming back from Sign in with Bluesky) the page loads again so that account's own cache
 * is the one in memory and the one saved.
 */

import { keys, del } from 'idb-keyval';

const ACTIVE_DID_KEY = 'SKYREELS_ACTIVE_DID';
const SESSIONS_KEY = 'SKYREELS_SESSIONS';
const PREFIX = 'skyreels_query_cache:';
/** The one cache every account shared before 2026-12-17 (TanStack's default key). */
const LEGACY_KEY = 'REACT_QUERY_OFFLINE_CACHE';

const readActiveDid = (): string | null => {
    try { return localStorage.getItem(ACTIVE_DID_KEY); } catch { return null; }
};

/** The account whose saved cache this page loaded. */
const loadedFor = readActiveDid();

const queryCacheKey = (did: string | null) => `${PREFIX}${did || 'signed-out'}`;

/** The key of the cache this page uses. */
export const loadedQueryCacheKey = () => queryCacheKey(loadedFor);

/** Whether this page's cache belongs to `did`. */
export const cacheIsFor = (did: string | null) => (did || null) === loadedFor;

const PLACE_KEY = 'SKYREELS_SIGN_IN_PLACE';
/** Where the app was when it asked to sign in (also kept while Bluesky's own page is open); null forgets it. */
export const rememberSignInPlace = (address: string | null) => {
    try { if (address) sessionStorage.setItem(PLACE_KEY, address); else sessionStorage.removeItem(PLACE_KEY); } catch { /* storage blocked */ }
};
const takeSignInPlace = (): string | null => {
    try { const place = sessionStorage.getItem(PLACE_KEY); sessionStorage.removeItem(PLACE_KEY); return place?.startsWith('/') && !place.startsWith('//') ? place : null; } catch { return null; }
};

/** Loads the page again for the account now active, without a Bluesky sign-in's answer in the address. */
export const reloadForAccount = () => {
    // (location.replace to the same address with a #… would only move to the fragment, not load again.)
    // What was open belonged to the account before; with none, it is a link opened before signing in: it stays.
    if (loadedFor) { reloadAtHome(); return; }
    const place = takeSignInPlace();
    if (place) {
        try { history.replaceState(history.state, '', place); } catch { /* ignore */ }
    } else if (new URLSearchParams(window.location.search).has('state')) {
        try { history.replaceState(history.state, '', window.location.pathname + window.location.hash); } catch { /* ignore */ }
    }
    window.location.reload();
};
/** Loads the page again on Home, whatever its address says is open. */
export const reloadAtHome = () => {
    try { history.replaceState(history.state, '', '/'); } catch { /* ignore */ }
    window.location.reload();
};

/** At start: deletes the old shared cache and the caches of accounts no longer signed in on this device (signing out
 *  reloads the page, so it is done here, where nothing is saving any more under their key). */
export const forgetOtherCaches = async () => {
    let signedIn: string[] = [];
    try { signedIn = (JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]') as { did: string }[]).map(s => s.did); } catch { /* none */ }
    const all = await keys();
    await Promise.all(all.map(String)
        .filter(k => k === LEGACY_KEY || (k.startsWith(PREFIX) && !signedIn.includes(k.slice(PREFIX.length)) && k !== queryCacheKey(loadedFor)))
        .map(k => del(k)));
};
