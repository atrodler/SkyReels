/**
 * Which domains a server of the network gives its people (`eurosky.social` → `eurosky.social`, `mu.social`): the
 * server's own public answer (`describeServer`). The app asks it here, at its own address, so a person's phone never
 * contacts an independent server (docs/specs/profile.md, *Name and server*). Used by the Cloudflare worker and, in
 * development, by Vite (`vite.config.ts`).
 */
export const SERVER_DOMAINS_PATH = '/server-domains';
const DAY = 86_400;
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z]$/;
/** Names that only mean something inside a private network. */
const PRIVATE = /\.(local|localhost|internal|lan|home|arpa|test|invalid|example|onion)$/;

const answer = (body: object, status: number, maxAge: number) => new Response(JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${maxAge}`, 'x-content-type-options': 'nosniff' },
});

export const answerServerDomains = async (url: URL): Promise<Response> => {
    const host = (url.searchParams.get('host') ?? '').toLowerCase();
    if (!DOMAIN.test(host) || PRIVATE.test(host)) return answer({ error: 'host' }, 400, DAY);
    try {
        const res = await fetch(`https://${host}/xrpc/com.atproto.server.describeServer`, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } });
        if (!res.ok) throw new Error(String(res.status));
        const text = await res.text();
        if (text.length > 100_000) throw new Error('too long');
        const given = (JSON.parse(text) as { availableUserDomains?: unknown }).availableUserDomains;
        if (!Array.isArray(given)) throw new Error('no list');
        const domains = given.filter((d): d is string => typeof d === 'string').map((d) => d.toLowerCase().replace(/^\./, '')).filter((d) => DOMAIN.test(d)).slice(0, 50);
        return answer({ domains }, 200, DAY);
    } catch {
        return answer({ error: 'no answer' }, 502, 600);
    }
};
