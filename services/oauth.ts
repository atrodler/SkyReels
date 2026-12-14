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
 *   `http://localhost`, a LAN address, or inside the Android app (that needs its own redirect setup).
 * - The library is loaded only when it is used.
 */
import { Capacitor } from '@capacitor/core';
import type { OAuthSession } from '@atproto/oauth-client-browser';
import { OAUTH_SCOPE, oauthClientMetadata } from './oauthMetadata';

const isLoopbackIp = () => location.hostname === '127.0.0.1' || location.hostname === '[::1]';

/** Whether "Sign in with Bluesky" can work where the app is open. */
export const oauthAvailable = (): boolean =>
    typeof window !== 'undefined' && !Capacitor.isNativePlatform() && (location.protocol === 'https:' || isLoopbackIp());

let client: Promise<import('@atproto/oauth-client-browser').BrowserOAuthClient> | null = null;
const getClient = () => (client ??= import('@atproto/oauth-client-browser').then(({ BrowserOAuthClient, buildAtprotoLoopbackClientMetadata }) =>
    new BrowserOAuthClient({
        handleResolver: 'https://bsky.social',
        responseMode: 'query',
        clientMetadata: location.protocol === 'https:'
            ? oauthClientMetadata(location.origin)
            : buildAtprotoLoopbackClientMetadata({ scope: OAUTH_SCOPE, redirect_uris: [`http://${location.host}/`] }),
    })));

/** Goes to Bluesky's sign-in page. Only returns (throws) if it could not get there. */
export const startSignIn = async (): Promise<void> => {
    const c = await getClient();
    await c.signIn('https://bsky.social');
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
    const { session } = await c.initCallback(params);
    return session;
};

/** The stored session of an account signed in with Bluesky (tokens renewed if needed). Throws if it is gone. */
export const restoreSession = async (did: string): Promise<OAuthSession> => (await getClient()).restore(did);

/** Signs the account out on Bluesky's side too, and forgets its tokens. */
export const revokeSession = async (did: string): Promise<void> => (await getClient()).revoke(did);
