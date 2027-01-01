import { createC2pa, Context, Reader, type C2pa } from '@contentauth/c2pa-web';
import wasmUrl from '@contentauth/c2pa-web/resources/c2pa.wasm?url';
import trustUrl from '../assets/c2pa-trust-list.pem?url';
import { readStore, type Store } from '../utils/aiStore';
import type { AiMark } from './aiMarks';

/*
 * Checks the signature of a file's Content Credentials with the standard's own library (C2PA) and its public list of known
 * makers. Heavy (3.4 MB to download, once): loaded only for a file that says it was made with AI (services/aiMarks.ts).
 */
type Ready = { c2pa: C2pa; context: Context };
let ready: Promise<Ready> | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
/** Its memory is given back after this long without use. */
const IDLE_MS = 60_000;

const start = async (): Promise<Ready> => {
    const res = await fetch(trustUrl);
    if (!res.ok) throw new Error(`trust list ${res.status}`);
    const trustAnchors = await res.text();
    const c2pa = await createC2pa({ wasmSrc: new URL(wasmUrl, location.href).href });
    return { c2pa, context: new Context({ verify: { verifyTrust: true, ocspFetch: false, remoteManifestFetch: false }, trust: { trustAnchors } }) };
};

const release = () => {
    const was = ready;
    ready = undefined;
    was?.then(({ c2pa }) => c2pa.dispose()).catch(() => {});
};

let last: Promise<unknown> = Promise.resolve();
const proveNow = async (file: Blob): Promise<AiMark | null> => {
    clearTimeout(idle);
    ready ??= start();
    try {
        const { c2pa, context } = await ready.catch((e) => { ready = undefined; throw e; });
        const reader = await Reader.fromBlob(c2pa, file.type, file, context);
        if (!reader) return null;
        try { return readStore(await reader.manifestStore() as unknown as Store); } finally { await reader.free(); }
    } finally {
        idle = setTimeout(release, IDLE_MS);
    }
};
/** One at a time. */
export const proveAi = (file: Blob): Promise<AiMark | null> => {
    const mine = last.then(() => proveNow(file));
    last = mine.catch(() => {});
    return mine;
};
