import { readablePicture } from '../services/originalFile';

/*
 * The QR card's background (owner 2027-01-01, option "B", docs/design/drawers/qr-colors.png): the photo itself, enlarged,
 * out of focus and darkened as much as the white words need. Made once as a small picture that the card on screen and the
 * image for Download / Share both stretch, so they are the same everywhere (Safari can't blur on a canvas).
 */

/** Half the card's size (layoutQrCard; a name in two lines makes it a little taller): out of focus, nothing is lost. */
export const QR_BACK = { width: 150, height: 195 } as const;
/** Where the words are, under the code: the name, the username and SkyReels. Above, only the code on its white box. */
const WORDS_FROM = 0.71;
const BLUR = 9, SATURATE = 1.15;
/** White words against the brightest spot behind them (the handle, at 80%, stays over 4.5). */
const CONTRAST = 6;
/** How dark the top is, and the least behind the words; never black. */
const TOP = 0.35, LEAST = 0.47, MOST = 0.88;

const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** White over this colour. */
export const whiteContrast = (r: number, g: number, b: number) => 1.05 / (0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) + 0.05);

/** Three passes of a plain average look like a soft lens. Edges repeat. */
const blur = (px: Uint8ClampedArray, w: number, h: number) => {
    const pass = (count: number, length: number, at: (line: number, i: number) => number) => {
        const line = new Float32Array(length);
        for (let n = 0; n < count; n++) for (let c = 0; c < 3; c++) {
            for (let i = 0; i < length; i++) line[i] = px[at(n, i) + c];
            const get = (i: number) => line[Math.max(0, Math.min(length - 1, i))];
            let sum = 0;
            for (let i = -BLUR; i <= BLUR; i++) sum += get(i);
            for (let i = 0; i < length; i++) {
                px[at(n, i) + c] = sum / (BLUR * 2 + 1);
                sum += get(i + BLUR + 1) - get(i - BLUR);
            }
        }
    };
    for (let k = 0; k < 3; k++) { pass(h, w, (y, x) => (y * w + x) * 4); pass(w, h, (x, y) => (y * w + x) * 4); }
};

/** How much of a zone must be darkened for the words on it to read well. */
const shadeFor = (px: Uint8ClampedArray, w: number, h: number, [from, to]: readonly [number, number], least: number) => {
    let worst = [0, 0, 0], low = Infinity;
    for (let y = Math.floor(from * h); y < Math.floor(to * h); y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, contrast = whiteContrast(px[i], px[i + 1], px[i + 2]);
        if (contrast < low) { low = contrast; worst = [px[i], px[i + 1], px[i + 2]]; }
    }
    let shade = least;
    while (shade < MOST && whiteContrast(worst[0] * (1 - shade), worst[1] * (1 - shade), worst[2] * (1 - shade)) < CONTRAST) shade += 0.01;
    return shade;
};

/** Turns the photo's pixels (RGBA, w × h) into the background, in place. */
export const paintBackground = (px: Uint8ClampedArray, w: number, h: number) => {
    blur(px, w, h);
    for (let i = 0; i < px.length; i += 4) {
        const grey = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        for (let c = 0; c < 3; c++) px[i + c] = grey + (px[i + c] - grey) * SATURATE;
        px[i + 3] = 255;
    }
    const words = shadeFor(px, w, h, [WORDS_FROM, 1], LEAST), from = WORDS_FROM * h;
    // The same shade behind all the words; above them it clears little by little.
    for (let y = 0; y < h; y++) {
        const light = 1 - (TOP + (words - TOP) * Math.min(1, y / from));
        for (let i = y * w * 4; i < (y + 1) * w * 4; i += 4) for (let c = 0; c < 3; c++) px[i + c] *= light;
    }
};

/** Without a photo that can be read: a calm colour of its own, always the same one. */
const plainColor = (text: string) => {
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
    return `hsl(${Math.abs(hash) % 360} 32% 46%)`;
};

export const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No image'));
    img.src = src;
});

/** The last photos read: the card's picture is asked for when the sheet opens and used again by Download / Share. */
const photos = new Map<string, Promise<HTMLImageElement>>();
const KEEP = 4, PHOTO_WAIT_MS = 10_000;
/** A photo whose pixels can be read: the original when Bluesky's copy doesn't allow it (services/originalFile.ts). */
export const loadPhoto = (src: string): Promise<HTMLImageElement> => {
    let job = photos.get(src);
    if (!job) {
        job = Promise.race([
            readablePicture(src).then(loadImage),
            new Promise<never>((_, reject) => { setTimeout(() => reject(new Error('Too slow')), PHOTO_WAIT_MS); }),
        ]);
        photos.set(src, job);
        job.catch(() => photos.delete(src));
        if (photos.size > KEEP) photos.delete(photos.keys().next().value!);
    }
    return job;
};

/** Draws on a new small canvas and turns it into the background. */
const paintWith = (fallbackKey: string, draw?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): string => {
    const { width: w, height: h } = QR_BACK;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = plainColor(fallbackKey); // also behind a photo with see-through parts
    ctx.fillRect(0, 0, w, h);
    draw?.(ctx, w, h);
    const image = ctx.getImageData(0, 0, w, h); // throws when the photo may not be read
    paintBackground(image.data, w, h);
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
};

/** The background as a PNG address (`data:`). Never fails: an unreadable photo gives the plain colour (`failed`: worth another try). */
export const makeQrBackground = async (photo: string | undefined, fallbackKey: string): Promise<{ background: string; failed?: true }> => {
    try {
        if (!photo) return { background: paintWith(fallbackKey) };
        const img = await loadPhoto(photo);
        return { background: paintWith(fallbackKey, (ctx, w, h) => {
            const iw = img.naturalWidth || w, ih = img.naturalHeight || h, scale = Math.max(w / iw, h / ih);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, (w - iw * scale) / 2, (h - ih * scale) / 2, iw * scale, ih * scale);
        }) };
    } catch {
        return { background: paintWith(fallbackKey), failed: true };
    }
};
