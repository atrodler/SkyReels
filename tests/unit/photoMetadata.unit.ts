import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { withoutMetadata } from '../../src/utils/photoMetadata';

// A photo as a phone writes it: camera and place in its EXIF block.
const picture = (orientation?: number) => sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33', noise: { type: 'gaussian', mean: 128, sigma: 40 } } })
    .withExif({ IFD0: { Make: 'SecretCam', Model: 'S1' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '34/1 36/1 0/1' } })
    .withMetadata(orientation ? { orientation } : {});
const clean = async (data: Uint8Array, type: string) => {
    const out = await withoutMetadata(new Blob([data as BlobPart], { type }));
    return out && Buffer.from(await out.arrayBuffer());
};
const pixels = (b: Buffer) => sharp(b).raw().toBuffer();

describe('withoutMetadata', () => {
    for (const format of ['jpeg', 'png', 'webp'] as const) {
        it(`${format}: camera and place go, the picture stays the same`, async () => {
            const src = await picture().toFormat(format).toBuffer();
            expect(src.includes('SecretCam')).toBe(true);
            const out = (await clean(src, `image/${format}`))!;
            expect(out.includes('SecretCam')).toBe(false);
            expect((await sharp(out).metadata()).exif).toBeUndefined();
            expect((await pixels(out)).equals(await pixels(src))).toBe(true);
        });
    }
    it('a JPEG keeps which way up it goes and its colour profile', async () => {
        const src = await picture(6).withIccProfile('p3').jpeg({ progressive: true }).toBuffer();
        const out = (await clean(src, 'image/jpeg'))!;
        const meta = await sharp(out).metadata();
        expect(out.includes('SecretCam')).toBe(false);
        expect(meta.orientation).toBe(6);
        expect(meta.icc).toEqual((await sharp(src).metadata()).icc);
        expect((await pixels(out)).equals(await pixels(src))).toBe(true);
    });
    it('what comes after a JPEG (a moving photo\'s video) goes too', async () => {
        const src = await picture().jpeg().toBuffer();
        expect((await clean(Buffer.concat([src, Buffer.from('HIDDENVIDEO')]), 'image/jpeg'))!.includes('HIDDENVIDEO')).toBe(false);
    });
    it('a GIF is left as it is; a file it can\'t read, or a damaged one, must be redrawn', async () => {
        const gif = Buffer.from('GIF89a-moving');
        expect((await clean(gif, 'image/gif'))!.equals(gif)).toBe(true);
        expect(await clean(Buffer.from('....ftypheic'), 'image/heic')).toBeNull();
        expect(await clean((await picture().jpeg().toBuffer()).subarray(0, 300), 'image/jpeg')).toBeNull();
    });
});
