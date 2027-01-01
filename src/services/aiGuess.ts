import { Capacitor } from '@capacitor/core';
import { APP_HOST } from './env';
import { readOriginal, type AiFile } from './aiMarks';
import { eachMoment } from './videoFrames';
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
/** `picture`: the one that looks most like AI, from 1. For a video they are its moments: `picture`, how many look like AI. */
export type Guess = { level: GuessLevel; picture: number; of: number };
export type GuessStep = { doing: 'download'; part: number } | { doing: 'look'; picture: number; of: number };
/** Of a video, this many stills, spread evenly. */
export const MOMENTS = 6;

const levelOf = (score: number): GuessLevel => (score >= STRONG ? 'strong' : score >= SOME ? 'some' : 'none');

const logit = (score: number) => { const p = Math.min(1 - 1e-7, Math.max(1e-7, score)); return Math.log(p / (1 - p)); };
/** One still alone says little: "some" asks for two, "strong" for all of them together. A real TV interview gave 5.7: docs/specs/feed.md. */
const STRONG_TOGETHER = 6;
export const videoLevel = (moments: number[]): GuessLevel => {
    const some = moments.filter((s) => s >= SOME).length >= 2;
    return !some ? 'none' : moments.reduce((sum, s) => sum + logit(s), 0) / moments.length >= STRONG_TOGETHER ? 'strong' : 'some';
};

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
const pixelsIn = (source: CanvasImageSource, w: number, h: number) => {
    const k = Math.min(1, Math.sqrt(MOST_PIXELS / (w * h)));
    const width = Math.max(1, Math.floor(w * k)), height = Math.max(1, Math.floor(h * k));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, width, height);
    return { px: ctx.getImageData(0, 0, width, height).data, width, height };
};
const pixelsOf = async (file: AiFile) => {
    const picture = await createImageBitmap(await readOriginal(file));
    try { return pixelsIn(picture, picture.width, picture.height); } finally { picture.close(); }
};

/** Same file, same answer: a picture's score, or one for each moment of a video. */
const scores = new Map<string, number[]>();

/** Looks at each picture, or at a video's moments, one at a time. Throws when one can't be looked at, or when `signal` stops it. */
export const guessAi = async (files: AiFile[], tell: (step: GuessStep) => void, signal: AbortSignal): Promise<Guess> => {
    let worker: Worker | undefined;
    const video = files.find((f) => f.video), of = video ? MOMENTS : files.length;
    try {
        if (files.some((f) => !scores.has(f.cid))) {
            const model = await (await getModel((part) => tell({ doing: 'download', part }))).arrayBuffer();
            signal.throwIfAborted();
            tell({ doing: 'look', picture: 1, of });
            worker = new Worker(new URL('./aiGuessWorker.ts', import.meta.url), { type: 'module' });
            worker.postMessage({ model } satisfies GuessJob, [model]);
            const scoreOf = (job: ReturnType<typeof pixelsIn>) => new Promise<number>((resolve, reject) => {
                signal.throwIfAborted();
                signal.addEventListener('abort', () => reject(signal.reason), { once: true });
                worker!.onerror = (e) => reject(new Error(e.message || 'No detector'));
                worker!.onmessage = ({ data }: MessageEvent<GuessAnswer>) => ('score' in data ? resolve(data.score) : reject(new Error(data.failed)));
                worker!.postMessage(job satisfies GuessJob, [job.px.buffer]);
            });
            if (video) {
                const moments: number[] = [];
                await eachMoment(video, MOMENTS, signal, async (still, moment) => {
                    tell({ doing: 'look', picture: moment, of });
                    moments.push(await scoreOf(pixelsIn(still, still.videoWidth, still.videoHeight)));
                });
                scores.set(video.cid, moments);
            } else for (const [i, file] of files.entries()) {
                if (scores.has(file.cid)) continue;
                tell({ doing: 'look', picture: i + 1, of });
                scores.set(file.cid, [await scoreOf(await pixelsOf(file))]);
            }
        }
        if (video) {
            const moments = scores.get(video.cid)!;
            return { level: videoLevel(moments), picture: moments.filter((s) => s >= SOME).length, of };
        }
        const all = files.map((f) => scores.get(f.cid)![0]), most = Math.max(...all);
        return { level: levelOf(most), picture: all.indexOf(most) + 1, of: files.length };
    } finally { worker?.terminate(); } // its memory (about 180 MB) goes back at once
};
