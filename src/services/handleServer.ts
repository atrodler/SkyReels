import { accountLocal } from '../utils/accountStorage';

/**
 * The server a handle belongs to: `ana.eurosky.social` is "ana" at the server eurosky.social, while `ana.senate.gov`
 * is a whole domain of its own. The name alone never says which (owner 2026-12-27: "saber diferenciarlo con certeza"), so
 * it is never guessed: the public register (plc.directory) says on which server the account lives, and that server says
 * which domains it gives its people. docs/specs/profile.md, *Name and server*.
 */

/** Servers' domains checked on 2026-12-27: every account found with one (10 to 70 of each) lives on that server.
 *  They only save asking; any other server is recognised by asking it. */
const KNOWN = [
    'bsky.social', 'eurosky.social', 'mu.social', 'snrd.social', 'sillysally.lol', 'myatproto.social', 'blacksky.app', 'wsocial.eu',
    'selfhosted.social', 'motherofgoddesses.win', 'northsky.social', 'taiwansky.social', 'oso.social', 'npmx.social', 'tngl.sh',
    'id.goat.navy', 'ein.place', 'ap.brid.gy',
];

export const hostOf = (url: string | undefined) => (url ?? '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
export const isBlueskyHost = (host: string) => host === 'bsky.social' || host.endsWith('.bsky.network');

/** The longest of `domains` the handle hangs from. */
const domainOf = (handle: string, domains: string[]) =>
    domains.filter((d) => handle.endsWith(`.${d}`)).sort((a, b) => b.length - a.length)[0] as string | undefined;

/** A server's domain · null: a domain, theirs or lent by a community (`ana.bsky.uy`; which one can't be known) · undefined: not known (yet). */
export type HandleServer = string | null | undefined;

const STORE = 'skyreels_handle_servers';
const KEEP_MS = 14 * 86_400_000, KEEP = 400;
type Saved = Record<string, [server: string | null, at: number]>;
let saved: Saved | undefined;
const answers = (): Saved => {
    if (!saved) {
        try { saved = JSON.parse(accountLocal.getItem(STORE) || '{}') as Saved; } catch { saved = {}; }
        saved = Object.fromEntries(Object.entries(saved).filter(([, [, at]]) => Date.now() - at < KEEP_MS));
    }
    return saved;
};

const clean = (handle: string) => handle.replace('@', '').toLowerCase();

/** What is known without asking. */
export const knownServer = (handle: string): HandleServer => {
    const name = clean(handle);
    // "ana.com": a server's domain with a name before it has three parts at least.
    if (name.split('.').length < 3) return null;
    return domainOf(name, KNOWN) ?? answers()[name]?.[0];
};

const hosts = new Map<string, Promise<string[]>>();
/** The domains a server gives, as it says itself (through our own address: worker/serverDomains.ts). Throws without an answer. */
const domainsOf = (host: string): Promise<string[]> => {
    if (isBlueskyHost(host)) return Promise.resolve(['bsky.social']);
    let asked = hosts.get(host);
    if (!asked) {
        asked = fetch(`/server-domains?host=${encodeURIComponent(host)}`, { signal: AbortSignal.timeout(10_000) }).then(async (r) => {
            if (!r.ok) throw new Error(`server-domains ${r.status}`);
            return (await r.json() as { domains: string[] }).domains;
        });
        hosts.set(host, asked);
        // Asked again later, not on every name that is drawn.
        asked.catch(() => setTimeout(() => hosts.delete(host), 5 * 60_000));
    }
    return asked;
};

/** For an account on this server (host). Throws when the server doesn't answer. */
export const serverAt = async (handle: string, host: string): Promise<string | null> => {
    const known = knownServer(handle);
    return known !== undefined ? known : domainOf(clean(handle), await domainsOf(host)) ?? null;
};

const listeners = new Set<() => void>();
export const onServerKnown = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

const asking = new Set<string>();
/** Finds out where the handle belongs; whoever listens (`onServerKnown`) draws it then. Without an answer it stays not known. */
export const askServer = async (handle: string, did: string): Promise<void> => {
    const name = clean(handle);
    if (knownServer(name) !== undefined || asking.has(name) || !did.startsWith('did:plc:') || name === 'handle.invalid') return;
    asking.add(name);
    try {
        const res = await fetch(`https://plc.directory/${did}`, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`plc.directory ${res.status}`);
        const { service } = await res.json() as { service?: { id: string; serviceEndpoint: string }[] };
        const host = hostOf(service?.find((s) => s.id.endsWith('#atproto_pds'))?.serviceEndpoint);
        if (!host) throw new Error('no server');
        const server = await serverAt(name, host);
        const all = Object.entries({ ...answers(), [name]: [server, Date.now()] as [string | null, number] });
        saved = Object.fromEntries(all.sort((a, b) => b[1][1] - a[1][1]).slice(0, KEEP));
        accountLocal.setItem(STORE, JSON.stringify(saved));
        asking.delete(name);
        listeners.forEach((l) => l());
    } catch {
        setTimeout(() => asking.delete(name), 5 * 60_000);
    }
};
