/**
 * A new version was published while the app was open (owner 2026-12-17: "Failed to fetch dynamically imported
 * module …/ProfileTab-….js"). Each version's parts have new file names and the old ones are gone from the server, so
 * the open page can't load a part it hadn't loaded yet. The page reloads once, by itself, and gets the new version.
 * If that happens again within a short while (a real network problem), the error screen shows instead, so it never
 * reloads in a loop.
 */

import type { ErrorLike } from '../types';

const RELOADED_AT = 'skyreels_new_version_reload';
const AGAIN_AFTER_MS = 20_000;

/** The error a browser gives when a part of the app (a JS file loaded later) can't be loaded. */
export const isMissingPartError = (error: unknown) =>
    /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i
        .test(String((error as ErrorLike)?.message ?? error ?? ''));

let reloading = false;
/** Reloads the page for the new version, unless it just did; says whether it is reloading. */
export const reloadForNewVersion = (): boolean => {
    if (reloading) return true;
    try {
        const last = Number(sessionStorage.getItem(RELOADED_AT) || 0);
        if (Date.now() - last < AGAIN_AFTER_MS) return false;
        sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    } catch { /* no storage: still reload once */ }
    reloading = true;
    window.location.reload();
    return true;
};
