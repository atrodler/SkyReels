import { describe, expect, it } from 'vitest';
import { detectorInput } from '../../src/utils/detectorInput';

const MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711];
const at = (width: number, height: number) => {
    const px = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px.set([(x * 7 + y * 3) % 256, (x * y) % 256, (x * x + y * 5) % 256, 255], (y * width + x) * 4);
    const out = detectorInput(px, width, height);
    return [[0, 0], [17, 300], [200, 191], [383, 383]].map(([y, x]) => [0, 1, 2].map((c) => Math.round((out[(c * 384 + y) * 384 + x] * STD[c] + MEAN[c]) * 255)));
};
const near = (got: number[][], want: number[][]) => got.flat().forEach((v, i) => expect(Math.abs(v - want.flat()[i])).toBeLessThanOrEqual(1));

describe('detectorInput', () => {
    // The right numbers come from Pillow (`resize(BICUBIC)` to a short side of 440, 384 × 384 from the middle), what the detector learned with.
    it('makes a big picture smaller as the detector learned it', () => near(at(900, 660), [[240, 126, 97], [137, 142, 71], [72, 160, 106], [95, 116, 137]]));
    it('and a small one bigger', () => near(at(200, 310), [[33, 55, 255], [243, 148, 38], [146, 56, 74], [239, 114, 141]]));
});
