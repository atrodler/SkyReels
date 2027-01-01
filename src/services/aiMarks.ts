import type { Post } from '../types';
import { loadPart } from '../utils/newVersion';

/**
 * Is a post's picture or video made with AI? Only what can be proved or what its author says (owner 2027-01-01): never a
 * guess from how it looks. docs/specs/feed.md, *Made with AI*.
 *  1. `authorTag`: a clear hashtag (#aiart), read from the words: free.
 *  2. `firstLook`: the file's own structure, about 16 kB of the original on its author's server; the signature is checked
 *     only when the file says AI (`aiProof.ts`, loaded then).
 *  3. `fullCheck` ("Check for AI"): every picture, whole, with the notes nobody signed.
 */

/** The file's signed mark says so, and its signature is a known maker's. */
export type AiMark = { by: 'mark'; parts: boolean; tool?: string; signer?: string; date?: string };
export type AiSign = AiMark | { by: 'author'; tag: string };
/** `claim`: a file says it is AI but nothing proves who wrote it. `marked` of `files`: how many carry the mark. */
export type AiAnswer = { sign: AiSign | null; claim?: boolean; files?: number; marked?: number };

export type AiFile = { did: string; cid: string; video: boolean };

// --- What the author says ---------------------------------------------------------

/** Hashtags that say how the picture was made. Not #ai (the subject) nor a tool's name alone. */
const AI_TAGS = new Set(['aiart', 'aiartwork', 'aiartist', 'aiartists', 'aiartcommunity', 'aiartgallery', 'aigenerated', 'aigeneratedart', 'aigeneratedimage', 'aigeneratedimages',
    'aigeneratedvideo', 'aigeneratedcontent', 'generatedbyai', 'generatedwithai', 'madewithai', 'madebyai', 'createdwithai', 'aiimage', 'aiimages', 'aivideo', 'aivideos',
    'aianimation', 'aiphotography', 'aiphoto', 'aiillustration', 'midjourneyart', 'midjourneyai', 'stablediffusionart']);
/** Someone writing against it uses the same hashtags: then they say nothing about this picture. */
const AGAINST = /^(no|not|anti|stop|never|fuck|ban|against|without)(gen(erative)?)?ai|^(human(made)?art|humanmade|notoai\w*|aitheft|aislop|artbyhumans?)$/;
const WORDS_AGAINST = /\b(no|not|isn['’]t|never|without|anti|stop)[ -](an? |made (with|by) )?(gen(erative)?[ -]?)?ai\b/i;

/** The post whose picture or video is on screen: a quote without its own shows the quoted one's. */
const ownerOf = (post: Post): Post => (post.quotedPost && !post.quoterHasOwnMedia ? post.quotedPost : post);

const FILE = /^https:\/\/(?:cdn\.bsky\.app\/img\/[^/]+\/plain|video\.bsky\.app\/watch)\/(did:[^/]+)\/([a-z0-9]{50,})/;
const fileOf = (url: string | undefined, video: boolean): AiFile[] => {
    const found = url && decodeURIComponent(url).match(FILE);
    return found ? [{ did: found[1], cid: found[2], video }] : [];
};

/** A post's own pictures or video as they were uploaded. None for words, a link's card or a GIF. */
export const filesOf = (shown: Post): AiFile[] => {
    const post = ownerOf(shown);
    if (post.videoUrl) return fileOf(post.videoUrl, true);
    const embed = post.raw?.embed as { $type?: string; media?: { $type?: string } } | undefined;
    if ((embed?.media?.$type ?? embed?.$type ?? '').includes('external')) return [];
    return (post.images ?? [post.imageUrl]).flatMap((url) => fileOf(url, false));
};

export const authorTag = (shown: Post): AiSign | null => {
    const post = ownerOf(shown);
    if (!filesOf(shown).length) return null;
    const record = post.raw?.record as { tags?: unknown } | undefined;
    const tags = [
        ...(post.facets ?? []).flatMap((f) => f.features.flatMap((x) => ('tag' in x && typeof x.tag === 'string' ? [x.tag] : []))),
        ...(Array.isArray(record?.tags) ? record.tags.filter((t): t is string => typeof t === 'string') : []),
    ];
    const plain = (tag: string) => tag.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (WORDS_AGAINST.test(post.text) || tags.some((t) => AGAINST.test(plain(t)))) return null;
    const tag = tags.find((t) => AI_TAGS.has(plain(t)));
    return tag ? { by: 'author', tag } : null;
};

// --- Reading the original file ----------------------------------------------------

/** The author keeps their posts on a server of their own: the app may only read Bluesky's. */
export class OtherServerError extends Error {}

const servers = new Map<string, Promise<string>>();
const serverOf = (did: string): Promise<string> => {
    let asked = servers.get(did);
    if (!asked) {
        asked = (async () => {
            if (!did.startsWith('did:plc:')) throw new OtherServerError(did);
            const res = await fetch(`https://plc.directory/${did}`, { signal: AbortSignal.timeout(10_000) });
            if (!res.ok) throw new Error(`plc.directory ${res.status}`);
            const { service } = await res.json() as { service?: { id: string; serviceEndpoint: string }[] };
            const url = new URL(service?.find((s) => s.id.endsWith('#atproto_pds'))?.serviceEndpoint ?? '');
            // index.html's security policy lets the app reach no other.
            if (!url.hostname.endsWith('.bsky.network')) throw new OtherServerError(url.hostname);
            return url.origin;
        })();
        servers.set(did, asked);
        asked.catch((e) => { if (!(e instanceof OtherServerError)) servers.delete(did); });
    }
    return asked;
};

const ask = async (file: AiFile, range?: [from: number, to: number]): Promise<Response> => {
    const server = await serverOf(file.did);
    const res = await fetch(`${server}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(file.did)}&cid=${file.cid}`, {
        headers: range ? { Range: `bytes=${range[0]}-${range[1]}` } : undefined, signal: AbortSignal.timeout(range ? 15_000 : 90_000),
    });
    if (!res.ok) throw new Error(`getBlob ${res.status}`);
    return res;
};

export type ReadAt = (from: number, length: number) => Promise<Uint8Array>;
const text = (b: Uint8Array, at: number, length: number) => String.fromCharCode(...b.subarray(at, at + length));
const big = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const little = (b: Uint8Array, at: number) => ((b[at + 3] << 24) | (b[at + 2] << 16) | (b[at + 1] << 8) | b[at]) >>> 0;
/** C2PA's own box in a video (ISO BMFF `uuid`). */
const C2PA_UUID = 'd8fec3d61b0e483c92975828877ec481';
const HEAD = 16_384, STEP = 64, MAX_STEPS = 24;

/**
 * Whether the file has the place where Content Credentials go, jumping from one part of the file to the next (a JPEG's
 * segments, a PNG's or WebP's chunks, a video's boxes) without reading what is in them: a WebP has it at its very end.
 */
export const hasMarkPlace = async (read: ReadAt): Promise<boolean> => {
    const head = await read(0, HEAD);
    const at = async (from: number): Promise<Uint8Array> => (from + STEP <= head.length ? head.subarray(from, from + STEP) : read(from, STEP));
    const walk = async (start: number, next: (b: Uint8Array) => boolean | number): Promise<boolean> => {
        let pos = start, asked = 0;
        for (let i = 0; i < 400 && asked < MAX_STEPS; i++) {
            if (pos + STEP > head.length) {
                if (head.length < HEAD && pos >= head.length) return false; // the whole file was in the first read
                asked++;
            }
            const b = await at(pos);
            if (b.length < 8) return false;
            const step = next(b);
            if (typeof step === 'boolean') return step;
            if (!(step > 0)) return false;
            pos += step;
        }
        return false;
    };
    if (head[0] === 0xff && head[1] === 0xd8) {
        return walk(2, (b) => {
            if (b[0] !== 0xff || b[1] === 0xda || b[1] === 0xd9) return false; // the picture itself starts
            if (b[1] === 0xff) return 1;
            return b[1] === 0xeb && text(b, 4, 2) === 'JP' ? true : 2 + ((b[2] << 8) | b[3]);
        });
    }
    if (big(head, 0) === 0x89504e47) return walk(8, (b) => (text(b, 4, 4) === 'caBX' ? true : text(b, 4, 4) === 'IDAT' ? false : 12 + big(b, 0)));
    if (text(head, 0, 4) === 'RIFF' && text(head, 8, 4) === 'WEBP') {
        // A plain WebP ("VP8 " / "VP8L" first) is often only its picture: one jump tells.
        const end = 8 + little(head, 4);
        let pos = 12;
        return walk(12, (b) => {
            if (text(b, 0, 4) === 'C2PA') return true;
            const size = 8 + little(b, 4) + (little(b, 4) & 1);
            pos += size;
            return pos >= end ? false : size;
        });
    }
    if (text(head, 4, 4) === 'ftyp') {
        return walk(0, (b) => {
            if (text(b, 4, 4) === 'uuid' && [...b.subarray(8, 24)].map((x) => x.toString(16).padStart(2, '0')).join('') === C2PA_UUID) return true;
            const size = big(b, 0);
            return size === 1 ? big(b, 8) * 2 ** 32 + big(b, 12) : size === 0 ? false : size;
        });
    }
    return false;
};

const reader = (file: AiFile): ReadAt => async (from, length) => {
    try {
        const res = await ask(file, [from, from + length - 1]);
        if (res.status === 206) return new Uint8Array(await res.arrayBuffer());
        // A server that sends it all anyway: only what was asked for is read.
        const parts: Uint8Array[] = [];
        let got = 0;
        const body = res.body!.getReader();
        while (got < from + length) { const { done, value } = await body.read(); if (done) break; parts.push(value); got += value.length; }
        body.cancel().catch(() => {});
        const all = new Uint8Array(got);
        let pos = 0;
        for (const part of parts) { all.set(part, pos); pos += part.length; }
        return all.slice(from, from + length);
    } catch (e) {
        if ((e as Error).message === 'getBlob 416') return new Uint8Array(); // past its end
        throw e;
    }
};

const find = (bytes: Uint8Array, words: string): boolean => {
    const first = words.charCodeAt(0);
    for (let i = bytes.indexOf(first); i >= 0; i = bytes.indexOf(first, i + 1)) {
        let k = 1;
        while (k < words.length && bytes[i + k] === words.charCodeAt(k)) k++;
        if (k === words.length) return true;
    }
    return false;
};
/** The photo standards' word for "made with AI" (IPTC digital source type), also inside "compositeWith…". */
const saysAi = (bytes: Uint8Array) => find(bytes, 'rainedAlgorithmicMedia');
/** What the free picture makers write in a PNG: their settings (AUTOMATIC1111 and its kin, ComfyUI, NovelAI). */
const saysGenerator = (bytes: Uint8Array) => bytes[0] === 0x89 && ((find(bytes, 'parameters') && find(bytes, 'Sampler: ') && find(bytes, 'CFG scale: ')) || (find(bytes, '"class_type"') && find(bytes, 'KSampler')));

/** The signed mark of a file, or null when it doesn't say AI or nobody known signed it. */
const provenIn = async (whole: Blob): Promise<AiMark | null> => (await loadPart(() => import('./aiProof'))).proveAi(whole);

/** Above this the first look leaves a marked file for "Check for AI". */
const FIRST_LOOK_MAX = 10_000_000;
/** Above this only a marked file is read whole, and never above `WHOLE_MAX`. */
const NOTES_MAX = 30_000_000, WHOLE_MAX = 200_000_000;

const sizeOf = (res: Response) => Number(res.headers.get('content-length')) || 0;
const wholeFile = async (file: AiFile, max: number): Promise<Blob | null> => {
    const res = await ask(file);
    if (sizeOf(res) > max) { res.body?.cancel().catch(() => {}); return null; }
    return res.blob();
};

/** By itself, for the post on screen: its first picture or its video. */
export const firstLook = async (file: AiFile): Promise<AiMark | null> => {
    if (!await hasMarkPlace(reader(file))) return null;
    const whole = await wholeFile(file, FIRST_LOOK_MAX);
    // Cameras sign their photos too: those never load what checks signatures.
    if (!whole || !saysAi(new Uint8Array(await whole.arrayBuffer()))) return null;
    return provenIn(whole);
};

const fullLook = async (file: AiFile): Promise<{ mark: AiMark | null; claim: boolean }> => {
    const whole = await wholeFile(file, NOTES_MAX) ?? (await hasMarkPlace(reader(file)) ? await wholeFile(file, WHOLE_MAX) : null);
    if (!whole) return { mark: null, claim: false };
    const bytes = new Uint8Array(await whole.arrayBuffer());
    const ai = saysAi(bytes);
    const mark = ai ? await provenIn(whole) : null;
    return { mark, claim: !mark && (ai || saysGenerator(bytes)) };
};

/** "Check for AI": throws when a file can't be read and the others prove nothing. */
export const fullCheck = async (post: Post): Promise<AiAnswer> => {
    const files = filesOf(post);
    const marks: AiMark[] = [];
    let claim = false, failed: unknown;
    for (const file of files) { // one at a time: ten whole photos at once are heavy on a phone
        try {
            const found = await fullLook(file);
            if (found.mark) marks.push(found.mark);
            claim ||= found.claim;
        } catch (e) { failed ??= e; }
    }
    const author = authorTag(post);
    if (failed && !marks.length) throw failed;
    return { sign: marks.find((m) => !m.parts) ?? marks[0] ?? author, claim: claim && !marks.length, files: files.length, marked: marks.length };
};
