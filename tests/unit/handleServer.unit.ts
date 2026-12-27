import { afterEach, expect, it, vi } from 'vitest';
import { knownServer, serverAt } from '../../src/services/handleServer';
import { answerServerDomains } from '../../worker/serverDomains';

afterEach(() => vi.unstubAllGlobals());
const fetched = (body: unknown, status = 200) => { const f = vi.fn(async () => new Response(JSON.stringify(body), { status })); vi.stubGlobal('fetch', f); return f; };
const ask = async (host: string) => { const r = await answerServerDomains(new URL(`https://app.test/server-domains?host=${host}`)); return [r.status, await r.json()]; };

it('a name that can only be a domain of their own, a known server, and one that must be asked', () => {
    expect(knownServer('nytimes.com')).toBeNull();
    expect(knownServer('eurosky.social')).toBeNull(); // the server's own account
    expect(knownServer('@Ana.bsky.social')).toBe('bsky.social');
    expect(knownServer('ana.eurosky.social')).toBe('eurosky.social');
    expect(knownServer('ana.mastodon.social.ap.brid.gy')).toBe('ap.brid.gy');
    expect(knownServer('ana.senate.gov')).toBeUndefined();
    expect(knownServer('ana.notbsky.social')).toBeUndefined();
});

it('the account\'s own server decides: a domain it gives, or one of their own', async () => {
    const f = fetched({ domains: ['tiny.example', 'people.tiny.example'] });
    expect(await serverAt('ana.people.tiny.example', 'pds.tiny.example')).toBe('people.tiny.example');
    expect(await serverAt('ana.github.io', 'pds.tiny.example')).toBeNull();
    expect(f).toHaveBeenCalledTimes(1); // each server is asked once
    expect(await serverAt('ana.senate.gov', 'morel.us-east.host.bsky.network')).toBeNull(); // Bluesky's only give .bsky.social
    expect(f).toHaveBeenCalledTimes(1);
});

it('a server that doesn\'t answer leaves it not known', async () => {
    fetched({ error: 'no answer' }, 502);
    await expect(serverAt('ana.away.example', 'pds.away.example')).rejects.toThrow();
});

it('our address passes on only the domains a server declares, and asks nothing but servers', async () => {
    const f = fetched({ availableUserDomains: ['.eurosky.social', '.mu.social', 7, 'not a domain'], secret: 1 });
    expect(await ask('eurosky.social')).toEqual([200, { domains: ['eurosky.social', 'mu.social'] }]);
    expect(f.mock.calls[0]).toEqual(expect.arrayContaining(['https://eurosky.social/xrpc/com.atproto.server.describeServer']));
    for (const bad of ['', '127.0.0.1', 'localhost', 'router.local', 'a.com/x', 'a.com:8080', 'user@a.com']) expect((await ask(bad))[0]).toBe(400);
    expect(f).toHaveBeenCalledTimes(1);
    fetched('<html>');
    expect((await ask('page.example.com'))[0]).toBe(502);
});
