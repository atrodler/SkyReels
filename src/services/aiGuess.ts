import { Capacitor } from '@capacitor/core';
import { APP_HOST } from './env';
import { readOriginal, type AiFile } from './aiMarks';
import type { GuessAnswer, GuessJob } from './aiGuessWorker';

/*
 * "Check for AI" when nothing proves it (owner 2027-01-01, docs/design/feed/ai-estimate*.png, "B"): a detector that runs on
 * this device looks at the picture itself and estimates. Never a proof, never a tag. What it gets right and wrong, measured:
 * docs/specs/feed.md. Nothing is downloaded until the person asks for it.
 */
const MODEL = '/models/ai-look-1.onnx', MODEL_SIZE = 24_745_049;
/** public/sw.js leaves it alone. */
const KEPT_IN = 'skyreels-ai-look';
/** The Android app doesn't carry it inside: it asks the published app (`.github/workflows/android-apk.yml`). */
const modelUrl = () => (Capacitor.isNativePlatform() && APP_HOST ? `https://${APP_HOST}${MODEL}` : MODEL);

/** From these on. Chosen so that "strong" is rarely said of something a person made. */
const SOME = 0.9961, STRONG = 0.999;
export type GuessLevel = 'none' | 'some' | 'strong';
/** `picture`: the one that looks most like AI, from 1. */
export type Guess = { level: GuessLevel; picture: number; of: number };
export type GuessStep = { doing: 'download'; part: number } | { doing: 'look'; picture: number; of: number };

const levelOf = (score: number): GuessLevel => (score >= STRONG ? 'strong' : score >= SOME ? 'some' : 'none');

// No `caches` on a plain http address: then it is asked for each time.
const kept = async () => (typeof caches === 'undefined' ? undefined : (await caches.open(KEPT_IN)).match(MODEL));
export const isModelKept = async () => { try { return !!await kept(); } catch { return false; } };

const download = async (tell: (part: number) => void): Promise<Blob> => {
    const res = await fetch(modelUrl());
    if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
    const parts: Uint8Array<ArrayBuffer>[] = [], body = res.body.getReader();
    let got = 0;
    for (;;) {
        const { done, value } = await body.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        tell(Math.min(1, got / MODEL_SIZE));
    }
    // A missing file comes back as the app's page.
    if (got !== MODEL_SIZE) throw new Error(`model of ${got} bytes`);
    const model = new Blob(parts);
    if (typeof caches !== 'undefined') await (await caches.open(KEPT_IN)).put(MODEL, new Response(model)).catch(() => {});
    return model;
};
let coming: Promise<Blob> | undefined;
let tellPart: (part: number) => void = () => {};
/** A download goes on when its drawer is closed, and the next check joins it. */
const getModel = async (tell: (part: number) => void): Promise<Blob> => {
    const before = await kept().catch(() => undefined);
    if (before) return before.blob();
    tellPart = tell;
    coming ??= download((part) => tellPart(part)).finally(() => { coming = undefined; });
    return coming;
};

/** An iPhone's canvas holds no more than this; making it smaller before the detector does changes its answer a little. */
const MOST_PIXELS = 16_000_000;
const pixelsOf = async (file: AiFile) => {
    const picture = await createImageBitmap(await readOriginal(file));
    try {
        const k = Math.min(1, Math.sqrt(MOST_PIXELS / (picture.width * picture.height)));
        const width = Math.max(1, Math.floor(picture.width * k)), height = Math.max(1, Math.floor(picture.height * k));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(picture, 0, 0, width, height);
        return { px: ctx.getImageData(0, 0, width, height).data, width, height };
    } finally { picture.close(); }
};

/** Same file, same answer. */
const scores = new Map<string, number>();

/** Looks at each picture, one at a time. Throws when one can't be looked at, or when `signal` stops it. */
export const guessAi = async (files: AiFile[], tell: (step: GuessStep) => void, signal: AbortSignal): Promise<Guess> => {
    let worker: Worker | undefined;
    try {
        if (files.some((f) => !scores.has(f.cid))) {
            const model = await (await getModel((part) => tell({ doing: 'download', part }))).arrayBuffer();
            signal.throwIfAborted();
            tell({ doing: 'look', picture: 1, of: files.length });
            worker = new Worker(new URL('./aiGuessWorker.ts', import.meta.url), { type: 'module' });
            worker.postMessage({ model } satisfies GuessJob, [model]);
            for (const [i, file] of files.entries()) {
                if (scores.has(file.cid)) continue;
                tell({ doing: 'look', picture: i + 1, of: files.length });
                const job = await pixelsOf(file);
                signal.throwIfAborted();
                scores.set(file.cid, await new Promise<number>((resolve, reject) => {
                    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
                    worker!.onerror = (e) => reject(new Error(e.message || 'No detector'));
                    worker!.onmessage = ({ data }: MessageEvent<GuessAnswer>) => ('score' in data ? resolve(data.score) : reject(new Error(data.failed)));
                    worker!.postMessage(job satisfies GuessJob, [job.px.buffer]);
                }));
            }
        }
        const all = files.map((f) => scores.get(f.cid)!), most = Math.max(...all);
        return { level: levelOf(most), picture: all.indexOf(most) + 1, of: files.length };
    } finally { worker?.terminate(); } // its memory (about 180 MB) goes back at once
};
