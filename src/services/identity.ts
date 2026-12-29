import type { AppBskyActorDefs } from '@atproto/api';
import { agent } from './atp';
import { hostOf, isBlueskyHost, knownServer, serverAt, type HandleServer } from './handleServer';

/**
 * What the Network identity drawer shows (docs/specs/profile.md, *Network identity*): read at the source, never
 * guessed. Three separate questions, so each row fills in by itself and a failed one says it couldn't be checked:
 *  1. `getIdentityLog`: the public register of accounts (plc.directory): server, handle and what changed.
 *  2. `checkHandle`: whose account the handle leads to.
 *  3. `getServerState`: whether their server answers and what it says about the account.
 * Each throws when it can't know.
 */

const TIMEOUT_MS = 10_000;
/** Bluesky's relay: it follows every server of the network. The app may only connect to Bluesky's own addresses and
 *  the register (Content-Security-Policy in index.html), so an independent server's state is asked here. */
const RELAY = 'https://relay1.us-east.bsky.network';
const PUBLIC_API = 'https://public.api.bsky.app';

const ask = async (url: string): Promise<{ status: number; body: Record<string, unknown> | unknown[] }> => {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
    return { status: res.status, body: await res.json() };
};

// ── Who verified them ───────────────────────────────────────────────────────

interface Verifier { did: string; name: string; avatar?: string; at: string }
export interface Verification {
    /** A trusted source itself: Bluesky chose it to verify others. */
    isVerifier: boolean;
    /** The trusted sources whose verification is valid now, the first one first. */
    by: Verifier[];
    /** They have one, but Bluesky doesn't count it as valid. Why isn't said: it doesn't tell. */
    onlyInvalid: boolean;
}
type VerificationState = AppBskyActorDefs.VerificationState | undefined;
const validOnes = (state: VerificationState) => (state?.verifications ?? []).filter((v) => v.isValid).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
/** What a verification says; `people` = who gave it, for their photos and present names (without them, the name Bluesky sends with it). */
export const readVerification = (state: VerificationState, people: AppBskyActorDefs.ProfileViewDetailed[] = []): Verification => {
    const valid = validOnes(state);
    return {
        isVerifier: state?.trustedVerifierStatus === 'valid',
        by: valid.map((v) => {
            const who = people.find((p) => p.did === v.issuer);
            return { did: v.issuer, name: who?.displayName || v.issuerDisplayName || who?.handle || v.issuerHandle || 'Unknown verifier', avatar: who?.avatar, at: v.createdAt };
        }),
        onlyInvalid: state?.trustedVerifierStatus !== 'valid' && !valid.length && !!state?.verifications.length,
    };
};
/** Exactly what Bluesky answers about the account, asked now. */
export const getVerification = async (did: string): Promise<Verification> => {
    const state = (await agent.getProfile({ actor: did })).data.verification;
    const givers = [...new Set(validOnes(state).map((v) => v.issuer))].slice(0, 25);
    return readVerification(state, givers.length ? await agent.getProfiles({ actors: givers }).then((r) => r.data.profiles, () => []) : []);
};

// ── The register ────────────────────────────────────────────────────────────

/** One entry of an account's public log (the old kind has `handle` / `service`, the current one lists). */
interface LogEntry {
    createdAt: string;
    nullified?: boolean;
    operation: {
        type?: string;
        handle?: string;
        service?: string;
        alsoKnownAs?: string[];
        services?: { atproto_pds?: { endpoint?: string } };
    };
}

export type IdentityChange = 'handle' | 'own-domain' | 'no-domain' | 'to-independent' | 'to-bluesky' | 'server';
export interface IdentityLog {
    handle?: string;
    /** Their server's address (https://…). */
    pds?: string;
    createdAt?: string;
    /** Newest first, without old handles: someone may have changed theirs for privacy. null: this kind of ID keeps none. */
    changes: { kind: IdentityChange; at: string }[] | null;
    /** The identity itself was deleted by its owner. */
    deleted: boolean;
}

const handleIn = (op: LogEntry['operation']) => op.alsoKnownAs?.find((a) => a.startsWith('at://'))?.slice(5) ?? op.handle;
const pdsIn = (op: LogEntry['operation']) => op.services?.atproto_pds?.endpoint ?? op.service;

/** Reads an account's log: its state now and what changed on the way. `serverOf`: the server that gave a handle. */
export const readLog = (entries: LogEntry[], serverOf: (handle: string) => HandleServer = knownServer): IdentityLog => {
    const valid = entries.filter((e) => !e.nullified);
    const changes: NonNullable<IdentityLog['changes']> = [];
    let handle: string | undefined, pds: string | undefined, deleted = false;
    valid.forEach(({ operation: op, createdAt }, i) => {
        deleted = op.type === 'plc_tombstone';
        if (deleted) return;
        const nextHandle = handleIn(op);
        const nextPds = pdsIn(op);
        if (i > 0 && handle && nextHandle && nextHandle !== handle) {
            const before = serverOf(handle), after = serverOf(nextHandle);
            // Not known (undefined): only that it changed.
            changes.push({ kind: before && after === null ? 'own-domain' : before === null && after ? 'no-domain' : 'handle', at: createdAt });
        }
        if (i > 0 && pds && nextPds && hostOf(nextPds) !== hostOf(pds)) {
            const before = isBlueskyHost(hostOf(pds)), after = isBlueskyHost(hostOf(nextPds));
            // Bluesky moving people between its own machines isn't something they did.
            if (!(before && after)) changes.push({ kind: after ? 'to-bluesky' : before ? 'to-independent' : 'server', at: createdAt });
        }
        handle = nextHandle;
        pds = nextPds;
    });
    return { handle, pds, createdAt: valid[0]?.createdAt, changes: changes.reverse(), deleted };
};

export const getIdentityLog = async (did: string): Promise<IdentityLog> => {
    // did:web: the identity lives on the person's own site, with no register to ask.
    if (!did.startsWith('did:plc:')) return { changes: null, deleted: false };
    const { status, body } = await ask(`https://plc.directory/${did}/log/audit`);
    if (status !== 200 || !Array.isArray(body) || !body.length) throw new Error(`plc.directory ${status}`);
    const entries = body as LogEntry[];
    // Each handle as the server of that moment says; one that doesn't answer leaves it not known.
    const servers = new Map<string, HandleServer>();
    await Promise.all(entries.map(async ({ operation: op }) => {
        const handle = handleIn(op), host = hostOf(pdsIn(op));
        if (!handle || !host) return;
        const server = await serverAt(handle, host).catch(() => undefined);
        // Kept after moving away: given by any of its servers is enough.
        if (server !== undefined && !servers.get(handle)) servers.set(handle, server);
    }));
    return readLog(entries, (handle) => (servers.has(handle) ? servers.get(handle) : knownServer(handle)));
};

// ── The handle ──────────────────────────────────────────────────────────────

/** `theirs`: it leads to this account · `other`: to another one · `nowhere`: to none. */
export type HandleState = 'theirs' | 'other' | 'nowhere';

const publicHandle = async (did: string, handle: string): Promise<HandleState> => {
    const { status, body } = await ask(`${PUBLIC_API}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`);
    const found = (body as { did?: string }).did;
    if (status === 200 && found) return found === did ? 'theirs' : 'other';
    if (status === 400 && /unable to resolve/i.test(String((body as { message?: string }).message))) return 'nowhere';
    throw new Error(`resolveHandle ${status}`);
};

export const checkHandle = async (did: string, handle: string): Promise<HandleState> => {
    let first: HandleState | undefined;
    try { first = (await agent.resolveHandle({ handle })).data.did === did ? 'theirs' : 'other'; } catch { /* asked again below */ }
    if (first === 'theirs') return first;
    // A bad answer is said only when Bluesky's public service gives the same one: my server may remember an old answer.
    const second = await publicHandle(did, handle);
    if (first && second !== first) throw new Error('resolveHandle: two different answers');
    return second;
};

// ── The server ──────────────────────────────────────────────────────────────

export type AccountState = 'active' | 'takendown' | 'suspended' | 'deleted' | 'deactivated' | 'missing' | 'unknown';
export interface ServerState {
    /** undefined: the server isn't known (did:web). */
    host?: 'online' | 'quiet' | 'offline' | 'unknown';
    /** How long it took to answer (only Bluesky's servers, asked directly). */
    ms?: number;
    account: AccountState;
}

const readAccount = (status: number, body: unknown): AccountState => {
    const b = body as { active?: boolean; status?: string; error?: string };
    if (status === 200) {
        if (b.active) return 'active';
        return b.status === 'takendown' || b.status === 'suspended' || b.status === 'deleted' || b.status === 'deactivated' ? b.status : 'unknown';
    }
    return b.error === 'RepoNotFound' ? 'missing' : 'unknown';
};

export const getServerState = async (did: string, pds: string | undefined): Promise<ServerState> => {
    const host = hostOf(pds), repo = `/xrpc/com.atproto.sync.getRepoStatus?did=${encodeURIComponent(did)}`;
    if (host && isBlueskyHost(host)) {
        const start = performance.now();
        const { status, body } = await ask(`https://${host}${repo}`);
        if (status >= 500) throw new Error(`${host} ${status}`);
        return { host: 'online', ms: Math.max(1, Math.round(performance.now() - start)), account: readAccount(status, body) };
    }
    const [server, account] = await Promise.all([
        host ? ask(`${RELAY}/xrpc/com.atproto.sync.getHostStatus?hostname=${encodeURIComponent(host)}`) : null,
        ask(RELAY + repo),
    ]);
    const said = (server?.body as { status?: string } | undefined)?.status;
    // The relay not knowing the account proves nothing: it isn't their server.
    const state = readAccount(account.status, account.body);
    return {
        host: !server ? undefined : said === 'active' ? 'online' : said === 'idle' ? 'quiet' : said === 'offline' ? 'offline' : 'unknown',
        account: state === 'missing' ? 'unknown' : state,
    };
};
