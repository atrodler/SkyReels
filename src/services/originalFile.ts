/**
 * A picture or video as it was uploaded, on its author's own server. Bluesky's picture address (cdn.bsky.app) lets a page
 * show its copies but not read them (no CORS, seen 2027-01-01; video.bsky.app's covers do allow it): what needs the
 * pixels or the bytes asks here. docs/specs/bluesky-platform.md.
 */
export type OriginalFile = { did: string; cid: string };

const FILE = /^https:\/\/(?:cdn\.bsky\.app\/img\/[^/]+\/plain|video\.bsky\.app\/watch)\/(did:[^/]+)\/([a-z0-9]{50,})/;
/** Which file an address of Bluesky's shows; null for any other address. */
export const originalOf = (url: string): OriginalFile | null => {
    const found = decodeURIComponent(url).match(FILE);
    return found ? { did: found[1], cid: found[2] } : null;
};

const servers = new Map<string, Promise<string>>();
/** The server where an account keeps its files. Only `did:plc`: index.html's security policy reaches no other directory. */
export const serverOf = (did: string): Promise<string> => {
    let asked = servers.get(did);
    if (!asked) {
        asked = (async () => {
            const res = await fetch(`https://plc.directory/${did}`, { signal: AbortSignal.timeout(10_000) });
            if (!res.ok) throw new Error(`plc.directory ${res.status}`);
            const { service } = await res.json() as { service?: { id: string; serviceEndpoint: string }[] };
            return new URL(service?.find((s) => s.id.endsWith('#atproto_pds'))?.serviceEndpoint ?? '').origin;
        })();
        servers.set(did, asked);
        asked.catch(() => servers.delete(did));
    }
    return asked;
};

export const fileUrl = (server: string, file: OriginalFile) =>
    `${server}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(file.did)}&cid=${file.cid}`;

/** An address of the same picture whose pixels can be read. */
export const readablePicture = async (url: string): Promise<string> => {
    const file = url.startsWith('https://cdn.bsky.app/') ? originalOf(url) : null;
    return file ? fileUrl(await serverOf(file.did), file) : url;
};
