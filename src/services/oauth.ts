/**
 * "Sign in with Bluesky" (OAuth), as the AT Protocol docs recommend for apps people sign in to
 * (guides/oauth, `@atproto/oauth-client-browser`). The app-password sign-in stays as it is.
 *
 * - The button sends the browser to Bluesky's own sign-in page (`signIn('https://bsky.social')`); Bluesky sends it
 *   back to the app's root with `?state=…&code=…`, which `finishSignIn()` turns into a session.
 * - The library keeps each account's tokens (DPoP-bound, renewed by itself) in IndexedDB; the app's account list
 *   (`SKYREELS_SESSIONS`) only marks the account `oauth: true` and restores it by DID.
 * - Only where Bluesky can send the browser back: an `https://` address (its `client_id` is the JSON served by
 *   `worker/index.ts`), or `http://127.0.0.1` in development (a "loopback" client, no JSON needed). Not on
 *   `http://localhost` or a LAN address.
 * - In the Android app (owner 2026-12-29) Bluesky's page opens in the phone's browser and comes back through an address only
 *   this app opens (`androidSignInReturn`); the answer then goes the same way as on the web. It needs to know where the
 *   app is published (`APP_HOST`, given when the APK is built); without it, the button is not shown.
 * - The library is loaded only when it is used.
 */
import { Capacitor } from '@capacitor/core';
import type { OAuthSession } from '@atproto/oauth-client-browser';
import { App as CapApp } from '@capacitor/app';
import { APP_HOST } from './env';
import { androidSignInReturn, OAUTH_SCOPE, oauthAndroidClientMetadata, oauthClientMetadata } from './oauthMetadata';

const isAndroidApp = Capacitor.isNativePlatform();

const isLoopbackIp = () => location.hostname === '127.0.0.1' || location.hostname === '[::1]';

/** Whether "Sign in with Bluesky" can work where the app is open. */
export const oauthAvailable = (): boolean =>
    typeof window !== 'undefined' && (isAndroidApp ? !!APP_HOST : location.protocol === 'https:' || isLoopbackIp());

let client: Promise<import('@atproto/oauth-client-browser').BrowserOAuthClient> | null = null;
const getClient = () => (client ??= import('@atproto/oauth-client-browser').then(({ BrowserOAuthClient, buildAtprotoLoopbackClientMetadata }) =>
    new BrowserOAuthClient({
        handleResolver: 'https://bsky.social',
        responseMode: 'query',
        clientMetadata: isAndroidApp ? oauthAndroidClientMetadata(APP_HOST)
            : location.protocol === 'https:'
            ? oauthClientMetadata(location.origin)
            : buildAtprotoLoopbackClientMetadata({ scope: OAUTH_SCOPE, redirect_uris: [`http://${location.host}/`] }),
    })));

/** Goes to Bluesky's sign-in page. Only returns (throws) if it could not get there. */
export const startSignIn = async (): Promise<void> => {
    const c = await getClient();
    // Leaving the app's own address opens the phone's browser and the app stays where it was. Not `signIn`: it takes that for
    // having come back without signing in, and cancels after 5 s.
    if (isAndroidApp) window.location.href = (await c.authorize('https://bsky.social')).href;
    else await c.signIn('https://bsky.social');
};

const LAST_RETURN = 'SKYREELS_LAST_SIGN_IN_RETURN';
/** The Android app: the phone's browser came back from Bluesky's page (the app was open, or this opens it). The answer goes to the
 *  address bar, as on the web, and the app starts again with it. Once each: Android repeats it when the app is opened again. */
export const listenForSignInReturn = () => {
    if (!isAndroidApp || !oauthAvailable()) return;
    const take = (address?: string) => {
        if (!address?.startsWith(androidSignInReturn(APP_HOST))) return;
        const { search } = new URL(address);
        if (!search || localStorage.getItem(LAST_RETURN) === search) return;
        localStorage.setItem(LAST_RETURN, search);
        location.replace(`${location.pathname}${search}`);
    };
    void CapApp.addListener('appUrlOpen', ({ url }) => take(url));
    void CapApp.getLaunchUrl().then((launch) => take(launch?.url)).catch(() => {});
};

/** Whether this page load is Bluesky sending the browser back after its sign-in page. */
export const isSignInReturn = (): boolean => {
    if (!oauthAvailable()) return false;
    const params = new URLSearchParams(location.search);
    return params.has('state') && (params.has('code') || params.has('error'));
};

/** Turns Bluesky's answer into a session, and takes the answer out of the address bar (once used it is invalid,
 *  and a reload must not try it again). Throws if the person cancelled or it failed. */
export const finishSignIn = async (): Promise<OAuthSession> => {
    const params = new URLSearchParams(location.search);
    // Before the app starts its own history steps (services/backNavigation.ts): same entry, without the query.
    window.history.replaceState(window.history.state, '', location.pathname + location.hash);
    const c = await getClient();
    const { session } = await (isAndroidApp ? c.initCallback(params, androidSignInReturn(APP_HOST)) : c.initCallback(params));
    return session;
};

/** The stored session of an account signed in with Bluesky (tokens renewed if needed). Throws if it is gone. */
export const restoreSession = async (did: string): Promise<OAuthSession> => (await getClient()).restore(did);

/** Signs the account out on Bluesky's side too, and forgets its tokens. */
export const revokeSession = async (did: string): Promise<void> => (await getClient()).revoke(did);
