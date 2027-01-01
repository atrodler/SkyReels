import { expect, it } from 'vitest';
import { paintBackground, QR_BACK, whiteContrast } from '../../src/utils/qrBackground';

const { width: w, height: h } = QR_BACK;
const photo = (at: (x: number, y: number) => number[]) => {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([...at(x, y), 255], (y * w + x) * 4);
    return px;
};
const worst = (px: Uint8ClampedArray, from: number, to: number) => {
    let low = Infinity;
    for (let i = Math.floor(from * h) * w * 4; i < Math.floor(to * h) * w * 4; i += 4) low = Math.min(low, whiteContrast(px[i], px[i + 1], px[i + 2]));
    return low;
};

it.each([
    ['white', () => [255, 255, 255]], ['neon green', () => [120, 255, 40]], ['yellow', () => [255, 240, 0]], ['black', () => [0, 0, 0]],
    ['a white corner on black', (x: number, y: number) => (x < 50 && y < 60 ? [255, 255, 255] : [0, 0, 0])],
    ['dark above, white below', (_x: number, y: number) => (y < h / 2 ? [20, 20, 40] : [255, 255, 255])],
] as [string, (x: number, y: number) => number[]][])('white words read well on %s', (_name, at) => {
    const px = photo(at);
    paintBackground(px, w, h);
    expect(worst(px, 0.03, 0.27)).toBeGreaterThan(5.8);
    expect(worst(px, 0.86, 1)).toBeGreaterThan(5.8);
});
it('a grey photo stays grey: no colour it never had', () => {
    const px = photo((x) => [x, x, x]);
    paintBackground(px, w, h);
    for (let i = 0; i < px.length; i += 400) expect(Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])).toBeLessThan(2);
});
