/**
 * "Sign in with Bluesky" (OAuth) — the app's description for Bluesky's sign-in server.
 *
 * The AT Protocol docs (guides/oauth) identify a browser app by a `client_id` that is the URL of this JSON, served
 * by the app itself at a fixed HTTPS address. It is built from the address the app is opened at, so the same code
 * works on every deployment: the Cloudflare worker (`worker/index.ts`) serves it at
 * `/oauth-client-metadata.json`, and the app gives the same object to the OAuth library (`services/oauth.ts`).
 * No imports: the worker bundles this file on its own.
 */

/** What the app may do with the account: everything a Bluesky app does (`transition:generic`), messages
 *  (`transition:chat.bsky`) and reading the account's email for Settings (`transition:email`). */
export const OAUTH_SCOPE = 'atproto transition:generic transition:chat.bsky transition:email';

export const OAUTH_METADATA_PATH = '/oauth-client-metadata.json';

export const oauthClientMetadata = (origin: string) => ({
    client_id: `${origin}${OAUTH_METADATA_PATH}`,
    client_name: 'SkyReels',
    client_uri: origin,
    logo_uri: `${origin}/icon-192.png`,
    // Back to the app's root; the answer comes in the query (`?state=…&code=…`), not after `#`: the app uses `#` routes.
    redirect_uris: [`${origin}/`] as [string],
    scope: OAUTH_SCOPE,
    grant_types: ['authorization_code', 'refresh_token'] as ['authorization_code', 'refresh_token'],
    response_types: ['code'] as ['code'],
    token_endpoint_auth_method: 'none' as const,
    application_type: 'web' as const,
    dpop_bound_access_tokens: true as const,
});
