/** Draws rows of emojis apart from the page (emojiPictures.ts), so that drawing them never holds up a scroll. */
export interface EmojiJob { chars: string[]; font: string; size: number; dpr: number; px: number; base: number }

const scope = self as unknown as { fonts: FontFaceSet; onmessage: ((e: MessageEvent<EmojiJob>) => void) | null; postMessage: (answer: { chars: string[]; blob: Blob | null }) => void };
/** The flags' font of public/fonts/fonts.css: a worker doesn't see the page's. */
const flags = new FontFace('SkyReels Flags', 'url(/fonts/twemoji-country-flags.woff2)', { unicodeRange: 'U+1F1E6-1F1FF, U+1F3F4, U+E0062-E007F' });
const ready = flags.load().then((face) => { scope.fonts.add(face); }, () => {});

scope.onmessage = async ({ data: { chars, font, size, dpr, px, base } }) => {
    await ready;
    let blob: Blob | null = null;
    try {
        const canvas = new OffscreenCanvas(px * chars.length, px), ctx = canvas.getContext('2d', { willReadFrequently: true })!, cell = px / dpr;
        ctx.scale(dpr, dpr);
        ctx.font = `${size}px ${font}`;
        ctx.fillStyle = '#fff';
        chars.forEach((char, i) => ctx.fillText(char, i * cell + (cell - ctx.measureText(char).width) / 2, base));
        blob = await canvas.convertToBlob();
    } catch { /* this row stays as letters */ }
    scope.postMessage({ chars, blob });
};
