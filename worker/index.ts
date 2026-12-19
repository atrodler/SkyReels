/**
 * Cloudflare worker in front of the built app (`wrangler.jsonc`). Everything is served from `dist/` as before; the
 * worker only answers `/oauth-client-metadata.json`, the description of the app that Bluesky's sign-in server
 * reads for "Sign in with Bluesky" (`src/services/oauthMetadata.ts`). It is built from the address it is asked at, so
 * every deployment (testing, main) describes itself.
 */
import { OAUTH_METADATA_PATH, oauthClientMetadata } from '../src/services/oauthMetadata';

interface Env { ASSETS: { fetch(request: Request): Promise<Response> } }

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === OAUTH_METADATA_PATH) {
            return new Response(JSON.stringify(oauthClientMetadata(url.origin)), {
                headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=600' },
            });
        }
        return env.ASSETS.fetch(request);
    },
};
