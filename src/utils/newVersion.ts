/**
 * A new version was published while the app was open (owner 2026-12-17: "Failed to fetch dynamically imported
 * module …/ProfileTab-….js"). Each version's parts have new file names and the old ones are gone from the server, so
 * the open page can't load a part it hadn't loaded yet. The page reloads once, by itself, and gets the new version.
 * If that happens again within a short while (a real network problem), the error screen shows instead, so it never
 * reloads in a loop.
 *
 * The same error comes when the connection is lost for a moment. Reloading then left the page empty and black for good
 * (owner 2027-01-01, on the first click on a photo's magnifier), so the page only reloads once the server answers; until
 * then the part is asked for again.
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

/** Whether the app's server answers. HEAD: the service worker leaves it alone, so it is never a kept copy that answers. */
const isReachable = () => fetch('/', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(() => true, () => false);

const ASK_AGAIN_MS = 2000;
/** Waits for the server to answer. */
export const whenReachable = async () => {
    while (!(await isReachable())) await new Promise((next) => setTimeout(next, ASK_AGAIN_MS));
};

/** Loads a part of the app; with no connection it waits for it instead of failing. */
export const loadPart = async <T,>(load: () => Promise<T>): Promise<T> => {
    for (;;) {
        try { return await load(); } catch (error) {
            // It is the part that is gone, not the connection: `vite:preloadError` or the error screen see to it.
            if (!isMissingPartError(error) || await isReachable()) throw error;
            await whenReachable();
        }
    }
};
