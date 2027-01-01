import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { detectorInput } from '../utils/detectorInput';

/** Runs the detector apart from the page, so that the screen never stops (services/aiGuess.ts). First the model, then pictures. */
export type GuessJob = { model: ArrayBuffer } | { px: Uint8ClampedArray; width: number; height: number };
/** How much a picture looks made with AI, 0 to 1. */
export type GuessAnswer = { score: number } | { failed: string };

const scope = self as unknown as { onmessage: ((e: MessageEvent<GuessJob>) => void) | null; postMessage: (answer: GuessAnswer) => void };
env.wasm.numThreads = 1;
env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };
let session: Promise<InferenceSession> | undefined;

scope.onmessage = async ({ data }) => {
    try {
        if ('model' in data) { session = InferenceSession.create(data.model); await session; return; }
        const detector = await session!;
        const input = new Tensor('float32', detectorInput(data.px, data.width, data.height), [1, 3, 384, 384]);
        const out = await detector.run({ [detector.inputNames[0]]: input });
        scope.postMessage({ score: 1 / (1 + Math.exp(-Number(out[detector.outputNames[0]].data[0]))) });
    } catch (e) { scope.postMessage({ failed: String(e) }); }
};
