/** The detector's picture: 384 × 384 from the middle of one whose short side is 440. */
const SHORT = 440, CROP = 384;
const MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711];

const cubic = (x: number) => {
    x = Math.abs(x);
    return x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0;
};
/** For each of `count` pixels from `first`, of a side going from `from` to `to`: where it starts to read and how much of each. */
const weights = (from: number, to: number, first: number, count: number) => Array.from({ length: count }, (_, i) => {
    const scale = from / to, wide = Math.max(1, scale), centre = (first + i + 0.5) * scale;
    const start = Math.max(0, Math.trunc(centre - 2 * wide + 0.5)), end = Math.min(from, Math.trunc(centre + 2 * wide + 0.5));
    const w = Float64Array.from({ length: end - start }, (_, k) => cubic((start + k + 0.5 - centre) / wide));
    const sum = w.reduce((a, b) => a + b, 0);
    return { start, w: w.map((v) => v / sum) };
});

/**
 * Pixels (RGBA) to what the detector reads. Made smaller exactly as it was when it was taught and measured (Pillow's
 * bicubic): a browser's own way differs, and the answer changes with it.
 */
export const detectorInput = (px: Uint8ClampedArray, width: number, height: number): Float32Array => {
    const k = SHORT / Math.min(width, height), w = Math.max(CROP, Math.round(width * k)), h = Math.max(CROP, Math.round(height * k));
    const across = weights(width, w, (w - CROP) >> 1, CROP), down = weights(height, h, (h - CROP) >> 1, CROP);
    const top = down[0].start, bottom = down[CROP - 1].start + down[CROP - 1].w.length;
    const rows = new Uint8ClampedArray((bottom - top) * CROP * 3); // it rounds by itself
    for (let y = top; y < bottom; y++) for (let x = 0; x < CROP; x++) {
        const { start, w: part } = across[x];
        let r = 0, g = 0, b = 0;
        for (let i = 0, at = (y * width + start) * 4; i < part.length; i++, at += 4) { r += px[at] * part[i]; g += px[at + 1] * part[i]; b += px[at + 2] * part[i]; }
        rows.set([r, g, b], ((y - top) * CROP + x) * 3);
    }
    const out = new Float32Array(3 * CROP * CROP), one = new Uint8ClampedArray(1);
    for (let y = 0; y < CROP; y++) {
        const { start, w: part } = down[y];
        for (let x = 0; x < CROP; x++) for (let c = 0; c < 3; c++) {
            let sum = 0;
            for (let i = 0, at = ((start - top) * CROP + x) * 3 + c; i < part.length; i++, at += CROP * 3) sum += rows[at] * part[i];
            one[0] = sum;
            out[(c * CROP + y) * CROP + x] = (one[0] / 255 - MEAN[c]) / STD[c];
        }
    }
    return out;
};
