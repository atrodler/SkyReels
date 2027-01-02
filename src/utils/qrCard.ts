import QRCode from 'qrcode';
import { loadImage, loadPhoto } from './qrBackground';
import { CLOUD_PATH } from '../components/app/AppLogo';

/*
 * The QR card (owner 2027-01-01, option "C", docs/design/drawers/qr-mix.png): over the photo out of focus (qrBackground.ts),
 * a classic black-and-white QR code with the author's photo in its middle; under it, their name in big
 * capitals, centred, and a line with the username's pill and SkyReels. `QR_CARD` sizes and `layoutQrCard` are shared by the card
 * on screen and the image made for Download / Share image, so both look the same.
 */

export const QR_CARD = {
    width: 300, pad: 20, bottom: 18, radius: 28, qr: 240, qrPad: 10, qrRadius: 20, avatar: 60, avatarRing: 4,
    nameGap: 13, lineGap: 8, pill: 28, pillPad: 12, footGap: 10, cloud: 20, cloudAlone: 26, cloudGap: 6, word: 15,
    nameTracking: -0.045, wordTracking: -0.02,
    // "Post by", on the white box's top edge: in the margin that is already there, so the card is no taller.
    tag: 23, tagUp: 11, tagPad: 11, tagGap: 5, tagIcon: 11, tagText: 10.5, tagTracking: 0.07, tagColor: '#111',
} as const;
const NAME_MAX = 46, ONE_LINE_MIN = 24, TWO_LINES_MAX = 34, NAME_MIN = 8;
const HANDLE_MAX = 13.5, HANDLE_MIN = 7.5;
/** The whole logo when the username still reads well beside it, else only the cloud. */
const HANDLE_MIN_WITH_WORD = 12;
const INNER = QR_CARD.width - QR_CARD.pad * 2;
export const QR_BRAND = 'SkyReels';

/** A post's card says so (owner 2027-01-01, option 3 of docs/design/drawers/qr-post-tag.png: with only the author's photo and
 *  name it read as a profile's), with the symbol of what the post is. */
export type QrPostKind = 'video' | 'photo' | 'text';
export const QR_TAG = 'Post by';
/** lucide's Play, Image and AlignLeft as paths: the same drawing on screen and in the saved image. */
export const QR_TAG_ICONS: Record<QrPostKind, string> = {
    video: 'M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z',
    photo: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21',
    text: 'M21 5H3M15 12H3M17 19H3',
};
export const QR_TAG_STROKE = 2.5;

/** The QR's dark squares, as a grid of booleans (with a 2-square margin inside the white box). */
export const qrModules = (text: string) => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    return { size: modules.size, isDark: (x: number, y: number) => !!modules.get(x, y) };
};
export const QR_MARGIN = 2;

// ── The card as an image ──
const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

const FONT = 'Inter, system-ui, -apple-system, sans-serif';
const fontOf = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

/** Letters written joined, or from right to left, are not pulled together one by one. */
const NO_TRACKING = /[\u0590-\u0DFF\u0E00-\u109F\u1780-\u17FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
export const trackingOf = (text: string, em: number) => (NO_TRACKING.test(text) ? 0 : em);
/** Whole characters as a person sees them (an emoji, a letter with its accent). */
const characters = (text: string) => (typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((x) => x.segment) : Array.from(text));
/** The width of a text like CSS's `letter-spacing` leaves it. */
const widthOf = (ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, tracking = 0) => {
    ctx.font = fontOf(weight, size);
    return ctx.measureText(text).width + characters(text).length * tracking * size;
};

export interface QrLayout {
    /** As written: both cards show it in capitals. */
    lines: string[]; nameSize: number; lineHeight: number;
    handle: string; handleSize: number;
    /** With "SkyReels" beside the cloud. */
    word: boolean;
    height: number;
}

/** How the words fit: the name as big as it can be, in two lines at most; a long username smaller. */
export const layoutQrCard = (rawName: string, rawHandle: string): QrLayout => {
    const c = QR_CARD, ctx = document.createElement('canvas').getContext('2d')!;
    const name = rawName.replace(/\s+/g, ' ').trim() || rawHandle;
    // Widths grow with the size: measured once, at 100.
    const sizeFor = (text: string) => (INNER / Math.max(1, widthOf(ctx, text.toUpperCase(), 900, 100, trackingOf(text, c.nameTracking)))) * 100;
    const half = (size: number) => Math.floor(size * 2) / 2;
    let lines = [name], nameSize = half(Math.min(NAME_MAX, sizeFor(name)));
    if (nameSize < ONE_LINE_MIN) {
        const words = name.split(' '), letters = characters(name), middle = Math.ceil(letters.length / 2);
        const cuts = words.length > 1
            ? words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
            : [[letters.slice(0, middle).join(''), letters.slice(middle).join('')]];
        const fits = cuts.map((cut) => ({ cut, size: Math.min(...cut.map(sizeFor)) })).sort((a, b) => b.size - a.size)[0];
        // Two lines only when they make it clearly bigger.
        if (fits.size > nameSize * 1.15) { lines = fits.cut; nameSize = half(Math.min(TWO_LINES_MAX, fits.size)); }
    }
    nameSize = Math.max(NAME_MIN, nameSize);

    const wordWidth = c.cloud + c.cloudGap + widthOf(ctx, QR_BRAND.toUpperCase(), 900, c.word, c.wordTracking);
    const room = (logo: number) => INNER - logo - c.footGap - c.pillPad * 2 - 2; // 2: its border
    let handle = `@${rawHandle}`;
    const at100 = widthOf(ctx, handle, 700, 100);
    const handleFor = (logo: number) => Math.min(HANDLE_MAX, Math.floor((room(logo) / at100) * 400) / 4);
    const word = handleFor(wordWidth) >= HANDLE_MIN_WITH_WORD;
    const handleSize = Math.max(HANDLE_MIN, handleFor(word ? wordWidth : c.cloudAlone));
    if (widthOf(ctx, handle, 700, handleSize) > room(c.cloudAlone)) {
        while (handle.length > 2 && widthOf(ctx, `${handle}…`, 700, handleSize) > room(c.cloudAlone)) handle = handle.slice(0, -1);
        handle += '…';
    }
    const lineHeight = Math.round(nameSize * (lines.length > 1 ? 0.98 : 1));
    const height = c.pad + c.qr + c.qrPad * 2 + c.nameGap + lineHeight * lines.length + c.lineGap + c.pill + c.bottom;
    return { lines, nameSize, lineHeight, handle, handleSize, word, height };
};

/** Inter in the three weights the card uses: the words are measured with it. */
export const qrFonts = () => Promise.all([900, 800, 700].map((w) => document.fonts.load(`${w} 20px Inter`))).then(() => {}, () => {});
export const qrFontsReady = () => document.fonts.check('900 20px Inter') && document.fonts.check('800 20px Inter') && document.fonts.check('700 20px Inter');

/** A line of text where CSS would put it in a line box at `top`, `height` tall. */
const drawText = (ctx: CanvasRenderingContext2D, text: string, x: number, top: number, height: number, weight: number, size: number, tracking = 0) => {
    ctx.font = fontOf(weight, size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const ASCENT = 0.96875, DESCENT = 0.2412; // Inter's own
    const y = top + (height - (ASCENT + DESCENT) * size) / 2 + ASCENT * size;
    if (!tracking) { ctx.fillText(text, x, y); return; }
    // Letter by letter (not every browser has letterSpacing on a canvas), each after what the ones before take.
    let before = '', n = 0;
    for (const letter of characters(text)) {
        const withIt = before + letter;
        ctx.fillText(letter, x + ctx.measureText(withIt).width - ctx.measureText(letter).width + n++ * tracking * size, y);
        before = withIt;
    }
};

const drawCloud = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    const cloud = new Path2D(CLOUD_PATH);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.fill(cloud);
    ctx.stroke(cloud);
    ctx.restore();
};

/** How many times bigger than on screen the image is (owner 2027-01-01: at 3× the author's photo was 150 px wide, blurry when
 *  the image is enlarged; now 360). */
const IMAGE_SCALE = 6;

/** Draws the card (for sharp prints) and returns it as a PNG. */
export const drawQrCard = async (o: { link: string; name: string; handle: string; avatarUrl?: string; background: string; post?: QrPostKind }): Promise<Blob> => {
    await qrFonts();
    const c = QR_CARD, scale = IMAGE_SCALE, W = c.width, words = layoutQrCard(o.name, o.handle), H = words.height;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas');
    ctx.scale(scale, scale);

    // Card
    const back = await loadImage(o.background);
    ctx.save();
    roundRect(ctx, 0, 0, W, H, c.radius);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(back, 0, 0, W, H);
    ctx.restore();

    // QR on white
    let y: number = c.pad;
    const box = c.qr + c.qrPad * 2, x = c.pad;
    roundRect(ctx, x, y, box, box, c.qrRadius);
    ctx.fillStyle = '#fff';
    ctx.fill();
    const { size, isDark } = qrModules(o.link);
    const cell = c.qr / (size + QR_MARGIN * 2);
    ctx.fillStyle = '#000';
    // On whole pixels of the image: no pale lines between the squares.
    const edge = (start: number, n: number) => Math.round((start + c.qrPad + (n + QR_MARGIN) * cell) * scale) / scale;
    for (let my = 0; my < size; my++) for (let mx = 0; mx < size; mx++) {
        if (isDark(mx, my)) ctx.fillRect(edge(x, mx), edge(y, my), edge(x, mx + 1) - edge(x, mx), edge(y, my + 1) - edge(y, my));
    }

    // The author's photo in the middle of the code
    const cx = x + box / 2, cy = y + box / 2, r = c.avatar / 2;
    const avatar = o.avatarUrl ? await loadPhoto(o.avatarUrl).catch(() => null) : null;
    const circle = (radius: number) => { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); };
    circle(r + c.avatarRing);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.save();
    circle(r);
    ctx.clip();
    if (avatar) {
        const iw = avatar.naturalWidth || 1, ih = avatar.naturalHeight || 1, fill = c.avatar / Math.min(iw, ih);
        ctx.imageSmoothingQuality = 'high'; // the original can be many times bigger
        ctx.drawImage(avatar, cx - (iw * fill) / 2, cy - (ih * fill) / 2, iw * fill, ih * fill);
    } else {
        const blue = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); // like the avatar on screen
        blue.addColorStop(0, '#3b82f6');
        blue.addColorStop(1, '#7c3aed');
        ctx.fillStyle = blue;
        ctx.fillRect(cx - r, cy - r, c.avatar, c.avatar);
        ctx.fillStyle = '#fff';
        const letter = (characters((o.name || o.handle).trim())[0] || '?').toUpperCase();
        drawText(ctx, letter, cx - widthOf(ctx, letter, 900, r * 0.8) / 2, cy - r, c.avatar, 900, r * 0.8);
    }
    ctx.restore();

    if (o.post) {
        const text = QR_TAG.toUpperCase(), textWidth = widthOf(ctx, text, 800, c.tagText, c.tagTracking);
        const wide = c.tagPad * 2 + c.tagIcon + c.tagGap + textWidth, left = cx - wide / 2, top = y - c.tagUp;
        roundRect(ctx, left, top, wide, c.tag, c.tag / 2);
        ctx.fillStyle = c.tagColor;
        ctx.fill();
        ctx.fillStyle = ctx.strokeStyle = '#fff';
        drawText(ctx, text, left + c.tagPad + c.tagIcon + c.tagGap, top, c.tag, 800, c.tagText, c.tagTracking);
        ctx.save();
        ctx.translate(left + c.tagPad, top + (c.tag - c.tagIcon) / 2);
        ctx.scale(c.tagIcon / 24, c.tagIcon / 24);
        ctx.lineWidth = QR_TAG_STROKE;
        ctx.lineCap = ctx.lineJoin = 'round';
        const icon = new Path2D(QR_TAG_ICONS[o.post]);
        if (o.post === 'video') ctx.fill(icon);
        ctx.stroke(icon);
        ctx.restore();
    }
    y += box + c.nameGap;

    // The name
    ctx.fillStyle = '#fff';
    for (const line of words.lines) {
        const text = line.toUpperCase(), tracking = trackingOf(line, c.nameTracking);
        drawText(ctx, text, cx - widthOf(ctx, text, 900, words.nameSize, tracking) / 2, y, words.lineHeight, 900, words.nameSize, tracking);
        y += words.lineHeight;
    }
    y += c.lineGap;

    // The username's pill, and SkyReels at the other end
    const pill = widthOf(ctx, words.handle, 700, words.handleSize) + c.pillPad * 2 + 2;
    roundRect(ctx, x, y, pill, c.pill, c.pill / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fill();
    roundRect(ctx, x + 0.5, y + 0.5, pill - 1, c.pill - 1, (c.pill - 1) / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    drawText(ctx, words.handle, x + 1 + c.pillPad, y, c.pill, 700, words.handleSize);
    if (words.word) {
        const brand = QR_BRAND.toUpperCase(), start = x + INNER - widthOf(ctx, brand, 900, c.word, c.wordTracking);
        drawText(ctx, brand, start, y, c.pill, 900, c.word, c.wordTracking);
        drawCloud(ctx, start - c.cloudGap - c.cloud, y + (c.pill - c.cloud) / 2, c.cloud);
    } else drawCloud(ctx, x + INNER - c.cloudAlone, y + (c.pill - c.cloudAlone) / 2, c.cloudAlone);

    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png'));
};
