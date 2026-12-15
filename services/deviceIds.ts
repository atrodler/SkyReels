// The two ids Bluesky's own app sends with every request to Bluesky (social-app `src/lib/lexClient.ts`
// `withDeviceSessionHeaders` and `src/analytics/identifiers`, checked 2026-12-15): a random id for this
// device, kept for good, and a random id for this "session", replaced after 5 minutes without use. Bluesky's
// feeds ("Video"...) use them to know what this device was already served; without them some feeds kept
// returning the same posts on every refresh (owner 2026-12-15). They are random: nothing about the person.

const DEVICE_KEY = 'skyreels_device_id';
const SESSION_KEY = 'skyreels_session_id';
/** Like Bluesky's app: a session ends after 5 minutes without use. */
const SESSION_TTL_MS = 5 * 60 * 1000;

const newId = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });

let deviceId: string | null = null;
let session: { id: string; lastUsedAt: number } | null = null;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private mode: kept in memory */ } };

export const getDeviceId = (): string => {
    if (!deviceId) {
        deviceId = read(DEVICE_KEY) || newId();
        write(DEVICE_KEY, deviceId);
    }
    return deviceId;
};

/** The current session id; a new one when the last use was 5 minutes ago or more. Using it counts as use. */
export const getSessionId = (now = Date.now()): string => {
    if (!session) {
        try { session = JSON.parse(read(SESSION_KEY) || 'null'); } catch { session = null; }
    }
    if (!session?.id || !(now - (session.lastUsedAt ?? 0) < SESSION_TTL_MS)) session = { id: newId(), lastUsedAt: now };
    else session.lastUsedAt = now;
    write(SESSION_KEY, JSON.stringify(session));
    return session.id;
};

/** Only requests that go on to Bluesky's services (feeds, posts, chat), as its app does; not the account's own
 *  server calls (`com.atproto.*`). */
export const takesDeviceIds = (path: string) => /^\/xrpc\/(app|chat)\.bsky\./.test(path);

/** The same request with both ids added. */
export const withDeviceIds = (path: string, init?: RequestInit): RequestInit | undefined => {
    if (!takesDeviceIds(path)) return init;
    const headers = new Headers(init?.headers);
    headers.set('x-atproto-device-id', getDeviceId());
    headers.set('x-atproto-session-id', getSessionId());
    return { ...init, headers };
};
