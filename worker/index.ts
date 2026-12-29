/**
 * Cloudflare worker in front of the built app (`wrangler.jsonc`). Everything is served from `dist/` as before; the
 * worker only answers three addresses. `/server-domains?host=…`: the domains a server gives its people (`serverDomains.ts`),
 * kept a day so each server is asked once for everybody. `/oauth-client-metadata.json`: the description of the app that Bluesky's sign-in server
 * reads for "Sign in with Bluesky" (`src/services/oauthMetadata.ts`; `-android.json`, the Android app's). It is built from the address it is asked at, so
 * every deployment (testing, main) describes itself.
 */
import { answerServerDomains, SERVER_DOMAINS_PATH } from './serverDomains';
import { OAUTH_ANDROID_METADATA_PATH, OAUTH_METADATA_PATH, oauthAndroidClientMetadata, oauthClientMetadata } from '../src/services/oauthMetadata';

interface Env { ASSETS: { fetch(request: Request): Promise<Response> } }

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === OAUTH_METADATA_PATH || url.pathname === OAUTH_ANDROID_METADATA_PATH) {
            const isAndroid = url.pathname === OAUTH_ANDROID_METADATA_PATH;
            return new Response(JSON.stringify(isAndroid ? oauthAndroidClientMetadata(url.hostname) : oauthClientMetadata(url.origin)), {
                headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=600' },
            });
        }
        if (url.pathname === SERVER_DOMAINS_PATH && request.method === 'GET') {
            const kept = (caches as unknown as { default: Cache }).default;
            const key = new Request(`${url.origin}${SERVER_DOMAINS_PATH}?host=${encodeURIComponent((url.searchParams.get('host') ?? '').toLowerCase())}`);
            const before = await kept.match(key);
            if (before) return before;
            const answer = await answerServerDomains(new URL(key.url));
            if (answer.ok) await kept.put(key, answer.clone());
            return answer;
        }
        return env.ASSETS.fetch(request);
    },
};
