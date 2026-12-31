import { agent, accountServer } from './atp';

/**
 * Real numbers for Settings → Network Status (design "4B", owner 2026-12-31, docs/history/design/network-status/status-4.png).
 * Nothing here is invented:
 *
 * - The last 24 h: Jetstream keeps about a day and a half of the network's events and can replay them from a `cursor`
 *   (microseconds). For every hour a short slice (`SLICE_S`) is read and what was created is counted, by kind, what the posts
 *   carry and their language. Hours already read are kept on this device (`STORE_KEY`): later visits read only the new ones.
 * - The last hour (just before now) and the same moment yesterday: a longer slice (`NOW_S`), read at every visit.
 * - Services: how long each one takes to answer. Problems: Bluesky's own status page.
 * - Servers / accounts: the relay's list of hosts (`com.atproto.sync.listHosts`), kept 6 h.
 *
 * Everything takes an `AbortSignal`: leaving the page stops it.
 */

const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe';
const RELAY = 'https://relay1.us-east.bsky.network';
const STATUS = 'https://status.bsky.app';
export const HOUR = 3600e3;
// 1 s per hour: about 400 events, ~250 kB; the first visit reads 24 of them (~6 MB), later visits only the new hours.
const SLICE_S = 1;
/** The last hour and the one it is compared with (~750 kB each). */
const NOW_S = 3;
const SAMPLE_TIMEOUT_MS = 10000;
const PARALLEL = 4;
const STORE_KEY = 'skyreels_network_hours';
const HOSTS_KEY = 'skyreels_network_servers';
const HOSTS_TTL = 6 * HOUR;

export type PostKind = 'text' | 'photos' | 'links' | 'quotes' | 'videos';

export interface NetworkSample {
    /** The hour this sample stands for (ms, start of the hour). */
    at: number;
    /** Records created per second, all kinds. */
    all: number;
    post: number;
    like: number;
    repost: number;
    follow: number;
    /** Of the posts read: what they carry, and in which language they say they are. */
    carries: Partial<Record<PostKind, number>>;
    langs: Record<string, number>;
}

export interface NetworkHosts {
    /** Active servers (PDS) the relay follows. */
    active: number;
    /** Accounts on those servers. */
    accounts: number;
    /** Accounts on servers that aren't Bluesky's. */
    outside: number;
    /** The biggest of those: name and accounts. */
    top: [string, number][];
    at: number;
}

const KINDS: Record<string, 'post' | 'like' | 'repost' | 'follow'> = {
    'app.bsky.feed.post': 'post',
    'app.bsky.feed.like': 'like',
    'app.bsky.feed.repost': 'repost',
    'app.bsky.graph.follow': 'follow',
};

const read = <T,>(key: string): T | null => {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : null; } catch { return null; }
};
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or blocked */ } };

interface RawPostRecord { langs?: string[]; embed?: { $type?: string; media?: { $type?: string } } }
const CARRIES: Record<string, PostKind> = {
    'app.bsky.embed.images': 'photos', 'app.bsky.embed.gallery': 'photos', 'app.bsky.embed.external': 'links', 'app.bsky.embed.record': 'quotes', 'app.bsky.embed.video': 'videos',
};

/** Reads `seconds` of the network starting at `startMs` and counts what was created. Null if it can't. */
const sampleAt = (startMs: number, seconds: number, signal: AbortSignal): Promise<NetworkSample | null> => new Promise((resolve) => {
    let ws: WebSocket;
    if (signal.aborted) { resolve(null); return; }
    try { ws = new WebSocket(`${JETSTREAM}?cursor=${Math.round(startMs * 1000)}`); } catch { resolve(null); return; }
    const counts = { all: 0, post: 0, like: 0, repost: 0, follow: 0 };
    const carries: NetworkSample['carries'] = {}, langs: NetworkSample['langs'] = {};
    let first: number | null = null;
    let done = false;
    const giveUp = () => finish(false);
    const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', giveUp);
        try { ws.close(); } catch { /* already closed */ }
        const per = (n: number) => n / seconds;
        resolve(ok ? { at: Math.floor(startMs / HOUR) * HOUR, all: per(counts.all), post: per(counts.post), like: per(counts.like), repost: per(counts.repost), follow: per(counts.follow), carries, langs } : null);
    };
    const timer = setTimeout(giveUp, SAMPLE_TIMEOUT_MS);
    signal.addEventListener('abort', giveUp);
    ws.onmessage = (m) => {
        if (done) return;
        /** One Jetstream event: its time (microseconds) and, for a new record, which kind. */
        let e: { time_us?: number; kind?: string; commit?: { operation?: string; collection: string; record?: RawPostRecord } };
        try { e = JSON.parse(m.data as string); } catch { return; }
        if (typeof e.time_us !== 'number') return;
        if (first === null) first = e.time_us;
        if (e.time_us - first > seconds * 1e6) { finish(true); return; }
        if (e.kind !== 'commit' || e.commit?.operation !== 'create') return;
        counts.all++;
        const kind = KINDS[e.commit.collection];
        if (kind) counts[kind]++;
        if (kind !== 'post') return;
        const { embed, langs: said } = e.commit.record ?? {};
        const what = CARRIES[embed?.media?.$type ?? embed?.$type ?? ''] ?? 'text';
        carries[what] = (carries[what] ?? 0) + 1;
        const lang = said?.[0]?.split('-')[0].toLowerCase();
        if (lang) langs[lang] = (langs[lang] ?? 0) + 1;
    };
    ws.onerror = giveUp;
    ws.onclose = giveUp; // closed before the slice was complete
});

/** A moment just past: Jetstream needs the slice to exist. */
const justBefore = (now: number) => now - (NOW_S + 30) * 1000;

/**
 * The last 24 hours, one sample per hour, oldest first; the last one is of just before now, always read again. Hours kept from
 * earlier visits are reused; missing ones are read, a few at a time. `onProgress` gets the list as it fills in.
 */
export const loadNetworkDay = async (onProgress: (samples: NetworkSample[]) => void, signal: AbortSignal, now = Date.now()): Promise<void> => {
    const thisHour = Math.floor(now / HOUR) * HOUR;
    const hours = Array.from({ length: 24 }, (_, i) => thisHour - (23 - i) * HOUR);
    const kept = new Map<number, NetworkSample>();
    for (const s of read<NetworkSample[]>(STORE_KEY) ?? []) if (hours.includes(s.at)) kept.set(s.at, s);
    const list = () => hours.map(h => kept.get(h)).filter((s) => s !== undefined);
    onProgress(list());
    // Newest first, so the right side of the chart fills in first. Past hours are read at their middle.
    const missing = hours.filter(h => h === thisHour || !kept.has(h)).reverse();
    for (let i = 0; i < missing.length && !signal.aborted; i += PARALLEL) {
        const got = await Promise.all(missing.slice(i, i + PARALLEL).map(async h => {
            const s = await (h === thisHour ? sampleAt(justBefore(now), NOW_S, signal) : sampleAt(h + HOUR / 2, SLICE_S, signal));
            return s && { ...s, at: h };
        }));
        for (const s of got) if (s) kept.set(s.at, s);
        write(STORE_KEY, list());
        if (!signal.aborted) onProgress(list());
    }
};

/** Records created per second at this same moment yesterday. */
export const loadYesterday = async (signal: AbortSignal, now = Date.now()) => (await sampleAt(justBefore(now) - 24 * HOUR, NOW_S, signal))?.all ?? null;

export type ServiceId = 'server' | 'feeds' | 'relay' | 'accounts' | 'live';
export interface ServiceAnswer {
    id: ServiceId;
    /** What answered, e.g. the address of your server. */
    where: string;
    /** How long it took (ms); null: it didn't answer. */
    ms: number | null;
}

const ANSWER_TIMEOUT_MS = 8000;
const timed = async (ask: () => Promise<unknown>): Promise<number | null> => {
    const from = performance.now();
    try { await ask(); return Math.round(performance.now() - from); } catch { return null; }
};
const health = (address: string, signal: AbortSignal) => timed(async () => {
    const res = await fetch(address, { cache: 'no-store', signal });
    if (!res.ok) throw new Error(`${res.status}`);
});
const jetstreamOpens = (signal: AbortSignal) => timed(() => new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(JETSTREAM);
    signal.addEventListener('abort', () => { ws.close(); reject(new Error('too slow')); });
    ws.onopen = () => { ws.close(); resolve(); };
    ws.onerror = () => reject(new Error('closed'));
}));

/** Asks each service once, all together, and says how long it took. */
export const loadServices = async (leaving: AbortSignal): Promise<ServiceAnswer[]> => {
    const asking = new AbortController(), { signal } = asking, stop = () => asking.abort();
    leaving.addEventListener('abort', stop);
    const timer = setTimeout(stop, ANSWER_TIMEOUT_MS);
    const [where, server, feeds, relay, accounts, live] = await Promise.all([
        accountServer().catch(() => ''),
        timed(() => agent.com.atproto.server.describeServer({}, { signal })),
        health('https://public.api.bsky.app/xrpc/_health', signal),
        health(`${RELAY}/xrpc/_health`, signal),
        health('https://plc.directory/_health', signal),
        jetstreamOpens(signal),
    ]);
    clearTimeout(timer);
    leaving.removeEventListener('abort', stop);
    return [
        { id: 'server', where, ms: server },
        { id: 'feeds', where: 'AppView', ms: feeds },
        { id: 'relay', where: 'joins every server', ms: relay },
        { id: 'accounts', where: 'plc.directory', ms: accounts },
        { id: 'live', where: 'Jetstream', ms: live },
    ];
};

export interface NetworkProblem {
    title: string;
    /** When it began, and when it was solved (null: it goes on). */
    from: number;
    to: number | null;
}

const unescape = (text: string) => text.replace(/&(lt|gt|quot|apos|#39|amp);/g, (_, c: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", amp: '&' })[c]!);
const tag = (xml: string, name: string) => unescape(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1].trim() ?? '');

/** The problems (not the planned works) of Bluesky's status feed, newest first. */
export const problemsFrom = (rss: string): NetworkProblem[] => rss.split('<item>').slice(1).flatMap((item) => {
    const about = tag(item, 'description'), from = Date.parse(tag(item, 'pubDate'));
    if (!/Type:\s*Incident/.test(about) || Number.isNaN(from)) return [];
    const lasted = /Duration:([^\n]*)/.exec(about)?.[1] ?? '';
    const part = (unit: string) => Number(new RegExp(`(\\d+) ${unit}`).exec(lasted)?.[1] ?? 0);
    const solved = /\bResolved\b/.test(about);
    return [{ title: tag(item, 'title'), from, to: solved ? from + (part('day') * 24 + part('hour')) * HOUR + part('minute') * 60e3 : null }];
}).sort((a, b) => b.from - a.from);

/** What Bluesky says of itself: its word for now ('UP', 'HASISSUES', 'UNDERMAINTENANCE') and its problems. Throws when it can't be read. */
export const loadProblems = async (signal: AbortSignal): Promise<{ says: string; problems: NetworkProblem[] }> => {
    const ask = async (path: string) => {
        const res = await fetch(`${STATUS}/${path}`, { signal });
        if (!res.ok) throw new Error(`${path} ${res.status}`);
        return res;
    };
    const [summary, history] = await Promise.all([ask('api/v2/summary.json').then((r) => r.json()), ask('history.rss').then((r) => r.text())]);
    if (!history.includes('<channel>')) throw new Error('history.rss: not a feed');
    return { says: summary?.page?.status ?? '', problems: problemsFrom(history) };
};

/** Active servers and their accounts, from the relay (kept 6 h). Throws when it can't be read. */
export const getNetworkHosts = async (signal: AbortSignal, now = Date.now()): Promise<NetworkHosts> => {
    const kept = read<NetworkHosts>(HOSTS_KEY);
    if (kept && now - kept.at < HOSTS_TTL) return kept;
    let cursor = '';
    const servers: [string, number][] = [];
    for (let page = 0; page < 30; page++) {
        const res = await fetch(`${RELAY}/xrpc/com.atproto.sync.listHosts?limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal });
        if (!res.ok) throw new Error(`listHosts ${res.status}`);
        const body = await res.json();
        for (const h of body.hosts ?? []) if (h.status === 'active') servers.push([h.hostname, h.accountCount ?? 0]);
        cursor = body.cursor;
        if (!cursor || !(body.hosts ?? []).length) break;
    }
    if (!servers.length) throw new Error('listHosts: no hosts');
    const sum = (list: [string, number][]) => list.reduce((a, s) => a + s[1], 0);
    const outside = servers.filter(([name]) => !/(^|\.)bsky\.(network|social)$/.test(name)).sort((a, b) => b[1] - a[1]);
    const hosts = { active: servers.length, accounts: sum(servers), outside: sum(outside), top: outside.slice(0, 5), at: now };
    write(HOSTS_KEY, hosts);
    return hosts;
};

/** 1,234 → "1.2k", 31,711,748 → "31.7M". */
export const compactNumber = (n: number) =>
    n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${Math.round(n)}`;
