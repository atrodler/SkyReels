/**
 * Real numbers for the Trends tab's network card (design "A", owner 2026-12-08,
 * docs/history/design/trends/options-1.png). Nothing here is estimated or invented:
 *
 * - The last 24 h: Jetstream keeps about a day of the network's events and can replay them
 *   from a `cursor` (microseconds). For every hour we read a short slice (`SLICE_S`) and count
 *   the records created, by kind → actions per second at that hour. Hours already read are kept
 *   on this device (`STORE_KEY`), so after the first visit only the newest hour is read.
 * - Now: the live stream is listened to for `MEASURE_MS` once, and closed.
 * - Servers / accounts: the relay's list of hosts (`com.atproto.sync.listHosts`), kept 6 h.
 */

const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe';
const RELAY = 'https://relay1.us-east.bsky.network';
const HOUR = 3600e3;
// 1 s per hour: about 400 events, ~200 kB; the first visit reads 24 of them (~5 MB), later visits only the new hour.
const SLICE_S = 1;
const SAMPLE_TIMEOUT_MS = 10000;
/** How long the live stream is listened to for the number of now (~1 MB). */
const MEASURE_MS = 3000;
const PARALLEL = 4;
const STORE_KEY = 'skyreels_network_day';
const HOSTS_KEY = 'skyreels_network_hosts';
const HOSTS_TTL = 6 * HOUR;

export interface NetworkSample {
    /** The hour this sample stands for (ms, start of the hour). */
    at: number;
    /** Records created per second, all kinds. */
    all: number;
    post: number;
    like: number;
    repost: number;
    follow: number;
}

export interface NetworkHosts {
    /** Active servers (PDS) the relay follows. */
    active: number;
    /** Accounts on those servers. */
    accounts: number;
    at: number;
}

const KINDS: Record<string, keyof Omit<NetworkSample, 'at' | 'all'>> = {
    'app.bsky.feed.post': 'post',
    'app.bsky.feed.like': 'like',
    'app.bsky.feed.repost': 'repost',
    'app.bsky.graph.follow': 'follow',
};

const read = <T,>(key: string): T | null => {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : null; } catch { return null; }
};
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or blocked */ } };

/** Is this Jetstream message a newly created record? Cheap: no JSON parsing. */
const isCreate = (data: unknown) => typeof data === 'string' && data.includes('"operation":"create"');

/**
 * Records created per second right now: listens for `MEASURE_MS` from the first message on, closes and says the number
 * (null if it can't). With the app out of sight it stops, and starts again when it is back. Returns how to give up.
 */
export const measureNow = (onDone: (rate: number | null) => void): (() => void) => {
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const close = () => {
        clearTimeout(timer);
        const open = ws;
        ws = null;
        try { open?.close(); } catch { /* already closed */ }
    };
    const giveUp = () => { close(); document.removeEventListener('visibilitychange', onSeen); };
    const finish = (rate: number | null) => { giveUp(); onDone(rate); };
    const listen = () => {
        let created = 0;
        let from = 0;
        timer = setTimeout(() => finish(null), SAMPLE_TIMEOUT_MS);
        try { ws = new WebSocket(JETSTREAM); } catch { finish(null); return; }
        const mine = ws;
        ws.onmessage = (m) => {
            if (ws !== mine) return;
            if (!from) {
                from = performance.now();
                clearTimeout(timer);
                timer = setTimeout(() => finish(created / ((performance.now() - from) / 1000)), MEASURE_MS);
            }
            if (isCreate(m.data)) created++;
        };
        ws.onclose = () => { if (ws === mine) finish(null); };
    };
    const onSeen = () => { close(); if (!document.hidden) listen(); };
    document.addEventListener('visibilitychange', onSeen);
    if (!document.hidden) listen();
    return giveUp;
};

/** Reads `SLICE_S` seconds of the network starting at `startMs` and counts what was created. Null if it can't. */
const sampleAt = (startMs: number): Promise<NetworkSample | null> => new Promise((resolve) => {
    let ws: WebSocket;
    try { ws = new WebSocket(`${JETSTREAM}?cursor=${Math.round(startMs * 1000)}`); } catch { resolve(null); return; }
    const counts = { all: 0, post: 0, like: 0, repost: 0, follow: 0 };
    let first: number | null = null;
    let done = false;
    const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { ws.close(); } catch { /* already closed */ }
        if (!ok) { resolve(null); return; }
        const per = (n: number) => n / SLICE_S;
        resolve({ at: Math.floor(startMs / HOUR) * HOUR, all: per(counts.all), post: per(counts.post), like: per(counts.like), repost: per(counts.repost), follow: per(counts.follow) });
    };
    const timer = setTimeout(() => finish(false), SAMPLE_TIMEOUT_MS);
    ws.onmessage = (m) => {
        /** One Jetstream event: its time (microseconds) and, for a new record, which kind. */
        let e: { time_us?: number; kind?: string; commit?: { operation?: string; collection: string } };
        try { e = JSON.parse(m.data as string); } catch { return; }
        if (typeof e.time_us !== 'number') return;
        if (first === null) first = e.time_us;
        if (e.time_us! - first! > SLICE_S * 1e6) { finish(true); return; }
        if (e.kind !== 'commit' || e.commit?.operation !== 'create') return;
        counts.all++;
        const kind = KINDS[e.commit.collection];
        if (kind) counts[kind]++;
    };
    ws.onerror = () => finish(false);
    ws.onclose = () => finish(false); // closed before the slice was complete
});

/**
 * The last 24 hours, one sample per hour, oldest first. Hours kept from earlier visits are
 * reused; missing ones are read (a few at a time). `onProgress` gets the list as it fills in.
 */
export const loadNetworkDay = async (onProgress?: (samples: NetworkSample[]) => void, now = Date.now()): Promise<NetworkSample[]> => {
    const thisHour = Math.floor(now / HOUR) * HOUR;
    const hours = Array.from({ length: 24 }, (_, i) => thisHour - (23 - i) * HOUR);
    const kept = new Map<number, NetworkSample>();
    for (const s of read<NetworkSample[]>(STORE_KEY) ?? []) if (hours.includes(s.at)) kept.set(s.at, s);
    const list = () => hours.map(h => kept.get(h)).filter(Boolean) as NetworkSample[];
    onProgress?.(list());
    // Newest first, so the right side of the chart fills in first. The current hour is read a
    // little before now (Jetstream needs the slice to exist); past hours at their middle.
    const missing = hours.filter(h => !kept.has(h)).reverse();
    for (let i = 0; i < missing.length; i += PARALLEL) {
        const got = await Promise.all(missing.slice(i, i + PARALLEL).map(h =>
            sampleAt(h === thisHour ? Math.max(h, now - (SLICE_S + 30) * 1000) : h + HOUR / 2)));
        for (const s of got) if (s) kept.set(s.at, s);
        write(STORE_KEY, list());
        onProgress?.(list());
    }
    return list();
};

/** Active servers and their accounts, from the relay (kept 6 h). Throws when it can't be read. */
export const getNetworkHosts = async (now = Date.now()): Promise<NetworkHosts> => {
    const kept = read<NetworkHosts>(HOSTS_KEY);
    if (kept && now - kept.at < HOSTS_TTL) return kept;
    let cursor = '';
    let active = 0;
    let accounts = 0;
    for (let page = 0; page < 30; page++) {
        const res = await fetch(`${RELAY}/xrpc/com.atproto.sync.listHosts?limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
        if (!res.ok) throw new Error(`listHosts ${res.status}`);
        const body = await res.json();
        for (const h of body.hosts ?? []) if (h.status === 'active') { active++; accounts += h.accountCount ?? 0; }
        cursor = body.cursor;
        if (!cursor || !(body.hosts ?? []).length) break;
    }
    if (!active) throw new Error('listHosts: no hosts');
    const hosts = { active, accounts, at: now };
    write(HOSTS_KEY, hosts);
    return hosts;
};

/** 1,234 → "1.2k", 31,711,748 → "31.7M". */
export const compactNumber = (n: number) =>
    n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${Math.round(n)}`;
